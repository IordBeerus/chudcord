'use strict';
/* ============================================================================
   Helpers
   ========================================================================== */
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const escRe = (v) => String(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const clone = (v) => JSON.parse(JSON.stringify(v));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const snowflake = () => String(BigInt(Date.now() - 1420070400000) * 4194304n + BigInt(Math.floor(Math.random() * 4194304)));
const pad2 = (n) => String(n).padStart(2, '0');
const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const BANNER_IMG_MAX = 290000;
const BANNER_GIF_MAX = 2000000;
const BANNER_IMG_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const BANNER_GIF_RE = /^data:image\/gif;base64,R0lGOD[dl]h[A-Za-z0-9+/]*={0,2}$/;
const bannerImgOk = (v) => typeof v === 'string' && (v.startsWith('data:image/gif;') ? v.length <= BANNER_GIF_MAX && BANNER_GIF_RE.test(v) : v.length <= BANNER_IMG_MAX && BANNER_IMG_RE.test(v));
const bannerStyleAttr = (color, img) => `--bn:${isHex(color) ? color : '#5865f2'}` + (bannerImgOk(img) ? `;--bni:url(${img})` : '');
const hexRgb = (hex) => { const h = (isHex(hex) ? hex : '#5865f2').slice(1); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
const initials = (name) => { const p = String(name || '?').trim().split(/\s+/); return ((p[0] || '?')[0] + (p[1] ? p[1][0] : '')).toUpperCase(); };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const fmtBytes = (b) => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(2) + ' MB';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ============================================================================
   State
   ========================================================================== */
function freshState() {
  return {
    v: 2,
    config: clone(DEFAULT_CONFIG),
    servers: seedServers(),
    folders: [],
    order: [],
    dms: [],
    messages: seedMessages(),
    friends: [],
    pending: [],
    blocked: [],
    unread: {},
    notes: {},
    emojiFreq: DEFAULT_FREQ.slice(),
    skinTone: 0,
    route: { kind: 'home' },
    lastChannel: {},
    collapsed: {},
    muted: {},
    roleEdits: {},
    nicknames: {},
    gifFavs: [],
    boostAvail: 2,
    boostPromoClosed: false,
    saved: [],
    sideW: 240,
    threads: seedThreads(),
    pinnedCh: [],
    events: [],
    reminders: [],
    mig4: true,
    mig5: true,
    mig6: true,
    mig7: true
  };
}
function mergeTyped(def, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clone(def);
  const out = {};
  for (const [k, v] of Object.entries(def)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = mergeTyped(v, raw[k]);
    else out[k] = typeof raw[k] === typeof v ? raw[k] : v;
  }
  return out;
}
function sanitizeConfig(raw) {
  const oldV = raw && raw.meta ? raw.meta.cfgv : undefined;
  const c = mergeTyped(DEFAULT_CONFIG, raw);
  if (oldV !== 3 && ['navy', 'sunset', 'neon'].includes(c.appearance.theme)) c.appearance.theme = 'dark';
  c.meta.cfgv = 3;
  if (!THEMES[c.appearance.theme]) c.appearance.theme = 'dark';
  if (!isHex(c.appearance.accent)) c.appearance.accent = THEMES[c.appearance.theme].accent;
  if (!isHex(c.profile.color)) c.profile.color = DEFAULT_CONFIG.profile.color;
  if (!isHex(c.profile.banner)) c.profile.banner = DEFAULT_CONFIG.profile.banner;
  c.profile.bannerImg = bannerImgOk(c.profile.bannerImg) ? c.profile.bannerImg : '';
  if (!['online', 'idle', 'dnd', 'offline'].includes(c.profile.status)) c.profile.status = 'online';
  c.appearance.fontSize = Math.max(12, Math.min(20, Math.round(c.appearance.fontSize) || 16));
  c.appearance.groupGap = [0, 4, 8, 16, 24].includes(c.appearance.groupGap) ? c.appearance.groupGap : 16;
  c.appearance.saturation = Math.max(0, Math.min(100, Math.round(c.appearance.saturation)));
  c.appearance.density = c.appearance.density === 'compact' ? 'compact' : 'cozy';
  c.profile.name = String(c.profile.name).trim().slice(0, 32) || 'You';
  c.profile.username = String(c.profile.username).toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 32) || 'you';
  c.profile.avatarImg = typeof c.profile.avatarImg === 'string' && c.profile.avatarImg.startsWith('data:image/') ? c.profile.avatarImg : '';
  c.quickCss = String(c.quickCss).slice(0, 20000);
  c.profile.bio = String(c.profile.bio).slice(0, 300);
  if (!NAME_FONTS.some((x) => x[0] === c.profile.nameFont)) c.profile.nameFont = 'default';
  if (!NAME_EFFECTS.some((x) => x[0] === c.profile.nameEffect)) c.profile.nameEffect = 'solid';
  if (!isHex(c.profile.nameC1)) c.profile.nameC1 = '#ffffff';
  if (!isHex(c.profile.nameC2)) c.profile.nameC2 = '#5865f2';
  if (!DECORATIONS.some((x) => x[0] === c.profile.decoration)) c.profile.decoration = 'none';
  if (!NAMEPLATES.some((x) => x[0] === c.profile.nameplate)) c.profile.nameplate = 'none';
  if (!FRAMES.some((x) => x[0] === c.profile.frame)) c.profile.frame = 'none';
  if (!PROFILE_EFFECTS.some((x) => x[0] === c.profile.profileEffect)) c.profile.profileEffect = 'none';
  c.profile.badges = Array.isArray(c.profile.badges) ? [...new Set(c.profile.badges.filter((x) => typeof x === 'string' && BADGES[x]))].slice(0, 8) : [];
  c.plugins.textReplaceRules = String(c.plugins.textReplaceRules).slice(0, 4000);
  return c;
}
function sanitizeMessages(raw, seed) {
  const out = {};
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  for (const key of new Set([...Object.keys(seed), ...Object.keys(src)])) {
    const list = Array.isArray(src[key]) ? src[key] : seed[key];
    if (!Array.isArray(list)) continue;
    out[key] = list.filter((m) => m && typeof m === 'object' && typeof m.id === 'string' && typeof m.authorId === 'string' && Number.isFinite(m.ts))
      .map((m) => {
        const o = Object.assign({}, m, { text: typeof m.text === 'string' ? m.text.slice(0, 6000) : '' });
        if (o.gif && typeof o.gif === 'object') {
          const g = { label: String(o.gif.label || 'GIF').slice(0, 100), emo: typeof o.gif.emo === 'string' ? o.gif.emo.slice(0, 16) : '', h: Number.isFinite(+o.gif.h) ? +o.gif.h : 0 };
          const u = safeGifUrl(o.gif.url);
          if (u) { g.url = u; g.prev = safeGifUrl(o.gif.prev) || u; g.source = o.gif.source === 'giphy' ? 'giphy' : o.gif.source === 'klipy' ? 'klipy' : 'tenor'; g.w = Math.max(0, Math.round(+o.gif.w || 0)); g.ht = Math.max(0, Math.round(+o.gif.ht || 0)); }
          o.gif = g;
        }
        return o;
      })
      .slice(-600);
  }
  return out;
}
function validServers(list) {
  return Array.isArray(list) && list.length > 0 && list.every((s) => s && typeof s.id === 'string' && typeof s.name === 'string' && Array.isArray(s.members) && Array.isArray(s.categories) &&
    s.categories.every((c) => c && typeof c.id === 'string' && Array.isArray(c.channels) && c.channels.every((ch) => ch && typeof ch.id === 'string' && typeof ch.name === 'string')));
}
const SND_KIND_LIST = ['ping', 'ding', 'join', 'leave', 'crab', 'drum', 'fanfare', 'boom', 'sad'];
function normalizeServer(sn) {
  if (!sn || typeof sn !== 'object') return sn;
  sn.boosts = Math.max(0, Math.min(1000, Math.floor(Number(sn.boosts) || 0)));
  if (typeof sn.banner !== 'string') sn.banner = '';
  sn.traits = Array.isArray(sn.traits) ? sn.traits.filter((x) => typeof x === 'string').slice(0, 5) : [];
  sn.games = Array.isArray(sn.games) ? sn.games.filter((x) => typeof x === 'string').slice(0, 12) : [];
  sn.tag = typeof sn.tag === 'string' ? sn.tag.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) : '';
  sn.tagIcon = typeof sn.tagIcon === 'string' && /^tag-\d{1,3}$/.test(sn.tagIcon) ? sn.tagIcon : '';
  const cleanExpr = (list, cap) => (Array.isArray(list) ? list : []).filter((e) => e && typeof e.emoji === 'string' && typeof e.name === 'string').map((e) => ({ name: e.name.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase().slice(0, 20), emoji: e.emoji.slice(0, 8) })).filter((e) => e.name.length >= 2 && e.emoji).slice(0, cap);
  sn.emojis = cleanExpr(sn.emojis, 100);
  sn.stickers = cleanExpr(sn.stickers, 50);
  sn.sounds = (Array.isArray(sn.sounds) ? sn.sounds : []).filter((e) => e && typeof e.name === 'string').map((e) => ({ name: e.name.trim().slice(0, 30), emoji: typeof e.emoji === 'string' ? e.emoji.slice(0, 8) : '🔊', kind: SND_KIND_LIST.includes(e.kind) ? e.kind : 'ping' })).filter((e) => e.name).slice(0, 24);
  sn.apps = Array.isArray(sn.apps) ? sn.apps.filter((x) => typeof x === 'string').slice(0, 12) : [];
  const bools = (obj, keys) => { const o = {}; for (const k of keys) o[k] = !!(obj && typeof obj === 'object' && obj[k]); return o; };
  sn.safety = bools(sn.safety, ['raid', 'mentionSpam', 'explicit', 'dmScan']);
  sn.access = bools(sn.access, ['inviteOnly', 'approve']);
  sn.onboarding = sn.onboarding !== false;
  sn.webPage = !!sn.webPage;
  sn.createdAt = Number(sn.createdAt) > 0 ? Number(sn.createdAt) : Date.now();
  sn.boostLog = (Array.isArray(sn.boostLog) ? sn.boostLog : []).filter((e) => e && typeof e === 'object').map((e) => ({ kind: e.kind === 'level' ? 'level' : 'boost', level: Math.max(1, Math.min(3, Math.floor(Number(e.level) || 1))), text: typeof e.text === 'string' ? e.text.slice(0, 160) : 'Boost applied.', at: Number(e.at) || Date.now() })).slice(0, 20);
  sn.template = typeof sn.template === 'string' ? sn.template.slice(0, 40) : '';
  return sn;
}
function loadState() {
  const base = freshState();
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch { saved = null; }
  if (!saved || typeof saved !== 'object' || saved.v !== 2) return base;
  const s = base;
  s.config = sanitizeConfig(saved.config);
  if (validServers(saved.servers) || (Array.isArray(saved.servers) && saved.servers.length === 0)) s.servers = saved.servers;
  else if (!saved.mig6) s.servers = [];
  if (Array.isArray(saved.folders)) s.folders = saved.folders.filter((f) => f && typeof f.id === 'string' && Array.isArray(f.servers));
  if (Array.isArray(saved.order)) s.order = saved.order.filter((x) => typeof x === 'string');
  s.messages = sanitizeMessages(saved.messages, base.messages);
  for (const key of ['dms', 'friends', 'blocked', 'emojiFreq', 'saved', 'pinnedCh']) if (Array.isArray(saved[key])) s[key] = saved[key].filter((x) => typeof x === 'string').slice(0, 200);
  /* GIF favorites: old plain labels (strings) become offline favorites; live GIFs keep their Tenor/Giphy/Klipy links */
  s.gifFavs = Array.isArray(saved.gifFavs) ? saved.gifFavs.map((x) => {
    if (typeof x === 'string') { const off = gifResults('').find((g) => g.label === x); return off ? { id: off.id, source: 'offline', label: off.label, emo: off.emo, h: off.h } : null; }
    if (!x || typeof x !== 'object' || typeof x.label !== 'string') return null;
    if (x.source === 'tenor' || x.source === 'giphy' || x.source === 'klipy') {
      const url = safeGifUrl(x.url); if (!url) return null;
      const raw = String(x.id || url).replace(new RegExp('^' + x.source + ':'), '');
      return { id: (x.source + ':' + raw).slice(0, 160), source: x.source, label: x.label.replace(/\s+/g, ' ').trim().slice(0, 100) || 'GIF', emo: '', h: 0, url, prev: safeGifUrl(x.prev) || url, w: Math.max(0, Math.round(+x.w || 0)), ht: Math.max(0, Math.round(+x.ht || 0)) };
    }
    if (x.source === 'offline') { const off = gifResults('').find((g) => g.label === x.label || g.id === x.id); return off ? { id: off.id, source: 'offline', label: off.label, emo: off.emo, h: off.h } : null; }
    return null;
  }).filter(Boolean).slice(0, 100) : [];
  if (Array.isArray(saved.pending)) s.pending = saved.pending.filter((p) => p && typeof p.id === 'string');
  for (const key of ['unread', 'notes', 'lastChannel', 'collapsed', 'muted', 'roleEdits', 'nicknames', 'roleDefs', 'bans', 'timeouts', 'audit']) if (saved[key] && typeof saved[key] === 'object' && !Array.isArray(saved[key])) s[key] = saved[key];
  if (Array.isArray(saved.events)) s.events = saved.events.filter((e) => e && typeof e.id === 'string' && typeof e.serverId === 'string' && e.loc && Number.isFinite(e.start));
  if (Array.isArray(saved.reminders)) s.reminders = saved.reminders.filter((r) => r && typeof r.mid === 'string' && Number.isFinite(r.due));
  if (Number.isFinite(saved.sideW)) s.sideW = Math.max(192, Math.min(360, Math.round(saved.sideW)));
  if (!saved.mig7 && s.sideW === 303) s.sideW = 240;
  s.mig7 = true;
  if (Number.isInteger(saved.skinTone) && saved.skinTone >= 0 && saved.skinTone < 6) s.skinTone = saved.skinTone;
  if (saved.route && typeof saved.route === 'object') s.route = saved.route;
  if (saved.threads && typeof saved.threads === 'object' && !Array.isArray(saved.threads)) s.threads = Object.fromEntries(Object.entries(saved.threads).filter(([k, t]) => t && typeof t.parent === 'string' && typeof t.name === 'string' && k.startsWith('th:')));
  if (!saved.mig5) {
    s.mig4 = true;
    const gone = new Set(OLD_SEED_CHANNELS);
    for (const srv of s.servers) for (const cat of srv.categories) cat.channels = cat.channels.filter((ch) => !gone.has(ch.id));
    for (const [tid, t] of Object.entries(s.threads)) if (gone.has(t.parent)) { delete s.threads[tid]; delete s.messages[tid]; }
    for (const id of gone) { delete s.messages[id]; delete s.unread[id]; }
    s.pinnedCh = s.pinnedCh.filter((id) => !gone.has(id));
    for (const k of Object.keys(s.lastChannel)) if (gone.has(s.lastChannel[k])) delete s.lastChannel[k];
    if (s.route && s.route.channelId && gone.has(s.route.channelId)) s.route = { kind: 'server', serverId: s.route.serverId, channelId: null };
    s.saved = s.saved.filter((mid) => Object.values(s.messages).some((l) => Array.isArray(l) && l.some((m) => m.id === mid)));
    s.mig5 = true;
  }
  s.mig4 = true;
  if (!saved.mig6) {
    const goneSrv = new Set(OLD_SEED_SERVERS);
    const goneCh = new Set();
    for (const srv of s.servers) if (goneSrv.has(srv.id)) for (const cat of srv.categories) for (const ch of cat.channels) goneCh.add(ch.id);
    s.servers = s.servers.filter((srv) => !goneSrv.has(srv.id));
    s.folders = s.folders.map((f) => Object.assign({}, f, { servers: f.servers.filter((x) => !goneSrv.has(x)) })).filter((f) => f.servers.length);
    s.order = s.order.filter((x) => !goneSrv.has(x) && (s.folders.some((f) => f.id === x) || s.servers.some((srv) => srv.id === x)));
    for (const [tid, t] of Object.entries(s.threads)) if (goneCh.has(t.parent)) { delete s.threads[tid]; delete s.messages[tid]; }
    for (const id of goneCh) { delete s.messages[id]; delete s.unread[id]; delete s.muted[id]; }
    for (const id of goneSrv) { delete s.lastChannel[id]; delete s.muted[id]; }
    for (const k of Object.keys(s.nicknames)) if (goneSrv.has(k.split(':')[0])) delete s.nicknames[k];
    s.pinnedCh = s.pinnedCh.filter((id) => !goneCh.has(id));
    s.saved = s.saved.filter((mid) => Object.values(s.messages).some((l) => Array.isArray(l) && l.some((m) => m.id === mid)));
    if (s.route && (s.route.kind === 'server' || s.route.kind === 'voice') && goneSrv.has(s.route.serverId)) s.route = { kind: 'home' };
    s.mig6 = true;
  }
  if (Number.isFinite(saved.boostAvail)) s.boostAvail = Math.max(0, Math.min(99, Math.floor(saved.boostAvail)));
  s.boostPromoClosed = !!saved.boostPromoClosed;
  s.servers.forEach(normalizeServer);
  purgeRemovedUsers(s);
  return s;
}

