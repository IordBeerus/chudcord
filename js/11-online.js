'use strict';
/* ============================================================================
   Online mode: real accounts, servers, messages, DMs, friends, presence and
   typing through the chudcord server (server/server.js). Without a server the
   app keeps working offline exactly as before.
   ========================================================================== */

const SESSION_KEY = 'chudcord-session';
const ONLINE_STORE = 'chudcord-online-v1';
const MODE_KEY = 'chudcord-mode';
const LOCAL_BOTS = ['rencord', 'bors', 'rustfmt'];
const ONLINE = { url: '', token: '', ws: null, me: null, ready: false, synced: null, retry: 0, timer: 0, syncTimer: 0, users: new Set(), adoptProfile: false, typingSent: 0, closing: false };
const isOnline = () => !!ONLINE.token;

function readJson(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }
function writeJson(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch { return false; } }
function cleanUrl(u) { return String(u || '').trim().replace(/\/+$/, ''); }

/* ---------- ids: the server's id for me <-> the app's 'you' ---------- */
const ID_KEYS = new Set(['authorId', 'owner', 'uid', 'userId', 'by']);
const NO_MAP_KEYS = new Set(['words', 'tags', 'wave', 'perms', 'everyonePerms', 'url']);
function mapIds(v, from, to) {
  if (Array.isArray(v)) return v.map((x) => (x === from ? to : mapIds(x, from, to)));
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) {
      if (NO_MAP_KEYS.has(k)) o[k] = x;
      else if (ID_KEYS.has(k) && x === from) o[k] = to;
      else if (k === 'text' && typeof x === 'string') o[k] = x.split(`<@${from}>`).join(`<@${to}>`);
      else if (k === 'timeouts' && x && typeof x === 'object' && !Array.isArray(x)) o[k] = Object.fromEntries(Object.entries(x).map(([a, b]) => [a === from ? to : a, b]));
      else o[k] = mapIds(x, from, to);
    }
    return o;
  }
  return v;
}
const toLocal = (v) => (ONLINE.me ? mapIds(v, ONLINE.me.id, 'you') : v);
const toRemote = (v) => (ONLINE.me ? mapIds(v, 'you', ONLINE.me.id) : v);
function localKey(key) {
  if (!key.startsWith('dm:')) return key;
  const pair = key.slice(3).split('|');
  const other = pair.find((x) => x !== ONLINE.me.id) || pair[0];
  return 'dm:' + other;
}
function remoteKey(key) {
  if (!key.startsWith('dm:')) return key;
  return 'dm:' + [ONLINE.me.id, key.slice(3)].sort().join('|');
}
function isOnlineKey(key) {
  if (key.startsWith('th:')) return false;
  if (key.startsWith('dm:')) return ONLINE.users.has(key.slice(3));
  const info = chInfo(key);
  return !!(info && info.server);
}

