'use strict';
/* ============================================================================
   Server Settings (full screen), roles, moderation, AutoMod,
   voice messages and profile themes. Behaviour and numbers follow Discord as
   documented in the RustCord repo (design values only, no code reused).
   ========================================================================== */

/* ---------- Editable roles (kept in state.roleDefs) ---------- */
const PERM_GROUPS = [
  ['General Server Permissions', [['view', 'View Channels', 'Members can see channels by default.'], ['manageCh', 'Manage Channels', 'Create, edit or delete channels.'], ['manageRoles', 'Manage Roles', 'Create roles and edit roles below their highest one.'], ['expr', 'Manage Expressions', 'Add or remove custom emoji, stickers and sounds.'], ['audit', 'View Audit Log', 'See who changed what in this server.'], ['manageServer', 'Manage Server', 'Change the server name, description and AutoMod rules.']]],
  ['Membership Permissions', [['invite', 'Create Invite', 'Invite new people to this server.'], ['nick', 'Change Nickname', 'Set their own nickname for this server.'], ['kick', 'Kick, Approve, and Reject Members', 'Remove members. They can rejoin with a new invite.'], ['ban', 'Ban Members', 'Remove members for good and keep them out.'], ['timeout', 'Timeout Members', 'Stop a member chatting, reacting or speaking for a while.']]],
  ['Text Channel Permissions', [['send', 'Send Messages and Create Posts', 'Post in text channels and forums.'], ['threads', 'Create Public Threads', 'Start threads anyone in the channel can see.'], ['embed', 'Embed Links', 'Links show a preview.'], ['attach', 'Attach Files', 'Upload files and media.'], ['react', 'Add Reactions', 'Add new reactions to messages.'], ['everyone', 'Mention @everyone, @here, and All Roles', 'Ping everyone at once.'], ['manageMsg', 'Manage Messages', 'Delete messages by other members.'], ['pin', 'Pin Messages', 'Pin or unpin any message.'], ['voiceMsg', 'Send Voice Messages', 'Record and send voice messages.'], ['polls', 'Create Polls', 'Start polls.']]],
  ['Voice Channel Permissions', [['connect', 'Connect', 'Join voice channels.'], ['speak', 'Speak', 'Talk in voice channels.'], ['video', 'Video', 'Share camera or screen.'], ['soundboard', 'Use Soundboard', 'Play soundboard sounds.'], ['muteM', 'Mute Members', 'Mute others for everyone.'], ['moveM', 'Move Members', 'Move or disconnect others.']]],
  ['Stage Channel Permissions', [['requestSpeak', 'Request to Speak', 'Raise a hand in Stage channels.']]],
  ['Events Permissions', [['createEv', 'Create Events', 'Schedule events.'], ['manageEv', 'Manage Events', 'Edit and cancel events.']]],
  ['Advanced Permissions', [['admin', 'Administrator', 'Every permission, and bypasses channel overrides. Grant with care.']]]
];
const DEFAULT_PERMS = ['view', 'invite', 'nick', 'send', 'threads', 'embed', 'attach', 'react', 'voiceMsg', 'polls', 'connect', 'speak', 'video', 'soundboard', 'requestSpeak', 'createEv'];
(function applyRoleDefs() {
  if (state.roleDefs && typeof state.roleDefs === 'object') {
    for (const k of Object.keys(ROLES)) delete ROLES[k];
    for (const [k, r] of Object.entries(state.roleDefs)) {
      if (!r || typeof r.name !== 'string') continue;
      ROLES[k] = { name: r.name.slice(0, 100), color: /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : '#99aab5', icon: typeof r.icon === 'string' ? r.icon.slice(0, 8) : '', hoist: !!r.hoist, mention: !!r.mention, pos: Number(r.pos) || 1, perms: Array.isArray(r.perms) ? r.perms.filter((x) => typeof x === 'string') : DEFAULT_PERMS.slice() };
    }
  }
  for (const r of Object.values(ROLES)) if (!r.perms) r.perms = DEFAULT_PERMS.slice();
})();
function saveRoles() { state.roleDefs = JSON.parse(JSON.stringify(ROLES)); save(); }
function rolesSorted() { return Object.entries(ROLES).sort((a, b) => a[1].pos - b[1].pos); }