const REMOVED_USERS = new Set(['ferris', 'clippy', 'corro', 'miri', 'cargo']);
function purgeRemovedUsers(s) {
  const gone = (id) => REMOVED_USERS.has(id);
  for (const key of Object.keys(s.messages)) {
    if (key.startsWith('dm:') && gone(key.slice(3))) { delete s.messages[key]; continue; }
    s.messages[key] = s.messages[key].filter((m) => !gone(m.authorId) && !(m.forward && gone(m.forward.authorId)));
    for (const m of s.messages[key]) if (m.reactions && typeof m.reactions === 'object') {
      for (const [e, users] of Object.entries(m.reactions)) { const left = Array.isArray(users) ? users.filter((u) => !gone(u)) : []; if (left.length) m.reactions[e] = left; else delete m.reactions[e]; }
    }
  }
  for (const srv of s.servers) srv.members = srv.members.filter((id) => !gone(id));
  s.dms = s.dms.filter((id) => !gone(id));
  s.friends = s.friends.filter((id) => !gone(id));
  s.blocked = s.blocked.filter((id) => !gone(id));
  s.pending = s.pending.filter((p) => !gone(p.id));
  for (const key of Object.keys(s.unread)) if (key.startsWith('dm:') && gone(key.slice(3))) delete s.unread[key];
  for (const id of REMOVED_USERS) { delete s.notes[id]; delete s.roleEdits[id]; }
  if (s.route && s.route.kind === 'home' && gone(s.route.dm)) s.route = { kind: 'home' };
}

