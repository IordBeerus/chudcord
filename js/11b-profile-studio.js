'use strict';
/* ============================================================================
   Edit Profile studio, cosmetics pickers, My Badges and profile widgets.
   Mirrors the profile customization flow shown in the screen recording:
   Edit Profile -> Main Profile, Nameplate, Avatar & Decoration, Banner Color,
   Profile Effect & Frame, Display Name Style, Theme & Banner, Preview Nitro,
   Board / Activity / Wishlist widgets, My Badges and Add Profile Widget.
   ========================================================================== */

const STUDIO_KEY = 'chudcord-profile-studio-v1';
const STUDIO_GAMES = [
  { n: 'Rainbow Six Siege', e: '🎯', c: '#232a36' },
  { n: 'Valorant', e: '🔫', c: '#ff4655' },
  { n: 'Rust', e: '🛠️', c: '#3b2c21' },
  { n: 'Garry\'s Mod', e: '🔧', c: '#2b4f8a' },
  { n: 'Roblox', e: '🧱', c: '#b3121a' },
  { n: 'RetroArch', e: '👾', c: '#2e3148' },
  { n: 'Zenless Zone Zero', e: '🏙️', c: '#d8d4c8' },
  { n: 'Marvel Rivals', e: '🦸', c: '#d7263d' },
  { n: 'ARC Raiders', e: '🛰️', c: '#e0a800' },
  { n: 'Baldur\'s Gate 3', e: '🐙', c: '#4b2d6b' },
  { n: 'Minecraft', e: '⛏️', c: '#3a7d2c' },
  { n: 'osu!', e: '🥁', c: '#e0007c' }
];
const STUDIO_WIDGETS = [
  { id: 'games-i-like', name: 'Games I Like', type: 'interests', desc: 'Show the games you enjoy on your profile.' },
  { id: 'games-in-rotation', name: 'Games in Rotation', type: 'stats', desc: 'Share what you are playing right now.' },
  { id: 'want-to-play', name: 'Want to Play', type: 'interests', desc: 'List the games you want to play next.' },
  { id: 'favorite-game', name: 'Favorite Game', type: 'stats', desc: 'Let everyone know why this is your favorite.' },
  { id: 'game-stats', name: 'Game Stats', type: 'stats', desc: 'Show play time and streaks.' }
];
const STUDIO_WIDGET_MAP = Object.fromEntries(STUDIO_WIDGETS.map((w) => [w.id, w]));
const STUDIO_BADGE_DETAILS = [
  { id: 'dedicated', icon: '🌱', cat: 'Account Age', name: 'STROMATOLITE', status: '9 more months', desc: 'Keep an active Discord account to level up this badge. Time will do the rest.' },
  { id: 'dabbler', icon: '🎮', cat: 'Game Variety', name: 'DABBLER', desc: 'Play more detectable PC games with Discord open to level up this badge.' },
  { id: 'streaming', icon: '📺', cat: 'Streaming', name: 'STREAMING', desc: 'Stream to other users for 1 hour to unlock this badge.' },
  { id: 'nitro', icon: '💎', cat: 'Nitro', name: 'NITRO STARTER', desc: 'Subscribe to Nitro to unlock this badge.' }
];
const STUDIO_BADGE_CATS = ['Account Age', 'Game Variety', 'Nitro', 'Streaming', 'Legacy', 'Server Booster', 'Quests', 'Collectibles', 'Events'];
const ST_STREAM_DEFAULT_HOURS = 217;
const ST_VARIETY_DEFAULT_GAMES = 8;
const ST_NITRO_DEFAULT_SINCE = '2026-08-07';
const STUDIO_COLORS = ['#3b82f6', '#23a55a', '#f0b232', '#eb459e', '#ed4245', '#8b5cf6', '#f0743e', '#17a2b8', '#a3e635', '#6b7280'];
const STUDIO_NAME_COLORS = ['#ffffff', '#3ba55d', '#3b82f6', '#8b5cf6', '#eb459e', '#ed4245', '#f0b232', '#f0743e'];
const STUDIO_WISHLIST_SUGGEST = [
  ['Nitro Gift | 1 Month', '🎁', '#5b3a8e'], ['Midnight Bloom Frame', '🌙', '#2a2350'], ['Starlight Lantern', '🏮', '#3a2f1a'],
  ['Pixel Arcade Nameplate', '👾', '#1d2b4a'], ['Crystal Wings Effect', '🪽', '#27405a'], ['Sakura Spring Frame', '🌸', '#4a2439'],
  ['Solar Orb Bundle', '🔮', '#243b4a'], ['Cozy Ember Glow', '🔥', '#4a2a1a']
];

let stUI = { previewNitro: false, tab: 'board', colorsOpen: false, themeOpen: false, basicsOpen: false, lightPreview: false, closedSuggested: false };
let stEl = null;
let stPicker = null;
let stBadgeSel = 'dedicated';
let stAgeSel = null;
let stStreamSel = null;
let stVarSel = null;
let stNitroSel = null;

function studioData() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(STUDIO_KEY) || '{}') || {}; } catch { s = {}; }
  const d = {
    widgets: Array.isArray(s.widgets) ? s.widgets.filter((x) => STUDIO_WIDGET_MAP[x]) : ['favorite-game'],
    suggested: s.suggested !== false,
    favoriteGame: typeof s.favoriteGame === 'string' && s.favoriteGame ? s.favoriteGame : 'Rainbow Six Siege',
    wishlist: Array.isArray(s.wishlist) && s.wishlist.length ? s.wishlist : ['Nitro Gift | 1 Month'],
    wishlistSuggested: Array.isArray(s.wishlistSuggested) ? s.wishlistSuggested : STUDIO_WISHLIST_SUGGEST.map((x) => x[0]),
    owned: Array.isArray(s.owned) ? s.owned : [],
    games: Array.isArray(s.games) && s.games.length ? s.games : ['Rainbow Six Siege', 'Garry\'s Mod', 'RetroArch', 'Roblox'],
    ageConfirmed: !!s.ageConfirmed,
    showNote: s.showNote !== false,
    note: typeof s.note === 'string' ? s.note : '',
    connections: Array.isArray(s.connections) ? s.connections : [
      { service: 'Twitch', handle: 'ikutsik134', meta: '' },
      { service: 'X', handle: 'PeterGriffin', meta: 'Member since Oct 22, 2026' }
    ],
    extraConns: Array.isArray(s.extraConns) ? s.extraConns : [
      { service: 'Spotify', handle: 'pix', meta: 'Member since May 20, 2026' },
      { service: 'Steam', handle: 'pix', meta: 'Member since Jan 4, 2018' }
    ],
    giftingSent: Number.isFinite(s.giftingSent) ? s.giftingSent : 0,
    streamingHours: Number.isFinite(s.streamingHours) && s.streamingHours >= 0 ? s.streamingHours : ST_STREAM_DEFAULT_HOURS,
    gamesPlayed: Number.isFinite(s.gamesPlayed) && s.gamesPlayed >= 0 ? Math.floor(s.gamesPlayed) : ST_VARIETY_DEFAULT_GAMES,
    nitroSince: s.nitroSince === '' || (typeof s.nitroSince === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.nitroSince) && !isNaN(new Date(s.nitroSince + 'T12:00:00').getTime())) ? s.nitroSince : ST_NITRO_DEFAULT_SINCE
  };
  return d;
}
let stCache = null;
function stData() { if (!stCache) stCache = studioData(); return stCache; }
function stSave() { try { localStorage.setItem(STUDIO_KEY, JSON.stringify(stCache || studioData())); } catch { /* ignore */ } }

function stProf() { return state.config.profile; }
function stHex(c, fb) { return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : fb; }
function applyProfilePatch(patch) {
  const p = state.config.profile;
  const keys = Object.keys(patch);
  if (!keys.length) return;
  for (const k of keys) p[k] = patch[k];
  const saved = {};
  for (const k of keys) saved[k] = state.config.profile[k];
  afterCfgChange('profile.' + keys[0]);
  // afterCfgChange rebuilds state.config; put the patched values back in case sanitize kept older copies
  for (const k of keys) state.config.profile[k] = saved[k];
  save();
  profileStudioRefresh();
}
function stGameByName(n) { return STUDIO_GAMES.find((g) => g.n === n) || STUDIO_GAMES[0]; }
function stGameTile(name, cls = '') {
  const g = stGameByName(name);
  return `<span class="st-gtile ${cls}" style="--gc:${esc(g.c)}"><span class="emoji">${g.e}</span></span>`;
}
function stBadgeHtml(id) {
  const d = STUDIO_BADGE_DETAILS.find((x) => x.id === id);
  return `<span class="st-bdg st-bdg-${esc(id)}" aria-hidden="true">${d ? d.icon : '🎖️'}</span>`;
}

