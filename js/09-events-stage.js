'use strict';
/* ============================================================================
   Scheduled events, Stage channels, reminders, Server Guide
   ========================================================================== */

/* ---------- Scheduled events ---------- */
const EVENT_COLORS = ['#5865f2', '#eb459e', '#23a55a', '#f0b232', '#ed4245', '#00a8fc', '#9b59b6', '#e8502b'];
function serverEvents(sid) {
  return state.events.filter((e) => e.serverId === sid && e.status !== 'ended').sort((a, b) => (a.status === 'active' ? -1 : 0) - (b.status === 'active' ? -1 : 0) || a.start - b.start);
}
function eventWhen(e) {
  const d = new Date(e.start);
  const day = d.toLocaleDateString(loc(), { weekday: 'short', month: 'short', day: 'numeric' });
  return `${day} · ${fmtClock(e.start)}`;
}
function eventWhere(e) {
  if (e.loc.type === 'external') return { icon: I.globe, text: e.loc.place || 'Somewhere else' };
  const info = chInfo(e.loc.channelId);
  return { icon: info && info.ch.stage ? I.stage : I.speaker, text: info ? info.ch.name : 'Deleted channel' };
}
function eventCardHtml(e) {
  const w = eventWhere(e);
  const interested = (e.interested || []).includes('you');
  const live = e.status === 'active';
  return `<div class="ev-card" style="--ec:${esc(e.color || '#5865f2')}">
    <div class="ev-cover"><span class="ev-when${live ? ' live' : ''}">${live ? '● LIVE NOW' : `${I.calendar.replace('<svg', '<svg width="14" height="14"')} ${esc(eventWhen(e))}`}</span>${!live && e.start > Date.now() ? `<span class="ev-rel">${esc(fmtRelative(e.start))}</span>` : ''}</div>
    <div class="ev-body"><h3>${esc(e.name)}</h3>${e.desc ? `<div class="md ev-desc">${md(e.desc)}</div>` : ''}
      <div class="ev-loc">${w.icon.replace('<svg', '<svg width="16" height="16"')}<span>${esc(w.text)}</span></div>
      <div class="ev-foot"><span class="ev-int">${I.users.replace('<svg', '<svg width="15" height="15"')} ${(e.interested || []).length} interested</span><span style="flex:1"></span>
        <button class="ico-btn" type="button" data-act="event-menu" data-eid="${esc(e.id)}" aria-label="Event options">${I.more}</button>
        ${live ? (e.loc.type !== 'external' ? `<button class="btn green sm" type="button" data-act="event-join" data-eid="${esc(e.id)}">Join</button>` : '') + `<button class="btn grey sm" type="button" data-act="event-end" data-eid="${esc(e.id)}">End Event</button>`
          : `<button class="btn ${interested ? 'grey' : 'outline'} sm" type="button" data-act="event-interest" data-eid="${esc(e.id)}">${I.bell.replace('<svg', '<svg width="16" height="16"')} ${interested ? 'Interested' : 'Interested?'}</button><button class="btn sm" type="button" data-act="event-start" data-eid="${esc(e.id)}">Start</button>`}
      </div></div></div>`;
}
function eventsModal() {
  const s = currentServer();
  if (!s) return;
  const list = serverEvents(s.id);
  openModal({
    title: `${list.length} Event${list.length === 1 ? '' : 's'}`, wide: true, cls: 'events-modal',
    body: list.length ? `<div class="ev-list">${list.map(eventCardHtml).join('')}</div>` : `<div class="pop-empty"><span class="emoji">📅</span><b>There are no upcoming events.</b>Schedule an event for any planned activity in your server. You can give friends a heads-up and see who's interested.</div>`,
    foot: `<button class="btn" type="button" data-act="event-create">${I.plus} Create Event</button>`
  });
}
function refreshEventsModal() {
  const layer = document.querySelector('.events-modal');
  if (layer) { closeModal(layer.closest('.layer')); eventsModal(); }
}
function createEventModal() {
  const s = currentServer();
  if (!s) { toast('Open a server to create an event.', '📅'); return; }
  const voices = s.categories.flatMap((c) => c.channels.filter((ch) => ch.type === 'voice'));
  let type = voices.some((v) => v.stage) ? 'stage' : voices.length ? 'voice' : 'external';
  let color = EVENT_COLORS[0];
  const soon = new Date(Date.now() + 3600000); soon.setMinutes(0, 0, 0);
  const dateStr = `${soon.getFullYear()}-${pad2(soon.getMonth() + 1)}-${pad2(soon.getDate())}`, timeStr = `${pad2(soon.getHours())}:${pad2(soon.getMinutes())}`;
  openModal({
    title: 'Create Event', sub: `Where is your event in ${esc(s.name)}?`,
    body: `<div class="field" id="evTypes">
        <button class="radio-card" type="button" data-evt="stage">${I.stage}<span class="rc-t"><b>Stage Channel</b><small>For events with an audience</small></span><span class="rdo"></span></button>
        <button class="radio-card" type="button" data-evt="voice">${I.speaker}<span class="rc-t"><b>Voice Channel</b><small>Hang out with voice, video, Screen Share and Go Live</small></span><span class="rdo"></span></button>
        <button class="radio-card" type="button" data-evt="external">${I.globe}<span class="rc-t"><b>Somewhere Else</b><small>Text channel, external link or in-person location</small></span><span class="rdo"></span></button></div>
      <div class="field" id="evChWrap"><label for="evCh">Select a channel</label><select class="input" id="evCh"></select></div>
      <div class="field" id="evPlaceWrap"><label for="evPlace">Enter a location</label><input class="input" id="evPlace" maxlength="100" placeholder="Add a location, link, or something."></div>
      <div class="field"><label for="evName">Event Topic</label><input class="input" id="evName" maxlength="100" placeholder="What's your event?"></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><div class="field"><label for="evDate">Start Date</label><input class="input" type="date" id="evDate" value="${dateStr}"></div><div class="field"><label for="evTime">Start Time</label><input class="input" type="time" id="evTime" value="${timeStr}"></div></div>
      <div class="field"><label for="evDesc">Description</label><textarea class="input" id="evDesc" maxlength="1000" placeholder="Tell people a little more about your event. Markdown, new lines and links are supported."></textarea></div>
      <div class="field"><label>Cover Color</label><div class="accent-row" id="evColors">${EVENT_COLORS.map((c) => `<button type="button" class="swatch${c === color ? ' on' : ''}" style="--c:${c}" data-c="${c}" aria-label="${c}"></button>`).join('')}</div></div>`,
    foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn" type="button" id="evGo">Create Event</button>`,
    onMount(l) {
      const sync = () => {
        l.querySelectorAll('[data-evt]').forEach((b) => b.classList.toggle('on', b.dataset.evt === type));
        const opts = voices.filter((v) => (type === 'stage' ? v.stage : !v.stage));
        l.querySelector('#evChWrap').hidden = type === 'external';
        l.querySelector('#evPlaceWrap').hidden = type !== 'external';
        l.querySelector('#evCh').innerHTML = opts.length ? opts.map((v) => `<option value="${esc(v.id)}">${esc(v.name)}</option>`).join('') : `<option value="">No ${type === 'stage' ? 'Stage' : 'voice'} channels. Create one first.</option>`;
      };
      sync();
      l.querySelector('#evTypes').addEventListener('click', (ev) => { const b = ev.target.closest('[data-evt]'); if (b) { type = b.dataset.evt; sync(); } });
      l.querySelector('#evColors').addEventListener('click', (ev) => { const b = ev.target.closest('[data-c]'); if (!b) return; color = b.dataset.c; l.querySelectorAll('#evColors .swatch').forEach((x) => x.classList.toggle('on', x === b)); });
      l.querySelector('#evGo').addEventListener('click', () => {
        const name = l.querySelector('#evName').value.trim();
        const [y, mo, d] = l.querySelector('#evDate').value.split('-').map(Number);
        const [h, mi] = (l.querySelector('#evTime').value || '00:00').split(':').map(Number);
        const start = new Date(y, (mo || 1) - 1, d || 1, h || 0, mi || 0).getTime();
        const chId = l.querySelector('#evCh').value;
        if (!name) { toast('Give your event a topic.', '📅'); return; }
        if (!Number.isFinite(start) || start < Date.now() - 60000) { toast('Pick a start time in the future.', '⏰'); return; }
        if (type !== 'external' && !chId) { toast(`Create a ${type === 'stage' ? 'Stage' : 'voice'} channel first, or choose Somewhere Else.`, '🔊'); return; }
        state.events.push({ id: 'ev' + uid(), serverId: s.id, name: name.slice(0, 100), desc: l.querySelector('#evDesc').value.trim().slice(0, 1000), loc: type === 'external' ? { type, place: l.querySelector('#evPlace').value.trim().slice(0, 100) } : { type, channelId: chId }, start, color, interested: ['you'], status: 'scheduled', by: 'you' });
        save(); closeModal(l); renderSidebar();
        toast('Event created. People can now mark themselves as interested.', '📅');
        eventsModal();
      });
    }
  });
}
function startEvent(id) {
  const e = state.events.find((x) => x.id === id);
  if (!e) return;
  e.status = 'active'; e.startedAt = Date.now();
  save(); renderSidebar(); refreshEventsModal();
  if (e.loc.type !== 'external' && chInfo(e.loc.channelId)) {
    const info = chInfo(e.loc.channelId);
    if (info.ch.stage) { const st = stageState(info.ch.id); st.live = true; st.topic = e.name; st.speakers.add('you'); }
    closeTopModal(); joinVoice(e.loc.channelId);
  }
  toast(`${e.name} is live!`, '🎉');
}
function endEvent(id) {
  const e = state.events.find((x) => x.id === id);
  if (!e) return;
  e.status = 'ended';
  if (e.loc.type !== 'external') { const st = ui.stages[e.loc.channelId]; if (st) st.live = false; }
  save(); renderAll(); refreshEventsModal();
  toast('Event ended.', '👋');
}
function eventMenu(id, anchor) {
  const e = state.events.find((x) => x.id === id);
  if (!e) return;
  openMenu([
    { label: 'Copy Event Link', icon: I.link, act: () => copyText(`https://rustcord.invalid/events/${e.serverId}/${e.id}`, 'Event link copied!') },
    { label: 'Edit Topic', icon: I.edit, act: () => { const n = prompt('Event topic', e.name); if (n && n.trim()) { e.name = n.trim().slice(0, 100); save(); refreshEventsModal(); renderSidebar(); } } },
    { sep: true },
    { label: 'Cancel Event', icon: I.trash, danger: true, act: () => confirmModal({ title: 'Cancel Event?', danger: true, confirm: 'Cancel Event', html: `<p>Are you sure you want to cancel <b>${esc(e.name)}</b>? This can't be undone.</p>`, onConfirm() { state.events = state.events.filter((x) => x.id !== id); save(); renderSidebar(); refreshEventsModal(); } }) }
  ], anchor, 'bottom-end', 1);
}
function liveEventBanner(s) {
  const live = state.events.find((e) => e.serverId === s.id && e.status === 'active');
  if (!live) return '';
  const w = eventWhere(live);
  return `<div class="ev-banner" data-act="events" style="--ec:${esc(live.color)}"><span class="ev-live">LIVE</span><div class="ev-b-txt"><b class="ellip">${esc(live.name)}</b><small class="ellip">${w.icon.replace('<svg', '<svg width="12" height="12"')} ${esc(w.text)}</small></div>${live.loc.type !== 'external' ? `<button class="btn green sm" type="button" data-act="event-join" data-eid="${esc(live.id)}" style="min-width:0">Join</button>` : ''}</div>`;
}
function checkEvents() {
  const now = Date.now();
  for (const e of state.events) {
    if (e.status === 'scheduled' && !e.notified && e.start <= now && (e.interested || []).includes('you')) {
      e.notified = true; save();
      const s = serverById(e.serverId);
      toast(`Event starting: ${e.name}${s ? ' in ' + s.name : ''}. Open Events to start it.`, '📅');
      if (state.config.notif.sounds) playTone('fanfare');
    }
  }
}