let state = loadState();
let saveTimer = 0;
let storageWarned = false;
function save(now = false) {
  const run = () => {
    saveTimer = 0;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
    catch {
      if (!storageWarned) { storageWarned = true; toast('Browser storage is full or blocked. New changes may not be saved after a reload.', '⚠️'); }
    }
  };
  if (now) { clearTimeout(saveTimer); run(); return; }
  if (!saveTimer) saveTimer = setTimeout(run, 250);
}

/* ---------- Runtime-only UI state ---------- */
const ui = {
  voice: { channelId: null, joinedAt: 0, muted: false, deaf: false, video: false, screen: false, stream: null, screenStream: null },
  voiceStates: clone(SEED_VOICE),
  live: Object.assign({}, SEED_LIVE),
  speaking: new Set(),
  typing: {},            // channelId -> userId
  editingId: null,
  reply: null,           // { id, ping }
  uploads: [],           // { id, name, size, type, url, spoiler }
  drafts: {},
  silent: false,
  search: { query: '', open: false, results: null },
  membersOpen: true,
  friendsTab: 'online',
  newDivider: {},        // channelId -> messageId
  history: [], future: [],
  ac: null,              // autocomplete
  shift: false,
  pendingTimers: new Set(),
  flash: null
};

/* ============================================================================
   Lookups
   ========================================================================== */