/* ---------- people ---------- */
const COS_OK = { nameFont: () => NAME_FONTS.map((x) => x[0]), nameEffect: () => NAME_EFFECTS.map((x) => x[0]), decoration: () => DECORATIONS.map((x) => x[0]), nameplate: () => NAMEPLATES.map((x) => x[0]), frame: () => FRAMES.map((x) => x[0]), profileEffect: () => PROFILE_EFFECTS.map((x) => x[0]) };
function addUser(pub) {
  if (!pub || !pub.id) return;
  if (ONLINE.me && pub.id === ONLINE.me.id) { ONLINE.me = pub; return; }
  const p = Object.assign({}, pub.profile);
  for (const [k, list] of Object.entries(COS_OK)) if (p[k] && !list().includes(p[k])) delete p[k];
  for (const k of ['color', 'banner', 'nameC1', 'nameC2', 'themeP', 'themeS']) if (p[k] && !/^#[0-9a-f]{6}$/i.test(p[k])) delete p[k];
  const prev = USERS[pub.id] || {};
  USERS[pub.id] = {
    name: p.name || pub.username, username: pub.username, avatar: '', avatarImg: typeof p.avatarImg === 'string' && p.avatarImg.startsWith('data:image/') ? p.avatarImg : '', bannerImg: bannerImgOk(p.bannerImg) ? p.bannerImg : '',
    color: p.color || '#5865f2', banner: p.banner || p.color || '#5865f2', bio: p.bio || '', pronouns: p.pronouns || '', roles: prev.roles || [],
    status: pub.status || prev.status || 'offline', device: 'desktop', since: pub.since, guest: !!pub.guest, online: true,
    activity: p.customText || p.customEmoji ? { type: 'custom', emoji: p.customEmoji || '', text: p.customText || '' } : null,
    clan: p.clan ? { tag: p.clan.slice(0, 4).toUpperCase(), icon: '🏷️' } : null,
    badges: pub.guest ? [] : ['✅'], profile: p
  };
  ONLINE.users.add(pub.id);
}
function profilePayload() {
  const p = state.config.profile;
  const out = {};
  for (const k of ['name', 'pronouns', 'color', 'banner', 'bio', 'customEmoji', 'customText', 'clan', 'nameFont', 'nameEffect', 'nameC1', 'nameC2', 'decoration', 'nameplate', 'frame', 'profileEffect', 'themeOn', 'themeP', 'themeS', 'status']) out[k] = p[k];
  out.avatarImg = p.avatarImg && p.avatarImg.length < 290000 ? p.avatarImg : '';
  out.bannerImg = bannerImgOk(p.bannerImg) ? p.bannerImg : '';
  return out;
}

/* ---------- what has been synced, to work out what changed ---------- */
function msgEntry(m) {
  const mine = (bag) => Object.entries(bag || {}).filter(([, u]) => Array.isArray(u) && u.includes('you')).map(([e]) => e).sort().join('\u0001');
  const vote = m.poll ? m.poll.answers.findIndex((a) => (a.v || []).includes('you')) : -1;
  return { a: m.authorId, t: m.text || '', p: !!m.pinned, d: !!m.deleted, r: mine(m.reactions), b: mine(m.burst), v: vote, e: !!m.ephemeral };
}
function structOf(s) {
  const bans = (state.bans[s.id] || []).map((b) => ({ uid: b.uid, reason: b.reason || '', at: b.at }));
  const to = Object.fromEntries(Object.entries(state.timeouts[s.id] || {}).filter(([, v]) => v > Date.now()));
  return {
    id: s.id, name: s.name, icon: s.icon, color: s.color, description: s.description || '', sysChannel: s.sysChannel || '', sysFlags: s.sysFlags, defNotif: s.defNotif, automod: s.automod, everyonePerms: s.everyonePerms,
    boosts: boostSpent(s), banner: s.banner || '', traits: s.traits || [], games: s.games || [], tag: s.tag || '', tagIcon: s.tagIcon || '', emojis: s.emojis || [], stickers: s.stickers || [], sounds: s.sounds || [], apps: s.apps || [], safety: s.safety || {}, access: s.access || {}, onboarding: s.onboarding !== false, webPage: !!s.webPage, createdAt: Number(s.createdAt) || 0, template: s.template || '', boostLog: s.boostLog || [],
    members: s.members.filter((m) => !LOCAL_BOTS.includes(m)), bans, timeouts: to,
    categories: s.categories.map((c) => ({ id: c.id, name: c.name, channels: c.channels.map((ch) => { const o = { id: ch.id, name: ch.name, type: ch.type, topic: ch.topic || '' }; if (ch.stage) o.stage = true; if (ch.nsfw) o.nsfw = true; if (ch.slowmode) o.slowmode = ch.slowmode; if (ch.tags) o.tags = ch.tags; return o; }) }))
  };
}
function syncView() {
  const v = { servers: {}, owners: {}, messages: {}, profile: JSON.stringify(profilePayload()), friends: state.friends.slice(), pending: state.pending.map((p) => p.id + ':' + p.dir) };
  for (const s of state.servers) { v.servers[s.id] = JSON.stringify(structOf(s)); v.owners[s.id] = s.owner; }
  for (const [key, list] of Object.entries(state.messages)) {
    if (!isOnlineKey(key)) continue;
    const o = {};
    for (const m of list) o[m.id] = msgEntry(m);
    v.messages[key] = o;
  }
  return v;
}
function stripLocal(m) {
  const o = Object.assign({}, m);
  for (const k of ['reactions', 'burst', 'pinned', 'history', 'deleted', 'edited', 'ephemeral', 'pending']) delete o[k];
  return o;
}
function diffOps() {
  const prev = ONLINE.synced, cur = syncView(), ops = [];
  if (!prev) return ops;
  for (const id of Object.keys(cur.servers)) {
    const s = serverById(id);
    if (!(id in prev.servers)) ops.push({ t: 'server.create', server: toRemote(structOf(s)) });
    else if (cur.servers[id] !== prev.servers[id]) ops.push({ t: 'server.update', server: toRemote(structOf(s)) });
  }
  for (const id of Object.keys(prev.servers)) if (!(id in cur.servers)) ops.push({ t: prev.owners[id] === 'you' || !prev.owners[id] ? 'server.delete' : 'server.leave', sid: id });
  for (const [key, C] of Object.entries(cur.messages)) {
    const P = prev.messages[key] || {};
    const rk = remoteKey(key);
    const list = msgs(key);
    for (const [id, c] of Object.entries(C)) {
      const p = P[id];
      if (!p) {
        if (c.a === 'you' && !c.e && !c.d) { const m = list.find((x) => x.id === id); if (m) ops.push({ t: 'msg.create', ch: rk, msg: toRemote(stripLocal(m)) }); }
        continue;
      }
      if (c.d && !p.d) { ops.push({ t: 'msg.delete', ch: rk, id }); continue; }
      if (c.t !== p.t && c.a === 'you') ops.push({ t: 'msg.edit', ch: rk, id, text: toRemote({ text: c.t }).text });
      if (c.p !== p.p) ops.push({ t: 'msg.pin', ch: rk, id, pinned: c.p });
      for (const [field, kind] of [['r', 'reactions'], ['b', 'burst']]) {
        const a = new Set(p[field] ? p[field].split('\u0001') : []), b = new Set(c[field] ? c[field].split('\u0001') : []);
        for (const e of b) if (!a.has(e)) ops.push({ t: 'msg.react', ch: rk, id, kind, emoji: e, on: true });
        for (const e of a) if (!b.has(e)) ops.push({ t: 'msg.react', ch: rk, id, kind, emoji: e, on: false });
      }
      if (c.v !== p.v) ops.push({ t: 'msg.vote', ch: rk, id, i: c.v });
    }
    for (const id of Object.keys(P)) if (!(id in C) && !P[id].d && !P[id].e) ops.push({ t: 'msg.delete', ch: rk, id });
  }
  if (cur.profile !== prev.profile) ops.push({ t: 'profile', profile: JSON.parse(cur.profile) });
  for (const id of cur.friends) if (!prev.friends.includes(id)) ops.push({ t: 'friend.accept', uid: id });
  for (const id of prev.friends) if (!cur.friends.includes(id)) ops.push({ t: 'friend.remove', uid: id });
  const curPend = new Set(cur.pending.map((x) => x.split(':')[0]));
  for (const x of prev.pending) { const id = x.split(':')[0]; if (!curPend.has(id) && !cur.friends.includes(id)) ops.push({ t: 'friend.remove', uid: id }); }
  return ops;
}
function wsSend(m) { if (ONLINE.ws && ONLINE.ws.readyState === 1) ONLINE.ws.send(JSON.stringify(m)); }
function flushSync() {
  clearTimeout(ONLINE.syncTimer); ONLINE.syncTimer = 0;
  if (!ONLINE.ready) return;
  const ops = diffOps();
  ONLINE.synced = syncView();
  ops.forEach(wsSend);
}
function queueSync() { if (!ONLINE.syncTimer) ONLINE.syncTimer = setTimeout(flushSync, 40); }
// Keep the synced copy in step with changes that came from the server, so they are not sent back.
function syncedSetMsg(key, m) { if (!ONLINE.synced) return; (ONLINE.synced.messages[key] || (ONLINE.synced.messages[key] = {}))[m.id] = msgEntry(m); }
function syncedDelMsg(key, id) { if (ONLINE.synced && ONLINE.synced.messages[key]) delete ONLINE.synced.messages[key][id]; }

/* ---------- saving while online ---------- */
const ONLINE_STATE_KEYS = ['servers', 'messages', 'dms', 'friends', 'pending', 'unread', 'folders', 'order', 'route', 'threads', 'pinnedCh', 'saved', 'reminders', 'events', 'lastChannel', 'collapsed', 'muted', 'bans', 'timeouts', 'audit', 'blocked', 'nicknames', 'roleEdits'];
let onlineSaveTimer = 0;
const offlineSave = save;
save = function (now = false) {
  if (!isOnline()) return offlineSave(now);
  queueSync();
  const run = () => {
    onlineSaveTimer = 0;
    const cache = { v: 1, url: ONLINE.url, me: ONLINE.me, users: [...ONLINE.users].map((id) => ({ id, u: USERS[id] })) };
    for (const k of ONLINE_STATE_KEYS) cache[k] = state[k];
    cache.messages = Object.fromEntries(Object.entries(state.messages).map(([k, l]) => [k, l.slice(-150)]));
    if (!writeJson(ONLINE_STORE, cache)) { delete cache.messages; writeJson(ONLINE_STORE, cache); }
    // Settings (theme, profile and so on) stay shared with offline mode.
    const off = readJson(STORE_KEY);
    if (off && off.v === 2) { off.config = state.config; off.boostAvail = state.boostAvail; off.boostPromoClosed = state.boostPromoClosed; writeJson(STORE_KEY, off); }
  };
  if (now) { clearTimeout(onlineSaveTimer); run(); return; }
  if (!onlineSaveTimer) onlineSaveTimer = setTimeout(run, 400);
};

if (state.config.meta && state.config.meta.appName === 'RustCord Web') state.config.meta.appName = 'ChudCord Web';

/* ---------- start-up: swap to the online copy before the app draws ---------- */
(function enterOnlineAtLoad() {
  const sess = readJson(SESSION_KEY);
  if (!sess || !sess.token || !sess.url) return;
  ONLINE.url = sess.url; ONLINE.token = sess.token;
  const c = readJson(ONLINE_STORE);
  for (const k of ['servers', 'messages', 'dms', 'friends', 'pending', 'unread', 'folders', 'order', 'threads', 'pinnedCh', 'saved', 'reminders', 'events', 'lastChannel', 'collapsed', 'muted', 'bans', 'timeouts', 'audit', 'blocked', 'nicknames', 'roleEdits']) {
    state[k] = c && c.url === sess.url && c[k] !== undefined ? c[k] : (Array.isArray(state[k]) ? [] : {});
  }
  state.route = c && c.url === sess.url && c.route ? c.route : { kind: 'home' };
  if (c && c.url === sess.url) {
    ONLINE.me = c.me || null;
    for (const { id, u } of c.users || []) if (u) { USERS[id] = Object.assign(u, { status: 'offline' }); ONLINE.users.add(id); }
  }
  rebuildIndex();
})();

/* ---------- connection ---------- */
function onlineBar(text, kind) {
  let el = document.getElementById('onlineBar');
  if (!text) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'onlineBar'; document.body.appendChild(el); }
  el.className = 'online-bar ' + (kind || '');
  el.textContent = text;
}
function connect() {
  clearTimeout(ONLINE.timer);
  if (!isOnline()) return;
  let ws;
  try { ws = new WebSocket(ONLINE.url.replace(/^http/, 'ws') + '/ws'); } catch { scheduleReconnect(); return; }
  ONLINE.ws = ws;
  ws.onopen = () => { ws.send(JSON.stringify({ t: 'auth', token: ONLINE.token })); };
  ws.onmessage = (ev) => {
    let d; try { d = JSON.parse(ev.data); } catch { return; }
    const h = INBOUND[d.t];
    if (h) { try { h(d); } catch (e) { console.error('online', d.t, e); } }
  };
  ws.onclose = () => {
    if (ONLINE.ws !== ws) return;
    ONLINE.ready = false; ONLINE.ws = null;
    for (const id of ONLINE.users) if (USERS[id]) USERS[id].status = 'offline';
    if (!ONLINE.closing && isOnline()) scheduleReconnect();
  };
}
function scheduleReconnect() {
  const wait = Math.min(30000, 1000 * 2 ** ONLINE.retry);
  ONLINE.retry += 1;
  onlineBar(`Connection lost. Reconnecting in ${Math.round(wait / 1000)}s…`, 'warn');
  ONLINE.timer = setTimeout(() => { onlineBar('Connecting…', 'warn'); connect(); }, wait);
}