/* ---------- Stage channels ---------- */
ui.stages = {};
function stageState(chId) { return ui.stages[chId] || (ui.stages[chId] = { live: false, topic: '', speakers: new Set(), hands: new Set() }); }
function renderStageChannel(info) {
  const ch = info.ch, st = stageState(ch.id);
  const connected = ui.voice.channelId === ch.id;
  const people = voiceUsers(ch.id);
  const speakers = people.filter((id) => st.speakers.has(id));
  const audience = people.filter((id) => !st.speakers.has(id));
  const amSpeaker = st.speakers.has('you');
  const tile = (id, big) => `<div class="st-person${big ? ' big' : ''}${ui.speaking.has(id) && (id !== 'you' || !ui.voice.muted) && big ? ' speaking' : ''}" data-vuid="${esc(id)}" data-act="profile" data-uid="${esc(id)}">${avatarHtml(id, big ? 72 : 48, { status: false })}${st.hands.has(id) ? '<span class="st-hand emoji">✋</span>' : ''}<span class="ellip">${esc(displayName(id, info.server.id))}</span>${big && id === 'you' && ui.voice.muted ? `<span class="st-mute">${I.micOff}</span>` : ''}</div>`;
  $('main').innerHTML = `<div class="stage stage-ch">
    <div class="stage-top"><button class="ico-btn menu-btn" type="button" data-act="nav-toggle" style="color:#fff">${I.menu}</button>${I.stage}<span>${esc(ch.name)}</span>${st.live ? `<span class="st-live">LIVE</span><span class="st-topic ellip">${esc(st.topic)}</span>` : ''}<span class="grow" style="flex:1"></span>
      <button class="ico-btn" type="button" data-act="invite" data-tip="Invite to Stage" style="color:#b5bac1">${I.invite}</button></div>
    <div class="st-body">${!st.live ? `<div class="stage-empty"><span class="emoji" style="font-size:64px">🎙️</span><h2>${connected ? 'This Stage hasn\'t started yet' : esc(ch.name)}</h2><p>${connected ? 'As a Stage moderator you can start it whenever you\'re ready. Speakers show at the top, the audience below.' : 'Join to listen in, or start the Stage as a moderator.'}</p>
        ${connected ? `<button class="btn" type="button" data-act="stage-start" data-cid="${esc(ch.id)}" style="margin-top:12px">Start Stage</button>` : ''}</div>`
      : `<h4 class="st-h">Speakers — ${speakers.length}</h4><div class="st-speakers">${speakers.map((id) => tile(id, true)).join('') || '<p class="hint" style="color:#b5bac1">No one is speaking yet.</p>'}</div>
         <h4 class="st-h">Audience — ${audience.length}</h4><div class="st-audience">${audience.map((id) => tile(id, false)).join('') || '<p class="hint" style="color:#b5bac1">No one in the audience.</p>'}</div>`}</div>
    <div class="stage-bar">${connected ? `
      ${amSpeaker ? `<button type="button" class="${ui.voice.muted ? 'off' : ''}" data-act="mute" data-tip="${ui.voice.muted ? 'Unmute' : 'Mute'}">${ui.voice.muted ? I.micOff : I.mic}</button>
        <button type="button" data-act="stage-audience" data-cid="${esc(ch.id)}" data-tip="Move to Audience">${I.arrowDown}</button>`
      : `<button type="button" class="${st.hands.has('you') ? 'on' : ''}" data-act="stage-hand" data-cid="${esc(ch.id)}" data-tip="${st.hands.has('you') ? 'Lower Hand' : 'Request to Speak'}"><span class="emoji" style="font-size:22px">✋</span></button>
        ${st.live ? `<button type="button" data-act="stage-speak" data-cid="${esc(ch.id)}" data-tip="Become a Speaker (moderator)">${I.mic}</button>` : ''}`}
      ${st.live ? `<button type="button" class="hang" data-act="stage-end" data-cid="${esc(ch.id)}" data-tip="End Stage" style="width:auto;padding:0 18px;border-radius:28px;font-weight:600">End Stage</button>` : ''}
      <button type="button" class="hang" data-act="disconnect" data-tip="Leave Quietly">${I.hang}</button>` : `<button class="btn green" type="button" data-act="join-voice" data-cid="${esc(ch.id)}" style="width:auto;border-radius:8px;height:44px;padding:0 24px">Join Stage</button>`}</div>
  </div>`;
}
function stageStartModal(chId) {
  openModal({
    title: 'Start Stage', sub: 'Everyone in the server can see the topic and join the audience.',
    body: `<div class="field"><label for="stTopic">Topic</label><input class="input" id="stTopic" maxlength="120" placeholder="What are we talking about?"></div>`,
    foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn green" type="button" id="stGo">Start Stage</button>`,
    onMount(l) {
      const go = () => {
        const t = l.querySelector('#stTopic').value.trim();
        if (!t) { toast('Add a topic for your Stage.', '🎙️'); return; }
        const st = stageState(chId);
        st.live = true; st.topic = t.slice(0, 120); st.speakers.add('you'); st.hands.delete('you');
        closeModal(l); refreshVoiceViews(); renderSidebar();
      };
      l.querySelector('#stGo').addEventListener('click', go);
      l.querySelector('#stTopic').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') go(); });
    }
  });
}

