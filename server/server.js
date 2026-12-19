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
 *   GIPHY_KEY  Giphy API key for the GIF search proxy (/api/gif). Live provider.
 *   TENOR_KEY  Optional old Tenor API key for /api/gif. Google closed the public Tenor API on June 30, 2026.
 *
 * Routes for browsers:
 *   GET /api/info              server status
 *   GET /api/gif?q=...         GIF search (Giphy; an old Tenor key is tried first only if set)
 *   GET /api/preview?url=...   Open Graph link preview for a public web page
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dns = require('dns').promises;
const net = require('net');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const STATIC_ROOT = path.join(__dirname, '..');
const ORIGINS = (process.env.ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
const MAX_MSG_BYTES = 3 * 1024 * 1024;     // one message, attachments included
const MAX_PER_CHANNEL = 500;               // messages kept per channel
const HISTORY_ON_READY = 150;              // messages sent per channel on connect
const TENOR_KEY = (process.env.TENOR_KEY || '').trim();
const GIPHY_KEY = (process.env.GIPHY_KEY || '').trim();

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

const PROFILE_KEYS = { name: 32, pronouns: 40, color: 7, banner: 7, bio: 300, customEmoji: 8, customText: 128, clan: 4, nameFont: 20, nameEffect: 20, nameC1: 7, nameC2: 7, decoration: 20, nameplate: 20, frame: 20, profileEffect: 20, themeP: 7, themeS: 7 };
function cleanProfile(p, prev = {}) {
  const out = Object.assign({}, prev);
  if (!p || typeof p !== 'object') return out;
  for (const [k, max] of Object.entries(PROFILE_KEYS)) if (typeof p[k] === 'string') out[k] = p[k].slice(0, max);
  for (const k of ['color', 'banner', 'nameC1', 'nameC2', 'themeP', 'themeS']) if (out[k] && !isColor(out[k])) delete out[k];
  if (typeof p.themeOn === 'boolean') out.themeOn = p.themeOn;
  if (typeof p.avatarImg === 'string') out.avatarImg = p.avatarImg.startsWith('data:image/') && p.avatarImg.length < 300000 ? p.avatarImg : '';
  if (typeof p.bannerImg === 'string') {
    const isGif = p.bannerImg.startsWith('data:image/gif;');
    const ok = isGif
      ? p.bannerImg.length <= 2000000 && /^data:image\/gif;base64,R0lGOD[dl]h[A-Za-z0-9+/]*={0,2}$/.test(p.bannerImg)
      : p.bannerImg.length <= 300000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(p.bannerImg);
    out.bannerImg = ok ? p.bannerImg : '';
  }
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
  const list = (v, cap, len) => (Array.isArray(v) ? v : []).slice(0, cap).map((x) => str(x, len)).filter(Boolean);
  s.boosts = Math.max(0, Math.min(1000, Math.floor(Number(src.boosts !== undefined ? src.boosts : prev.boosts) || 0)));
  s.banner = str(src.banner, 24).replace(/[^a-z0-9-]/g, '');
  const slugList = (v, cap, len) => (Array.isArray(v) ? v : []).slice(0, cap).map((x) => str(x, len).toLowerCase().replace(/[^a-z0-9-]/g, '')).filter(Boolean);
  s.traits = slugList(src.traits, 5, 24);
  s.games = slugList(src.games, 12, 32);
  s.tag = str(src.tag, 4).toUpperCase().replace(/[^A-Z0-9]/g, '');
  s.tagIcon = /^tag-\d{1,3}$/.test(src.tagIcon || '') ? src.tagIcon : '';
  const expr = (v, cap) => (Array.isArray(v) ? v : []).slice(0, cap).map((e) => ({ name: str(e && e.name, 20).replace(/[^a-zA-Z0-9_]/g, '').toLowerCase(), emoji: str(e && e.emoji, 8) })).filter((e) => e.name.length >= 2 && e.emoji);
  s.emojis = expr(src.emojis, 100);
  s.stickers = expr(src.stickers, 50);
  const kinds = ['ping', 'ding', 'join', 'leave', 'crab', 'drum', 'fanfare', 'boom', 'sad'];
  s.sounds = (Array.isArray(src.sounds) ? src.sounds : []).slice(0, 24).map((e) => ({ name: str(e && e.name, 30), emoji: str(e && e.emoji, 8) || '🔊', kind: kinds.includes(e && e.kind) ? e.kind : 'ping' })).filter((e) => e.name);
  s.apps = slugList(src.apps, 12, 24);
  const bools = (obj, keys, prevObj) => { const o = {}; for (const k of keys) o[k] = !!(obj && typeof obj === 'object' ? obj[k] : (prevObj && prevObj[k])); return o; };
  s.safety = bools(src.safety, ['raid', 'mentionSpam', 'explicit', 'dmScan'], prev.safety);
  s.access = bools(src.access, ['inviteOnly', 'approve'], prev.access);
  s.onboarding = src.onboarding !== false;
  s.webPage = !!src.webPage;
  s.createdAt = Number(src.createdAt) > 0 ? Number(src.createdAt) : (Number(prev.createdAt) || Date.now());
  s.template = str(src.template, 40);
  s.boostLog = (Array.isArray(src.boostLog) ? src.boostLog : []).slice(0, 20).map((e) => ({ kind: e && e.kind === 'level' ? 'level' : 'boost', level: Math.max(1, Math.min(3, Math.floor(Number(e && e.level) || 1))), text: str(e && e.text, 160) || 'Boost applied.', at: Number(e && e.at) || Date.now() }));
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
  return { id: s.id, owner: s.owner, name: s.name, icon: s.icon, color: s.color, description: s.description || '', members: s.members, categories: s.categories, invite: s.invite, sysChannel: s.sysChannel || '', sysFlags: s.sysFlags, defNotif: s.defNotif, automod: s.automod, everyonePerms: s.everyonePerms, bans: s.bans || [], timeouts: s.timeouts || {}, boosts: s.boosts || 0, banner: s.banner || '', traits: s.traits || [], games: s.games || [], tag: s.tag || '', tagIcon: s.tagIcon || '', emojis: s.emojis || [], stickers: s.stickers || [], sounds: s.sounds || [], apps: s.apps || [], safety: s.safety || {}, access: s.access || {}, onboarding: s.onboarding !== false, webPage: !!s.webPage, createdAt: s.createdAt || 0, template: s.template || '', boostLog: s.boostLog || [] };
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
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8', '.webmanifest': 'application/manifest+json' };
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

/* ---------------------------------------------------------------- GIF search proxy
 * GET /api/gif?q=cats  or  GET /api/gif?trending=1
 * Giphy is the live provider; an old Tenor key is tried first only when TENOR_KEY is set.
 * Keys stay on the server (GIPHY_KEY, optional TENOR_KEY). Results are cached for 10 minutes. */
const gifCache = new Map();
const cleanGifUrl = (u) => (typeof u === 'string' && /^https:\/\/([a-z0-9-]+\.)*(tenor\.com|giphy\.com)\//i.test(u) ? u : '');
const cleanGifText = (t) => String(t || 'GIF').replace(/\s+/g, ' ').trim().slice(0, 100) || 'GIF';
async function gifJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(7000), headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
async function tenorGifs(q, trending) {
  if (!TENOR_KEY) throw new Error('no Tenor key');
  const p = new URLSearchParams({ key: TENOR_KEY, client_key: 'chudcord_web', limit: '24', media_filter: 'tinygif,gif', contentfilter: 'high', locale: 'en_US' });
  if (!trending) p.set('q', q);
  const j = await gifJson('https://tenor.googleapis.com/v2/' + (trending ? 'featured' : 'search') + '?' + p.toString());
  const out = (Array.isArray(j.results) ? j.results : []).map((it) => {
    const mf = it.media_formats || {};
    const full = mf.gif || mf.mediumgif || mf.tinygif || {};
    const tiny = mf.tinygif || full;
    const url = cleanGifUrl(full.url), prev = cleanGifUrl(tiny.url) || url;
    if (!url) return null;
    return { id: String(it.id || url).slice(0, 120), label: cleanGifText(it.content_description || it.title), url, prev, w: Number(full.dims && full.dims[0]) || 0, ht: Number(full.dims && full.dims[1]) || 0 };
  }).filter(Boolean);
  if (!out.length) throw new Error('no Tenor results');
  return out;
}
async function giphyGifs(q, trending) {
  if (!GIPHY_KEY) throw new Error('no Giphy key');
  const p = new URLSearchParams({ api_key: GIPHY_KEY, limit: '24', rating: 'pg-13', lang: 'en' });
  if (!trending) p.set('q', q);
  const j = await gifJson('https://api.giphy.com/v1/gifs/' + (trending ? 'trending' : 'search') + '?' + p.toString());
  const out = (Array.isArray(j.data) ? j.data : []).map((it) => {
    const im = it.images || {};
    const full = im.fixed_height || im.downsized || im.original || {};
    const small = im.fixed_height_small || im.downsized_small || im.fixed_height_downsampled || full;
    const url = cleanGifUrl(full.url), prev = cleanGifUrl(small.url) || url;
    if (!url) return null;
    return { id: String(it.id || url).slice(0, 120), label: cleanGifText(it.title || it.slug), url, prev, w: Number(full.width) || 0, ht: Number(full.height) || 0 };
  }).filter(Boolean);
  if (!out.length) throw new Error('no Giphy results');
  return out;
}
/* ---------------------------------------------------------------- link previews */
const previewCache = new Map();
const previewBlockedIps = new net.BlockList();
for (const [addr, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4], ['255.255.255.255', 32]
]) previewBlockedIps.addSubnet(addr, bits, 'ipv4');
for (const [addr, bits] of [
  ['::', 128], ['::', 96], ['64:ff9b::', 96], ['64:ff9b:1::', 48],
  ['100::', 64], ['2001:db8::', 32], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8]
]) previewBlockedIps.addSubnet(addr, bits, 'ipv6');
function previewIpPrivate(ip) {
  let v = String(ip || '').trim().toLowerCase();
  const zone = v.indexOf('%');
  if (zone >= 0) v = v.slice(0, zone);
  const kind = net.isIP(v);
  if (!kind) return true;
  return previewBlockedIps.check(v, kind === 6 ? 'ipv6' : 'ipv4');
}
async function previewCheckUrl(raw, base) {
  let u;
  try { u = new URL(raw, base); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password) return null;
  if (u.port && !((u.protocol === 'http:' && u.port === '80') || (u.protocol === 'https:' && u.port === '443'))) return null;
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === 'localhost' || /\.(localhost|local|internal|home\.arpa)$/.test(host)) return null;
  if (net.isIP(host)) return previewIpPrivate(host) ? null : u;
  let addrs;
  try { addrs = await dns.lookup(host, { all: true, verbatim: true }); } catch { return null; }
  if (!addrs.length || addrs.some((a) => previewIpPrivate(a.address))) return null;
  return u;
}
async function previewFetchHtml(startUrl) {
  let cur = await previewCheckUrl(startUrl);
  if (!cur) throw new Error('This address is not allowed.');
  for (let hop = 0; hop < 4; hop++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 6500);
    try {
      let r;
      try {
        r = await fetch(cur.href, {
          redirect: 'manual',
          signal: ctl.signal,
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ChudCordLinkPreview/1.0)', Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5', 'Accept-Language': 'en-US,en;q=0.8' }
        });
      } catch (e) {
        throw new Error(e && e.name === 'AbortError' ? 'The page took too long to answer.' : 'Could not reach that page.');
      }
      if (r.status >= 300 && r.status < 400) {
        try { if (r.body && r.body.cancel) await r.body.cancel(); } catch { /* ignore */ }
        const loc = r.headers.get('location');
        if (!loc) throw new Error('Bad redirect.');
        cur = await previewCheckUrl(loc, cur.href);
        if (!cur) throw new Error('Redirect target is not allowed.');
        continue;
      }
      if (!r.ok) throw new Error('The page answered with HTTP ' + r.status + '.');
      const ct = String(r.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('text/html') && !ct.includes('application/xhtml+xml')) throw new Error('That link is not a web page.');
      let label = 'utf-8';
      const cm = ct.match(/charset=["']?([\w-]+)/);
      if (cm) { try { new TextDecoder(cm[1]); label = cm[1]; } catch { /* keep utf-8 */ } }
      const dec = new TextDecoder(label);
      let html = '', total = 0;
      const reader = r.body && r.body.getReader ? r.body.getReader() : null;
      try {
        if (reader) {
          while (total < 300000) {
            const chunk = await reader.read();
            if (chunk.done) break;
            total += chunk.value.byteLength;
            html += dec.decode(chunk.value, { stream: true });
          }
          try { reader.cancel(); } catch { /* ignore */ }
        } else {
          html = String(await r.text()).slice(0, 300000);
        }
      } catch (e) {
        throw new Error(e && e.name === 'AbortError' ? 'The page took too long to answer.' : 'Could not read that page.');
      }
      return { html, url: cur.href };
    } finally { clearTimeout(timer); }
  }
  throw new Error('Too many redirects.');
}
function previewDecode(s) {
  return String(s == null ? '' : s)
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (m, n) => { try { return String.fromCodePoint(Math.min(0x10ffff, Number(n))); } catch { return ''; } })
    .replace(/&#x([0-9a-f]+);/gi, (m, n) => { try { return String.fromCodePoint(Math.min(0x10ffff, parseInt(n, 16))); } catch { return ''; } });
}
function previewParseHtml(html, baseUrl) {
  const meta = {};
  const re = /<meta\b[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const tag = m[0];
    const attr = (name) => {
      const am = tag.match(new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s"\'>]+))', 'i'));
      return am ? previewDecode(am[1] != null ? am[1] : am[2] != null ? am[2] : am[3]) : '';
    };
    const key = (attr('property') || attr('name') || attr('itemprop')).toLowerCase();
    const val = attr('content').trim();
    if (key && val && !Object.prototype.hasOwnProperty.call(meta, key)) meta[key] = val;
  }
  let title = meta['og:title'] || meta['twitter:title'] || '';
  if (!title) { const tm = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i); if (tm) title = previewDecode(tm[1]); }
  const desc = meta['og:description'] || meta['twitter:description'] || meta['description'] || '';
  const abs = (v) => { if (!v) return ''; try { const u = new URL(v, baseUrl); return /^https?:$/.test(u.protocol) ? u.href.slice(0, 600) : ''; } catch { return ''; } };
  const image = abs(meta['og:image:secure_url'] || meta['og:image'] || meta['og:image:url'] || meta['twitter:image'] || meta['twitter:image:src'] || meta['image'] || '');
  const provider = meta['og:site_name'] || meta['application-name'] || '';
  let color = (meta['theme-color'] || '').trim();
  if (!/^#[0-9a-f]{6}$/i.test(color)) color = '';
  const clean = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
  return { title: clean(title, 160), desc: clean(desc, 320), image, provider: clean(provider, 80), color };
}
async function apiPreview(res, url, origin) {
  const raw = String(url.searchParams.get('url') || '').trim();
  if (!raw || raw.length > 2000) return sendJson(res, 400, { error: 'Missing or invalid url.' }, origin);
  const key = raw.slice(0, 1000);
  const hit = previewCache.get(key);
  if (hit && Date.now() - hit.ts < 30 * 60 * 1000) return sendJson(res, 200, { ok: true, preview: hit.preview }, origin);
  let page;
  try { page = await previewFetchHtml(raw); } catch (e) { return sendJson(res, 422, { error: String((e && e.message) || 'Could not fetch that page.').slice(0, 120) }, origin); }
  const host = new URL(page.url).hostname.replace(/^www\./i, '');
  const m = previewParseHtml(page.html, page.url);
  if (!m.title && !m.desc && !m.image) return sendJson(res, 422, { error: 'That page has no preview information.' }, origin);
  const preview = { url: page.url.slice(0, 1000), provider: m.provider || host, title: m.title || host, desc: m.desc, image: m.image || '', color: m.color || '' };
  if (previewCache.size > 200) previewCache.clear();
  previewCache.set(key, { ts: Date.now(), preview });
  return sendJson(res, 200, { ok: true, preview }, origin);
}
async function apiGif(res, url, origin) {
  const q = String(url.searchParams.get('q') || '').trim().slice(0, 60);
  const trending = url.searchParams.get('trending') === '1';
  if (!q && !trending) return sendJson(res, 400, { error: 'Missing q' }, origin);
  const key = trending ? '__trend' : q.toLowerCase();
  const hit = gifCache.get(key);
  if (hit && Date.now() - hit.ts < 10 * 60 * 1000) return sendJson(res, 200, hit.body, origin);
  const save = (body) => { if (gifCache.size > 200) gifCache.clear(); gifCache.set(key, { ts: Date.now(), body }); return sendJson(res, 200, body, origin); };
  let note = '';
  try {
    const results = await tenorGifs(q, trending);
    return save({ source: 'tenor', results, note: '' });
  } catch (e) {
    if (TENOR_KEY) note = 'Tenor did not answer, so these come from Giphy.';
    else if (GIPHY_KEY) note = 'These come from Giphy.';
  }
  try {
    const results = await giphyGifs(q, trending);
    return save({ source: 'giphy', results, note });
  } catch (e) {
    return sendJson(res, 503, { error: 'GIF search is not available right now. Set TENOR_KEY or GIPHY_KEY on the server, or add keys in js/config.js.' }, origin);
  }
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
  if (url.pathname === '/api/gif') {
    if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed' }, origin);
    const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress;
    if (limited('gif|' + ip, 60)) return sendJson(res, 429, { error: 'Too many GIF searches. Wait a minute and try again.' }, origin);
    return apiGif(res, url, origin);
  }
  if (url.pathname === '/api/preview') {
    if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed' }, origin);
    const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress;
    if (limited('preview|' + ip, 30)) return sendJson(res, 429, { error: 'Too many link previews. Wait a minute and try again.' }, origin);
    return apiPreview(res, url, origin);
  }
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
  let rel;
  try { rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html'; } catch { res.writeHead(404); return res.end('Not found'); }
  const segs = rel.split('/');
  const allowed = segs.length === 1 ? STATIC_DIRS.includes('') : STATIC_DIRS.includes(segs[0]);
  const ext = path.extname(rel).toLowerCase();
  if (!allowed || !MIME[ext] || rel.includes('..') || segs.some((x) => !x || x.startsWith('.'))) { res.writeHead(404); return res.end('Not found'); }
  const file = path.join(STATIC_ROOT, rel);
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[ext], 'Cache-Control': ['.html', '.css', '.js'].includes(ext) ? 'no-cache' : 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' });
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