/* ---------- messages from the server ---------- */
function applyServer(raw) {
  const s = toLocal(raw);
  const local = { id: s.id, owner: s.owner, name: s.name, icon: s.icon, color: s.color, description: s.description, members: s.members, categories: s.categories, invite: s.invite, sysChannel: s.sysChannel, sysFlags: s.sysFlags, defNotif: s.defNotif, automod: s.automod, everyonePerms: s.everyonePerms, boosts: s.boosts, banner: s.banner, traits: s.traits, games: s.games, tag: s.tag, tagIcon: s.tagIcon, emojis: s.emojis, stickers: s.stickers, sounds: s.sounds, apps: s.apps, safety: s.safety, access: s.access, onboarding: s.onboarding, webPage: s.webPage, createdAt: s.createdAt, template: s.template, boostLog: s.boostLog };
  normalizeServer(local);
  const i = state.servers.findIndex((x) => x.id === s.id);
  if (i >= 0) state.servers[i] = local; else { state.servers.push(local); if (!state.order.includes(s.id) && !state.folders.some((f) => f.servers.includes(s.id))) state.order.push(s.id); }
  state.bans[s.id] = s.bans || [];
  state.timeouts[s.id] = s.timeouts || {};
  // Drop any offline-only helper messages in this server's channels.
  for (const c of local.categories) for (const ch of c.channels) if (state.messages[ch.id]) state.messages[ch.id] = state.messages[ch.id].filter((m) => !LOCAL_BOTS.includes(m.authorId) || m.ephemeral);
  return local;
}
function removeServerLocal(sid) {
  const s = serverById(sid);
  if (!s) return;
  for (const c of s.categories) for (const ch of c.channels) { delete state.messages[ch.id]; delete state.unread[ch.id]; if (ONLINE.synced) delete ONLINE.synced.messages[ch.id]; }
  state.servers = state.servers.filter((x) => x.id !== sid);
  state.order = state.order.filter((x) => x !== sid);
  state.folders.forEach((f) => { f.servers = f.servers.filter((x) => x !== sid); });
  state.folders = state.folders.filter((f) => f.servers.length);
  if (ONLINE.synced) { delete ONLINE.synced.servers[sid]; delete ONLINE.synced.owners[sid]; }
  if (ui.voice.channelId && !chInfo(ui.voice.channelId)) disconnectVoice();
}
function refreshAfterChange(opts = {}) {
  rebuildIndex();
  const r = state.route;
  if ((r.kind === 'server' || r.kind === 'voice' || r.kind === 'guide') && !serverById(r.serverId)) { state.route = { kind: 'home' }; renderAll(); }
  else if (opts.all) renderAll();
  else { renderRail(); renderSidebar(); renderTitlebar(); updateTitle(); if ($('msgs') && opts.chat) renderMessages({ keep: true }); renderSidePanel(); }
  if (typeof refreshServerSettings === 'function') refreshServerSettings();
}
function setFriends(d) {
  (d.users || []).forEach(addUser);
  state.friends = toLocal(d.friends || []).filter((x) => USERS[x]);
  state.pending = (d.pending || []).filter((p) => p && USERS[p.id]).map((p) => ({ id: p.id, dir: p.dir === 'in' ? 'in' : 'out' }));
  if (ONLINE.synced) { ONLINE.synced.friends = state.friends.slice(); ONLINE.synced.pending = state.pending.map((p) => p.id + ':' + p.dir); }
}
const INBOUND = {
  ready(d) {
    const pending = ONLINE.synced ? diffOps() : [];
    ONLINE.retry = 0;
    const first = !ONLINE.me || ONLINE.me.id !== d.me.id;
    ONLINE.me = d.me;
    if (ONLINE.adoptProfile && d.me.profile) {
      const p = Object.assign({}, state.config.profile, d.me.profile);
      state.config.profile = p; state.config = sanitizeConfig(state.config); applyTheme();
      ONLINE.adoptProfile = false;
    }
    state.config.profile.username = d.me.username;
    d.users.forEach(addUser);
    const oldIds = {};
    for (const [k, l] of Object.entries(state.messages)) oldIds[k] = new Set(l.map((m) => m.id));
    const keepServers = new Set(d.servers.map((s) => s.id));
    for (const s of state.servers.slice()) if (!keepServers.has(s.id)) removeServerLocal(s.id);
    d.servers.forEach(applyServer);
    const next = {};
    for (const [k, v] of Object.entries(state.messages)) if (k.startsWith('th:')) next[k] = v;
    const dmTimes = [];
    for (const [key, list] of Object.entries(d.messages)) {
      const lk = localKey(key);
      next[lk] = list.map(toLocal);
      if (lk.startsWith('dm:')) dmTimes.push([lk.slice(3), list.length ? list[list.length - 1].ts : 0]);
      if (!first && oldIds[lk] && currentChannelId() !== lk) {
        const fresh = next[lk].filter((m) => !oldIds[lk].has(m.id) && m.authorId !== 'you');
        if (fresh.length) { const u = state.unread[lk] || { n: 0, m: 0, from: fresh[0].id }; u.n += fresh.length; if (lk.startsWith('dm:') || fresh.some(mentionsMe)) u.m += fresh.length; state.unread[lk] = u; }
      }
    }
    state.messages = next;
    dmTimes.sort((a, b) => b[1] - a[1]);
    state.dms = [...new Set(dmTimes.map((x) => x[0]).concat(state.dms.filter((id) => ONLINE.users.has(id))))];
    setFriends(d);
    rebuildIndex();
    ONLINE.synced = syncView();
    ONLINE.ready = true;
    onlineBar('');
    pending.forEach(wsSend);
    wsSend({ t: 'profile', profile: profilePayload() });
    save();
    refreshAfterChange({ all: true });
    checkInviteHash();
  },
  'auth.failed'() {
    toast('Your session expired. Please sign in again.', '🔑');
    leaveOnline(true);
  },
  'msg.create'(d) {
    flushSync();
    const key = localKey(d.ch), m = toLocal(d.msg);
    const list = msgs(key);
    const i = list.findIndex((x) => x.id === m.id);
    syncedSetMsg(key, m);
    if (i >= 0) { list[i] = Object.assign(list[i], m); delete list[i].pending; save(); if (currentChannelId() === key) renderMessages({ keep: true }); return; }
    if (m.authorId === 'you') { list.push(m); save(); if (currentChannelId() === key) renderMessages({ toBottom: true }); return; }
    ui.typing[key] = null;
    incoming(key, m);
  },
  'msg.update'(d) {
    flushSync();
    const key = localKey(d.ch), m = toLocal(d.msg);
    const list = msgs(key);
    const i = list.findIndex((x) => x.id === m.id);
    if (i < 0) return;
    const keep = list[i].history;
    list[i] = Object.assign({}, m, keep ? { history: keep } : {});
    syncedSetMsg(key, list[i]);
    save();
    if (currentChannelId() === key) renderMessages({ keep: true });
  },
  'msg.delete'(d) {
    flushSync();
    const key = localKey(d.ch);
    syncedDelMsg(key, d.id);
    const list = msgs(key), m = list.find((x) => x.id === d.id);
    if (!m) return;
    if (state.config.plugins.messageLogger && m.text && m.authorId !== 'you') m.deleted = true;
    else state.messages[key] = list.filter((x) => x.id !== d.id);
    if (m.deleted) syncedSetMsg(key, m);
    save();
    if (currentChannelId() === key) renderMessages({ keep: true });
  },
  'msg.blocked'(d) {
    const key = localKey(d.ch);
    state.messages[key] = msgs(key).filter((x) => x.id !== d.id);
    syncedDelMsg(key, d.id);
    const note = { id: uid(), authorId: 'you', ts: Date.now(), text: `Your message was blocked by **AutoMod** in **${d.server}** because it contains a word this server has blocked. Only you can see this.`, ephemeral: true };
    msgs(key).push(note); syncedSetMsg(key, note);
    save(); if (currentChannelId() === key) renderMessages({ toBottom: true });
  },
  error(d) {
    if (d.ref && d.ch) { const key = localKey(d.ch); state.messages[key] = msgs(key).filter((x) => x.id !== d.ref); syncedDelMsg(key, d.ref); save(); if (currentChannelId() === key) renderMessages({ keep: true }); }
    toast(d.error || 'Something went wrong.', '⚠️');
  },
  'server.update'(d) {
    flushSync();
    (d.users || []).forEach(addUser);
    const s = applyServer(d.server);
    if (ONLINE.synced) { ONLINE.synced.servers[s.id] = JSON.stringify(structOf(s)); ONLINE.synced.owners[s.id] = s.owner; }
    if (d.rejected) toast('Only the server owner can change that.', '🔒');
    save();
    refreshAfterChange({ chat: true });
  },
  'server.remove'(d) {
    const s = serverById(d.sid);
    if (!s) return;
    const name = s.name;
    removeServerLocal(d.sid);
    save();
    refreshAfterChange({ all: true });
    if (d.reason === 'kicked') toast(`You were kicked from ${name}.`, '👢');
    else if (d.reason === 'banned') toast(`You were banned from ${name}.`, '🔨');
    else if (d.reason === 'deleted' && s.owner !== 'you') toast(`${name} was deleted by its owner.`, '🗑️');
  },
  joined(d) { const s = serverById(d.sid); if (s) { selectServer(d.sid); toast(`Welcome to ${s.name}!`, '🎉'); } },
  'user.update'(d) {
    addUser(d.user);
    if (d.user.id !== (ONLINE.me && ONLINE.me.id)) { save(); renderSidebar(); renderSidePanel(); if ($('msgs')) renderMessages({ keep: true }); }
  },
  presence(d) {
    if (!USERS[d.id]) return;
    USERS[d.id].status = d.status;
    renderSidebar(); renderSidePanel();
    if (state.route.kind === 'home' && !state.route.dm) renderFriends();
  },
  typing(d) {
    const key = localKey(d.ch);
    ui.typing[key] = d.uid;
    clearTimeout(ui.typingTimers && ui.typingTimers[key]);
    ui.typingTimers = ui.typingTimers || {};
    ui.typingTimers[key] = setTimeout(() => { if (ui.typing[key] === d.uid) { ui.typing[key] = null; renderTypingAll(); } }, 6000);
    renderTypingAll();
  },
  friends(d) {
    const before = state.pending.filter((p) => p.dir === 'in').map((p) => p.id);
    setFriends(d);
    const fresh = state.pending.filter((p) => p.dir === 'in' && !before.includes(p.id));
    fresh.forEach((p) => toast(`${getUser(p.id).name} sent you a friend request.`, '📮'));
    save(); renderRail(); renderSidebar(); updateTitle();
    if (state.route.kind === 'home' && !state.route.dm) renderFriends();
  },
  'friend.result'(d) {
    const msg = $('addFriendMsg');
    const text = d.ok ? (d.accepted ? `You and ${d.name} are now friends!` : `Success! Your friend request to ${d.name} was sent.`) : d.error;
    if (msg) { msg.className = 'add-msg ' + (d.ok ? 'ok' : 'err'); msg.textContent = text; }
    else if (!d.accepted) toast(text, d.ok ? '📮' : '⚠️');
    if (d.ok && $('addFriendInput')) { $('addFriendInput').value = ''; $('addFriendBtn').disabled = true; }
  }
};