/* ---------- Account Age full-art badges (Seed to Primordial) ---------- */
const ST_AGE_EMPTY = { key: 'seed', name: 'Seed', years: 1, rarity: 'Common', desc: 'Keep an active Discord account for 1 year to unlock this badge.', art: '' };
function stAgeTiers() { return typeof ACCOUNT_AGE_TIERS !== 'undefined' && Array.isArray(ACCOUNT_AGE_TIERS) ? ACCOUNT_AGE_TIERS : []; }
function stAgeMonthCount(since) {
  const d = new Date(String(since || '2017-09-22') + 'T12:00:00');
  if (isNaN(d.getTime())) return 0;
  const n = new Date();
  let m = (n.getFullYear() - d.getFullYear()) * 12 + (n.getMonth() - d.getMonth());
  if (n.getDate() < d.getDate()) m -= 1;
  return Math.max(0, m);
}
function stAgeDateText(since, years) {
  const d = new Date(String(since || '2017-09-22') + 'T12:00:00');
  const u = new Date(d.getFullYear() + years, d.getMonth(), d.getDate(), 12);
  return `${u.getMonth() + 1}/${u.getDate()}/${String(u.getFullYear()).slice(-2)}`;
}
function stAgeMonthsText(m) {
  const y = Math.floor(m / 12), mo = m % 12, out = [];
  if (y) out.push(`${y} year${y === 1 ? '' : 's'}`);
  if (mo) out.push(`${mo} month${mo === 1 ? '' : 's'}`);
  return out.join(', ') || '0 months';
}
function stAgeYearsText(years) { return years >= 10 ? '10+ years' : `${years} year${years === 1 ? '' : 's'}`; }
function stSinceText() {
  const s = (typeof getUser === 'function' && getUser('you').since) || '2017-09-22';
  const d = new Date(s + 'T12:00:00');
  return isNaN(d.getTime()) ? 'Sep 22, 2017' : d.toLocaleDateString(typeof loc === 'function' ? loc() : undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
function stAgeInfo() {
  const since = (typeof getUser === 'function' && getUser('you').since) || '2017-09-22';
  const tiers = stAgeTiers();
  const months = stAgeMonthCount(since);
  let idx = -1;
  tiers.forEach((t, i) => { if (months >= t.years * 12) idx = i; });
  return { since, months, tiers, idx, current: idx >= 0 ? tiers[idx] : null };
}
function stRarityPill(rarity) {
  const r = String(rarity || '').toLowerCase();
  if (!r || r === 'common') return '';
  return `<span class="stb-rarity ${esc(r)}"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.4 11.2 10.4H.8z" fill="currentColor"/></svg>${esc(r.toUpperCase())}</span>`;
}
function stAgeTier(key, info) {
  const tiers = info.tiers.length ? info.tiers : [ST_AGE_EMPTY];
  return tiers.find((t) => t.key === key) || info.current || tiers[0];
}
function stAgeRailThumb() {
  const t = stAgeInfo().current || stAgeTiers()[0] || ST_AGE_EMPTY;
  return `<span class="st-bdg st-bdg-age" aria-hidden="true"><img src="${t.art}" alt="" draggable="false"></span>`;
}

/* ---------- Streaming full-art badges (Newcomer to Phenomenon) ---------- */
const ST_STREAM_EMPTY = { key: 'newcomer', name: 'Newcomer', hours: 1, rarity: 'Common', art: '' };
function stStreamTiers() { return typeof STREAMING_TIERS !== 'undefined' && Array.isArray(STREAMING_TIERS) ? STREAMING_TIERS : []; }
function stStreamReqText(t) {
  if (!t) return '';
  const h = t.hours >= 5000 ? '5,000+' : Number(t.hours).toLocaleString('en-US');
  return `${h} hour${t.hours === 1 ? '' : 's'}`;
}
function stStreamHoursSummary(hours) { return `${Number(hours).toLocaleString('en-US')} hour${hours === 1 ? '' : 's'} streamed to others`; }
function stStreamInfo() {
  const raw = Number((typeof stData === 'function' && stData().streamingHours));
  const hours = Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : 0;
  const tiers = stStreamTiers();
  let idx = -1;
  tiers.forEach((t, i) => { if (hours >= t.hours) idx = i; });
  return { hours, tiers, idx, current: idx >= 0 ? tiers[idx] : null };
}
function stStreamTier(key, info) {
  const tiers = info.tiers.length ? info.tiers : [ST_STREAM_EMPTY];
  return tiers.find((t) => t.key === key) || info.current || tiers[0];
}
function stSmallIcon(cat, key) {
  const b = typeof BADGES !== 'undefined' ? BADGES[cat + '-' + key] : null;
  return (b && b.src) || '';
}
function stStreamDetailHtml(tier, info) {
  const unlocked = info.hours >= tier.hours;
  const p = stProf();
  const pill = stRarityPill(tier.rarity);
  const meta = unlocked
    ? `<span>${esc(stStreamHoursSummary(info.hours))}</span><span class="stb-dot">•</span><span>Unlocked</span>${pill ? `<span class="stb-dot">•</span>${pill}` : ''}`
    : `<span>${esc(stStreamReqText(tier))} required</span><span class="stb-dot">•</span><span>Locked</span>${pill ? `<span class="stb-dot">•</span>${pill}` : ''}`;
  const grid = info.tiers.map((b) => {
    const ok = info.hours >= b.hours;
    const cur = b.key === tier.key;
    const reqTxt = stStreamReqText(b);
    const ic = stSmallIcon('stream', b.key);
    const req = `${ok ? '' : `<span class="stb-sm-lk">${I.lock}</span>`}${esc(reqTxt)}`;
    return `<button type="button" class="stb-fam-track-tier${cur ? ' on' : ''}${ok ? '' : ' locked'}" data-stb-stream="${esc(b.key)}" title="${esc(b.name)} — ${esc(reqTxt)}" aria-label="${esc(b.name)} — ${esc(reqTxt)}, ${ok ? 'Unlocked' : 'Locked'}"${cur ? ' aria-current="true"' : ''}>
        ${ic ? `<img src="${ic}" alt="" draggable="false" loading="lazy">` : ''}<b>${esc(b.name)}</b><small>${req}</small>
      </button>`;
  }).join('');
  const desc = (STUDIO_BADGE_DETAILS.find((b) => b.id === 'streaming') || {}).desc || '';
  const ph = /^you$/i.test(p.name || '') ? 'Your Progress' : `${p.name}'s Progress`;
  const prog = info.tiers.length ? `<div class="stb-fam-track">
      <p class="stb-fam-track-desc">${esc(desc)}</p>
      <div class="stb-fam-track-div"></div>
      <div class="stb-fam-track-h">${esc(ph)}</div>
      <div class="stb-fam-track-grid">${grid}</div>
    </div>` : '';
  return `<img class="stb-fam-art" src="${tier.art}" alt="${esc(tier.name)} Streaming badge" draggable="false">
      <div class="stb-cat-label">Streaming</div>
      <h3 class="stb-name stb-fam-title">${esc(tier.name.toUpperCase())}</h3>
      <div class="stb-fam-meta">${meta}</div>
      ${prog}`;
}

/* ---------- Game Variety full-art badges (Sampler to Universalist) ---------- */
const ST_VARIETY_EMPTY = { key: 'sampler', name: 'Sampler', games: 2, rarity: 'Common', art: '' };
function stVarietyTiers() { return typeof GAME_VARIETY_TIERS !== 'undefined' && Array.isArray(GAME_VARIETY_TIERS) ? GAME_VARIETY_TIERS : []; }
function stVarietyReqText(t) {
  if (!t) return '';
  return t.games >= 100 ? '100+ games' : `${Number(t.games).toLocaleString('en-US')} game${t.games === 1 ? '' : 's'}`;
}
function stVarietySummary(games) { return `${Number(games).toLocaleString('en-US')} game${games === 1 ? '' : 's'} played`; }
function stVarietyInfo() {
  const raw = Number((typeof stData === 'function' && stData().gamesPlayed));
  const games = Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : 0;
  const tiers = stVarietyTiers();
  let idx = -1;
  tiers.forEach((t, i) => { if (games >= t.games) idx = i; });
  return { games, tiers, idx, current: idx >= 0 ? tiers[idx] : null };
}
function stVarietyTier(key, info) {
  const tiers = info.tiers.length ? info.tiers : [ST_VARIETY_EMPTY];
  return tiers.find((t) => t.key === key) || info.current || tiers[0];
}
function stVarietyDetailHtml(tier, info) {
  const unlocked = info.games >= tier.games;
  const p = stProf();
  const pill = stRarityPill(tier.rarity);
  const meta = unlocked
    ? `<span>${esc(stVarietySummary(info.games))}</span><span class="stb-dot">•</span><span>Unlocked</span>${pill ? `<span class="stb-dot">•</span>${pill}` : ''}`
    : `<span>${esc(stVarietyReqText(tier))} required</span><span class="stb-dot">•</span><span>Locked</span>${pill ? `<span class="stb-dot">•</span>${pill}` : ''}`;
  const grid = info.tiers.map((b) => {
    const ok = info.games >= b.games;
    const cur = b.key === tier.key;
    const reqTxt = stVarietyReqText(b);
    const ic = stSmallIcon('variety', b.key);
    const req = `${ok ? '' : `<span class="stb-sm-lk">${I.lock}</span>`}${esc(reqTxt)}`;
    return `<button type="button" class="stb-fam-track-tier${cur ? ' on' : ''}${ok ? '' : ' locked'}" data-stb-var="${esc(b.key)}" title="${esc(b.name)} — ${esc(reqTxt)}" aria-label="${esc(b.name)} — ${esc(reqTxt)}, ${ok ? 'Unlocked' : 'Locked'}"${cur ? ' aria-current="true"' : ''}>
        ${ic ? `<img src="${ic}" alt="" draggable="false" loading="lazy">` : ''}<b>${esc(b.name)}</b><small>${req}</small>
      </button>`;
  }).join('');
  const desc = (STUDIO_BADGE_DETAILS.find((b) => b.id === 'dabbler') || {}).desc || '';
  const ph = /^you$/i.test(p.name || '') ? 'Your Progress' : `${p.name}'s Progress`;
  const prog = info.tiers.length ? `<div class="stb-fam-track">
      <p class="stb-fam-track-desc">${esc(desc)}</p>
      <div class="stb-fam-track-div"></div>
      <div class="stb-fam-track-h">${esc(ph)}</div>
      <div class="stb-fam-track-grid">${grid}</div>
    </div>` : '';
  return `<img class="stb-fam-art" src="${tier.art}" alt="${esc(tier.name)} Game Variety badge" draggable="false">
      <div class="stb-cat-label">Game Variety</div>
      <h3 class="stb-name stb-fam-title">${esc(tier.name.toUpperCase())}</h3>
      <div class="stb-fam-meta">${meta}</div>
      ${prog}`;
}

/* ---------- Nitro full-art badges (Starter to Opal) ---------- */
const ST_NITRO_EMPTY = { key: 'starter', name: 'Starter', months: 0, rarity: 'Common', art: '' };
function stNitroTiers() { return typeof NITRO_TIERS !== 'undefined' && Array.isArray(NITRO_TIERS) ? NITRO_TIERS : []; }
function stNitroReqText(t) {
  if (!t || !t.months) return '';
  if (t.months >= 72) return '6+ years';
  if (t.months >= 12) { const y = Math.round(t.months / 12); return `${y} year${y === 1 ? '' : 's'}`; }
  return `${t.months} month${t.months === 1 ? '' : 's'}`;
}
function stNitroDateText(since, months) {
  const d = new Date(String(since || '') + 'T12:00:00');
  if (isNaN(d.getTime())) return '';
  const u = new Date(d.getFullYear(), d.getMonth() + (months || 0), d.getDate(), 12);
  return `${u.getMonth() + 1}/${u.getDate()}/${String(u.getFullYear()).slice(-2)}`;
}
function stNitroInfo() {
  const since = (typeof stData === 'function' && stData().nitroSince) || '';
  const d = new Date(since + 'T12:00:00');
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const active = !!since && !isNaN(d.getTime()) && since <= today;
  const months = active ? stAgeMonthCount(since) : 0;
  const tiers = stNitroTiers();
  let idx = -1;
  if (active) tiers.forEach((t, i) => { if (months >= t.months) idx = i; });
  return { since, active, months, tiers, idx, current: idx >= 0 ? tiers[idx] : null };
}
function stNitroTier(key, info) {
  const tiers = info.tiers.length ? info.tiers : [ST_NITRO_EMPTY];
  return tiers.find((t) => t.key === key) || info.current || tiers[0];
}
function stNitroDetailHtml(tier, info) {
  const p = stProf();
  const unlocked = info.active && info.months >= tier.months;
  const pill = stRarityPill(tier.rarity);
  const sinceTxt = info.active ? `Subscriber since ${stNitroDateText(info.since, 0)}` : 'Not subscribed';
  const whenTxt = info.active ? `${unlocked ? 'Unlocked' : 'Unlocks'} ${stNitroDateText(info.since, tier.months)}` : 'Locked';
  const meta = `<span>${esc(sinceTxt)}</span><span class="stb-dot">•</span><span>${esc(whenTxt)}</span>${pill ? `<span class="stb-dot">•</span>${pill}` : ''}`;
  const grid = info.tiers.map((b) => {
    const ok = info.active && info.months >= b.months;
    const cur = b.key === tier.key;
    const reqTxt = stNitroReqText(b);
    const ic = b.key === 'starter' && b.art ? b.art : stSmallIcon('nitro', b.key);
    const nameReq = `${esc(b.name)}${reqTxt ? ' — ' + esc(reqTxt) : ''}`;
    const req = `${ok ? '' : `<span class="stb-sm-lk">${I.lock}</span>`}${esc(reqTxt)}`;
    return `<button type="button" class="stb-fam-track-tier${cur ? ' on' : ''}${ok ? '' : ' locked'}" data-stb-nitro-tier="${esc(b.key)}" title="${nameReq}" aria-label="${nameReq}, ${ok ? 'Unlocked' : 'Locked'}"${cur ? ' aria-current="true"' : ''}>
        ${ic ? `<img src="${ic}" alt="" draggable="false" loading="lazy">` : ''}<b>${esc(b.name)}</b>${reqTxt || !ok ? `<small>${req}</small>` : ''}
      </button>`;
  }).join('');
  const desc = (STUDIO_BADGE_DETAILS.find((b) => b.id === 'nitro') || {}).desc || '';
  const ph = /^you$/i.test(p.name || '') ? 'Your Progress' : `${p.name}'s Progress`;
  const prog = info.tiers.length ? `<div class="stb-fam-track">
      <div class="stb-fam-track-top"><p class="stb-fam-track-desc">${esc(desc)}</p><button class="btn stb-nitro-get" type="button" data-stb-nitro>Get Nitro</button></div>
      <div class="stb-fam-track-div"></div>
      <div class="stb-fam-track-h">${esc(ph)}</div>
      <div class="stb-fam-track-grid">${grid}</div>
    </div>` : '';
  return `<img class="stb-fam-art stb-nitro-art" src="${tier.art}" alt="${esc(tier.name)} Nitro badge" draggable="false">
      <div class="stb-cat-label">Nitro</div>
      <h3 class="stb-name stb-fam-title stb-nitro-title">NITRO ${esc(tier.name.toUpperCase())}</h3>
      <div class="stb-fam-meta">${meta}</div>
      ${prog}`;
}

/* ---------- Frame / deco / nameplate tiles ---------- */
function stFrameTile(key, size = 58) {
  const fa = typeof FRAME_ASSETS !== 'undefined' && FRAME_ASSETS[key];
  if (fa) {
    const part = (cls, src) => src ? `<img class="${cls}" src="${esc(src)}" alt="" draggable="false">` : '';
    return `<span class="st-ftile frame-demo frame frame-${esc(key)}" style="width:${size}px;height:${Math.round(size * 1.28)}px"><span class="frame-demo-clip">${part('fd-mid', fa.mid)}${part('fd-top', fa.top)}${part('fd-bottom', fa.bottom)}</span></span>`;
  }
  return `<span class="st-ftile st-ftile-css frame-${esc(key)}" style="width:${size}px;height:${Math.round(size * 1.28)}px"><span class="st-ftile-face">Pix</span></span>`;
}
function stDecoTile(key, size = 42) {
  const a = typeof DECO_ASSETS !== 'undefined' && DECO_ASSETS[key];
  if (a) return `<span class="st-dtile"><img class="deco-img" style="--ds:${a.fit || 1.7}" src="${esc(a.src)}" alt="" draggable="false"><span class="avatar" style="--s:${size}px;--av:#5865f2"><span class="face">P</span></span></span>`;
  const em = (DECORATIONS.find((x) => x[0] === key) || [])[2] || '';
  return `<span class="st-dtile"><span class="deco deco-${esc(key)}">${em ? `<i class="emoji">${em}</i>` : ''}</span><span class="avatar" style="--s:${size}px;--av:#5865f2"><span class="face">P</span></span></span>`;
}
function stEffectPoster(key) {
  const a = typeof PROFILE_EFFECT_ASSETS !== 'undefined' && PROFILE_EFFECT_ASSETS[key];
  return a && a.poster ? a.poster : '';
}
function stEffectTile(key, w = 60, h = 74) {
  const pos = key && key !== 'none' ? stEffectPoster(key) : '';
  return `<span class="st-etile${key && key !== 'none' ? ' on' : ''}" style="width:${w}px;height:${h}px">${pos ? `<img src="${esc(pos)}" alt="">` : `<span class="st-etile-empty">${key && key !== 'none' ? '✨' : '∅'}</span>`}</span>`;
}

/* ---------- Studio modal ---------- */
function openProfileStudio() {
  closePopouts(); closeMenus(); hideTip();
  if (settingsEl) closeSettings();
  if (shopEl) closeShop();
  if (typeof closeHub === 'function') closeHub();
  if (stEl) { stEl.remove(); stEl = null; }
  stUI = { previewNitro: false, tab: 'board', colorsOpen: false, themeOpen: false, basicsOpen: false, lightPreview: false, closedSuggested: false };
  stEl = document.createElement('div');
  stEl.className = 'layer st-layer';
  stEl.setAttribute('role', 'dialog');
  stEl.setAttribute('aria-label', 'Edit Profile');
  document.getElementById('layers').appendChild(stEl);
  renderStudio();
  stEl.addEventListener('mousedown', (ev) => { if (ev.target === stEl) stEl.dataset.down = '1'; else delete stEl.dataset.down; });
      stEl.addEventListener('click', onStudioClick);
    stEl.addEventListener('input', onStudioInput);
    stEl.addEventListener('change', onStudioInput);
    stEl.addEventListener('toggle', (ev) => { const d = ev.target; if (d && d.classList && d.classList.contains('st-basics')) stUI.basicsOpen = d.open; }, true);
  if (!window.__stKeyBound) {
    window.__stKeyBound = true;
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && stEl && !document.querySelector('.st-picker') && !document.querySelector('.st-modal-layer') && !modals.length && !ev.defaultPrevented) {
        closeProfileStudio();
      }
    }, true);
  }
}
function closeProfileStudio() {
  if (!stEl) return false;
  stEl.remove(); stEl = null;
  if (typeof closeModal === 'function') { /* nested modals close through data-close */ }
  renderAll();
  return true;
}
function profileStudioRefresh() {
  if (!stEl) return;
  const rail = stEl.querySelector('#stRail');
  const railScroll = rail ? rail.scrollTop : 0;
  const wid = stEl.querySelector('#stWidgets');
  const widScroll = wid ? wid.scrollTop : 0;
  renderStudio();
  const r2 = stEl.querySelector('#stRail'), w2 = stEl.querySelector('#stWidgets');
  if (r2) r2.scrollTop = railScroll;
  if (w2) w2.scrollTop = widScroll;
}
function renderStudio() {
  if (!stEl) return;
  stEl.innerHTML = `<div class="studio${stUI.previewNitro ? ' previewing' : ''}" role="document">
    <button class="st-close ico-btn" type="button" data-st="close" aria-label="Close">${I.x}</button>
    <div class="st-cols">
      <aside class="st-rail" id="stRail" aria-label="Profile customization">${stRailHtml()}</aside>
      <section class="st-center" aria-label="Profile preview">${stCenterHtml()}</section>
      <aside class="st-widgets" id="stWidgets" aria-label="Profile widgets">${stWidgetsHtml()}</aside>
    </div>
    ${stUI.previewNitro ? `<div class="st-nitro-bar"><span class="st-nitro-orb">🔮</span><span>You're previewing what your profile could look like with Nitro</span><span class="grow"></span><button class="btn grey sm" type="button" data-st="exit-nitro">Exit Preview</button><button class="btn sm st-nitro-cta" type="button" data-st="get-nitro">Get Nitro</button></div>` : ''}
  </div>`;
}

function stRailHtml() {
  if (stUI.previewNitro) {
    const p = stProf();
    const ns = nameStyleAttrs('you');
    return `<div class="st-np-head"><button class="st-np-back" type="button" data-st="exit-nitro">${I.arrowL}<span>Preview Nitro</span></button>
        <p class="st-np-copy">You're previewing what your profile could look like with Nitro</p>
        <button class="st-surprise" type="button" data-st="surprise"><span class="st-dice">${sv('<rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="9" r="1" fill="currentColor"/><circle cx="15" cy="15" r="1" fill="currentColor"/><circle cx="15" cy="9" r="1" fill="currentColor"/><circle cx="9" cy="15" r="1" fill="currentColor"/>')}</span>Surprise Me</button>
      </div>
      <div class="st-rail-scroll">
        <div class="st-np-item"><span class="st-label">Display Name Style</span><button class="st-tile st-tile-ns" type="button" data-st="open-name"><span class="${ns.cls}" style="${ns.style}">${esc(p.name)}</span><span class="st-plus">${I.plus}</span></button></div>
        <div class="st-np-item"><span class="st-label">Profile Theme</span><button class="st-tile st-theme-tile" type="button" data-st="open-theme"><span class="st-theme-chip" style="background:linear-gradient(135deg,#7c3aed,#2dd4bf)"></span><span class="st-theme-chip" style="background:linear-gradient(135deg,#0ea5e9,#ec4899)"></span><span class="st-plus">${I.plus}</span></button></div>
        <div class="st-np-item"><span class="st-label">Profile Banner</span><button class="st-tile st-banner-tile" type="button" data-st="open-theme"><span class="st-banner-art"></span><span class="st-plus">${I.plus}</span></button></div>
        <div class="st-np-item"><span class="st-label">Animated Avatar</span><button class="st-tile st-anim-av" type="button" data-st="surprise">${avatarHtml('you', 42)}<span class="st-plus">${I.plus}</span></button></div>
      </div>`;
  }
  const p = stProf();
  const nm = nameplateInfo('you');
  const ns = nameStyleAttrs('you');
  const nfs = (FRAMES.find((x) => x[0] === p.frame) || ['none', 'None'])[1];
  const effs = (PROFILE_EFFECTS.find((x) => x[0] === (p.profileEffect || 'none')) || ['none', 'None'])[1];
  return `<button class="st-rail-title" type="button" data-st="main-menu"><span>${esc(stUI.serverName || 'Main Profile')}</span>${I.chevDown}<span class="grow"></span><span class="st-rail-mini">${I.chevLeft}${I.chevLeft}</span></button>
    <div class="st-rail-scroll">
      <details class="st-basics"${stUI.basicsOpen ? ' open' : ''}>
        <summary>Display Name, Pronouns &amp; Bio</summary>
        <label class="st-f"><span>Display Name</span><input class="input" data-st-input="name" maxlength="32" value="${esc(p.name)}"></label>
        <label class="st-f"><span>Username</span><input class="input" data-st-input="username" maxlength="32" value="${esc(p.username)}"></label>
        <label class="st-f"><span>Pronouns</span><input class="input" data-st-input="pronouns" maxlength="40" placeholder="Add your pronouns" value="${esc(p.pronouns)}"></label>
        <label class="st-f"><span>About Me</span><textarea class="input" data-st-input="bio" maxlength="300" rows="3" placeholder="You can use markdown and links if you'd like.">${esc(p.bio)}</textarea></label>
      </details>
      <div class="st-item"><div class="st-label">Nameplate</div>
        <button class="st-tile st-nameplate-tile" type="button" data-st="open-nameplate">${p.nameplate && p.nameplate !== 'none' ? `<span class="np-demo ${nm.cls}">${nm.video}<span>${esc(p.name)}</span></span>` : '<span class="st-none">None</span>'}<span class="st-plus">${I.plus}</span></button></div>
      <div class="st-item"><div class="st-label">Avatar &amp; Decoration</div>
        <div class="st-row2">
          <button class="st-tile st-avatar-tile" type="button" data-st="avatar-menu" aria-label="Avatar options">${avatarHtml('you', 44)}<span class="st-edit-dot">${I.edit}</span></button>
          <button class="st-tile st-deco-tile" type="button" data-st="open-deco" aria-label="Change Avatar Decoration">${stDecoTile(p.decoration || 'none', 38)}<span class="st-plus">${I.plus}</span></button>
        </div></div>
      <div class="st-item"><div class="st-label">Banner Color</div>
        <button class="st-tile st-color-tile" type="button" data-st="toggle-colors"><span class="st-color-chip" style="background:${esc(p.banner)}"></span><span class="st-none">${esc(p.banner.toUpperCase())}</span>${stUI.colorsOpen ? I.chevDown : I.chevRight}</button>
        ${stUI.colorsOpen ? `<div class="st-swatches"><div class="st-swatch-row">${STUDIO_COLORS.map((c) => `<button type="button" class="st-swatch${p.banner.toLowerCase() === c.toLowerCase() ? ' on' : ''}" style="background:${c}" data-st-color="${c}" aria-label="Banner color ${c}"></button>`).join('')}</div>
          <div class="st-color-row"><input type="color" data-st-input="banner" value="${esc(p.banner)}" aria-label="Custom banner color"><button type="button" class="btn link sm" data-st="reset-banner">Reset</button></div></div>` : ''}</div>
      <div class="st-item"><div class="st-label">Profile Effect &amp; Frame</div>
        <div class="st-row2">
          <button class="st-tile st-effect-tile" type="button" data-st="open-effect" aria-label="Change Profile Effect">${stEffectTile(p.profileEffect || 'none')}<span class="st-tile-cap">${esc(effs)}</span><span class="st-plus">${I.plus}</span></button>
          <button class="st-tile st-frame-tile" type="button" data-st="open-frame" aria-label="Change Profile Frame">${stFrameTile(p.frame || 'none', 36)}<span class="st-tile-cap">${esc(nfs)}</span><span class="st-plus">${I.plus}</span></button>
        </div></div>
      <div class="st-nitro-box"><span class="st-nl">${I.lock}</span><div><b>Level up your look, only with Nitro</b><button class="btn sm st-nitro-btn" type="button" data-st="preview-nitro">Preview Nitro</button></div></div>
      <div class="st-item"><div class="st-label">Display Name Style</div>
        <button class="st-tile st-tile-ns" type="button" data-st="open-name"><span class="${ns.cls}" style="${ns.style}">${esc(p.name)}</span><span class="st-plus">${I.plus}</span></button></div>
      <div class="st-item"><div class="st-label">Theme &amp; Banner</div>
        <button class="st-tile st-theme-tile" type="button" data-st="open-theme"><span class="st-theme-chip" style="background:${p.themeOn ? `linear-gradient(135deg,${esc(p.themeP)},${esc(p.themeS)})` : 'var(--active)'}"></span><span class="st-theme-banner" style="background:${esc(p.banner)}"></span><span class="st-plus">${I.plus}</span></button>
        ${stUI.themeOpen ? `<div class="st-theme-panel"><label class="st-check"><input type="checkbox" data-st-input="themeOn"${p.themeOn ? ' checked' : ''}><span>Use a two-colour profile theme</span></label>
          <div class="st-color-row"><label class="st-mini-pick"><input type="color" data-st-input="themeP" value="${esc(p.themeP)}" aria-label="Theme primary color"><small>Primary</small></label><label class="st-mini-pick"><input type="color" data-st-input="themeS" value="${esc(p.themeS)}" aria-label="Theme accent color"><small>Accent</small></label></div></div>` : ''}</div>
      <div class="st-item"><div class="st-label">Server Tag</div>
        <div class="st-tag-row"><span class="st-tag-chip">${esc(p.clan || 'NONE')}</span><input class="input st-tag-input" data-st-input="clan" maxlength="4" placeholder="RUST" value="${esc(p.clan || '')}" aria-label="Server tag"></div></div>
      <button class="st-badges-btn" type="button" data-st="open-badges">${stAgeRailThumb()}<span><b>My Badges</b><small>Browse and customize your badges</small></span>${I.chevRight}</button>
    </div>`;
}

function stCenterHtml() {
  const p = stProf();
  const u = getUser('you');
  const nm = nameplateInfo('you');
  const ns = nameStyleAttrs('you');
  const pt = profileThemeAttrs('you');
  const fa = typeof FRAME_ASSETS !== 'undefined' && FRAME_ASSETS[p.frame];
  const fpb = fa ? (fa.pb || 90) : 0;
  const bubble = u.activity && (u.activity.text || u.activity.emoji)
    ? `<div class="pf-bubble">${u.activity.emoji ? `<span class="emoji">${esc(u.activity.emoji)}</span>` : ''}<span>${esc(u.activity.text || '')}</span></div>` : '';
  const badges = (p.badges || []).slice(0, 4).map((b) => badgeHtml(b)).join('');
  const conns = stData().connections.map((c) => `<div class="st-conn"><span class="st-conn-ic">${c.service === 'Twitch' ? '🎮' : c.service === 'X' ? '𝕏' : '🔗'}</span><div><b>${esc(c.handle)}</b>${c.meta ? `<small>${esc(c.meta)}</small>` : ''}</div></div>`).join('');
  const nameHtml = p.nameplate && p.nameplate !== 'none'
    ? `<span class="np-demo ${nm.cls}">${nm.video}<span class="${ns.cls}" style="${ns.style}">${esc(p.name)}</span></span>`
    : `<span class="${ns.cls}" style="${ns.style}">${esc(p.name)}</span>`;
  return `<div class="st-card-wrap">
      <div class="profile st-profile ${frameCls('you')}${pt.cls}${stUI.previewNitro ? ' st-nitro-skin' : ''}" style="${fa ? `--fpb:${fpb}px;` : ''}${stUI.previewNitro ? '' : pt.style}">
        <div class="pf-banner" style="${esc(bannerStyleAttr(p.banner, p.bannerImg))}"><div class="pf-av">${avatarHtml('you', 80)}</div>${bubble}</div>
        <div class="pf-body">
          <div class="pf-name">${nameHtml}</div>
          <div class="pf-sub"><span>${esc(p.username)}</span>${p.pronouns ? `<span class="dot"></span><span>${esc(p.pronouns)}</span>` : ''}${p.clan ? `<span class="tag clan">🦀 ${esc(p.clan)}</span>` : ''}<span class="pf-badges">${badges}</span></div>
          <div class="st-actions"><button class="btn st-msg-btn" type="button" data-st="demo-action" data-msg="That is how friends see your profile.">Message</button><button class="st-round" type="button" data-st="demo-action" data-msg="Friend request sent (demo)." aria-label="Add Friend" data-tip="Add Friend">${I.invite}</button><button class="st-round" type="button" data-st="demo-action" data-msg="Calling is not part of this demo." aria-label="Start Voice Call" data-tip="Start Voice Call">${I.phone}</button><button class="st-round" type="button" data-st="demo-action" data-msg="More profile actions." aria-label="More" data-tip="More">${I.more}</button></div>
          ${p.bio ? `<div class="pf-sec"><div class="pf-bio md">${md(p.bio)}</div></div>` : ''}
          <div class="pf-sec"><h4>Member Since</h4><div class="pf-bio st-since"><span class="st-dc">${LOGO_MINI()}</span><span>${esc(stSinceText())}</span></div></div>
          <div class="pf-sec"><h4>Roles</h4><div class="pf-roles"><button class="role-add" type="button" data-st="demo-action" data-msg="Roles are managed in Server Settings." aria-label="Add Role">${I.plus}</button><span class="st-muted">Add Role</span></div></div>
          <div class="pf-sec"><h4>Connections</h4>${conns}<button class="st-add-link" type="button" data-st="add-connection">${I.plus} Add Connection</button></div>
          <div class="pf-sec"><h4>Note <small>Only visible to you</small></h4><textarea class="pf-note" rows="1" data-st-input="note" placeholder="Click to add a note" maxlength="256">${esc(stData().note)}</textarea></div>
        </div>
        ${profileEffectHtml('you')}${frameLayerHtml('you')}
      </div>
    </div>`;
}
function LOGO_MINI() {
  return `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M20.3 4.4A19 19 0 0 0 15.6 3l-.6 1.2a17 17 0 0 0-6 0L8.4 3a19 19 0 0 0-4.7 1.4C1.3 9.1.7 13.6 1 18a19 19 0 0 0 5.8 3l1.2-2a12 12 0 0 1-1.9-.9l.5-.4a13.6 13.6 0 0 0 10.8 0l.5.4c-.6.4-1.2.7-1.9.9l1.2 2a19 19 0 0 0 5.8-3c.4-5.2-.6-9.6-2.7-13.6ZM8.6 15.3c-1.1 0-2-1-2-2.3s.9-2.3 2-2.3 2 1 2 2.3-.9 2.3-2 2.3Zm6.8 0c-1.1 0-2-1-2-2.3s.9-2.3 2-2.3 2 1 2 2.3-.9 2.3-2 2.3Z"/></svg>`;
}

