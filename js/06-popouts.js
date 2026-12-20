'use strict';
/* ============================================================================
   Popouts: profiles, emoji/GIF/sticker picker, pins, inbox, threads
   ========================================================================== */
function statusIcon(st) {
  return `<span class="st ${st}" style="position:relative;right:auto;bottom:auto;--s:34px;background:transparent;--ring:var(--float)"><i></i></span>`;
}
function profileCard(id, o = {}) {
  const u = getUser(id);
  const s = currentServer();
  const isYou = !!u.isYou;
  const mutual = state.servers.filter((x) => x.members.includes(id));
  const bubble = u.activity && u.activity.type === 'custom' && u.status !== 'offline' && (u.activity.text || u.activity.emoji)
    ? `<div class="pf-bubble">${u.activity.emoji ? `<span class="emoji">${esc(u.activity.emoji)}</span>` : ''}<span>${esc(u.activity.text || '')}</span></div>` : '';
  const roles = s && s.members.includes(id) ? u.roles.map((r) => ROLES[r] ? `<span class="role-chip" style="--rc:${ROLES[r].color}"><i data-act="role-remove" data-uid="${esc(id)}" data-role="${r}" data-tip="Remove Role">×</i>${esc(ROLES[r].name)}${ROLES[r].icon ? ` <span class="emoji">${ROLES[r].icon}</span>` : ''}</span>` : '').join('') : '';
  const act = u.activity && u.status !== 'offline' && u.activity.type !== 'custom'
    ? `<div class="pf-sec"><h4>${u.activity.type === 'listening' ? 'Listening to Music' : 'Playing'}</h4><div class="pf-act"><span class="an-ico emoji">${u.activity.type === 'listening' ? '🎵' : '🎮'}</span><div><b>${esc(u.activity.text)}</b><small>${esc(u.activity.detail || '')}</small></div></div></div>` : '';
  const since = u.since ? new Date(u.since + 'T12:00:00').toLocaleDateString(loc(), { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  const isFriend = state.friends.includes(id);
  const topBtns = isYou
    ? `<button type="button" data-act="edit-profile" data-tip="Edit Profile" aria-label="Edit Profile">${I.edit}</button>`
    : `${!u.bot && !isFriend ? `<button type="button" data-act="add-friend-direct" data-uid="${esc(id)}" data-tip="Add Friend" aria-label="Add Friend">${I.invite}</button>` : ''}<button type="button" data-act="user-menu" data-uid="${esc(id)}" data-tip="More" aria-label="More">${I.more}</button>`;
  const ns = nameStyleAttrs(id);
  const pt = profileThemeAttrs(id);
  const pfFrame = profOf(id) && profOf(id).frame;
  const fa = pfFrame && typeof FRAME_ASSETS !== 'undefined' && FRAME_ASSETS[pfFrame];
  const fpb = fa ? (fa.pb || 90) : 0;
  return `<div class="profile${frameCls(id)}${pt.cls}" role="dialog" aria-label="${esc(u.name)} profile" style="${fa ? `--fpb:${fpb}px;` : ''}${pt.style}${o.panel ? 'width:100%;border:0;border-radius:0;box-shadow:none;max-height:none' : ''}">
    <div class="pf-banner" style="${esc(bannerStyleAttr(u.banner || u.color, u.bannerImg))}"><div class="pf-tbtns">${topBtns}</div>
      <div class="pf-av">${avatarHtml(id, 80, { ring: 'var(--popout)' })}</div>${bubble}</div>
    <div class="pf-body">
      <div class="pf-name"><span class="${ns.cls}" style="${ns.style}">${esc(displayName(id, s && s.id))}</span>${u.bot ? `<span class="tag app">${u.verified ? I.verified : ''}APP</span>` : ''}</div>
      <div class="pf-sub"><span>${esc(u.username)}</span>${u.pronouns ? `<span class="dot"></span><span>${esc(u.pronouns)}</span>` : ''}
        ${u.clan ? `<span class="tag clan"><span class="emoji">${esc(u.clan.icon)}</span>${esc(u.clan.tag)}</span>` : ''}
        ${u.badges && u.badges.length ? `<span class="pf-badges">${u.badges.map((b) => badgeHtml(b)).join('')}</span>` : ''}</div>
      ${mutual.length && !isYou ? `<div class="pf-mutual" data-tip="${esc(mutual.map((x) => x.name).join(', '))}"><span class="mm">${mutual.slice(0, 3).map((x) => `<span style="background:${esc(x.color)}">${esc(x.icon.slice(0, 2))}</span>`).join('')}</span>${plural(mutual.length, 'Mutual Server')}</div>` : ''}
      ${u.bio ? `<div class="pf-sec"><div class="pf-bio md">${md(u.bio)}</div></div>` : ''}
      ${act}
      ${o.panel && since ? `<div class="pf-sec"><h4>Member Since</h4><div class="pf-bio">${esc(since)}</div></div>` : ''}
      ${s && s.members.includes(id) ? `<div class="pf-roles">${roles}<button class="role-add" type="button" data-act="role-add" data-uid="${esc(id)}" data-tip="Add Role" aria-label="Add Role">${I.plus}</button></div>` : ''}
      ${!isYou ? `<div class="pf-sec"><h4>Note</h4><textarea class="pf-note" rows="1" data-note="${esc(id)}" placeholder="Click to add a note" maxlength="256">${esc(state.notes[id] || '')}</textarea></div>` : ''}
      ${isYou && !o.panel ? `<div class="pf-menu">
          <button class="mi" type="button" data-act="edit-profile">${I.edit}<span class="mi-l">Edit Profile</span></button>
          <div class="m-sep"></div>
          <button class="mi" type="button" data-act="status-menu">${statusIcon(u.status)}<span class="mi-l">${esc(statusLabel(u.status))}</span><span class="mi-r">${I.chevRight}</span></button>
          <button class="mi" type="button" data-act="custom-status">${I.smile}<span class="mi-l">${u.activity ? 'Edit Custom Status' : 'Set Custom Status'}</span></button>
          <div class="m-sep"></div>
          <button class="mi" type="button" data-act="toast" data-msg="There is only one account in this demo." data-icon="👤">${I.users}<span class="mi-l">Switch Accounts</span><span class="mi-r">${I.chevRight}</span></button>
          <button class="mi" type="button" data-act="copy" data-text="${esc(userSnowflake('you'))}">${I.id}<span class="mi-l">Copy User ID</span></button>
        </div>` : ''}
      ${!isYou && !o.panel ? `<form class="pf-msg" data-dm="${esc(id)}"><input placeholder="Message @${esc(u.name)}" aria-label="Message ${esc(u.name)}" maxlength="2000"></form>` : ''}
    </div>${profileEffectHtml(id)}${frameLayerHtml(id, o)}</div>`;
}
function userSnowflake(id) { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return String(1000000000000000000n + BigInt(h) * 9973n); }
function openProfile(id, anchor, placement) {
  if (popoutIs('profile:' + id)) { closePopouts(); return; }
  if (typeof openRichProfile === 'function' && id !== 'you' && state.route.kind === 'home' && state.route.dm === id) { openRichProfile(id, anchor, placement); return; }
  const pl = placement || (anchor && anchor.getBoundingClientRect && anchor.getBoundingClientRect().left > innerWidth * 0.6 ? 'left' : 'right');
  openPopout(profileCard(id), anchor, pl, { key: 'profile:' + id, onMount: bindProfile });
}
function bindProfile(el) {
  const note = el.querySelector('[data-note]');
  if (note) {
    note.addEventListener('input', () => { const t = note.value.slice(0, 256); if (t.trim()) state.notes[note.dataset.note] = t; else delete state.notes[note.dataset.note]; save(); autoGrow(note); });
    autoGrow(note);
  }
  const form = el.querySelector('.pf-msg');
  if (form) form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const inp = form.querySelector('input');
    const text = inp.value.trim();
    if (!text) return;
    const id = form.dataset.dm;
    closePopouts();
    openDm(id);
    const msg = { id: uid(), authorId: 'you', ts: Date.now(), text: prepareText(text) };
    msgs('dm:' + id).push(msg);
    save(); renderMessages({ toBottom: true });
    scheduleReplies('dm:' + id, text, msg);
  });
}
function openMePopout(anchor) {
  if (popoutIs('me')) { closePopouts(); return; }
  openPopout(profileCard('you'), anchor, 'top-start', { key: 'me', onMount: bindProfile });
}
function statusMenu(anchor) {
  const set = (st) => { state.config.profile.status = st; save(); renderUserArea(); renderSidePanel(); if (state.route.kind === 'home' && !state.route.dm) renderFriends(); closePopouts(); };
  openMenu([
    { label: 'Online', icon: statusIcon('online'), act: () => set('online') },
    { sep: true },
    { label: 'Idle', icon: statusIcon('idle'), act: () => set('idle') },
    { label: 'Do Not Disturb', sub: 'You will not receive desktop notifications', icon: statusIcon('dnd'), act: () => set('dnd') },
    { label: 'Invisible', sub: 'You will appear offline', icon: statusIcon('offline'), act: () => set('offline') }
  ], anchor, 'right', 1);
}
function customStatusModal() {
  const p = state.config.profile;
  openModal({
    title: 'Set a custom status', center: false,
    body: `<div class="field"><label for="csText">What's cookin', ${esc(p.name)}?</label><div class="prefix-input"><button type="button" id="csEmojiBtn" class="emoji" style="font-size:20px" aria-label="Choose emoji">${esc(p.customEmoji || '😀')}</button><input id="csText" maxlength="128" value="${esc(p.customText)}" placeholder="Support has arrived!"><button type="button" class="ico-btn" id="csClear" aria-label="Clear" style="width:24px;height:24px">${I.x}</button></div></div>
      <div class="field"><label>Emoji</label><div class="accent-row" id="csEmojis">${['🦀', '⚙️', '🧩', '☕', '🎮', '🎧', '💤', '🔥', '🚀', '🌙', '📚', '🛠️'].map((e) => `<button type="button" class="swatch emoji" style="--c:var(--rail);font-size:22px" data-e="${e}">${e}</button>`).join('')}</div></div>`,
    foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn" type="button" id="csSave">Save</button>`,
    onMount(l) {
      let emoji = p.customEmoji;
      l.querySelector('#csEmojis').addEventListener('click', (ev) => { const b = ev.target.closest('[data-e]'); if (b) { emoji = b.dataset.e; l.querySelector('#csEmojiBtn').textContent = emoji; } });
      l.querySelector('#csClear').addEventListener('click', () => { l.querySelector('#csText').value = ''; emoji = ''; l.querySelector('#csEmojiBtn').textContent = '😀'; });
      l.querySelector('#csSave').addEventListener('click', () => { p.customText = l.querySelector('#csText').value.trim().slice(0, 128); p.customEmoji = emoji; save(); closeModal(l); renderUserArea(); renderSidePanel(); renderMessages({ keep: true }); toast('Custom status saved.', '✨'); });
    }
  });
}

