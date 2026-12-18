'use strict';
/*
 * ChudCord server: serves the app and relays chat in real time.
 *
 *   node server.js           (PORT defaults to 3000, data goes to ./data)
 *
 * Environment:
 *   PORT       port to listen on
 *   DATA_DIR   folder for db.json (use a persistent disk in production)
 *   ORIGINS    optional comma-separated list of allowed browser origins for the
 *              API and WebSocket (for example https://you.github.io). Empty = any.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const STATIC_ROOT = path.join(__dirname, '..');
const ORIGINS = (process.env.ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
const MAX_MSG_BYTES = 3 * 1024 * 1024;     // one message, attachments included
const MAX_PER_CHANNEL = 500;               // messages kept per channel
const HISTORY_ON_READY = 150;              // messages sent per channel on connect

/* ---------------------------------------------------------------- storage */
fs.mkdirSync(DATA_DIR, { recursive: true });
let db = { users: {}, sessions: {}, servers: {}, messages: {} };
try { db = Object.assign(db, JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))); } catch { /* first run */ }
let saveTimer = null;
function persist() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const tmp = DB_FILE + '.tmp';
    fs.writeFile(tmp, JSON.stringify(db), (err) => {
      if (err) { console.error('save failed', err); return; }
      fs.rename(tmp, DB_FILE, (e) => { if (e) console.error('rename failed', e); });
    });
  }, 800);
}

/* ---------------------------------------------------------------- helpers */
const rid = (n = 12) => crypto.randomBytes(n).toString('base64url').slice(0, n);
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const isColor = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const jsonSize = (v) => Buffer.byteLength(JSON.stringify(v || null));