/* ---------- features that behave differently online ---------- */
const offlineSendFriendRequest = sendFriendRequest;
sendFriendRequest = function (raw) {
  if (!isOnline()) return offlineSendFriendRequest(raw);
  if (!ONLINE.ready) { toast('Not connected yet.', '⏳'); return; }
  wsSend({ t: 'friend.request', username: raw });
};
const offlineAddFriendDirect = addFriendDirect;
addFriendDirect = function (id) {
  if (!isOnline() || !ONLINE.users.has(id)) return offlineAddFriendDirect(id);
  wsSend({ t: 'friend.request', uid: id });
};
function onlineInviteLink(s) {
  if (!isOnline() || !s || !s.invite) return '';
  const base = /^https?:/.test(location.protocol) ? location.origin + location.pathname : ONLINE.url + '/';
  return `${base}#invite/${s.invite}`;
}
function joinServerModal() {
  openModal({
    title: 'Join a Server', center: true, sub: 'Enter an invite below to join an existing server.',
    body: `<div class="field"><label for="joinCode">Invite link <span style="color:var(--red)">*</span></label><input class="input" id="joinCode" placeholder="https://…#invite/hTKzmak" autocomplete="off"></div>
      <div class="field"><label>Invites should look like</label><p class="hint">hTKzmak<br>…/#invite/hTKzmak</p></div>`,
    foot: `<button class="btn link" type="button" data-close>Back</button><button class="btn" type="button" id="joinGo">Join Server</button>`,
    onMount(l) {
      const go = () => {
        const v = l.querySelector('#joinCode').value.trim();
        if (!v) { toast('Paste an invite link or code.', '🔗'); return; }
        if (!ONLINE.ready) { toast('Not connected yet.', '⏳'); return; }
        wsSend({ t: 'server.join', code: v }); closeModal(l);
      };
      l.querySelector('#joinGo').addEventListener('click', go);
      l.querySelector('#joinCode').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') go(); });
    }
  });
}
document.addEventListener('input', (ev) => {
  if (!isOnline() || !ONLINE.ready || ev.target.id !== 'composer') return;
  const ch = currentChannelId();
  if (!ch || !isOnlineKey(ch) || !ev.target.value.trim()) return;
  if (Date.now() - ONLINE.typingSent < 3000) return;
  ONLINE.typingSent = Date.now();
  wsSend({ t: 'typing', ch: remoteKey(ch) });
});

