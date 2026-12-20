'use strict';
/* ============================================================================
   Shop — its own full-screen view (not part of User Settings).
   Open it from the "Shop" row in the Direct Messages sidebar.
   Tabs: Featured, Browse (with filters), Orbs Shop and Game Shops.
   Everything is free in this demo: clicking an item equips it.
   ========================================================================== */
let shopEl = null;
let shopCache = null;
const shopUI = { tab: 'featured', q: '', types: new Set(), colors: new Set(), themes: new Set(), sort: 'recent', hideFilters: false };
const SHOP_ORBS = 30220;
const SHOP_ORB = `<svg class="orb-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 6.5 16.5 12 12 17.5 7.5 12Z" fill="currentColor"/></svg>`;
const SHOP_HEART = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-9.2-8.6C1.2 8.3 3.2 5 6.6 5c2 0 3.6 1 4.4 2.4h2C13.8 6 15.4 5 17.4 5c3.4 0 5.4 3.3 3.8 6.4C19 15.6 12 20 12 20Z"/></svg>`;
const SHOP_HOME_IC = sv('<path d="M3 11 12 3l9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>');
const SHOP_TYPES = [
  ['decorations', 'Avatar Decorations'], ['nameplates', 'Nameplates'], ['profilefx', 'Profile Effects'], ['effects', 'Name Styles'], ['frames', 'Profile Frames'], ['bundles', 'Bundles'],
];
const SHOP_COLORS = [
  ['purple', '#9b6dff', 'Purple'], ['blue', '#3b82f6', 'Blue'], ['green', '#23a55a', 'Green'], ['brown', '#a0522d', 'Brown'],
  ['yellow', '#f0b232', 'Yellow'], ['orange', '#f0743e', 'Orange'], ['red', '#ed4245', 'Red'], ['pink', '#eb459e', 'Pink'],
  ['white', '#f2f3f5', 'White'], ['dark', '#1e1f22', 'Dark'],
];
const SHOP_THEMES = [
  ['anime', 'Anime', '✨'], ['gaming', 'Gaming', '🎮'], ['cozy', 'Cute & Cozy', '🧸'], ['scifi', 'Sci Fi', '🚀'], ['food', 'Food & Drinks', '🍔'],
  ['fantasy', 'Fantasy', '🐉'], ['animals', 'Animals & Pets', '🐾'], ['nature', 'Nature', '🍃'], ['movies', 'Movies & TV', '🎬'], ['dark', 'Dark & Moody', '🌙'],
];
const SHOP_BUNDLES = [
  { key: 'crab', name: 'Crab Rave Bundle', desc: 'Crab decoration, Crab Beach nameplate and Crab Rave frame.', color: 'orange', themes: ['gaming', 'cozy'], items: { decoration: 'crab', nameplate: 'crab', frame: 'crab' } },
  { key: 'blossom', name: 'Blossom Bundle', desc: 'Sakura decoration, Cherry Surprise nameplate and Overgrown frame.', color: 'pink', themes: ['nature', 'cozy'], items: { decoration: 'img_sakura', nameplate: 'vid_cherry_surprise', frame: 'vines' } },
  { key: 'neon', name: 'Neon Nights Bundle', desc: 'Aurora decoration, Aurora nameplate and Neon Glow frame.', color: 'blue', themes: ['scifi', 'gaming'], items: { decoration: 'img_aurora', nameplate: 'vid_aurora', frame: 'neon' } },
  { key: 'pixel', name: 'Bonsai Arcade Bundle', desc: 'Bonsai decoration, D20 Roll nameplate, Pixel Art frame and Arcade name font.', color: 'green', themes: ['gaming', 'anime'], items: { decoration: 'img_bonsai', nameplate: 'vid_d20_roll', frame: 'pixel', nameFont: 'pixel' } },
];
const SHOP_FEATURED = ['pfx:pfe_aurora_dreams', 'deco:img_cat_ears', 'np:vid_aurora', 'frame:pf_sakura_spring', 'bundle:blossom', 'deco:img_angel', 'np:vid_cosmic_guardian', 'frame:neon', 'deco:d_a_real_fungi', 'np:n_2035', 'deco:img_ramen_bowl', 'bundle:crab', 'np:vid_starfall_tides', 'deco:img_wizard_hat_purple', 'font:serif', 'deco:img_aurora'];
const SHOP_PACKS = [['Pocket Pack', '500', '🪙'], ['Pouch Pack', '2,500', '💰'], ['Chest Pack', '10,000', '🧰'], ['Vault Pack', '50,000', '🏦']];
const SHOP_GAMES = [['🏎️', 'Crab Kart', 'Karts, crabs and chaos.'], ['🤖', 'Rusty Rumble', 'Robots in a scrap arena.'], ['🌌', 'Neon Drift', 'Night racing at full speed.'], ['⚒️', 'Starforge', 'Craft a ship and fly.']];

