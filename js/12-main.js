'use strict';
/* ============================================================================
   Events
   ========================================================================== */
const midOf = (el) => el.closest('[data-mid]')?.dataset.mid;
function anchorRectAt(x, y) { return { left: x, top: y, right: x, bottom: y, width: 0, height: 0 }; }
function jumpTo(mid) {
  const f = findMsg(mid);
  if (!f) { toast('That message no longer exists.', '🔍'); return; }
  closePopouts();
  if (f.chId.startsWith('th:')) { const t = state.threads[f.chId]; if (!t) return; if (currentChannelId() !== t.parent) selectChannel(t.parent); openThread(t.id, mid); return; }
  if (currentChannelId() !== f.chId) selectChannel(f.chId);
  ui.flash = mid;
  renderMessages({ jumpTo: mid });
  setTimeout(() => { if (ui.flash === mid) ui.flash = null; }, 2200);
}
const ACTIONS = {
  'nav-back'() { if (!ui.history.length) return; ui.future.push(clone(state.route)); go(ui.history.pop(), { noHistory: true }); },
  'nav-forward'() { if (!ui.future.length) return; ui.history.push(clone(state.route)); go(ui.future.pop(), { noHistory: true }); },
  inbox(el) { openInbox(el); },
  'inbox-tab'(el) { inboxTab = el.dataset.tab; openInbox(null, true); },
  'inbox-read'(el, ev) { ev.stopPropagation(); markRead(el.dataset.cid); renderRail(); renderSidebar(); updateTitle(); openInbox(null, true); },
  help() { toast('Help: right-click things, press Ctrl+K, Ctrl+/ for shortcuts, or type /help in any channel.', '❓'); },
  home() { goHome(); },
  server(el) { selectServer(el.dataset.sid); },
  folder(el) {
    const f = serverOfFolder(el.dataset.fid);
    if (!f) return;
    if (!state.config.plugins.betterFolders && f.open) { toast('Turn on BetterFolders to close folders.', '📁'); return; }
    f.open = !f.open; save(); renderRail();
  },
  'add-server'() { createServerModal(); },
  discover() { if (typeof openHub === 'function') openHub('discover'); },
  'edit-profile'() { if (settingsEl) closeSettings(); if (shopEl) closeShop(); if (typeof closeHub === 'function') closeHub(); openProfileStudio(); },
  nitro() { openHub('nitro'); },
  quests() { openHub('quests'); },
  'rich-profile'(el, ev) { if (ev) ev.stopPropagation(); openRichProfile(el.dataset.uid, el); },
  'read-all'() {
    const had = Object.keys(state.unread).length;
    state.unread = {}; ui.newBar = {}; ui.newDivider = {};
    save(); renderAll(); closePopouts();
    toast(had ? 'Marked everything as read.' : 'You are already caught up.', '✅');
  },
  'open-dm'(el, ev) { ev.stopPropagation(); openDm(el.dataset.uid); },
  'close-dm'(el, ev) {
    ev.stopPropagation();
    const id = el.dataset.uid;
    state.dms = state.dms.filter((x) => x !== id);
    save();
    if (state.route.kind === 'home' && state.route.dm === id) go({ kind: 'home' }, { noHistory: true }); else renderSidebar();
  },
  friends() { closePopouts(); go({ kind: 'home' }); },
  'new-dm'() { newDmModal(); },
  'quick-switch'() { quickSwitcher(); },
  toast(el) { toast(el.dataset.msg || 'Not part of this demo.', el.dataset.icon || '✨'); },
  copy(el) { copyText(el.dataset.text || '', 'ID copied!'); closePopouts(); },
  'server-menu'(el) { if (menuStack.length && el.classList.contains('open')) { closeMenus(); return; } serverDropdown(el); },
  events() { eventsModal(); },
  'event-create'() { closeTopModal(); createEventModal(); },
  'event-start'(el) { startEvent(el.dataset.eid); },
  'event-end'(el) { endEvent(el.dataset.eid); },
  'event-join'(el, ev) { ev.stopPropagation(); const e = state.events.find((x) => x.id === el.dataset.eid); if (e && e.loc.channelId && chInfo(e.loc.channelId)) { closeTopModal(); joinVoice(e.loc.channelId); } },
  'event-interest'(el) { const e = state.events.find((x) => x.id === el.dataset.eid); if (!e) return; e.interested = e.interested || []; if (e.interested.includes('you')) e.interested = e.interested.filter((x) => x !== 'you'); else e.interested.push('you'); save(); refreshEventsModal(); },
  'event-menu'(el) { eventMenu(el.dataset.eid, el); },
  'stage-start'(el) { stageStartModal(el.dataset.cid); },
  'stage-hand'(el) { const st = stageState(el.dataset.cid); if (st.hands.has('you')) st.hands.delete('you'); else { st.hands.add('you'); toast('Hand raised. A Stage moderator can invite you to speak (you are one, so you can also press Become a Speaker).', '✋'); } refreshVoiceViews(); },
  'stage-speak'(el) { const st = stageState(el.dataset.cid); st.speakers.add('you'); st.hands.delete('you'); refreshVoiceViews(); },
  'stage-audience'(el) { const st = stageState(el.dataset.cid); st.speakers.delete('you'); refreshVoiceViews(); },
  'stage-end'(el) { const cid = el.dataset.cid; confirmModal({ title: 'End Stage', danger: true, confirm: 'End Stage', html: '<p>This ends the Stage for everyone. The channel stays, ready for next time.</p>', onConfirm() { const st = stageState(cid); st.live = false; st.topic = ''; st.speakers.clear(); st.hands.clear(); state.events.filter((e) => e.status === 'active' && e.loc.channelId === cid).forEach((e) => { e.status = 'ended'; }); save(); refreshVoiceViews(); renderSidebar(); } }); },
  'reminder-done'(el, ev) { ev.stopPropagation(); const r = state.reminders.find((x) => x.id === el.dataset.rid); if (r) r.done = true; save(); renderTitlebar(); openInbox(null, true); },
  'reminder-snooze'(el, ev) { ev.stopPropagation(); const r = state.reminders.find((x) => x.id === el.dataset.rid); if (r) { r.due = Date.now() + 1800000; r.notified = false; } save(); renderTitlebar(); openInbox(null, true); },
  guide() { const s = currentServer(); if (s) go({ kind: 'guide', serverId: s.id }); },
  'guide-hello'() { const s = currentServer(); const c = s && textChannels(s)[0]; if (c) { ui.drafts[c.id] = ui.drafts[c.id] || 'Hello everyone! 👋'; selectChannel(c.id); } },
  'guide-profile'() { openSettings('profiles'); },
  'guide-invite'() { const s = currentServer(); if (s) { s.guide = Object.assign({}, s.guide, { invited: true }); save(); inviteModal(s.id); if (state.route.kind === 'guide') renderGuide(); } },
  'guide-settings'() { const s = currentServer(); if (s) openServerSettings(s.id); },
  'vm-start'() { startVoiceMessage(); },
  'dismiss-eph'(el) { const f = findMsg(el.dataset.mid); if (f) { state.messages[f.chId] = msgs(f.chId).filter((x) => x.id !== f.m.id); save(); renderMessages({ keep: true }); } },
  'vm-cancel'() { cancelVoiceMessage(); },
  'vm-send'() { finishVoiceMessage(false); },
  'vm-play'(el) { vmPlay(el.dataset.mid); },
  'vm-speed'() { vmPlayer.speed = vmPlayer.speed === 1 ? 1.5 : vmPlayer.speed === 1.5 ? 2 : 1; if (vmPlayer.audio) vmPlayer.audio.playbackRate = vmPlayer.speed; document.querySelectorAll('.vm-speed').forEach((b) => { b.textContent = vmPlayer.speed + 'x'; }); },
  'vm-seek'(el, ev) { if (vmPlayer.mid !== el.dataset.mid) vmPlay(el.dataset.mid); const a = vmPlayer.audio; if (!a) return; const r = el.getBoundingClientRect(); const frac = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)); const f = findMsg(el.dataset.mid); const d = isFinite(a.duration) && a.duration ? a.duration : (f ? f.m.voice.dur : 0); a.currentTime = frac * d; vmSync(); },
  boosts() { boostsModal(); },
  'toggle-cat'(el) { const id = el.dataset.cat; state.collapsed[id] = !state.collapsed[id]; save(); renderSidebar(); },
  'create-channel'(el, ev) { ev.stopPropagation(); createChannelModal(el.dataset.cat); },
  channel(el) { selectChannel(el.dataset.cid); },
  voice(el) { joinVoice(el.dataset.cid); },
  'join-voice'(el) { joinVoice(el.dataset.cid); },
  invite(el, ev) { ev.stopPropagation(); inviteModal(); },
  'edit-channel'(el, ev) { ev.stopPropagation(); editChannelModal(el.dataset.cid || currentChannelId()); },
  'me-popout'(el) { openMePopout(el); },
  'status-menu'(el) { statusMenu(el); },
  'custom-status'() { closePopouts(); customStatusModal(); },
  mute() { toggleMute(); },
  deafen() { toggleDeafen(); },
  'mic-menu'(el) {
    openMenu([
      { label: 'Input Device', sub: 'Default', submenu: [{ label: 'Default', radio: true }, { label: 'Microphone (Demo)', radio: false, act: () => toast('Demo device selected.', '🎙️') }] },
      { label: 'Input Profile', sub: 'Voice Isolation', submenu: [{ label: 'Voice Isolation', radio: true }, { label: 'Studio', radio: false }, { label: 'Custom', radio: false }] },
      { sep: true },
      { label: 'Voice Settings', icon: I.gear, act: () => openSettings('voice') }
    ], el, 'top-start');
  },
  'out-menu'(el) {
    openMenu([
      { label: 'Output Device', sub: 'Default', submenu: [{ label: 'Default', radio: true }, { label: 'Speakers (Demo)', radio: false }] },
      { sep: true },
      { label: 'Voice Settings', icon: I.gear, act: () => openSettings('voice') }
    ], el, 'top-start');
  },
  settings(el) { openSettings(el.dataset.sec || null); },
  shop() { openShop(); },
  disconnect() { disconnectVoice(); },
  'toggle-video'() { toggleVideo(); },
  'toggle-screen'() { toggleScreen(); },
  soundboard(el) { openSoundboard(el); },
  'play-sound'(el) { playTone(el.dataset.snd); },
  'nav-toggle'() { document.body.classList.toggle('nav-open'); syncScrim(); },
  topic() { topicModal(); },
  threads(el) { openThreadsPopout($('threadsBtn') || el); },
  'open-thread'(el, ev) { ev.stopPropagation(); closePopouts(); const t = state.threads[el.dataset.tid]; if (!t) return; if (currentChannelId() !== t.parent) selectChannel(t.parent); openThread(t.id); },
  'close-thread'() { closeThread(); },
  'thread-menu'(el) { threadMenu(el.dataset.tid, el); },
  'new-thread'() { closePopouts(); threadNameModal({ parent: currentChannelId() }); },
  'new-post'() { newPostModal(($('forumSearch') && $('forumSearch').value.trim()) || ''); },
  'forum-tag'(el) { forumTag = forumTag === el.dataset.tag ? null : el.dataset.tag; renderForumTags(); renderForumList(); },
  burst(el) { toggleBurst(midOf(el), el.dataset.emoji); },
  'super-react'(el) { const mid = midOf(el); el.closest('.msg')?.classList.add('tools'); openPicker(el, { mode: 'burst', msgId: mid, placement: el.closest('.m-tools') ? 'left' : 'top-start', gap: 8 }); if (popout) popout.onClose = () => { document.querySelectorAll('.msg.tools').forEach((x) => x.classList.remove('tools')); pk = null; }; },
  'create-thread'(el) { const f = findMsg(midOf(el)); if (f) threadNameModal({ parent: f.chId, starter: f.m.id }); },
  'tp-emoji'(el) { openPicker(el, { mode: 'pick', placement: 'top-end', onPick: (e) => { const ta = $('tpComposer'); if (!ta) return; const p = ta.selectionStart ?? ta.value.length; ta.value = ta.value.slice(0, p) + e + ta.value.slice(ta.selectionEnd ?? p); ta.focus(); ta.setSelectionRange(p + e.length, p + e.length); recordEmoji(e); } }); },
  'att-expand'(el) { ui.expanded = ui.expanded || new Set(); const k = midOf(el) + el.dataset.aid; if (ui.expanded.has(k)) ui.expanded.delete(k); else ui.expanded.add(k); renderMessages({ keep: true }); },
  wave(el) { const chId = currentChannelId(); if (!chId) return; msgs(chId).push({ id: uid(), authorId: 'you', ts: Date.now(), text: '👋' }); save(); renderMessages({ toBottom: true }); },
  'notif-menu'(el) {
    const chId = currentChannelId();
    const level = (state.notifLevel || {})[chId] || 'default';
    const set = (l) => { state.notifLevel = state.notifLevel || {}; state.notifLevel[chId] = l; save(); };
    openMenu([
      { label: state.muted[chId] ? 'Unmute Channel' : 'Mute Channel', icon: state.muted[chId] ? I.bell : I.bellOff, act: () => { if (state.muted[chId]) delete state.muted[chId]; else state.muted[chId] = true; save(); renderAll(); } },
      { sep: true },
      { label: 'Use Category Default', radio: level === 'default', act: () => set('default') },
      { label: 'All Messages', radio: level === 'all', act: () => set('all') },
      { label: 'Only @mentions', radio: level === 'mentions', act: () => set('mentions') },
      { label: 'Nothing', radio: level === 'nothing', act: () => set('nothing') }
    ], el, 'bottom-end');
  },
  pins(el) { openPins($('pinsBtn') || el); },
  unpin(el, ev) { ev.stopPropagation(); const mid = el.dataset.mid; const f = findMsg(mid); if (f) { f.m.pinned = false; save(); renderMessages({ keep: true }); openPins($('pinsBtn')); openPins($('pinsBtn')); } },
  'toggle-members'() {
    if (innerWidth <= 1240) { ui.membersOpen = true; ui.search.open = false; document.body.classList.toggle('members-drawer'); renderSidePanel(); syncScrim(); }
    else { if (ui.search.open) { ui.search.open = false; ui.membersOpen = true; } else ui.membersOpen = !ui.membersOpen; renderSidePanel(); }
    const b = $('membersBtn'); if (b) b.classList.toggle('on', ui.membersOpen);
  },
  'clear-search'() { if (!ui.search.query) { $('searchInput')?.focus(); return; } ui.search = { query: '', open: false, results: null }; const i = $('searchInput'); if (i) { i.value = ''; i.parentElement.classList.remove('has'); } const c = document.querySelector('#searchBox .clr'); if (c) c.innerHTML = I.search; renderSidePanel(); },
  'close-search'() { ACTIONS['clear-search'](); },
  'dm-call'(el) { const info = chInfo(currentChannelId()); toast(`${el.dataset.video ? 'Video calling' : 'Calling'} ${info ? info.ch.name : ''} is not part of this offline demo. Try a server voice channel.`, el.dataset.video ? '📹' : '📞'); },
  profile(el, ev) {
    ev.stopPropagation();
    const id = el.dataset.uid;
    const pl = el.dataset.pop || (el.closest('.members,.results,.active-now') ? 'left' : undefined);
    openProfile(id, el, pl);
  },
  'user-menu'(el) { userMenu(el.dataset.uid, el, 'bottom-end'); },
  'add-friend-direct'(el) { addFriendDirect(el.dataset.uid); closePopouts(); },
  'remove-friend'(el) { removeFriend(el.dataset.uid); },
  block(el, ev) { ev.stopPropagation(); toggleBlock(el.dataset.uid); },
  'accept-friend'(el, ev) { ev.stopPropagation(); acceptFriend(el.dataset.uid); closePopouts(); },
  'ignore-friend'(el, ev) { ev.stopPropagation(); state.pending = state.pending.filter((p) => p.id !== el.dataset.uid); save(); renderAll(); },
  'friend-menu'(el, ev) { ev.stopPropagation(); userMenu(el.dataset.uid, el, 'bottom-end'); },
  'friends-tab'(el) { ui.friendsTab = el.dataset.tab; ui.friendsQuery = ''; renderFriends(); },
  'role-remove'(el, ev) { ev.stopPropagation(); toggleRole(el.dataset.uid, el.dataset.role); },
  'role-add'(el, ev) { ev.stopPropagation(); roleAddMenu(el.dataset.uid, el); },
  'go-channel'(el) { closePopouts(); selectChannel(el.dataset.cid); },
  jump(el) { jumpTo(el.dataset.mid); },
  'jump-new'() { const chId = currentChannelId(); const id = ui.newDivider[chId]; if (id) renderMessages({ jumpTo: id }); },
  'mark-read-bar'() { const chId = currentChannelId(); if (ui.newBar) delete ui.newBar[chId]; ui.newDivider[chId] = null; markRead(chId); ui.keepUnread = null; renderMessages({ keep: true }); renderRail(); renderSidebar(); updateTitle(); },
  'jump-present'() { const b = $('scroller'); if (b) { b.scrollTop = b.scrollHeight; stickBottom = true; } },
  spoiler(el) { el.classList.add('open'); },
  lightbox(el) { lightbox(el.getAttribute('src'), el.getAttribute('alt')); },
  'reveal-att'(el) { ui.revealed = ui.revealed || new Set(); ui.revealed.add(midOf(el) + el.dataset.aid); renderMessages({ keep: true }); },
  'quick-react'(el) { toggleReaction(midOf(el), el.dataset.emoji); },
  'add-reaction'(el) { const mid = midOf(el); el.closest('.msg')?.classList.add('tools'); openPicker(el, { mode: 'react', msgId: mid, placement: el.closest('.m-tools') ? 'left' : 'top-start', gap: 8 }); popout && (popout.onClose = () => { document.querySelectorAll('.msg.tools').forEach((x) => x.classList.remove('tools')); pk = null; }); },
  react(el) { toggleReaction(midOf(el), el.dataset.emoji); },
  edit(el) { startEdit(midOf(el)); },
  reply(el) { startReply(midOf(el)); },
  forward(el) { forwardModal(midOf(el)); },
  'msg-menu'(el) { el.closest('.msg')?.classList.add('tools'); messageMenu(midOf(el), el, 'left'); },
  'delete-now'(el) { deleteMsg(midOf(el), true); },
  pin(el) { togglePin(midOf(el)); },
  'mark-unread'(el) { markUnreadFrom(midOf(el)); },
  'copy-id'(el) { const f = findMsg(midOf(el)); if (f) copyText(snowflakeFor(f.m), 'ID copied!'); },
  'cancel-edit'() { cancelEdit(); },
  'save-edit'() { saveEdit(); },
  'attach-menu'(el) {
    openMenu([
      { label: 'Upload a File', icon: I.upload, act: () => $('fileInput').click() },
      { label: 'Create Poll', icon: I.poll, act: () => pollModal() },
      { label: 'Create Thread', icon: I.thread, act: () => toast('Threads are not part of this offline demo.', '🧵') },
      { label: 'Use Apps', icon: I.apps, act: () => { insertComposer('/'); updateAc(); } }
    ], el, 'top-start');
  },
  'toggle-silent'(el) { ui.silent = !ui.silent; el.classList.toggle('on', ui.silent); el.setAttribute('aria-pressed', String(ui.silent)); el.dataset.tip = ui.silent ? 'Silent messages: ON' : 'Silent messages: OFF'; hideTip(); toast(ui.silent ? 'Silent mode on. Your messages will not notify anyone.' : 'Silent mode off.', ui.silent ? '🌙' : '🔔'); },
  gift() { openGiftNitroModal(); },
  apps(el) { if (typeof openAppLauncher === 'function') openAppLauncher(el); else { insertComposer('/'); updateAc(); } },
  picker(el) { openPicker($('emojiBtn') || el, { tab: el.dataset.tab, mode: 'composer', placement: 'top-end' }); },
  'up-spoiler'(el) { const u = ui.uploads.find((x) => x.id === el.dataset.upid); if (u) u.spoiler = !u.spoiler; renderComposerTop(); },
  'up-remove'(el) { ui.uploads = ui.uploads.filter((x) => x.id !== el.dataset.upid); renderComposerTop(); },
  'reply-ping'() { if (ui.reply) ui.reply.ping = !ui.reply.ping; renderComposerTop(); },
  'poll-vote'(el) {
    const f = findMsg(midOf(el)); if (!f || !f.m.poll || Date.now() > f.m.poll.ends) return;
    const i = Number(el.dataset.i);
    f.m.poll.answers.forEach((a, k) => { a.v = (a.v || []).filter((u) => u !== 'you'); if (k === i) a.v.push('you'); });
    save(); renderMessages({ keep: true });
  },
  'poll-unvote'(el) { const f = findMsg(midOf(el)); if (!f || !f.m.poll) return; f.m.poll.answers.forEach((a) => { a.v = (a.v || []).filter((u) => u !== 'you'); }); save(); renderMessages({ keep: true }); },
  'cancel-reply'() { ui.reply = null; renderComposerTop(); $('composer')?.focus(); }
};
document.addEventListener('click', (ev) => {
  if (onPickerClick(ev)) return;
  const el = ev.target.closest('[data-act]');
  if (!el || el.closest('.menu')) return;
  const fn = ACTIONS[el.dataset.act];
  if (!fn) return;
  if (el.tagName === 'A' && !el.getAttribute('href')) ev.preventDefault();
  hideTip();
  fn(el, ev);
});
document.addEventListener('mousedown', (ev) => {
  hideTip();
  const inMenu = ev.target.closest('.menu');
  if (!inMenu && menuStack.length) { closeMenus(); if (!ev.target.closest('.popout')) document.querySelectorAll('.msg.tools').forEach((x) => x.classList.remove('tools')); }
  if (popout && !ev.target.closest('.popout') && !inMenu) {
    const a = popout.anchor;
    const onAnchor = a instanceof Element && a.contains(ev.target);
    if (!onAnchor) closePopouts();
  }
}, true);
document.addEventListener('contextmenu', (ev) => {
  if (ev.target.closest('input, textarea, [contenteditable="true"]')) return;
  if (ev.target.closest('a[href]') && !ev.target.closest('[data-ctx]')) return;
  const el = ev.target.closest('[data-ctx]');
  if (!el) { if (!ev.target.closest('.settings,.modal,.qs')) ev.preventDefault(); return; }
  ev.preventDefault();
  const at = { x: ev.clientX, y: ev.clientY };
  const kind = el.dataset.ctx;
  if (kind === 'message') { const sel = String(window.getSelection() || ''); if (sel.trim()) { openMenu([{ label: 'Copy', icon: I.copy, act: () => copyText(sel) }, { sep: true }, { label: 'Message actions…', act: () => messageMenu(el.dataset.mid, at) }], at); return; } el.classList.add('tools'); messageMenu(el.dataset.mid, at); }
  else if (kind === 'channel') channelMenu(el.dataset.cid, at);
  else if (kind === 'category') categoryMenu(el.dataset.cat, at);
  else if (kind === 'user') userMenu(el.dataset.uid, at);
  else if (kind === 'server') serverMenu(el.dataset.sid, at);
  else if (kind === 'thread') threadMenu(el.dataset.tid, at);
  else if (kind === 'folder') {
    const f = serverOfFolder(el.dataset.fid);
    if (f) openMenu([
      { label: 'Mark Folder As Read', icon: I.check, act: () => { f.servers.map(serverById).filter(Boolean).forEach((s) => textChannels(s).forEach((c) => markRead(c.id))); renderAll(); } },
      { label: 'Folder Settings', icon: I.gear, act: () => folderSettingsModal(f.id) },
      { label: f.open ? 'Close Folder' : 'Open Folder', icon: I.folder, act: () => { f.open = !f.open; save(); renderRail(); } }
    ], at);
  }
});
document.addEventListener('mouseover', (ev) => {
  const t = ev.target.closest('[data-tip]');
  if (t !== tipFor) { if (t) showTip(t); else hideTip(); }
  onPickerHover(ev);
  const m = ev.target.closest('.msg[data-mid]');
  ui.hoverMid = m ? m.dataset.mid : null;
});
document.addEventListener('scroll', hideTip, true);
document.addEventListener('mouseleave', hideTip);