/* ---------- Emoji / GIF / Sticker picker ---------- */
let pk = null;
function openPicker(anchor, o = {}) {
  const key = 'picker:' + (o.mode || 'composer') + ':' + (o.tab || 'emoji');
  if (popoutIs(key) && !o.force) { closePopouts(); return; }
  pk = { tab: o.tab || 'emoji', mode: o.mode || 'composer', msgId: o.msgId || null, query: '', gifCat: null, gifs: null, gifTimer: 0, collapsed: new Set(), tones: false, onPick: o.onPick || null };
  const el = openPopout('<div class="picker" id="picker"></div>', anchor, o.placement || 'top-end', { key, gap: o.gap == null ? 12 : o.gap, onClose: () => { pk = null; } });
  drawPicker();
  place(el, anchor, o.placement || 'top-end', o.gap == null ? 12 : o.gap);
}
function drawPicker(keepScroll) {
  const root = $('picker');
  if (!root || !pk) return;
  const scrollTop = keepScroll && $('pkScroll') ? $('pkScroll').scrollTop : 0;
  const t = pk.tab;
  const gifPh = gifCfg('giphyKey') ? 'Search GIFs on Giphy or KLIPY' : gifCfg('klipyKey') ? 'Search KLIPY' : 'Search GIFs on Giphy';
  const ph = t === 'gif' ? gifPh : t === 'sticker' ? 'Find the perfect sticker' : 'Find the perfect emoji';
  root.innerHTML = `${pk.mode === 'composer' ? `<div class="pk-tabs" role="tablist">${[['gif', 'GIFs'], ['sticker', 'Stickers'], ['emoji', 'Emoji']].map(([k, l]) => `<button type="button" role="tab" class="${t === k ? 'on' : ''}" data-pk-tab="${k}" aria-selected="${t === k}">${l}</button>`).join('')}</div>` : ''}
    <div class="pk-head"><label class="pk-search">${I.search}<input id="pkSearch" placeholder="${ph}" value="${esc(pk.query)}" autocomplete="off" aria-label="${ph}"></label>
      ${t === 'emoji' ? `<button class="pk-tone emoji" type="button" id="pkTone" data-tip="Default Skin Tone: ${TONE_NAMES[state.skinTone]}" aria-label="Skin tone">${toned('👏')}</button>` : ''}
      ${pk.tones ? `<div class="pk-tones">${TONES.map((x, i) => `<button type="button" class="emoji${i === state.skinTone ? ' on' : ''}" data-tone="${i}" aria-label="${TONE_NAMES[i]}">${'👏' + x}</button>`).join('')}</div>` : ''}</div>
    <div class="pk-body">${t === 'emoji' && !pk.query ? `<div class="pk-rail no-scroll">${[{ id: 'freq', icon: I.clock, svg: true }].concat(EMOJI_CATS).map((c) => `<button type="button" data-pk-cat="${c.id}" data-tip="${esc(c.name || 'Frequently Used')}" data-tip-pos="right">${c.svg ? c.icon : `<span class="emoji">${c.icon}</span>`}</button>`).join('')}</div>` : ''}
      <div class="pk-scroll" id="pkScroll">${pickerBody()}</div></div>
    ${t === 'emoji' ? `<div class="pk-foot" id="pkFoot">${I.emojiSm}<span>Shift-click to pick several.</span></div>` : ''}`;
  if (keepScroll && $('pkScroll')) $('pkScroll').scrollTop = scrollTop;
  const inp = $('pkSearch');
  inp.addEventListener('input', () => {
    pk.query = inp.value; pk.gifCat = null;
    if (pk.tab === 'gif') {
      clearTimeout(pk.gifTimer);
      const gq = pk.query.trim();
      if (gq) {
        pk.gifs = { key: 'q:' + gq.toLowerCase(), loading: true };
        drawPickerBody();
        pk.gifTimer = setTimeout(() => { if (pk && pk.tab === 'gif' && pk.query.trim().toLowerCase() === gq.toLowerCase() && !pk.gifCat) startGifSearch(); }, 350);
      } else { pk.gifs = null; drawPickerBody(); }
      return;
    }
    drawPickerBody();
  });
  inp.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closePopouts(); $('composer')?.focus(); }
    if (ev.key === 'Enter') { ev.preventDefault(); const first = $('pkScroll').querySelector('[data-e],[data-gif],[data-stk]'); if (first) first.click(); }
  });
  setTimeout(() => { try { inp.focus({ preventScroll: true }); } catch { inp.focus(); } }, 0);
  $('pkScroll').addEventListener('scroll', pickerSpy, { passive: true });
  pickerSpy();
}
function drawPickerBody() {
  const body = $('pkScroll');
  if (!body) return;
  const hadRail = !!document.querySelector('#picker .pk-rail');
  const needRail = pk.tab === 'emoji' && !pk.query;
  if (hadRail !== needRail) { drawPicker(); return; }
  body.innerHTML = pickerBody();
  body.scrollTop = 0;
}
function pickerBody() {
  const q = pk.query.trim().toLowerCase();
  if (pk.tab === 'gif') {
    if (!q && !pk.gifCat) {
      const fav = state.gifFavs.length;
      return `<div class="gif-grid">
        <div class="gif-cat" data-gifcat="__fav"><div class="gif sm" style="--h:45"><span class="g-emo emoji">⭐</span></div><b>Favorites${fav ? ` (${fav})` : ''}</b></div>
        <div class="gif-cat" data-gifcat="__trend"><div class="gif sm" style="--h:200"><span class="g-emo emoji">📈</span></div><b>Trending GIFs</b></div>
        ${GIF_CATS.map((c) => `<div class="gif-cat" data-gifcat="${esc(c.q)}"><div class="gif sm" style="--h:${c.h}"><span class="g-emo emoji">${c.emo}</span></div><b>${esc(c.q)}</b></div>`).join('')}</div>
        <div class="gif-src gif-src-foot"><span>GIF search uses <a href="https://giphy.com/" target="_blank" rel="noopener noreferrer">Giphy</a>, <a href="https://klipy.com/" target="_blank" rel="noopener noreferrer">Klipy</a> and the offline library last. (Google closed the public Tenor API on June 30, 2026.) Click ☆ on a GIF to save it to Favorites.</span></div>`;
    }
    const back = pk.gifCat ? `<button class="gif-back" type="button" data-gifback>${I.chevLeft}${esc(pk.gifCat === '__fav' ? 'Favorites' : pk.gifCat === '__trend' ? 'Trending GIFs' : pk.gifCat)}</button>` : '';
    if (pk.gifCat === '__fav') {
      const favs = state.gifFavs;
      if (!favs.length) return back + `<div class="pk-empty"><span class="emoji">⭐</span>No favorite GIFs yet. Open a category or search, then click ☆ on a GIF to save it here.</div>`;
      return back + `<div class="gif-src"><span>Your favorite GIFs (${favs.length})</span><small>Click a GIF to send it again. Click ★ to remove it from Favorites.</small></div><div class="gif-grid">${favs.map(gifTileHtml).join('')}</div>`;
    }
    const key = pk.gifCat === '__trend' ? 'trend' : 'q:' + (pk.gifCat || q).toLowerCase();
    const g = pk.gifs && pk.gifs.key === key ? pk.gifs : null;
    if (!g || g.loading) return back + `<div class="pk-empty gif-wait"><span class="emoji">💫</span>Searching GIFs…</div>`;
    const src = gifSourceHtml(g.source, g.note);
    if (!g.list || !g.list.length) return back + src + `<div class="pk-empty"><span class="emoji">🔍</span>No GIFs found for “${esc(pk.gifCat || q)}”. Try "crab", "ship" or "dance".</div>`;
    return back + src + `<div class="gif-grid">${g.list.map(gifTileHtml).join('')}</div>`;
  }
  if (pk.tab === 'sticker') {
    const list = Object.entries(STICKERS).filter(([k, s]) => !q || s.name.toLowerCase().includes(q) || k.includes(q));
    if (!list.length) return `<div class="pk-empty"><span class="emoji">🔍</span>No stickers match.</div>`;
    return `<div class="pk-sec"><h5>ChudCord Web stickers</h5><div class="stk-grid">${list.map(([k, s]) => `<button type="button" data-stk="${k}" data-tip="${esc(s.name)}" data-tip-pos="top">${s.svg}</button>`).join('')}</div></div>`;
  }
  const btn = (e) => `<button type="button" class="emoji" data-e="${esc(e.c)}" data-n="${esc(e.n)}" aria-label="${esc(e.n)}">${e.c}</button>`;
  if (q) {
    const found = EMOJIS.filter((e) => e.k.includes(q) || e.n.includes(q)).filter((e, i, a) => a.findIndex((x) => x.e === e.e) === i);
    if (!found.length) return `<div class="pk-empty"><span class="emoji">🦀</span>No emoji match that search.</div>`;
    return `<div class="pk-sec"><h5>Search results</h5><div class="pk-grid">${found.map((e) => btn({ c: toned(e.e), n: e.n })).join('')}</div></div>`;
  }
  const sec = (id, name, icon, list) => `<div class="pk-sec${pk.collapsed.has(id) ? ' collapsed' : ''}" data-sec="${id}"><h5 data-pk-collapse="${id}">${icon}<span>${esc(name)}</span>${I.chevDown.replace('<svg', '<svg class="chev"')}</h5><div class="pk-grid">${list.map(btn).join('')}</div></div>`;
  let html = sec('freq', 'Frequently Used', I.clock, state.emojiFreq.map((e) => ({ c: e, n: EMOJI_BY_CHAR.get(e.replace(/[\u{1F3FB}-\u{1F3FF}]/u, '')) || 'emoji' })));
  for (const c of EMOJI_CATS) html += sec(c.id, c.name, `<span class="emoji">${c.icon}</span>`, c.list.map((e) => ({ c: toned(e.e), n: e.n })));
  return html;
}
function pickerSpy() {
  const sc = $('pkScroll');
  const rail = document.querySelector('#picker .pk-rail');
  if (!sc || !rail) return;
  let cur = 'freq';
  for (const s of sc.querySelectorAll('.pk-sec')) if (s.offsetTop - sc.scrollTop <= 40) cur = s.dataset.sec;
  rail.querySelectorAll('[data-pk-cat]').forEach((b) => b.classList.toggle('on', b.dataset.pkCat === cur));
}
function onPickerClick(ev) {
  if (!pk) return false;
  const root = ev.target.closest('#picker');
  if (!root) return false;
  const t = ev.target;
  const tab = t.closest('[data-pk-tab]');
  if (tab) { pk.tab = tab.dataset.pkTab; pk.query = ''; pk.gifCat = null; pk.gifs = null; clearTimeout(pk.gifTimer); popout.key = 'picker:' + pk.mode + ':' + pk.tab; drawPicker(); return true; }
  if (t.closest('#pkTone')) { pk.tones = !pk.tones; drawPicker(true); return true; }
  const tone = t.closest('[data-tone]');
  if (tone) { state.skinTone = Number(tone.dataset.tone); pk.tones = false; save(); drawPicker(true); return true; }
  const cat = t.closest('[data-pk-cat]');
  if (cat) { const sec = $('pkScroll').querySelector(`[data-sec="${cat.dataset.pkCat}"]`); if (sec) $('pkScroll').scrollTop = sec.offsetTop - 2; return true; }
  const col = t.closest('[data-pk-collapse]');
  if (col) { const id = col.dataset.pkCollapse; if (pk.collapsed.has(id)) pk.collapsed.delete(id); else pk.collapsed.add(id); col.parentElement.classList.toggle('collapsed'); return true; }
  const e = t.closest('[data-e]');
  if (e) {
    const emoji = e.dataset.e;
    if (pk.onPick) { pk.onPick(emoji); if (!ev.shiftKey) closePopouts(); return true; }
    if (pk.mode === 'react') { toggleReaction(pk.msgId, emoji); if (!ev.shiftKey) closePopouts(); }
    else if (pk.mode === 'burst') { const mid = pk.msgId; closePopouts(); toggleBurst(mid, emoji); }
    else { recordEmoji(emoji); insertComposer(emoji); if (!ev.shiftKey) closePopouts(); else $('pkSearch')?.focus(); }
    return true;
  }
  const gc = t.closest('[data-gifcat]');
  if (gc) {
    pk.gifCat = gc.dataset.gifcat; pk.query = '';
    const si = $('pkSearch'); if (si) si.value = '';
    clearTimeout(pk.gifTimer);
    if (pk.gifCat === '__fav') { pk.gifs = null; drawPickerBody(); }
    else { pk.gifs = { key: pk.gifCat === '__trend' ? 'trend' : 'q:' + pk.gifCat.toLowerCase(), loading: true }; drawPickerBody(); startGifSearch(); }
    return true;
  }
  if (t.closest('[data-gifback]')) { pk.gifCat = null; pk.gifs = null; pk.query = ''; $('pkSearch').value = ''; clearTimeout(pk.gifTimer); drawPickerBody(); return true; }
  const favBtn = t.closest('[data-giffav]');
  if (favBtn) { const fg = findGifById(favBtn.dataset.giffav); if (fg) { toggleGifFav(fg); drawPickerBody(); } return true; }
  const g = t.closest('[data-gif]');
  if (g) { const gif = JSON.parse(g.dataset.gif); closePopouts(); sendExtra({ gif }); return true; }
  const st = t.closest('[data-stk]');
  if (st) { closePopouts(); sendExtra({ sticker: st.dataset.stk }); return true; }
  return true;
}
function onPickerHover(ev) {
  const e = ev.target.closest('#picker [data-e]');
  const foot = $('pkFoot');
  if (!foot) return;
  if (e) foot.innerHTML = `<span class="emoji">${e.dataset.e}</span><span>:${esc(e.dataset.n)}:</span>`;
}
function insertComposer(text) {
  const ta = $('composer');
  if (!ta) return;
  const s = ta.selectionStart ?? ta.value.length, e = ta.selectionEnd ?? ta.value.length;
  ta.value = ta.value.slice(0, s) + text + ta.value.slice(e);
  const pos = s + text.length;
  ta.setSelectionRange(pos, pos);
  ui.drafts[currentChannelId()] = ta.value;
  autoGrow(ta); updateCount();
  try { ta.focus({ preventScroll: true }); } catch { ta.focus(); }
}
function sendExtra(extra) {
  const chId = currentChannelId();
  if (!chId) return;
  const msg = Object.assign({ id: uid(), authorId: 'you', ts: Date.now(), text: '' }, extra);
  if (ui.reply) { msg.replyTo = ui.reply.id; msg.replyPing = ui.reply.ping; ui.reply = null; renderComposerTop(); }
  msgs(chId).push(msg);
  save(); renderMessages({ toBottom: true });
  scheduleReplies(chId, extra.gif ? extra.gif.label : 'sticker', msg);
}