function shopColorFor(name, fallback) {
  const n = String(name).toLowerCase();
  const map = [
    [/pink|sakura|cherry|blossom|rose|heart|love|romantic|charm|sweet|bow|bunny|mermaid|fairy|fairies|petal|bloom/, 'pink'],
    [/purple|violet|lavender|amethyst|cosmic|galaxy|nebula|starfall|twilight|moon|witch|wizard|magic|spirit|phantom|portal|eldritch|mantas/, 'purple'],
    [/blue|ocean|sea|tide|wave|aurora|sky|cloud|ice|snow|frost|glacier|vault|hyper|whale|koi|water|rain|dream|bubbles/, 'blue'],
    [/green|forest|leaf|nature|meadow|sprout|woods?|clover|sage|emerald|jade|bonsai|frog|mushroom|terrarium|earth|oasis/, 'green'],
    [/gold|laurel|sun|radiant|sunflower|autumn|fall|starlight|star drift|star struck|constellation|lantern/, 'yellow'],
    [/orange|fire|flame|bee|honey|spice|pumpkin|lightsaber|sun and moon|daisy/, 'orange'],
    [/red|dragon|crimson|ruby|blood|scarlet|lantern|oni/, 'red'],
    [/brown|wood|coffee|tea|bubble|ramen|sushi|donut|ice cream|food|mochi|cozy cat|owlbear|bear|fox|pirate/, 'brown'],
    [/black|dark|shadow|night|midnight|goth|bat|graveyard|jack|ghost|spooky|zombie|invaders|batarang|black hole|matrix/, 'dark'],
    [/white|silver|angel|snowdrop|snowfall|snowglobe|polar|ghost/, 'white'],
  ];
  for (const [re, c] of map) if (re.test(n)) return c;
  return fallback;
}
function shopThemesFor(name, fallback) {
  const n = String(name).toLowerCase();
  const out = [];
  const add = (t, re) => { if (re.test(n) && !out.includes(t)) out.push(t); };
  add('anime', /dragon ball|dragon_ball|sakura|kitsune|manga|anime|ninja|oni|samurai|goku|magical girl|cat ear headset/);
  add('gaming', /arcade|pixel|neon|controller|boss|d20|rpg|cyber|headset|clyde|invaders|lucky envelopes|victory/);
  add('cozy', /cozy|cloud|tea|cup|blanket|candle|cottage|coffee|fairy|petal|cherry|bloom|mochi|bunny|bow|dream|heart|charm|sweet|cherry|love|daisy|sleepy|string lights/);
  add('scifi', /cosmic|space|star|galaxy|nebula|planet|orbit|vault|cyber|neon|hyper|aurora|ufo|robot|tech|solar|black hole|lightsaber|earth|constellation/);
  add('food', /banana|bliss|honey|bee|ramen|sushi|donut|burger|tea|coffee|cake|candy|fruit|food|mochi|ice cream|bubble tea|pizza/);
  add('fantasy', /dragon|wizard|witch|magic|fae|fairy|elf|rune|potions?|spirit|phoenix|angel|sword|legend|unicorn|lotus|laurel|crown|oni|mask|ghost|graveyard|eldritch|terrarium|owlbear|portal/);
  add('animals', /cat|dog|bunny|bear|fox|frog|paw|bee|whale|manta|owl|crab|moth|butterfl|bat|koi|unicorn|lucky bunny|animal/);
  add('nature', /forest|tree|leaf|flower|garden|meadow|ocean|sea|tide|aurora|snow|winter|fall|autumn|spring|sun|moon|blossom|koi|bonsai|rain|sakura|cherry|petal|sprout|clover|mushroom|terrarium|earth|waves|oasis|daisy|butterfl/);
  add('movies', /star|hero|comic|movie|cinema|camera|screen|film|goku|dragon ball|lightsaber|yoda|pirate|batarang/);
  add('dark', /dark|shadow|midnight|night|blood|goth|crimson|void|black|grave|spooky|jack|zombie|ghost|gothic|nightshade/);
  return out.length ? out : fallback.slice();
}