/* ---------- Moderation state ---------- */
for (const k of ['bans', 'timeouts', 'audit']) if (!state[k] || typeof state[k] !== 'object' || Array.isArray(state[k])) state[k] = {};
const TIMEOUT_OPTS = [['60 seconds', 60e3], ['5 minutes', 3e5], ['10 minutes', 6e5], ['1 hour', 36e5], ['1 day', 864e5], ['1 week', 6048e5]];
function audit(sid, action, target, detail) {
  const list = state.audit[sid] || (state.audit[sid] = []);
  list.unshift({ at: Date.now(), by: 'you', action, target: target || '', detail: detail || '' });
  if (list.length > 200) list.length = 200;
}
function timedOutUntil(sid, uid) {
  const t = state.timeouts[sid] && state.timeouts[sid][uid];
  return t && t > Date.now() ? t : 0;
}
function timeoutBadge(uid, server) {
  const t = server && timedOutUntil(server.id, uid);
  return t ? `<span class="to-badge" data-tip="Timed out until ${esc(new Date(t).toLocaleString(loc(), { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}">${I.clock}</span>` : '';
}
function timeoutMember(sid, uid, ms) {
  (state.timeouts[sid] || (state.timeouts[sid] = {}))[uid] = Date.now() + ms;
  audit(sid, 'Timed out member', uid, TIMEOUT_OPTS.find((o) => o[1] === ms)?.[0] || '');
  save(); renderAll(); refreshServerSettings();
  toast(`${getUser(uid).name} was timed out.`, '⏳');
}
function removeTimeout(sid, uid) {
  if (state.timeouts[sid]) delete state.timeouts[sid][uid];
  audit(sid, 'Removed timeout', uid);
  save(); renderAll(); refreshServerSettings();
}
function kickMember(sid, uid) {
  const s = serverById(sid), u = getUser(uid);
  if (!s) return;
  openModal({
    title: `Kick ${u.name} from Server`,
    body: `<p style="margin-bottom:12px">Are you sure you want to kick @${esc(u.username)} from the server? They will be able to rejoin again with a new invite.</p><div class="field"><label for="kickWhy">Reason for Kick</label><textarea class="input" id="kickWhy" maxlength="512"></textarea></div>`,
    foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn red" type="button" id="kickGo">Kick</button>`,
    onMount(l) {
      l.querySelector('#kickGo').addEventListener('click', () => {
        s.members = s.members.filter((x) => x !== uid);
        audit(sid, 'Kicked member', uid, l.querySelector('#kickWhy').value.trim());
        save(); closeModal(l); renderAll(); refreshServerSettings();
        toast(`${u.name} was kicked.`, '👢');
      });
    }
  });
}
function banMember(sid, uid) {
  const s = serverById(sid), u = getUser(uid);
  if (!s) return;
  const opts = [["Don't Delete Any", 0], ['Previous Hour', 36e5], ['Previous 6 Hours', 216e5], ['Previous 12 Hours', 432e5], ['Previous 24 Hours', 864e5], ['Previous 3 Days', 2592e5], ['Previous 7 Days', 6048e5]];
  openModal({
    title: `Ban @${esc(u.username)}?`,
    body: `<div class="field"><label for="banDel">Delete message history</label><select class="input" id="banDel">${opts.map(([l, ms]) => `<option value="${ms}">${l}</option>`).join('')}</select></div><div class="field"><label for="banWhy">Reason for Ban</label><textarea class="input" id="banWhy" maxlength="512"></textarea></div>`,
    foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn red" type="button" id="banGo">Ban</button>`,
    onMount(l) {
      l.querySelector('#banGo').addEventListener('click', () => {
        const del = Number(l.querySelector('#banDel').value), why = l.querySelector('#banWhy').value.trim();
        s.members = s.members.filter((x) => x !== uid);
        (state.bans[sid] || (state.bans[sid] = [])).push({ uid, reason: why, at: Date.now() });
        let removed = 0;
        if (del) for (const c of textChannels(s)) { const before = msgs(c.id).length; state.messages[c.id] = msgs(c.id).filter((m) => !(m.authorId === uid && m.ts > Date.now() - del)); removed += before - state.messages[c.id].length; }
        audit(sid, 'Banned member', uid, why);
        save(); closeModal(l); renderAll(); refreshServerSettings();
        toast(`${u.name} was banned${removed ? ` and ${plural(removed, 'message')} deleted` : ''}.`, '🔨');
      });
    }
  });
}
function moderationItems(id, s) {
  if (!s || id === 'you' || !s.members.includes(id) || (s.owner || 'you') !== 'you' || id === s.owner) return [];
  const t = timedOutUntil(s.id, id);
  return [{ sep: true },
    t ? { label: 'Remove Timeout', danger: true, act: () => removeTimeout(s.id, id) } : { label: `Timeout ${getUser(id).name}`, danger: true, submenu: TIMEOUT_OPTS.map(([l, ms]) => ({ label: l, act: () => timeoutMember(s.id, id, ms) })) },
    { label: `Kick ${getUser(id).name}`, danger: true, act: () => kickMember(s.id, id) },
    { label: `Ban ${getUser(id).name}`, danger: true, act: () => banMember(s.id, id) }];
}