let CH_INDEX = new Map();
function rebuildIndex() {
  CH_INDEX = new Map();
  for (const s of state.servers) for (const cat of s.categories) for (const ch of cat.channels) CH_INDEX.set(ch.id, { ch, server: s, cat });
}
rebuildIndex();
const serverById = (id) => state.servers.find((s) => s.id === id) || null;
const serverBoostLevel = (s) => (!s ? 0 : s.boosts >= 14 ? 3 : s.boosts >= 7 ? 2 : s.boosts >= 2 ? 1 : 0);
const serverBoostBadge = (s) => 'server-boost-level-' + serverBoostLevel(s);
function chInfo(id) {
  if (typeof id === 'string' && id.startsWith('th:')) {
    const t = state.threads[id];
    if (!t) return null;
    const p = chInfo(t.parent);
    if (!p) return null;
    return { ch: { id, name: t.name, type: 'thread', parent: t.parent, forum: !!t.forum }, server: p.server, cat: p.cat };
  }
  if (typeof id === 'string' && id.startsWith('dm:')) {
    const userId = id.slice(3);
    return { ch: { id, name: getUser(userId).name, type: 'dm', userId }, server: null, cat: null };
  }
  return CH_INDEX.get(id) || null;
}
const textChannels = (s) => s.categories.flatMap((c) => c.channels.filter((ch) => ch.type !== 'voice'));
const allTextChannels = () => state.servers.flatMap((s) => textChannels(s).map((ch) => ({ ch, server: s })));
function serverOfFolder(fid) { return state.folders.find((f) => f.id === fid) || null; }
function folderOfServer(sid) { return state.folders.find((f) => f.servers.includes(sid)) || null; }