/* Each catalog item: id, type, key, name, color, themes, equipped(), apply(). */
function shopCatalog() {
  if (shopCache) return shopCache;
  const p = () => state.config.profile;
  const items = [];
  for (const [k, label] of DECORATIONS) {
    if (k === 'none') continue;
    items.push({ id: 'deco:' + k, type: 'decorations', key: k, name: label, color: shopColorFor(label, 'purple'), themes: shopThemesFor(label, ['cozy']), equipped: () => p().decoration === k, apply() { p().decoration = k; afterCfgChange('profile.decoration'); toast(label + ' decoration equipped.', '🎨'); } });
  }
  for (const [k, label] of NAMEPLATES) {
    if (k === 'none') continue;
    items.push({ id: 'np:' + k, type: 'nameplates', key: k, name: label, color: shopColorFor(label, 'blue'), themes: shopThemesFor(label, ['cozy']), equipped: () => p().nameplate === k, apply() { p().nameplate = k; afterCfgChange('profile.nameplate'); toast(label + ' nameplate equipped.', '🏷️'); } });
  }
  for (const [k, label] of PROFILE_EFFECTS) {
    if (k === 'none') continue;
    items.push({ id: 'pfx:' + k, type: 'profilefx', key: k, name: label, color: shopColorFor(label, 'purple'), themes: shopThemesFor(label, ['scifi', 'fantasy']), equipped: () => (p().profileEffect || 'none') === k, apply() { p().profileEffect = k; afterCfgChange('profile.profileEffect'); toast(label + ' profile effect equipped.', '✨'); } });
  }
  for (const [k, label] of FRAMES) {
    if (k === 'none') continue;
    items.push({ id: 'frame:' + k, type: 'frames', key: k, name: label, color: shopColorFor(label, 'yellow'), themes: shopThemesFor(label, ['gaming']), equipped: () => p().frame === k, apply() { p().frame = k; afterCfgChange('profile.frame'); toast(label + ' frame equipped.', '🖼️'); } });
  }
  for (const [k, label] of NAME_FONTS) {
    if (k === 'default') continue;
    items.push({ id: 'font:' + k, type: 'effects', key: k, name: label + ' Name Style', color: 'purple', themes: ['cozy', 'anime'].slice(k === 'pixel' ? 1 : 0, k === 'pixel' ? 2 : 1), equipped: () => (p().nameFont || 'default') === k, apply() { p().nameFont = k; afterCfgChange('profile.nameFont'); toast(label + ' name style equipped.', '🔤'); } });
  }
  for (const b of SHOP_BUNDLES) {
    items.push({ id: 'bundle:' + b.key, type: 'bundles', key: b.key, name: b.name, desc: b.desc, color: b.color, themes: b.themes.slice(), equipped: () => Object.keys(b.items).every((f) => (f === 'nameFont' ? (p()[f] || 'default') : p()[f]) === b.items[f]), apply() { const pr = state.config.profile; for (const f of Object.keys(b.items)) pr[f] = b.items[f]; afterCfgChange('profile.decoration'); toast(b.name + ' applied to your profile.', '🎁'); } });
  }
  shopCache = items;
  return items;
}