/* ---------- Pins, threads, inbox ---------- */
function openPins(anchor) {
  if (popoutIs('pins')) { closePopouts(); return; }
  const chId = currentChannelId();
  const list = msgs(chId).filter((m) => m.pinned && !m.deleted).reverse();
  const body = list.length ? list.map((m) => {
    const u = getUser(m.authorId), nc = nameColor(m.authorId);
    return `<div class="pin-item">${avatarHtml(m.authorId, 40, { status: false })}<div class="pin-acts"><button type="button" data-act="jump" data-mid="${esc(m.id)}">Jump</button><button type="button" class="x" data-act="unpin" data-mid="${esc(m.id)}" aria-label="Unpin">${I.x.replace('<svg', '<svg width="14" height="14"')}</button></div>
      <div class="m-head"><span class="m-name" style="${nc ? 'color:' + nc : ''}">${esc(u.name)}</span><span class="m-time">${esc(fmtStamp(m.ts))}</span></div><div class="m-content md">${md(m.text)}</div>${accHtml(m, { noReactions: true })}</div>`;
  }).join('') : `<div class="pop-empty"><span class="emoji">📌</span><b>This channel doesn't have any pinned messages… yet.</b>Right-click a message and choose Pin Message to keep it here.</div>`;
  openPopout(`<div class="pop-panel" style="width:420px"><div class="pop-head">${I.pin}<span class="grow">Pinned Messages</span></div><div class="pop-body">${body}</div></div>`, anchor, 'bottom-end', { key: 'pins' });
}
function openThreads(anchor) {
  if (popoutIs('threads')) { closePopouts(); return; }
  openPopout(`<div class="pop-panel" style="width:420px"><div class="pop-head">${I.thread}<span class="grow">Threads</span><button class="btn sm" type="button" data-act="toast" data-msg="Threads are not part of this offline demo." data-icon="🧵">Create</button></div>
    <div class="pop-body"><div class="pop-empty"><span class="emoji">🧵</span><b>There are no threads.</b>Stay focused on a conversation with a thread — a temporary text channel.</div></div></div>`, anchor, 'bottom-end', { key: 'threads' });
}
let inboxTab = 'foryou';
function openInbox(anchor, keep) {
  if (popoutIs('inbox') && !keep) { closePopouts(); return; }
  const mentions = [];
  for (const [chId, list] of Object.entries(state.messages)) for (const m of list || []) if (mentionsMe(m) && !m.sys) mentions.push({ m, chId });
  mentions.sort((a, b) => b.m.ts - a.m.ts);
  let body = '';
  if (inboxTab === 'reminders') {
    body = remindersHtml();
  } else if (inboxTab === 'bookmarks') {
    const items = state.saved.map(findMsg).filter(Boolean);
    body = items.length ? items.map(({ m, chId }) => {
      const info = chInfo(chId), u = getUser(m.authorId);
      return `<div class="res" data-act="jump" data-mid="${esc(m.id)}">${avatarHtml(m.authorId, 40, { status: false })}<span class="jump">Jump</span><div class="m-head"><span class="m-name" style="color:${nameColor(m.authorId) || 'var(--header)'}">${esc(u.name)}</span><span class="m-time">${info.ch.type === 'dm' ? '@' : '#'}${esc(info.ch.name)} • ${esc(fmtStamp(m.ts))}</span></div><div class="m-content md">${m.text ? md(m.text) : m.poll ? '📊 ' + esc(m.poll.q) : m.gif ? 'GIF' : 'Attachment'}</div></div>`;
    }).join('') : `<div class="pop-empty"><span class="emoji">🔖</span><b>No bookmarks yet.</b>Right-click a message and choose Save Message to keep it here.</div>`;
  } else if (inboxTab === 'mentions') {
    body = mentions.length ? mentions.slice(0, 40).map(({ m, chId }) => {
      const info = chInfo(chId), u = getUser(m.authorId);
      return `<div class="res-ch" style="margin-top:4px">${channelGlyph(info.ch)}${esc(info.ch.name)}${info.server ? `<span style="color:var(--muted);font-weight:500;margin-left:6px;font-size:12px">${esc(info.server.name)}</span>` : ''}</div>
        <div class="res" data-act="jump" data-mid="${esc(m.id)}">${avatarHtml(m.authorId, 40, { status: false })}<span class="jump">Jump</span><div class="m-head"><span class="m-name" style="color:${nameColor(m.authorId) || 'var(--header)'}">${esc(u.name)}</span><span class="m-time">${esc(fmtStamp(m.ts))}</span></div><div class="m-content md">${md(m.text)}</div></div>`;
    }).join('') : `<div class="pop-empty"><span class="emoji">📭</span><b>Nobody has mentioned you yet.</b>When someone does, it will show up here.</div>`;
  } else if (inboxTab === 'unreads') {
    const ids = Object.entries(state.unread).filter(([, u]) => u && u.n).map(([id]) => id).filter((id) => chInfo(id));
    body = ids.length ? ids.map((id) => {
      const info = chInfo(id), u = state.unread[id];
      return `<div class="res" data-act="go-channel" data-cid="${esc(id)}" style="padding-left:12px;min-height:0"><div class="m-head" style="display:flex;align-items:center;gap:6px">${info.ch.type === 'dm' ? avatarHtml(info.ch.userId, 20, { status: false }) : channelGlyph(info.ch).replace('<svg', '<svg width="18" height="18"')}<b style="color:var(--header)">${esc(info.ch.name)}</b><span class="m-time">${info.server ? esc(info.server.name) : 'Direct Message'}</span><span style="flex:1"></span>${u.m ? `<span class="badge">${u.m}</span>` : ''}<button class="btn grey sm" type="button" data-act="inbox-read" data-cid="${esc(id)}" style="min-width:0">${I.check}</button></div><div class="m-content" style="color:var(--header2);font-size:14px">${plural(u.n, 'unread message')}</div></div>`;
    }).join('') + `<button class="btn grey sm" type="button" data-act="read-all" style="width:100%;margin-top:4px">Mark All As Read</button>` : `<div class="pop-empty"><span class="emoji">✅</span><b>You're all caught up!</b>Check back later for unread messages.</div>`;
  } else {
    const pend = state.pending.filter((p) => p.dir === 'in');
    body = pend.map((p) => `<div class="res" data-act="friends" style="padding-left:62px">${avatarHtml(p.id, 40)}<div class="m-head"><span class="m-name">${esc(getUser(p.id).name)}</span><span class="m-time">Friend request</span></div><div class="m-content" style="font-size:14px">sent you a friend request. <a data-act="accept-friend" data-uid="${esc(p.id)}">Accept</a></div></div>`).join('')
      + mentions.slice(0, 6).map(({ m, chId }) => { const info = chInfo(chId); return `<div class="res" data-act="jump" data-mid="${esc(m.id)}">${avatarHtml(m.authorId, 40, { status: false })}<div class="m-head"><span class="m-name">${esc(getUser(m.authorId).name)}</span><span class="m-time">mentioned you in ${info.ch.type === 'dm' ? 'a DM' : '#' + esc(info.ch.name)} • ${esc(fmtRelative(m.ts))}</span></div><div class="m-content md" style="font-size:14px">${md(plainText(m.text).slice(0, 140))}</div></div>`; }).join('')
      || `<div class="pop-empty"><span class="emoji">🔔</span><b>Nothing new for you.</b></div>`;
  }
  const html = `<div class="pop-panel" style="width:600px"><div class="pop-head">${I.inbox}<span class="grow">Inbox</span><div class="pop-tabs">${[['foryou', 'For You'], ['unreads', 'Unreads'], ['mentions', 'Mentions'], ['bookmarks', 'Bookmarks'], ['reminders', 'Reminders' + (dueReminders().length ? ` (${dueReminders().length})` : '')]].map(([k, l]) => `<button type="button" class="${inboxTab === k ? 'on' : ''}" data-act="inbox-tab" data-tab="${k}">${l}</button>`).join('')}</div></div><div class="pop-body">${body}</div></div>`;
  if (keep && popout && popout.key === 'inbox') { popout.el.innerHTML = html; place(popout.el, popout.anchor, 'bottom-end'); return; }
  openPopout(html, anchor, 'bottom-end', { key: 'inbox' });
}
function openSoundboard(anchor) {
  if (popoutIs('sb')) { closePopouts(); return; }
  const sounds = [['crab', '🦀', 'Crab'], ['drum', '🥁', 'Ba dum tss'], ['fanfare', '🎺', 'Fanfare'], ['ding', '🔔', 'Ding'], ['boom', '💥', 'Boom'], ['sad', '🎻', 'Sad trombone'], ['ping', '📎', 'Ping'], ['join', '🚪', 'Knock knock']];
  openPopout(`<div class="pop-panel" style="width:340px"><div class="pop-head">${I.sound}<span class="grow">Soundboard</span></div><div class="pop-body"><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${sounds.map(([k, e, n]) => `<button class="btn grey" type="button" data-act="play-sound" data-snd="${k}" style="justify-content:flex-start"><span class="emoji" style="font-size:18px">${e}</span>${esc(n)}</button>`).join('')}</div><p class="hint" style="font-size:12px;margin-top:10px">Sounds are synthesized in your browser and only you hear them.</p></div></div>`, anchor, 'top-start', { key: 'sb' });
}