function stWidgetCard(id, mode = 'self') {
  const p = stProf();
  switch (id) {
    case 'favorite-game': return `<div class="st-wcard"><div class="st-wcard-head"><b>Favorite Game</b>${mode === 'self' ? `<button class="st-wmore" type="button" data-st="pick-fav" data-tip="Change favorite game" aria-label="Change favorite game">${I.more}</button>` : ''}</div>
      <div class="st-fav"><span class="st-gtile big" style="--gc:${esc(stGameByName(stData().favoriteGame).c)}"><span class="emoji">${stGameByName(stData().favoriteGame).e}</span></span><div><b>${esc(stData().favoriteGame)}</b><small>Let everyone know why this is your favorite</small></div></div>
      <div class="st-wtags"><span class="st-tagpill">+ Add Tag</span><span class="st-tagpill">FPS</span><span class="st-tagpill">Tactical</span></div></div>`;
    case 'games-i-like': return `<div class="st-wcard"><div class="st-wcard-head"><b>Games I Like</b>${mode === 'self' ? `<button class="st-wmore" type="button" data-st="remove-widget" data-id="games-i-like" data-tip="Remove widget" aria-label="Remove widget">${I.x}</button>` : ''}</div>
      <div class="st-collage">${['Valorant', 'Minecraft', 'Baldur\'s Gate 3'].map((n) => stGameTile(n)).join('')}</div><small class="st-wsmall">3 games</small></div>`;
    case 'games-in-rotation': return `<div class="st-wcard"><div class="st-wcard-head"><b>Games in Rotation</b>${mode === 'self' ? `<button class="st-wmore" type="button" data-st="remove-widget" data-id="games-in-rotation" aria-label="Remove widget">${I.x}</button>` : ''}</div>
      <div class="st-rot"><span class="st-rot-ic">🔫</span><div><b>Valorant</b><small>Most played this week</small><span class="st-bar"><i style="width:72%"></i></span></div><b class="st-rot-num">42%</b></div>
      <div class="st-rot"><span class="st-rot-ic">🛠️</span><div><b>Rust</b><small>Second most played</small><span class="st-bar"><i style="width:31%"></i></span></div><b class="st-rot-num">31%</b></div></div>`;
    case 'want-to-play': return `<div class="st-wcard"><div class="st-wcard-head"><b>Want to Play</b>${mode === 'self' ? `<button class="st-wmore" type="button" data-st="remove-widget" data-id="want-to-play" aria-label="Remove widget">${I.x}</button>` : ''}</div>
      <div class="st-collage">${['ARC Raiders', 'Rust', 'Zenless Zone Zero'].map((n) => stGameTile(n)).join('')}</div><small class="st-wsmall">Season 11 • Rust • Silksong</small></div>`;
    case 'game-stats': return `<div class="st-wcard"><div class="st-wcard-head"><b>Game Stats</b>${mode === 'self' ? `<button class="st-wmore" type="button" data-st="remove-widget" data-id="game-stats" aria-label="Remove widget">${I.x}</button>` : ''}</div>
      <div class="st-stats"><div><b>128</b><small>Hours</small></div><div><b>14</b><small>Games</small></div><div><b>3×</b><small>Streak</small></div></div></div>`;
    default: return `<div class="st-wcard"><b>${esc((STUDIO_WIDGET_MAP[id] || {}).name || id)}</b></div>`;
  }
}
function stWidgetsHtml() {
  const d = stData();
  const tab = stUI.tab;
  let body = '';
  if (stUI.previewNitro) {
    body = `<div class="st-wsec"><div class="st-wh">Your Widgets</div>${stWidgetCard('favorite-game')}</div>`;
  } else if (tab === 'board') {
    const mine = d.widgets.map((id) => stWidgetCard(id)).join('');
    body = `<div class="st-wsec"><div class="st-wh"><span>Your Widgets</span><button class="st-addw" type="button" data-st="add-widget">${I.plus} Add Widget</button></div>${mine || '<div class="st-empty-w">No widgets yet. Add one to show games and activity on your profile.</div>'}</div>
      ${d.suggested && !stUI.closedSuggested ? `<div class="st-wsec"><div class="st-wh"><span>Suggested for you</span><button class="st-wmore" type="button" data-st="close-suggested" aria-label="Dismiss suggestions">${I.x}</button></div>
        <div class="st-sugg-grid">
          <button class="st-sugg" type="button" data-st="add-sugg" data-id="games-i-like"><div class="st-collage">${['Zenless Zone Zero', 'Valorant', 'Minecraft'].map((n) => stGameTile(n)).join('')}</div><span>Games I Like</span><i class="st-sugg-plus">${I.plus}</i></button>
          <button class="st-sugg" type="button" data-st="add-sugg" data-id="favorite-game"><div class="st-sugg-art" style="background:linear-gradient(150deg,#c62828,#4a0d1a)"><span class="emoji">🦸</span></div><span>Marvel Rivals</span><i class="st-sugg-plus">${I.plus}</i></button>
        </div></div>` : ''}
      `;
  } else if (tab === 'activity') {
    body = `<div class="st-wsec"><div class="st-wh"><span>Current activity</span></div>
        <div class="st-act-card"><div class="st-act-top"><span class="st-act-ic" style="background:linear-gradient(135deg,#1d4ed8,#7c3aed)">🖥️</span><div><b>Playing Freebuff</b><small>Coding with Freebuff</small></div></div><div class="st-act-bar"><i style="width:76%"></i></div><div class="st-act-times"><span>43:57:00 elapsed</span><button class="btn grey sm" type="button" data-st="demo-action" data-msg="Freebuff is where you are already coding.">Get Freebuff</button></div></div>
        <div class="st-act-card"><div class="st-act-top"><span class="st-act-ic" style="background:linear-gradient(135deg,#14532d,#84cc16)">🎵</span><div><b>Listening to Spotify</b><small>Comatose — Skillet</small></div></div><div class="st-act-bar"><i style="width:54%"></i></div><div class="st-act-times"><span>02:04 / 03:50</span></div></div>
      </div>
      <div class="st-wsec"><div class="st-wh"><span>Recent activity</span></div>
        ${[['Roblox', '🧱', '1d ago', '3x Streak', 'Trending'], ['Garry\'s Mod', '🔧', '2d ago', '48 hrs', 'Recent'], ['RetroArch', '👾', '1w ago', '12 hrs', 'New Player']].map(([n, e, t, a, b]) => `<div class="st-recent"><span class="st-gtile" style="--gc:${esc(stGameByName(n).c)}"><span class="emoji">${e}</span></span><div><b>${esc(n)}</b><small>${esc(t)} • ${esc(a)}</small></div><span class="st-tagpill">${esc(b)}</span><button class="st-wmore" type="button" data-st="demo-action" data-msg="Activity options are demo only." aria-label="More">${I.more}</button></div>`).join('')}
      </div>`;
  } else {
    const items = d.wishlist.map((name) => `<div class="st-wish-item"><span class="st-wish-art">🎁</span><div><b>${esc(name)}</b><small>Nitro gift</small></div><button class="st-wmore" type="button" data-st="remove-wish" data-name="${esc(name)}" aria-label="Remove item">${I.x}</button></div>`).join('');
    const sug = STUDIO_WISHLIST_SUGGEST.filter((x) => d.wishlistSuggested.includes(x[0])).map(([n, e, c]) => `<button class="st-wish-tile" type="button" data-st="add-wish" data-name="${esc(n)}" style="--wc:${esc(c)}" aria-label="Add ${esc(n)} to wishlist"><span class="emoji">${e}</span><i>${I.plus}</i></button>`).join('');
    body = `<div class="st-wsec"><div class="st-wh"><span>Wishlist</span></div>
        <p class="st-wcopy">${stBadgeHtml('nitro')} Only your friends will be able to see the content in this tab.</p>
        <div class="st-wish-bar"><b>${d.wishlist.length} Item${d.wishlist.length === 1 ? '' : 's'}</b><span class="grow"></span><button class="st-addw" type="button" data-st="add-widget-list">${I.plus} Add Item</button><button class="st-wmore" type="button" data-st="demo-action" data-msg="Wishlist options are demo only." aria-label="More">${I.more}</button></div>
        ${items}
        <div class="st-wh st-wish-sug-h"><span>Suggested items for you</span></div>
        <div class="st-wish-grid">${sug || '<p class="st-wcopy">Every suggestion is already on your wishlist.</p>'}</div>
      </div>`;
  }
  return `<div class="st-tabs" role="tablist"><button type="button" class="st-tab${tab === 'board' ? ' on' : ''}" data-st-tab="board">Board</button><button type="button" class="st-tab${tab === 'activity' ? ' on' : ''}" data-st-tab="activity">Activity</button><button type="button" class="st-tab${tab === 'wishlist' ? ' on' : ''}" data-st-tab="wishlist">Wishlist</button></div>
    <div class="st-wscroll">${body}</div>`;
}