function shopDecoPreview(k) {
  const a = DECO_ASSETS[k];
  if (a) return `<img class="deco-img" style="--ds:${a.fit || 1.7}" src="${a.src}" alt="" draggable="false">`;
  const em = (DECORATIONS.find((x) => x[0] === k) || [])[2] || '';
  return `<span class="deco deco-${esc(k)}">${em ? `<i class="emoji">${em}</i>` : ''}</span>`;
}
function shopItemArt(it) {
  const p = state.config.profile;
  const av = (s, decoKey) => `<span class="avatar" style="--s:${s}px;--av:${esc(p.color)}"><span class="face">${esc(initials(p.name))}</span>${decoKey ? shopDecoPreview(decoKey) : ''}</span>`;
  const np = (key) => {
    const a = NAMEPLATE_ASSETS[key];
    const cls = a ? ' np-anim' : '';
    const media = !a ? '' : a.img ? `<img class="np-img" src="${a.img}" alt="">` : `<video class="np-video" poster="${a.poster || ''}" data-np="${esc(key)}" muted loop playsinline preload="none"></video>`;
    return `<span class="np-demo np np-${esc(key)}${cls}">${media}<span>${esc(p.name)}</span></span>`;
  };
  switch (it.type) {
    case 'decorations': return av(70, it.key);
    case 'nameplates': return `<span class="sc-np">${np(it.key)}</span>`;
    case 'frames': { const fa = typeof FRAME_ASSETS !== 'undefined' && FRAME_ASSETS[it.key]; const fp = (cls, src) => src ? `<img class="fd-${cls}" src="${esc(src)}" alt="" draggable="false">` : ''; return `<span class="frame-demo frame frame-${esc(it.key)}" style="width:70px;height:88px"><span class="frame-demo-clip">${fa ? fp('mid', fa.mid) + fp('top', fa.top) + fp('bottom', fa.bottom) : ''}</span></span>`; }
    case 'profilefx': { const fa = typeof PROFILE_EFFECT_ASSETS !== 'undefined' && PROFILE_EFFECT_ASSETS[it.key]; return `<span class="pfx-demo"><video class="pfx-video" poster="${fa && fa.poster ? fa.poster : ''}" data-pfx="${esc(it.key)}" muted loop playsinline preload="none"></video></span>`; }
    case 'effects': return `<span class="sc-font ns ns-f-${esc(it.key)} ns-x-solid">${esc(p.name)}</span>`;
    case 'bundles': { const b = SHOP_BUNDLES.find((x) => x.key === it.key); return `<span class="sc-bundle">${av(50, b.items.decoration)}<span class="sc-np">${np(b.items.nameplate)}</span></span>`; }
    default: return '';
  }
}
function shopCardHtml(it) {
  const eq = it.equipped();
  return `<button type="button" class="shop-card${eq ? ' equipped' : ''}" data-shop-item="${esc(it.id)}" title="${esc(it.name + (it.desc ? ' — ' + it.desc : '') + ' (free in this demo)')}">
    <span class="sc-art sc-${it.type}">${shopItemArt(it)}${eq ? '<span class="sc-eq">Equipped</span>' : ''}</span>
    <span class="sc-info"><span class="sc-name">${esc(it.name)}</span><span class="sc-price">${SHOP_ORB}Free</span></span>
  </button>`;
}

function shopFeaturedHtml() {
  const picks = SHOP_FEATURED.map((id) => shopCatalog().find((x) => x.id === id)).filter(Boolean);
  return `<section class="shop-hero">
      <div class="sh-kicker">Featured Collection</div>
      <h2>Show off your look</h2>
      <p>Avatar decorations, animated nameplates, profile effects, profile frames and name styles. Everything in this demo is free: pick an item to equip it.</p>
      <button class="shop-cta" type="button" data-shop-tab="browse">Browse the collection</button>
    </section>
    <h3 class="shop-sec-h">Featured</h3>
    <div class="shop-cards">${picks.map(shopCardHtml).join('')}</div>
    <div class="shop-promos shop-promos-3">
      <div class="shop-promo p1"><h3>Zenless Zone Zero</h3><p>New Eridu style: limited decorations, nameplates and frames from the collab.</p><button class="shop-cta" type="button" data-shop-tab="browse" data-shop-theme-set="anime">Shop the collab</button></div>
      <div class="shop-promo p2"><h3>Hello Kitty and Friends</h3><p>Sweet bows, soft pink effects and cozy frames for your profile.</p><button class="shop-cta" type="button" data-shop-tab="browse" data-shop-q="sakura">Take me there</button></div>
      <div class="shop-promo p3"><h3>Avengers: Doomsday</h3><p>Heroic frames and effects inspired by the movie. Free in this demo.</p><button class="shop-cta" type="button" data-shop-tab="browse" data-shop-theme-set="movies">Shop now</button></div>
    </div>`;
}

function shopFiltersHtml() {
  return `<aside class="shop-filters" aria-label="Shop filters">
    <div class="shf-grp"><div class="shf-h">Item Type</div>${SHOP_TYPES.map(([k, l]) => `<button type="button" class="shf-check${shopUI.types.has(k) ? ' on' : ''}" data-shop-type="${k}" aria-pressed="${shopUI.types.has(k)}"><span class="shf-box">${shopUI.types.has(k) ? '✓' : ''}</span><span>${l}</span></button>`).join('')}</div>
    <div class="shf-grp"><div class="shf-h">Show Only</div><button type="button" class="shf-check" data-shop-only-orbs><span class="shf-box"></span><span>Orbs Eligible</span></button></div>
    <div class="shf-grp"><div class="shf-h">Color</div><div class="shf-dots">${SHOP_COLORS.map(([k, hex, l]) => `<button type="button" class="shf-dot${shopUI.colors.has(k) ? ' on' : ''}" style="background:${hex}" data-shop-color="${k}" aria-label="${l}" aria-pressed="${shopUI.colors.has(k)}" data-tip="${l}"></button>`).join('')}</div></div>
    <div class="shf-grp"><div class="shf-h">Theme</div><div class="shf-chips">${SHOP_THEMES.map(([k, l, em]) => `<button type="button" class="shf-chip${shopUI.themes.has(k) ? ' on' : ''}" data-shop-theme="${k}" aria-pressed="${shopUI.themes.has(k)}"><span>${em}</span>${l}</button>`).join('')}</div></div>
    ${shopUI.types.size || shopUI.colors.size || shopUI.themes.size || shopUI.q ? '<button type="button" class="btn link sm" data-shop-clear>Clear filters</button>' : ''}
  </aside>`;
}