/* ============================================================================
   Context menus
   ========================================================================== */
const devItem = (label, value) => state.config.advanced.devMode ? [{ sep: true }, { label, icon: I.id, act: () => copyText(value, 'ID copied!') }] : [];
function messageMenu(mid, at, placement = 'point') {
  const f = findMsg(mid);
  if (!f) return;
  const m = f.m, own = m.authorId === 'you';
  if (m.sys) { openMenu([{ label: 'Copy Text', icon: I.copy, act: () => copyText(document.querySelector(`[data-mid="${mid}"] .m-content`)?.innerText || '') }, ...devItem('Copy Message ID', snowflakeFor(m))], at, placement); return; }
  if (m.deleted) {
    openMenu([
      { label: 'Remove Message History', icon: I.trash, danger: true, act: () => { state.messages[f.chId] = msgs(f.chId).filter((x) => x.id !== mid); save(); renderMessages({ keep: true }); } },
      { label: 'Copy Text', icon: I.copy, act: () => copyText(plainText(m.text)) },
      ...devItem('Copy Message ID', snowflakeFor(m))
    ], at, placement);
    return;
  }
  const hasReactions = Object.values(m.reactions || {}).some((u) => Array.isArray(u) && u.length);
  openMenu([
    { quick: state.emojiFreq.slice(0, 4), onQuick: (e) => toggleReaction(mid, e) },
    { label: 'Add Reaction', icon: I.smile, submenu: (btn) => { closeMenus(); openPicker(btn, { mode: 'react', msgId: mid, placement: 'right', gap: 6 }); } },
    { label: 'Add Super Reaction', icon: I.sparkle, submenu: (btn) => { closeMenus(); openPicker(btn, { mode: 'burst', msgId: mid, placement: 'right', gap: 6 }); } },
    own ? { label: 'Edit Message', icon: I.edit, act: () => startEdit(mid) } : null,
    { label: 'Reply', icon: I.reply, act: () => startReply(mid) },
    { label: 'Forward', icon: I.forward, act: () => forwardModal(mid) },
    !f.chId.startsWith('th:') && !f.chId.startsWith('dm:') ? (m.threadId ? { label: 'Open Thread', icon: I.thread, act: () => openThread(m.threadId) } : { label: 'Create Thread', icon: I.thread, act: () => threadNameModal({ parent: f.chId, starter: mid }) }) : null,
    { sep: true },
    m.text ? { label: 'Copy Text', icon: I.copy, act: () => copyText(plainText(m.text)) } : null,
    hasReactions ? { label: 'View Reactions', icon: I.smile, act: () => reactionsModal(mid) } : null,
    { label: m.pinned ? 'Unpin Message' : 'Pin Message', icon: I.pin, act: () => togglePin(mid) },
    { label: 'Mark Unread', icon: I.mail, act: () => markUnreadFrom(mid) },
    { label: state.saved.includes(mid) ? 'Remove Bookmark' : 'Bookmark Message', icon: I.bookmark, act: () => toggleBookmark(mid) },
    { label: 'Remind Me', icon: I.clock, submenu: REMIND_OPTS.map(([l, ms]) => ({ label: l, act: () => addReminder(mid, ms) })) },
    { label: 'Copy Message Link', icon: I.link, act: () => copyText(msgLink(m, f.chId), 'Link copied!') },
    { label: 'Speak Message', icon: I.speaker, act: () => speak(m) },
    own ? { sep: true } : null,
    own ? { label: 'Delete Message', icon: I.trash, danger: true, act: () => deleteMsg(mid) } : null,
    ...devItem('Copy Message ID', snowflakeFor(m))
  ], at, placement);
}
function toggleBookmark(mid) {
  if (state.saved.includes(mid)) { state.saved = state.saved.filter((x) => x !== mid); toast('Removed from Bookmarks.', '🔖'); }
  else { state.saved.unshift(mid); toast('Bookmarked. Find it in Inbox → Bookmarks (Ctrl+I).', '🔖'); }
  save();
}
function snowflakeFor(m) { return userSnowflake(m.id + m.ts); }
function startReply(mid) {
  const f = findMsg(mid);
  if (!f || f.m.deleted) return;
  if (currentChannelId() !== f.chId) return;
  ui.editingId = null;
  ui.reply = { id: mid, ping: f.m.authorId !== 'you' && !state.config.plugins.noReplyMention };
  renderComposerTop();
  $('composer')?.focus();
}
function channelMenu(chId, at) {
  const info = chInfo(chId);
  if (!info) return;
  const ch = info.ch, s = info.server;
  const u = unreadOf(chId);
  const level = (state.notifLevel || {})[chId] || 'default';
  const setLevel = (l) => { state.notifLevel = state.notifLevel || {}; state.notifLevel[chId] = l; save(); };
  const cat = info.cat;
  openMenu([
    { label: 'Mark As Read', icon: I.check, disabled: !(u && u.n), act: () => { markRead(chId); renderRail(); renderSidebar(); updateTitle(); } },
    { sep: true },
    { label: 'Invite People', icon: I.invite, brand: true, act: () => inviteModal() },
    { label: 'Copy Link', icon: I.link, act: () => copyText(`https://rustcord.invalid/channels/${s.id}/${chId}`, 'Link copied!') },
    { sep: true },
    { label: 'Mute Channel', check: !!state.muted[chId], act: () => { if (state.muted[chId]) delete state.muted[chId]; else state.muted[chId] = true; save(); renderAll(); } },
    ch.type !== 'voice' ? { label: 'Notification Settings', sub: { default: 'Use Category Default', all: 'All Messages', mentions: 'Only @mentions', nothing: 'Nothing' }[level], submenu: [
      { label: 'Use Category Default', radio: level === 'default', act: () => setLevel('default') },
      { label: 'All Messages', radio: level === 'all', act: () => setLevel('all') },
      { label: 'Only @mentions', radio: level === 'mentions', act: () => setLevel('mentions') },
      { label: 'Nothing', radio: level === 'nothing', act: () => setLevel('nothing') }
    ] } : null,
    { sep: true },
    { label: isPinned(chId) ? 'Unpin Channel' : 'Pin Channel', icon: I.pin, act: () => togglePinCh(chId) },
    { label: 'Move to…', icon: I.folder, submenu: s.categories.filter((c) => c !== cat).map((c) => ({ label: c.name, act: () => moveChannelTo(chId, c.id) })).concat(s.categories.length < 2 ? [{ label: 'No other categories', disabled: true }] : []) },
    { label: 'Edit Channel', icon: I.gear, act: () => editChannelModal(chId) },
    { label: 'Duplicate Channel', icon: I.copy, act: () => { const copy = Object.assign({}, ch, { id: slug(ch.name) + '-' + uid().slice(-5), name: ch.name }); cat.channels.splice(cat.channels.indexOf(ch) + 1, 0, copy); rebuildIndex(); save(); renderSidebar(); toast(`Duplicated ${ch.type === 'voice' ? '' : '#'}${ch.name}.`, '📄'); } },
    { label: 'Delete Channel', icon: I.trash, danger: true, act: () => deleteChannel(chId) },
    ...devItem('Copy Channel ID', userSnowflake(chId))
  ], at);
}
function categoryMenu(catId, at) {
  const s = currentServer();
  const cat = s && s.categories.find((c) => c.id === catId);
  if (!cat) return;
  openMenu([
    { label: 'Mark As Read', icon: I.check, act: () => { cat.channels.forEach((c) => markRead(c.id)); renderRail(); renderSidebar(); updateTitle(); } },
    { sep: true },
    { label: 'Collapse Category', check: !!state.collapsed[catId], act: () => { state.collapsed[catId] = !state.collapsed[catId]; save(); renderSidebar(); } },
    { label: 'Collapse All Categories', act: () => { s.categories.forEach((c) => { state.collapsed[c.id] = true; }); save(); renderSidebar(); } },
    { sep: true },
    { label: 'Create Channel', icon: I.plus, act: () => createChannelModal(catId) },
    { label: 'Edit Category', icon: I.edit, act: () => categoryModal(catId) },
    { label: 'Delete Category', icon: I.trash, danger: true, disabled: cat.channels.length > 0, sub: cat.channels.length ? 'Move or delete its channels first' : '', act: () => { s.categories = s.categories.filter((c) => c.id !== catId); save(); renderSidebar(); } },
    ...devItem('Copy Category ID', userSnowflake(catId))
  ], at);
}
function userMenu(id, at, placement = 'point') {
  const u = getUser(id);
  const s = currentServer();
  const isFriend = state.friends.includes(id);
  const blocked = state.blocked.includes(id);
  const items = [
    { label: 'Profile', icon: I.user, act: () => openProfile(id, at instanceof Element ? at : { left: at.x, top: at.y, right: at.x, bottom: at.y, width: 0, height: 0 }) },
    currentChannelId() ? { label: 'Mention', icon: I.at, act: () => insertComposer('@' + u.name + ' ') } : null
  ];
  if (id !== 'you') {
    items.push({ label: 'Message', icon: I.chat, act: () => openDm(id) });
    if (state.dms.includes(id)) items.push({ label: isPinned('dm:' + id) ? 'Unpin DM' : 'Pin DM', icon: I.pin, act: () => togglePinCh('dm:' + id) });
    items.push({ label: 'Call', icon: I.phone, act: () => toast(`Calling ${u.name} is not part of this offline demo.`, '📞') });
    items.push({ label: 'Add Note', icon: I.edit, sub: 'Only visible to you', act: () => openProfile(id, at instanceof Element ? at : { left: at.x, top: at.y, right: at.x, bottom: at.y, width: 0, height: 0 }) });
    items.push({ sep: true });
    if (!u.bot) items.push(isFriend ? { label: 'Remove Friend', danger: true, act: () => removeFriend(id) } : { label: 'Add Friend', act: () => addFriendDirect(id) });
    items.push({ label: blocked ? 'Unblock' : 'Block', danger: !blocked, act: () => toggleBlock(id) });
  } else {
    items.push({ label: 'Edit Server Profile', icon: I.edit, act: () => openProfileStudio() });
  }
  if (s && s.members.includes(id)) {
    items.push({ sep: true });
    items.push({ label: 'Roles', submenu: Object.entries(ROLES).map(([rid, r]) => ({ label: r.name, check: getUser(id).roles.includes(rid), keepOpen: true, act: () => toggleRole(id, rid) })) });
  }
  items.push(...moderationItems(id, s));
  items.push(...devItem('Copy User ID', userSnowflake(id)));
  openMenu(items, at, placement);
}
function serverMenu(sid, at, placement = 'point') {
  const s = serverById(sid);
  if (!s) return;
  openMenu([
    { label: 'Mark As Read', icon: I.check, act: () => { textChannels(s).forEach((c) => markRead(c.id)); renderRail(); renderSidebar(); updateTitle(); } },
    { sep: true },
    { label: 'Invite People', icon: I.invite, brand: true, act: () => inviteModal(sid) },
    { sep: true },
    { label: 'Mute Server', check: !!state.muted[sid], act: () => { if (state.muted[sid]) delete state.muted[sid]; else state.muted[sid] = true; save(); renderAll(); } },
    { label: 'Hide Muted Channels', check: !!state.hideMuted, act: () => { state.hideMuted = !state.hideMuted; save(); renderSidebar(); } },
    { sep: true },
    { label: 'Move to…', icon: I.folder, submenu: [{ label: 'New Folder', icon: I.plus, act: () => moveServerTo(sid, 'new') }].concat(state.folders.filter((f) => !f.servers.includes(sid)).map((f) => ({ label: f.name, icon: `<span style="width:12px;height:12px;border-radius:4px;background:${esc(f.color)};display:inline-block"></span>`, act: () => moveServerTo(sid, f.id) })), folderOfServer(sid) ? [{ sep: true }, { label: 'Remove from Folder', act: () => moveServerTo(sid, 'none') }] : []) },
    { label: 'Server Boosts', icon: I.boost, act: () => openServerBoosts(sid) },
    { label: 'Server Settings', icon: I.gear, act: () => openServerSettings(sid) },
    { label: 'Create Channel', icon: I.plus, act: () => { if (state.route.serverId !== sid) selectServer(sid); createChannelModal(s.categories[0]?.id); } },
    { label: 'Create Category', icon: I.folder, act: () => { if (state.route.serverId !== sid) selectServer(sid); categoryModal(null); } },
    { sep: true },
    { label: 'Leave Server', icon: I.logout, danger: true, act: () => leaveServer(sid) },
    ...devItem('Copy Server ID', userSnowflake(sid))
  ], at, placement);
}
function serverDropdown(anchor) {
  const s = currentServer();
  if (!s) return;
  const el = openMenu([
    { label: 'Server Boosts', icon: I.boost, act: () => openServerBoosts(s.id), iconRight: '' },
    { sep: true },
    { label: 'Invite People', icon: I.invite, brand: true, act: () => inviteModal() },
    { label: 'Server Settings', icon: I.gear, act: () => openServerSettings(s.id) },
    { label: 'Create Channel', icon: I.plus, act: () => createChannelModal(s.categories[0]?.id) },
    { label: 'Create Category', icon: I.folder, act: () => categoryModal(null) },
    { label: 'Create Event', icon: I.calendar, act: () => createEventModal() },
    { label: 'App Directory', icon: I.apps, act: () => openServerSettings(s.id, 'appdir') },
    { sep: true },
    { label: 'Notification Settings', icon: I.bell, act: () => toast('Notification settings for servers are demo-only. Right-click a channel to mute it.', '🔔') },
    { label: 'Privacy Settings', icon: I.shield, act: () => toast('Privacy settings are demo-only.', '🛡️') },
    { sep: true },
    { label: 'Edit Per-server Profile', icon: I.edit, act: () => openProfileStudio() },
    { label: 'Hide Muted Channels', check: !!state.hideMuted, act: () => { state.hideMuted = !state.hideMuted; save(); renderSidebar(); } },
    { sep: true },
    { label: 'Leave Server', icon: I.logout, danger: true, act: () => leaveServer(s.id) }
  ], anchor, 'bottom-start');
  el.style.width = (anchor.offsetWidth - 16) + 'px';
  el.style.left = (anchor.getBoundingClientRect().left + 8) + 'px';
  anchor.classList.add('open');
  const obs = new MutationObserver(() => { if (!el.isConnected) { anchor.classList.remove('open'); obs.disconnect(); } });
  obs.observe(document.getElementById('layers'), { childList: true });
}