/* ---------- Studio events ---------- */
function onStudioClick(ev) {
  if (ev.target === stEl) { if (stEl.dataset.down) closeProfileStudio(); return; }
  const tab = ev.target.closest('[data-st-tab]');
  if (tab) { stUI.tab = tab.dataset.stTab; profileStudioRefresh(); return; }
  const sw = ev.target.closest('[data-st-color]');
  if (sw) { applyProfilePatch({ banner: sw.dataset.stColor }); return; }
  const act = ev.target.closest('[data-st]');
  if (!act) return;
  const a = act.dataset.st;
  switch (a) {
    case 'close': closeProfileStudio(); break;
    case 'main-menu': openMenu([
      { label: 'Main Profile', icon: I.user, check: true },
      { label: 'Per-Server Profiles', icon: I.users, act: () => toast('Pick a server to edit a per-server profile. Main Profile is shown here.', '🏠') },
      { sep: true },
      { label: 'Edit Account Settings', icon: I.gear, act: () => { const keep = stEl; stEl = null; if (keep) keep.remove(); openSettings('profiles'); } }
    ], act, 'right-start'); break;
    case 'avatar-menu': openMenu([
      { label: 'Change Avatar', icon: I.upload, act: () => $('avatarInput').click() },
      { label: 'Change Avatar Decoration', icon: I.sparkle, act: () => openStudioPicker('deco') },
      { sep: true },
      { label: 'Remove Avatar', icon: I.trash, danger: true, act: () => { applyProfilePatch({ avatarImg: '' }); toast('Avatar image removed.', '🖼️'); } }
    ], act, 'right-start'); break;
    case 'open-deco': openStudioPicker('deco'); break;
    case 'open-nameplate': openNameplatePicker(); break;
    case 'open-frame': openStudioPicker('frame'); break;
    case 'open-effect': openStudioPicker('effect'); break;
    case 'open-name': openStudioPicker('name'); break;
    case 'toggle-colors': stUI.colorsOpen = !stUI.colorsOpen; profileStudioRefresh(); break;
    case 'reset-banner': applyProfilePatch({ banner: DEFAULT_CONFIG.profile.banner }); break;
    case 'open-theme': stUI.themeOpen = !stUI.themeOpen; profileStudioRefresh(); break;
    case 'open-badges': openBadgesModal(stBadgeSel); break;
    case 'preview-nitro': stUI.previewNitro = true; profileStudioRefresh(); break;
    case 'exit-nitro': stUI.previewNitro = false; profileStudioRefresh(); break;
    case 'get-nitro': closeProfileStudio(); if (typeof openHub === 'function') openHub('nitro'); break;
    case 'surprise': stSurprise(); break;
    case 'demo-action': toast(act.dataset.msg || 'This is a demo.', '✨'); break;
    case 'add-connection': openAddConnectionModal(); break;
    case 'add-widget': openAddWidgetModal(); break;
    case 'add-widget-list': openAddWidgetModal(); break;
    case 'close-suggested': stData().suggested = false; stSave(); profileStudioRefresh(); break;
    case 'add-sugg': { const id = act.dataset.id; const d = stData(); if (!d.widgets.includes(id)) d.widgets.push(id); d.suggested = false; stSave(); profileStudioRefresh(); toast('Widget added to your board.', '🧩'); break; }
    case 'remove-widget': { const d = stData(); d.widgets = d.widgets.filter((x) => x !== act.dataset.id); stSave(); profileStudioRefresh(); break; }
    case 'pick-fav': openMenu(STUDIO_GAMES.slice(0, 10).map((g) => ({ label: g.n, icon: `<span class="emoji">${g.e}</span>`, check: g.n === stData().favoriteGame, act: () => { stData().favoriteGame = g.n; stSave(); profileStudioRefresh(); } })), act, 'left-start'); break;
    case 'remove-wish': { const d = stData(); d.wishlist = d.wishlist.filter((x) => x !== act.dataset.name); stSave(); profileStudioRefresh(); break; }
    case 'add-wish': { const d = stData(); const n = act.dataset.name; if (!d.wishlist.includes(n)) d.wishlist.push(n); d.wishlistSuggested = d.wishlistSuggested.filter((x) => x !== n); stSave(); profileStudioRefresh(); break; }
  }
}
function stSurprisePicker(kind) {
  const pool = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const p = {};
  if (kind === 'deco') { const a = DECORATIONS.filter((x) => x[0] !== 'none').slice(0, 40); p.decoration = pool(a)[0]; }
  else if (kind === 'frame') { const a = FRAMES.filter((x) => x[0] !== 'none').slice(0, 24); if (a.length) p.frame = pool(a)[0]; }
  else if (kind === 'effect') { const a = PROFILE_EFFECTS.filter((x) => x[0] !== 'none').slice(0, 16); p.profileEffect = pool(a)[0]; }
  else if (kind === 'nameplate') { const a = NAMEPLATES.filter((x) => x[0] !== 'none'); if (a.length) p.nameplate = pool(a)[0]; }
  else if (kind === 'name') { p.nameFont = pool(NAME_FONTS.slice(1))[0]; p.nameEffect = pool(NAME_EFFECTS.slice(1))[0]; p.nameC1 = pool(STUDIO_NAME_COLORS); p.nameC2 = pool(STUDIO_COLORS); }
  applyProfilePatch(p);
  toast('Surprise! A new look was picked for you.', '🎲');
}
function stSurprise() {
  const pool = (arr, n) => arr[Math.floor(Math.random() * Math.min(arr.length, n))];
  const decoPool = DECORATIONS.filter((x) => x[0] !== 'none').slice(0, 40);
  const framePool = FRAMES.filter((x) => x[0] !== 'none').slice(0, 24);
  const effPool = PROFILE_EFFECTS.filter((x) => x[0] !== 'none').slice(0, 16);
  const fontPool = NAME_FONTS.slice(1);
  const effStyle = NAME_EFFECTS.slice(1);
  const c1 = STUDIO_NAME_COLORS[Math.floor(Math.random() * STUDIO_NAME_COLORS.length)];
  const c2 = STUDIO_COLORS[Math.floor(Math.random() * STUDIO_COLORS.length)];
  applyProfilePatch({
    decoration: pool(decoPool, decoPool.length)[0], frame: pool(framePool, framePool.length)[0], profileEffect: pool(effPool, effPool.length)[0],
    nameFont: pool(fontPool, fontPool.length)[0], nameEffect: pool(effStyle, effStyle.length)[0], nameC1: c1, nameC2: c2,
    themeOn: true, themeP: STUDIO_COLORS[Math.floor(Math.random() * STUDIO_COLORS.length)], themeS: STUDIO_COLORS[Math.floor(Math.random() * STUDIO_COLORS.length)]
  });
  toast('Surprise! A new look was picked for you.', '🎲');
}
function onStudioInput(ev) {
  const t = ev.target;
  const key = t.dataset && t.dataset.stInput;
  if (!key) return;
  if (key === 'note') { stData().note = t.value.slice(0, 256); stSave(); return; }
  if (ev.type !== 'change') return;
  if (key === 'themeOn') { applyProfilePatch({ themeOn: t.checked }); return; }
  if (key === 'clan') { applyProfilePatch({ clan: String(t.value || '').toUpperCase().slice(0, 4) }); return; }
  if (key === 'name' || key === 'username' || key === 'pronouns' || key === 'bio' || key === 'banner' || key === 'themeP' || key === 'themeS') applyProfilePatch({ [key]: t.value });
}

