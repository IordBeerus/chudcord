'use strict';
/* ============================================================================
   Server Boosts page + the newer Server Settings sections
   (Server Profile, Server Tag, Engagement, Boost Perks, Expression, People,
   Apps, Moderation extras, Community). All data stays on this device unless
   the server is online; Boosts are free in this demo.
   ========================================================================== */

/* ---------- Boost data ---------- */
const BOOST_LEVELS = [
  { level: 1, need: 2, add: 2, perks: ['100 Emoji Slots', '24 Soundboard Slots', 'Animated Server Icon', 'Better Quality Audio'] },
  { level: 2, need: 7, add: 5, perks: ['HD Streaming', '50MB File Uploads', 'Custom Role Icons', 'Server Banner'] },
  { level: 3, need: 14, add: 7, perks: ['Custom Server Invite Link', '100MB File Uploads', 'Highest Quality Audio', 'Animated Server Banner'] }
];
const BOOST_MORE_PERKS = {
  1: ['Custom Server Tags (when unlocked)', 'More Soundboard Sounds', 'Longer Voice Messages', 'Upload Themes'],
  2: ['300 Emoji Slots', 'Voice Channel Soundboard', 'Role Icon Badges', 'Private Threads'],
  3: ['Vanity Invite URL', 'Maximum Audio Bitrate', 'Larger Uploads', 'Server Boost Badge on your profile']
};
const BOOST_ADDITIONAL = [
  { id: 'tag', name: 'Server Tag', cost: 3, costLabel: '3 Boosts', desc: 'Let your members represent your server everywhere on Discord.', section: 'tag', art: 'tags' },
  { id: 'packs', name: 'Server Tag Badge Packs', cost: 2, unlock: 3, costLabel: '2+ Boosts', desc: 'Stand out with special, themed badge packs for your Server Tag.', section: 'tag', art: 'packs' },
  { id: 'role-styles', name: 'Enhanced Role Styles', cost: 3, costLabel: '3 Boosts', desc: 'Make certain roles stand out with animated, vibrant gradients.', section: 'roles', art: 'styles' }
];
const BS_PERK_ICONS = {
  '100 Emoji Slots': '😀', '24 Soundboard Slots': '🔊', 'Animated Server Icon': '✨', 'Better Quality Audio': '🎧',
  'HD Streaming': '📺', '50MB File Uploads': '⬆️', 'Custom Role Icons': '🏷️', 'Server Banner': '🖼️',
  'Custom Server Invite Link': '⭐', '100MB File Uploads': '⬆️', 'Highest Quality Audio': '🎧', 'Animated Server Banner': '🎞️'
};
const SND_KINDS = [['ping', 'Ping'], ['ding', 'Chime'], ['join', 'Join'], ['leave', 'Leave'], ['crab', 'Crab'], ['drum', 'Drum'], ['fanfare', 'Fanfare'], ['boom', 'Boom'], ['sad', 'Sad']];
function boostSpent(s) { return Math.max(0, Math.floor(Number(s && s.boosts) || 0)); }
function boostAvail() { return Math.max(0, Math.floor(Number(state.boostAvail) || 0)); }
function boostNext(n) { return BOOST_LEVELS.find((l) => n < l.need) || null; }
function perkNeed(p) { return Number(p.unlock || p.cost) || 0; }
const BOOST_OWNER_ONLY = 'Only the server owner can use demo Boosts on this server in online mode.';
function bsPerkIcon(p) { return `<span class="bs-pi emoji" aria-hidden="true">${BS_PERK_ICONS[p] || '💎'}</span>`; }

