'use strict';
/* ============================================================================
   Hub screens from the screen recording:
   Nitro Home, Quests (with Orbs drawer), Discover servers, App Directory
   and the composer App Launcher.
   Hub screens reuse the Shop shell (.shop-view, .shop-side, .shop-tb).
   ========================================================================== */

let hubEl = null;
const hubUI = {
  page: 'nitro', nitroTab: 'home', nitroYearly: true,
  questsTab: 'all', questSort: 'suggested',
  discoverTab: 'servers', discoverCat: 'gaming', appsCat: 'featured', discoverQ: '',
  orbsOpen: false, joined: new Set()
};
const HUB_QUEST_KEY = 'chudcord-quests-v1';
let hubQuestCache = null;
function questState() {
  if (hubQuestCache) return hubQuestCache;
  try { hubQuestCache = JSON.parse(localStorage.getItem(HUB_QUEST_KEY) || '{}') || {}; } catch { hubQuestCache = {}; }
  if (!Array.isArray(hubQuestCache.accepted)) hubQuestCache.accepted = [];
  return hubQuestCache;
}
function questSave() { try { localStorage.setItem(HUB_QUEST_KEY, JSON.stringify(questState())); } catch { /* ignore */ } }

const HUB_QUESTS = [
  { id: 'aniimo', name: 'ANIIMO', emoji: '🌀', c1: '#2b1a5e', c2: '#7c3aed', pub: 'Aniimo', ends: '12/20', orbs: 700, bonus: '1.2x', title: 'ANIIMO SEASON 2 QUEST', desc: 'Play ANIIMO for 30 minutes and claim 700 Orbs plus an exclusive avatar decoration.', action: 'Play Now', platform: 'PC' },
  { id: 'ark', name: 'ARK: Survival Ascended', emoji: '🦖', c1: '#1d3b2a', c2: '#d97706', pub: 'Studio Wildcard', ends: '12/27', orbs: 450, bonus: '1.1x', title: 'ARK: SURVIVAL ASCENDED QUEST', desc: 'Tame a creature and survive a night in ARK to earn 450 Orbs.', action: 'Play Now', platform: 'PC' },
  { id: 'royal', name: 'Royal Kingdom', emoji: '👑', c1: '#3b1d4a', c2: '#ec4899', pub: 'Dream Games', ends: '12/22', orbs: 350, bonus: '', title: 'ROYAL KINGDOM PUZZLE QUEST', desc: 'Clear 15 levels in Royal Kingdom to claim 350 Orbs.', action: 'Install', platform: 'Mobile' },
  { id: 'exoplanet', name: 'Audible\'s Exoplanet', emoji: '🪐', c1: '#0f2a3d', c2: '#f59e0b', pub: 'Audible', ends: '12/31', orbs: 500, bonus: '', title: 'EXOPLANET VIDEO QUEST', desc: 'Watch a 3 minute preview of Exoplanet to earn 500 Orbs.', action: 'Watch Video', platform: 'Web' },
  { id: 'nintendo', name: 'Power Up Your Play', emoji: '🎮', c1: '#7f1d1d', c2: '#ef4444', pub: 'Nintendo', ends: '12/24', orbs: 600, bonus: '1.2x', title: 'POWER UP YOUR PLAY QUEST', desc: 'Play any Nintendo Switch game for 45 minutes to claim 600 Orbs.', action: 'Play Now', platform: 'Console' },
  { id: 'dune', name: 'Dune: Part Three', emoji: '🏜️', c1: '#3b2a1a', c2: '#eab308', pub: 'Warner Bros.', ends: '12/28', orbs: 550, bonus: '', title: 'DUNE: PART THREE VIDEO QUEST', desc: 'Watch two Dune: Part Three trailers to earn 550 Orbs.', action: 'Watch Video', platform: 'Web' },
  { id: 'ironman', name: 'Marvel\'s Iron Man', emoji: '🦾', c1: '#4a1010', c2: '#f97316', pub: 'Marvel Games', ends: '12/30', orbs: 800, bonus: '1.3x', title: 'MARVEL\'S IRON MAN VIDEO QUEST', desc: 'Watch the Iron Man gameplay reveal and claim 800 Orbs.', action: 'Watch Video', platform: 'Web' },
  { id: 'zenless', name: 'Zenless Zone Zero', emoji: '🏙️', c1: '#1f2937', c2: '#84cc16', pub: 'HoYoverse', ends: '12/26', orbs: 400, bonus: '', title: 'ZENLESS ZONE ZERO QUEST', desc: 'Complete a daily commission in Zenless Zone Zero for 400 Orbs.', action: 'Play Now', platform: 'PC' },
  { id: 'roblox', name: 'Roblox', emoji: '🧱', c1: '#3b0a0a', c2: '#ef4444', pub: 'Roblox', ends: '12/29', orbs: 300, bonus: '', title: 'ROBLOX CREATOR QUEST', desc: 'Play any Roblox experience for 20 minutes to claim 300 Orbs.', action: 'Play Now', platform: 'PC' }
];
const HUB_DISCORD_ORBS = 430;