function getUser(id) {
  if (id === 'you') {
    const p = state.config.profile;
    return {
      id: 'you', name: p.name, username: p.username, pronouns: p.pronouns, avatar: '', avatarImg: p.avatarImg, color: p.color, roles: state.roleEdits.you || [],
      status: p.status, device: 'desktop', clan: p.clan ? { tag: p.clan.slice(0, 4).toUpperCase(), icon: '🦀' } : null,
      activity: p.customText || p.customEmoji ? { type: 'custom', emoji: p.customEmoji, text: p.customText } : null,
      banner: p.banner, bannerImg: p.bannerImg, bio: p.bio, badges: Array.isArray(p.badges) ? p.badges : [], isYou: true, since: '2017-09-22'
    };
  }
  const u = USERS[id];
  if (!u) return { id, name: 'Deleted User', username: 'deleted_user', avatar: '', color: '#80848e', roles: [], status: 'offline', device: 'desktop', bio: '' };
  return Object.assign({ id }, u, { roles: state.roleEdits[id] || u.roles || [] });
}
const displayName = (id, serverId) => (serverId && state.nicknames[serverId + ':' + id]) || getUser(id).name;
function topRole(id) {
  const roles = getUser(id).roles.map((r) => ROLES[r]).filter(Boolean).sort((a, b) => a.pos - b.pos);
  return roles[0] || null;
}
function nameColor(id) {
  if (!state.config.appearance.roleColors) return '';
  const r = topRole(id);
  return r ? r.color : '';
}
function roleIcon(id) {
  const r = getUser(id).roles.map((x) => ROLES[x]).filter((x) => x && x.icon).sort((a, b) => a.pos - b.pos)[0];
  return r ? r.icon : '';
}
const msgs = (chId) => (Array.isArray(state.messages[chId]) ? state.messages[chId] : (state.messages[chId] = []));
function findMsg(id) {
  for (const [chId, list] of Object.entries(state.messages)) {
    if (!Array.isArray(list)) continue;
    const m = list.find((x) => x.id === id);
    if (m) return { m, chId };
  }
  return null;
}
function currentChannelId() {
  const r = state.route;
  if (r.kind === 'server') return r.channelId;
  if (r.kind === 'home' && r.dm) return 'dm:' + r.dm;
  return null;
}
function currentServer() { return ['server', 'voice', 'guide'].includes(state.route.kind) ? serverById(state.route.serverId) : null; }

/* ---------- Time formatting ---------- */
function loc() { return state.config.chat.locale || undefined; }
function timeOpts(sec) { return { hour: 'numeric', minute: '2-digit', second: sec ? '2-digit' : undefined, hour12: !state.config.chat.hour24 }; }
function fmtClock(ts, sec) { return new Date(ts).toLocaleTimeString(loc(), timeOpts(sec)); }
function sameDay(a, b) { const x = new Date(a), y = new Date(b); return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate(); }
function fmtStamp(ts) {
  const now = Date.now();
  if (sameDay(ts, now)) return 'Today at ' + fmtClock(ts);
  if (sameDay(ts, now - 86400000)) return 'Yesterday at ' + fmtClock(ts);
  return new Date(ts).toLocaleDateString(loc(), { month: '2-digit', day: '2-digit', year: 'numeric' }) + ' ' + fmtClock(ts);
}
function fmtLong(ts) { return new Date(ts).toLocaleString(loc(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: !state.config.chat.hour24 }); }
function fmtDay(ts) { return new Date(ts).toLocaleDateString(loc(), { month: 'long', day: 'numeric', year: 'numeric' }); }
function fmtRelative(ms) {
  const diff = ms - Date.now();
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(loc(), { numeric: 'auto' });
  const units = [['year', 31536e6], ['month', 2592e6], ['day', 864e5], ['hour', 36e5], ['minute', 6e4], ['second', 1e3]];
  for (const [u, size] of units) if (abs >= size || u === 'second') return rtf.format(Math.round(diff / size), u);
  return '';
}
function fmtDiscordTs(unix, style) {
  const ms = Number(unix) * 1000;
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms);
  const h12 = !state.config.chat.hour24;
  switch (style) {
    case 't': return d.toLocaleTimeString(loc(), { hour: 'numeric', minute: '2-digit', hour12: h12 });
    case 'T': return d.toLocaleTimeString(loc(), { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: h12 });
    case 'd': return d.toLocaleDateString(loc(), { month: '2-digit', day: '2-digit', year: 'numeric' });
    case 'D': return d.toLocaleDateString(loc(), { month: 'long', day: 'numeric', year: 'numeric' });
    case 'F': return d.toLocaleString(loc(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: h12 });
    case 'R': return fmtRelative(ms);
    default: return d.toLocaleString(loc(), { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: h12 });
  }
}