/* ---------- Search box (delegated, header re-renders) ---------- */
document.addEventListener('focusin', (ev) => {
  if (ev.target.id === 'searchInput') {
    ev.target.parentElement.classList.add('focus');
    if (!ev.target.value) {
      const s = currentServer();
      openPopout(`<div class="pop-panel search-pop"><h4>SEARCH OPTIONS</h4>
        ${[['from:', 'user'], ['mentions:', 'user'], ['has:', 'link, embed, file, image, gif or sticker'], s ? ['in:', 'channel'] : null, ['pinned:', 'true or false']].filter(Boolean).map(([k, d]) => `<button type="button" data-sfill="${k}"><b>${k}</b> ${esc(d)}</button>`).join('')}
        <h4 style="margin-top:10px">TRY</h4><button type="button" data-sfill="from:rencord "><b>from:rencord</b></button><button type="button" data-sfill="has:link "><b>has:link</b></button></div>`, ev.target.parentElement, 'bottom-end', { key: 'search' });
      popout.el.addEventListener('mousedown', (e) => {
        const b = e.target.closest('[data-sfill]'); if (!b) return;
        e.preventDefault();
        const inp = $('searchInput'); inp.value += b.dataset.sfill; inp.focus();
        if (!b.dataset.sfill.endsWith(' ')) return;
        runSearch(inp.value);
      });
    }
  }
});
document.addEventListener('focusout', (ev) => {
  if (ev.target.id === 'searchInput') { ev.target.parentElement.classList.remove('focus'); if (popoutIs('search')) setTimeout(() => { if (popoutIs('search') && document.activeElement?.id !== 'searchInput') closePopouts(); }, 150); }
});
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'searchInput') {
    ev.target.parentElement.classList.toggle('has', !!ev.target.value);
    const c = ev.target.parentElement.querySelector('.clr'); if (c) c.innerHTML = ev.target.value ? I.x : I.search;
    if (ev.target.value && popoutIs('search')) closePopouts();
  }
});