const HUB_DISC_CATS = [
  ['gaming', 'Gaming', '🎮', 'Get updates, connect with developers, and chat with other players.', 'FPS, co-op, rhythm, sandbox and more'],
  ['music', 'Music', '🎵', 'Find people who love the same music as you do.', 'Share tracks, discover artists and jam together'],
  ['entertainment', 'Entertainment', '🍿', 'Movies, anime, TV shows and everything in between.', 'Watch parties, fan theories and more'],
  ['scitech', 'Science & Tech', '🔬', 'Talk about science, coding, hardware and the future.', 'Build, learn and explore with curious people'],
  ['education', 'Education', '🎓', 'Study together, share notes and get help with homework.', 'From languages to calculus and beyond'],
  ['student', 'Student Hubs', '🏫', 'Your school community, study groups and campus life.', 'Find your classmates and study buddies']
];
const HUB_SERVERS = {
  gaming: [
    ['Geometry Dash', '🟨', 'The official Geometry Dash community. Share levels, play challenges and talk with creators.'],
    ['ARC Raiders', '🛰️', 'The official ARC Raiders server. Squad up, share strategies and follow game updates.'],
    ['Wuthering Waves', '🌊', 'A community for Wuthering Waves players. Guides, lore, builds and co-op.'],
    ['Zenless Zone Zero', '🏙️', 'Official community for Zenless Zone Zero. News, team building and fan art.'],
    ['Vanguards', '🎯', 'Competitive FPS community. Tournaments, scrims and LFG.'],
    ['Lunar Client', '🌙', 'The official Lunar Client server for Minecraft players.'],
    ['Forsaken', '🩸', 'Roblox horror survival community. LFG, updates and trading.'],
    ['Rockstar Games', '⭐', 'Grand Theft Auto, Red Dead and Rockstar news, crews and roleplay.'],
    ['Roblox', '🧱', 'The largest Roblox community. Find games, developers and friends.'],
    ['No Hesi', '🏎️', 'Assetto Corsa traffic and highway driving community.'],
    ['Forbidden Trove', '💎', 'Path of Exile trading hub with 100k+ members.'],
    ['Basketball Zero', '🏀', 'Roblox basketball league and pickup games.']
  ],
  music: [
    ['Beat Saber', '🥊', 'Official Beat Saber community. Maps, mods and leaderboards.'],
    ['D4DJ', '🎧', 'Rhythm game fans, DJ events and song sharing.'],
    ['osu!', '🥁', 'The osu! community. Beatmaps, tournaments and chat.'],
    ['Rhythm Heaven', '🎶', 'A cozy server for rhythm game fans of every kind.'],
    ['Lofi Lounge', '☕', 'Chill beats to study, work and relax to.'],
    ['Drum & Bass', '💿', 'DnB producers, DJs and listeners.'],
    ['K-Pop Central', '✨', 'Come chat about your favorite groups and releases.'],
    ['Synthwave Cafe', '🌆', 'Retro synths, outrun and late night vibes.']
  ],
  entertainment: [
    ['Anime Hub', '🌸', 'Seasonal anime discussion, recommendations and watch parties.'],
    ['Movie Night', '🎬', 'Weekly watch parties and film discussion.'],
    ['Marvel', '🦸', 'Everything Marvel: movies, comics, games and theories.'],
    ['DC Universe', '🦇', 'DC comics, movies and animated series fans.'],
    ['Star Wars', '⚔️', 'The galaxy far, far away. Lore, games and collectibles.'],
    ['Netflix', '📺', 'Talk about the latest shows and hidden gems.'],
    ['Cinema Lounge', '🍿', 'Film lovers chatting about new releases and classics.'],
    ['Arcane', '💜', 'A fan community for Arcane and League of Legends.']
  ],
  scitech: [
    ['NASA', '🚀', 'Space news, missions and astrophotography.'],
    ['SpaceX', '🛰️', 'Rocket launches, Starship updates and spaceflight talk.'],
    ['Linux Users', '🐧', 'Distros, support and open-source software.'],
    ['Python', '🐍', 'Python developers helping each other learn and build.'],
    ['Rust Lang', '🦀', 'A friendly place for Rust programmers and learners.'],
    ['Arduino', '🔌', 'Electronics, microcontrollers and maker projects.'],
    ['AI Research', '🤖', 'Machine learning papers, models and discussion.'],
    ['Astronomy', '🔭', 'Telescopes, star maps and astrophotography.']
  ],
  education: [
    ['Khan Academy', '📚', 'Study groups and homework help for every subject.'],
    ['Brilliant', '💡', 'Interactive math and science learners community.'],
    ['Duolingo', '🦉', 'Language learners sharing streaks and tips.'],
    ['Codecademy', '💻', 'Learn to code together with weekly challenges.'],
    ['MIT OpenCourseWare', '🎓', 'Free course discussions and study notes.'],
    ['Wolfram', '🧮', 'Math and computational thinking community.'],
    ['Studocu', '📝', 'Share notes and study guides with students.'],
    ['Physics Hub', '⚛️', 'Physics problems, demos and study sessions.']
  ],
  student: [
    ['Study Hall', '📖', 'Quiet study sessions with focus timers and accountability.'],
    ['Homework Help', '✏️', 'Get help from students in every subject.'],
    ['College Life', '🏫', 'Dorm life, classes, clubs and advice.'],
    ['STEM Students', '🔬', 'Science, tech, engineering and math students.'],
    ['Art School', '🎨', 'Critique, resources and portfolio help for artists.'],
    ['Music Students', '🎼', 'Theory, practice rooms and recital chat.'],
    ['Coding Club', '💻', 'Student developers building projects together.'],
    ['Exam Prep', '📝', 'Study plans, past papers and revision groups.']
  ]
};
const HUB_APPS = [
  ['merge', 'Merge & Sim Games', [
    ['Magic Garden', '🌱', 'Merge plants, grow your magical garden and relax.'],
    ['Farm Merge Valley', '🚜', 'Run your own farm with friends.'],
    ['Merge Mansion', '🏚️', 'Solve the mystery of the Mansion.']
  ]],
  ['action', 'Action Games', [
    ['Zombie Slayer', '🧟', 'Fast-paced zombie survival with friends.'],
    ['Vampire Survivors', '🧛', 'Bullet heaven roguelite chaos.'],
    ['Space Invaders', '👾', 'Classic arcade action, remade.']
  ]],
  ['bots', 'Bot Games', [
    ['Pokétwo', '🔮', 'Catch, train and collect Pokémon with your server.'],
    ['Gartic Phone', '📞', 'The telephone game with drawing.'],
    ['Trivia Bot', '🧠', 'Hundreds of trivia categories for game night.']
  ]],
  ['tools', 'Moderation and Tools', [
    ['Solar', '☀️', 'All-in-one moderation, logging and utility toolkit.'],
    ['AutoMod Pro', '🛡️', 'Keep your server safe from spam and raids.'],
    ['Pollmaster', '📊', 'Create polls with live results.']
  ]],
  ['social', 'Social', [
    ['Study Buddy', '📚', 'Find a study partner and track sessions together.'],
    ['Movie Club', '🎬', 'Plan watch parties and vote on movies.'],
    ['Chess Cafe', '♟️', 'Daily puzzles and rated games.']
  ]],
  ['util', 'Utilities', [
    ['Reminders', '⏰', 'Never miss a thing with slash-command reminders.'],
    ['Color Roles', '🎨', 'Let members pick their own role colors.'],
    ['Server Stats', '📈', 'Live member and message counters.']
  ]]
];
const HUB_APP_FEATURED = [
  ['Magic Garden', '🌱', 'Merge plants, grow your magical garden and relax with friends.', '1.2M users'],
  ['Solar', '☀️', 'All-in-one moderation, logging, welcome and utility toolkit.', '8.4M users'],
  ['Pokétwo', '🔮', 'Catch, train and collect Pokémon right inside your server.', '2.9M users']
];