/* ---------- Cosmetics pickers ---------- */
const ST_PICKER_FIELDS = {
  deco: ['decoration'], frame: ['frame'], effect: ['profileEffect'],
  name: ['nameFont', 'nameEffect', 'nameC1', 'nameC2'], nameplate: ['nameplate']
};
function stOwned(kind, key) { return stData().owned.includes(kind + ':' + key); }
function stOwn(kind, key) { const d = stData(); const id = kind + ':' + key; if (!d.owned.includes(id)) { d.owned.push(id); stSave(); } }

function openStudioPicker(kind) {
  const fields = ST_PICKER_FIELDS[kind];
  const snap = {};
  for (const f of fields) snap[f] = stProf()[f];
  let committed = false;
  const titles = { deco: 'Change Avatar Decoration', frame: 'Change Profile Frame', effect: 'Change Profile Effect', name: 'Change Display Name Style', nameplate: 'Change Nameplate' };
  const layer = openModal({
    raw: true, body: '', onClose() {
      if (!committed) { applyProfilePatch(snap); }
      stPicker = null;
      profileStudioRefresh();
    }
  });
  stPicker = { layer, kind, commit() { committed = true; save(); closeModal(layer); toast(titles[kind] + ' saved.', '✨'); }, redraw() { const host = layer.querySelector('.st-picker'); if (host) host.outerHTML = stPickerHtml(kind); bindStPicker(layer, kind); } };
  layer.classList.add('st-modal-layer');
  layer.innerHTML = stPickerHtml(kind);
  bindStPicker(layer, kind);
  layer.addEventListener('mousedown', (ev) => { layer._down = ev.target === layer; });
  layer.addEventListener('click', (ev) => {
    if (ev.target === layer && layer._down) { ev.stopPropagation(); closeModal(layer); return; }
    if (ev.target.closest('[data-stp="cancel"]')) { closeModal(layer); return; }
    if (ev.target.closest('[data-stp="apply"]')) { const pk = stPicker; if (pk && pk.kind === 'name') { save(); } if (pk) pk.commit(); return; }
    if (ev.target.closest('[data-stp="surprise"]')) { stSurprisePicker(kind); stPicker && stPicker.redraw(); return; }
    if (ev.target.closest('[data-stp="light"]')) { stUI.lightPreview = !stUI.lightPreview; stPicker && stPicker.redraw(); return; }
    if (ev.target.closest('[data-stp="shop"]')) { const tab = kind === 'frame' ? 'frame' : kind === 'effect' ? 'pfx' : kind === 'deco' ? 'deco' : 'font'; closeModal(layer); committed = true; closeProfileStudio(); openShop(); shopUI.tab = 'browse'; shopUI.types = new Set([kind === 'nameplate' ? 'nameplates' : tab === 'pfx' ? 'profilefx' : tab === 'deco' ? 'decorations' : tab === 'frame' ? 'frames' : 'effects']); shopUI.q = ''; renderShop(true); return; }
    const pick = ev.target.closest('[data-stp-pick]');
    if (pick && stPicker) { stPickChoice(kind, pick.dataset.stpPick, pick); return; }
    const nsw = ev.target.closest('[data-stp-nsw]');
    if (nsw && stPicker) { stPickChoice(kind, 'bg:' + nsw.dataset.stpNsw, nsw); return; }
    const tab = ev.target.closest('[data-stp-tab]');
    if (tab && stPicker) { stPicker.tab = tab.dataset.stpTab; stPicker.redraw(); return; }
  });
}
function stPickChoice(kind, key, el) {
  if (el && el.classList && el.classList.contains('locked')) toast('Unlocked! Everything is free in this demo.', '✨');
  const p = stProf();
  if (kind === 'deco') { stOwn('deco', key); applyProfilePatch({ decoration: key }); }
  else if (kind === 'frame') { stOwn('frame', key); applyProfilePatch({ frame: key }); }
  else if (kind === 'effect') { stOwn('effect', key); applyProfilePatch({ profileEffect: key === 'none' ? 'none' : key }); }
  else if (kind === 'nameplate') { stOwn('nameplate', key); applyProfilePatch({ nameplate: key }); }
  else if (kind === 'name') {
    if (key.startsWith('font:')) { const f = key.slice(5); applyProfilePatch({ nameFont: f }); }
    else if (key.startsWith('fx:')) { const f = key.slice(3); applyProfilePatch({ nameEffect: f }); }
    else if (key.startsWith('col:')) { const c = key.slice(4); const c2 = STUDIO_COLORS[(STUDIO_NAME_COLORS.indexOf(c) + 4) % STUDIO_COLORS.length] || '#5865f2'; applyProfilePatch({ nameC1: c, nameC2: c2 }); }
  }
  stPicker && stPicker.redraw();
}
function stPickerShell(kind, title, leftHtml, extraFoot = '') {
  const back = sv('<path d="M19 12H5M11 18l-6-6 6-6"/>');
  return `<div class="st-picker st-picker-${kind}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="stp-left">
      <button class="stp-back" type="button" data-stp="cancel" aria-label="Back">${back}</button>
      <h2 class="stp-title">${esc(title)}</h2>
      <div class="stp-body">${leftHtml}</div>
      <div class="stp-foot">${extraFoot || `<button class="btn link" type="button" data-stp="cancel">Cancel</button><button class="btn" type="button" data-stp="apply">Apply</button>`}</div>
    </div>
    <div class="stp-right">
      <div class="stp-preview">${stMiniPreviewHtml()}</div>
      ${kind === 'name' ? `<p class="stp-note">Note: Display name colors and effects will not appear in servers. Styles may also look different across Discord and light/dark mode. <a>Learn more</a></p>` : ''}
    </div>
  </div>`;
}
function stMiniPreviewHtml() {
  const p = stProf();
  const nm = nameplateInfo('you');
  const ns = nameStyleAttrs('you');
  const fa = typeof FRAME_ASSETS !== 'undefined' && FRAME_ASSETS[p.frame];
  const fpb = fa ? (fa.pb || 90) : 0;
  const pt = profileThemeAttrs('you');
  return `<div class="st-mini-wrap${stUI.lightPreview ? ' light' : ''}">
    <div class="st-mini-profile">
      <div class="profile st-profile ${frameCls('you')}${pt.cls}" style="${fa ? `--fpb:${fpb}px;` : ''}${pt.style}">
        <div class="pf-banner" style="${esc(bannerStyleAttr(p.banner, p.bannerImg))}"><div class="pf-av">${avatarHtml('you', 64)}</div></div>
        <div class="pf-body">
          <div class="pf-name">${p.nameplate && p.nameplate !== 'none' ? `<span class="np-demo ${nm.cls}">${nm.video}<span class="${ns.cls}" style="${ns.style}">${esc(p.name)}</span></span>` : `<span class="${ns.cls}" style="${ns.style}">${esc(p.name)}</span>`}</div>
          <div class="pf-sub"><span>${esc(p.username)}</span>${p.pronouns ? `<span class="dot"></span><span>${esc(p.pronouns)}</span>` : ''}<span class="pf-badges">${(p.badges || []).slice(0, 3).map((b) => badgeHtml(b)).join('')}</span></div>
          <div class="pf-sec"><div class="pf-bio">@${esc(p.username)} 👍</div></div>
          <button class="btn st-example-btn" type="button">Example Button</button>
        </div>
        ${profileEffectHtml('you')}${frameLayerHtml('you')}
      </div>
    </div>
    ${stPicker && stPicker.kind === 'name' ? `<div class="st-mini-chat"><div class="st-mc-msg">${avatarHtml('you', 36)}<div><div class="st-mc-head"><span class="${ns.cls}" style="${ns.style}">${esc(p.name)}</span><span class="st-mc-bot">APP</span><small>6:28 PM</small></div><p>does anyone read this?</p></div></div><div class="st-mc-msg">${avatarHtml('you', 36)}<div><div class="st-mc-head"><span class="${ns.cls}" style="${ns.style}">${esc(p.name)}</span><span class="st-mc-bot">APP</span><small>6:29 PM</small></div><p>here's a link <span class="st-mc-link">discord.com/accessibility</span></p></div></div><div class="st-mc-react"><span>${stBadgeHtml('dabbler')} 3</span><span>${stBadgeHtml('streaming')} 1</span></div></div>` : ''}
  </div>`;
}
function stPickerHtml(kind) {
  const p = stProf();
  if (kind === 'deco') {
    const list = DECORATIONS.filter((x) => x[0] !== 'none').slice(0, 39);
    const tile = ([k, label]) => { const locked = !stOwned('deco', k) && !(p.decoration === k); return `<button type="button" class="stp-tile stp-deco${p.decoration === k ? ' on' : ''}${locked ? ' locked' : ''}" data-stp-pick="${esc(k)}" title="${esc(label)}"><span class="stp-deco-art"><span class="avatar" style="--s:40px;--av:#5865f2"><span class="face">P</span>${k ? ((typeof DECO_ASSETS !== 'undefined' && DECO_ASSETS[k]) ? `<img class="deco-img" style="--ds:${DECO_ASSETS[k].fit || 1.7}" src="${esc(DECO_ASSETS[k].src)}" alt="" draggable="false">` : `<span class="deco deco-${esc(k)}"><i class="emoji">${esc((DECORATIONS.find((x) => x[0] === k) || [])[2] || '')}</i></span>`) : ''}</span>${locked ? `<span class="stp-lock">${I.lock}</span>` : ''}</span></button>`; };
    return stPickerShell(kind, 'Change Avatar Decoration', `<div class="stp-sec-h"><span>Your Decorations</span><button class="stp-link" type="button" data-stp="shop">See What's in Shop</button></div>
      <div class="stp-grid stp-grid-5"><button type="button" class="stp-tile stp-none${(!p.decoration || p.decoration === 'none') ? ' on' : ''}" data-stp-pick="none"><span class="stp-none-art">∅</span><small>None</small></button>${list.map((x) => `<span class="stp-cell">${tile(x)}</span>`).join('')}</div>`);
  }
  if (kind === 'frame') {
    const list = FRAMES.slice(0, 25);
    return stPickerShell(kind, 'Change Profile Frame', `<div class="stp-grid stp-grid-5">${list.map(([k, label]) => { const locked = k !== 'none' && !stOwned('frame', k) && p.frame !== k; return `<button type="button" class="stp-tile stp-framecard${p.frame === k ? ' on' : ''}${locked ? ' locked' : ''}" data-stp-pick="${esc(k)}" title="${esc(label)}">${stFrameTile(k, 52)}${locked ? `<span class="stp-lock">${I.lock}</span>` : ''}</button>`; }).join('')}</div>
      <div class="stp-shop-row"><span>See What's in Shop</span><button class="stp-link" type="button" data-stp="shop">Open Shop</button></div>`);
  }
  if (kind === 'effect') {
    const list = PROFILE_EFFECTS.filter((x) => x[0] !== 'none').slice(0, 24);
    const tab = stPicker.tab || 'shop';
    const card = ([k, label]) => { const locked = !stOwned('effect', k) && (p.profileEffect || 'none') !== k; return `<button type="button" class="stp-tile stp-effectcard${(p.profileEffect || 'none') === k ? ' on' : ''}${locked ? ' locked' : ''}" data-stp-pick="${esc(k)}" title="${esc(label)}">${stEffectTile(k, 64, 74)}${locked ? `<span class="stp-lock">${I.lock}</span>` : ''}</button>`; };
    let left = '';
    if (tab === 'your') {
      left = `<div class="stp-sec-h"><span>Your Effects</span><button class="stp-link" type="button" data-stp-tab="shop">See What's in Shop</button></div>
        <div class="stp-grid stp-grid-3"><button type="button" class="stp-tile stp-none${(!p.profileEffect || p.profileEffect === 'none') ? ' on' : ''}" data-stp-pick="none"><span class="stp-none-art">∅</span><small>None</small></button>${list.slice(0, 8).map(card).join('')}</div>`;
    } else {
      left = `<div class="stp-tabs"><button type="button" class="${tab === 'your' ? 'on' : ''}" data-stp-tab="your">Your Effects</button><button type="button" class="${tab === 'shop' ? 'on' : ''}" data-stp-tab="shop">See What's in Shop</button></div>
        <div class="stp-sec-h"><span>Exclusive to Nitro</span><span class="stp-nitro-pill">${I.lock} Nitro</span></div>
        <div class="stp-grid stp-grid-2">${list.slice(0, 4).map(card).join('')}</div>
        <div class="stp-sec-h"><span>See What's In Shop</span></div>
        <div class="stp-grid stp-grid-3">${list.slice(4, 22).map(card).join('')}</div>`;
    }
    return stPickerShell(kind, 'Change Profile Effect', left);
  }
  if (kind === 'name') {
    const fonts = NAME_FONTS;
    const fx = NAME_EFFECTS;
    const nsCls = (f) => `stp-font-prev ns ns-f-${f} ns-x-solid`;
    return stPickerShell(kind, 'Change Display Name Style', `
      <div class="stp-sec-h"><span>Choose Font</span></div>
      <div class="stp-font-grid">${fonts.map(([k, label]) => `<button type="button" class="stp-font${(p.nameFont || 'default') === k ? ' on' : ''}" data-stp-pick="font:${k}" title="${esc(label)}"><span class="${nsCls(k)}">Gg</span><small>${esc(label)}</small></button>`).join('')}</div>
      <p class="stp-hint">At this time, the selected font only supports Latin-based characters.</p>
      <div class="stp-limited"><div><b>Limited Time Font</b><span class="stp-limited-prev ${nsCls('pixel')}">${esc(p.name)}</span><small>Promoted by Rockstar Games, available to everyone through December 31 and to Nitro members (excluding Nitro Basic) through February 20. <a>Learn more</a></small></div></div>
      <div class="stp-sec-h"><span>Choose Effect</span></div>
      <div class="stp-fx-row">${fx.map(([k, label]) => `<button type="button" class="stp-fx${(p.nameEffect || 'solid') === k ? ' on' : ''}" data-stp-pick="fx:${k}"><span class="ns ns-f-${p.nameFont || 'default'} ns-x-${k}" style="--n1:${esc(p.nameC1)};--n2:${esc(p.nameC2)}">Abc</span>${esc(label)}</button>`).join('')}</div>
      <div class="stp-sec-h"><span>Choose Color</span></div>
      <div class="stp-colors"><span class="stp-eyedrop">${I.search}</span>${STUDIO_NAME_COLORS.map((c) => `<button type="button" class="stp-color${(p.nameC1 || '').toLowerCase() === c.toLowerCase() ? ' on' : ''}" style="background:${c}" data-stp-pick="col:${c}" aria-label="Color ${c}"></button>`).join('')}</div>
      <div class="stp-color-custom"><input type="color" value="${esc(stHex(p.nameC1, '#ffffff'))}" data-stp-custom="c1" aria-label="Custom name color"><span>Custom color</span></div>`,
      `<button class="btn grey stp-surprise" type="button" data-stp="surprise">🎲 Surprise Me</button><span class="grow"></span><button class="btn link" type="button" data-stp="cancel">Cancel</button><button class="btn" type="button" data-stp="apply">Apply</button>`);
  }
  if (kind === 'nameplate') {
    const list = NAMEPLATES.slice(0, 64);
    return stPickerShell(kind, 'Change Nameplate', `<div class="stp-grid stp-grid-3">${list.map(([k, label]) => { const locked = k !== 'none' && !stOwned('nameplate', k) && p.nameplate !== k; return `<button type="button" class="stp-tile stp-npcard${p.nameplate === k ? ' on' : ''}${locked ? ' locked' : ''}" data-stp-pick="${esc(k)}" title="${esc(label)}">${k === 'none' ? '<span class="stp-none-art">∅</span><small>None</small>' : `<span class="np-demo np np-${esc(k)}${NAMEPLATE_ASSETS[k] ? ' np-anim' : ''}">${NAMEPLATE_ASSETS[k] && NAMEPLATE_ASSETS[k].img ? `<img class="np-img" src="${esc(NAMEPLATE_ASSETS[k].img)}" alt="">` : ''}<span>${esc(p.name)}</span></span>`}${locked ? `<span class="stp-lock">${I.lock}</span>` : ''}</button>`; }).join('')}</div>`);
  }
  return stPickerShell(kind, '', '');
}
function bindStPicker(layer, kind) {
  const custom = layer.querySelector('[data-stp-custom="c1"]');
  if (custom) custom.addEventListener('change', () => { applyProfilePatch({ nameC1: custom.value }); stPicker && stPicker.redraw(); });
}