/* ---------- Keyboard ---------- */
const isTyping = (el) => !!(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable));
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Shift' && !ui.shift) { ui.shift = true; document.body.classList.add('shift'); }
  if (menuKey(ev)) { ev.preventDefault(); return; }
  if (ev.target.id === 'searchInput') {
    if (ev.key === 'Enter') { ev.preventDefault(); closePopouts(); runSearch(ev.target.value); return; }
    if (ev.key === 'Escape') { ev.preventDefault(); ev.target.blur(); return; }
  }
  const mod = ev.ctrlKey || ev.metaKey;
  if (mod && !ev.shiftKey && ev.key.toLowerCase() === 'k') { ev.preventDefault(); quickSwitcher(); return; }
  if (mod && !ev.shiftKey && ev.key.toLowerCase() === 'i') { ev.preventDefault(); if (shopEl) closeShop(); const b = document.querySelector('.titlebar [data-act=inbox]'); if (b) openInbox(b); return; }
  if (mod && ev.key === '/') { ev.preventDefault(); combosModal(); return; }
  if (mod && ev.key === ',') { ev.preventDefault(); if (shopEl) closeShop(); else if (settingsEl) closeSettings(); else openSettings(); return; }
  if (mod && ev.shiftKey && ev.key.toLowerCase() === 'm') { ev.preventDefault(); toggleMute(); return; }
  if (mod && ev.shiftKey && ev.key.toLowerCase() === 'd') { ev.preventDefault(); toggleDeafen(); return; }
  if (mod && !ev.shiftKey && ev.key.toLowerCase() === 'e' && $('emojiBtn') && !modals.length && !settingsEl && !shopEl) { ev.preventDefault(); openPicker($('emojiBtn'), { tab: 'emoji', placement: 'top-end' }); return; }
  if (ev.altKey && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') && !modals.length && !settingsEl && !shopEl) { ev.preventDefault(); if (ev.shiftKey) navUnread(ev.key === 'ArrowUp' ? -1 : 1); else navStep(ev.key === 'ArrowUp' ? -1 : 1); return; }
  if (ev.altKey && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') && !isTyping(ev.target)) { ev.preventDefault(); ACTIONS[ev.key === 'ArrowLeft' ? 'nav-back' : 'nav-forward'](); return; }
  if (ev.key === 'Escape') {
    if (popout) { closePopouts(); ev.preventDefault(); return; }
    if (modals.length) { closeTopModal(); ev.preventDefault(); return; }
    if (vmRec) { cancelVoiceMessage(); ev.preventDefault(); return; }
    if (shopEl) { closeShop(); ev.preventDefault(); return; }
    if (typeof hubEl !== 'undefined' && hubEl) { closeHub(); ev.preventDefault(); return; }
    if (typeof bsEl !== 'undefined' && bsEl) { closeServerBoosts(); ev.preventDefault(); return; }
    if (ssEl) { closeServerSettings(); ev.preventDefault(); return; }
    if (settingsEl) { closeSettings(); ev.preventDefault(); return; }
    if (ui.thread) { closeThread(); return; }
    if (document.body.classList.contains('nav-open') || document.body.classList.contains('members-drawer')) { document.body.classList.remove('nav-open', 'members-drawer'); syncScrim(); return; }
    if (ui.editingId) { cancelEdit(); return; }
    if (ui.search.open) { ACTIONS['clear-search'](); return; }
    if (ev.shiftKey && currentServer()) { textChannels(currentServer()).forEach((c) => markRead(c.id)); renderRail(); renderSidebar(); updateTitle(); toast('Server marked as read.', '✅'); return; }
    const chId = currentChannelId();
    if (chId) { ACTIONS['mark-read-bar'](); ACTIONS['jump-present'](); }
    return;
  }
  if (!isTyping(ev.target) && !modals.length && !settingsEl && !shopEl && !popout && !mod && !ev.altKey) {
    if (ev.key.toLowerCase() === 'r' && ui.hoverMid && $('composer')) { ev.preventDefault(); startReply(ui.hoverMid); return; }
    if (ev.key.length === 1 && $('composer') && !$('composer').disabled) $('composer').focus();
  }
});
document.addEventListener('keyup', (ev) => { if (ev.key === 'Shift') { ui.shift = false; document.body.classList.remove('shift'); } });
window.addEventListener('blur', () => { ui.shift = false; document.body.classList.remove('shift'); });