/* ---------- Hub shell ---------- */
function hubSideHtml(active) {
  const pendingIn = state.pending.filter((p) => p.dir === 'in').length;
  const b = (k, icon, label, badge, on) => `<button type="button" class="shop-side-btn${on ? ' on' : ''}" data-hub-side="${k}">${icon}<span style="flex:1">${label}</span>${badge || ''}</button>`;
  const newTag = '<span class="hub-new">NEW</span>';
  return `<div class="shop-side hub-side" aria-label="Hub menu">
    ${b('friends', I.friends, 'Friends', pendingIn ? `<span class="badge">${pendingIn}</span>` : '', active === 'friends')}
    ${b('requests', I.mail, 'Message Requests', '', false)}
    ${b('nitro', I.rocket, 'Nitro', newTag, active === 'nitro')}
    ${b('shop', I.gift, 'Shop', '', active === 'shop')}
    ${b('quests', I.star, 'Quests', newTag, active === 'quests')}
  </div>`;
}
function hubPageTitle() {
  const map = { nitro: [I.rocket, 'Nitro'], quests: [I.star, 'Quests'], discover: [I.compass, 'Discover'] };
  return map[hubUI.page] || [I.compass, 'Discover'];
}
function openHub(page = 'nitro', sub) {
  closePopouts(); closeMenus(); hideTip();
  if (settingsEl) closeSettings();
  if (shopEl) closeShop();
  if (stEl) closeProfileStudio();
  hubUI.page = page;
  if (page === 'discover') hubUI.discoverTab = sub === 'apps' ? 'apps' : 'servers';
  if (!hubEl) {
    hubEl = document.createElement('div');
    hubEl.className = 'shop-view hub-view';
    hubEl.setAttribute('role', 'dialog');
    hubEl.setAttribute('aria-label', page === 'nitro' ? 'Nitro' : page === 'quests' ? 'Quests' : 'Discover');
    document.getElementById('layers').appendChild(hubEl);
    hubEl.addEventListener('click', onHubClick);
    hubEl.addEventListener('input', onHubInput);
    hubEl.addEventListener('change', onHubInput);
  }
  renderHub(true);
}
function closeHub() {
  if (!hubEl) return false;
  if (hubUI.dragBound) { /* nothing */ }
  hubEl.remove(); hubEl = null;
  if (document.body.classList.contains('hub-gift-open')) document.body.classList.remove('hub-gift-open');
  renderAll();
  return true;
}
function renderHub(resetScroll) {
  if (!hubEl) return;
  const prev = hubEl.querySelector('#hubScroll');
  const top = resetScroll || !prev ? 0 : prev.scrollTop;
  const [ic, name] = hubPageTitle();
  hubEl.innerHTML = `<div class="shop-tb">
      <div class="stb-title">${ic}<span>${name}</span></div>
      <div class="stb-right">
        <button class="shop-tb-btn" type="button" data-hub-act="inbox" aria-label="Inbox" data-tip="Inbox">${I.inbox}</button>
        <button class="shop-tb-btn" type="button" data-hub-act="help" aria-label="Help" data-tip="Help">${I.help}</button>
        <button class="shop-tb-btn" type="button" data-hub-act="close" aria-label="Close" data-tip="Close">${I.x}</button>
      </div>
    </div>
    <div class="shop-shell">
      ${hubSideHtml(hubUI.page)}
      <div class="shop-main hub-main">
        ${hubUI.page === 'nitro' ? hubNitroHtml() : hubUI.page === 'quests' ? hubQuestsHtml() : hubDiscoverHtml()}
      </div>
    </div>`;
  const sc = hubEl.querySelector('#hubScroll');
  if (sc) sc.scrollTop = top;
  document.title = name + ' — ' + state.config.meta.appName;
}