/* Nameplate picker selection handled inside generic layer click below */
function openNameplatePicker() {
  stPicker && closeModal(stPicker.layer);
  openStudioPicker('nameplate');
}

/* ---------- Add Connection ---------- */
function openAddConnectionModal() {
  const layer = openModal({
    title: 'Add Connection', sub: 'Connect an account to show it on your profile.',
    body: `<div class="field"><label for="stConnSvc">Service</label><select class="input" id="stConnSvc"><option>Twitch</option><option>X</option><option>YouTube</option><option>Spotify</option><option>GitHub</option><option>Steam</option></select></div>
      <div class="field"><label for="stConnHandle">Username</label><input class="input" id="stConnHandle" maxlength="40" placeholder="your_handle"></div>`,
    foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn" type="button" id="stConnAdd">Add Connection</button>`,
    onMount(l) {
      l.querySelector('#stConnAdd').addEventListener('click', () => {
        const svc = l.querySelector('#stConnSvc').value, handle = l.querySelector('#stConnHandle').value.trim();
        if (!handle) { toast('Enter a username first.', '⚠️'); return; }
        stData().connections.push({ service: svc, handle, meta: '' });
        stSave(); closeModal(l); profileStudioRefresh(); toast('Connection added to your profile.', '🔗');
      });
    }
  });
  layer.classList.add('st-modal-layer');
}