/* ---------- Reminders ---------- */
const REMIND_OPTS = [['In 1 minute', 60000], ['In 30 minutes', 1800000], ['In 1 hour', 3600000], ['In 3 hours', 10800000], ['Tomorrow', 86400000]];
function addReminder(mid, ms) {
  state.reminders = state.reminders.filter((r) => r.mid !== mid || r.done);
  state.reminders.push({ id: 'rm' + uid(), mid, due: Date.now() + ms, done: false, notified: false });
  save();
  toast(`Reminder set for ${fmtRelative(Date.now() + ms)}. Find it in Inbox → Reminders.`, '⏰');
  renderTitlebar();
}
function dueReminders() { return state.reminders.filter((r) => !r.done && r.due <= Date.now()); }
function checkReminders() {
  let changed = false;
  for (const r of state.reminders) {
    if (r.done || r.notified || r.due > Date.now()) continue;
    r.notified = true; changed = true;
    const f = findMsg(r.mid);
    const who = f ? getUser(f.m.authorId).name : 'a message';
    toast(`Reminder: ${f ? `${who}: ${plainText(f.m.text).slice(0, 60) || 'Attachment'}` : 'that message was deleted'}`, '⏰');
    if (state.config.notif.sounds) playTone('ding');
    if (state.config.notif.desktop && 'Notification' in window && Notification.permission === 'granted') { try { new Notification('Reminder', { body: f ? plainText(f.m.text).slice(0, 140) : 'Message reminder', silent: true }); } catch { /* ignore */ } }
  }
  if (changed) { save(); renderTitlebar(); if (popoutIs('inbox')) openInbox(null, true); }
}
function remindersHtml() {
  const list = state.reminders.filter((r) => !r.done).sort((a, b) => a.due - b.due);
  if (!list.length) return `<div class="pop-empty"><span class="emoji">⏰</span><b>No reminders.</b>Right-click a message and choose Remind Me, and Discord-style, it will come back here when it's time.</div>`;
  return list.map((r) => {
    const f = findMsg(r.mid);
    const due = r.due <= Date.now();
    const head = f ? `<div class="m-head"><span class="m-name" style="color:${nameColor(f.m.authorId) || 'var(--header)'}">${esc(getUser(f.m.authorId).name)}</span><span class="m-time">${esc(chInfo(f.chId) ? (chInfo(f.chId).ch.type === 'dm' ? '@' : '#') + chInfo(f.chId).ch.name : '')}</span></div><div class="m-content md">${f.m.text ? md(f.m.text) : 'Attachment'}</div>` : '<div class="m-content"><i>This message was deleted.</i></div>';
    return `<div class="res rm-item${due ? ' due' : ''}" ${f ? `data-act="jump" data-mid="${esc(r.mid)}"` : ''}>${f ? avatarHtml(f.m.authorId, 40, { status: false }) : ''}
      <div class="rm-when">${due ? '⏰ Due ' : 'Remind '}${esc(fmtRelative(r.due))}</div>${head}
      <div class="rm-acts"><button class="btn grey sm" type="button" data-act="reminder-done" data-rid="${esc(r.id)}">${I.check} Done</button><button class="btn link sm" type="button" data-act="reminder-snooze" data-rid="${esc(r.id)}">Snooze 30m</button></div></div>`;
  }).join('');
}