/* ---------- Server Profile data (banners, traits, games) ---------- */
const SERVER_BANNERS = [
  { id: 'cream', name: 'Cream', bg: '#f2ede4' },
  { id: 'pink', name: 'Bubblegum', bg: '#ff3d9a' },
  { id: 'red', name: 'Sunset Red', bg: '#ff4136' },
  { id: 'orange', name: 'Tangerine', bg: '#ff8a2a' },
  { id: 'yellow', name: 'Lemon', bg: '#ffd84a' },
  { id: 'purple', name: 'Violet', bg: 'linear-gradient(135deg,#4b2478 0%,#8b3fc9 55%,#c77dff 100%)' },
  { id: 'blue', name: 'Ocean', bg: 'linear-gradient(135deg,#1f8fff 0%,#36c5f0 55%,#7ce7ff 100%)' },
  { id: 'mint', name: 'Mint', bg: 'linear-gradient(135deg,#19d3c5 0%,#58e6c0 55%,#9bf6e3 100%)' },
  { id: 'green', name: 'Forest', bg: 'linear-gradient(135deg,#3f6212 0%,#65a30d 55%,#a3e635 100%)' },
  { id: 'slate', name: 'Slate', bg: 'linear-gradient(135deg,#18181b 0%,#3f3f46 60%,#71717a 100%)' }
];
const TRAIT_MAX = 5, GAME_MAX = 12;
const SERVER_TRAITS = [
  { id: 'proxies', emoji: '🌐', name: 'Proxies' }, { id: 'games', emoji: '🎮', name: 'Games' }, { id: 'movies', emoji: '🎬', name: 'Movies' },
  { id: 'doc', emoji: '📄', name: 'Doc' }, { id: 'community', emoji: '💬', name: 'Community' }, { id: 'anime', emoji: '🌸', name: 'Anime' },
  { id: 'music', emoji: '🎵', name: 'Music' }, { id: 'art', emoji: '🎨', name: 'Art' }, { id: 'tech', emoji: '💻', name: 'Tech' },
  { id: 'coding', emoji: '🧑‍💻', name: 'Coding' }, { id: 'memes', emoji: '😂', name: 'Memes' }, { id: 'books', emoji: '📚', name: 'Books' },
  { id: 'science', emoji: '🔬', name: 'Science' }, { id: 'sports', emoji: '⚽', name: 'Sports' }, { id: 'food', emoji: '🍕', name: 'Food' },
  { id: 'travel', emoji: '✈️', name: 'Travel' }, { id: 'photography', emoji: '📷', name: 'Photography' }, { id: 'roleplay', emoji: '🎭', name: 'Roleplay' },
  { id: 'study', emoji: '📖', name: 'Study' }, { id: 'fitness', emoji: '🏋️', name: 'Fitness' }, { id: 'voice', emoji: '🎙️', name: 'Voice Chat' },
  { id: 'retro', emoji: '🕹️', name: 'Retro' }, { id: 'news', emoji: '📰', name: 'News' }, { id: 'design', emoji: '🖌️', name: 'Design' }
];
const SERVER_GAMES = [
  { id: 'war-thunder', name: 'War Thunder', emoji: '✈️', bg: 'linear-gradient(160deg,#1e3a5f,#0f172a)' },
  { id: 'dead-by-daylight', name: 'Dead by Daylight', emoji: '🔪', bg: 'linear-gradient(160deg,#3b0d0d,#120606)' },
  { id: 'left-4-dead-2', name: 'Left 4 Dead 2', emoji: '🧟', bg: 'linear-gradient(160deg,#4d7c0f,#1a2e05)' },
  { id: 'minecraft', name: 'Minecraft', emoji: '⛏️', bg: 'linear-gradient(160deg,#3b7a2f,#6b4f2a)' },
  { id: 'roblox', name: 'Roblox', emoji: '🧱', bg: 'linear-gradient(160deg,#b91c1c,#475569)' },
  { id: 'valorant', name: 'VALORANT', emoji: '🎯', bg: 'linear-gradient(160deg,#ff4655,#1f2733)' },
  { id: 'fortnite', name: 'Fortnite', emoji: '🪂', bg: 'linear-gradient(160deg,#4f46e5,#38bdf8)' },
  { id: 'among-us', name: 'Among Us', emoji: '🛸', bg: 'linear-gradient(160deg,#dc2626,#0f172a)' },
  { id: 'gta-v', name: 'Grand Theft Auto V', emoji: '🚗', bg: 'linear-gradient(160deg,#15803d,#eab308)' },
  { id: 'league-of-legends', name: 'League of Legends', emoji: '⚔️', bg: 'linear-gradient(160deg,#0c1a3a,#b48a2c)' },
  { id: 'counter-strike-2', name: 'Counter-Strike 2', emoji: '💥', bg: 'linear-gradient(160deg,#92400e,#1c1917)' },
  { id: 'rocket-league', name: 'Rocket League', emoji: '🚙', bg: 'linear-gradient(160deg,#1d4ed8,#f97316)' },
  { id: 'terraria', name: 'Terraria', emoji: '🌳', bg: 'linear-gradient(160deg,#166534,#a16207)' },
  { id: 'overwatch-2', name: 'Overwatch 2', emoji: '🛡️', bg: 'linear-gradient(160deg,#ea580c,#4b5563)' },
  { id: 'apex-legends', name: 'Apex Legends', emoji: '🪖', bg: 'linear-gradient(160deg,#b91c1c,#111827)' },
  { id: 'rainbow-six', name: 'Rainbow Six Siege', emoji: '🎖️', bg: 'linear-gradient(160deg,#1e40af,#0f172a)' }
];
const SERVER_APPS = [
  { id: 'rencord', name: 'Rencord', emoji: '🧩', desc: 'Slash commands, welcome tips and AutoMod helpers.' },
  { id: 'hypebot', name: 'HypeBot', emoji: '🔥', desc: 'Celebrates boosts, milestones and server events.' },
  { id: 'gearbot', name: 'GearBot', emoji: '⚙️', desc: 'Role menus, join checks and server setup tools.' },
  { id: 'wumpus', name: 'Wumpus', emoji: '🐋', desc: 'Trivia, mini games and server quests.' },
  { id: 'sapphire', name: 'Sapphire', emoji: '💎', desc: 'Music, soundboard and voice channel tools.' },
  { id: 'spongetext', name: 'Spongetext', emoji: '🧽', desc: 'Text games, emotes and reaction roles.' }
];
const serverBanner = (s) => SERVER_BANNERS.find((b) => b.id === (s && s.banner)) || SERVER_BANNERS[5];
const serverTrait = (id) => SERVER_TRAITS.find((t) => t.id === id);
const serverGame = (id) => SERVER_GAMES.find((g) => g.id === id);
const appById = (id) => SERVER_APPS.find((a) => a.id === id);
const serverVanitySlug = (s) => String(s.name || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'server';
const serverTagPill = (s) => {
  if (!s.tag) return '';
  const icon = s.tagIcon && BADGES[s.tagIcon] ? badgeHtml(s.tagIcon, 16) : '';
  return `<span class="srv-tagpill">${icon}${esc(s.tag)}</span>`;
};
function serverPreviewCard(s) {
  const b = serverBanner(s), lvl = serverBoostLevel(s);
  const traits = (Array.isArray(s.traits) ? s.traits : []).map(serverTrait).filter(Boolean);
  const games = (Array.isArray(s.games) ? s.games : []).map(serverGame).filter(Boolean);
  const online = s.members.filter((m) => { const u = getUser(m); return u && u.status !== 'offline'; }).length;
  const est = new Date(Number(s.createdAt) || Date.now()).toLocaleDateString(loc(), { month: 'short', year: 'numeric' });
  return `<div class="srv-card" aria-label="${esc(s.name)} preview">
    <div class="srv-card-banner${lvl >= 3 ? ' anim' : ''}" style="background:${b.bg}"></div>
    <div class="srv-card-body">
      <div class="srv-card-ico${lvl >= 1 ? ' anim' : ''}" style="background:${esc(s.color)}">${esc(s.icon)}</div>
      <div class="srv-card-name"><span class="ellip">${esc(s.name)}</span>${serverTagPill(s)}</div>
      <div class="srv-card-sub"><i></i>${online} Online<span>·</span>${s.members.length} Members</div>
      <div class="srv-card-est">Est. ${esc(est)}</div>
      ${s.description ? `<p class="srv-card-desc">${esc(s.description)}</p>` : ''}
      ${games.length ? `<div class="srv-card-games">${games.slice(0, 5).map((g) => `<span class="srv-g" style="background:${g.bg}" data-tip="${esc(g.name)}" data-tip-pos="top" role="img" aria-label="${esc(g.name)}">${g.emoji}</span>`).join('')}${games.length > 5 ? `<span class="srv-g more">+${games.length - 5}</span>` : ''}</div>` : ''}
      ${traits.length ? `<div class="srv-card-traits">${traits.map((t) => `<span class="srv-trait"><span class="emoji">${t.emoji}</span>${esc(t.name)}</span>`).join('')}</div>` : ''}
    </div>
  </div>`;
}
function refreshSsPreview(s) {
  if (!ssEl) return;
  const pv = ssEl.querySelector('.srv-preview'); if (pv) pv.innerHTML = serverPreviewCard(s);
  const tp = ssEl.querySelector('.ss-tag-preview'); if (tp) tp.innerHTML = `<span class="srv-card-name"><b>${esc(s.name)}</b>${serverTagPill(s) || '<span class="hint" style="font-weight:400">No tag set</span>'}</span>`;
  const ic = ssEl.querySelector('.ss-icon'); if (ic) { ic.textContent = s.icon; ic.style.background = s.color; }
}

/* ---------- Server Boosts full-screen page ---------- */
let bsEl = null, bsSid = null;
function openServerBoosts(sid) {
  const s = serverById(sid);
  if (!s) return;
  closeServerSettings();
  closePopouts(); closeMenus(); hideTip();
  bsSid = sid;
  if (!bsEl) {
    bsEl = document.createElement('div');
    bsEl.className = 'boost-screen';
    bsEl.setAttribute('role', 'dialog');
    bsEl.setAttribute('aria-label', 'Server Boosts');
    document.getElementById('layers').appendChild(bsEl);
    bsEl.addEventListener('click', onBsClick);
  }
  drawServerBoosts();
}
function closeServerBoosts() {
  if (!bsEl) return false;
  bsEl.remove(); bsEl = null;
  return true;
}
function refreshServerBoosts() { if (bsEl) drawServerBoosts(); }
function bsArt(kind) {
  if (kind === 'tags') return `<span class="bs-pill blue"><span class="emoji">🛡️</span>POLR</span><span class="bs-pill pink"><span class="emoji">💖</span>GGEZ</span>`;
  if (kind === 'packs') return `<span class="bs-pill dark"><span class="emoji">🐶</span>BORK</span>`;
  return `<span class="bs-wumpus"><span class="emoji">🐋</span></span><span class="bs-wumpus-txt">Wumpus</span>`;
}
function bsLevelCard(s, l) {
  const boosts = boostSpent(s);
  const prev = l.level === 1 ? 0 : BOOST_LEVELS[l.level - 2].need;
  const pct = Math.max(0, Math.min(100, Math.round(((boosts - prev) / (l.need - prev)) * 100)));
  const active = boosts >= l.need;
  const next = boostNext(boosts);
  return `<div class="bs-card${active ? ' on' : ''}">
    <div class="bs-card-top">${badgeHtml('server-boost-level-' + l.level, 40)}<span class="bs-line"><i style="width:${active ? 100 : pct}%"></i></span></div>
    <h3>Level ${l.level}</h3>
    <ul class="bs-perks">${l.perks.map((p) => `<li>${bsPerkIcon(p)}<span>${esc(p)}</span></li>`).join('')}<li class="more">...and more!</li></ul>
    ${active ? `<button class="btn bs-view" type="button" data-bs-act="perks" data-lvl="${l.level}">View Perks</button>` : `<div class="bs-need">${badgeHtml('server-boost-level-' + l.level, 18)}<span>${next && next.level === l.level ? `${l.need - boosts} more Boost${l.need - boosts === 1 ? '' : 's'} to unlock` : `Reach Level ${l.level}`}</span></div>`}
    <div class="bs-foot">${badgeHtml('server-boost-level-' + l.level, 18)}<span>${l.add} Boost${l.add === 1 ? '' : 's'}</span>${active ? '<span class="bs-state ok">Active</span>' : `<span class="bs-state">${Math.max(0, l.need - boosts)} more</span>`}</div>
  </div>`;
}
function bsAdditionalCard(s, p) {
  const un = boostSpent(s) >= perkNeed(p);
  return `<div class="bs-add${un ? ' on' : ''}">
    <div class="bs-add-art ${p.art}">${bsArt(p.art)}</div>
    <h4>${esc(p.name)}</h4>
    <p>${esc(p.desc)}</p>
    <div class="bs-foot">${badgeHtml('server-boost-level-1', 18)}<span>${esc(p.costLabel)}</span><button class="btn sm ${un ? '' : 'grey'}" type="button" data-bs-act="perk" data-bs-id="${p.id}">${un ? 'Open' : 'Locked'}</button></div>
  </div>`;
}
function drawServerBoosts() {
  const s = serverById(bsSid);
  if (!bsEl || !s) { closeServerBoosts(); return; }
  const boosts = boostSpent(s), avail = boostAvail(), total = boosts + avail, level = serverBoostLevel(s), next = boostNext(boosts);
  const log = Array.isArray(s.boostLog) ? s.boostLog.slice(0, 8) : [];
  const notice = next
    ? `<div class="bs-notice warn"><span class="bs-nw">!</span><b>${next.need - boosts} more Boost${next.need - boosts === 1 ? '' : 's'} to Level ${next.level}</b><p>This server needs ${next.need - boosts} more Boost${next.need - boosts === 1 ? '' : 's'} to unlock Level ${next.level}: ${next.perks.slice(0, 3).join(', ')} and more.</p></div>`
    : `<div class="bs-notice ok"><span class="bs-nw">✓</span><b>All levels unlocked!</b><p>This server has reached Level 3 and keeps all Level 1, 2 and 3 perks.</p></div>`;
  const sideLog = log.length
    ? log.map((e) => `<div class="bs-log-row"><span class="bs-log-ico ${e.kind === 'level' ? 'lvl' : ''}">${badgeHtml('server-boost-level-' + Math.max(1, Math.min(3, Number(e.level) || 1)), 18)}</span><span class="bs-log-t"><b>${esc(e.text || 'Boost applied.')}</b><small>${esc(fmtRelative(e.at || Date.now()))}</small></span></div>`).join('')
    : '<p class="bs-empty">No boosts yet. Boost this server to start the list.</p>';
  bsEl.innerHTML = `<header class="bs-head"><span class="bs-head-ico">${badgeHtml('server-boost-level-' + Math.max(1, level), 20)}</span><b>Server Boosts</b><span class="bs-head-srv ellip">${esc(s.name)}</span><button class="bs-x" type="button" data-bs-act="close" aria-label="Close Server Boosts">${I.x}</button></header>
    <div class="bs-wrap">
      <main class="bs-main">
        <h2>Levels</h2><p class="bs-sub">Your server will automatically "level up" once it has enough available Boosts.</p>
        <div class="bs-levels">${BOOST_LEVELS.map((l) => bsLevelCard(s, l)).join('')}</div>
        <h2 class="bs-add-h">Additional Perks</h2><p class="bs-sub">Individual perks that can be unlocked using available Boosts. No level required.</p>
        <div class="bs-adds">${BOOST_ADDITIONAL.map((p) => bsAdditionalCard(s, p)).join('')}</div>
      </main>
      <aside class="bs-side">
        <div class="bs-side-h"><b>Server Boosts</b><button class="btn link sm" type="button" data-bs-act="learn">Learn More</button></div>
        <div class="bs-stats">
          <div class="bs-stat"><span>${badgeHtml('server-boost-level-1', 18)}</span><b>${avail}</b><small>Available</small></div>
          <div class="bs-stat"><span>${badgeHtml('server-boost-level-2', 18)}</span><b>${boosts}</b><small>Spent</small></div>
          <div class="bs-stat"><span>${badgeHtml('server-boost-level-3', 18)}</span><b>${total}</b><small>Total</small></div>
        </div>
        <button class="btn bs-boost-btn" type="button" data-bs-act="boost">${badgeHtml('server-boost-level-1', 18)}<span>Boost This Server</span></button>
        <h3>Notices</h3>
        ${notice}
        ${state.boostPromoClosed ? '' : `<div class="bs-promo"><div class="bs-promo-art"><span class="bs-promo-glow"></span><button class="bs-promo-play" type="button" data-bs-act="promo-play" aria-label="Learn how Boosts work">▶</button><button class="bs-promo-x" type="button" data-bs-act="promo-close" aria-label="Dismiss">${I.x}</button></div><b>How do Boosts work?</b><p>Members of this server can pay to Boost it, and admins use those Boosts to unlock new features.</p></div>`}
        <h3>Recent Activity</h3>
        <div class="bs-log">${sideLog}</div>
      </aside>
    </div>`;
}
function bsPerksModal(level) {
  const l = BOOST_LEVELS.find((x) => x.level === level) || BOOST_LEVELS[0];
  openModal({
    title: `Level ${l.level} Perks`,
    sub: `Unlocks at ${l.need} Boosts`,
    body: `<div class="bs-modal-lvl">${badgeHtml('server-boost-level-' + l.level, 48)}<b>Level ${l.level}</b></div><ul class="bs-perks big">${l.perks.map((p) => `<li>${bsPerkIcon(p)}<span>${esc(p)}</span></li>`).join('')}</ul><h3 class="bs-modal-h">...and more</h3><ul class="bs-more">${(BOOST_MORE_PERKS[l.level] || []).map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`,
    foot: `<button class="btn" type="button" data-close>Close</button>`
  });
}
function bsLearnModal() {
  openModal({
    title: 'How do Boosts work?',
    body: `<p style="margin-bottom:10px">Members can <b>Boost</b> a server to unlock perks for everyone in it.</p>
      <ul class="bs-learn"><li><b>Levels:</b> Level 1 at 2 Boosts, Level 2 at 7 Boosts and Level 3 at 14 Boosts. Levels unlock automatically when the server has enough Boosts.</li>
      <li><b>Additional Perks:</b> Server Tag (3 Boosts), Server Tag Badge Packs (2+ Boosts) and Enhanced Role Styles (3 Boosts) unlock without a level.</li>
      <li><b>Available, Spent and Total:</b> Available Boosts are yours to use. Spent Boosts are active on this server. Total is both added together.</li></ul>
      <p class="hint" style="margin-top:10px">Boosts are free in this demo. Every profile starts with 2 Available Boosts. If you run out, Boost This Server gives you one free Boost.</p>`,
    foot: `<button class="btn" type="button" data-close>Got it</button>`
  });
}
function bsOpenBoostModal(s) {
  if (isOnline() && (s.owner || 'you') !== 'you') { toast(BOOST_OWNER_ONLY, '💎'); return; }
  const avail = boostAvail(), free = avail <= 0, spent = boostSpent(s), lvl = serverBoostLevel(s), next = boostNext(spent);
  openModal({
    title: 'Boost This Server',
    sub: `Use a Boost to unlock perks for ${esc(s.name)}`,
    body: `<div class="bsm"><div class="bsm-server"><span class="bsm-ico" style="background:${esc(s.color)}">${esc(s.icon)}</span><div><b>${esc(s.name)}</b><small>Level ${lvl} · ${spent} Boost${spent === 1 ? '' : 's'} active</small></div><span class="bsm-badge">${badgeHtml('server-boost-level-' + Math.max(1, Math.min(3, lvl + 1)), 40)}</span></div>
      <p>${free ? 'You have no available Boosts left. In this demo you can get one free Boost and use it right away.' : `You have <b>${avail}</b> available Boost${avail === 1 ? '' : 's'}. Use 1 Boost on this server. Boosts are free in this demo.`}</p>
      ${next ? `<p class="hint">After this Boost: ${spent + 1} Boost${spent + 1 === 1 ? '' : 's'} (${Math.max(0, next.need - spent - 1)} more to Level ${next.level}).</p>` : '<p class="hint">This server already has every level. Extra Boosts still count toward your total.</p>'}</div>`,
    foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn" type="button" id="bsGo">${free ? 'Get Free Boost & Boost' : 'Use 1 Boost'}</button>`,
    onMount(l) {
      l.querySelector('#bsGo').addEventListener('click', () => { closeModal(l); if (free) state.boostAvail = boostAvail() + 1; applyBoost(s); });
    }
  });
}
function applyBoost(s) {
  if (isOnline() && (s.owner || 'you') !== 'you') { toast(BOOST_OWNER_ONLY, '💎'); return; }
  const beforeLvl = serverBoostLevel(s);
  state.boostAvail = Math.max(0, boostAvail() - 1);
  s.boosts = boostSpent(s) + 1;
  const afterLvl = serverBoostLevel(s);
  const log = Array.isArray(s.boostLog) ? s.boostLog : (s.boostLog = []);
  log.unshift({ kind: 'boost', level: afterLvl, text: '1 Boost was applied to this server.', at: Date.now() });
  if (afterLvl > beforeLvl) {
    const lv = BOOST_LEVELS.find((l) => l.level === afterLvl);
    log.unshift({ kind: 'level', level: afterLvl, text: `Level ${afterLvl} unlocked! ${lv.perks.slice(0, 2).join(' and ')} are now active.`, at: Date.now() });
    playTone('fanfare'); toast(`Level ${afterLvl} unlocked!`, '💎');
  } else {
    playTone('ding'); toast(`Server boosted! ${s.boosts} Boost${s.boosts === 1 ? '' : 's'} on ${s.name}.`, '💎');
  }
  s.boostLog = log.slice(0, 20);
  audit(s.id, 'Boosted the server', '', `Level ${afterLvl} · ${s.boosts} Boost${s.boosts === 1 ? '' : 's'}`);
  save(); renderRail(); renderSidebar(); renderTitlebar();
  refreshServerBoosts(); refreshServerSettings();
}
function onBsClick(ev) {
  const a = ev.target.closest('[data-bs-act]');
  if (!a) return;
  const act = a.dataset.bsAct, s = serverById(bsSid);
  if (!s) return;
  if (act === 'close') closeServerBoosts();
  else if (act === 'boost') bsOpenBoostModal(s);
  else if (act === 'perks') bsPerksModal(Number(a.dataset.lvl) || 1);
  else if (act === 'learn' || act === 'promo-play') bsLearnModal();
  else if (act === 'promo-close') { state.boostPromoClosed = true; save(); drawServerBoosts(); }
  else if (act === 'perk') {
    const p = BOOST_ADDITIONAL.find((x) => x.id === a.dataset.bsId);
    if (!p) return;
    if (boostSpent(s) < perkNeed(p)) { const left = perkNeed(p) - boostSpent(s); toast(`${p.name} needs ${perkNeed(p)} Boosts. ${left} more Boost${left === 1 ? '' : 's'} to go.`, '💎'); return; }
    const sec = p.section;
    closeServerBoosts();
    openServerSettings(s.id, sec);
  }
}

/* ---------- Server Settings: new section pages ---------- */
function ssProfileHtml(s) {
  const banner = serverBanner(s), bannerOn = serverBoostLevel(s) >= 2, bannerLeft = Math.max(0, 7 - boostSpent(s));
  const traits = Array.isArray(s.traits) ? s.traits : [];
  const games = Array.isArray(s.games) ? s.games : [];
  const q = (typeof ssGameQ === 'string' ? ssGameQ : '').trim().toLowerCase();
  const shown = SERVER_GAMES.filter((g) => !q || g.name.toLowerCase().includes(q));
  const colors = ['#5865f2', '#eb459e', '#23a55a', '#f0b232', '#ed4245', '#00a8fc', '#9b59b6', '#e8502b'];
  return `<h2>Server Profile</h2>
    <div class="sp-head">
      <div class="ss-icon sp-ico" style="background:${esc(s.color)}">${esc(s.icon)}</div>
      <div class="sp-head-r">
        <div class="field" style="margin:0 0 8px"><label for="ssoName">Server Name</label><input class="input" id="ssoName" data-sso="name" value="${esc(s.name)}" maxlength="100"></div>
        <p class="hint sp-hint">We recommend an image of at least 512x512. In this demo your icon is up to 3 letters and a colour.</p>
        <div class="btn-row sp-ico-btns"><button class="btn sm" type="button" data-ss-icon-focus>Change Server Icon</button><button class="btn grey sm" type="button" data-ss-icon-reset>Remove Icon</button><span class="sp-ico-in"><input class="input" id="ssoIcon" data-sso="icon" value="${esc(s.icon)}" maxlength="3" aria-label="Icon letters" style="width:64px;text-align:center"></span></div>
        <div class="field" style="margin:10px 0 0"><label>Icon Color</label><div class="accent-row">${colors.map((c) => `<button type="button" class="swatch${c === s.color ? ' on' : ''}" style="--c:${c}" data-ss-color="${c}" aria-label="${c}"></button>`).join('')}<input type="color" data-sso="color" value="${esc(s.color)}" aria-label="Custom icon color"></div></div>
      </div>
    </div>
    <div class="sp-grid">
      <div class="sp-form">
        <h3>Banner</h3>
        ${bannerOn ? '' : `<div class="ss-lock sp-lock"><span class="ss-lock-ico">${badgeHtml('server-boost-level-2', 28)}</span><div><b>Server Banner unlocks at Level 2</b><p>This server needs ${bannerLeft} more Boost${bannerLeft === 1 ? '' : 's'} to reach Level 2 (7 Boosts). Level 3 adds an Animated Server Banner to the preview.</p><div class="btn-row" style="margin-top:10px"><button class="btn sm" type="button" data-ss-boost-now>Boost This Server</button><button class="btn link sm" type="button" data-ss-open-boosts>Open Server Boosts</button></div></div></div>`}
        <div class="sp-banners${bannerOn ? '' : ' dis'}" role="group" aria-label="Server banner"${bannerOn ? '' : ' aria-disabled="true"'}>${SERVER_BANNERS.map((b) => `<button type="button" class="sp-banner${b.id === banner.id ? ' on' : ''}" style="background:${b.bg}" data-ss-banner="${b.id}" aria-label="${esc(b.name)} banner" aria-pressed="${b.id === banner.id}" data-tip="${esc(b.name)}" data-tip-pos="top"></button>`).join('')}</div>
        <h3>Traits</h3>
        <p class="hint sp-hint">Add up to ${TRAIT_MAX} traits to show off your server's interests and personality.</p>
        <div class="sp-traits">${traits.map((id) => { const t = serverTrait(id); return t ? `<span class="sp-chip"><span class="emoji">${t.emoji}</span>${esc(t.name)}<button type="button" data-ss-trait-rm="${t.id}" aria-label="Remove ${esc(t.name)} trait">${I.x}</button></span>` : ''; }).join('')}
          ${traits.length < TRAIT_MAX ? `<button type="button" class="sp-chip add" data-ss-trait-add>+ Add Trait</button>` : `<span class="hint sp-hint" style="margin:0">${TRAIT_MAX} of ${TRAIT_MAX} traits added.</span>`}</div>
        <h3>Description</h3>
        <p class="hint sp-hint">How did your server get started? Why should people join?</p>
        <div class="field" style="margin:0"><textarea class="input" id="ssoDesc" data-sso="description" maxlength="300" rows="3" placeholder="Tell new members what this server is about.">${esc(s.description || '')}</textarea></div>
        <h3>Games</h3>
        <p class="hint sp-hint">What games does your server play?</p>
        <div class="field" style="margin:0 0 10px"><input class="input" id="ssGameQ" data-ss-gameq placeholder="Search for a game..." value="${esc(ssGameQ || '')}" autocomplete="off" aria-label="Search for a game"></div>
        <div class="sp-games">${shown.map((g) => { const on = games.includes(g.id); return `<button type="button" class="sp-game${on ? ' on' : ''}" style="--gg:${g.bg}" data-ss-game="${g.id}" aria-pressed="${on}" aria-label="${esc(g.name)}"><span class="sp-game-art"><span class="emoji">${g.emoji}</span>${on ? '<i class="sp-game-check">✓</i>' : ''}</span><b>${esc(g.name)}</b></button>`; }).join('') || `<p class="hint sp-games-none">No games match "${esc((ssGameQ || '').trim())}".</p>`}</div>
      </div>
      <aside class="sp-side"><div class="flabel">Preview</div><div class="srv-preview">${serverPreviewCard(s)}</div></aside>
    </div>`;
}
function ssTagHtml(s) {
  const boosts = boostSpent(s), need = BOOST_ADDITIONAL[0].cost, unlocked = boosts >= need, left = Math.max(0, need - boosts);
  const tagIcons = Object.keys(BADGES).filter((id) => BADGES[id].cat === 'tag');
  return `<h2>Server Tag</h2>
    <p class="hint" style="margin-bottom:16px">Let your members represent your server everywhere on Discord. Your server tag shows next to the server name, and your members can show it on their profile.</p>
    ${unlocked ? '' : `<div class="ss-lock"><span class="ss-lock-ico">${badgeHtml('server-boost-level-1', 28)}</span><div><b>Server Tag needs ${need} Boosts</b><p>This server has ${boosts} Boost${boosts === 1 ? '' : 's'}. It needs ${left} more Boost${left === 1 ? '' : 's'} to unlock the Server Tag and Server Tag Badge Packs perks.</p><div class="btn-row" style="margin-top:10px"><button class="btn sm" type="button" data-ss-boost-now>Boost This Server</button><button class="btn link sm" type="button" data-ss-open-boosts>Open Server Boosts</button></div></div></div>`}
    <div class="sp-grid">
      <div class="sp-form">
        <h3>Server Tag</h3>
        <p class="hint sp-hint">Pick 1 to 4 letters or numbers. Shown in uppercase.</p>
        <div class="field" style="margin:0 0 8px"><input class="input ss-tag-in" id="ssTag" data-ss-tag value="${esc(s.tag || '')}" maxlength="4" placeholder="TAG"${unlocked ? '' : ' disabled'} autocomplete="off" aria-label="Server tag"></div>
        <h3>Server Tag Badge</h3>
        <p class="hint sp-hint">Pick an icon from the badge packs to show with your tag.</p>
        <div class="ss-tagicons${unlocked ? '' : ' dis'}">
          <button type="button" class="ss-tagicon${!s.tagIcon ? ' on' : ''}" data-ss-tagicon="" aria-label="No tag icon"${unlocked ? '' : ' disabled'}>None</button>
          ${tagIcons.map((id) => `<button type="button" class="ss-tagicon${s.tagIcon === id ? ' on' : ''}" data-ss-tagicon="${id}" data-tip="${esc(BADGES[id].name)}" data-tip-pos="top" aria-label="${esc(BADGES[id].name)}"${unlocked ? '' : ' disabled'}>${badgeHtml(id, 26)}</button>`).join('')}
        </div>
        <h3>Preview</h3>
        <div class="ss-tag-preview"><span class="srv-card-name"><b>${esc(s.name)}</b>${serverTagPill(s) || '<span class="hint" style="font-weight:400">No tag set</span>'}</span></div>
      </div>
      <aside class="sp-side"><div class="flabel">Server Preview</div><div class="srv-preview">${serverPreviewCard(s)}</div></aside>
    </div>`;
}
function ssEngagementHtml(s, flags) {
  return `<h2>Engagement</h2><p class="hint" style="margin-bottom:16px">Control the messages and prompts your members see in this server.</p>
    <h3>System Messages Channel</h3><div class="field"><select class="input" data-sso="sysChannel"><option value="">No System Messages</option>${textChannels(s).filter((c) => c.type === 'text').map((c) => `<option value="${esc(c.id)}"${s.sysChannel === c.id ? ' selected' : ''}># ${esc(c.name)}</option>`).join('')}</select><small class="hint">The channel we send system event messages to. These can be turned off at any time.</small></div>
    <h3>System Messages</h3>
    ${[['welcome', 'Send a random welcome message when someone joins this server.'], ['sticker', 'Prompt members to reply to welcome messages with a sticker.'], ['boost', 'Send a message when someone boosts this server.'], ['tips', 'Send helpful tips for server setup.']].map(([k, t]) => row(t, '', `<button type="button" class="toggle${flags[k] ? ' on' : ''}" role="switch" aria-checked="${!!flags[k]}" data-ss-flag="${k}" aria-label="Toggle"></button>`)).join('')}
    <h3>Default Notification Settings</h3><div class="seg" role="group">${[['all', 'All Messages'], ['mentions', 'Only @mentions']].map(([k, l]) => `<button type="button" class="${(s.defNotif || 'mentions') === k ? 'on' : ''}" data-ss-notif="${k}">${l}</button>`).join('')}</div>
    <div class="ss-note">Welcome screens and new member prompts live in <button class="btn link sm" type="button" data-ss-goto="onboarding">Onboarding</button>.</div>`;
}
function ssPerksHtml(s) {
  const boosts = boostSpent(s), lvl = serverBoostLevel(s), next = boostNext(boosts), avail = boostAvail();
  const prev = lvl === 0 ? 0 : BOOST_LEVELS[lvl - 1].need;
  const target = next ? next.need : 14;
  const pct = Math.max(0, Math.min(100, Math.round(((boosts - prev) / Math.max(1, target - prev)) * 100)));
  return `<h2>Boost Perks</h2>
    <div class="bperk-top"><div class="bperk-lvl">${badgeHtml('server-boost-level-' + Math.max(1, lvl), 48)}<div><b>Level ${lvl}</b><small>${boosts} Boost${boosts === 1 ? '' : 's'} spent · ${avail} available</small></div></div>
      <div class="btn-row"><button class="btn" type="button" data-ss-boost-now>Boost This Server</button><button class="btn grey" type="button" data-ss-open-boosts>Open Server Boosts</button></div></div>
    <div class="bperk-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${target}" aria-valuenow="${Math.min(boosts, target)}"><i style="width:${pct}%"></i></div>
    <p class="hint bperk-next">${next ? `${next.need - boosts} more Boost${next.need - boosts === 1 ? '' : 's'} to reach Level ${next.level}: ${next.perks.join(', ')}.` : 'All boost levels are unlocked. This server keeps every Level 1, 2 and 3 perk.'}</p>
    <h3>Level Perks</h3>
    <div class="bperk-grid">${BOOST_LEVELS.map((l) => { const on = boosts >= l.need; return `<div class="bperk-card${on ? ' on' : ''}"><div class="bperk-card-h">${badgeHtml('server-boost-level-' + l.level, 24)}<b>Level ${l.level}</b><span class="tag ${on ? 'green' : ''}">${on ? 'Unlocked' : `${l.need} Boosts`}</span></div><ul>${l.perks.map((p) => `<li>${esc(p)}</li>`).join('')}<li class="more">...and more!</li></ul></div>`; }).join('')}</div>
    <h3>Additional Perks</h3>
    <div class="bperk-grid">${BOOST_ADDITIONAL.map((p) => { const need = perkNeed(p), on = boosts >= need; const sec = p.section; return `<div class="bperk-card${on ? ' on' : ''}"><div class="bperk-card-h"><span class="emoji" style="font-size:20px">${p.art === 'tags' ? '🏷️' : p.art === 'packs' ? '🎨' : '✨'}</span><b>${esc(p.name)}</b><span class="tag ${on ? 'green' : ''}">${on ? 'Unlocked' : esc(p.costLabel)}</span></div><p class="hint">${esc(p.desc)}</p>${on ? `<button class="btn link sm" type="button" data-ss-goto="${sec}">Open ${sec === 'roles' ? 'Roles' : 'Server Tag'}</button>` : `<span class="hint">Needs ${need} Boosts</span>`}</div>`; }).join('')}</div>
    <p class="hint" style="margin-top:14px">Boosts are free in this demo. Use Boost This Server to add a Boost and level up this server.</p>`;
}
function exprSlots(s, emoji) { const lvl = serverBoostLevel(s); return emoji ? (lvl >= 1 ? 100 : 50) : (lvl >= 1 ? 20 : 5); }
function soundSlots(s) { return serverBoostLevel(s) >= 1 ? 24 : 8; }
function ssExpressionHtml(s, kind) {
  const emoji = kind === 'emoji';
  const list = Array.isArray(s[kind]) ? s[kind] : [];
  const slots = exprSlots(s, emoji), lvl = serverBoostLevel(s), ctrl = emoji ? 'em' : 'stk';
  const up = emoji ? (lvl >= 1 ? '' : `<span class="ex-up">${badgeHtml('server-boost-level-1', 14)} Level 1 gives 100 Emoji Slots</span>`) : (lvl >= 1 ? '' : `<span class="ex-up">${badgeHtml('server-boost-level-1', 14)} Level 1 adds more Sticker Slots</span>`);
  return `<h2>${emoji ? 'Emoji' : 'Stickers'}</h2>
    <p class="hint" style="margin-bottom:8px">${emoji ? 'Custom emoji can be used in messages and reactions in this server.' : 'Custom stickers are big, fun images members can send in chat.'}</p>
    <div class="ex-slots"><b>${list.length} / ${slots}</b> ${emoji ? 'emoji' : 'sticker'} slots used ${up}</div>
    <div class="ex-add"><input class="input" id="${emoji ? 'ssEmojiChar' : 'ssStkChar'}" maxlength="8" placeholder="${emoji ? '😀' : '🏷️'}" aria-label="${emoji ? 'Emoji' : 'Sticker art'}" style="width:72px;text-align:center;font-size:20px"><input class="input" id="${emoji ? 'ssEmojiName' : 'ssStkName'}" maxlength="20" placeholder="${emoji ? 'emoji_name' : 'sticker_name'}" aria-label="Name" style="flex:1;min-width:120px"><button class="btn sm" type="button" data-ss-${ctrl}-add>Add ${emoji ? 'Emoji' : 'Sticker'}</button></div>
    ${list.length ? `<div class="ex-grid">${list.map((e, i) => `<div class="ex-item"><span class="ex-art emoji">${esc(e.emoji)}</span><div class="ex-meta"><b>${emoji ? ':' : ''}${esc(e.name)}${emoji ? ':' : ''}</b><small>${emoji ? 'Emoji' : 'Sticker'}</small></div><button class="ico-btn" type="button" data-ss-${ctrl}-rm="${i}" aria-label="Remove ${esc(e.name)}" data-tip="Remove">${I.trash}</button></div>`).join('')}</div>` : `<div class="pop-empty" style="margin-top:14px"><span class="emoji">${emoji ? '😀' : '🏷️'}</span><b>No ${emoji ? 'emoji' : 'stickers'} yet</b>Add your first custom ${emoji ? 'emoji' : 'sticker'} above.</div>`}`;
}
function ssSoundboardHtml(s) {
  const list = Array.isArray(s.sounds) ? s.sounds : [];
  const lvl = serverBoostLevel(s), slots = soundSlots(s);
  return `<h2>Soundboard</h2>
    <p class="hint" style="margin-bottom:8px">Sounds members can play in voice channels from the soundboard.</p>
    <div class="ex-slots"><b>${list.length} / ${slots}</b> sound slots used ${lvl >= 1 ? '' : `<span class="ex-up">${badgeHtml('server-boost-level-1', 14)} Level 1 gives 24 Soundboard Slots</span>`}</div>
    <div class="ex-add"><input class="input" id="ssSndChar" maxlength="8" placeholder="🔊" aria-label="Sound emoji" style="width:64px;text-align:center;font-size:20px"><input class="input" id="ssSndName" maxlength="30" placeholder="Sound name" aria-label="Sound name" style="flex:1;min-width:110px"><select class="input" id="ssSndKind" aria-label="Sound" style="width:120px">${SND_KINDS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><button class="btn sm" type="button" data-ss-snd-add>Add Sound</button></div>
    ${list.length ? `<div class="ex-grid">${list.map((e, i) => `<div class="ex-item"><span class="ex-art emoji">${esc(e.emoji || '🔊')}</span><div class="ex-meta"><b>${esc(e.name)}</b><small>${esc((SND_KINDS.find(([k]) => k === e.kind) || ['', 'Sound'])[1])}</small></div><button class="ico-btn snd-play" type="button" data-ss-snd-play="${i}" aria-label="Play ${esc(e.name)}" data-tip="Play">${I.play || '▶'}</button><button class="ico-btn" type="button" data-ss-snd-rm="${i}" aria-label="Remove ${esc(e.name)}" data-tip="Remove">${I.trash}</button></div>`).join('')}</div>` : `<div class="pop-empty" style="margin-top:14px"><span class="emoji">🔊</span><b>No sounds yet</b>Add your first soundboard sound above.</div>`}`;
}
function ssInvitesHtml(s) {
  const code = s.invite || s.id;
  const link = onlineInviteLink(s) || `https://chudcord.invalid/invite/${code}`;
  const lvl = serverBoostLevel(s), boosts = boostSpent(s), left = Math.max(0, 14 - boosts), slug = serverVanitySlug(s);
  return `<h2>Invites</h2>
    <h3>Server Invite Link</h3>
    <div class="iv-card"><input class="input" id="ssInviteLink" readonly value="${esc(link)}" aria-label="Server invite link"><button class="btn sm" type="button" data-ss-copy-invite>Copy</button><button class="btn grey sm" type="button" data-ss-invite-new>Generate New Code</button></div>
    <p class="hint" style="margin:8px 0 4px">Everyone you share this link with can join the server.${onlineInviteLink(s) ? '' : ' This is a demo link and goes nowhere.'}</p>
    <h3>Custom Server Invite Link</h3>
    ${lvl >= 3 ? `<div class="iv-card"><input class="input" id="ssVanityLink" readonly value="chudcord.gg/${esc(slug)}" aria-label="Custom invite link"><button class="btn sm" type="button" data-ss-copy-vanity>Copy</button></div><p class="hint" style="margin-top:8px">Level 3 perk unlocked. Your custom invite link is active.</p>`
      : `<div class="ss-lock"><span class="ss-lock-ico">${badgeHtml('server-boost-level-3', 28)}</span><div><b>Custom Server Invite Link needs Level 3</b><p>This server needs ${left} more Boost${left === 1 ? '' : 's'} to reach Level 3 (14 Boosts). The perk unlocks a custom invite link like <b>chudcord.gg/${esc(slug)}</b>.</p><div class="btn-row" style="margin-top:10px"><button class="btn sm" type="button" data-ss-boost-now>Boost This Server</button><button class="btn link sm" type="button" data-ss-open-boosts>Open Server Boosts</button></div></div></div>`}`;
}
function ssAccessHtml(s) {
  const acc = Object.assign({ inviteOnly: false, approve: false }, s.access && typeof s.access === 'object' ? s.access : {});
  return `<h2>Access</h2>
    <p class="hint" style="margin-bottom:16px">Decide who can join this server and how new members get in.</p>
    ${row('Invite-only access', 'People can only join with an invite link or an invite from a member.', `<button type="button" class="toggle${acc.inviteOnly ? ' on' : ''}" role="switch" aria-checked="${!!acc.inviteOnly}" data-ss-acc="inviteOnly" aria-label="Invite-only access"></button>`)}
    ${row('Members must be approved', 'New members wait in a join request list until an admin approves them.', `<button type="button" class="toggle${acc.approve ? ' on' : ''}" role="switch" aria-checked="${!!acc.approve}" data-ss-acc="approve" aria-label="Members must be approved"></button>`)}
    <h3>Join Requests</h3>
    <p class="hint">${acc.approve ? 'No pending join requests. New requests will show up here.' : 'Turn on "Members must be approved" to review people before they join.'}</p>
    <div class="ss-note">Access rules are saved as server settings. In this demo they do not block joins.</div>`;
}
function ssIntegrationsHtml(s) {
  const apps = (Array.isArray(s.apps) ? s.apps : []).map(appById).filter(Boolean);
  return `<h2>Integrations</h2>
    <p class="hint" style="margin-bottom:16px">Apps and services connected to this server.</p>
    <div class="in-list">
      <div class="in-row"><span class="in-ico" style="background:#5865f2">🧩</span><div class="in-t"><b>Rencord</b><small>Built-in bot · Moderation, slash commands and server tips.</small></div><span class="tag">Built-in</span></div>
      <div class="in-row"><span class="in-ico" style="background:#3f7d3a">🔗</span><div class="in-t"><b>Webhooks</b><small>No webhooks yet. Webhooks let other apps post messages in your channels.</small></div><span class="tag">0 Active</span></div>
      ${apps.map((a) => `<div class="in-row"><span class="in-ico">${a.emoji}</span><div class="in-t"><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></div><button class="btn red sm" type="button" data-ss-app-rm="${a.id}">Remove</button></div>`).join('')}
    </div>
    <div class="btn-row" style="margin-top:16px"><button class="btn sm" type="button" data-ss-goto="appdir">Browse App Directory</button></div>`;
}
function ssAppDirHtml(s) {
  const apps = Array.isArray(s.apps) ? s.apps : [];
  return `<h2>App Directory</h2>
    <p class="hint" style="margin-bottom:16px">Add apps to your server. Apps can add slash commands, moderation tools, games and more.</p>
    <div class="ad-grid">${SERVER_APPS.map((a) => { const on = apps.includes(a.id); return `<div class="ad-card${on ? ' on' : ''}"><span class="ad-ico">${a.emoji}</span><div class="ad-txt"><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></div><button class="btn sm ${on ? 'grey' : 'green'}" type="button" data-ss-app="${a.id}">${on ? 'Added ✓' : 'Add to Server'}</button></div>`; }).join('')}</div>`;
}
function ssSafetyHtml(s) {
  const am = s.automod || { on: false, words: [] };
  const sf = Object.assign({ raid: false, mentionSpam: false, explicit: false, dmScan: false }, s.safety && typeof s.safety === 'object' ? s.safety : {});
  const rules = [['raid', 'Raid protection', 'Scan new joins and pause invites when many new accounts join at once.'], ['mentionSpam', 'Mention spam filter', 'Stop messages that @mention too many members at once.'], ['explicit', 'Explicit image filter', 'Scan uploads for adult content and warn the sender.'], ['dmScan', 'DM scan', 'Scan direct messages for known spam links.']];
  return `<h2>Safety Setup</h2><p class="hint" style="margin-bottom:16px">Keep your server tidy without watching every message.</p>
    <h3>AutoMod</h3>
    <div class="am-card"><div class="am-head"><span class="emoji" style="font-size:28px">🛡️</span><div style="flex:1"><b>Block Custom Words</b><small>Block messages with words you choose. Use * at either end to match part of a word.</small></div><button type="button" class="toggle${am.on ? ' on' : ''}" role="switch" aria-checked="${!!am.on}" data-ss-act="am-toggle" aria-label="Toggle rule"></button></div>
      <div class="field" style="margin:12px 0 0"><label for="amWords">Blocked words (comma or new line separated, up to 1,000)</label><textarea class="input" id="amWords" data-ss-am="words" rows="4" placeholder="badword, *spoiler*">${esc((am.words || []).join(', '))}</textarea></div>
      <div class="am-resp"><b>Response</b><span>${I.check} Block message, and show the sender a notice</span></div></div>
    <h3>Server Safety</h3>
    ${rules.map(([k, t, d]) => row(esc(t), esc(d), `<button type="button" class="toggle${sf[k] ? ' on' : ''}" role="switch" aria-checked="${!!sf[k]}" data-ss-safe="${k}" aria-label="${esc(t)}"></button>`)).join('')}
    <div class="ss-note">AutoMod blocks messages in this demo. The Server Safety switches are saved as settings only.</div>`;
}
function ssCommunityHtml(s) {
  const online = s.members.filter((m) => { const u = getUser(m); return u && u.status !== 'offline'; }).length;
  const chans = s.categories.flatMap((c) => c.channels);
  let totalMsgs = 0, active = 0;
  for (const ch of chans) { const n = (state.messages[ch.id] || []).length; totalMsgs += n; if (n) active++; }
  const created = new Date(Number(s.createdAt) || Date.now()).toLocaleDateString(loc(), { month: 'long', day: 'numeric', year: 'numeric' });
  const stats = [['👥', s.members.length, 'Members'], ['🟢', online, 'Online now'], ['💬', totalMsgs, 'Messages'], ['#️⃣', chans.length, 'Channels'], ['💎', boostSpent(s), 'Boosts'], ['⭐', 'Level ' + serverBoostLevel(s), 'Boost level']];
  return `<h2>Community Overview</h2>
    <p class="hint" style="margin-bottom:16px">A quick look at how your community is doing.</p>
    <div class="st-grid">${stats.map(([ic, n, l]) => `<div class="st-box"><span class="emoji st-ico">${ic}</span><b>${esc(String(n))}</b><small>${esc(l)}</small></div>`).join('')}</div>
    <h3>Server Details</h3>
    ${row('Server name', esc(s.name), `<span class="hint">${esc(s.icon)}</span>`)}
    ${row('Created', '', `<span class="hint">${esc(created)}</span>`)}
    ${row('Description', esc(s.description || 'No description yet. Add one in Server Profile.'), `<button class="btn link sm" type="button" data-ss-goto="profile">Edit</button>`)}
    ${row('Active channels', `${active} of ${chans.length} channels have messages.`, `<button class="btn link sm" type="button" data-ss-goto="insights">View Insights</button>`)}`;
}
function ssOnboardingHtml(s) {
  const on = s.onboarding !== false;
  const flags = Object.assign({ welcome: true, sticker: true, boost: true, tips: true }, s.sysFlags || {});
  const firstText = textChannels(s).find((c) => c.type === 'text');
  return `<h2>Onboarding</h2>
    <p class="hint" style="margin-bottom:16px">Help new members learn about your server and find the channels they care about.</p>
    ${row('Onboarding', 'Show a welcome screen with your server description, traits and first steps to new members.', `<button type="button" class="toggle${on ? ' on' : ''}" role="switch" aria-checked="${on}" data-ss-onboard aria-label="Onboarding"></button>`)}
    ${on ? `<h3>Welcome Screen Preview</h3>
      <div class="ob-prev"><div class="ob-banner" style="background:${serverBanner(s).bg}"></div><div class="ob-body"><h4>Welcome to ${esc(s.name)}!</h4><p class="hint">${esc(s.description || 'Tell new members what your server is about in Server Profile.')}</p><div class="ob-steps"><span>✓ Read the server rules</span><span>✓ Pick your roles</span><span>✓ Say hi in ${firstText ? '#' + esc(firstText.name) : 'chat'}</span></div></div></div>
      <h3>Onboarding Prompts</h3>
      ${row('Welcome message', flags.welcome ? 'On — new members get a welcome message.' : 'Off — no welcome message is sent.', `<button class="btn link sm" type="button" data-ss-goto="engagement">Edit in Engagement</button>`)}
      ${row('Default channel', firstText ? `New members are pointed to #${esc(firstText.name)} first.` : 'Add a text channel to pick a default channel.', `<span class="hint">${I.check}</span>`)}`
      : '<p class="hint">Onboarding is off. Turn it on to show a welcome screen to new members.</p>'}`;
}
function ssInsightsHtml(s) {
  const chans = s.categories.flatMap((c) => c.channels);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(today); d.setDate(today.getDate() - i); days.push({ t: d.getTime(), label: d.toLocaleDateString(loc(), { weekday: 'short' }), n: 0 }); }
  let total7 = 0;
  const perCh = [];
  for (const ch of chans) {
    const list = state.messages[ch.id] || [];
    perCh.push({ ch, n: list.length });
    for (const m of list) {
      if (!(m.ts >= days[0].t)) continue;
      for (let i = days.length - 1; i >= 0; i--) if (m.ts >= days[i].t) { days[i].n++; total7++; break; }
    }
  }
  const max = Math.max(1, ...days.map((d) => d.n));
  const online = s.members.filter((m) => { const u = getUser(m); return u && u.status !== 'offline'; }).length;
  const top = perCh.filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 5);
  return `<h2>Server Insights</h2>
    <p class="hint" style="margin-bottom:16px">See how members use your server. These numbers come from messages saved on this device.</p>
    <div class="st-grid">${[['💬', total7, 'Messages (7 days)'], ['👥', s.members.length, 'Members'], ['🟢', online, 'Online now'], ['📈', perCh.filter((x) => x.n > 0).length, 'Active channels']].map(([ic, n, l]) => `<div class="st-box"><span class="emoji st-ico">${ic}</span><b>${esc(String(n))}</b><small>${esc(l)}</small></div>`).join('')}</div>
    <h3>Messages — Last 7 Days</h3>
    <div class="ins-chart" role="img" aria-label="Messages per day for the last 7 days">${days.map((d) => `<div class="ins-col" data-tip="${d.n} message${d.n === 1 ? '' : 's'}" data-tip-pos="top"><b>${d.n}</b><i style="height:${Math.max(4, Math.round((d.n / max) * 100))}%"></i><small>${esc(d.label)}</small></div>`).join('')}</div>
    <h3>Most Active Channels</h3>
    ${top.length ? top.map((x) => `<div class="ins-row"><span class="ellip"># ${esc(x.ch.name)}</span><b>${x.n}</b></div>`).join('') : '<p class="hint">No messages yet. Chat in a channel and the numbers show up here.</p>'}`;
}
function ssWebPageHtml(s) {
  const on = !!s.webPage;
  const url = `https://chudcord.app/servers/${encodeURIComponent(s.id)}`;
  return `<h2>Server Web Page</h2>
    <p class="hint" style="margin-bottom:16px">Give your server a public page that shows its description, traits and games.</p>
    ${row('Server Web Page', 'Publish a read-only page for this server.', `<button type="button" class="toggle${on ? ' on' : ''}" role="switch" aria-checked="${on}" data-ss-webpage aria-label="Server Web Page"></button>`)}
    ${on ? `<h3>Shareable Link</h3><div class="iv-card"><input class="input" id="ssWebUrl" readonly value="${esc(url)}" aria-label="Server web page link"><button class="btn sm" type="button" data-ss-copy-web>Copy</button></div><p class="hint" style="margin:8px 0 16px">Demo link: this address is not hosted.</p><div class="srv-preview" style="max-width:280px">${serverPreviewCard(s)}</div>`
      : '<p class="hint">Turn on Server Web Page to get a shareable link.</p>'}`;
}
function ssTemplateHtml(s) {
  const tpl = s.template || '';
  return `<h2>Server Template</h2>
    <p class="hint" style="margin-bottom:16px">Share a template so others can start a server with the same channels, roles, icon, banner, traits and games.</p>
    ${tpl ? `<div class="tp-card"><div class="tp-code"><b>${esc(tpl)}</b><small>Template code for ${esc(s.name)}</small></div><button class="btn sm" type="button" data-ss-template-copy>Copy Template</button></div><button class="btn link sm" type="button" data-ss-template-new>Create New Template</button>`
      : `<button class="btn" type="button" data-ss-template-new>Create Template</button><p class="hint" style="margin-top:10px">No template yet. Create one to get a shareable code.</p>`}`;
}