/* ---------- Add Profile Widget ---------- */
let stWidgetTab = 'interests';
function openAddWidgetModal() {
  const layer = openModal({
    raw: true, body: `<div class="st-modal st-addw-modal" role="dialog" aria-modal="true" aria-label="Add Profile Widget">
      <div class="st-am-left"><h2>Add Profile Widget</h2><div class="st-am-tabs"><button type="button" class="${stWidgetTab === 'interests' ? 'on' : ''}" data-stw-tab="interests">Interests</button><button type="button" class="${stWidgetTab === 'stats' ? 'on' : ''}" data-stw-tab="stats">Game Stats</button></div></div>
      <div class="st-am-right">${stWidgetListHtml()}</div>
      <button class="ico-btn st-am-close" type="button" data-close aria-label="Close">${I.x}</button>
    </div>`,
    onMount(l) {
      l.addEventListener('click', (ev) => {
        const t = ev.target.closest('[data-stw-tab]');
        if (t) { stWidgetTab = t.dataset.stwTab; l.querySelector('.st-am-tabs').innerHTML = `<button type="button" class="${stWidgetTab === 'interests' ? 'on' : ''}" data-stw-tab="interests">Interests</button><button type="button" class="${stWidgetTab === 'stats' ? 'on' : ''}" data-stw-tab="stats">Game Stats</button>`; l.querySelector('.st-am-right').innerHTML = stWidgetListHtml(); return; }
        const add = ev.target.closest('[data-stw-add]');
        if (add) {
          const id = add.dataset.stwAdd, d = stData();
          if (!d.widgets.includes(id)) d.widgets.push(id);
          stSave(); closeModal(l); profileStudioRefresh(); toast((STUDIO_WIDGET_MAP[id] || {}).name + ' added to your board.', '🧩');
        }
      });
    }
  });
  layer.classList.add('st-modal-layer');
}
function stWidgetListHtml() {
  const d = stData();
  const list = STUDIO_WIDGETS.filter((w) => w.id !== 'favorite-game' && (stWidgetTab === 'interests' ? (w.id === 'games-i-like' || w.id === 'want-to-play') : (w.id === 'games-in-rotation' || w.id === 'game-stats')));
  return list.map((w) => {
    const has = d.widgets.includes(w.id);
    let art = '';
    if (w.id === 'games-i-like') art = `<div class="st-collage">${['Valorant', 'Minecraft', 'Baldur\'s Gate 3'].map((n) => stGameTile(n)).join('')}</div>`;
    else if (w.id === 'want-to-play') art = `<div class="st-collage">${['ARC Raiders', 'Rust', 'Zenless Zone Zero'].map((n) => stGameTile(n)).join('')}</div>`;
    else if (w.id === 'games-in-rotation') art = `<div class="st-rot"><span class="st-rot-ic">🔫</span><div><b>Valorant</b><span class="st-bar"><i style="width:72%"></i></span></div><b class="st-rot-num">42%</b></div>`;
    else art = `<div class="st-stats"><div><b>128</b><small>Hours</small></div><div><b>14</b><small>Games</small></div><div><b>3×</b><small>Streak</small></div></div>`;
    return `<div class="st-am-card"><div class="st-am-art">${art}</div><div class="st-am-info"><b>${esc(w.name)}</b><small>${esc(w.desc)}</small></div><button class="st-am-add${has ? ' on' : ''}" type="button" data-stw-add="${esc(w.id)}" ${has ? 'disabled' : ''} aria-label="Add ${esc(w.name)}">${has ? I.check : I.plus}</button></div>`;
  }).join('');
}

/* ---------- My Badges ---------- */
function stBadgesRender(layer, focusSel) {
  const m = layer.querySelector('.st-badges-modal');
  if (!m) return;
  m.innerHTML = stBadgesHtml();
  const f = focusSel ? m.querySelector(focusSel) : null;
  if (f && typeof f.focus === 'function') { try { f.focus({ preventScroll: true }); } catch { f.focus(); } }
}
function openBadgesModal(sel = 'dedicated') {
  stBadgeSel = sel;
  stAgeSel = null;
  stStreamSel = null;
  stVarSel = null;
  stNitroSel = null;
  const layer = openModal({ raw: true, body: `<div class="st-modal st-badges-modal" role="dialog" aria-modal="true" aria-label="Your Badges">${stBadgesHtml()}</div>`, onClose() { profileStudioRefresh(); } });
  layer.classList.add('st-modal-layer');
  layer.addEventListener('click', (ev) => {
    if (ev.target === layer) { closeModal(layer); return; }
    if (ev.target.closest('[data-close]')) { closeModal(layer); return; }
    const a = ev.target.closest('[data-stb-age]');
    if (a) { stBadgeSel = 'dedicated'; stAgeSel = a.dataset.stbAge; stBadgesRender(layer, `[data-stb-age="${a.dataset.stbAge}"]`); return; }
    const s = ev.target.closest('[data-stb-stream]');
    if (s) { stBadgeSel = 'streaming'; stStreamSel = s.dataset.stbStream; stBadgesRender(layer, `[data-stb-stream="${s.dataset.stbStream}"]`); return; }
    const v = ev.target.closest('[data-stb-var]');
    if (v) { stBadgeSel = 'dabbler'; stVarSel = v.dataset.stbVar; stBadgesRender(layer, `[data-stb-var="${v.dataset.stbVar}"]`); return; }
    const nt = ev.target.closest('[data-stb-nitro-tier]');
    if (nt) { stBadgeSel = 'nitro'; stNitroSel = nt.dataset.stbNitroTier; stBadgesRender(layer, `[data-stb-nitro-tier="${nt.dataset.stbNitroTier}"]`); return; }
    const b = ev.target.closest('[data-stb]');
    if (b) { stBadgeSel = b.dataset.stb; if (stBadgeSel === 'dedicated') stAgeSel = null; if (stBadgeSel === 'streaming') stStreamSel = null; if (stBadgeSel === 'dabbler') stVarSel = null; if (stBadgeSel === 'nitro') stNitroSel = null; stBadgesRender(layer, '.stb-cat.on'); return; }
    if (ev.target.closest('[data-stb-custom]')) { openCustomizeBadgesModal(layer); return; }
    if (ev.target.closest('[data-stb-nitro]')) { closeModal(layer); closeProfileStudio(); if (typeof openHub === 'function') openHub('nitro'); return; }
  });
}
function stAgeDetailHtml(tier, info) {
  const unlocked = info.months >= tier.years * 12;
  const isCur = !!(info.current && info.current.key === tier.key);
  const unlockedDate = stAgeDateText(info.since, tier.years);
  const dur = isCur ? stAgeMonthsText(info.months) : stAgeYearsText(tier.years);
  const statusTxt = `${unlocked ? 'Unlocked' : 'Unlocks'} ${unlockedDate}`;
  const pill = stRarityPill(tier.rarity);
  const cards = info.tiers.map((b) => {
    const ok = info.months >= b.years * 12;
    const cur = b.key === tier.key;
    const ic = stSmallIcon('age', b.key);
    return `<button type="button" class="stb-fam-tier${cur ? ' on' : ''}${ok ? '' : ' locked'}" data-stb-age="${esc(b.key)}" title="${esc(b.name)} — ${esc(stAgeYearsText(b.years))}"${cur ? ' aria-current="true"' : ''}>
        ${ic ? `<img src="${ic}" alt="" draggable="false" loading="lazy">` : ''}
        <span class="stb-fam-tinfo"><b>${esc(b.name.toUpperCase())}</b><small>${esc(stAgeYearsText(b.years))} · ${ok ? 'Unlocked ' + esc(stAgeDateText(info.since, b.years)) : 'Locked'}</small></span>
        ${ok ? `<span class="stb-fam-ok">${I.check}</span>` : `<span class="stb-fam-lk">${I.lock}</span>`}
      </button>`;
  }).join('');
  const cur = info.current;
  const next = info.tiers.find((b) => info.months < b.years * 12);
  let prog = '';
  if (cur) {
    const curM = cur.years * 12;
    const pct = next ? Math.max(0, Math.min(100, Math.round(((info.months - curM) / (next.years * 12 - curM)) * 100))) : 100;
    const left = next ? next.years * 12 - info.months : 0;
    const leftTxt = next ? `${left} more month${left === 1 ? '' : 's'} to ${next.name}` : 'Max tier unlocked';
    prog = `<div class="stb-fam-progress"><div class="stb-progress-top"><b>Your progress</b><span>${esc(leftTxt)}</span></div><div class="stb-bar"><i style="width:${pct}%"></i></div><p>${esc(STUDIO_BADGE_DETAILS[0].desc)}</p></div>`;
  }
  return `<img class="stb-fam-art" src="${tier.art}" alt="${esc(tier.name)} Account Age badge" draggable="false">
      <div class="stb-cat-label">Account Age</div>
      <h3 class="stb-name stb-fam-title">${esc(tier.name.toUpperCase())}</h3>
      <div class="stb-fam-meta"><span>${esc(dur)}</span><span class="stb-dot">•</span><span>${esc(statusTxt)}</span>${pill ? `<span class="stb-dot">•</span>${pill}` : ''}</div>
      ${info.tiers.length ? `<div class="stb-fam-tiers-h"><span>All tiers</span><small>${info.idx + 1} of ${info.tiers.length} unlocked</small></div><div class="stb-fam-tiers">${cards}</div>` : ''}
      ${prog}`;
}
function stBadgesHtml() {
  const p = stProf();
  const sel = STUDIO_BADGE_DETAILS.find((b) => b.id === stBadgeSel) || STUDIO_BADGE_DETAILS[0];
  const info = stAgeInfo();
  const sInfo = stStreamInfo();
  const vInfo = stVarietyInfo();
  const nInfo = stNitroInfo();
  const isAge = sel.id === 'dedicated';
  const isStream = sel.id === 'streaming';
  const isVariety = sel.id === 'dabbler';
  const isNitro = sel.id === 'nitro';
  const ageTier = isAge ? stAgeTier(stAgeSel, info) : null;
  const streamTier = isStream ? stStreamTier(stStreamSel, sInfo) : null;
  const varietyTier = isVariety ? stVarietyTier(stVarSel, vInfo) : null;
  const nitroTier = isNitro ? stNitroTier(stNitroSel, nInfo) : null;
  const ageKey = ageTier ? ageTier.key : '';
  const streamKey = streamTier ? streamTier.key : '';
  const varietyKey = varietyTier ? varietyTier.key : '';
  const nitroKey = nitroTier ? nitroTier.key : '';
  const curThumb = info.current || info.tiers[0] || ST_AGE_EMPTY;
  const curStreamThumb = sInfo.current || sInfo.tiers[0] || ST_STREAM_EMPTY;
  const curVarThumb = vInfo.current || vInfo.tiers[0] || ST_VARIETY_EMPTY;
  const curNitroThumb = nInfo.current || nInfo.tiers[0] || ST_NITRO_EMPTY;
  const catIcon = (c, i) => c === 'Account Age' ? `<img class="stb-cat-img" src="${curThumb.art}" alt="" draggable="false">` : c === 'Streaming' ? `<img class="stb-cat-img" src="${curStreamThumb.art}" alt="" draggable="false">` : c === 'Game Variety' ? `<img class="stb-cat-img" src="${curVarThumb.art}" alt="" draggable="false">` : c === 'Nitro' ? `<img class="stb-cat-img stb-nitro-cat" src="${curNitroThumb.art}" alt="" draggable="false">` : (STUDIO_BADGE_DETAILS.find((b) => b.cat === c) || STUDIO_BADGE_DETAILS[i % 4]).icon;
  const ageGrid = info.tiers.map((b) => {
    const ok = info.months >= b.years * 12;
    return `<button type="button" class="stb-tile stb-fam-tile${b.key === ageKey ? ' on' : ''}${ok ? '' : ' stb-off'}" data-stb-age="${esc(b.key)}" title="${esc(b.name)} — ${esc(stAgeYearsText(b.years))}"><img src="${b.art}" alt="${esc(b.name)}" draggable="false" loading="lazy">${ok ? '' : `<span class="stb-lock">${I.lock}</span>`}</button>`;
  }).join('');
  const streamGrid = sInfo.tiers.map((b) => {
    const ok = sInfo.hours >= b.hours;
    return `<button type="button" class="stb-tile stb-fam-tile${b.key === streamKey ? ' on' : ''}${ok ? '' : ' stb-off'}" data-stb-stream="${esc(b.key)}" title="${esc(b.name)} — ${esc(stStreamReqText(b))}"><img src="${b.art}" alt="${esc(b.name)}" draggable="false" loading="lazy">${ok ? '' : `<span class="stb-lock">${I.lock}</span>`}</button>`;
  }).join('');
  const varietyGrid = vInfo.tiers.map((b) => {
    const ok = vInfo.games >= b.games;
    return `<button type="button" class="stb-tile stb-fam-tile${b.key === varietyKey ? ' on' : ''}${ok ? '' : ' stb-off'}" data-stb-var="${esc(b.key)}" title="${esc(b.name)} — ${esc(stVarietyReqText(b))}"><img src="${b.art}" alt="${esc(b.name)}" draggable="false" loading="lazy">${ok ? '' : `<span class="stb-lock">${I.lock}</span>`}</button>`;
  }).join('');
  const nitroGrid = nInfo.tiers.map((b) => {
    const ok = nInfo.active && nInfo.months >= b.months;
    const reqTxt = stNitroReqText(b);
    return `<button type="button" class="stb-tile stb-fam-tile${b.key === nitroKey ? ' on' : ''}${ok ? '' : ' stb-off'}" data-stb-nitro-tier="${esc(b.key)}" title="${esc(b.name)}${reqTxt ? ' — ' + esc(reqTxt) : ''}"><img src="${b.art}" alt="${esc(b.name)}" draggable="false" loading="lazy">${ok ? '' : `<span class="stb-lock">${I.lock}</span>`}</button>`;
  }).join('');
  return `<div class="st-bd-left">
      <button class="stb-x ico-btn" type="button" data-close aria-label="Close">${I.x}</button>
      <h2>Your badges</h2><p class="stb-sub">Browse your badges and discover new ones you can unlock.</p>
      <div class="stb-cats">${STUDIO_BADGE_CATS.map((c, i) => `<button type="button" class="stb-cat${sel.cat === c ? ' on' : ''}" data-stb="${(STUDIO_BADGE_DETAILS.find((b) => b.cat === c) || sel).id}" aria-label="${esc(c)}" title="${esc(c)}">${catIcon(c, i)}</button>`).join('')}</div>
      <div class="stb-sec-h">${isAge ? 'Account Age Badges' : isStream ? 'Streaming Badges' : isVariety ? 'Game Variety Badges' : 'Nitro Badges'}</div>
      <div class="stb-grid stb-fam-grid">${isAge ? ageGrid : isStream ? streamGrid : isVariety ? varietyGrid : nitroGrid}</div>
      <div class="stb-available-row"><span class="stb-more">${I.chevRight}</span><span>Available to unlock</span></div>
      <button class="stb-customize" type="button" data-stb-custom><span class="stb-bdg-row">${(p.badges || []).slice(0, 3).map((id) => badgeHtml(id)).join('')}</span><span>Customize Your Badges</span><span class="grow"></span><small>${esc(p.name)}</small></button>
    </div>
    <div class="st-bd-right">${isAge && ageTier ? stAgeDetailHtml(ageTier, info) : isStream && streamTier ? stStreamDetailHtml(streamTier, sInfo) : isVariety && varietyTier ? stVarietyDetailHtml(varietyTier, vInfo) : stNitroDetailHtml(nitroTier, nInfo)}</div>`;
}