/* ---------- Files, drag and drop ---------- */
$('fileInput').addEventListener('change', (ev) => { addUploads([...ev.target.files]); ev.target.value = ''; });
$('avatarInput').addEventListener('change', (ev) => {
  const f = ev.target.files && ev.target.files[0];
  ev.target.value = '';
  if (!f || !f.type.startsWith('image/')) return;
  const img = new Image();
  const url = URL.createObjectURL(f);
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const s = Math.min(img.width, img.height);
    c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 128, 128);
    state.config.profile.avatarImg = c.toDataURL('image/png');
    URL.revokeObjectURL(url);
    afterCfgChange('profile.avatarImg');
    if (settingsEl) drawSettings();
    if (typeof profileStudioRefresh === 'function') profileStudioRefresh();
    toast('Avatar updated.', '🖼️');
  };
  img.onerror = () => toast('Could not read that image.', '⚠️');
  img.src = url;
});
/* ---------- Custom profile banner: center-crop and resize to 680 x 210 ---------- */
const BANNER_W = 680, BANNER_H = 210;
function bannerCanvas(w, h, fill) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = 'high';
  if (fill) { x.fillStyle = fill; x.fillRect(0, 0, w, h); }
  return c;
}
function bannerEncode(canvas, fill) {
  const tryUrl = (c, type, q) => {
    let u = '';
    try { u = c.toDataURL(type, q); } catch { return ''; }
    return u.startsWith('data:' + type + ';') ? u : ''; // skip types this browser cannot encode
  };
  for (const [type, q] of [['image/webp', 0.9], ['image/jpeg', 0.86], ['image/webp', 0.78], ['image/jpeg', 0.72], ['image/jpeg', 0.6]]) {
    const u = tryUrl(canvas, type, q);
    if (u && u.length <= BANNER_IMG_MAX) return u;
  }
  // Very noisy pictures: try a half-size JPEG, and refuse if it still does not fit.
  const small = bannerCanvas(BANNER_W / 2, BANNER_H / 2, fill);
  small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
  const tiny = tryUrl(small, 'image/jpeg', 0.72);
  return tiny && tiny.length <= BANNER_IMG_MAX ? tiny : '';
}
function bannerResizeToDataUrl(img) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  if (iw < BANNER_W || ih < BANNER_H) return 'too-small';
  let cw = iw, ch = Math.round(iw * BANNER_H / BANNER_W);
  if (ch > ih) { ch = ih; cw = Math.round(ih * BANNER_W / BANNER_H); }
  const sx = Math.round((iw - cw) / 2), sy = Math.round((ih - ch) / 2);
  const fill = isHex(state.config.profile.banner) ? state.config.profile.banner : '#5865f2';
  let src = img, ssx = sx, ssy = sy, ssw = cw, ssh = ch;
  // Very large uploads go through a half-size copy first so fine detail does not alias.
  if (cw > BANNER_W * 2) {
    const mid = bannerCanvas(BANNER_W * 2, BANNER_H * 2, fill);
    mid.getContext('2d').drawImage(img, sx, sy, cw, ch, 0, 0, mid.width, mid.height);
    src = mid; ssx = 0; ssy = 0; ssw = mid.width; ssh = mid.height;
  }
  const canvas = bannerCanvas(BANNER_W, BANNER_H, fill);
  canvas.getContext('2d').drawImage(src, ssx, ssy, ssw, ssh, 0, 0, BANNER_W, BANNER_H);
  return bannerEncode(canvas, fill);
}
function applyBannerImage(data, message) {
  state.config.profile.bannerImg = data;
  afterCfgChange('profile.bannerImg');
  if (settingsEl) drawSettings();
  if (typeof profileStudioRefresh === 'function') profileStudioRefresh();
  toast(message, '🖼️');
}
$('bannerInput').addEventListener('change', (ev) => {
  const f = ev.target.files && ev.target.files[0];
  ev.target.value = '';
  if (!f) return;
  const isGif = f.type === 'image/gif' || /\.gif$/i.test(f.name || '');
  if (f.type === 'image/svg+xml' || (f.type && !f.type.startsWith('image/') && !isGif)) { toast('Pick an image file (PNG, JPG, WebP, GIF, BMP or AVIF).', '⚠️'); return; }
  if (f.size > 20 * 1024 * 1024) { toast('That image is over 20 MB. Pick a smaller file.', '⚠️'); return; }
  if (isGif) {
    const reader = new FileReader();
    reader.onload = () => {
      let data = typeof reader.result === 'string' ? reader.result : '';
      if (/^data:[^;,]*;base64,/.test(data)) data = 'data:image/gif;base64,' + data.slice(data.indexOf(',') + 1);
      if (!/^data:image\/gif;base64,[A-Za-z0-9+/]+={0,2}$/.test(data)) { toast('Could not read that GIF.', '⚠️'); return; }
      let sig = '';
      try { sig = atob(data.slice(22, 30)); } catch { /* ignore */ }
      if (!/^GIF8[79]a$/.test(sig)) { toast('That file is not a real GIF image.', '⚠️'); return; }
      if (data.length > BANNER_GIF_MAX) { toast('That GIF is too big for a banner. Use one up to 1.5 MB.', '⚠️'); return; }
      applyBannerImage(data, 'Banner updated. The GIF keeps its animation and is sized to fit the banner.');
    };
    reader.onerror = () => toast('Could not read that GIF.', '⚠️');
    reader.readAsDataURL(f);
    return;
  }
  const img = new Image();
  const url = URL.createObjectURL(f);
  img.onload = () => {
    URL.revokeObjectURL(url);
    const data = bannerResizeToDataUrl(img);
    if (data === 'too-small') { toast('That image is too small. Use one at least 680 × 210 (wider is fine) so the banner stays sharp.', '⚠️'); return; }
    if (!data) { toast('Could not prepare that image. Try a smaller or simpler picture.', '⚠️'); return; }
    applyBannerImage(data, 'Banner updated. The image was cropped and resized to 680 × 210.');
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('Could not read that image.', '⚠️'); };
  img.src = url;
});
$('backupInput').addEventListener('change', async (ev) => {
  const f = ev.target.files && ev.target.files[0];
  ev.target.value = '';
  if (!f) return;
  if (f.size > 5 * 1024 * 1024) { toast('That backup is over 5 MB.', '⚠️'); return; }
  try { importBackup(await f.text()); } catch { toast('Could not read that file.', '⚠️'); }
});
let dragDepth = 0;
document.addEventListener('dragenter', (ev) => {
  if (![...(ev.dataTransfer?.types || [])].includes('Files') || !$('chatCol')) return;
  dragDepth++;
  if (!$('dropZone')) {
    const info = chInfo(currentChannelId());
    const dz = document.createElement('div');
    dz.className = 'drop-zone'; dz.id = 'dropZone';
    dz.innerHTML = `<div><p><b>Upload to ${info ? (info.ch.type === 'dm' ? '@' : '#') + esc(info.ch.name) : 'chat'}</b><span>You can add comments before uploading. Hold shift to upload directly.</span></p></div>`;
    $('chatCol').appendChild(dz);
  }
});
document.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $('dropZone')?.remove(); });
document.addEventListener('dragover', (ev) => { if ($('dropZone')) ev.preventDefault(); });
document.addEventListener('drop', (ev) => {
  if (!$('dropZone')) return;
  ev.preventDefault(); dragDepth = 0; $('dropZone').remove();
  const files = [...(ev.dataTransfer?.files || [])];
  if (files.length) addUploads(files);
});