/* ---------- Server Settings: new input handlers ---------- */
function addExpression(s, key, S) {
  const emoji = key === 'emojis', label = emoji ? 'Emoji' : 'Sticker';
  const artEl = S.querySelector(emoji ? '#ssEmojiChar' : '#ssStkChar'), nameEl = S.querySelector(emoji ? '#ssEmojiName' : '#ssStkName');
  const art = (artEl ? artEl.value : '').trim().slice(0, 8);
  const name = (nameEl ? nameEl.value : '').trim().replace(/[^a-zA-Z0-9_]/g, '').toLowerCase().slice(0, 20);
  if (!art) { toast(`Add an emoji or picture for your ${label.toLowerCase()}.`, emoji ? '😀' : '🏷️'); if (artEl) artEl.focus(); return; }
  if (name.length < 2) { toast(`${label} names need at least 2 letters, numbers or underscores.`, '⚠️'); if (nameEl) nameEl.focus(); return; }
  const list = Array.isArray(s[key]) ? s[key] : (s[key] = []);
  if (list.length >= exprSlots(s, emoji)) { toast(`All ${label.toLowerCase()} slots are full. Boost the server for more slots.`, '💎'); return; }
  if (list.some((e) => e.name === name)) { toast(`You already have a ${label.toLowerCase()} named ${name}.`, '⚠️'); if (nameEl) nameEl.focus(); return; }
  list.push({ name, emoji: art });
  audit(s.id, `Added ${label.toLowerCase()}`, '', emoji ? ':' + name + ':' : name);
  save(); drawServerSettings();
  toast(`${label} ${emoji ? ':' + name + ':' : name} added.`, emoji ? '😀' : '🏷️');
}
function addSound(s, S) {
  const nameEl = S.querySelector('#ssSndName'), name = (nameEl ? nameEl.value : '').trim().replace(/\s+/g, ' ').slice(0, 30);
  const emoji = ((S.querySelector('#ssSndChar') || {}).value || '').trim().slice(0, 8) || '🔊';
  const rawKind = (S.querySelector('#ssSndKind') || {}).value || 'ping';
  const kind = SND_KINDS.some(([k]) => k === rawKind) ? rawKind : 'ping';
  if (!name) { toast('Give the sound a name first.', '🔊'); if (nameEl) nameEl.focus(); return; }
  const list = Array.isArray(s.sounds) ? s.sounds : (s.sounds = []);
  if (list.length >= soundSlots(s)) { toast('All soundboard slots are full. Reach Level 1 for 24 slots.', '💎'); return; }
  if (list.some((x) => x.name.toLowerCase() === name.toLowerCase())) { toast(`You already have a sound named ${name}.`, '⚠️'); return; }
  list.push({ name, emoji, kind });
  audit(s.id, 'Added soundboard sound', '', name);
  save(); drawServerSettings(); playTone(kind);
  toast(`Sound ${name} added.`, '🔊');
}
function ssExtraClick(t, s) {
  if (!ssEl) return false;
  const hit = (sel) => t.closest(sel);
  const bn = hit('[data-ss-banner]');
  if (bn) { if (serverBoostLevel(s) < 2) { toast('Server Banner unlocks at Level 2 (7 Boosts).', '💎'); return true; } const b = SERVER_BANNERS.find((x) => x.id === bn.dataset.ssBanner); if (b) { s.banner = b.id; audit(s.id, 'Updated server banner', '', b.name); save(); drawServerSettings(); } return true; }
  if (hit('[data-ss-icon-focus]')) { const inp = ssEl.querySelector('#ssoIcon'); if (inp) { inp.focus(); inp.select(); } return true; }
  if (hit('[data-ss-icon-reset]')) { s.icon = (initials(s.name) || 'S').toUpperCase().slice(0, 3); save(); renderRail(); renderTitlebar(); renderSidebar(); drawServerSettings(); return true; }
  const ta = hit('[data-ss-trait-add]');
  if (ta) {
    const cur = Array.isArray(s.traits) ? s.traits : (s.traits = []);
    if (cur.length >= TRAIT_MAX) { toast(`You can add up to ${TRAIT_MAX} traits.`, '🏷️'); return true; }
    const items = SERVER_TRAITS.filter((x) => !cur.includes(x.id)).map((x) => ({ label: `${x.emoji} ${x.name}`, act: () => { if ((s.traits || []).length >= TRAIT_MAX) { toast(`You can add up to ${TRAIT_MAX} traits.`, '🏷️'); return; } s.traits.push(x.id); audit(s.id, 'Added server trait', '', x.name); save(); drawServerSettings(); } }));
    if (!items.length) { toast('All traits are already added.', '🏷️'); return true; }
    openMenu(items, ta, 'bottom-start');
    return true;
  }
  const tr = hit('[data-ss-trait-rm]');
  if (tr) { const id = tr.dataset.ssTraitRm, x = serverTrait(id); s.traits = (s.traits || []).filter((v) => v !== id); if (x) audit(s.id, 'Removed server trait', '', x.name); save(); drawServerSettings(); return true; }
  const gm = hit('[data-ss-game]');
  if (gm) {
    const id = gm.dataset.ssGame, g = serverGame(id); if (!g) return true;
    const cur = Array.isArray(s.games) ? s.games : (s.games = []);
    const i = cur.indexOf(id);
    if (i >= 0) { cur.splice(i, 1); audit(s.id, 'Removed server game', '', g.name); }
    else { if (cur.length >= GAME_MAX) { toast(`You can pick up to ${GAME_MAX} games.`, '🎮'); return true; } cur.push(id); audit(s.id, 'Added server game', '', g.name); }
    save(); drawServerSettings(); return true;
  }
  const ti = hit('[data-ss-tagicon]');
  if (ti) {
    if (boostSpent(s) < BOOST_ADDITIONAL[0].cost) { toast('Server Tag needs 3 Boosts to unlock.', '💎'); return true; }
    const id = ti.dataset.ssTagicon; s.tagIcon = id && BADGES[id] && BADGES[id].cat === 'tag' ? id : '';
    save(); drawServerSettings(); return true;
  }
  const emAdd = hit('[data-ss-em-add]'), stkAdd = hit('[data-ss-stk-add]');
  if (emAdd || stkAdd) { addExpression(s, emAdd ? 'emojis' : 'stickers', ssEl); return true; }
  const emRm = hit('[data-ss-em-rm]'), stkRm = hit('[data-ss-stk-rm]');
  if (emRm || stkRm) {
    const key = emRm ? 'emojis' : 'stickers', idx = Number(emRm ? emRm.dataset.ssEmRm : stkRm.dataset.ssStkRm);
    const list = s[key] || [], x = list[idx];
    if (x) { list.splice(idx, 1); audit(s.id, `Removed ${emRm ? 'emoji' : 'sticker'}`, '', x.name); save(); drawServerSettings(); }
    return true;
  }
  if (hit('[data-ss-snd-add]')) { addSound(s, ssEl); return true; }
  const sp = hit('[data-ss-snd-play]');
  if (sp) { const x = (s.sounds || [])[Number(sp.dataset.ssSndPlay)]; if (x) { playTone(x.kind); sp.classList.add('on'); setTimeout(() => sp.classList.remove('on'), 350); } return true; }
  const sr = hit('[data-ss-snd-rm]');
  if (sr) { const list = s.sounds || [], idx = Number(sr.dataset.ssSndRm), x = list[idx]; if (x) { list.splice(idx, 1); audit(s.id, 'Removed soundboard sound', '', x.name); save(); drawServerSettings(); } return true; }
  if (hit('[data-ss-copy-invite]')) { const inp = ssEl.querySelector('#ssInviteLink'); if (inp) copyText(inp.value, 'Invite link copied!'); return true; }
  if (hit('[data-ss-invite-new]')) {
    s.invite = uid().replace(/[^a-z0-9]/gi, '').slice(0, 8) || ('c' + Date.now().toString(36));
    if (isOnline() && typeof wsSend === 'function') wsSend({ t: 'invite.reset', sid: s.id });
    audit(s.id, 'Generated a new invite code', '', ''); save(); drawServerSettings();
    toast('New invite link created.', '🔗'); return true;
  }
  if (hit('[data-ss-copy-vanity]')) { if (serverBoostLevel(s) >= 3) copyText(`chudcord.gg/${serverVanitySlug(s)}`, 'Custom invite link copied!'); return true; }
  const ac = hit('[data-ss-acc]');
  if (ac) { s.access = Object.assign({ inviteOnly: false, approve: false }, s.access); const k = ac.dataset.ssAcc; s.access[k] = !s.access[k]; audit(s.id, 'Updated access settings', '', k); save(); drawServerSettings(); return true; }
  const ar = hit('[data-ss-app-rm]');
  if (ar) { const a = appById(ar.dataset.ssAppRm); s.apps = (s.apps || []).filter((x) => x !== ar.dataset.ssAppRm); if (a) { audit(s.id, 'Removed app', '', a.name); toast(`${a.name} was removed from ${s.name}.`, '🧩'); } save(); drawServerSettings(); return true; }
  const ap = hit('[data-ss-app]');
  if (ap) {
    const a = appById(ap.dataset.ssApp); if (!a) return true;
    const cur = Array.isArray(s.apps) ? s.apps : (s.apps = []);
    const i = cur.indexOf(a.id);
    if (i >= 0) { cur.splice(i, 1); audit(s.id, 'Removed app', '', a.name); toast(`${a.name} was removed from ${s.name}.`, '🧩'); }
    else { if (cur.length >= 12) { toast('This server has the maximum number of apps.', '🧩'); return true; } cur.push(a.id); audit(s.id, 'Added app', '', a.name); toast(`${a.name} was added to ${s.name}.`, '🧩'); }
    save(); drawServerSettings(); return true;
  }
  const gt = hit('[data-ss-goto]');
  if (gt) { ssSec = gt.dataset.ssGoto; ssRole = null; ssGameQ = ''; drawServerSettings(); const mn = ssEl.querySelector('.set-main'); if (mn) mn.scrollTop = 0; return true; }
  const sf = hit('[data-ss-safe]');
  if (sf) { s.safety = Object.assign({ raid: false, mentionSpam: false, explicit: false, dmScan: false }, s.safety); const k = sf.dataset.ssSafe; s.safety[k] = !s.safety[k]; audit(s.id, s.safety[k] ? 'Enabled safety setting' : 'Disabled safety setting', '', k); save(); drawServerSettings(); return true; }
  if (hit('[data-ss-onboard]')) { s.onboarding = s.onboarding === false; audit(s.id, s.onboarding ? 'Enabled onboarding' : 'Disabled onboarding', '', ''); save(); drawServerSettings(); return true; }
  if (hit('[data-ss-webpage]')) { s.webPage = !s.webPage; audit(s.id, s.webPage ? 'Enabled server web page' : 'Disabled server web page', '', ''); save(); drawServerSettings(); return true; }
  if (hit('[data-ss-copy-web]')) { copyText(`https://chudcord.app/servers/${encodeURIComponent(s.id)}`, 'Web page link copied!'); return true; }
  if (hit('[data-ss-template-new]')) { s.template = `CHUD-${s.id.slice(0, 4).toUpperCase()}-${uid().slice(-4).toUpperCase()}`; audit(s.id, 'Created server template', '', s.template); save(); drawServerSettings(); toast('Server template created.', '📋'); return true; }
  if (hit('[data-ss-template-copy]')) { if (s.template) copyText(s.template, 'Template code copied!'); return true; }
  if (hit('[data-ss-boost-now]')) { bsOpenBoostModal(s); return true; }
  if (hit('[data-ss-open-boosts]')) { const id = s.id; closeServerSettings(); openServerBoosts(id); return true; }
  return false;
}