function openCustomizeBadgesModal(parentLayer) {
  const p = stProf();
  const layer = openModal({
    title: 'Customize your badges', sub: "Hide any badges you don't want others to see.",
    body: `<div class="st-cb-order"><span>Reorder your badges with Nitro</span><button class="btn grey sm" type="button" data-cb-nitro>Get Nitro</button></div>
      <div class="st-cb-grid">${(p.badges || []).map((id) => `<button type="button" class="st-cb-badge" data-cb-badge="${esc(id)}" aria-pressed="true" title="Hide ${esc((BADGES[id] || {}).name || id)}">${badgeHtml(id)}<span class="st-cb-hide">${I.x}</span></button>`).join('')}</div>
      <p class="hint">Click a badge to hide it from your profile.</p>`,
    foot: `<button class="btn link" type="button" data-close>Close</button><button class="btn" type="button" id="stCbView">View Badges</button>`,
    onMount(l) {
      l.addEventListener('click', (ev) => {
        if (ev.target.closest('[data-cb-nitro]')) { closeModal(l); if (parentLayer) closeModal(parentLayer); closeProfileStudio(); if (typeof openHub === 'function') openHub('nitro'); return; }
        const b = ev.target.closest('[data-cb-badge]');
        if (b) b.classList.toggle('off');
      });
      l.querySelector('#stCbView').addEventListener('click', () => {
        const keep = [...l.querySelectorAll('.st-cb-badge:not(.off)')].map((x) => x.dataset.cbBadge);
        if (keep.length) { state.config.profile.badges = keep.slice(0, 8); afterCfgChange('profile.badges'); }
        closeModal(l);
        if (parentLayer) parentLayer.querySelector('.st-badges-modal').innerHTML = stBadgesHtml();
        profileStudioRefresh();
      });
    }
  });
  layer.classList.add('st-modal-layer');
}

/* ---------- Add badge / widget buttons on profile studio + hooks ---------- */
function stHourText(h) { return `${h} hour${h === 1 ? '' : 's'}`; }

/* Extra rich data used by the full profile popout and DM profile panel */
function stUserExtras(id) {
  if (id === 'you') {
    return { widgets: stData().widgets, favoriteGame: stData().favoriteGame, wishlist: stData().wishlist, connections: stData().connections, games: stData().games };
  }
  const u = getUser(id);
  const seed = [...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0);
  const g1 = STUDIO_GAMES[seed % STUDIO_GAMES.length], g2 = STUDIO_GAMES[(seed + 3) % STUDIO_GAMES.length], g3 = STUDIO_GAMES[(seed + 5) % STUDIO_GAMES.length];
  return {
    widgets: ['favorite-game', 'games-i-like'],
    favoriteGame: g1.n,
    games: [g1.n, g2.n, g3.n],
    connections: [{ service: 'Twitch', handle: String(u.username || 'user') + '_live', meta: '' }],
    wishlist: ['Nitro Gift | 1 Month'],
    activity: u.activity && u.activity.type !== 'custom' ? `${u.activity.type === 'listening' ? 'Listening to' : 'Playing'} ${u.activity.text || 'a game'}` : 'Playing Zenless Zone Zero'
  };
}
function stWidgetBoardHtml(id, compact) {
  const ex = stUserExtras(id);
  const cards = [];
  if (ex.widgets.includes('games-i-like')) cards.push(`<div class="st-wcard"><div class="st-wcard-head"><b>Games I Like</b></div><div class="st-collage">${ex.games.slice(0, 3).map((n) => stGameTile(n)).join('')}</div></div>`);
  if (ex.widgets.includes('favorite-game')) cards.push(`<div class="st-wcard"><div class="st-wcard-head"><b>Favorite Game</b></div><div class="st-fav"><span class="st-gtile big" style="--gc:${esc(stGameByName(ex.favoriteGame).c)}"><span class="emoji">${stGameByName(ex.favoriteGame).e}</span></span><div><b>${esc(ex.favoriteGame)}</b><small>Let everyone know why this is your favorite</small></div></div></div>`);
  if (ex.widgets.includes('games-in-rotation')) cards.push(`<div class="st-wcard"><div class="st-wcard-head"><b>Games in Rotation</b></div><div class="st-rot"><span class="st-rot-ic">🔫</span><div><b>${esc(ex.games[1] || 'Valorant')}</b><span class="st-bar"><i style="width:64%"></i></span></div><b class="st-rot-num">64%</b></div></div>`);
  if (ex.widgets.includes('want-to-play')) cards.push(`<div class="st-wcard"><div class="st-wcard-head"><b>Want to Play</b></div><div class="st-collage">${ex.games.slice(0, 3).map((n) => stGameTile(n)).join('')}</div></div>`);
  if (!cards.length) cards.push(`<div class="st-wcard"><div class="st-wcard-head"><b>Game Collection</b></div><div class="st-collage">${ex.games.slice(0, 3).map((n) => stGameTile(n)).join('')}</div></div>`);
  return cards.join('');
}
function stActivityTabHtml(id) {
  const ex = stUserExtras(id);
  return `<div class="st-wsec"><div class="st-wh"><span>Current activity</span></div><div class="st-act-card"><div class="st-act-top"><span class="st-act-ic" style="background:linear-gradient(135deg,#1d4ed8,#7c3aed)">🎮</span><div><b>${esc(ex.activity)}</b><small>Today</small></div></div></div>
    <div class="st-recent"><span class="st-gtile" style="--gc:${esc(stGameByName(ex.games[0]).c)}"><span class="emoji">${stGameByName(ex.games[0]).e}</span></span><div><b>${esc(ex.games[0])}</b><small>2h ago • 3x Streak</small></div><span class="st-tagpill">Trending</span></div>
    <div class="st-recent"><span class="st-gtile" style="--gc:${esc(stGameByName(ex.games[1] || ex.games[0]).c)}"><span class="emoji">${stGameByName(ex.games[1] || ex.games[0]).e}</span></span><div><b>${esc(ex.games[1] || ex.games[0])}</b><small>1d ago • Recent</small></div></div></div>`;
}
function stWishlistTabHtml(id) {
  const ex = stUserExtras(id);
  return `<div class="st-wsec"><div class="st-wh"><span>Wishlist</span></div><p class="st-wcopy">Only friends can see the items on this wishlist.</p>${ex.wishlist.map((n) => `<div class="st-wish-item"><span class="st-wish-art">🎁</span><div><b>${esc(n)}</b><small>Nitro gift</small></div></div>`).join('')}
    <div class="st-wish-grid">${STUDIO_WISHLIST_SUGGEST.slice(0, 4).map(([n, e, c]) => `<span class="st-wish-tile" style="--wc:${esc(c)}" title="${esc(n)}"><span class="emoji">${e}</span></span>`).join('')}</div></div>`;
}