function onHubClick(ev) {
  const t = ev.target;
  const act = t.closest('[data-hub-act]');
  if (act) {
    const a = act.dataset.hubAct;
    if (a === 'close') closeHub();
    else if (a === 'inbox') { closeHub(); const b = document.querySelector('.titlebar [data-act=inbox]'); if (b) openInbox(b); }
    else if (a === 'help') toast('Hub help: these screens are a fan-made preview of Discord features. Nothing costs money or Orbs.', '❓');
    return;
  }
  const side = t.closest('[data-hub-side]');
  if (side) {
    const k = side.dataset.hubSide;
    if (k === 'friends') { closeHub(); go({ kind: 'home' }); }
    else if (k === 'shop') { closeHub(); openShop(); }
    else if (k === 'requests') toast('Message requests are empty. Nobody new has messaged you.', '📨');
    else { hubUI.page = k; hubUI.orbsOpen = false; renderHub(true); }
    return;
  }
  if (hubUI.page === 'nitro') return onNitroClick(ev);
  if (hubUI.page === 'quests') return onQuestsClick(ev);
  return onDiscoverClick(ev);
}
function onHubInput(ev) {
  const t = ev.target;
  if (t.id === 'hubSearch' && hubUI.page === 'discover') { hubUI.discoverQ = t.value; renderHub(); const i = hubEl.querySelector('#hubSearch'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  if (t.id === 'hubAppSearch' && hubUI.page === 'discover') { hubUI.appsQ = t.value; renderHub(); const i = hubEl.querySelector('#hubAppSearch'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
}

/* ---------- Nitro ---------- */
function hubNitroHtml() {
  const tabs = [['home', 'Home'], ['new', "What's New"], ['best', 'Best of Nitro'], ['plans', 'Plans'], ['compare', 'Compare']];
  const yearly = hubUI.nitroYearly;
  return `<div class="hub-tabs">
      ${tabs.map(([k, l]) => `<button type="button" class="hub-tab${hubUI.nitroTab === k ? ' on' : ''}" data-nitro-tab="${k}">${l}</button>`).join('')}
      <span class="grow"></span>
      <button class="hub-heart" type="button" data-hub-act="help" aria-label="Favorites" data-tip="Favorites">${SHOP_HEART}</button>
      <button class="hub-gift-btn" type="button" data-nitro-gift>${I.gift} Gift Nitro</button>
    </div>
    <div class="hub-scroll" id="hubScroll">
      ${hubUI.nitroTab === 'new' ? hubNitroWhatsNewHtml() : hubUI.nitroTab === 'best' ? hubNitroBestHtml() : hubNitroHomeHtml(yearly)}
    </div>`;
}
function hubNitroWhatsNewHtml() {
  return `<h2 class="hub-h1">What's New with Nitro</h2>
    <p class="hub-lead">Fresh perks, new collectibles and more ways to make your profile yours.</p>
    <div class="hub-news-grid">
      <article class="hub-news-card n1"><span class="hn-emoji">🎁</span><h3>Give the gift of Nitro</h3><p>Send 1 month, 3 months or a full year of Nitro to a friend. They get the perks, you get the Gifting Badge.</p><button class="btn sm" type="button" data-nitro-gift>Gift Nitro</button></article>
      <article class="hub-news-card n2"><span class="hn-emoji">🖼️</span><h3>Profile frames &amp; effects</h3><p>Wrap your profile in animated frames, effects and nameplates. New drops arrive in the Shop every week.</p><button class="btn sm grey" type="button" data-nitro-open-shop>Open Shop</button></article>
      <article class="hub-news-card n3"><span class="hn-emoji">🔮</span><h3>Introducing Discord Orbs</h3><p>Earn Orbs by completing Quests, then spend them on exclusive collectibles in the Orbs Shop.</p><button class="btn sm grey" type="button" data-nitro-open-quests>Go to Quests</button></article>
    </div>`;
}
function hubNitroBestHtml() {
  const picks = ['pfx:pfe_aurora_dreams', 'frame:pf_sakura_spring', 'np:vid_aurora', 'deco:img_cat_ears', 'frame:neon', 'deco:img_angel', 'np:n_2035', 'pfx:pfe_aurora_dreams'];
  const items = picks.map((id) => shopCatalog().find((x) => x.id === id)).filter(Boolean);
  return `<h2 class="hub-h1">Best of Nitro</h2><p class="hub-lead">The most-loved collectibles from the Shop. Free to try in this demo.</p>
    <div class="shop-cards nitro-best">${items.map(shopCardHtml).join('')}</div>`;
}
function hubNitroHomeHtml(yearly) {
  const scroll = (k) => `data-nitro-tab="${k}"`;
  return `<section class="nitro-hero">
      <div class="nh-copy"><span class="nh-kicker">NITRO</span><h2>Give the gift of Nitro</h2><p>Make someone's day with a gift subscription. They get animated avatars, profile themes, bigger uploads, 2 Server Boosts and more.</p>
        <div class="nh-acts"><button class="btn" type="button" data-nitro-gift>${I.gift} Gift Nitro</button><button class="btn grey" type="button" ${scroll('compare')}>Compare plans</button></div></div>
      <div class="nh-art"><span class="nh-orb o1">🔮</span><span class="nh-orb o2">🎁</span><span class="nh-orb o3">💎</span><span class="nh-shine"></span></div>
    </section>
    <section class="nitro-section" id="nitroPlans">
      <div class="nitro-plans-head"><div><span class="nh-kicker">CHOOSE YOUR PLAN</span><h2>Pick the Nitro that fits you</h2></div>
        <div class="nitro-billtoggle"><button type="button" class="${!yearly ? 'on' : ''}" data-nitro-bill="monthly">Monthly</button><button type="button" class="${yearly ? 'on' : ''}" data-nitro-bill="yearly">Yearly <span>Save 16%</span></button></div></div>
      <div class="nitro-plan-grid">
        <article class="nitro-plan basic"><header><span class="np-badge">Basic</span><h3>Nitro Basic</h3><p>For showing off your style with a few extra perks.</p></header>
          <div class="np-price"><b>${yearly ? '$29.99' : '$2.99'}</b><span>${yearly ? 'per year' : 'per month'}</span></div>
          <ul><li>${I.check} Profile theme</li><li>${I.check} Custom emoji everywhere</li><li>${I.check} Avatar decorations &amp; nameplates</li><li>${I.check} Bigger file uploads</li><li>${I.check} Custom app icons</li></ul>
          <button class="btn grey full" type="button" data-nitro-sub="Nitro Basic">Subscribe</button></article>
        <article class="nitro-plan fullplan"><header><span class="np-badge np-nitro">Nitro</span><h3>Nitro</h3><p>The full experience with every way to stand out.</p></header>
          <div class="np-price"><b>${yearly ? '$99.99' : '$9.99'}</b><span>${yearly ? 'per year' : 'per month'}</span></div>
          <ul><li>${I.check} Everything in Nitro Basic</li><li>${I.check} 2 Server Boosts included</li><li>${I.check} Animated avatar &amp; profile banner</li><li>${I.check} Profile effects, frames &amp; name styles</li><li>${I.check} HD streaming &amp; 500 MB uploads</li><li>${I.check} Access to all Nitro collectibles</li></ul>
          <button class="btn full st-nitro-cta2" type="button" data-nitro-sub="Nitro">Subscribe</button></article>
      </div>
    </section>
    <section class="nitro-section" id="nitroCompare">
      <h2 class="hub-h1">Compare plans</h2>
      <div class="nitro-table-wrap"><table class="nitro-table"><thead><tr><th>Perks</th><th>Basic</th><th>Nitro</th></tr></thead><tbody>
        ${[['Profile theme', 1, 1], ['Avatar decorations & nameplates', 1, 1], ['Custom emoji everywhere', 1, 1], ['Bigger uploads', '50 MB', '500 MB'], ['Animated avatar & banner', '', 1], ['Profile effects & frames', '', 1], ['Server Boosts included', '', '2'], ['HD streaming', '', 1]].map(([n, a, b]) => `<tr><td>${n}</td><td>${a === 1 ? '✓' : (a || '—')}</td><td class="${b === 1 ? 'yes' : ''}">${b === 1 ? '✓' : (b || '—')}</td></tr>`).join('')}
      </tbody></table></div>
    </section>
    <section class="nitro-section nitro-gift-sec">
      <div class="nitro-gift-copy"><h2>Give the gift of Nitro</h2><p>Nitro makes a great gift for friends, servers and communities. Pick a length, add a note and send it their way.</p><button class="btn" type="button" data-nitro-gift>Send a Gift</button></div>
      <div class="nitro-gift-cards">${[['1 Month', '$4.99', '🎁'], ['3 Months', '$13.99', '💝'], ['1 Year', '$49.99', '💎']].map(([l, p, e]) => `<button type="button" class="nitro-gift-card" data-nitro-gift><span class="emoji">${e}</span><b>${l}</b><small>${p}</small></button>`).join('')}</div>
    </section>
    <p class="hub-fineprint">Nitro is shown for demonstration only. ChudCord never asks for payment, and no purchase is ever made.</p>`;
}
function onNitroClick(ev) {
  const t = ev.target;
  const tab = t.closest('[data-nitro-tab]');
  if (tab) {
    const k = tab.dataset.nitroTab;
    hubUI.nitroTab = ['home', 'new', 'best'].includes(k) ? k : 'home';
    renderHub(true);
    if (!['home', 'new', 'best'].includes(k)) {
      const sec = hubEl.querySelector(k === 'plans' ? '#nitroPlans' : '#nitroCompare');
      if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    return;
  }
  const bill = t.closest('[data-nitro-bill]');
  if (bill) { hubUI.nitroYearly = bill.dataset.nitroBill === 'yearly'; renderHub(); return; }
  if (t.closest('[data-nitro-gift]')) { openGiftNitroModal(); return; }
  if (t.closest('[data-nitro-open-shop]')) { closeHub(); openShop(); return; }
  if (t.closest('[data-nitro-open-quests]')) { hubUI.page = 'quests'; renderHub(true); return; }
  const sub = t.closest('[data-nitro-sub]');
  if (sub) { toast(sub.dataset.nitroSub + ' is a demo plan. Nothing was charged.', '🚀'); return; }
}
function openGiftNitroModal() {
  let months = '1 Month';
  const layer = openModal({
    title: 'Gift Nitro', sub: 'Give the gift of Nitro to a friend. This is a demo: nothing is charged and no gift is sent.',
    body: `<div class="gift-pick">${[['1 Month', '$4.99', '🎁'], ['3 Months', '$13.99', '💝'], ['1 Year', '$49.99', '💎']].map(([l, p, e], i) => `<button type="button" class="gift-opt${i === 0 ? ' on' : ''}" data-gift-months="${l}"><span class="emoji">${e}</span><b>${l}</b><small>${p}</small></button>`).join('')}</div>
      <div class="field" style="margin-top:12px"><label for="giftMsg">Message (optional)</label><textarea class="input" id="giftMsg" rows="2" maxlength="120" placeholder="Enjoy Nitro! 🎁"></textarea></div>`,
    foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn" type="button" id="giftSend">Send Gift</button>`,
    onMount(l) {
      l.addEventListener('click', (ev) => { const o = ev.target.closest('[data-gift-months]'); if (o) { months = o.dataset.giftMonths; l.querySelectorAll('.gift-opt').forEach((x) => x.classList.toggle('on', x === o)); } });
      l.querySelector('#giftSend').addEventListener('click', () => { stData().giftingSent = (stData().giftingSent || 0) + 1; stSave(); closeModal(l); if (typeof settingsEl !== 'undefined' && settingsEl) drawSettings(); toast('Nitro gift preview sent! (Demo only — no payment was made.)', '🎁'); });
    }
  });
  layer.classList.add('st-modal-layer');
  return layer;
}

/* ---------- Quests ---------- */
function hubQuestsHtml() {
  const qs = questState();
  const claimed = qs.accepted.length;
  const tabs = `<div class="hub-tabs">
      <button type="button" class="hub-tab${hubUI.questsTab === 'all' ? ' on' : ''}" data-quest-tab="all">All Quests</button>
      <button type="button" class="hub-tab${hubUI.questsTab === 'claimed' ? ' on' : ''}" data-quest-tab="claimed">Claimed Quests (${claimed})</button>
      <span class="grow"></span>
      <button type="button" class="quest-orbs${hubUI.orbsOpen ? ' on' : ''}" data-hub-orbs aria-label="Orbs balance" data-tip="Orbs">${SHOP_ORB}<span>${HUB_DISCORD_ORBS}</span></button>
    </div>`;
  if (hubUI.questsTab === 'claimed') {
    const done = HUB_QUESTS.filter((q) => qs.accepted.includes(q.id));
    return `${tabs}<div class="hub-scroll" id="hubScroll">${done.length ? `<h2 class="quest-h">Claimed Quests</h2><div class="quest-grid">${done.map((q) => hubQuestCard(q, true)).join('')}</div>` : `
      <div class="quest-empty"><div class="quest-empty-art"><span class="qe-orb">${SHOP_ORB}</span><span class="qe-spark s1">✦</span><span class="qe-spark s2">✦</span></div>
      <h2>You haven't completed any Quests yet!</h2><p>Accept a Quest and play games to earn Orbs for the Shop.</p><button class="btn" type="button" data-quest-tab="all">See all Quests</button></div>`}
      ${hubOrbsDrawerHtml()}</div>`;
  }
  return `${tabs}<div class="hub-scroll" id="hubScroll">
      <div class="quest-head"><h2 class="quest-h">Available Quests</h2><span class="grow"></span>
        <label class="quest-sort">Sort by <select id="questSort" aria-label="Sort quests"><option value="suggested"${hubUI.questSort === 'suggested' ? ' selected' : ''}>Suggested</option><option value="ending"${hubUI.questSort === 'ending' ? ' selected' : ''}>Ending Soon</option><option value="reward"${hubUI.questSort === 'reward' ? ' selected' : ''}>Biggest Reward</option></select></label>
        <button class="quest-filter" type="button" data-hub-act="help">Filters ${I.menu}</button></div>
      <div class="quest-grid">${sortedQuests().map((q) => hubQuestCard(q, false)).join('')}</div>
      <p class="hub-fineprint">Quests are a fan-made preview. Accepting one only marks it as accepted in this browser.</p>
      ${hubOrbsDrawerHtml()}
    </div>`;
}
function sortedQuests() {
  const list = HUB_QUESTS.slice();
  if (hubUI.questSort === 'reward') list.sort((a, b) => b.orbs - a.orbs);
  else if (hubUI.questSort === 'ending') {
    const day = (q) => { const p = String(q.ends || '').split('/').map(Number); return (p[0] || 0) * 31 + (p[1] || 0); };
    list.sort((a, b) => day(a) - day(b));
  }
  return list;
}
function hubQuestCard(q, claimedView) {
  const qs = questState();
  const accepted = qs.accepted.includes(q.id);
  return `<article class="quest-card${accepted ? ' accepted' : ''}">
    <div class="quest-art" style="--q1:${q.c1};--q2:${q.c2}"><span class="quest-emoji">${q.emoji}</span><span class="quest-game">${esc(q.name)}</span><span class="quest-ends">Ends ${esc(q.ends)}</span><span class="quest-orb-mark">${SHOP_ORB}</span></div>
    <div class="quest-body">
      <div class="quest-pub"><span class="quest-pub-ic">${q.emoji}</span><span class="quest-pub-name">${esc(q.pub)}</span></div>
      <div class="quest-reward"><span class="quest-reward-ic">${SHOP_ORB}</span><div><b>${q.orbs.toLocaleString('en-US')} Orbs</b>${q.bonus ? `<small>Unlock ${esc(q.bonus)} bonus</small>` : '<small>Quest reward</small>'}</div><span class="quest-reward-deco" title="Bonus collectible">🎨</span></div>
      <h3 class="quest-title">${esc(q.title)}</h3>
      <p class="quest-desc">${esc(q.desc)}</p>
      <div class="quest-foot"><button type="button" class="quest-accept${accepted ? ' on' : ''}" data-quest-accept="${esc(q.id)}" ${accepted ? 'disabled' : ''}>${accepted ? (claimedView ? 'Completed' : 'Quest Accepted ✓') : 'Accept Quest'}</button><button type="button" class="quest-play" data-quest-play="${esc(q.id)}">${esc(q.action)}</button></div>
    </div>
  </article>`;
}
function hubOrbsDrawerHtml() {
  if (!hubUI.orbsOpen) return '';
  return `<aside class="orbs-drawer" aria-label="Orbs">
    <div class="orbs-dr-head"><b>Orbs</b><button class="ico-btn" type="button" data-hub-orbs aria-label="Close Orbs">${I.x}</button></div>
    <div class="orbs-balance"><span class="orbs-big">${SHOP_ORB}</span><b>${HUB_DISCORD_ORBS}</b></div>
    <div class="orbs-chal"><b>Active Challenges</b><span class="orbs-x">Unlock 1.2x</span></div>
    <button type="button" class="orbs-row" data-orbs-go="shop">${SHOP_ORB}<span>Buy a Shop Item</span><small>Earn 2000 Orbs</small>${I.chevRight}</button>
    <button type="button" class="orbs-row" data-orbs-go="quests">${SHOP_ORB}<span>Play a Game</span><small>Earn 100 Orbs</small>${I.chevRight}</button>
    <button type="button" class="btn full orbs-shop-btn" data-orbs-go="shop">Shop</button>
    <div class="orbs-foot"><span>0 Orbs redeemed all time</span><a data-hub-act="help">Need help?</a></div>
  </aside>`;
}
function onQuestsClick(ev) {
  const t = ev.target;
  if (t.closest('[data-hub-orbs]')) { hubUI.orbsOpen = !hubUI.orbsOpen; renderHub(); return; }
  const tab = t.closest('[data-quest-tab]');
  if (tab) { hubUI.questsTab = tab.dataset.questTab; renderHub(true); return; }
  const acc = t.closest('[data-quest-accept]');
  if (acc) {
    const id = acc.dataset.questAccept, qs = questState();
    if (!qs.accepted.includes(id)) { qs.accepted.push(id); questSave(); const q = HUB_QUESTS.find((x) => x.id === id); toast('Quest accepted: ' + (q ? q.name : 'Quest') + '. It now shows in Claimed Quests.', '⭐'); }
    renderHub();
    return;
  }
  const play = t.closest('[data-quest-play]');
  if (play) {
    const q = HUB_QUESTS.find((x) => x.id === play.dataset.questPlay);
    toast((q ? q.action + ' — ' + q.name : 'Play') + ' is a demo action. Nothing was installed or opened.', '🎮');
    return;
  }
  const go = t.closest('[data-orbs-go]');
  if (go) {
    if (go.dataset.orbsGo === 'shop') { closeHub(); openShop('orbs'); }
    else { hubUI.orbsOpen = false; hubUI.questsTab = 'all'; renderHub(true); }
  }
}
function onQuestSort(ev) { if (ev.target && ev.target.id === 'questSort') { hubUI.questSort = ev.target.value; renderHub(); } }
document.addEventListener('change', onQuestSort);

/* ---------- Discover (servers + apps) ---------- */
function stHash(str) { let h = 0; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
function hubServerCard(s, i) {
  const [name, emoji, desc] = s;
  const h = Math.abs(stHash(name)) % 100000;
  const members = 1200 + (h % 98000);
  const online = Math.round(members * (0.08 + ((h >> 5) % 30) / 100));
  const joined = hubUI.joined.has(name);
  const g = `linear-gradient(${110 + (h % 80)}deg,hsl(${h % 360} 55% 28%),hsl(${(h + 70) % 360} 60% 16%))`;
  return `<article class="disc-card"><div class="disc-banner" style="background:${g}"><span class="disc-b-emoji">${emoji}</span><span class="disc-b-brand">${esc(name)}</span></div>
    <div class="disc-body"><div class="disc-ic">${emoji}</div><div class="disc-title"><b>${esc(name)}</b><span class="disc-verified">${I.verified || I.check}</span></div>
      <p class="disc-desc">${esc(desc)}</p>
      <div class="disc-meta"><span class="disc-dot"></span>${online.toLocaleString('en-US')} Online<span class="disc-dot"></span>${members.toLocaleString('en-US')} Members</div>
      <button type="button" class="btn sm disc-join${joined ? ' joined' : ''}" data-disc-join="${esc(name)}">${joined ? 'Joined ✓' : 'Join'}</button></div></article>`;
}
function hubDiscoverHtml() {
  if (hubUI.discoverTab === 'apps') return hubAppsHtml();
  const cat = HUB_DISC_CATS.find((c) => c[0] === hubUI.discoverCat) || HUB_DISC_CATS[0];
  const q = (hubUI.discoverQ || '').trim().toLowerCase();
  const list = (HUB_SERVERS[cat[0]] || []).filter((s) => !q || s[0].toLowerCase().includes(q) || s[2].toLowerCase().includes(q));
  return `<div class="hub-tabs disc-tabs">
      <button type="button" class="hub-tab${hubUI.discoverTab === 'servers' ? ' on' : ''}" data-disc-tab="servers">Servers</button>
      <button type="button" class="hub-tab${hubUI.discoverTab === 'apps' ? ' on' : ''}" data-disc-tab="apps">Apps</button>
      <span class="grow"></span>
      <label class="shop-search hub-search">${I.search}<input id="hubSearch" type="text" placeholder="Search servers" value="${esc(hubUI.discoverQ || '')}" aria-label="Search servers" autocomplete="off"></label>
    </div>
    <div class="hub-scroll" id="hubScroll">
      <div class="disc-cats">${HUB_DISC_CATS.map(([k, l, e]) => `<button type="button" class="disc-cat${cat[0] === k ? ' on' : ''}" data-disc-cat="${k}"><span class="emoji">${e}</span>${l}</button>`).join('')}</div>
      <section class="disc-hero"><span class="disc-hero-kicker">${esc(cat[1])}</span><h2>${esc(cat[1])}</h2><p>${esc(cat[3])}</p><div class="disc-hero-chips"><span>${esc(cat[4])}</span></div></section>
      <h3 class="disc-pop-h">Popular ${esc(cat[1])} Servers</h3>
      <div class="disc-grid">${list.map(hubServerCard).join('') || `<div class="disc-empty">No servers match “${esc(q)}”. Try another search.</div>`}</div>
      <button type="button" class="btn grey disc-more" data-hub-act="help">Load More Servers</button>
      <p class="hub-fineprint">Discover servers are sample cards for this demo. They are not real servers and joining is a preview.</p>
    </div>`;
}
function hubAppsHtml() {
  const cats = [['featured', 'Featured'], ['games', 'Games'], ['entertainment', 'Entertainment'], ['tools', 'Moderation and Tools'], ['social', 'Social'], ['util', 'Utilities']];
  const q = (hubUI.appsQ || '').trim().toLowerCase();
  let body = '';
  if (hubUI.appsCat === 'featured') {
    body = `<section class="app-feat-hero"><div><span class="disc-hero-kicker">APP DIRECTORY</span><h2>Apps for your server</h2><p>Find games, bots and tools to make your server more fun.</p></div><div class="app-feat-arts"><span>🌱</span><span>☀️</span><span>🔮</span></div></section>
      <div class="app-feat-grid">${HUB_APP_FEATURED.map(([n, e, d, u]) => `<article class="app-card"><div class="app-art"><span class="emoji">${e}</span></div><div class="app-info"><b>${esc(n)}</b><p>${esc(d)}</p><small>${esc(u)}</small><button type="button" class="btn sm" data-app-add="${esc(n)}">Add to Server</button></div></article>`).join('')}</div>`;
  } else {
    body = `<h2 class="hub-h1">${esc((cats.find((c) => c[0] === hubUI.appsCat) || cats[1])[1])}</h2>`;
  }
  const sections = HUB_APPS.map(([k, title, apps]) => {
    const filtered = apps.filter((a) => !q || a[0].toLowerCase().includes(q) || a[2].toLowerCase().includes(q));
    if (!filtered.length) return '';
    if (hubUI.appsCat !== 'featured' && k !== hubUI.appsCat) return '';
    return `<h3 class="app-sec-h">${esc(title)}</h3><div class="app-grid">${filtered.map(([n, e, d]) => `<article class="app-card"><div class="app-art"><span class="emoji">${e}</span></div><div class="app-info"><b>${esc(n)}</b><p>${esc(d)}</p><button type="button" class="btn sm" data-app-add="${esc(n)}">Add to Server</button></div></article>`).join('')}</div>`;
  }).join('');
  return `<div class="hub-tabs disc-tabs">
      <button type="button" class="hub-tab" data-disc-tab="servers">Servers</button>
      <button type="button" class="hub-tab on" data-disc-tab="apps">Apps</button>
      <span class="grow"></span>
      <label class="shop-search hub-search">${I.search}<input id="hubAppSearch" type="text" placeholder="Search apps" value="${esc(hubUI.appsQ || '')}" aria-label="Search apps" autocomplete="off"></label>
    </div>
    <div class="hub-scroll" id="hubScroll">
      <div class="disc-cats app-cats">${cats.map(([k, l]) => `<button type="button" class="disc-cat${hubUI.appsCat === k ? ' on' : ''}" data-apps-cat="${k}">${l}</button>`).join('')}</div>
      ${body}${sections}
      <p class="hub-fineprint">Apps are sample cards for this demo. Adding one does not install anything.</p>
    </div>`;
}
function onDiscoverClick(ev) {
  const t = ev.target;
  const tab = t.closest('[data-disc-tab]');
  if (tab) { hubUI.discoverTab = tab.dataset.discTab; hubUI.discoverQ = ''; renderHub(true); return; }
  const cat = t.closest('[data-disc-cat]');
  if (cat) { hubUI.discoverCat = cat.dataset.discCat; renderHub(true); return; }
  const acat = t.closest('[data-apps-cat]');
  if (acat) { hubUI.appsCat = acat.dataset.appsCat; renderHub(true); return; }
  const join = t.closest('[data-disc-join]');
  if (join) {
    const n = join.dataset.discJoin;
    if (hubUI.joined.has(n)) hubUI.joined.delete(n); else hubUI.joined.add(n);
    renderHub();
    toast(hubUI.joined.has(n) ? 'Joined ' + n + ' (demo preview).' : 'Left ' + n + ' (demo preview).', '🧭');
    return;
  }
  const add = t.closest('[data-app-add]');
  if (add) { toast(add.dataset.appAdd + ' is a demo app. Nothing was added to a server.', '🧩'); return; }
}

/* ---------- Composer App Launcher (video: Recents / Promoted / Puzzle Games) ---------- */
const HUB_LAUNCHER = {
  recents: [['Discord', '🎮', '#5865f2'], ['Wordle', '🟩', '#538d4e']],
  promoted: [['Wordle', '🟩', '#538d4e'], ['Magic Garden', '🌱', '#2f7d4f'], ['Farm Merge Valley', '🚜', '#8a5a2b'], ['YouTube', '▶️', '#ff0000']],
  puzzle: [['Daily Word Wheel', '🎡', '#6d28d9']]
};
function openAppLauncher(anchor) {
  const el = openPopout(`<div class="app-launch">
      <label class="al-search">${I.search}<input id="alSearch" type="text" placeholder="Search Apps &amp; Commands" aria-label="Search apps and commands" autocomplete="off"></label>
      <div class="al-body" id="alBody">${appLauncherListHtml('')}</div>
      <button class="al-more" type="button" id="alMore">Discover More Apps ${I.chevRight}</button>
    </div>`, anchor, 'top-end', { key: 'app-launcher', cls: 'app-launch-pop', gap: 10, onClose: () => {} });
  const input = el.querySelector('#alSearch');
  const body = el.querySelector('#alBody');
  if (input) {
    input.addEventListener('input', () => { body.innerHTML = appLauncherListHtml(input.value); });
    input.addEventListener('click', (ev) => ev.stopPropagation());
  }
  el.addEventListener('click', (ev) => {
    const it = ev.target.closest('[data-al]');
    if (it) { const [sec, idx] = it.dataset.al.split(':'); const row = HUB_LAUNCHER[sec] && HUB_LAUNCHER[sec][Number(idx)]; closePopouts(); toast((row ? row[0] : 'App') + ' launched! (Demo preview — no app was opened.)', row ? row[1] : '🧩'); return; }
    if (ev.target.closest('#alMore')) { closePopouts(); openHub('discover', 'apps'); }
  });
  setTimeout(() => { try { input && input.focus({ preventScroll: true }); } catch { /* ignore */ } }, 30);
}
function appLauncherListHtml(q) {
  q = String(q || '').trim().toLowerCase();
  const secHtml = (title, key) => {
    const rows = HUB_LAUNCHER[key].map((r, i) => ({ r, i })).filter(({ r }) => !q || r[0].toLowerCase().includes(q));
    if (!rows.length) return '';
    return `<div class="al-sec"><div class="al-h">${title}</div>${rows.map(({ r, i }) => `<button type="button" class="al-item" data-al="${key}:${i}"><span class="al-ic" style="--alc:${r[2]}">${r[1]}</span><span>${esc(r[0])}</span>${I.chevRight}</button>`).join('')}</div>`;
  };
  return secHtml('Recents', 'recents') + secHtml('Promoted', 'promoted') + secHtml('Puzzle Games', 'puzzle') || '<div class="al-empty">No apps or commands match that search.</div>';
}