function shopFilteredItems() {
  const q = shopUI.q.trim().toLowerCase();
  let list = shopCatalog().filter((it) => (!q || it.name.toLowerCase().includes(q))
    && (!shopUI.types.size || shopUI.types.has(it.type))
    && (!shopUI.colors.size || shopUI.colors.has(it.color))
    && (!shopUI.themes.size || it.themes.some((t) => shopUI.themes.has(t))));
  if (shopUI.sort === 'az') list = list.slice().sort((a, b) => a.name.localeCompare(b.name));
  else if (shopUI.sort === 'za') list = list.slice().sort((a, b) => b.name.localeCompare(a.name));
  return list;
}

function shopBrowseHtml() {
  const q = shopUI.q.trim();
  const list = shopFilteredItems();
  const active = shopUI.tab === 'browse';
  return `<div class="shop-bar">
      ${q ? `<span class="shop-count">${list.length} result${list.length === 1 ? '' : 's'} for “${esc(q)}”</span>` : `<span class="shop-count">${list.length} item${list.length === 1 ? '' : 's'}</span>`}
      <span class="grow"></span>
      <label class="shop-sort">Sort by
        <select id="shopSort" aria-label="Sort items">
          <option value="recent"${shopUI.sort === 'recent' ? ' selected' : ''}>Recently Added</option>
          <option value="az"${shopUI.sort === 'az' ? ' selected' : ''}>Name (A to Z)</option>
          <option value="za"${shopUI.sort === 'za' ? ' selected' : ''}>Name (Z to A)</option>
        </select>
      </label>
      ${active ? `<button type="button" class="btn grey sm" data-shop-toggle-filters>${I.menu} ${shopUI.hideFilters ? 'Show Filters' : 'Hide Filters'}</button>` : ''}
    </div>
    <div class="shop-cards">${list.length ? list.map(shopCardHtml).join('') : '<div class="shop-empty">No items match these filters. Try fewer filters or clear them.</div>'}</div>`;
}

function shopOrbsHtml() {
  const catalog = shopCatalog();
  const ids = ['frame:pf_sakura_spring', 'deco:img_cat_ears', 'np:n_2035', 'pfx:pfe_aurora_dreams', 'deco:img_angel', 'frame:neon', 'np:vid_aurora', 'deco:img_ramen_bowl', 'frame:vines', 'deco:img_aurora', 'np:vid_cosmic_guardian', 'deco:img_wizard_hat_purple'];
  const prices = [120, 200, 350, 500, 250, 400, 450, 300, 600, 550, 700, 800];
  let picks = ids.map((id, i) => ({ it: catalog.find((x) => x.id === id), price: prices[i % prices.length] })).filter((x) => x.it);
  if (shopUI.orbShuffle) picks = picks.slice().reverse();
  return `<section class="orbs-landing">
      <div class="ol-copy"><span class="ol-kicker">ORBS</span><h2>Introducing Discord Orbs</h2><p class="ol-sub">Reward Your Play</p><p>Earn through Quests. Spend in the Shop. Orbs are the Shop currency on Discord — in ChudCord everything stays free.</p><button class="btn orbs-quest-btn" type="button" data-shop-orbs-quests>Go to Quest Home ${I.chevRight}</button></div>
      <div class="ol-art"><span class="ol-orb o1">${SHOP_ORB}</span><span class="ol-orb o2">${SHOP_ORB}</span><span class="ol-orb o3">${SHOP_ORB}</span></div>
    </section>
    <div class="shop-bar"><h3 class="shop-sec-h" style="margin:0">Orbs-Worthy Popular Picks</h3><span class="grow"></span><span class="shop-count">Sort by Popular</span><button class="btn grey sm" type="button" data-shop-orbs-shuffle>${shopUI.orbShuffle ? 'Shuffle back' : 'Shuffle'}</button></div>
    <div class="shop-cards orbs-picks">${picks.map(({ it, price }) => `<button type="button" class="shop-card${it.equipped() ? ' equipped' : ''}" data-shop-item="${esc(it.id)}" title="Equip ${esc(it.name)} (free in this demo)"><span class="sc-art sc-${it.type}">${shopItemArt(it)}${it.equipped() ? '<span class="sc-eq">Equipped</span>' : ''}<span class="orbs-excl">ORBS EXCLUSIVE</span></span><span class="sc-info"><span class="sc-name">${esc(it.name)}</span><span class="sc-price orbs-price">${SHOP_ORB}${price} Orbs <small>Free in demo</small></span></span></button>`).join('')}</div>
    <div class="shop-orbs-note"><div><b>Orbs balance: ${SHOP_ORBS.toLocaleString('en-US')}</b><small>Everything in the Shop is free in this demo. Nothing costs Orbs or money.</small></div><button class="btn grey sm" type="button" data-shop-orbs-quests>Earn Orbs in Quests</button></div>
    <h3 class="shop-sec-h">Orb Packs (demo only)</h3>
    <div class="shop-cards">${SHOP_PACKS.map(([name, n, em]) => `<button type="button" class="shop-card" data-shop-pack="${esc(name)}" title="Demo only"><span class="sc-art sc-pack"><span class="sc-emoji">${em}</span></span><span class="sc-info"><span class="sc-name">${esc(name)}</span><span class="sc-price">${SHOP_ORB}${n} Orbs · Demo only</span></span></button>`).join('')}</div>`;
}