function checkInviteHash() {
  const m = /#invite\/([\w-]+)/.exec(location.hash);
  if (!m) return;
  if (!isOnline()) { toast('Sign in to join this server.', '🔗'); return; }
  if (!ONLINE.ready) return; // handled once connected
  history.replaceState(null, '', location.pathname + location.search);
  wsSend({ t: 'server.join', code: m[1] });
}
window.addEventListener('hashchange', checkInviteHash);

/* ---------- signing in and out ---------- */
function candidateUrl() {
  const sess = readJson(SESSION_KEY);
  if (sess && sess.url) return sess.url;
  const cfg = cleanUrl(window.CHUDCORD && window.CHUDCORD.server);
  if (cfg) return cfg;
  return /^https?:/.test(location.protocol) ? location.origin : '';
}
async function probe(url) {
  if (!url) return false;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 4000);
    const r = await fetch(url + '/api/info', { signal: ctl.signal, cache: 'no-store' });
    clearTimeout(t);
    const j = await r.json();
    return j && j.app === 'chudcord';
  } catch { return false; }
}
function enterOnline(url, token, adopt) {
  writeJson(SESSION_KEY, { url, token });
  localStorage.removeItem(MODE_KEY);
  // Fresh online copy: nothing from offline mode is sent to the server.
  const c = readJson(ONLINE_STORE);
  if (!c || c.url !== url) localStorage.removeItem(ONLINE_STORE);
  ONLINE.adoptProfile = !!adopt;
  location.hash = location.hash.includes('invite/') ? location.hash : '';
  if (ONLINE.adoptProfile) sessionStorage.setItem('chudcord-adopt', '1');
  location.reload();
}
function leaveOnline(silent) {
  const sess = readJson(SESSION_KEY);
  if (sess && sess.token && !silent) fetch(sess.url + '/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: sess.token }) }).catch(() => {});
  ONLINE.closing = true;
  try { ONLINE.ws && ONLINE.ws.close(); } catch { /* ignore */ }
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(ONLINE_STORE);
  location.reload();
}
function authScreen(url, opts = {}) {
  document.getElementById('authScreen')?.remove();
  const el = document.createElement('div');
  el.id = 'authScreen';
  el.className = 'auth';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Sign in');
  let mode = 'guest';
  const draw = (err) => {
    const title = { guest: 'Jump right in', login: 'Welcome back!', register: 'Create an account' }[mode];
    const sub = { guest: 'Pick a name and start chatting. No account needed.', login: 'We\'re so excited to see you again!', register: 'Save your name, servers and friends to an account.' }[mode];
    el.innerHTML = `<div class="auth-card">
      <div class="auth-logo">${LOGO_SVG || ''}</div>
      <h1>${title}</h1><p class="auth-sub">${sub}</p>
      <div class="auth-tabs" role="tablist">${[['guest', 'Quick Join'], ['login', 'Log In'], ['register', 'Register']].map(([k, l]) => `<button type="button" role="tab" aria-selected="${mode === k}" class="${mode === k ? 'on' : ''}" data-mode="${k}">${l}</button>`).join('')}</div>
      <form id="authForm" autocomplete="on" novalidate>
        ${mode !== 'login' ? `<div class="field"><label for="auName">Display Name${mode === 'guest' ? ' <span class="req">*</span>' : ''}</label><input class="input" id="auName" maxlength="32" autocomplete="nickname" value="${esc(state.config.profile.name === 'You' ? '' : state.config.profile.name)}"></div>` : ''}
        ${mode !== 'guest' ? `<div class="field"><label for="auUser">Username <span class="req">*</span></label><input class="input" id="auUser" maxlength="32" autocomplete="username" autocapitalize="off" spellcheck="false"></div>
        <div class="field"><label for="auPass">Password <span class="req">*</span></label><input class="input" id="auPass" type="password" maxlength="200" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}">${mode === 'register' ? '<small class="hint">At least 8 characters.</small>' : ''}</div>` : ''}
        ${err ? `<div class="auth-err" role="alert">${esc(err)}</div>` : ''}
        <button class="btn auth-go" type="submit">${mode === 'guest' ? 'Continue' : mode === 'login' ? 'Log In' : 'Continue'}</button>
      </form>
      <p class="auth-alt">${mode === 'login' ? 'Need an account? <a data-mode="register">Register</a>' : mode === 'register' ? '<a data-mode="login">Already have an account?</a>' : 'Want to keep your name? <a data-mode="register">Create an account</a>'}</p>
      <div class="auth-foot"><span class="auth-server" title="${esc(url)}">${I.globe || ''} ${esc(url.replace(/^https?:\/\//, ''))}</span>${opts.closable ? '<a data-auth="close">Cancel</a>' : '<a data-auth="offline">Use offline instead</a>'}</div>
      <p class="auth-note">Fan-made and not affiliated with Discord. Use a password you don't use anywhere else.</p>
    </div>`;
    const first = el.querySelector('input'); if (first) setTimeout(() => first.focus(), 30);
  };
  draw();
  el.addEventListener('click', (ev) => {
    const m = ev.target.closest('[data-mode]');
    if (m) { mode = m.dataset.mode; draw(); return; }
    const a = ev.target.closest('[data-auth]');
    if (!a) return;
    if (a.dataset.auth === 'offline') { localStorage.setItem(MODE_KEY, 'offline'); el.remove(); toast('Offline mode. Go online any time from Settings → Online.', '📴'); }
    if (a.dataset.auth === 'close') el.remove();
  });
  el.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = el.querySelector('.auth-go');
    const val = (id) => (el.querySelector('#' + id) || {}).value || '';
    const body = mode === 'guest' ? { name: val('auName').trim(), profile: profilePayload() } : mode === 'login' ? { username: val('auUser').trim(), password: val('auPass') } : { username: val('auUser').trim(), password: val('auPass'), name: val('auName').trim(), profile: profilePayload() };
    if (mode === 'guest' && !body.name) { draw('Pick a display name.'); return; }
    btn.disabled = true; btn.textContent = '…';
    try {
      const r = await fetch(url + '/api/' + mode, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.token) { draw(j.error || 'Could not reach the server.'); return; }
      if (body.name) state.config.profile.name = body.name;
      offlineSave(true);
      enterOnline(url, j.token, mode === 'login');
    } catch { draw('Could not reach the server.'); }
  });
  document.body.appendChild(el);
}
function onlineLogoutConfirm() {
  confirmModal({ title: 'Log Out', html: `<p>Log out of <b>${esc(ONLINE.url)}</b>?${ONLINE.me && ONLINE.me.guest ? ' You joined as a guest, so you won\'t be able to log back in to this account.' : ''}</p>`, confirm: 'Log Out', danger: true, onConfirm: () => leaveOnline() });
}
function onlineSettingsHtml() {
  const url = isOnline() ? ONLINE.url : candidateUrl();
  const me = ONLINE.me;
  if (isOnline()) {
    return `<h2>Online</h2>
      <div class="note-box">${ONLINE.ready ? '🟢 Connected' : '🟠 Connecting…'} to <b>${esc(url)}</b></div>
      ${row('Signed in as', me ? `${esc(me.profile && me.profile.name || '')} · @${esc(me.username)}${me.guest ? ' (guest: this name is kept on this browser only)' : ''}` : '', '')}
      <p class="hint" style="margin:12px 0">Servers, channels, messages, reactions, pins, polls, voice messages, DMs, friends, profiles, moderation and AutoMod are shared live. Threads, forum posts, events, voice calls and role assignments stay on this device for now.</p>
      <div class="btn-row"><button class="btn red" type="button" data-set-act="online-logout">Log Out</button></div>`;
  }
  return `<h2>Online</h2><p class="hint" style="margin-bottom:16px">Chat with real people through a chudcord server. Offline mode keeps everything in this browser.</p>
    <div class="field"><label for="onUrl">Server address</label><input class="input" id="onUrl" value="${esc(url)}" placeholder="https://your-chudcord-server.onrender.com"></div>
    <div class="btn-row"><button class="btn" type="button" data-set-act="online-connect">Go Online</button></div>`;
}
async function onlineConnectFromSettings() {
  const inp = settingsEl && settingsEl.querySelector('#onUrl');
  const url = cleanUrl(inp ? inp.value : candidateUrl());
  if (!/^https?:\/\//.test(url)) { toast('Enter the server address, starting with https://', '🌐'); return; }
  toast('Checking server…', '🌐');
  if (!(await probe(url))) { toast('No chudcord server answered at that address.', '⚠️'); return; }
  closeSettings();
  authScreen(url, { closable: true });
}

/* ---------- boot after the app has drawn ---------- */
window.addEventListener('DOMContentLoaded', async () => {
  if (isOnline()) {
    ONLINE.adoptProfile = sessionStorage.getItem('chudcord-adopt') === '1';
    sessionStorage.removeItem('chudcord-adopt');
    onlineBar('Connecting…', 'warn');
    connect();
    return;
  }
  if (localStorage.getItem(MODE_KEY) === 'offline') return;
  const url = candidateUrl();
  if (url && (await probe(url))) authScreen(url);
});
