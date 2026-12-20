'use strict';
/* ============================================================================
   UI infrastructure: avatars, toasts, tooltips, menus, popouts, modals
   ========================================================================== */
function statusHtml(u, s) {
  if (s < 24) return '';
  const mobile = u.device === 'mobile' && u.status === 'online';
  return `<span class="st ${esc(u.status || 'offline')}${mobile ? ' mobile' : ''}" data-tip="${esc(statusLabel(u.status, mobile))}" data-tip-pos="top"><i></i></span>`;
}
function statusLabel(st, mobile) {
  return ({ online: mobile ? 'Online on Mobile' : 'Online', idle: 'Idle', dnd: 'Do Not Disturb', offline: 'Offline' })[st] || 'Offline';
}
function avatarHtml(id, s = 40, o = {}) {
  const u = getUser(id);
  const face = u.avatarImg ? `<img src="${esc(u.avatarImg)}" alt="">` : u.avatar ? `<span class="emoji">${u.avatar}</span>` : esc(initials(u.name));
  return `<span class="avatar${o.cls ? ' ' + o.cls : ''}" style="--s:${s}px;--av:${esc(u.color || '#5865f2')}${o.ring ? ';--ring:' + o.ring : ''}"><span class="face${u.avatar && !u.avatarImg ? ' emo' : ''}">${face}</span>${o.deco === false ? '' : decorationHtml(id, s)}${o.status === false ? '' : statusHtml(u, s)}</span>`;
}
function activityHtml(u, mode = 'line') {
  const a = u.activity;
  if (!a || u.status === 'offline') return '';
  if (a.type === 'custom') return `${a.emoji ? `<span class="emoji">${esc(a.emoji)}</span>` : ''}<span>${esc(a.text || '')}</span>`;
  if (a.type === 'playing') return `${I.pad}<span>${mode === 'long' ? 'Playing ' : ''}${esc(a.text)}${a.extra ? ' ' + esc(a.extra) : ''}</span>`;
  if (a.type === 'listening') return `${I.music}<span>${mode === 'long' ? 'Listening to ' : ''}${esc(a.text)}</span>`;
  return '';
}
function activityText(u) {
  const a = u.activity;
  if (!a || u.status === 'offline') return '';
  if (a.type === 'custom') return ((a.emoji ? a.emoji + ' ' : '') + (a.text || '')).trim();
  if (a.type === 'playing') return 'Playing ' + a.text;
  if (a.type === 'listening') return 'Listening to ' + a.text;
  return '';
}