function shopGamesHtml() {
  return `<div class="shop-note"><h2>Game Shops</h2><p>Game Shops on Discord sell items for games. ChudCord is a fan-made demo, so these shops are only placeholders. Nothing here sells anything.</p></div>
    <h3 class="shop-sec-h">Game Shops (demo only)</h3>
    <div class="shop-cards">${SHOP_GAMES.map(([em, name, desc]) => `<button type="button" class="shop-card" data-shop-game="${esc(name)}" title="Demo only"><span class="sc-art sc-pack"><span class="sc-emoji">${em}</span></span><span class="sc-info"><span class="sc-name">${esc(name)}</span><span class="sc-price">${esc(desc)}</span></span></button>`).join('')}</div>`;
}

function shopViewHtml() {
  const tab = shopUI.tab;
  const s = shopUI.q.trim();
  let content; let showFilters = false;
  if (tab === 'orbs') content = shopOrbsHtml();
  else if (tab === 'games') content = shopGamesHtml();
  else if (tab === 'browse' || s) { content = shopBrowseHtml(); showFilters = tab === 'browse' && !shopUI.hideFilters && !s; }
  else content = shopFeaturedHtml();
  const tabBtn = (k, l, cv) => { const on = s ? k === 'browse' : tab === k; return `<button type="button" class="shop-tab${on ? ' on' : ''}" data-shop-tab="${k}">${l}${cv ? I.chevDown : ''}</button>`; };
  const pendingIn = state.pending.filter((p) => p.dir === 'in').length;
  const sideBtn = (k, icon, label, on, badge) => `<button type="button" class="shop-side-btn${on ? ' on' : ''}" data-shop-side="${k}">${icon}<span style="flex:1">${label}</span>${badge ? `<span class="badge">${badge}</span>` : ''}</button>`;
  return `<div class="shop-tb">
      <div class="stb-title">${I.gift}<span>Shop</span></div>
      <div class="stb-right">
        <button class="shop-tb-btn" type="button" data-shop-act="inbox" aria-label="Inbox" data-tip="Inbox">${I.inbox}</button>
        <button class="shop-tb-btn" type="button" data-shop-act="help" aria-label="Help" data-tip="Help">${I.help}</button>
        <button class="shop-tb-btn" type="button" data-shop-act="close" aria-label="Close Shop" data-tip="Close">${I.x}</button>
      </div>
    </div>
    <div class="shop-shell">
      <aside class="shop-side" aria-label="Shop menu">
        ${sideBtn('friends', I.friends, 'Friends', false, '')}
        ${sideBtn('requests', I.mail, 'Message Requests', false, pendingIn || '')}
        ${sideBtn('nitro', I.rocket, 'Nitro Home', false, '')}
        ${sideBtn('shop', I.gift, 'Shop', true, '')}
        ${sideBtn('quests', I.star, 'Quests', false, '')}
      </aside>
      <div class="shop-main">
        <header class="shop-tabs">
          <button class="shop-home" type="button" data-shop-side="friends" aria-label="Home" data-tip="Home">${SHOP_HOME_IC}</button>
          ${tabBtn('featured', 'Featured', false)}<span class="shop-tab-wrap">${tabBtn('browse', 'Browse', false)}<button class="shop-tab-caret" type="button" data-shop-browse-menu aria-label="Browse categories" data-tip="Browse categories">${I.chevDown}</button></span>${tabBtn('orbs', 'Orbs Shop', false)}${tabBtn('games', 'Game Shops', true)}
          <span class="grow"></span>
          <label class="shop-search">${I.search}<input id="shopSearch" type="text" placeholder="Search the Shop" value="${esc(shopUI.q)}" aria-label="Search the Shop" spellcheck="false" autocomplete="off"></label>
          <button class="shop-heart" type="button" data-shop-act="wishlist" aria-label="Wishlist" data-tip="Wishlist">${SHOP_HEART}</button>
          <div class="shop-orbs" data-tip="Orbs (demo)">${SHOP_ORB}<span>${SHOP_ORBS}</span></div>
        </header>
        <div class="shop-body">
          <div class="shop-scroll" id="shopScroll">${content}</div>
          ${showFilters ? shopFiltersHtml() : ''}
        </div>
      </div>
    </div>`;
}