/* ============================================================================
   Markdown (Discord flavour) — input is raw text, output is safe HTML.
   ========================================================================== */
const TRACKING = [/^utm_/i, /^fbclid$/i, /^gclid$/i, /^dclid$/i, /^msclkid$/i, /^igshid$/i, /^mc_[ce]id$/i, /^si$/i, /^ref_src$/i, /^ref_url$/i, /^_hs(enc|mi)$/i, /^yclid$/i];
function cleanUrl(raw) {
  try {
    const u = new URL(raw);
    if (!/^https?:$/.test(u.protocol)) return raw;
    let changed = false;
    for (const k of [...u.searchParams.keys()]) if (TRACKING.some((re) => re.test(k))) { u.searchParams.delete(k); changed = true; }
    return changed ? u.toString().replace(/\?$/, '') : raw;
  } catch { return raw; }
}
function safeHref(raw) {
  try { const u = new URL(raw); return /^https?:$/.test(u.protocol) ? u.toString() : ''; } catch { return ''; }
}
const EMOJI_RE = /(\p{Extended_Pictographic}(?:\uFE0F|[\u{1F3FB}-\u{1F3FF}])?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|[\u{1F3FB}-\u{1F3FF}])?)*|[\u{1F1E6}-\u{1F1FF}]{2}|[#*0-9]\uFE0F\u20E3)/gu;
const ESC_IN = (s) => s.replace(/\\([*_~`|\\<>#:\-\[\]()])/g, (m, c) => String.fromCharCode(0xE000 + c.charCodeAt(0)));
const ESC_OUT = (s, keepSlash) => s.replace(/[\uE000-\uE07F]/g, (c) => { const ch = String.fromCharCode(c.charCodeAt(0) - 0xE000); return keepSlash ? '\\' + ch : esc(ch); });
const wrapEmoji = (escaped) => escaped.replace(EMOJI_RE, '<span class="emoji">$1</span>');

const INLINE_RE = new RegExp([
  '`([^`\\n]+)`',                                             // 1 code
  '\\[([^\\]\\n]+)\\]\\(<?(https?:\\/\\/[^\\s)>]+)>?\\)',          // 2,3 masked link
  '(https?:\\/\\/[^\\s<]+[^\\s<.,:;"\')\\]!?])',                  // 4 url
  '<t:(-?\\d{1,13})(?::([tTdDfFR]))?>',                        // 5,6 timestamp
  '<@!?([a-z0-9_]+)>',                                         // 7 user
  '<#([a-z0-9_:-]+)>',                                         // 8 channel
  '(?<![\\w@])@(everyone|here)\\b',                            // 9 everyone
  '\\|\\|([\\s\\S]+?)\\|\\|',                                    // 10 spoiler
  '\\*\\*\\*([\\s\\S]+?)\\*\\*\\*',                               // 11 bold italic
  '\\*\\*([\\s\\S]+?)\\*\\*',                                     // 12 bold
  '__([\\s\\S]+?)__',                                          // 13 underline
  '\\*(?![\\s*])([^*\\n]+?)(?<!\\s)\\*',                         // 14 italic *
  '(?<![\\w])_(?![\\s_])([^_\\n]+?)(?<!\\s)_(?![\\w])',          // 15 italic _
  '~~([\\s\\S]+?)~~',                                          // 16 strike
  ':([a-z0-9_+-]{1,32}):',                                     // 17 shortcode
  '\\\\([*_~`|\\\\<>#:\\-])'                                    // 18 escape
].join('|'), 'g');

function channelGlyph(ch, sm) {
  if (!ch) return I.hash;
  if (ch.stage) return I.stage;
  if (ch.type === 'voice') return I.speaker;
  if (ch.type === 'announcement') return I.megaphone;
  if (ch.type === 'rules') return I.rules;
  if (ch.type === 'dm') return I.at;
  if (ch.type === 'forum') return I.forum;
  if (ch.type === 'thread') return I.thread;
  return I.hash;
}
function inline(s, depth = 0) {
  if (depth > 5) return wrapEmoji(esc(s));
  const re = new RegExp(INLINE_RE.source, 'g');
  let out = '', last = 0, m;
  const P = state.config.plugins;
  while ((m = re.exec(s))) {
    out += wrapEmoji(esc(s.slice(last, m.index)));
    last = re.lastIndex;
    if (m[1] !== undefined) out += `<code>${esc(ESC_OUT(m[1], true))}</code>`;
    else if (m[2] !== undefined) {
      let url = m[3]; if (P.clearUrls) url = cleanUrl(url);
      const href = safeHref(url);
      out += href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer" data-tip="${esc(href)}" data-tip-pos="top">${inline(m[2], depth + 1)}</a>` : esc(m[0]);
    } else if (m[4] !== undefined) {
      let url = m[4]; if (P.clearUrls) url = cleanUrl(url);
      const href = safeHref(url);
      out += href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(url)}</a>` : esc(m[4]);
    } else if (m[5] !== undefined) {
      out += `<span class="ts" data-tip="${esc(fmtDiscordTs(m[5], 'F'))}" data-tip-pos="top">${esc(fmtDiscordTs(m[5], m[6]))}</span>`;
    } else if (m[7] !== undefined) {
      const u = getUser(m[7]);
      out += `<span class="mention" data-act="profile" data-uid="${esc(m[7])}">@${esc(u.name)}</span>`;
    } else if (m[8] !== undefined) {
      const info = chInfo(m[8]);
      out += info ? `<span class="mention" data-act="go-channel" data-cid="${esc(m[8])}">${channelGlyph(info.ch)}${esc(info.ch.name)}</span>` : `<span class="mention">#unknown</span>`;
    } else if (m[9] !== undefined) out += `<span class="mention">@${m[9]}</span>`;
    else if (m[10] !== undefined) out += `<span class="spoiler" data-act="spoiler" role="button" tabindex="0" aria-label="Spoiler"><span>${inline(m[10], depth + 1)}</span></span>`;
    else if (m[11] !== undefined) out += `<strong><em>${inline(m[11], depth + 1)}</em></strong>`;
    else if (m[12] !== undefined) out += `<strong>${inline(m[12], depth + 1)}</strong>`;
    else if (m[13] !== undefined) out += `<u>${inline(m[13], depth + 1)}</u>`;
    else if (m[14] !== undefined) out += `<em>${inline(m[14], depth + 1)}</em>`;
    else if (m[15] !== undefined) out += `<em>${inline(m[15], depth + 1)}</em>`;
    else if (m[16] !== undefined) out += `<s>${inline(m[16], depth + 1)}</s>`;
    else if (m[17] !== undefined) {
      const e = EMOJI_BY_NAME.get(m[17]);
      if (e) out += `<span class="emoji" data-tip=":${esc(m[17])}:" data-tip-pos="top">${e}</span>`;
      else { out += esc(':' + m[17]); last = re.lastIndex - 1; re.lastIndex = last; }
    } else if (m[18] !== undefined) out += esc(m[18]);
  }
  out += wrapEmoji(esc(s.slice(last)));
  return out;
}

function listHtml(items) {
  let html = '';
  const stack = [];
  for (const it of items) {
    const level = Math.min(2, Math.floor(it.indent / 2));
    const tag = it.ordered ? 'ol' : 'ul';
    while (stack.length > level + 1) html += `</li></${stack.pop()}>`;
    if (stack.length === level + 1) {
      if (stack[level] !== tag) html += `</li></${stack.pop()}>`;
      else html += '</li>';
    }
    while (stack.length < level + 1) {
      const t = stack.length === level ? tag : 'ul';
      html += `<${t}${t === 'ol' ? ` start="${it.num}"` : ''}>`;
      stack.push(t);
    }
    html += `<li>${inline(it.text)}`;
  }
  while (stack.length) html += `</li></${stack.pop()}>`;
  return html;
}

function blocks(text, depth = 0) {
  const lines = text.split('\n');
  const out = [];
  let para = [];
  const flush = () => { if (para.length) { out.push(`<span>${para.map((l) => inline(l)).join('<br>')}</span>`); para = []; } };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (depth < 1 && line.startsWith('>>> ')) {
      flush();
      out.push(`<blockquote><div>${blocks([line.slice(4), ...lines.slice(i + 1)].join('\n'), depth + 1)}</div></blockquote>`);
      return out.join('');
    }
    if (depth < 1 && /^> /.test(line)) {
      flush();
      const q = [];
      while (i < lines.length && /^> /.test(lines[i])) { q.push(lines[i].slice(2)); i++; }
      i--;
      out.push(`<blockquote><div>${blocks(q.join('\n'), depth + 1)}</div></blockquote>`);
      continue;
    }
    let h = line.match(/^(#{1,3}) (.+)$/);
    if (h) { flush(); out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); continue; }
    h = line.match(/^-# (.+)$/);
    if (h) { flush(); out.push(`<small class="sub">${inline(h[1])}</small>`); continue; }
    if (/^\s*([-*]|\d{1,3}\.) \S/.test(line)) {
      flush();
      const items = [];
      while (i < lines.length) {
        const lm = lines[i].match(/^(\s*)([-*]|(\d{1,3})\.) (.+)$/);
        if (!lm) break;
        items.push({ indent: lm[1].length, ordered: !!lm[3], num: lm[3] || 1, text: lm[4] });
        i++;
      }
      i--;
      out.push(listHtml(items));
      continue;
    }
    para.push(line);
  }
  flush();
  return out.join('');
}

const KW = {
  rust: 'as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while',
  js: 'await break case catch class const continue default delete do else export extends false finally for function if import in instanceof let new null return super switch this throw true try typeof undefined var void while yield async of',
  py: 'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield',
  json: 'true false null', css: '', sh: 'if then else fi for do done case esac function in echo export'
};
const LANG_ALIAS = { rs: 'rust', rust: 'rust', js: 'js', javascript: 'js', ts: 'js', typescript: 'js', jsx: 'js', tsx: 'js', py: 'py', python: 'py', json: 'json', css: 'css', scss: 'css', sh: 'sh', bash: 'sh', shell: 'sh', toml: 'sh' };
function highlight(code, langRaw) {
  const lang = LANG_ALIAS[String(langRaw || '').toLowerCase()];
  if (!lang) return esc(code);
  const kws = new Set(KW[lang].split(' ').filter(Boolean));
  const comment = lang === 'py' || lang === 'sh' ? '#[^\\n]*' : '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/';
  const re = new RegExp(`(${comment})|("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|(\\b\\d[\\d_]*(?:\\.\\d+)?(?:[a-z]+\\d*)?\\b)|(#\\[[^\\]]*\\])|([A-Za-z_][\\w-]*)(!?)(\\s*\\()?`, 'g');
  let out = '', last = 0, m;
  while ((m = re.exec(code))) {
    out += esc(code.slice(last, m.index));
    last = re.lastIndex;
    if (m[1]) out += `<span class="hl-com">${esc(m[1])}</span>`;
    else if (m[2]) out += `<span class="hl-str">${esc(m[2])}</span>`;
    else if (m[3]) out += `<span class="hl-num">${esc(m[3])}</span>`;
    else if (m[4] && lang === 'rust') out += `<span class="hl-attr">${esc(m[4])}</span>`;
    else if (m[4]) out += esc(m[4]);
    else if (m[5]) {
      const word = m[5], bang = m[6], paren = m[7] || '';
      if (lang === 'css') {
        const after = code.slice(last).match(/^\s*:/);
        out += after ? `<span class="hl-kw">${esc(word)}</span>` : esc(word);
        out += esc(bang) + esc(paren);
      } else if (kws.has(word)) out += `<span class="hl-kw">${esc(word)}</span>${esc(bang)}${esc(paren)}`;
      else if (bang && lang === 'rust') out += `<span class="hl-mac">${esc(word + bang)}</span>${esc(paren)}`;
      else if (paren) out += `<span class="hl-fn">${esc(word)}</span>${esc(bang)}${esc(paren)}`;
      else if (/^[A-Z]/.test(word) && lang !== 'json') out += `<span class="hl-ty">${esc(word)}</span>${esc(bang)}`;
      else out += esc(word + bang);
    }
  }
  return out + esc(code.slice(last));
}

function md(raw) {
  const text = String(raw == null ? '' : raw);
  const parts = [];
  const fence = /```(?:([a-zA-Z0-9+#_-]{1,20})\n)?\n?([\s\S]*?)```/g;
  let last = 0, m;
  while ((m = fence.exec(text))) {
    const before = text.slice(last, m.index).replace(/\n$/, '');
    if (before) parts.push(blocks(ESC_IN(before)));
    const code = m[2].replace(/\n$/, '');
    parts.push(`<pre><code>${highlight(code, m[1])}</code></pre>`);
    last = fence.lastIndex;
    if (text[last] === '\n') last++;
  }
  const rest = text.slice(last);
  if (rest) parts.push(blocks(ESC_IN(rest)));
  return ESC_OUT(parts.join(''));
}
function isJumbo(text) {
  if (!state.config.chat.jumbo) return false;
  let t = String(text || '').replace(/:([a-z0-9_+-]{1,32}):/g, (full, n) => (EMOJI_BY_NAME.has(n) ? EMOJI_BY_NAME.get(n) : full)).replace(/\s+/g, '');
  if (!t) return false;
  const found = t.match(EMOJI_RE) || [];
  if (!found.length || found.length > 27) return false;
  return t.replace(EMOJI_RE, '').replace(/[\uFE0F\u200D]/g, '') === '';
}
function plainText(raw) {
  return String(raw || '')
    .replace(/```[a-z]*\n?([\s\S]*?)```/gi, '$1')
    .replace(/<@!?([a-z0-9_]+)>/g, (f, id) => '@' + getUser(id).name)
    .replace(/<#([a-z0-9_:-]+)>/g, (f, id) => { const i = chInfo(id); return '#' + (i ? i.ch.name : 'unknown'); })
    .replace(/<t:(-?\d+)(?::([tTdDfFR]))?>/g, (f, u, s) => fmtDiscordTs(u, s))
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1')
    .replace(/:([a-z0-9_+-]{1,32}):/g, (f, n) => EMOJI_BY_NAME.get(n) || f)
    .replace(/(\*\*\*|\*\*|__|~~|\|\||\*|`)/g, '')
    .replace(/^(#{1,3}|-#|>>>|>) /gm, '');
}