/* ---------- AutoMod ---------- */
function automodHit(s, text) {
  const am = s && s.automod;
  if (!am || !am.on || !am.words || !am.words.length || !text) return '';
  const low = text.toLowerCase();
  return am.words.find((w) => {
    const ww = w.toLowerCase();
    if (ww.startsWith('*') || ww.endsWith('*')) return low.includes(ww.replace(/\*/g, ''));
    return new RegExp(`(^|[^\\p{L}\\p{N}])${ww.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'u').test(low);
  }) || '';
}

/* ---------- Full-screen Server Settings ---------- */
let ssEl = null, ssSec = 'overview', ssSid = null, ssRole = null, ssMemberQ = '';
function openServerSettings(sid, sec) {
  const s = serverById(sid);
  if (!s) return;
  closePopouts(); closeMenus(); hideTip();
  ssSid = sid; ssSec = sec || 'overview'; ssRole = null;
  if (!ssEl) {
    ssEl = document.createElement('div');
    ssEl.className = 'settings ss';
    ssEl.setAttribute('role', 'dialog');
    ssEl.setAttribute('aria-label', 'Server Settings');
    document.getElementById('layers').appendChild(ssEl);
    ssEl.addEventListener('click', onSsClick);
    ssEl.addEventListener('input', onSsInput);
    ssEl.addEventListener('change', onSsInput);
  }
  drawServerSettings();
}
function closeServerSettings() {
  if (!ssEl) return false;
  ssEl.remove(); ssEl = null;
  renderAll();
  return true;
}
function refreshServerSettings() { if (ssEl) drawServerSettings(); }
const SS_SECTIONS = (s) => [[s.name.toUpperCase()], ['overview', 'Overview'], ['roles', 'Roles'], ['automod', 'AutoMod'], ['People'], ['members', 'Members'], ['bans', 'Bans'], ['Moderation'], ['audit', 'Audit Log']];
function drawServerSettings() {
  const s = serverById(ssSid);
  if (!ssEl || !s) { closeServerSettings(); return; }
  const nav = SS_SECTIONS(s).map((x) => x.length === 1 ? `<div class="set-h ellip">${esc(x[0])}</div>` : `<button class="set-item${ssSec === x[0] ? ' on' : ''}" type="button" data-ss="${x[0]}">${esc(x[1])}</button>`).join('');
  const st = ssEl.querySelector('.set-main')?.scrollTop || 0;
  ssEl.innerHTML = `<div class="set-side"><nav class="set-nav">${nav}<div class="set-sep"></div><button class="set-item red" type="button" data-ss-act="delete">Delete Server ${I.trash}</button></nav></div>
    <div class="set-main"><div class="set-content">${ssBody(s)}</div><div class="set-close"><button type="button" data-ss-act="close" aria-label="Close server settings"><span>${I.x}</span>ESC</button></div></div>`;
  ssEl.querySelector('.set-main').scrollTop = st;
}
function ssBody(s) {
  const flags = s.sysFlags || { welcome: true, sticker: true, boost: true, tips: true };
  switch (ssSec) {
    case 'overview': return `<h2>Server Overview</h2>
      <div class="ss-ov"><div class="ss-icon" style="background:${esc(s.color)}">${esc(s.icon)}</div>
        <div style="flex:1"><div class="field"><label for="ssoName">Server Name</label><input class="input" id="ssoName" data-sso="name" value="${esc(s.name)}" maxlength="100"></div>
        <div class="field" style="margin:0"><label for="ssoIcon">Icon Text</label><input class="input" id="ssoIcon" data-sso="icon" value="${esc(s.icon)}" maxlength="3"></div></div></div>
      <div class="field"><label>Icon Color</label><div class="accent-row">${['#5865f2', '#eb459e', '#23a55a', '#f0b232', '#ed4245', '#00a8fc', '#9b59b6', '#e8502b'].map((c) => `<button type="button" class="swatch${c === s.color ? ' on' : ''}" style="--c:${c}" data-ss-color="${c}" aria-label="${c}"></button>`).join('')}<input type="color" data-sso="color" value="${esc(s.color)}" aria-label="Custom icon color"></div></div>
      <div class="field"><label for="ssoDesc">Server Description</label><textarea class="input" id="ssoDesc" data-sso="description" maxlength="300" placeholder="Tell new members what this server is about. Shown in the Server Guide.">${esc(s.description || '')}</textarea></div>
      <h3>System Messages Channel</h3><div class="field"><select class="input" data-sso="sysChannel"><option value="">No System Messages</option>${textChannels(s).filter((c) => c.type === 'text').map((c) => `<option value="${esc(c.id)}"${s.sysChannel === c.id ? ' selected' : ''}># ${esc(c.name)}</option>`).join('')}</select><small class="hint">The channel we send system event messages to. These can be turned off at any time.</small></div>
      ${[['welcome', 'Send a random welcome message when someone joins this server.'], ['sticker', 'Prompt members to reply to welcome messages with a sticker.'], ['boost', 'Send a message when someone boosts this server.'], ['tips', 'Send helpful tips for server setup.']].map(([k, t]) => row(t, '', `<button type="button" class="toggle${flags[k] ? ' on' : ''}" role="switch" aria-checked="${!!flags[k]}" data-ss-flag="${k}" aria-label="Toggle"></button>`)).join('')}
      <h3>Default Notification Settings</h3><div class="seg" role="group">${[['all', 'All Messages'], ['mentions', 'Only @mentions']].map(([k, l]) => `<button type="button" class="${(s.defNotif || 'mentions') === k ? 'on' : ''}" data-ss-notif="${k}">${l}</button>`).join('')}</div>`;
    case 'roles': {
      if (ssRole && ROLES[ssRole]) return roleEditorHtml(ssRole, s);
      const list = rolesSorted();
      return `<h2>Roles</h2><p class="hint" style="margin-bottom:16px">Use roles to group your server members and assign permissions. Roles are shared across this demo's servers.</p>
        <div class="ss-everyone" data-ss-role="@everyone"><span class="emoji">👥</span><div><b>Default Permissions</b><small>@everyone · applies to all server members</small></div>${I.chevR || '›'}</div>
        <div class="btn-row" style="justify-content:space-between;align-items:center;margin:16px 0 8px"><span class="flabel" style="margin:0">Roles — ${list.length}</span><button class="btn sm" type="button" data-ss-act="role-new">Create Role</button></div>
        <div class="ss-table"><div class="ss-tr ss-th"><span>Roles — ${list.length}</span><span>Members</span><span></span></div>
        ${list.map(([rid, r]) => { const n = s.members.filter((m) => getUser(m).roles.includes(rid)).length; return `<div class="ss-tr" data-ss-role="${esc(rid)}"><span class="ss-rn"><i style="background:${esc(r.color)}"></i>${r.icon ? `<span class="emoji">${esc(r.icon)}</span>` : ''}${esc(r.name)}</span><span>${n} ${I.user}</span><span class="ss-tr-acts"><button class="ico-btn" type="button" data-ss-role="${esc(rid)}" aria-label="Edit role">${I.edit}</button></span></div>`; }).join('') || '<div class="ss-tr"><span class="hint">No roles yet.</span></div>'}</div>`;
    }
    case 'automod': {
      const am = s.automod || { on: false, words: [] };
      return `<h2>AutoMod</h2><p class="hint" style="margin-bottom:16px">Keep your server tidy without watching every message. Messages that match a rule are blocked before anyone sees them.</p>
        <div class="am-card"><div class="am-head"><span class="emoji" style="font-size:28px">🛡️</span><div style="flex:1"><b>Block Custom Words</b><small>Block messages with words you choose. Use * at either end to match part of a word.</small></div><button type="button" class="toggle${am.on ? ' on' : ''}" role="switch" aria-checked="${!!am.on}" data-ss-act="am-toggle" aria-label="Toggle rule"></button></div>
        <div class="field" style="margin:12px 0 0"><label for="amWords">Blocked words (comma or new line separated, up to 1,000)</label><textarea class="input" id="amWords" data-ss-am="words" rows="4" placeholder="badword, *spoiler*">${esc((am.words || []).join(', '))}</textarea></div>
        <div class="am-resp"><b>Response</b><span>${I.check} Block message, and show the sender a notice</span></div></div>`;
    }
    case 'members': {
      const q = ssMemberQ.toLowerCase();
      const list = s.members.filter((m) => !q || getUser(m).name.toLowerCase().includes(q) || getUser(m).username.toLowerCase().includes(q));
      return `<h2>Server Members</h2><div class="btn-row" style="margin-bottom:12px"><input class="input" id="ssMemQ" data-ss-q placeholder="Search by username" value="${esc(ssMemberQ)}" style="max-width:280px"></div>
        <div class="ss-table mem-t"><div class="ss-tr ss-th"><span>Name</span><span>Member Since</span><span>Roles</span><span></span></div>
        ${list.map((m) => { const u = getUser(m); const t = timedOutUntil(s.id, m); return `<div class="ss-tr"><span class="ss-mn">${avatarHtml(m, 32, { status: false })}<span><b>${esc(u.name)}</b>${timeoutBadge(m, s)}<small>${esc(u.username)}</small></span></span><span>${esc(u.since ? new Date(u.since + 'T12:00:00').toLocaleDateString(loc(), { month: 'short', day: 'numeric', year: 'numeric' }) : 'Today')}</span>
          <span class="ss-mr">${u.roles.filter((r) => ROLES[r]).map((r) => `<span class="role-chip" style="--rc:${ROLES[r].color}">${esc(ROLES[r].name)}</span>`).join('') || '<span class="hint">None</span>'}</span>
          <span class="ss-tr-acts">${m !== (s.owner || 'you') ? `<button class="ico-btn" type="button" data-ss-mem="${esc(m)}" aria-label="Member options">${I.more}</button>` : '<span class="tag" style="background:var(--yellow);color:#000">OWNER</span>'}</span>${t ? '' : ''}</div>`; }).join('')}</div>`;
    }
    case 'bans': {
      const list = state.bans[s.id] || [];
      return `<h2>Server Ban List</h2><p class="hint" style="margin-bottom:16px">Bans are by account. Banned people can't rejoin until you revoke the ban.</p>
        ${list.length ? `<div class="ss-table"><div class="ss-tr ss-th"><span>Member</span><span>Reason</span><span></span></div>${list.map((b, i) => `<div class="ss-tr"><span class="ss-mn">${avatarHtml(b.uid, 32, { status: false })}<b>${esc(getUser(b.uid).name)}</b></span><span>${esc(b.reason || 'No reason given')}</span><span class="ss-tr-acts"><button class="btn red sm" type="button" data-ss-unban="${i}">Revoke Ban</button></span></div>`).join('')}</div>`
          : `<div class="pop-empty"><span class="emoji">🔨</span><b>No bans</b>Ban people from the member list or by right-clicking them.</div>`}`;
    }
    case 'audit': {
      const list = state.audit[s.id] || [];
      return `<h2>Audit Log</h2>${list.length ? `<div class="audit">${list.map((a) => `<div class="au-row">${avatarHtml(a.by, 32, { status: false })}<div><b>${esc(getUser(a.by).name)}</b> ${esc(a.action.toLowerCase())}${a.target ? ` <b>${esc(USERS[a.target] || a.target === 'you' ? getUser(a.target).name : a.target)}</b>` : ''}${a.detail ? ` <span class="hint">· ${esc(a.detail)}</span>` : ''}<small>${esc(fmtRelative(a.at))}</small></div></div>`).join('')}</div>`
        : `<div class="pop-empty"><span class="emoji">📜</span><b>No logs yet</b>Changes and moderation actions in this server show up here.</div>`}`;
    }
  }
  return '';
}
function roleEditorHtml(rid, s) {
  const isEveryone = rid === '@everyone';
  const r = isEveryone ? { name: '@everyone', color: '#99aab5', icon: '', hoist: false, mention: false, perms: s.everyonePerms || DEFAULT_PERMS } : ROLES[rid];
  const colors = ['#99aab5', '#1abc9c', '#2ecc71', '#3498db', '#9b59b6', '#e91e63', '#f1c40f', '#e67e22', '#e74c3c', '#95a5a6', '#607d8b'];
  const permRows = PERM_GROUPS.map(([g, ps]) => `<h3>${esc(g)}</h3>${ps.map(([k, n, d]) => row(esc(n), esc(d), `<button type="button" class="toggle${r.perms.includes(k) ? ' on' : ''}" role="switch" aria-checked="${r.perms.includes(k)}" data-ss-perm="${k}" aria-label="${esc(n)}"></button>`)).join('')}`).join('');
  return `<div class="ss-role-top"><button class="btn link sm" type="button" data-ss-act="role-back">← Back</button><h2 style="margin:0">Edit Role — ${esc(r.name)}</h2></div>
    ${isEveryone ? '<p class="hint" style="margin:8px 0 16px">These permissions apply to everyone in the server.</p>' : `
    <h3>Display</h3><div class="field"><label for="reName">Role Name</label><input class="input" id="reName" data-ss-re="name" value="${esc(r.name)}" maxlength="100"></div>
    <div class="field"><label>Role Color</label><div class="accent-row">${colors.map((c) => `<button type="button" class="swatch${c === r.color ? ' on' : ''}" style="--c:${c}" data-ss-rc="${c}" aria-label="${c}"></button>`).join('')}<input type="color" data-ss-re="color" value="${esc(r.color)}" aria-label="Custom role color"></div></div>
    <div class="field"><label for="reIcon">Role Icon (emoji)</label><input class="input" id="reIcon" data-ss-re="icon" value="${esc(r.icon)}" maxlength="8" style="max-width:120px"></div>
    ${row('Display role members separately from online members', '', `<button type="button" class="toggle${r.hoist ? ' on' : ''}" role="switch" aria-checked="${r.hoist}" data-ss-rf="hoist" aria-label="Toggle"></button>`)}
    ${row('Allow anyone to @mention this role', 'Members with the right permission can always mention every role.', `<button type="button" class="toggle${r.mention ? ' on' : ''}" role="switch" aria-checked="${r.mention}" data-ss-rf="mention" aria-label="Toggle"></button>`)}
    <h3>Manage Members</h3><div class="ss-rm">${s.members.map((m) => `<label class="ss-rm-row">${avatarHtml(m, 24, { status: false })}<span class="ss-rm-n">${esc(getUser(m).name)}</span><input type="checkbox" data-ss-rmem="${esc(m)}"${getUser(m).roles.includes(rid) ? ' checked' : ''}></label>`).join('')}</div>`}
    <h2 style="margin-top:28px">Permissions</h2>${permRows}
    ${isEveryone ? '' : `<div class="btn-row" style="margin-top:24px"><button class="btn red" type="button" data-ss-act="role-delete">Delete Role</button></div>`}`;
}
function onSsClick(ev) {
  const t = ev.target;
  const s = serverById(ssSid);
  if (!s) return;
  const sec = t.closest('[data-ss]');
  if (sec) { ssSec = sec.dataset.ss; ssRole = null; drawServerSettings(); return; }
  const a = t.closest('[data-ss-act]');
  if (a) {
    const act = a.dataset.ssAct;
    if (act === 'close') closeServerSettings();
    else if (act === 'delete') confirmModal({ title: `Delete '${s.name}'`, danger: true, confirm: 'Delete Server', html: `<p>Are you sure you want to delete <b>${esc(s.name)}</b>? This action cannot be undone.</p>`, onConfirm() { closeServerSettings(); state.servers = state.servers.filter((x) => x.id !== s.id); state.order = state.order.filter((x) => x !== s.id); state.folders.forEach((f) => { f.servers = f.servers.filter((x) => x !== s.id); }); state.events = state.events.filter((e) => e.serverId !== s.id); rebuildIndex(); save(); go({ kind: 'home' }, { force: true }); toast(`${s.name} was deleted.`, '🗑️'); } });
    else if (act === 'role-new') { const id = 'r' + uid().slice(-6); ROLES[id] = { name: 'new role', color: '#99aab5', icon: '', hoist: false, mention: false, pos: Math.max(0, ...Object.values(ROLES).map((r) => r.pos)) + 1, perms: DEFAULT_PERMS.slice() }; saveRoles(); audit(s.id, 'Created role', '', 'new role'); ssRole = id; drawServerSettings(); }
    else if (act === 'role-back') { ssRole = null; drawServerSettings(); renderAll(); }
    else if (act === 'role-delete') { const r = ROLES[ssRole]; confirmModal({ title: 'Delete Role', danger: true, confirm: 'Okay', html: `<p>Are you sure you want to delete the role <b>${esc(r.name)}</b>? This action cannot be undone.</p>`, onConfirm() { delete ROLES[ssRole]; for (const k of Object.keys(state.roleEdits)) state.roleEdits[k] = state.roleEdits[k].filter((x) => x !== ssRole); audit(s.id, 'Deleted role', '', r.name); ssRole = null; saveRoles(); renderAll(); drawServerSettings(); } }); }
    else if (act === 'am-toggle') { s.automod = Object.assign({ words: [] }, s.automod, { on: !(s.automod && s.automod.on) }); audit(s.id, s.automod.on ? 'Enabled AutoMod rule' : 'Disabled AutoMod rule', '', 'Block Custom Words'); save(); drawServerSettings(); }
    return;
  }
  const c = t.closest('[data-ss-color]');
  if (c) { s.color = c.dataset.ssColor; save(); renderRail(); drawServerSettings(); return; }
  const fl = t.closest('[data-ss-flag]');
  if (fl) { s.sysFlags = Object.assign({ welcome: true, sticker: true, boost: true, tips: true }, s.sysFlags); s.sysFlags[fl.dataset.ssFlag] = !s.sysFlags[fl.dataset.ssFlag]; save(); drawServerSettings(); return; }
  const nt = t.closest('[data-ss-notif]');
  if (nt) { s.defNotif = nt.dataset.ssNotif; save(); drawServerSettings(); return; }
  const ro = t.closest('[data-ss-role]');
  if (ro) { ssRole = ro.dataset.ssRole; drawServerSettings(); return; }
  const rc = t.closest('[data-ss-rc]');
  if (rc && ROLES[ssRole]) { ROLES[ssRole].color = rc.dataset.ssRc; saveRoles(); drawServerSettings(); return; }
  const rf = t.closest('[data-ss-rf]');
  if (rf && ROLES[ssRole]) { ROLES[ssRole][rf.dataset.ssRf] = !ROLES[ssRole][rf.dataset.ssRf]; saveRoles(); drawServerSettings(); return; }
  const pm = t.closest('[data-ss-perm]');
  if (pm) {
    const k = pm.dataset.ssPerm;
    const r = ssRole === '@everyone' ? { perms: s.everyonePerms || (s.everyonePerms = DEFAULT_PERMS.slice()) } : ROLES[ssRole];
    if (!r) return;
    const i = r.perms.indexOf(k);
    if (i >= 0) r.perms.splice(i, 1); else r.perms.push(k);
    if (ssRole === '@everyone') save(); else saveRoles();
    pm.classList.toggle('on', i < 0); pm.setAttribute('aria-checked', String(i < 0));
    return;
  }
  const mm = t.closest('[data-ss-mem]');
  if (mm) { const id = mm.dataset.ssMem; openMenu([{ label: 'Roles', submenu: rolesSorted().map(([rid, r]) => ({ label: r.name, check: getUser(id).roles.includes(rid), keepOpen: true, act: () => { toggleRole(id, rid); drawServerSettings(); } })) }, ...moderationItems(id, s)], mm, 'bottom-end'); return; }
  const ub = t.closest('[data-ss-unban]');
  if (ub) { const b = (state.bans[s.id] || [])[Number(ub.dataset.ssUnban)]; if (!b) return; state.bans[s.id].splice(Number(ub.dataset.ssUnban), 1); audit(s.id, 'Revoked ban', b.uid); save(); drawServerSettings(); toast(`Ban on ${getUser(b.uid).name} revoked.`, '✅'); }
}
function onSsInput(ev) {
  const t = ev.target, s = serverById(ssSid);
  if (!s) return;
  if (t.dataset.sso) {
    const k = t.dataset.sso;
    if (k === 'name') s.name = t.value.slice(0, 100) || s.name;
    else if (k === 'icon') s.icon = (t.value.trim() || initials(s.name)).toUpperCase().slice(0, 3);
    else if (k === 'color') s.color = t.value;
    else if (k === 'description') s.description = t.value.slice(0, 300);
    else if (k === 'sysChannel') s.sysChannel = t.value;
    if (ev.type === 'change') { audit(s.id, 'Updated server', '', k === 'description' ? 'description' : k === 'sysChannel' ? 'system messages channel' : k); }
    save(); renderRail(); renderTitlebar(); renderSidebar();
    const ic = ssEl.querySelector('.ss-icon'); if (ic) { ic.textContent = s.icon; ic.style.background = s.color; }
    return;
  }
  if (t.dataset.ssAm !== undefined) { s.automod = Object.assign({ on: true }, s.automod, { words: t.value.split(/[,\n]/).map((w) => w.trim()).filter(Boolean).slice(0, 1000) }); save(); return; }
  if (t.dataset.ssRe && ROLES[ssRole]) { const k = t.dataset.ssRe; ROLES[ssRole][k] = k === 'name' ? (t.value.slice(0, 100) || 'new role') : t.value; saveRoles(); if (ev.type === 'change') drawServerSettings(); return; }
  if (t.dataset.ssRmem && ev.type === 'change') { toggleRole(t.dataset.ssRmem, ssRole); return; }
  if (t.dataset.ssQ !== undefined) { ssMemberQ = t.value; const pos = t.selectionStart; drawServerSettings(); const n = ssEl.querySelector('#ssMemQ'); n.focus(); n.setSelectionRange(pos, pos); }
}

/* ---------- Voice messages ---------- */
// Discord's recorder: a bar every 48 ms, 2 px wide every 6 px, 2–24 px tall, eased 45 % toward the latest loudness; 20 minute cap.
const VM = { STEP: 48, PITCH: 6, BAR: 2, MAX: 24, EASE: 0.45, LIMIT: 1200 };
let vmRec = null;
async function startVoiceMessage() {
  if (vmRec) return;
  const chId = currentChannelId();
  if (!chId) return;
  if (!navigator.mediaDevices || !window.MediaRecorder) { toast('Voice messages need a browser with microphone recording.', '🎙️'); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { toast('Microphone access was blocked, so the voice message could not start.', '🎙️'); return; }
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const an = ctx.createAnalyser(); an.fftSize = 512;
  ctx.createMediaStreamSource(stream).connect(an);
  const rec = new MediaRecorder(stream);
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  vmRec = { chId, stream, ctx, an, rec, chunks, start: performance.now(), bars: [], level: 0, raf: 0, last: performance.now() };
  rec.start(250);
  drawVmStrip();
  const buf = new Uint8Array(an.fftSize);
  const tick = () => {
    if (!vmRec) return;
    const now = performance.now();
    an.getByteTimeDomainData(buf);
    let sum = 0; for (const v of buf) sum += ((v - 128) / 128) ** 2;
    const loud = Math.min(1, Math.sqrt(sum / buf.length) * 4);
    while (now - vmRec.last >= VM.STEP) { vmRec.level += (loud - vmRec.level) * VM.EASE; vmRec.bars.push(vmRec.level); vmRec.last += VM.STEP; }
    if (vmRec.bars.length > 600) vmRec.bars.splice(0, vmRec.bars.length - 600);
    const secs = (now - vmRec.start) / 1000;
    const tEl = document.getElementById('vmTime');
    if (tEl) { tEl.textContent = fmtDur(secs); tEl.classList.toggle('blink', secs >= 1169.5); }
    const cv = document.getElementById('vmWave');
    if (cv) {
      const w = cv.clientWidth, h = cv.clientHeight, dpr = devicePixelRatio || 1;
      if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
      const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      g.fillStyle = getComputedStyle(cv).color;
      const n = Math.floor(w / VM.PITCH);
      const bars = vmRec.bars.slice(-n);
      bars.forEach((v, i) => { const bh = 2 + v * (VM.MAX - 2); g.fillRect(w - (bars.length - i) * VM.PITCH, (h - bh) / 2, VM.BAR, bh); });
    }
    if (secs >= VM.LIMIT) { finishVoiceMessage(true); return; }
    vmRec.raf = requestAnimationFrame(tick);
  };
  vmRec.raf = requestAnimationFrame(tick);
}
function fmtDur(s) { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function drawVmStrip() {
  const form = $('composerForm');
  if (!form) return;
  form.classList.add('recording');
  let strip = document.getElementById('vmStrip');
  if (!strip) { strip = document.createElement('div'); strip.id = 'vmStrip'; strip.className = 'vm-strip'; form.appendChild(strip); }
  strip.innerHTML = `<button class="ico-btn" type="button" data-act="vm-cancel" data-tip="Cancel" aria-label="Cancel voice message">${I.trash}</button><span class="vm-dot"></span><span class="vm-time" id="vmTime">0:00</span><canvas id="vmWave" class="vm-wave"></canvas><button class="vm-send" type="button" data-act="vm-send" data-tip="Send" aria-label="Send voice message">${I.send || '➤'}</button>`;
}
function stopVmStream(r = vmRec) {
  if (!r) return;
  cancelAnimationFrame(r.raf);
  r.stream.getTracks().forEach((t) => t.stop());
  try { r.ctx.close(); } catch { /* ignore */ }
  const form = $('composerForm'); if (form) form.classList.remove('recording');
  document.getElementById('vmStrip')?.remove();
}
function cancelVoiceMessage() { if (!vmRec) return; try { vmRec.rec.stop(); } catch { /* ignore */ } stopVmStream(); vmRec = null; }
function finishVoiceMessage(auto) {
  if (!vmRec) return;
  const r = vmRec; vmRec = null;
  const dur = (performance.now() - r.start) / 1000;
  const bars = r.bars.slice();
  r.rec.onstop = () => {
    const blob = new Blob(r.chunks, { type: r.rec.mimeType || 'audio/webm' });
    if (dur < 1 || !blob.size) { toast('That was too short to send.', '🎙️'); return; }
    // Discord shows a voice message's waveform as a fixed set of bars sampled from the recording.
    const N = Math.min(64, Math.max(16, Math.round(dur * 4)));
    const wave = Array.from({ length: N }, (_, i) => { const a = Math.floor(i * bars.length / N), b = Math.max(a + 1, Math.floor((i + 1) * bars.length / N)); const seg = bars.slice(a, b); return Math.round((seg.length ? Math.max(...seg) : 0) * 100) / 100; });
    const fr = new FileReader();
    fr.onload = () => {
      const msg = { id: uid(), authorId: 'you', ts: Date.now(), text: '', voice: { url: fr.result, dur: Math.round(dur * 10) / 10, wave } };
      msgs(r.chId).push(msg); save();
      if (currentChannelId() === r.chId) renderMessages({ toBottom: true });
      if (blob.size > 1.5e6) toast('Long voice messages may not survive a reload: browser storage is small.', '⚠️');
    };
    fr.readAsDataURL(blob);
  };
  try { r.rec.stop(); } catch { /* ignore */ }
  stopVmStream(r);
  if (auto) toast('Voice messages can be up to 20 minutes, so this one was sent.', '🎙️');
}
const vmPlayer = { audio: null, mid: null, speed: 1 };
function voiceMsgHtml(m) {
  const v = m.voice;
  const playing = vmPlayer.mid === m.id && vmPlayer.audio && !vmPlayer.audio.paused;
  return `<div class="vm" data-vm="${esc(m.id)}" style="--p:0"><button class="vm-play" type="button" data-act="vm-play" data-mid="${esc(m.id)}" aria-label="${playing ? 'Pause' : 'Play'}">${playing ? (I.pause || '❚❚') : (I.play || '▶')}</button>
    <span class="vm-bars" data-act="vm-seek" data-mid="${esc(m.id)}">${(v.wave || []).map((x, i, a) => `<i style="height:${Math.round(2 + x * 22)}px" data-i="${i / a.length}"></i>`).join('')}</span>
    <span class="vm-dur">${fmtDur(v.dur)}</span><button class="vm-speed" type="button" data-act="vm-speed" data-tip="Playback speed">${vmPlayer.speed}x</button></div>`;
}
function vmPlay(mid) {
  const f = findMsg(mid);
  if (!f || !f.m.voice) return;
  if (vmPlayer.mid === mid && vmPlayer.audio) { if (vmPlayer.audio.paused) vmPlayer.audio.play().catch(() => {}); else vmPlayer.audio.pause(); vmSync(); return; }
  if (vmPlayer.audio) vmPlayer.audio.pause();
  const a = new Audio(f.m.voice.url);
  a.playbackRate = vmPlayer.speed;
  vmPlayer.audio = a; vmPlayer.mid = mid;
  a.addEventListener('timeupdate', vmSync);
  a.addEventListener('ended', () => { vmPlayer.mid = null; vmSync(true); });
  a.play().catch(() => toast('This voice message could not be played.', '🔇'));
  vmSync();
}
function vmSync(reset) {
  document.querySelectorAll('.vm').forEach((el) => {
    const mine = el.dataset.vm === vmPlayer.mid && vmPlayer.audio;
    const a = vmPlayer.audio;
    const f = findMsg(el.dataset.vm);
    const dur = (a && isFinite(a.duration) && a.duration) || (f && f.m.voice.dur) || 1;
    el.style.setProperty('--p', mine && !reset ? String(a.currentTime / dur) : '0');
    el.querySelectorAll('.vm-bars i').forEach((b) => b.classList.toggle('on', mine && !reset && Number(b.dataset.i) < a.currentTime / dur));
    const btn = el.querySelector('.vm-play');
    const playing = mine && !a.paused && !reset;
    btn.innerHTML = playing ? (I.pause || '❚❚') : (I.play || '▶');
    btn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    if (mine && !reset) el.querySelector('.vm-dur').textContent = fmtDur(a.currentTime);
    else if (f) el.querySelector('.vm-dur').textContent = fmtDur(f.m.voice.dur);
  });
}

/* ---------- Profile themes (Nitro two-colour profiles) ---------- */
function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbToHex(c) { return '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join(''); }
function srgbToLin(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }
function linToSrgb(v) { return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055); }
function rgbToLab(c) {
  const [r, g, b] = c.map(srgbToLin);
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047, y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b, z = (0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
function labToRgb([L, A, B]) {
  const fy = (L + 16) / 116, fx = fy + A / 500, fz = fy - B / 200;
  const fi = (t) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
  const x = fi(fx) * 0.95047, y = fi(fy), z = fi(fz) * 1.08883;
  return [3.2404542 * x - 1.5371385 * y - 0.4985314 * z, -0.9692660 * x + 1.8760108 * y + 0.0415560 * z, 0.0556434 * x - 0.2040259 * y + 1.0572252 * z].map(linToSrgb);
}
function rgbToHsl([r, g, b]) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h / 6, s, l]; }
function hslToRgb([h, s, l]) { if (!s) return [l * 255, l * 255, l * 255]; const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; const k = (t) => { t = (t + 1) % 1; return 255 * (t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p); }; return [k(h + 1 / 3), k(h), k(h - 1 / 3)]; }
function relLum(c) { const [r, g, b] = c.map(srgbToLin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
function profileTheme(id) {
  const p = profOf(id);
  if (!p || !p.themeOn || !okHex(p.themeP) || !okHex(p.themeS)) return null;
  const c1 = hexToRgb(p.themeP), c2 = hexToRgb(p.themeS);
  // Dark when the primary colour's perceived brightness is under half.
  const dark = 1 - (0.299 * c1[0] + 0.587 * c1[1] + 0.114 * c1[2]) / 255 > 0.5;
  // Window colour: the two mixed halfway in Lab, lightness held at ≤10 % (≥80 % on light).
  const a = rgbToLab(c1), b = rgbToLab(c2);
  const hsl = rgbToHsl(labToRgb([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]).map((v) => Math.round(Math.min(255, Math.max(0, v)))));
  hsl[2] = dark ? Math.min(hsl[2], 0.1) : Math.max(hsl[2], 0.8);
  // Button: primary, stepped 18 Lab units until white text contrast is 7–10.
  let btn = c1;
  for (let i = 0; i < 100; i++) { const con = 1.05 / (relLum(btn) + 0.05); if (con >= 7 && con <= 10) break; const lab = rgbToLab(btn); lab[0] += con < 7 ? -18 : 18; btn = labToRgb(lab).map((v) => Math.min(255, Math.max(0, v))); }
  return { dark, p: p.themeP, s: p.themeS, bg: rgbToHex(hslToRgb(hsl)), btn: rgbToHex(btn), overlay: dark ? 'rgba(0,0,0,.6)' : 'rgba(255,255,255,.6)' };
}
function profileThemeAttrs(id) {
  const t = profileTheme(id);
  if (!t) return { cls: '', style: '' };
  return { cls: ` themed ${t.dark ? 'pt-dark' : 'pt-light'}`, style: `--pt1:${t.p};--pt2:${t.s};--ptbg:${t.bg};--ptbtn:${t.btn};--ptov:${t.overlay};` };
}