/* ---------- Server Guide ---------- */
function guideTodos(s) {
  const hasText = textChannels(s).length > 0;
  const said = textChannels(s).some((c) => msgs(c.id).some((m) => m.authorId === 'you' && !m.sys));
  const p = state.config.profile;
  const styled = !!p.avatarImg || p.decoration !== 'none' || p.nameplate !== 'none' || p.nameEffect !== 'solid' || p.bio !== DEFAULT_CONFIG.profile.bio;
  const invited = !!(s.guide && s.guide.invited);
  return [
    { done: hasText, title: 'Create your first channel', sub: 'Text channels are where conversations happen.', act: 'create-channel', label: 'Create' },
    { done: said, title: 'Say hello', sub: 'Send a message in any text channel.', act: hasText ? 'guide-hello' : 'create-channel', label: hasText ? 'Go' : 'Create' },
    { done: styled, title: 'Personalize your profile', sub: 'Add a bio, avatar, name style or decoration.', act: 'guide-profile', label: 'Open' },
    { done: invited, title: 'Invite your friends', sub: 'Servers are better with people in them.', act: 'guide-invite', label: 'Invite' }
  ];
}
function renderGuide() {
  const s = currentServer();
  if (!s) return;
  const todos = guideTodos(s);
  const doneN = todos.filter((t) => t.done).length;
  const cat = s.categories[0];
  const chans = textChannels(s).slice(0, 6);
  $('main').innerHTML = `<div class="chat-head"><button class="ico-btn menu-btn" type="button" data-act="nav-toggle" aria-label="Open navigation">${I.menu}</button><span class="h-ico">${I.book}</span><h1>Server Guide</h1><span class="grow"></span></div>
    <div class="chat-body"><div class="guide" id="chatCol">
      <div class="guide-hero" style="--gc:${esc(s.color)}"><span class="guide-icon">${esc(s.icon)}</span><div><h2>Welcome to ${esc(s.name)}!</h2><p>${s.description ? md(s.description) : 'This server has no description yet. Add one in <a data-act="guide-settings">Server Settings</a>.'}</p><small>${plural(s.members.length, 'member')}</small></div></div>
      <h3 class="guide-h">New Member To-Dos <span>${doneN} of ${todos.length}</span></h3>
      <div class="guide-bar"><span style="width:${doneN / todos.length * 100}%"></span></div>
      <div class="guide-todos">${todos.map((t) => `<div class="todo${t.done ? ' done' : ''}"><span class="todo-check">${t.done ? I.check : ''}</span><div class="todo-t"><b>${esc(t.title)}</b><small>${esc(t.sub)}</small></div>${t.done ? '' : `<button class="btn sm" type="button" data-act="${t.act}" data-cat="${esc(cat ? cat.id : '')}">${t.label}</button>`}</div>`).join('')}</div>
      <h3 class="guide-h">Resource Channels</h3>
      <div class="guide-res">${chans.length ? chans.map((c) => `<button class="guide-ch" type="button" data-act="channel" data-cid="${esc(c.id)}"><span class="gly">${channelGlyph(c)}</span><span><b>${esc(c.name)}</b><small class="ellip">${esc(c.topic || 'No topic yet')}</small></span></button>`).join('') : '<p class="hint">Channels you create show up here.</p>'}</div>
    </div><div id="sidePanel" style="display:contents"></div></div>`;
  renderSidePanel();
}