/* ---------- Friend + role helpers ---------- */
function removeFriend(id) {
  const u = getUser(id);
  confirmModal({ title: `Remove '${u.name}'`, html: `<p>Are you sure you want to remove <b>${esc(u.name)}</b> from your friends?</p>`, confirm: 'Remove Friend', danger: true, onConfirm: () => { state.friends = state.friends.filter((x) => x !== id); save(); renderAll(); toast(`${u.name} was removed from your friends.`, '👋'); } });
}
function addFriendDirect(id) {
  if (state.friends.includes(id) || state.pending.some((p) => p.id === id)) { toast('Friend request already sent.', '📮'); return; }
  state.pending.push({ id, dir: 'out' }); save();
  toast(`Friend request sent to ${getUser(id).name}.`, '📮');
  later(() => { if (state.pending.some((p) => p.id === id && p.dir === 'out')) acceptFriend(id); }, 3000);
}
function toggleBlock(id) {
  const u = getUser(id);
  if (state.blocked.includes(id)) { state.blocked = state.blocked.filter((x) => x !== id); save(); renderAll(); toast(`${u.name} was unblocked.`, '✅'); return; }
  confirmModal({ title: `Block ${u.name}?`, html: `<p>They won't be able to message you, and their messages will be hidden in chat. Blocking also removes them from your friends.</p>`, confirm: 'Block', danger: true, onConfirm: () => { state.blocked.push(id); state.friends = state.friends.filter((x) => x !== id); save(); renderAll(); toast(`${u.name} was blocked.`, '🚫'); } });
}
function toggleRole(id, rid) {
  const roles = getUser(id).roles.slice();
  const i = roles.indexOf(rid);
  if (i >= 0) roles.splice(i, 1); else roles.push(rid);
  state.roleEdits[id] = roles;
  save();
  renderSidePanel(); renderMessages({ keep: true });
  if (popout && popout.key === 'profile:' + id) { const a = popout.anchor; closePopouts(); openProfile(id, a); }
}
function roleAddMenu(id, anchor) {
  const roles = getUser(id).roles;
  const avail = Object.entries(ROLES).filter(([rid]) => !roles.includes(rid));
  if (!avail.length) { toast('They already have every role.', '🎖️'); return; }
  openMenu(avail.map(([rid, r]) => ({ label: r.name, icon: `<span style="width:12px;height:12px;border-radius:50%;background:${r.color};display:inline-block"></span>`, act: () => toggleRole(id, rid) })), anchor, 'right', 1);
}