function renderShop(resetScroll) {
  if (!shopEl) return;
  const prev = shopEl.querySelector('#shopScroll');
  const st = resetScroll || !prev ? 0 : prev.scrollTop;
  const active = document.activeElement;
  const wasSearch = !!(active && active.id === 'shopSearch');
  const pos = wasSearch && typeof active.selectionStart === 'number' ? active.selectionStart : null;
  shopEl.innerHTML = shopViewHtml();
  const sc = shopEl.querySelector('#shopScroll');
  if (sc) sc.scrollTop = st;
  if (wasSearch) {
    const n = shopEl.querySelector('#shopSearch');
    if (n) { n.focus(); if (pos != null) { try { n.setSelectionRange(pos, pos); } catch { /* ignore */ } } }
  }
  document.title = 'Shop — ' + state.config.meta.appName;
}

function openShop(tab) {
  closePopouts(); closeMenus(); hideTip();
  if (settingsEl) closeSettings();
  if (tab) shopUI.tab = tab;
  if (!shopEl) {
    shopEl = document.createElement('div');
    shopEl.className = 'shop-view';
    shopEl.setAttribute('role', 'dialog');
    shopEl.setAttribute('aria-label', 'Shop');
    document.getElementById('layers').appendChild(shopEl);
    shopEl.addEventListener('click', onShopClick);
    shopEl.addEventListener('input', onShopInput);
    shopEl.addEventListener('change', onShopChange);
  }
  renderShop(true);
}
function closeShop() {
  if (!shopEl) return false;
  shopEl.remove(); shopEl = null;
  renderAll();
  return true;
}
function onShopClick(ev) {
  const t = ev.target;
  if (t.closest('[data-shop-orbs-quests]')) { closeShop(); if (typeof openHub === 'function') openHub('quests'); return; }
  if (t.closest('[data-shop-orbs-shuffle]')) { shopUI.orbShuffle = !shopUI.orbShuffle; renderShop(); return; }
  if (t.closest('[data-shop-browse-menu]')) {
    const opts = [['decorations', 'Avatar Decorations'], ['nameplates', 'Nameplates'], ['profilefx', 'Profile Effects'], ['effects', 'Name Styles'], ['frames', 'Profile Frames'], ['bundles', 'Bundles'], ['collabs', 'Collabs'], ['all', 'Shop All']];
    openMenu(opts.map(([k, l]) => ({ label: l, act: () => { shopUI.tab = 'browse'; shopUI.q = ''; shopUI.colors = new Set(); shopUI.themes = k === 'collabs' ? new Set(['movies']) : new Set(); shopUI.types = k === 'all' || k === 'collabs' ? new Set() : new Set([k]); shopUI.hideFilters = false; renderShop(true); } })), t.closest('[data-shop-browse-menu]'), 'bottom-start');
    return;
  }
  const act = t.closest('[data-shop-act]');
  if (act) {
    const a = act.dataset.shopAct;
    if (a === 'close') closeShop();
    else if (a === 'inbox') { closeShop(); const b = document.querySelector('.titlebar [data-act=inbox]'); if (b) openInbox(b); }
    else if (a === 'help') toast('Shop help: pick any item to equip it. Everything is free in this demo.', '🛍️');
    else if (a === 'wishlist') toast('Your wishlist is empty. Everything is free here, so just take it!', '💜');
    return;
  }
  const side = t.closest('[data-shop-side]');
  if (side) {
    const k = side.dataset.shopSide;
    if (k === 'friends') { closeShop(); go({ kind: 'home' }); }
    else if (k === 'requests') toast('Message requests are empty. Nobody new has messaged you.', '📨');
    else if (k === 'nitro') { closeShop(); if (typeof openHub === 'function') openHub('nitro'); }
    else if (k === 'shop') { shopUI.tab = 'featured'; shopUI.q = ''; renderShop(true); }
    else if (k === 'quests') { closeShop(); if (typeof openHub === 'function') openHub('quests'); }
    return;
  }
  const tab = t.closest('[data-shop-tab]');
  if (tab) {
    shopUI.tab = tab.dataset.shopTab;
    if (tab.dataset.shopThemeSet) { shopUI.themes = new Set([tab.dataset.shopThemeSet]); shopUI.types = new Set(); shopUI.colors = new Set(); shopUI.q = ''; }
    if (tab.dataset.shopQ != null) { shopUI.q = tab.dataset.shopQ; shopUI.themes = new Set(); shopUI.types = new Set(); shopUI.colors = new Set(); }
    if (shopUI.tab === 'browse' || shopUI.tab === 'orbs' || shopUI.tab === 'games') shopUI.hideFilters = false;
    if (tab.dataset.shopTab === 'featured') shopUI.q = '';
    renderShop(true);
    return;
  }
  const item = t.closest('[data-shop-item]');
  if (item) {
    const it = shopCatalog().find((x) => x.id === item.dataset.shopItem);
    if (it) { it.apply(); renderShop(); }
    return;
  }
  const pack = t.closest('[data-shop-pack]');
  if (pack) { toast('Orbs are for show only in this demo. Everything in the Shop is free.', '🔮'); return; }
  const game = t.closest('[data-shop-game]');
  if (game) { toast(game.dataset.shopGame + ' Game Shop is not part of this demo.', '🎮'); return; }
  const tp = t.closest('[data-shop-type]');
  if (tp) { const k = tp.dataset.shopType; if (shopUI.types.has(k)) shopUI.types.delete(k); else shopUI.types.add(k); renderShop(); return; }
  const col = t.closest('[data-shop-color]');
  if (col) { const k = col.dataset.shopColor; if (shopUI.colors.has(k)) shopUI.colors.delete(k); else shopUI.colors.add(k); renderShop(); return; }
  const th = t.closest('[data-shop-theme]');
  if (th) { const k = th.dataset.shopTheme; if (shopUI.themes.has(k)) shopUI.themes.delete(k); else shopUI.themes.add(k); renderShop(); return; }
  if (t.closest('[data-shop-clear]')) { shopUI.types.clear(); shopUI.colors.clear(); shopUI.themes.clear(); shopUI.q = ''; renderShop(true); return; }
  if (t.closest('[data-shop-toggle-filters]')) { shopUI.hideFilters = !shopUI.hideFilters; renderShop(); return; }
  if (t.closest('[data-shop-only-orbs]')) { toast('Everything in this Shop is free in this demo, so every item is Orbs eligible.', '🔮'); return; }
}
function onShopInput(ev) {
  const t = ev.target;
  if (t && t.id === 'shopSearch') { shopUI.q = t.value; renderShop(); }
}
function onShopChange(ev) {
  const t = ev.target;
  if (t && t.id === 'shopSort') { shopUI.sort = t.value; renderShop(); }
}
/* Profile effect previews play on hover, like nameplates. */
function shopPfxPlay(v) { const a = typeof PROFILE_EFFECT_ASSETS !== 'undefined' && PROFILE_EFFECT_ASSETS[v.dataset.pfx]; if (!a) return; if (!v.src) v.src = a.src; v.play().catch(() => {}); }
document.addEventListener('pointerover', (ev) => { const v = ev.target.closest && ev.target.closest('video.pfx-video[data-pfx]'); if (v) shopPfxPlay(v); });
document.addEventListener('pointerout', (ev) => { const v = ev.target.closest && ev.target.closest('video.pfx-video[data-pfx]'); if (v && !v.contains(ev.relatedTarget)) v.pause(); });