/* ---------- Resizable channel list ---------- */
(() => {
  const h = $('sideResize');
  if (!h) return;
  h.addEventListener('pointerdown', (ev) => {
    ev.preventDefault(); h.setPointerCapture(ev.pointerId); document.body.classList.add('resizing'); hideTip();
    const left = $('left').getBoundingClientRect().left;
    const move = (e) => { state.sideW = Math.max(192, Math.min(360, Math.round(e.clientX - left - 72))); document.documentElement.style.setProperty('--side-w', state.sideW + 'px'); };
    const up = () => { document.body.classList.remove('resizing'); h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); save(); };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up);
  });
  h.addEventListener('dblclick', () => { state.sideW = 240; document.documentElement.style.setProperty('--side-w', '240px'); save(); });
})();

/* ---------- Window + layout ---------- */
$('scrim').addEventListener('click', () => { document.body.classList.remove('nav-open', 'members-drawer'); syncScrim(); if (ui.thread && innerWidth <= 1240) closeThread(); });
addEventListener('resize', () => {
  if (innerWidth > 860) document.body.classList.remove('nav-open');
  if (innerWidth > 1240) document.body.classList.remove('members-drawer');
  syncScrim(); hideTip(); closeMenus();
  if (popout && !popout.key?.startsWith('picker')) closePopouts();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { const chId = currentChannelId(); if (chId && state.unread[chId] && ui.keepUnread !== chId) { markRead(chId); renderRail(); renderSidebar(); updateTitle(); } }
});
if ('ResizeObserver' in window) new ResizeObserver(() => document.documentElement.style.setProperty('--ua-h', $('userArea').offsetHeight + 'px')).observe($('userArea'));