/* ---------- Toasts ---------- */
function toast(message, icon = '✨') {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span class="emoji">${esc(icon)}</span><span>${esc(message)}</span>`;
  $('toasts').appendChild(el);
  while ($('toasts').children.length > 3) $('toasts').firstElementChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 220); }, 2800);
}

/* ---------- Tooltips ---------- */
let tipEl = null, tipFor = null;
function showTip(target) {
  const text = target.getAttribute('data-tip');
  if (!text) return;
  hideTip();
  tipFor = target;
  tipEl = document.createElement('div');
  const pos = target.getAttribute('data-tip-pos') || 'top';
  tipEl.className = 'tip ' + pos + (text.length > 60 ? ' sm' : '');
  tipEl.textContent = text;
  document.body.appendChild(tipEl);
  const r = target.getBoundingClientRect();
  const t = tipEl.getBoundingClientRect();
  let x, y;
  if (pos === 'right') { x = r.right + 12; y = r.top + r.height / 2 - t.height / 2; }
  else if (pos === 'left') { x = r.left - t.width - 12; y = r.top + r.height / 2 - t.height / 2; }
  else if (pos === 'bottom') { x = r.left + r.width / 2 - t.width / 2; y = r.bottom + 10; }
  else { x = r.left + r.width / 2 - t.width / 2; y = r.top - t.height - 10; }
  x = Math.max(6, Math.min(x, innerWidth - t.width - 6));
  y = Math.max(6, Math.min(y, innerHeight - t.height - 6));
  tipEl.style.left = x + 'px';
  tipEl.style.top = y + 'px';
}
function hideTip() { if (tipEl) tipEl.remove(); tipEl = null; tipFor = null; }

/* ---------- Placement helper ---------- */
function place(el, anchor, placement = 'bottom-start', gap = 8) {
  const r = anchor instanceof Element ? anchor.getBoundingClientRect() : anchor;
  const w = el.offsetWidth, h = el.offsetHeight;
  let x = r.left, y = r.bottom + gap;
  switch (placement) {
    case 'bottom-end': x = r.right - w; y = r.bottom + gap; break;
    case 'top-start': x = r.left; y = r.top - h - gap; break;
    case 'top-end': x = r.right - w; y = r.top - h - gap; break;
    case 'right': x = r.right + gap; y = r.top; break;
    case 'left': x = r.left - w - gap; y = r.top; break;
    case 'right-center': x = r.right + gap; y = r.top + r.height / 2 - h / 2; break;
    case 'point': x = r.left; y = r.top; break;
  }
  if (placement === 'right' && x + w > innerWidth - 8) x = r.left - w - gap;
  if (placement === 'left' && x < 8) x = r.right + gap;
  if (placement.startsWith('top') && y < 8) y = r.bottom + gap;
  if (placement.startsWith('bottom') && y + h > innerHeight - 8) y = Math.max(8, r.top - h - gap);
  if (placement === 'point') { if (x + w > innerWidth - 8) x = r.left - w; if (y + h > innerHeight - 8) y = r.top - h; }
  x = Math.max(8, Math.min(x, innerWidth - w - 8));
  y = Math.max(8, Math.min(y, innerHeight - h - 8));
  el.style.left = Math.round(x) + 'px';
  el.style.top = Math.round(y) + 'px';
}

/* ---------- Context menus ---------- */
let menuStack = [];
function closeMenus(fromLevel = 0) {
  while (menuStack.length > fromLevel) { const m = menuStack.pop(); m.el.remove(); }
}
function openMenu(items, anchor, placement = 'point', level = 0) {
  closeMenus(level);
  if (level === 0) closePopouts();
  hideTip();
  const el = document.createElement('div');
  el.className = 'menu';
  el.setAttribute('role', 'menu');
  const flat = [];
  el.innerHTML = items.filter(Boolean).map((it) => {
    if (it.sep) return '<div class="m-sep"></div>';
    if (it.quick) return `<div class="m-quick">${it.quick.map((e) => `<button type="button" data-quick="${esc(e)}" class="emoji" data-tip=":${esc(EMOJI_BY_CHAR.get(e) || 'emoji')}:" data-tip-pos="top">${e}</button>`).join('')}</div>`;
    flat.push(it);
    const idx = flat.length - 1;
    const right = it.submenu ? I.chevRight : it.check !== undefined ? `<span class="chk${it.check ? ' on' : ''}">${it.check ? I.check : ''}</span>` : it.radio !== undefined ? `<span class="radio${it.radio ? ' on' : ''}"></span>` : it.hint ? esc(it.hint) : (it.iconRight || '');
    return `<button type="button" class="mi${it.danger ? ' danger' : ''}${it.brand ? ' brand' : ''}" data-i="${idx}" role="menuitem"${it.disabled ? ' disabled' : ''}>${it.icon || ''}<span class="mi-l">${esc(it.label)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span><span class="mi-r">${right}</span></button>`;
  }).join('');
  document.getElementById('layers').appendChild(el);
  const rect = anchor instanceof Element ? anchor.getBoundingClientRect() : { left: anchor.x, top: anchor.y, right: anchor.x, bottom: anchor.y, width: 0, height: 0 };
  place(el, rect, placement, level ? 4 : 6);
  const entry = { el, items: flat, sel: -1 };
  menuStack.push(entry);
  el.addEventListener('click', (ev) => {
    const q = ev.target.closest('[data-quick]');
    if (q) { const it = items.find((x) => x && x.quick); closeMenus(); hideTip(); it.onQuick(q.dataset.quick); return; }
    const b = ev.target.closest('.mi');
    if (!b) return;
    const it = flat[Number(b.dataset.i)];
    if (!it || it.disabled) return;
    if (it.submenu) { openSub(it, b, level); return; }
    if (!it.keepOpen) closeMenus();
    if (it.act) it.act(ev);
    if (it.keepOpen) { const nb = b; if (it.check !== undefined) { it.check = !it.check; nb.querySelector('.chk').classList.toggle('on', it.check); nb.querySelector('.chk').innerHTML = it.check ? I.check : ''; } }
  });
  el.addEventListener('mouseover', (ev) => {
    const b = ev.target.closest('.mi');
    if (!b) return;
    const it = flat[Number(b.dataset.i)];
    if (it && it.submenu && typeof it.submenu !== 'function') openSub(it, b, level);
    else if (!(it && it.submenu)) closeMenus(level + 1);
  });
  return el;
}
function openSub(it, btn, level) {
  if (menuStack[level + 1] && menuStack[level + 1].owner === btn) return;
  if (typeof it.submenu === 'function') { closeMenus(level + 1); it.submenu(btn); return; }
  openMenu(it.submenu, btn, 'right', level + 1);
  menuStack[level + 1].owner = btn;
}
function menuKey(ev) {
  const top = menuStack[menuStack.length - 1];
  if (!top) return false;
  const btns = [...top.el.querySelectorAll('.mi:not([disabled])')];
  if (ev.key === 'Escape') { closeMenus(menuStack.length - 1); return true; }
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
    const cur = btns.findIndex((b) => b.classList.contains('sel'));
    btns.forEach((b) => b.classList.remove('sel'));
    let n = ev.key === 'ArrowDown' ? cur + 1 : cur - 1;
    if (n < 0) n = btns.length - 1; if (n >= btns.length) n = 0;
    if (btns[n]) { btns[n].classList.add('sel'); btns[n].scrollIntoView({ block: 'nearest' }); }
    return true;
  }
  if (ev.key === 'Enter') { const s = top.el.querySelector('.mi.sel'); if (s) s.click(); return true; }
  return false;
}

/* ---------- Popouts ---------- */
let popout = null;
function closePopouts() {
  if (!popout) return;
  const p = popout;
  popout = null;
  p.el.remove();
  if (p.onClose) p.onClose();
}
function openPopout(html, anchor, placement = 'bottom-start', opts = {}) {
  closePopouts();
  closeMenus();
  hideTip();
  const el = document.createElement('div');
  el.className = 'popout' + (opts.cls ? ' ' + opts.cls : '');
  if (opts.id) el.id = opts.id;
  el.innerHTML = html;
  document.getElementById('layers').appendChild(el);
  const fp = el.firstElementChild;
  if (fp && fp.classList.contains('frame-art')) { const fpb = fp.style.getPropertyValue('--fpb'); if (fpb) el.style.paddingBottom = fpb; }
  place(el, anchor, placement, opts.gap == null ? 8 : opts.gap);
  popout = { el, anchor, onClose: opts.onClose, key: opts.key };
  if (opts.onMount) opts.onMount(el);
  return el;
}
const popoutIs = (key) => !!(popout && popout.key === key);

/* ---------- Modals ---------- */
const modals = [];
function openModal({ title = '', sub = '', body = '', foot = '', wide = false, center = false, cls = '', raw = false, onMount, onClose } = {}) {
  closePopouts(); closeMenus(); hideTip();
  const layer = document.createElement('div');
  layer.className = 'layer';
  layer.innerHTML = raw ? body : `<div class="modal${wide ? ' wide' : ''}${center ? ' center' : ''}${cls ? ' ' + cls : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      ${title ? `<div class="modal-h"><h2>${esc(title)}</h2>${sub ? `<p>${sub}</p>` : ''}<button class="ico-btn x" type="button" data-close aria-label="Close">${I.x}</button></div>` : ''}
      <div class="modal-b">${body}</div>
      ${foot ? `<div class="modal-f">${foot}</div>` : ''}
    </div>`;
  document.getElementById('layers').appendChild(layer);
  const entry = { layer, onClose };
  modals.push(entry);
  layer.addEventListener('mousedown', (ev) => { if (ev.target === layer) entry.downOnLayer = true; });
  layer.addEventListener('click', (ev) => {
    if ((ev.target === layer && entry.downOnLayer) || ev.target.closest('[data-close]')) closeModal(layer);
    entry.downOnLayer = false;
  });
  if (onMount) onMount(layer);
  const first = layer.querySelector('[autofocus], input:not([type=hidden]), textarea, .btn');
  if (first) setTimeout(() => { try { first.focus({ preventScroll: true }); } catch { first.focus(); } }, 20);
  return layer;
}
function closeModal(layer) {
  const i = modals.findIndex((m) => m.layer === layer);
  if (i < 0) return;
  const [m] = modals.splice(i, 1);
  m.layer.remove();
  if (m.onClose) m.onClose();
}
function closeTopModal() { const m = modals[modals.length - 1]; if (m) { closeModal(m.layer); return true; } return false; }
function confirmModal({ title, html, confirm = 'Okay', danger = false, onConfirm, hint = '' }) {
  const layer = openModal({
    title, body: html,
    foot: `${hint ? `<span class="hint">${hint}</span>` : ''}<button class="btn link" type="button" data-close>Cancel</button><button class="btn ${danger ? 'red' : ''}" type="button" data-ok autofocus>${esc(confirm)}</button>`,
    onMount(l) {
      l.querySelector('[data-ok]').addEventListener('click', () => { closeModal(l); onConfirm(); });
      l.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.target.matches('textarea')) { ev.preventDefault(); closeModal(l); onConfirm(); } });
    }
  });
  return layer;
}

/* ============================================================================
   Theme + appearance
   ========================================================================== */
function applyTheme() {
  const c = state.config, a = c.appearance;
  const theme = THEMES[a.theme] || THEMES.dark;
  const root = document.documentElement;
  for (const [k, v] of Object.entries(theme.vars)) root.style.setProperty(k, v);
  const rgb = hexRgb(a.accent);
  root.style.setProperty('--accent', a.accent);
  root.style.setProperty('--accent-rgb', rgb.join(','));
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  root.style.setProperty('--accent-text', lum > 0.62 ? '#111' : '#fff');
  root.style.setProperty('--fs', a.fontSize + 'px');
  root.style.setProperty('--group-gap', (a.groupGap + 1) + 'px');
  root.style.setProperty('--sat', String(a.saturation / 100));
  root.style.setProperty('--side-w', (state.sideW || 240) + 'px');
  const syn = SYNTAX[theme.base] || SYNTAX.dark;
  ['code', 'kw', 'ty', 'fn', 'attr', 'num', 'str', 'mac', 'com'].forEach((k, i) => root.style.setProperty('--hl-' + k, syn[i]));
  const b = document.body;
  b.classList.toggle('light', !!theme.light);
  b.classList.toggle('gradient', !!theme.gradient);
  b.classList.toggle('desat', a.saturation < 100);
  b.classList.toggle('compact', a.density === 'compact');
  b.classList.toggle('reduce-motion', !!a.reduceMotion);
  b.classList.toggle('underline-links', !!a.underlineLinks);
  b.classList.toggle('spoilers-always', c.chat.spoilers === 'always');
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme.gradient ? theme.vars['--solid-chat'] : theme.vars['--rail']);
  $('quickCss').textContent = c.quickCss || '';
  updateTitle();
}
function setTheme(key, quiet) {
  if (!THEMES[key]) return false;
  state.config.appearance.theme = key;
  state.config.appearance.accent = THEMES[key].accent;
  applyTheme(); save(); renderAll();
  if (!quiet) toast(`${THEMES[key].name} theme applied.`, '🎨');
  return true;
}

/* ============================================================================
   Unread state
   ========================================================================== */
const unreadOf = (chId) => state.unread[chId] || null;
function isMuted(chId) { const info = chInfo(chId); return !!(state.muted[chId] || (info && info.server && state.muted[info.server.id])); }
function serverUnread(s) {
  let n = 0, m = 0;
  for (const ch of textChannels(s)) { const u = unreadOf(ch.id); if (!u) continue; if (!isMuted(ch.id) && u.n) n += u.n; m += u.m || 0; }
  return { n, m };
}
function dmMentions() { return state.dms.reduce((sum, id) => sum + ((unreadOf('dm:' + id) || {}).m || 0), 0); }
function totalMentions() {
  let t = dmMentions() + state.pending.filter((p) => p.dir === 'in').length;
  for (const s of state.servers) t += serverUnread(s).m;
  return t;
}
function markRead(chId) {
  if (state.unread[chId]) { delete state.unread[chId]; save(); }
}
function updateTitle() {
  const r = state.route;
  let where = state.config.meta.appName;
  if (r.kind === 'guide') { const s = serverById(r.serverId); if (s) where = `Server Guide | ${s.name}`; }
  if (r.kind === 'server' || r.kind === 'voice') {
    const s = serverById(r.serverId); const info = chInfo(r.kind === 'voice' ? r.channelId : r.channelId);
    if (s && info) where = `${r.kind === 'voice' ? '' : '#'}${info.ch.name} | ${s.name}`;
  } else if (r.kind === 'home') where = r.dm ? '@' + getUser(r.dm).name : 'Friends';
  const t = totalMentions();
  document.title = (state.config.notif.titleBadge && t > 0 ? `(${t}) ` : '') + where + ' — ' + state.config.meta.appName;
}

/* ============================================================================
   Chrome rendering: title bar, rail, sidebar, user area
   ========================================================================== */
function renderTitlebar() {
  const r = state.route;
  let ico = `<span class="tb-ico" style="background:var(--accent)">${LOGO_SVG.replace('viewBox', 'width="14" height="14" viewBox')}</span>`, title = 'Friends';
  if (r.kind === 'server' || r.kind === 'voice' || r.kind === 'guide') {
    const s = serverById(r.serverId);
    if (s) { ico = `<span class="tb-ico" style="background:${esc(s.color)}">${esc(s.icon.slice(0, 2))}</span>`; title = s.name; }
  } else if (r.kind === 'home' && r.dm) { ico = avatarHtml(r.dm, 18, { status: false }); title = getUser(r.dm).name; }
  const inboxDot = totalMentions() > 0 || dueReminders().length ? '<b></b>' : '';
  $('titlebar').innerHTML = `<div class="tb-side l">
      <button class="tb-btn" type="button" data-act="nav-back" aria-label="Back" data-tip="Back" data-tip-pos="bottom"${ui.history.length ? '' : ' disabled'}>${I.arrowL}</button>
      <button class="tb-btn" type="button" data-act="nav-forward" aria-label="Forward" data-tip="Forward" data-tip-pos="bottom"${ui.future.length ? '' : ' disabled'}>${I.arrowR}</button>
    </div>
    <div class="tb-title">${ico}<span class="ellip">${esc(title)}</span></div>
    <div class="tb-side r">
      <button class="tb-btn" type="button" data-act="shop" aria-label="Shop" data-tip="Shop" data-tip-pos="bottom">${I.gift}</button>
      <button class="tb-btn tb-badge" type="button" data-act="inbox" aria-label="Inbox" data-tip="Inbox" data-tip-pos="bottom">${I.inbox}${inboxDot}</button>
      <button class="tb-btn" type="button" data-act="help" aria-label="Help" data-tip="Help" data-tip-pos="bottom">${I.help}</button>
    </div>`;
}

function serverIconHtml(s, size = 48) {
  return `<span class="clip srv-ini" style="--srv:${esc(s.color)};color:#fff;font-size:${s.icon.length > 2 ? 13 : 16}px">${esc(s.icon)}</span>`;
}
function railServer(s) {
  const r = state.route;
  const active = (r.kind === 'server' || r.kind === 'voice' || r.kind === 'guide') && r.serverId === s.id;
  const u = serverUnread(s);
  const inVoice = ui.voice.channelId && chInfo(ui.voice.channelId)?.server?.id === s.id;
  return `<div class="rail-item${active ? ' active' : ''}${u.n && !active ? ' unread' : ''}">
    <span class="rail-pill"></span>
    <button class="rail-btn" type="button" data-act="server" data-sid="${esc(s.id)}" data-ctx="server" data-tip="${esc(s.name)}" data-tip-pos="right" aria-label="${esc(s.name)}">
      ${serverIconHtml(s)}
      ${u.m ? `<span class="rail-badge">${u.m > 99 ? '99+' : u.m}</span>` : inVoice ? `<span class="rail-voice">${I.speaker}</span>` : ''}
    </button>
  </div>`;
}
function renderRail() {
  const r = state.route;
  const homeActive = r.kind === 'home';
  const homeBadge = dmMentions() + state.pending.filter((p) => p.dir === 'in').length;
  let html = `<div class="rail-item${homeActive ? ' active' : ''}" style="margin-top:4px">
      <span class="rail-pill"></span>
      <button class="rail-btn home" type="button" data-act="home" data-tip="Direct Messages" data-tip-pos="right" aria-label="Direct Messages">${LOGO_SVG}${homeBadge ? `<span class="rail-badge">${homeBadge}</span>` : ''}</button>
    </div>`;
  for (const id of state.dms) {
    const un = unreadOf('dm:' + id);
    if (!un || !un.n || (homeActive && r.dm === id)) continue;
    const u = getUser(id);
    html += `<div class="rail-item unread"><span class="rail-pill"></span>
      <button class="rail-btn" type="button" data-act="open-dm" data-uid="${esc(id)}" data-tip="${esc(u.name)}" data-tip-pos="right" style="background:transparent">${avatarHtml(id, 48, { status: false })}<span class="rail-badge">${un.m || un.n}</span></button></div>`;
  }
  if (state.config.plugins.readAllNotifications) {
    html += `<button class="rail-readall" type="button" data-act="read-all" data-tip="Mark everything as read" data-tip-pos="right">Read All</button>`;
  }
  html += '<div class="rail-sep"></div>';
  for (const key of state.order) {
    const f = serverOfFolder(key);
    if (f) {
      const servers = f.servers.map(serverById).filter(Boolean);
      if (!servers.length) continue;
      const rgb = hexRgb(f.color).join(',');
      const anyActive = servers.some((s) => (r.kind === 'server' || r.kind === 'voice') && r.serverId === s.id);
      if (f.open) {
        html += `<div class="rail-folder open" style="--folder-rgb:${rgb}"><div class="rail-item"><button class="rail-btn folder" type="button" data-act="folder" data-ctx="folder" data-fid="${esc(f.id)}" data-tip="${esc(f.name)}" data-tip-pos="right" aria-label="Close folder ${esc(f.name)}">${I.folder}</button></div>${servers.map(railServer).join('')}</div>`;
      } else {
        const un = servers.reduce((a, s) => { const x = serverUnread(s); return { n: a.n + x.n, m: a.m + x.m }; }, { n: 0, m: 0 });
        html += `<div class="rail-item${anyActive ? ' active' : ''}${un.n && !anyActive ? ' unread' : ''}"><span class="rail-pill"></span>
          <button class="rail-btn" type="button" data-act="folder" data-ctx="folder" data-fid="${esc(f.id)}" data-tip="${esc(f.name + ' — ' + servers.map((s) => s.name).join(', '))}" data-tip-pos="right" style="background:transparent">
            <span class="folder-mini" style="--folder-rgb:${rgb}">${servers.slice(0, 4).map((s) => `<span style="background:${esc(s.color)}">${esc(s.icon.slice(0, 2))}</span>`).join('')}</span>
            ${un.m ? `<span class="rail-badge">${un.m}</span>` : ''}
          </button></div>`;
      }
    } else {
      const s = serverById(key);
      if (s) html += railServer(s);
    }
  }
  // servers not in order (created later)
  for (const s of state.servers) if (!state.order.includes(s.id) && !folderOfServer(s.id)) html += railServer(s);
  html += `<div class="rail-item"><button class="rail-btn green" type="button" data-act="add-server" data-tip="Add a Server" data-tip-pos="right" aria-label="Add a Server">${I.plus}</button></div>
    <div class="rail-item"><button class="rail-btn green" type="button" data-act="discover" data-tip="Discover" data-tip-pos="right" aria-label="Discover">${I.compass}</button></div>`;
  $('rail').innerHTML = html;
}

function channelRow(ch, s) {
  const active = state.route.kind === 'server' && state.route.channelId === ch.id;
  const u = unreadOf(ch.id);
  const muted = isMuted(ch.id);
  const typing = state.config.plugins.typingIndicator && ui.typing[ch.id] && !active;
  return `<button class="ch${active ? ' active' : ''}${u && u.n && !muted && !active ? ' unread' : ''}${muted ? ' muted' : ''}" type="button" data-act="channel" data-cid="${esc(ch.id)}" data-ctx="channel" aria-current="${active ? 'page' : 'false'}">
    <span class="gly">${channelGlyph(ch)}${ch.private ? `<span class="lock">${I.lock}</span>` : ''}</span>
    <span class="nm">${esc(ch.name)}</span>
    ${typing ? `<span class="ch-typing" data-tip="${esc(getUser(ui.typing[ch.id]).name)} is typing…"><i></i><i></i><i></i></span>` : ''}
    <span class="acts">
      <span class="ico-btn" role="button" tabindex="-1" data-act="invite" data-tip="Create Invite" aria-label="Create Invite">${I.invite}</span>
      <span class="ico-btn" role="button" tabindex="-1" data-act="edit-channel" data-cid="${esc(ch.id)}" data-tip="Edit Channel" aria-label="Edit Channel">${I.gear}</span>
    </span>
    ${u && u.m && !active ? `<span class="badge">${u.m}</span>` : ''}
  </button>`;
}
function voiceRow(ch) {
  const connected = ui.voice.channelId === ch.id;
  const active = state.route.kind === 'voice' && state.route.channelId === ch.id;
  const people = voiceUsers(ch.id);
  return `<button class="ch${active ? ' active' : ''}" type="button" data-act="voice" data-cid="${esc(ch.id)}" data-ctx="channel">
      <span class="gly" style="${connected ? 'color:var(--green)' : ''}">${ch.stage ? I.stage : I.speaker}</span><span class="nm">${esc(ch.name)}${ch.stage && ui.stages && ui.stages[ch.id] && ui.stages[ch.id].live ? `<small class="st-side-topic ellip">${esc(ui.stages[ch.id].topic)}</small>` : ''}</span>${ch.stage && ui.stages && ui.stages[ch.id] && ui.stages[ch.id].live ? '<span class="st-live sm">LIVE</span>' : ''}
      <span class="acts"><span class="ico-btn" role="button" tabindex="-1" data-act="invite" data-tip="Create Invite">${I.invite}</span><span class="ico-btn" role="button" tabindex="-1" data-act="edit-channel" data-cid="${esc(ch.id)}" data-tip="Edit Channel">${I.gear}</span></span>
    </button>
    ${people.length ? `<div class="vc-users">${people.map((id) => {
      const me = id === 'you';
      const muted = me ? ui.voice.muted || ui.voice.deaf : false;
      return `<button class="vc-user${ui.speaking.has(id) ? ' speaking' : ''}" type="button" data-act="profile" data-uid="${esc(id)}" data-vuid="${esc(id)}">${avatarHtml(id, 24, { status: false })}<span class="ellip">${esc(displayName(id))}</span>
        <span class="vc-ic">${ui.live[id] || (me && ui.voice.screen) ? '<span class="live">LIVE</span>' : ''}${me && ui.voice.video ? I.video : ''}${muted ? I.micOff : ''}${me && ui.voice.deaf ? I.headOff : ''}</span></button>`;
    }).join('')}</div>` : ''}`;
}
function voiceUsers(chId) {
  const list = (ui.voiceStates[chId] || []).slice();
  if (ui.voice.channelId === chId && !list.includes('you')) list.push('you');
  return list;
}
function renderSidebar() {
  const r = state.route;
  const sb = $('sidebar');
  if (r.kind === 'home') {
    const pendingIn = state.pending.filter((p) => p.dir === 'in').length;
    sb.innerHTML = `<div class="side-head" style="padding:0"><button class="find-btn" type="button" data-act="quick-switch">Find or start a conversation</button></div>
      <div class="side-scroll">
        <button class="side-row${!r.dm ? ' active' : ''}" type="button" data-act="friends">${I.friends}<span style="flex:1">Friends</span>${pendingIn ? `<span class="badge">${pendingIn}</span>` : ''}</button>
        <button class="side-row" type="button" data-act="toast" data-msg="Message requests are empty. Nobody new has messaged you." data-icon="📨">${I.mail}<span>Message Requests</span></button>
        <button class="side-row" type="button" data-act="nitro">${I.rocket}<span style="flex:1">Nitro</span><span class="hub-new">NEW</span></button>
        <button class="side-row" type="button" data-act="shop">${I.gift}<span style="flex:1">Shop</span></button>
        <button class="side-row" type="button" data-act="quests">${I.star}<span style="flex:1">Quests</span><span class="hub-new">NEW</span></button>
        <div class="dm-head"><span>Direct Messages</span><button class="ico-btn" type="button" data-act="new-dm" data-tip="Create DM" aria-label="Create DM">${I.plus}</button></div>
        ${state.dms.slice().sort((a, b) => (isPinned('dm:' + b) ? 1 : 0) - (isPinned('dm:' + a) ? 1 : 0)).map((id) => {
          const u = getUser(id), un = unreadOf('dm:' + id);
          const active = r.dm === id;
          return `<button class="dm-row${active ? ' active' : ''}${un && un.n ? ' unread' : ''}${isPinned('dm:' + id) ? ' pinned' : ''}" type="button" data-act="open-dm" data-uid="${esc(id)}" data-ctx="user">
            ${avatarHtml(id, 32, { ring: 'var(--side)' })}
            <span class="dm-txt"><span class="dm-name ellip" style="display:block">${esc(u.name)}</span>${activityText(u) ? `<span class="dm-sub ellip" style="display:block">${esc(activityText(u))}</span>` : ''}</span>
            ${un && un.m && !active ? `<span class="badge">${un.m}</span>` : ''}
            <span class="ico-btn x" role="button" tabindex="-1" data-act="close-dm" data-uid="${esc(id)}" aria-label="Close DM">${I.x}</span>
          </button>`;
        }).join('') || '<p class="hint" style="padding:8px 18px;font-size:13px">No DMs yet. Start one from a profile.</p>'}
      </div>`;
    return;
  }
  const s = currentServer();
  if (!s) { sb.innerHTML = ''; return; }
  let html = `<button class="side-head hbtn${popoutIs('server-menu') ? ' open' : ''}" type="button" data-act="server-menu" id="serverHead" aria-label="Server menu"><span class="t ellip">${esc(s.name)}</span><span class="chev">${I.chevDown}</span></button>
    <div class="side-scroll" id="sideScroll">
      ${liveEventBanner(s)}
      <button class="side-row${state.route.kind === 'guide' ? ' active' : ''}" type="button" data-act="guide">${I.book}<span>Server Guide</span></button>
      <button class="side-row" type="button" data-act="events">${I.calendar}<span>Events</span>${serverEvents(s.id).length ? `<span style="margin-left:auto;font-size:12px;font-weight:600;color:var(--header2)">${serverEvents(s.id).length}</span>` : ''}</button>
      <button class="side-row" type="button" data-act="boosts">${badgeHtml(serverBoostBadge(s), 20)}<span>Server Boosts</span>${s.boosts ? `<span style="margin-left:auto;font-size:12px;color:#ff73fa">${s.boosts} Boosts</span>` : ''}</button>
      <div class="side-sep"></div>`;
  const pinned = state.pinnedCh.map((id) => chInfo(id)).filter((x) => x && x.server && x.server.id === s.id);
  if (pinned.length) {
    html += `<div class="cat" style="cursor:default"><span class="cat-name">${I.pin.replace('<svg', '<svg style="width:12px;height:12px"')}<span>Pinned</span></span></div>`;
    for (const p of pinned) html += p.ch.type === 'voice' ? voiceRow(p.ch) : channelRow(p.ch, s);
  }
  for (const cat of s.categories) {
    const collapsed = !!state.collapsed[cat.id];
    const visible = (collapsed ? cat.channels.filter((ch) => (state.route.channelId === ch.id) || (unreadOf(ch.id)?.n) || ui.voice.channelId === ch.id) : cat.channels).filter((ch) => !isPinned(ch.id));
    html += `<div class="cat${collapsed ? ' collapsed' : ''}" data-act="toggle-cat" data-cat="${esc(cat.id)}" data-ctx="category"><span class="cat-name">${I.chevDown}<span class="ellip">${esc(cat.name)}</span></span>
      <button class="ico-btn" type="button" data-act="create-channel" data-cat="${esc(cat.id)}" data-tip="Create Channel" aria-label="Create Channel">${I.plus}</button></div>`;
    for (const ch of visible) html += ch.type === 'voice' ? voiceRow(ch) : channelRow(ch, s);
  }
  html += '</div>';
  const prevScroll = $('sideScroll') ? $('sideScroll').scrollTop : 0;
  sb.innerHTML = html;
  if ($('sideScroll')) $('sideScroll').scrollTop = prevScroll;
}

function renderUserArea() {
  const me = getUser('you');
  const P = state.config.plugins;
  let html = '';
  if (ui.voice.channelId) {
    const info = chInfo(ui.voice.channelId);
    html += `<div class="ua-sec">
      <div class="voice-top"><div class="vt"><strong>${I.signal}Voice Connected</strong><small><a data-act="voice" data-cid="${esc(ui.voice.channelId)}" style="color:inherit">${esc(info ? info.ch.name : 'Voice')} / ${esc(info && info.server ? info.server.name : '')}</a></small>
        ${P.callTimer ? `<div class="voice-timer" id="voiceTimer">${callTime()}</div>` : ''}</div>
        <button class="ico-btn" type="button" data-act="toast" data-msg="Noise suppression is on (demo)." data-icon="🎚️" data-tip="Noise Suppression">${I.sparkle}</button>
        <button class="ico-btn" type="button" data-act="disconnect" data-tip="Disconnect" aria-label="Disconnect">${I.hang}</button></div>
      <div class="voice-btns">
        <button type="button" class="${ui.voice.video ? 'on' : ''}" data-act="toggle-video" data-tip="${ui.voice.video ? 'Turn Off Camera' : 'Turn On Camera'}">${I.video}</button>
        <button type="button" class="${ui.voice.screen ? 'on' : ''}" data-act="toggle-screen" data-tip="${ui.voice.screen ? 'Stop Streaming' : 'Share Your Screen'}">${I.screen}</button>
        <button type="button" data-act="toast" data-msg="Activities are not part of this offline demo." data-icon="🚀" data-tip="Start an Activity">${I.rocket}</button>
        <button type="button" data-act="soundboard" data-tip="Open Soundboard">${I.sound}</button>
      </div>
    </div>`;
  }
  const sub = activityText(me) || statusLabel(me.status);
  const np = nameplateInfo('you');
  html += `<div class="user-row${np.cls}">${np.video}
    <button class="me-btn" type="button" data-act="me-popout" id="meBtn">${avatarHtml('you', 32, { ring: 'var(--panel)' })}
      <span class="me-txt"><span class="me-name" style="display:block"><span class="${nameStyleAttrs('you').cls}" style="${nameStyleAttrs('you').style}">${esc(me.name)}</span></span><span class="me-sub" style="display:block"><span class="a">${esc(sub)}</span><span class="b">${esc(me.username)}</span></span></span>
    </button>
    <div class="ua-ctl">
      <span class="split"><button class="ico-btn${ui.voice.muted ? ' off' : ''}" type="button" data-act="mute" data-tip="${ui.voice.muted ? 'Unmute' : 'Mute'}" aria-pressed="${ui.voice.muted}">${ui.voice.muted ? I.micOff : I.mic}</button><button class="ico-btn chev" type="button" data-act="mic-menu" data-tip="Input Options" aria-label="Input options">${I.chevDown}</button></span>
      <span class="split"><button class="ico-btn${ui.voice.deaf ? ' off' : ''}" type="button" data-act="deafen" data-tip="${ui.voice.deaf ? 'Undeafen' : 'Deafen'}" aria-pressed="${ui.voice.deaf}">${ui.voice.deaf ? I.headOff : I.head}</button><button class="ico-btn chev" type="button" data-act="out-menu" data-tip="Output Options" aria-label="Output options">${I.chevDown}</button></span>
      <button class="ico-btn" type="button" data-act="settings" data-tip="User Settings" aria-label="User Settings">${I.gear}${newsIsNew() ? '<b class="gear-dot"></b>' : ''}</button>
    </div>
  </div>`;
  $('userArea').innerHTML = html;
}
function callTime() {
  const total = Math.max(0, Math.floor((Date.now() - ui.voice.joinedAt) / 1000));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  return (h ? h + ':' + pad2(m) : m) + ':' + pad2(s);
}