function hashPassword(pw, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return { salt, hash };
}
function checkPassword(pw, rec) {
  if (!rec || !rec.salt) return false;
  const a = Buffer.from(hashPassword(pw, rec.salt).hash, 'hex'), b = Buffer.from(rec.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function newSession(uid) {
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions[sha(token)] = { uid, at: Date.now() };
  persist();
  return token;
}
function userFromToken(token) {
  if (typeof token !== 'string' || token.length > 200) return null;
  const s = db.sessions[sha(token)];
  return s && db.users[s.uid] ? db.users[s.uid] : null;
}

const PROFILE_KEYS = { name: 32, pronouns: 40, color: 7, banner: 7, bio: 300, customEmoji: 8, customText: 128, clan: 4, nameFont: 20, nameEffect: 20, nameC1: 7, nameC2: 7, decoration: 20, nameplate: 20, frame: 20, themeP: 7, themeS: 7 };
function cleanProfile(p, prev = {}) {
  const out = Object.assign({}, prev);
  if (!p || typeof p !== 'object') return out;
  for (const [k, max] of Object.entries(PROFILE_KEYS)) if (typeof p[k] === 'string') out[k] = p[k].slice(0, max);
  for (const k of ['color', 'banner', 'nameC1', 'nameC2', 'themeP', 'themeS']) if (out[k] && !isColor(out[k])) delete out[k];
  if (typeof p.themeOn === 'boolean') out.themeOn = p.themeOn;
  if (typeof p.avatarImg === 'string') out.avatarImg = p.avatarImg.startsWith('data:image/') && p.avatarImg.length < 300000 ? p.avatarImg : '';
  if (['online', 'idle', 'dnd', 'invisible'].includes(p.status)) out.status = p.status;
  if (!out.name) out.name = prev.name || 'Someone';
  return out;
}
function publicUser(u) {
  return { id: u.id, username: u.username, guest: u.kind === 'guest', since: new Date(u.createdAt).toISOString().slice(0, 10), profile: u.profile, status: presenceOf(u.id) };
}

/* ---------------------------------------------------------------- servers */
function cleanChannel(ch) {
  if (!ch || typeof ch.id !== 'string') return null;
  const type = ['text', 'voice', 'forum'].includes(ch.type) ? ch.type : 'text';
  const out = { id: str(ch.id, 64), name: str(ch.name, 100) || 'channel', type, topic: str(ch.topic, 1024) };
  if (ch.stage && type === 'voice') out.stage = true;
  if (ch.nsfw) out.nsfw = true;
  if (Number.isFinite(ch.slowmode)) out.slowmode = Math.max(0, Math.min(21600, ch.slowmode | 0));
  if (Array.isArray(ch.tags)) out.tags = ch.tags.slice(0, 20).map((t) => (typeof t === 'string' ? t.slice(0, 20) : t && typeof t === 'object' ? { name: str(t.name, 20), emoji: str(t.emoji, 8) } : '')).filter(Boolean);
  return out;
}
function cleanStructure(src, prev) {
  const s = Object.assign({}, prev);
  s.name = str(src.name, 100) || prev.name || 'Server';
  s.icon = str(src.icon, 3) || prev.icon || 'S';
  if (isColor(src.color)) s.color = src.color;
  s.description = str(src.description, 300);
  if (Array.isArray(src.categories)) {
    s.categories = src.categories.slice(0, 50).filter((c) => c && typeof c.id === 'string').map((c) => ({
      id: str(c.id, 64), name: str(c.name, 100) || 'Channels',
      channels: (Array.isArray(c.channels) ? c.channels : []).slice(0, 100).map(cleanChannel).filter(Boolean)
    }));
  }
  s.sysChannel = str(src.sysChannel, 64);
  if (src.sysFlags && typeof src.sysFlags === 'object') s.sysFlags = { welcome: !!src.sysFlags.welcome, sticker: !!src.sysFlags.sticker, boost: !!src.sysFlags.boost, tips: !!src.sysFlags.tips };
  s.defNotif = src.defNotif === 'all' ? 'all' : 'mentions';
  if (src.automod && typeof src.automod === 'object') s.automod = { on: !!src.automod.on, words: (Array.isArray(src.automod.words) ? src.automod.words : []).slice(0, 1000).map((w) => str(w, 60)).filter(Boolean) };
  if (Array.isArray(src.everyonePerms)) s.everyonePerms = src.everyonePerms.slice(0, 64).map((p) => str(p, 32));
  return s;
}
function channelIds(s) { return new Set(s.categories.flatMap((c) => c.channels.map((ch) => ch.id))); }
function serverOfChannel(ch) {
  for (const s of Object.values(db.servers)) if (s.categories.some((c) => c.channels.some((x) => x.id === ch))) return s;
  return null;
}
function dmKey(a, b) { return 'dm:' + [a, b].sort().join('|'); }
// Who may read/write a channel key, and who receives its events.
function audience(key) {
  if (key.startsWith('dm:')) return key.slice(3).split('|');
  const s = serverOfChannel(key);
  return s ? s.members : [];
}
function canUse(uid, key) {
  if (key.startsWith('dm:')) { const pair = key.slice(3).split('|'); return pair.includes(uid) && pair.every((id) => db.users[id]); }
  const s = serverOfChannel(key);
  if (!s || !s.members.includes(uid)) return false;
  const t = s.timeouts && s.timeouts[uid];
  return !(t && t > Date.now());
}

/* ---------------------------------------------------------------- messages */
const MSG_KEYS = ['text', 'attachments', 'replyTo', 'replyPing', 'silent', 'gif', 'sticker', 'poll', 'voice', 'forward', 'embed', 'sys', 'ref', 'tts'];
function cleanMessage(m, uid) {
  if (!m || typeof m !== 'object' || typeof m.id !== 'string' || m.id.length > 64) return null;
  if (jsonSize(m) > MAX_MSG_BYTES) return null;
  const out = { id: m.id, authorId: uid, ts: Date.now() };
  for (const k of MSG_KEYS) if (m[k] !== undefined && m[k] !== null) out[k] = m[k];
  out.text = str(m.text, 4000);
  if (out.sys && !['pin', 'thread', 'call', 'join'].includes(out.sys)) delete out.sys;
  if (out.attachments && !Array.isArray(out.attachments)) delete out.attachments;
  if (out.attachments) out.attachments = out.attachments.slice(0, 10).map((a) => ({ id: str(a.id, 64), name: str(a.name, 200), size: Number(a.size) || 0, type: str(a.type, 100), url: typeof a.url === 'string' && a.url.startsWith('data:') ? a.url : '', spoiler: !!a.spoiler }));
  if (out.poll) {
    const p = out.poll;
    out.poll = { q: str(p.q, 300), answers: (Array.isArray(p.answers) ? p.answers : []).slice(0, 10).map((a) => ({ t: str(a && a.t, 55), e: str(a && a.e, 8), v: [] })), ends: Math.min(Number(p.ends) || 0, Date.now() + 14 * 864e5) };
  }
  if (out.voice) out.voice = { url: typeof out.voice.url === 'string' && out.voice.url.startsWith('data:audio/') ? out.voice.url : '', dur: Math.min(1200, Number(out.voice.dur) || 0), wave: (Array.isArray(out.voice.wave) ? out.voice.wave : []).slice(0, 64).map((x) => Math.max(0, Math.min(1, Number(x) || 0))) };
  out.reactions = {}; out.burst = {};
  return out;
}
function findMessage(key, id) {
  const list = db.messages[key] || [];
  return list.find((m) => m.id === id) || null;
}
function automodHit(s, text) {
  const am = s && s.automod;
  if (!am || !am.on || !text) return false;
  const low = text.toLowerCase();
  return am.words.some((w) => {
    const ww = w.toLowerCase();
    if (ww.startsWith('*') || ww.endsWith('*')) return low.includes(ww.replace(/\*/g, ''));
    return new RegExp(`(^|[^\\p{L}\\p{N}])${ww.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'u').test(low);
  });
}

/* ---------------------------------------------------------------- sockets */
const clients = new Map(); // uid -> Set<ws>
function presenceOf(uid) {
  const u = db.users[uid];
  if (!clients.get(uid) || !clients.get(uid).size) return 'offline';
  const st = u && u.profile && u.profile.status;
  return st === 'invisible' ? 'offline' : st || 'online';
}
function sendTo(uid, msg) {
  const set = clients.get(uid);
  if (!set) return;
  const data = JSON.stringify(msg);
  for (const ws of set) if (ws.readyState === 1) ws.send(data);
}
function sendMany(uids, msg) { for (const u of new Set(uids)) sendTo(u, msg); }
// Everyone who shares a server or a DM with this user.
function contactsOf(uid) {
  const out = new Set([uid]);
  const me = db.users[uid];
  if (me) { (me.friends || []).forEach((f) => out.add(f)); (me.pending || []).forEach((p) => out.add(p.id)); }
  for (const s of Object.values(db.servers)) if (s.members.includes(uid)) s.members.forEach((m) => out.add(m));
  for (const key of Object.keys(db.messages)) if (key.startsWith('dm:')) { const p = key.slice(3).split('|'); if (p.includes(uid)) p.forEach((m) => out.add(m)); }
  return out;
}
function serverView(s) {
  return { id: s.id, owner: s.owner, name: s.name, icon: s.icon, color: s.color, description: s.description || '', members: s.members, categories: s.categories, invite: s.invite, sysChannel: s.sysChannel || '', sysFlags: s.sysFlags, defNotif: s.defNotif, automod: s.automod, everyonePerms: s.everyonePerms, bans: s.bans || [], timeouts: s.timeouts || {}, boosts: 0 };
}
function readyPayload(uid) {
  const servers = Object.values(db.servers).filter((s) => s.members.includes(uid));
  const messages = {};
  const users = new Set([uid]);
  for (const s of servers) {
    s.members.forEach((m) => users.add(m));
    for (const id of channelIds(s)) if (db.messages[id]) messages[id] = db.messages[id].slice(-HISTORY_ON_READY);
  }
  for (const [key, list] of Object.entries(db.messages)) {
    if (!key.startsWith('dm:')) continue;
    const pair = key.slice(3).split('|');
    if (!pair.includes(uid)) continue;
    pair.forEach((p) => users.add(p));
    messages[key] = list.slice(-HISTORY_ON_READY);
  }
  for (const list of Object.values(messages)) for (const m of list) users.add(m.authorId);
  const me = db.users[uid];
  (me.friends || []).forEach((f) => users.add(f));
  (me.pending || []).forEach((p) => users.add(p.id));
  return { t: 'ready', me: publicUser(me), users: [...users].filter((id) => db.users[id]).map((id) => publicUser(db.users[id])), servers: servers.map(serverView), messages, friends: me.friends || [], pending: me.pending || [] };
}
function sendFriends(uid) {
  const u = db.users[uid];
  if (!u) return;
  const ids = new Set([...(u.friends || []), ...(u.pending || []).map((p) => p.id)]);
  sendTo(uid, { t: 'friends', friends: u.friends || [], pending: u.pending || [], users: [...ids].filter((id) => db.users[id]).map((id) => publicUser(db.users[id])) });
}
function unlink(a, b) {
  a.friends = (a.friends || []).filter((x) => x !== b.id); b.friends = (b.friends || []).filter((x) => x !== a.id);
  a.pending = (a.pending || []).filter((p) => p.id !== b.id); b.pending = (b.pending || []).filter((p) => p.id !== a.id);
}
function broadcastServer(s, extra = []) {
  sendMany(s.members.concat(extra), { t: 'server.update', server: serverView(s), users: s.members.filter((id) => db.users[id]).map((id) => publicUser(db.users[id])) });
}
function pushMessage(key, m) {
  const list = db.messages[key] || (db.messages[key] = []);
  list.push(m);
  if (list.length > MAX_PER_CHANNEL) list.splice(0, list.length - MAX_PER_CHANNEL);
  persist();
}

const HANDLERS = {
  'msg.create'(u, d, reply) {
    const key = typeof d.ch === 'string' ? d.ch : '';
    if (!canUse(u.id, key)) return reply({ t: 'error', ref: d.msg && d.msg.id, ch: key, error: key.startsWith('dm:') ? 'You cannot message this user.' : 'You cannot send messages here right now.' });
    if (findMessage(key, d.msg && d.msg.id)) return;
    const m = cleanMessage(d.msg, u.id);
    if (!m) return reply({ t: 'error', error: 'That message is too large (3 MB max).' });
    const s = key.startsWith('dm:') ? null : serverOfChannel(key);
    if (s && automodHit(s, m.text)) return reply({ t: 'msg.blocked', ch: key, id: m.id, server: s.name });
    pushMessage(key, m);
    const aud = audience(key);
    if (key.startsWith('dm:')) { const other = aud.find((x) => x !== u.id) || u.id; sendTo(other, { t: 'user.update', user: publicUser(u) }); }
    sendMany(aud, { t: 'msg.create', ch: key, msg: m });
  },
  'msg.edit'(u, d) {
    const m = findMessage(d.ch, d.id);
    if (!m || m.authorId !== u.id || !canUse(u.id, d.ch)) return;
    m.text = str(d.text, 4000); m.edited = Date.now();
    persist(); sendMany(audience(d.ch), { t: 'msg.update', ch: d.ch, msg: m });
  },
  'msg.delete'(u, d) {
    const m = findMessage(d.ch, d.id);
    if (!m) return;
    const s = d.ch.startsWith('dm:') ? null : serverOfChannel(d.ch);
    if (m.authorId !== u.id && !(s && s.owner === u.id)) return;
    db.messages[d.ch] = db.messages[d.ch].filter((x) => x.id !== d.id);
    persist(); sendMany(audience(d.ch), { t: 'msg.delete', ch: d.ch, id: d.id });
  },
  'msg.react'(u, d) {
    const m = findMessage(d.ch, d.id);
    if (!m || !canUse(u.id, d.ch)) return;
    const kind = d.kind === 'burst' ? 'burst' : 'reactions';
    const emoji = str(d.emoji, 64);
    if (!emoji) return;
    const bag = m[kind] || (m[kind] = {});
    const list = bag[emoji] || [];
    const has = list.includes(u.id);
    if (d.on && !has) { if (Object.keys(bag).length >= 20 && !bag[emoji]) return; list.push(u.id); }
    if (!d.on && has) list.splice(list.indexOf(u.id), 1);
    if (list.length) bag[emoji] = list; else delete bag[emoji];
    persist(); sendMany(audience(d.ch), { t: 'msg.update', ch: d.ch, msg: m });
  },
  'msg.pin'(u, d) {
    const m = findMessage(d.ch, d.id);
    if (!m || !canUse(u.id, d.ch)) return;
    const s = d.ch.startsWith('dm:') ? null : serverOfChannel(d.ch);
    if (s && s.owner !== u.id && m.authorId !== u.id) return;
    m.pinned = !!d.pinned;
    persist(); sendMany(audience(d.ch), { t: 'msg.update', ch: d.ch, msg: m });
  },
  'msg.vote'(u, d) {
    const m = findMessage(d.ch, d.id);
    if (!m || !m.poll || !canUse(u.id, d.ch) || Date.now() > m.poll.ends) return;
    m.poll.answers.forEach((a, i) => { a.v = (a.v || []).filter((x) => x !== u.id); if (i === d.i) a.v.push(u.id); });
    persist(); sendMany(audience(d.ch), { t: 'msg.update', ch: d.ch, msg: m });
  },
  'server.create'(u, d) {
    const src = d.server;
    if (!src || typeof src.id !== 'string' || db.servers[src.id]) return;
    if (Object.values(db.servers).filter((s) => s.owner === u.id).length >= 50) return;
    const s = cleanStructure(src, { id: str(src.id, 64), owner: u.id, members: [u.id], categories: [], invite: rid(8), bans: [], timeouts: {} });
    db.servers[s.id] = s; persist();
    broadcastServer(s);
  },
  'server.update'(u, d) {
    const s = db.servers[d.server && d.server.id];
    if (!s) return;
    if (s.owner !== u.id) { sendTo(u.id, { t: 'server.update', server: serverView(s), rejected: true }); return; }
    const src = d.server;
    const before = s.members.slice();
    const next = cleanStructure(src, s);
    // Members can only be removed by the owner (kick/ban), never added here.
    if (Array.isArray(src.members)) next.members = s.members.filter((m) => m === s.owner || src.members.includes(m));
    if (Array.isArray(src.bans)) next.bans = src.bans.filter((b) => b && db.users[b.uid] && b.uid !== s.owner).slice(0, 1000).map((b) => ({ uid: b.uid, reason: str(b.reason, 512), at: Number(b.at) || Date.now() }));
    next.bans.forEach((b) => { next.members = next.members.filter((m) => m !== b.uid); });
    if (src.timeouts && typeof src.timeouts === 'object') next.timeouts = Object.fromEntries(Object.entries(src.timeouts).filter(([k, v]) => db.users[k] && k !== s.owner && Number(v) > Date.now()).map(([k, v]) => [k, Math.min(Number(v), Date.now() + 28 * 864e5)]));
    // Messages in deleted channels go too.
    const keep = channelIds(next);
    for (const id of channelIds(s)) if (!keep.has(id)) delete db.messages[id];
    db.servers[s.id] = next; persist();
    const removed = before.filter((m) => !next.members.includes(m));
    broadcastServer(next);
    sendMany(removed, { t: 'server.remove', sid: s.id, reason: next.bans.some((b) => removed.includes(b.uid)) ? 'banned' : 'kicked' });
  },
  'server.delete'(u, d) {
    const s = db.servers[d.sid];
    if (!s || s.owner !== u.id) return;
    for (const id of channelIds(s)) delete db.messages[id];
    delete db.servers[s.id]; persist();
    sendMany(s.members, { t: 'server.remove', sid: s.id, reason: 'deleted' });
  },
  'server.leave'(u, d) {
    const s = db.servers[d.sid];
    if (!s || !s.members.includes(u.id)) return;
    if (s.owner === u.id) return HANDLERS['server.delete'](u, d);
    s.members = s.members.filter((m) => m !== u.id); persist();
    sendTo(u.id, { t: 'server.remove', sid: s.id, reason: 'left' });
    broadcastServer(s);
  },
  'server.join'(u, d, reply) {
    const code = str(d.code, 64).replace(/^.*[#/]invite\//, '').replace(/^.*\//, '').trim();
    const s = Object.values(db.servers).find((x) => x.invite === code);
    if (!s) return reply({ t: 'error', error: 'That invite is invalid or has expired.' });
    if ((s.bans || []).some((b) => b.uid === u.id)) return reply({ t: 'error', error: 'You are banned from that server.' });
    if (!s.members.includes(u.id)) {
      s.members.push(u.id);
      if (s.sysChannel && (!s.sysFlags || s.sysFlags.welcome !== false) && channelIds(s).has(s.sysChannel)) {
        const m = { id: rid(16), authorId: u.id, ts: Date.now(), text: '', sys: 'join', reactions: {}, burst: {} };
        pushMessage(s.sysChannel, m);
        setTimeout(() => sendMany(s.members, { t: 'msg.create', ch: s.sysChannel, msg: m }), 50);
      }
      persist();
    }
    sendTo(u.id, readyPayload(u.id));
    broadcastServer(s);
    reply({ t: 'joined', sid: s.id });
  },
  'invite.reset'(u, d) {
    const s = db.servers[d.sid];
    if (!s || s.owner !== u.id) return;
    s.invite = rid(8); persist(); broadcastServer(s);
  },
  typing(u, d) {
    if (!canUse(u.id, d.ch)) return;
    sendMany(audience(d.ch).filter((x) => x !== u.id), { t: 'typing', ch: d.ch, uid: u.id });
  },
  profile(u, d) {
    const before = presenceOf(u.id);
    u.profile = cleanProfile(d.profile, u.profile); persist();
    const pub = publicUser(u);
    sendMany(contactsOf(u.id), { t: 'user.update', user: pub });
    if (before !== pub.status) sendMany(contactsOf(u.id), { t: 'presence', id: u.id, status: pub.status });
  },
  'friend.request'(u, d, reply) {
    const name = str(d.username, 40).toLowerCase().replace(/^@/, '').trim();
    const t = d.uid ? db.users[d.uid] : Object.values(db.users).find((x) => x.username === name);
    if (!t || t.id === u.id) return reply({ t: 'friend.result', ok: false, error: t ? 'You can\'t add yourself.' : 'Hm, didn\'t work. Double check that the username is correct.' });
    if ((u.friends || []).includes(t.id)) return reply({ t: 'friend.result', ok: false, error: 'You\'re already friends with that user!' });
    const incoming = (u.pending || []).find((p) => p.id === t.id && p.dir === 'in');
    if (incoming) return HANDLERS['friend.accept'](u, { uid: t.id }, reply);
    u.pending = (u.pending || []).filter((p) => p.id !== t.id).concat({ id: t.id, dir: 'out' });
    t.pending = (t.pending || []).filter((p) => p.id !== u.id).concat({ id: u.id, dir: 'in' });
    persist(); sendFriends(u.id); sendFriends(t.id);
    reply({ t: 'friend.result', ok: true, name: t.profile.name });
  },
  'friend.accept'(u, d, reply) {
    const t = db.users[d.uid];
    if (!t || !(u.pending || []).some((p) => p.id === t.id && p.dir === 'in')) { sendFriends(u.id); return; }
    unlink(u, t);
    u.friends.push(t.id); t.friends.push(u.id);
    persist(); sendFriends(u.id); sendFriends(t.id);
    if (reply) reply({ t: 'friend.result', ok: true, accepted: true, name: t.profile.name });
  },
  'friend.remove'(u, d) {
    const t = db.users[d.uid];
    if (!t) return;
    unlink(u, t); persist(); sendFriends(u.id); sendFriends(t.id);
  },
  'user.find'(u, d, reply) {
    const name = str(d.username, 40).toLowerCase().replace(/^@/, '');
    const f = Object.values(db.users).find((x) => x.username === name);
    reply({ t: 'user.found', ref: d.ref, user: f ? publicUser(f) : null });
  }
};

/* ---------------------------------------------------------------- HTTP */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const STATIC_DIRS = ['', 'css', 'js', 'assets'];
const hits = new Map();
function limited(ip, n = 20) {
  const now = Date.now(), rec = hits.get(ip) || { n: 0, at: now };
  if (now - rec.at > 60000) { rec.n = 0; rec.at = now; }
  rec.n += 1; hits.set(ip, rec);
  return rec.n > n;
}
function originOk(origin) { return !ORIGINS.length || !origin || ORIGINS.includes(origin); }
function sendJson(res, code, body, origin) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': originOk(origin) && origin ? origin : ORIGINS.length ? ORIGINS[0] : '*', 'Vary': 'Origin', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 20000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); } });
  });
}
const USERNAME_RE = /^[a-z0-9_.]{2,32}$/;
async function api(req, res, url) {
  const origin = req.headers.origin;
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': originOk(origin) && origin ? origin : '*', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' });
    return res.end();
  }
  if (!originOk(origin)) return sendJson(res, 403, { error: 'This site is not allowed to use this server.' }, origin);
  if (url.pathname === '/api/info') return sendJson(res, 200, { app: 'chudcord', version: 1, users: Object.keys(db.users).length }, origin);
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed' }, origin);
  const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress;
  if (limited(ip)) return sendJson(res, 429, { error: 'Too many attempts. Wait a minute and try again.' }, origin);
  const b = await readBody(req);
  if (url.pathname === '/api/guest') {
    const name = str(b.name, 32).trim();
    if (!name) return sendJson(res, 400, { error: 'Pick a display name.' }, origin);
    let username; do { username = 'guest_' + crypto.randomInt(1000, 99999); } while (Object.values(db.users).some((u) => u.username === username));
    const u = { id: 'u' + rid(10), kind: 'guest', username, createdAt: Date.now(), profile: cleanProfile(Object.assign({}, b.profile, { name })) };
    db.users[u.id] = u;
    return sendJson(res, 200, { token: newSession(u.id), user: publicUser(u) }, origin);
  }
  if (url.pathname === '/api/register') {
    const username = str(b.username, 40).trim().toLowerCase();
    const pw = typeof b.password === 'string' ? b.password : '';
    if (!USERNAME_RE.test(username)) return sendJson(res, 400, { error: 'Usernames are 2–32 characters: letters, numbers, _ and . only.' }, origin);
    if (username.startsWith('guest_')) return sendJson(res, 400, { error: 'Usernames can\'t start with guest_.' }, origin);
    if (pw.length < 8 || pw.length > 200) return sendJson(res, 400, { error: 'Passwords need at least 8 characters.' }, origin);
    if (Object.values(db.users).some((u) => u.username === username)) return sendJson(res, 409, { error: 'That username is taken.' }, origin);
    const u = { id: 'u' + rid(10), kind: 'account', username, pw: hashPassword(pw), createdAt: Date.now(), profile: cleanProfile(Object.assign({}, b.profile, { name: str(b.name, 32).trim() || username })) };
    db.users[u.id] = u;
    return sendJson(res, 200, { token: newSession(u.id), user: publicUser(u) }, origin);
  }
  if (url.pathname === '/api/login') {
    const username = str(b.username, 40).trim().toLowerCase();
    const u = Object.values(db.users).find((x) => x.username === username && x.kind === 'account');
    if (!u || !checkPassword(typeof b.password === 'string' ? b.password : '', u.pw)) return sendJson(res, 401, { error: 'Login or password is invalid.' }, origin);
    return sendJson(res, 200, { token: newSession(u.id), user: publicUser(u) }, origin);
  }
  if (url.pathname === '/api/logout') {
    if (typeof b.token === 'string') { delete db.sessions[sha(b.token)]; persist(); }
    return sendJson(res, 200, { ok: true }, origin);
  }
  return sendJson(res, 404, { error: 'Not found' }, origin);
}
function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
  const dir = path.dirname(rel) === '.' ? '' : path.dirname(rel);
  const ext = path.extname(rel).toLowerCase();
  if (!STATIC_DIRS.includes(dir) || !MIME[ext] || rel.includes('..') || rel.startsWith('.')) { res.writeHead(404); return res.end('Not found'); }
  const file = path.join(STATIC_ROOT, rel);
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[ext], 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' });
    res.end(data);
  });
}
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/api/')) return api(req, res, url).catch((e) => { console.error(e); sendJson(res, 500, { error: 'Server error' }); });
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  serveStatic(req, res, url);
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_MSG_BYTES + 512 * 1024 });
wss.on('connection', (ws, req) => {
  if (!originOk(req.headers.origin)) { ws.close(4003, 'origin'); return; }
  let user = null;
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  const reply = (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  const authTimer = setTimeout(() => { if (!user) ws.close(4001, 'auth'); }, 10000);
  let budget = 30, last = Date.now();
  ws.on('message', (raw) => {
    // Simple flood control: about 10 actions a second, bursts of 30.
    const now = Date.now(); budget = Math.min(30, budget + (now - last) / 100); last = now;
    if (budget < 1) return reply({ t: 'error', error: 'You are doing that too fast.' });
    budget -= 1;
    let d; try { d = JSON.parse(raw); } catch { return; }
    if (!d || typeof d.t !== 'string') return;
    if (!user) {
      if (d.t !== 'auth') return;
      user = userFromToken(d.token);
      if (!user) { reply({ t: 'auth.failed' }); ws.close(4001, 'auth'); return; }
      clearTimeout(authTimer);
      const wasOffline = presenceOf(user.id) === 'offline';
      if (!clients.has(user.id)) clients.set(user.id, new Set());
      clients.get(user.id).add(ws);
      reply(readyPayload(user.id));
      if (wasOffline && presenceOf(user.id) !== 'offline') sendMany(contactsOf(user.id), { t: 'presence', id: user.id, status: presenceOf(user.id) });
      return;
    }
    const h = HANDLERS[d.t];
    if (h) { try { h(user, d, reply); } catch (e) { console.error('handler', d.t, e); } }
  });
  ws.on('close', () => {
    clearTimeout(authTimer);
    if (!user) return;
    const set = clients.get(user.id);
    if (set) { set.delete(ws); if (!set.size) clients.delete(user.id); }
    if (presenceOf(user.id) === 'offline') sendMany(contactsOf(user.id), { t: 'presence', id: user.id, status: 'offline' });
  });
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 30000);

server.listen(PORT, () => console.log(`chudcord server on http://localhost:${PORT}`));
process.on('SIGTERM', () => { clearTimeout(saveTimer); fs.writeFileSync(DB_FILE, JSON.stringify(db)); process.exit(0); });