/* ---------- Timers ---------- */
setInterval(() => { checkReminders(); checkEvents(); }, 10000);
setInterval(() => {
  const vt = $('voiceTimer'); if (vt) vt.textContent = callTime();
}, 1000);
setInterval(() => {
  const before = [...ui.speaking].join();
  ui.speaking.clear();
  for (const [chId, list] of Object.entries(ui.voiceStates)) for (const id of list) if (Math.random() < 0.28 && getUser(id).status !== 'offline') ui.speaking.add(id);
  if (ui.voice.channelId && !ui.voice.muted && Math.random() < 0.3) ui.speaking.add('you');
  if ([...ui.speaking].join() !== before) updateSpeaking();
}, 700);
/* ============================================================================
   Start
   ========================================================================== */
(function start() {
  const r = state.route;
  const valid = r && ((r.kind === 'guide' && serverById(r.serverId)) || (r.kind === 'server' && ((r.channelId && chInfo(r.channelId) && chInfo(r.channelId).server && chInfo(r.channelId).server.id === r.serverId && chInfo(r.channelId).ch.type !== 'voice') || (!r.channelId && serverById(r.serverId)))) || (r.kind === 'home' && (!r.dm || USERS[r.dm])));
  if (!valid) {
    const s = state.servers[0];
    state.route = s ? { kind: 'server', serverId: s.id, channelId: textChannels(s)[0] ? textChannels(s)[0].id : null } : { kind: 'home' };
  }
  if (state.route.kind === 'home' && state.route.dm && !state.dms.includes(state.route.dm)) state.dms.unshift(state.route.dm);
  const chId = currentChannelId();
  if (chId) enterChannel(chId);
  applyTheme();
  renderAll();
  setTimeout(() => { checkReminders(); checkEvents(); }, 1500);
  if (newsIsNew()) setTimeout(() => { if (!settingsEl && !modals.length && !shopEl && !(typeof hubEl !== 'undefined' && hubEl) && !(typeof stEl !== 'undefined' && stEl)) openSettings('whatsnew'); }, 500);
  document.documentElement.style.setProperty('--ua-h', $('userArea').offsetHeight + 'px');
  window.RustCordWeb = { getState: () => clone(state), setTheme, openSettings, quickSwitcher, reset: resetDemo };
})();
