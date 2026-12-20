'use strict';
/* ============================================================================
   Main views: chat, messages, friends, voice stage, members, search
   ========================================================================== */
const LINK_PREVIEWS = {
  'www.rust-lang.org': { provider: 'rust-lang.org', title: 'Rust Programming Language', desc: 'A language empowering everyone to build reliable and efficient software.', color: '#f74c00', thumb: '🦀' },
  'doc.rust-lang.org': { provider: 'doc.rust-lang.org', title: 'The Rust Programming Language', desc: 'The official book on the Rust programming language, written by the Rust community.', color: '#f74c00', thumb: '📖' },
  'example.com': { provider: 'example.com', title: 'Example Domain', desc: 'This domain is for use in illustrative examples in documents.', color: '#5865f2', thumb: '🌐' }
};

function mentionsMe(m) {
  if (m.authorId === 'you' || m.deleted) return false;
  if (/<@!?you>/.test(m.text || '') || /(^|[^\w@])@(everyone|here)\b/.test(m.text || '')) return true;
  if (m.replyTo && m.replyPing !== false) { const t = findMsg(m.replyTo); if (t && t.m.authorId === 'you') return true; }
  return false;
}

function chatHeader(info) {
  const ch = info.ch;
  const isDm = ch.type === 'dm';
  const panelOn = ui.membersOpen && !ui.search.open;
  const s = info.server;
  const searchPh = isDm ? `Search ${getUser(ch.userId).name}` : `Search ${s ? s.name : ''}`;
  const muted = isMuted(ch.id);
  const left = isDm
    ? `${avatarHtml(ch.userId, 24, { ring: 'var(--chat)' })}<h1 data-act="profile" data-uid="${esc(ch.userId)}" style="cursor:pointer">${esc(getUser(ch.userId).name)}</h1>`
    : `<span class="h-ico">${channelGlyph(ch)}</span><h1>${esc(ch.name)}</h1>${ch.topic ? `<span class="topic" data-act="topic" data-tip="${esc(ch.topic)}" data-tip-pos="bottom">${esc(ch.topic)}</span>` : ''}`;
  const acts = isDm
    ? `<button class="ico-btn" type="button" data-act="dm-call" data-tip="Start Voice Call" aria-label="Start Voice Call">${I.phone}</button>
       <button class="ico-btn" type="button" data-act="dm-call" data-video="1" data-tip="Start Video Call" aria-label="Start Video Call">${I.video}</button>
       <button class="ico-btn" type="button" data-act="pins" id="pinsBtn" data-tip="Pinned Messages" aria-label="Pinned Messages">${I.pin}</button>
       <button class="ico-btn" type="button" data-act="new-dm" data-tip="Add Friends to DM" aria-label="Add Friends to DM">${I.invite}</button>
       <button class="ico-btn${panelOn ? ' on' : ''}" type="button" data-act="toggle-members" id="membersBtn" data-tip="${panelOn ? 'Hide User Profile' : 'Show User Profile'}" aria-label="Toggle user profile">${I.user}</button>`
    : `<button class="ico-btn" type="button" data-act="threads" id="threadsBtn" data-tip="Threads" aria-label="Threads">${I.thread}</button>
       <button class="ico-btn${muted ? ' on' : ''}" type="button" data-act="notif-menu" id="notifBtn" data-tip="Notification Settings" aria-label="Notification Settings">${muted ? I.bellOff : I.bell}</button>
       <button class="ico-btn" type="button" data-act="pins" id="pinsBtn" data-tip="Pinned Messages" aria-label="Pinned Messages">${I.pin}</button>
       <button class="ico-btn${panelOn ? ' on' : ''}" type="button" data-act="toggle-members" id="membersBtn" data-tip="${panelOn ? 'Hide Member List' : 'Show Member List'}" aria-label="Toggle member list">${I.users}</button>`;
  return `<div class="chat-head">
    <button class="ico-btn menu-btn" type="button" data-act="nav-toggle" aria-label="Open navigation">${I.menu}</button>
    ${left}<span class="grow"></span>
    <div class="h-acts">${acts}
      <div class="search${ui.search.query ? ' has' : ''}" id="searchBox"><input id="searchInput" type="text" placeholder="${esc(searchPh)}" value="${esc(ui.search.query)}" autocomplete="off" aria-label="Search">
        <span class="clr" data-act="clear-search" role="button" aria-label="Clear search">${ui.search.query ? I.x : I.search}</span></div>
    </div>
  </div>`;
}

function renderMain() {
  closeAc();
  const r = state.route;
  if (r.kind === 'home' && !r.dm) { renderFriends(); return; }
  if (r.kind === 'voice') { renderStage(); return; }
  if (r.kind === 'guide') { if (currentServer()) renderGuide(); else { state.route = { kind: 'home' }; renderAll(); } return; }
  const chId = currentChannelId();
  if (r.kind === 'server' && !chId && serverById(r.serverId)) { renderEmptyServer(); return; }
  const info = chInfo(chId);
  if (!info) { state.route = { kind: 'home' }; renderAll(); return; }
  if (info.ch.type === 'forum') { renderForum(info); return; }
  $('main').innerHTML = `${chatHeader(info)}
    <div class="chat-body">
      <div class="chat-col" id="chatCol">
        <div class="scroller" id="scroller"><ol class="msgs" id="msgs" aria-label="Messages in ${esc(info.ch.name)}"></ol></div>
        <div class="composer-wrap" id="composerWrap"></div>
      </div>
      <div id="sidePanel" style="display:contents"></div>
    </div>`;
  renderComposer();
  renderMessages({ toBottom: true });
  renderSidePanel();
  bindScroller();
}

function renderSidePanel() {
  const host = $('sidePanel');
  if (!host) return;
  const chId = currentChannelId();
  const info = chInfo(chId);
  if (ui.thread && state.threads[ui.thread]) { host.innerHTML = threadPanelHtml(); bindThreadPanel(); renderThreadMsgs(); return; }
  if (ui.search.open) { host.innerHTML = resultsHtml(); return; }
  if (!info && ui.membersOpen && currentServer() && state.route.kind === 'server') { host.innerHTML = membersHtml(currentServer()); return; }
  if (!ui.membersOpen || !info) { host.innerHTML = ''; return; }
  if (info.ch.type === 'dm') host.innerHTML = `<aside class="members dm-prof-panel">${profileCard(info.ch.userId, { panel: true })}${typeof dmProfileExtrasHtml === 'function' ? dmProfileExtrasHtml(info.ch.userId) : ''}</aside>`;
  else if (info.server) host.innerHTML = membersHtml(info.server);
  else host.innerHTML = '';
  document.body.classList.toggle('members-drawer', document.body.classList.contains('members-drawer') && innerWidth <= 1240);
}

function renderEmptyServer() {
  const s = currentServer();
  const cat = s.categories[0];
  $('main').innerHTML = `<div class="chat-head"><button class="ico-btn menu-btn" type="button" data-act="nav-toggle" aria-label="Open navigation">${I.menu}</button><span class="grow"></span>
      <div class="h-acts"><button class="ico-btn${ui.membersOpen ? ' on' : ''}" type="button" data-act="toggle-members" id="membersBtn" data-tip="Member List" aria-label="Toggle member list">${I.users}</button></div></div>
    <div class="chat-body"><div class="empty-server" id="chatCol"><div class="es-art"><span class="emoji">🦀</span><span class="es-hash">${I.hash}</span></div>
      <h2>No text channels yet</h2><p>${esc(s.name)} doesn't have any channels. Create one to start chatting, or add a voice channel to hang out.</p>
      <div class="w-acts"><button class="btn" type="button" data-act="create-channel" data-cat="${esc(cat ? cat.id : '')}">${I.plus} Create Channel</button><button class="btn grey" type="button" data-act="invite">${I.invite} Invite People</button></div></div>
      <div id="sidePanel" style="display:contents"></div></div>`;
  renderSidePanel();
}

/* ---------- Members ---------- */
function memberRow(id, server) {
  const u = getUser(id);
  const P = state.config.plugins;
  const nc = nameColor(id);
  const dev = P.platformIndicators && u.status !== 'offline' && u.device && u.device !== 'desktop' ? `<span class="dev-ic" data-tip="${esc(u.device[0].toUpperCase() + u.device.slice(1))}">${I[u.device] || ''}</span>` : '';
  const act = activityHtml(u);
  const ns = nameStyleAttrs(id);
  return `<button class="mem${u.status === 'offline' ? ' offline' : ''}${nameplateCls(id)}" type="button" data-act="profile" data-uid="${esc(id)}" data-ctx="user" data-pop="left">
    ${nameplateVideo(id)}${avatarHtml(id, 32)}
    <span class="mem-txt"><span class="mem-line"><span class="mem-name${ns.cls}" style="${nc ? 'color:' + nc : 'color:var(--header2)'};${ns.style}">${esc(displayName(id, server && server.id))}</span>
      ${u.clan ? `<span class="tag clan">${esc(u.clan.tag)}</span>` : ''}${u.bot ? `<span class="tag app">${u.verified ? I.verified : ''}APP</span>` : ''}${timeoutBadge(id, server)}${dev}</span>
      ${act ? `<span class="mem-act">${act}</span>` : ''}</span>
  </button>`;
}
function membersHtml(s) {
  if (!s) return '';
  const users = s.members.map(getUser);
  const online = users.filter((u) => u.status !== 'offline');
  const offline = users.filter((u) => u.status === 'offline');
  let html = `<aside class="members" id="membersPanel" aria-label="Members">`;
  if (state.config.plugins.memberCount) html += `<div class="mem-count"><span style="color:var(--green)">●</span> ${online.length} Online &nbsp; <span>●</span> ${users.length} Members</div>`;
  const hoisted = Object.entries(ROLES).filter(([, r]) => r.hoist).sort((a, b) => a[1].pos - b[1].pos);
  const used = new Set();
  for (const [rid, role] of hoisted) {
    const list = online.filter((u) => !used.has(u.id) && u.roles.includes(rid));
    if (!list.length) continue;
    list.forEach((u) => used.add(u.id));
    html += `<h3 class="mem-group">${esc(role.name)} — ${list.length}</h3>${list.map((u) => memberRow(u.id, s)).join('')}`;
  }
  const rest = online.filter((u) => !used.has(u.id));
  if (rest.length) html += `<h3 class="mem-group">Online — ${rest.length}</h3>${rest.map((u) => memberRow(u.id, s)).join('')}`;
  if (offline.length) html += `<h3 class="mem-group">Offline — ${offline.length}</h3>${offline.map((u) => memberRow(u.id, s)).join('')}`;
  return html + '</aside>';
}

/* ---------- Message rendering ---------- */
function reactionTip(e, users) {
  const names = users.map((id) => getUser(id).name);
  const label = EMOJI_BY_CHAR.has(e) ? `:${EMOJI_BY_CHAR.get(e)}:` : e;
  const who = names.length <= 3 ? names.join(', ').replace(/, ([^,]*)$/, ' and $1') : `${names.slice(0, 3).join(', ')} and ${names.length - 3} others`;
  return `${label} reacted by ${who}`;
}
function accHtml(m, o = {}) {
  const C = state.config.chat;
  let html = m.voice ? voiceMsgHtml(m) : '';
  for (const a of (m.attachments || [])) {
    if (a.url && ((a.type || '').startsWith('text/') || TEXT_EXT.test(a.name || '')) && !(a.type || '').startsWith('image/')) { html += textPreviewHtml(m, a); continue; }
    if (a.type && a.type.startsWith('image/') && a.url) {
      const sp = a.spoiler && !(ui.revealed && ui.revealed.has(m.id + a.id));
      html += `<div class="att-wrap"><img class="att-img${sp ? ' sp' : ''}" src="${esc(a.url)}" alt="${esc(a.name)}" data-act="${sp ? 'reveal-att' : 'lightbox'}" data-aid="${esc(a.id)}" loading="lazy">${sp ? '<span class="sp-lab"><span>SPOILER</span></span>' : ''}</div>`;
    } else {
      html += `<div class="att-file"><span class="f-ico">${I.file}</span><span class="f-txt"><a ${a.url ? `href="${esc(a.url)}" download="${esc(a.name)}"` : ''}>${esc(a.name)}</a><small>${fmtBytes(a.size || 0)}</small></span>${a.url ? `<a class="ico-btn" href="${esc(a.url)}" download="${esc(a.name)}" data-tip="Download" aria-label="Download">${I.download}</a>` : ''}</div>`;
    }
  }
  if (m.gif) {
    const gurl = safeGifUrl(m.gif.url);
    if (gurl) html += `<div class="gif gif-img" data-tip="${esc(m.gif.label || 'GIF')}" data-tip-pos="top"><span class="g-badge">GIF</span><img src="${esc(gurl)}" alt="${esc(m.gif.label || 'GIF')}" loading="lazy" referrerpolicy="no-referrer"></div>`;
    else html += `<div class="gif" style="--h:${Number(m.gif.h) || 0}" data-tip="${esc(m.gif.label)}" data-tip-pos="top"><span class="g-badge">GIF</span><span><span class="g-emo emoji">${esc(m.gif.emo)}</span>${esc(m.gif.label)}</span></div>`;
  }
  if (m.poll && m.poll.answers) html += pollHtml(m);
  if (m.threadId && !o.noReactions && !o.noThread) html += threadBoxHtml(m);
  if (m.sticker && STICKERS[m.sticker]) html += `<span class="sticker" data-tip="${esc(STICKERS[m.sticker].name)}" data-tip-pos="top">${STICKERS[m.sticker].svg}</span>`;
  if (C.embeds) {
    if (m.embed) html += embedHtml(m.embed);
    else if (!m.gif && !m.sticker && !m.poll && m.text) {
      const linkUrl = linkPvFirstUrl(m.text);
      if (linkUrl) { const lp = linkPreviewEmbed(linkUrl); if (lp) html += embedHtml(lp); }
    }
  }
  if (C.reactions && !o.noReactions) {
    const entries = Object.entries(m.reactions || {}).filter(([, users]) => Array.isArray(users) && users.length);
    const bursts = burstHtml(m);
    if (entries.length || bursts) {
      html += `<div class="reactions">${bursts}${entries.map(([e, users]) => `<button class="reaction${users.includes('you') ? ' me' : ''}" type="button" data-act="react" data-emoji="${esc(e)}" data-tip="${esc(reactionTip(e, users))}" data-tip-pos="top" aria-pressed="${users.includes('you')}"><span class="emoji">${esc(e)}</span><b>${users.length}</b></button>`).join('')}
        <button class="reaction add" type="button" data-act="add-reaction" data-tip="Add Reaction" data-tip-pos="top" aria-label="Add Reaction">${I.smilePlus}</button></div>`;
    }
  }
  return html ? `<div class="m-acc">${html}</div>` : '';
}
function pollHtml(m) {
  const p = m.poll;
  const total = p.answers.reduce((n, a) => n + (a.v || []).length, 0);
  const voted = p.answers.some((a) => (a.v || []).includes('you'));
  const ended = Date.now() > p.ends;
  const show = voted || ended;
  const left = ended ? 'Poll closed' : fmtRelative(p.ends).replace(/^in /, '') + ' left';
  return `<div class="poll"><div class="poll-q">${inline(String(p.q || ''))}</div><div class="poll-sub">${ended ? 'Final results' : 'Select one answer'}</div>
    ${p.answers.map((a, i) => { const n = (a.v || []).length, pct = total ? Math.round(n / total * 100) : 0, mine = (a.v || []).includes('you');
      return `<button class="poll-a${mine ? ' mine' : ''}" type="button" data-act="poll-vote" data-i="${i}"${ended ? ' disabled' : ''}>${show ? `<span class="poll-fill" style="width:${pct}%"></span>` : ''}<span class="poll-t">${inline(String(a.t || ''))}</span>${show ? `<span class="poll-p">${n} · ${pct}%</span>` : '<span class="poll-r"></span>'}</button>`; }).join('')}
    <div class="poll-foot"><span>${plural(total, 'vote')} • ${esc(left)}</span>${voted && !ended ? '<a data-act="poll-unvote">Remove Vote</a>' : ''}</div></div>`;
}
function embedHtml(e) {
  const fields = Array.isArray(e.fields) && e.fields.length ? `<div class="e-fields">${e.fields.map((f) => `<div class="e-field${f.inline ? ' inl' : ''}"><b>${inline(String(f.name || ''))}</b><div class="md">${md(String(f.value || ''))}</div></div>`).join('')}</div>` : '';
  const title = e.title ? `<div class="e-title">${e.url && safeHref(e.url) ? `<a href="${esc(safeHref(e.url))}" target="_blank" rel="noopener noreferrer">${esc(e.title)}</a>` : inline(String(e.title))}</div>` : '';
  return `<div class="embed" style="--ec:${esc(isHex(e.color) ? e.color : '#4e5058')}">
    <div class="e-main">
      ${e.provider ? `<div class="e-provider">${esc(e.provider)}</div>` : ''}
      ${e.author ? `<div class="e-author">${e.authorIcon ? `<span class="emoji">${esc(e.authorIcon)}</span>` : ''}${esc(e.author)}</div>` : ''}
      ${title}${e.desc ? `<div class="e-desc md">${md(String(e.desc))}</div>` : ''}${fields}
    </div>
    ${e.thumb ? `<div class="e-thumb emoji">${esc(e.thumb)}</div>` : '<span></span>'}
    ${e.hero ? `<div class="e-hero emoji">${esc(e.hero)}</div>` : ''}
    ${e.image && linkPvSafeUrl(e.image) ? `<div class="e-image"><img src="${esc(linkPvSafeUrl(e.image))}" alt="" loading="lazy" referrerpolicy="no-referrer"></div>` : ''}
    ${e.footer ? `<div class="e-foot">${esc(e.footer)}</div>` : ''}
  </div>`;
}
function replyHtml(m) {
  const t = findMsg(m.replyTo);
  if (!t) return `<div class="reply"><span class="r-txt"><i>Original message was deleted</i></span></div>`;
  const tm = t.m, u = getUser(tm.authorId), nc = nameColor(tm.authorId);
  let snippet = tm.deleted ? '<i>Message deleted</i>' : tm.text ? `<span class="md">${inline(plainText(tm.text).replace(/\s+/g, ' ').slice(0, 140))}</span>` : `<i>Click to see attachment</i>`;
  return `<div class="reply">${avatarHtml(tm.authorId, 16, { status: false })}<span class="r-name" data-act="profile" data-uid="${esc(tm.authorId)}" style="${nc ? 'color:' + nc : ''}">${m.replyPing !== false ? '@' : ''}${esc(u.name)}</span><span class="r-txt" data-act="jump" data-mid="${esc(tm.id)}">${snippet}</span></div>`;
}
function toolsHtml(m, o = {}) {
  const own = m.authorId === 'you';
  const dev = state.config.advanced.devMode;
  const freq = state.emojiFreq.slice(0, 3);
  return `<div class="m-tools" role="toolbar" aria-label="Message actions">
    ${own ? `<button type="button" class="sx danger" data-act="delete-now" data-tip="Delete" aria-label="Delete">${I.trash}</button>` : ''}
    <button type="button" class="sx" data-act="pin" data-tip="${m.pinned ? 'Unpin' : 'Pin'}" aria-label="Pin">${I.pin}</button>
    <button type="button" class="sx" data-act="mark-unread" data-tip="Mark Unread" aria-label="Mark Unread">${I.mail}</button>
    ${dev ? `<button type="button" class="sx" data-act="copy-id" data-tip="Copy Message ID" aria-label="Copy ID">${I.id}</button>` : ''}
    ${freq.map((e) => `<button type="button" class="q emoji" data-act="quick-react" data-emoji="${esc(e)}" data-tip="Click to react with :${esc(EMOJI_BY_CHAR.get(e) || 'emoji')}:" aria-label="React with ${esc(e)}">${e}</button>`).join('')}
    <span class="sep"></span>
    <button type="button" data-act="add-reaction" data-tip="Add Reaction" aria-label="Add Reaction">${I.smilePlus}</button>
    <button type="button" data-act="super-react" data-tip="Add Super Reaction" aria-label="Add Super Reaction">${I.sparkle}</button>
    ${o.inThread ? '' : own ? `<button type="button" data-act="edit" data-tip="Edit" aria-label="Edit">${I.edit}</button>` : `<button type="button" data-act="reply" data-tip="Reply" aria-label="Reply">${I.reply}</button>`}
    ${o.inThread || m.threadId ? '' : `<button type="button" data-act="create-thread" data-tip="Create Thread" aria-label="Create Thread">${I.thread}</button>`}
    <button type="button" data-act="forward" data-tip="Forward" aria-label="Forward">${I.forward}</button>
    <button type="button" data-act="msg-menu" data-tip="More" aria-label="More">${I.more}</button>
  </div>`;
}
function sysHtml(m) {
  const u = getUser(m.authorId);
  const time = `<time class="m-time" data-tip="${esc(fmtLong(m.ts))}" data-tip-pos="top">${esc(fmtStamp(m.ts))}</time>`;
  let ico = I.joinArrow, cls = 'green', text = '';
  const name = `<b data-act="profile" data-uid="${esc(m.authorId)}">${esc(u.name)}</b>`;
  if (m.sys === 'join') {
    const line = JOIN_LINES[(m.id.charCodeAt(m.id.length - 1) || 0) % JOIN_LINES.length];
    text = esc(line).replace('{u}', name);
  } else if (m.sys === 'pin') {
    ico = I.pin; cls = '';
    text = `${name} pinned <a data-act="jump" data-mid="${esc(m.ref || '')}">a message</a> to this channel. See all <a data-act="pins">pinned messages</a>.`;
  } else if (m.sys === 'call') {
    ico = I.phone; cls = 'green';
    text = `${name} started a call that lasted ${esc(m.text || 'a few seconds')}.`;
  } else if (m.sys === 'thread') {
    ico = I.thread; cls = '';
    const t = state.threads[m.ref];
    text = `${name} started a thread: ${t ? `<a data-act="open-thread" data-tid="${esc(m.ref)}">${esc(t.name)}</a>` : '<i>deleted thread</i>'}. See all <a data-act="threads">threads</a>.`;
  } else if (m.sys === 'channel') {
    ico = I.edit; cls = '';
    text = `${name} ${esc(m.text)}`;
  }
  return `<li class="msg sys" data-mid="${esc(m.id)}" data-ctx="message"><div class="m-main"><span class="sys-ico ${cls}">${ico}</span><div class="m-content">${text} ${time}</div></div></li>`;
}
function msgHtml(m, prev, chId, o = {}) {
  if (m.sys) return sysHtml(m);
  const P = state.config.plugins;
  const compact = state.config.appearance.density === 'compact' && !o.preview;
  const author = getUser(m.authorId);
  const info = chInfo(chId);
  const sid = info && info.server ? info.server.id : null;
  const grouped = !o.preview && prev && !prev.sys && prev.authorId === m.authorId && !m.replyTo && !m.forward && m.ts - prev.ts < 7 * 60000 && sameDay(prev.ts, m.ts) && ui.newDivider[chId] !== m.id;
  const mention = !o.preview && mentionsMe(m);
  const nc = nameColor(m.authorId);
  const editing = ui.editingId === m.id && !o.preview;
  const ns = nameStyleAttrs(m.authorId);
  const nameHtml = `<span class="m-name${ns.cls}" data-act="profile" data-uid="${esc(m.authorId)}" data-ctx="user" style="${nc ? 'color:' + nc + ';' : ''}${ns.style}">${esc(displayName(m.authorId, sid))}</span>`;
  const tagsHtml = `${P.showMeYourName && author.username ? `<span class="m-user">${esc(author.username)}</span>` : ''}${author.clan ? `<span class="tag clan" data-tip="Server Tag: ${esc(author.clan.tag)}"><span class="emoji">${esc(author.clan.icon)}</span>${esc(author.clan.tag)}</span>` : ''}${roleIcon(m.authorId) ? `<span class="role-ico emoji" data-tip="${esc(topRole(m.authorId)?.name || '')}">${roleIcon(m.authorId)}</span>` : ''}${author.bot ? `<span class="tag app" data-tip="${author.verified ? 'Verified App' : 'App'}">${author.verified ? I.verified : ''}APP</span>` : ''}`;
  const edited = m.edited ? `<span class="m-edited" data-tip="${esc(fmtLong(m.editedAt || m.ts))}" data-tip-pos="top">(edited)</span>` : '';
  let content = '';
  if (editing) {
    content = `<div class="inline-edit"><textarea id="editBox" rows="1" aria-label="Edit message">${esc(editableText(m.text))}</textarea>
      <div class="hint">escape to <a data-act="cancel-edit">cancel</a> • enter to <a data-act="save-edit">save</a></div></div>`;
  } else if (m.deleted) {
    content = `<div class="m-content md deleted">${md(m.text)}<span class="del-tag">(deleted)</span></div>`;
  } else {
    const hist = P.messageLogger && Array.isArray(m.history) && m.history.length ? m.history.map((h) => `<div class="m-hist md">${md(h)} <span class="m-edited">(edited)</span></div>`).join('') : '';
    if (m.text) content = hist + `<div class="m-content md${isJumbo(m.text) ? ' jumbo' : ''}">${md(m.text)}${edited}</div>`;
    else if (edited) content = `<div class="m-content">${edited}</div>`;
  }
  let fwd = '';
  if (m.forward) {
    const f = m.forward, src = chInfo(f.chId);
    fwd = `<div class="fwd"><div class="fwd-lab">${I.forward}Forwarded</div>${f.text ? `<div class="m-content md">${md(f.text)}</div>` : ''}${accHtml(f, { noReactions: true })}<div class="fwd-src">${src ? `<a data-act="jump" data-mid="${esc(f.id || '')}">${src.ch.type === 'dm' ? '@' : '#'}${esc(src.ch.name)}</a> • ` : ''}${esc(fmtStamp(f.ts))}</div></div>`;
  }
  const acc = (m.deleted ? '' : accHtml(m, { noThread: !!o.preview })) + (m.ephemeral ? `<div class="eph">${I.eye || '👁'}<span>Only you can see this</span> • <a data-act="dismiss-eph" data-mid="${esc(m.id)}">Dismiss message</a></div>` : '');
  const tools = o.preview || m.deleted || editing ? '' : toolsHtml(m, o);
  const cls = `msg${grouped ? '' : ' head'}${compact ? ' compact-m' : ''}${mention ? ' mention' : ''}${editing ? ' editing' : ''}${ui.flash === m.id ? ' flash' : ''}`;
  const reply = m.replyTo ? replyHtml(m) : '';
  if (compact) {
    return `<li class="${cls}" data-mid="${esc(m.id)}" data-ctx="message">${reply}<div class="m-main"><span class="c-time" data-tip="${esc(fmtLong(m.ts))}" data-tip-pos="top">${esc(fmtClock(m.ts))}</span><span class="m-head">${nameHtml}${tagsHtml}</span> ${content}${fwd}</div>${acc}${tools}</li>`;
  }
  const head = grouped ? `<time class="g-time" data-tip="${esc(fmtLong(m.ts))}" data-tip-pos="top">${esc(fmtClock(m.ts))}</time>`
    : `<button class="m-av" type="button" data-act="profile" data-uid="${esc(m.authorId)}" data-ctx="user" aria-label="${esc(author.name)}">${avatarHtml(m.authorId, 40, { status: false })}</button>
       <div class="m-head">${nameHtml}${tagsHtml}<time class="m-time" data-tip="${esc(fmtLong(m.ts))}" data-tip-pos="top" datetime="${new Date(m.ts).toISOString()}">${esc(fmtStamp(m.ts))}</time></div>`;
  return `<li class="${cls}" data-mid="${esc(m.id)}" data-ctx="message">${reply}<div class="m-main">${head}${content}${fwd}${acc}</div>${tools}</li>`;
}
function editableText(text) {
  return String(text || '').replace(/<@!?([a-z0-9_]+)>/g, (f, id) => '@' + getUser(id).name).replace(/<#([a-z0-9_:-]+)>/g, (f, id) => { const i = chInfo(id); return i ? '#' + i.ch.name : f; });
}
function welcomeHtml(info) {
  const ch = info.ch;
  if (ch.type === 'dm') {
    const u = getUser(ch.userId);
    const isFriend = state.friends.includes(u.id);
    const mutual = state.servers.filter((s) => s.members.includes(u.id));
    const wave = !msgs(ch.id).length && !u.bot ? `<button class="wave-btn" type="button" data-act="wave" data-uid="${esc(u.id)}"><span class="emoji">👋</span>Wave to ${esc(u.name)}</button>` : '';
    return `<li class="welcome dm-welcome">${avatarHtml(u.id, 80, { status: false })}<h2>${esc(u.name)}</h2><h3>${esc(u.username)}</h3>
      <p>This is the beginning of your direct message history with <strong>${esc(u.name)}</strong>.</p>${wave}
      <div class="w-acts">${mutual.length ? `<span class="hint" style="align-self:center;margin-right:8px">${plural(mutual.length, 'Mutual Server')}</span>` : ''}
        ${u.bot ? '' : isFriend ? `<button class="btn grey sm" type="button" data-act="remove-friend" data-uid="${esc(u.id)}">Remove Friend</button>` : `<button class="btn sm" type="button" data-act="add-friend-direct" data-uid="${esc(u.id)}">Add Friend</button>`}
        <button class="btn grey sm" type="button" data-act="block" data-uid="${esc(u.id)}">${state.blocked.includes(u.id) ? 'Unblock' : 'Block'}</button></div></li>`;
  }
  return `<li class="welcome"><div class="w-ico">${channelGlyph(ch)}</div><h2>Welcome to ${ch.type === 'voice' ? '' : '#'}${esc(ch.name)}!</h2>
    <p>This is the start of the ${ch.type === 'voice' ? '' : '#'}${esc(ch.name)} channel.${ch.topic ? ' ' + esc(ch.topic) : ''}</p>
    <div class="w-acts"><button class="btn grey sm" type="button" data-act="edit-channel" data-cid="${esc(ch.id)}">${I.edit} Edit Channel</button></div></li>`;
}
let stickBottom = true;
function renderMessages(o = {}) {
  if (ui.thread && $('tpMsgs')) renderThreadMsgs();
  if ($('forumList')) renderForumList();
  const box = $('scroller'), ol = $('msgs');
  if (!box || !ol) return;
  const chId = currentChannelId();
  const info = chInfo(chId);
  if (!info) return;
  const near = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  const prevTop = box.scrollTop;
  const list = msgs(chId).filter((m) => !(m.deleted && !state.config.plugins.messageLogger) && !state.blocked.includes(m.authorId));
  let html = welcomeHtml(info);
  let prev = null;
  for (const m of list) {
    if (!prev || !sameDay(prev.ts, m.ts)) { html += `<li class="divider" role="separator"><span>${esc(fmtDay(m.ts))}</span></li>`; }
    if (ui.newDivider[chId] === m.id) html += '<li class="divider new" role="separator"><span>New</span></li>';
    html += msgHtml(m, prev, chId);
    prev = m;
  }
  const blockedCount = msgs(chId).filter((m) => state.blocked.includes(m.authorId)).length;
  if (blockedCount) html += `<li class="msg sys"><div class="m-main"><span class="sys-ico">${I.eyeOff}</span><div class="m-content">${plural(blockedCount, 'blocked message')} hidden.</div></div></li>`;
  ol.innerHTML = html;
  renderNewBar(chId);
  if (o.jumpTo) {
    const el = ol.querySelector(`[data-mid="${CSS.escape(o.jumpTo)}"]`);
    if (el) { el.scrollIntoView({ block: 'center' }); stickBottom = false; return; }
  }
  if (o.toBottom || (near && !o.keep) || stickBottom && !o.keep) { box.scrollTop = box.scrollHeight; stickBottom = true; }
  else box.scrollTop = prevTop;
  if (ui.editingId) { const eb = $('editBox'); if (eb) { autoGrow(eb); bindEditBox(eb); } }
}
function bindScroller() {
  const box = $('scroller');
  if (!box) return;
  box.addEventListener('scroll', () => {
    const dist = box.scrollHeight - box.scrollTop - box.clientHeight;
    stickBottom = dist < 80;
    const jb = $('jumpBar');
    if (jb) jb.hidden = dist < 600;
  }, { passive: true });
  box.addEventListener('load', () => { if (stickBottom) box.scrollTop = box.scrollHeight; }, true);
}
function renderNewBar(chId) {
  const col = $('chatCol');
  if (!col) return;
  col.querySelector('.new-bar')?.remove();
  const nb = ui.newBar && ui.newBar[chId];
  if (!nb) return;
  const el = document.createElement('div');
  el.className = 'new-bar';
  el.innerHTML = `<button type="button" data-act="jump-new">${nb.n > 99 ? '99+' : nb.n} new message${nb.n === 1 ? '' : 's'} since ${esc(fmtClock(nb.since))}</button><button type="button" data-act="mark-read-bar">Mark As Read ${I.checkAll}</button>`;
  col.prepend(el);
}

/* ---------- Search ---------- */
function runSearch(raw) {
  const q = raw.trim();
  ui.search.query = q;
  if (!q) { ui.search.open = false; ui.search.results = null; renderSidePanel(); return; }
  const filters = { from: [], in: [], has: [], mentions: [], pinned: false };
  const words = [];
  for (const tok of q.match(/(\w+:"[^"]+"|\S+)/g) || []) {
    const fm = tok.match(/^(from|in|has|mentions|pinned):"?([^"]+)"?$/i);
    if (fm) { const k = fm[1].toLowerCase(); if (k === 'pinned') filters.pinned = /^(true|yes)$/i.test(fm[2]); else filters[k].push(fm[2].toLowerCase()); }
    else words.push(tok.toLowerCase());
  }
  const chIds = currentServer() ? textChannels(currentServer()).map((c) => c.id) : [currentChannelId()];
  const results = [];
  for (const chId of chIds) {
    const info = chInfo(chId);
    if (filters.in.length && !filters.in.some((n) => info.ch.name.toLowerCase().includes(n.replace(/^#/, '')))) continue;
    for (const m of msgs(chId)) {
      if (m.sys || m.deleted) continue;
      const u = getUser(m.authorId);
      const text = plainText(m.text || '') + ' ' + (m.embed ? (m.embed.title || '') + ' ' + (m.embed.desc || '') : '');
      const lower = text.toLowerCase();
      if (filters.from.length && !filters.from.some((n) => u.name.toLowerCase().includes(n.replace(/^@/, '')) || (u.username || '').includes(n.replace(/^@/, '')))) continue;
      if (filters.mentions.length && !filters.mentions.some((n) => { const id = Object.keys(USERS).concat('you').find((k) => getUser(k).name.toLowerCase().includes(n.replace(/^@/, ''))); return id && (m.text || '').includes(`<@${id}>`); })) continue;
      if (filters.pinned && !m.pinned) continue;
      if (filters.has.length) {
        const ok = filters.has.every((h) => (h === 'link' && /https?:\/\//.test(m.text || '')) || (h === 'image' && (m.attachments || []).some((a) => (a.type || '').startsWith('image/'))) || (h === 'file' && (m.attachments || []).length) || (h === 'embed' && (m.embed || m.gif)) || (h === 'sticker' && m.sticker) || (h === 'gif' && m.gif));
        if (!ok) continue;
      }
      if (words.length && !words.every((w) => lower.includes(w))) continue;
      results.push({ m, chId });
    }
  }
  results.sort((a, b) => b.m.ts - a.m.ts);
  ui.search.results = { words, list: results };
  ui.search.open = true;
  renderSidePanel();
  if (innerWidth <= 1240) document.body.classList.remove('members-drawer');
}
function resultsHtml() {
  const r = ui.search.results || { list: [], words: [] };
  const hl = (html) => { let out = html; for (const w of r.words) { if (w.length < 2) continue; out = out.replace(new RegExp(`(?![^<]*>)(${escRe(esc(w))})`, 'gi'), '<mark>$1</mark>'); } return out; };
  let body = '';
  if (!r.list.length) body = `<div class="results-empty"><span class="emoji">🔍</span>We searched far and wide. Unfortunately, no results were found.</div>`;
  else {
    let lastCh = null;
    for (const { m, chId } of r.list.slice(0, 100)) {
      const info = chInfo(chId);
      if (chId !== lastCh) { body += `<div class="res-ch">${channelGlyph(info.ch)}${esc(info.ch.name)}</div>`; lastCh = chId; }
      const u = getUser(m.authorId), nc = nameColor(m.authorId);
      body += `<div class="res" data-act="jump" data-mid="${esc(m.id)}">${avatarHtml(m.authorId, 40, { status: false })}<span class="jump">Jump</span>
        <div class="m-head"><span class="m-name" style="${nc ? 'color:' + nc : ''}">${esc(u.name)}</span><span class="m-time">${esc(fmtStamp(m.ts))}</span></div>
        <div class="m-content md">${hl(md(m.text || (m.embed ? m.embed.title || '' : m.gif ? 'GIF: ' + m.gif.label : m.sticker ? 'Sticker' : 'Attachment')))}</div></div>`;
    }
  }
  return `<aside class="results" aria-label="Search results"><div class="results-head"><b>${r.list.length.toLocaleString()} Result${r.list.length === 1 ? '' : 's'}</b><span class="grow"></span><button class="ico-btn" type="button" data-act="close-search" aria-label="Close search">${I.x}</button></div><div class="results-list">${body}</div></aside>`;
}

/* ---------- Friends ---------- */
function renderFriends() {
  const tab = ui.friendsTab;
  const pendingIn = state.pending.filter((p) => p.dir === 'in').length;
  const tabs = [['online', 'Online'], ['all', 'All'], ['pending', 'Pending'], ['blocked', 'Blocked']].map(([k, l]) => `<button class="fr-tab${tab === k ? ' on' : ''}" type="button" data-act="friends-tab" data-tab="${k}">${l}${k === 'pending' && pendingIn ? `<span class="badge">${pendingIn}</span>` : ''}</button>`).join('')
    + `<button class="fr-tab add${tab === 'add' ? ' on' : ''}" type="button" data-act="friends-tab" data-tab="add">Add Friend</button>`;
  $('main').innerHTML = `<div class="chat-head"><button class="ico-btn menu-btn" type="button" data-act="nav-toggle" aria-label="Open navigation">${I.menu}</button>
      <span class="h-ico">${I.friends}</span><h1>Friends</h1><span style="width:1px;height:24px;background:var(--border);margin:0 8px"></span>
      <div class="fr-tabs">${tabs}</div><span class="grow"></span>
      <div class="h-acts"><button class="ico-btn" type="button" data-act="new-dm" data-tip="New Group DM" aria-label="New Group DM">${I.chat}</button></div></div>
    <div class="friends"><div class="friends-main"><div class="fr-list" id="frList"></div></div><aside class="active-now" id="activeNow"></aside></div>`;
  renderFriendList();
  renderActiveNow();
}
function friendRow(id, kind) {
  const u = getUser(id);
  let sub = activityText(u) || statusLabel(u.status, u.device === 'mobile' && u.status === 'online');
  let acts = `<button class="round" type="button" data-act="open-dm" data-uid="${esc(id)}" data-tip="Message" aria-label="Message">${I.chat}</button><button class="round" type="button" data-act="friend-menu" data-uid="${esc(id)}" data-tip="More" aria-label="More">${I.more}</button>`;
  if (kind === 'in') { sub = 'Incoming Friend Request'; acts = `<button class="round ok" type="button" data-act="accept-friend" data-uid="${esc(id)}" data-tip="Accept" aria-label="Accept">${I.check}</button><button class="round no" type="button" data-act="ignore-friend" data-uid="${esc(id)}" data-tip="Ignore" aria-label="Ignore">${I.x}</button>`; }
  if (kind === 'out') { sub = 'Outgoing Friend Request'; acts = `<button class="round no" type="button" data-act="ignore-friend" data-uid="${esc(id)}" data-tip="Cancel" aria-label="Cancel">${I.x}</button>`; }
  if (kind === 'blocked') { sub = 'Blocked'; acts = `<button class="round" type="button" data-act="block" data-uid="${esc(id)}" data-tip="Unblock" aria-label="Unblock">${I.x}</button>`; }
  return `<div class="fr-row" data-act="${kind === 'friend' ? 'open-dm' : 'profile'}" data-uid="${esc(id)}" data-ctx="user">${avatarHtml(id, 32, { ring: 'var(--chat)' })}
    <div class="fr-txt"><div class="fr-name">${esc(u.name)}<small>${esc(u.username)}</small></div><div class="fr-sub ellip">${esc(sub)}</div></div>${acts}</div>`;
}
function renderFriendList() {
  const host = $('frList');
  if (!host) return;
  const tab = ui.friendsTab;
  if (tab === 'add') {
    host.innerHTML = `<div class="add-friend"><h2>Add Friend</h2><p>You can add friends with their username. Try <b>rustfmt</b>.</p>
      <form class="add-box" id="addFriendForm"><input id="addFriendInput" placeholder="You can add friends with their username." autocomplete="off" aria-label="Username"><button class="btn sm" type="submit" id="addFriendBtn" disabled>Send Friend Request</button></form>
      <div class="add-msg" id="addFriendMsg"></div></div>
      <div class="side-sep" style="margin:28px 0"></div>
      <h2 style="font-size:16px;color:var(--header);margin-bottom:12px">Other places to make friends</h2>
      <button class="radio-card" type="button" data-act="discover" style="max-width:360px">${I.compass}<span class="rc-t"><b>Explore Discoverable Servers</b><small>Demo only</small></span>${I.chevRight}</button>`;
    const inp = $('addFriendInput'), btn = $('addFriendBtn');
    inp.addEventListener('input', () => { btn.disabled = !inp.value.trim(); $('addFriendMsg').textContent = ''; });
    $('addFriendForm').addEventListener('submit', (ev) => { ev.preventDefault(); sendFriendRequest(inp.value); });
    setTimeout(() => inp.focus(), 20);
    return;
  }
  const q = (ui.friendsQuery || '').toLowerCase();
  let rows = [], label = '';
  if (tab === 'online' || tab === 'all') {
    const list = state.friends.filter((id) => tab === 'all' || getUser(id).status !== 'offline').filter((id) => !q || getUser(id).name.toLowerCase().includes(q));
    rows = list.map((id) => friendRow(id, 'friend'));
    label = `${tab === 'online' ? 'Online' : 'All friends'} — ${list.length}`;
  } else if (tab === 'pending') {
    rows = state.pending.filter((p) => !q || getUser(p.id).name.toLowerCase().includes(q)).map((p) => friendRow(p.id, p.dir));
    label = `Pending — ${rows.length}`;
  } else if (tab === 'blocked') {
    rows = state.blocked.map((id) => friendRow(id, 'blocked'));
    label = `Blocked — ${rows.length}`;
  }
  const empty = { online: ['🦀', 'No one\'s around to play with the crab.'], all: ['🦀', 'The crab is waiting on friends. Add some with the Add Friend button.'], pending: ['📮', 'There are no pending friend requests.'], blocked: ['🦔', 'You haven\'t blocked anyone.'] }[tab];
  host.innerHTML = `<div class="fr-search"><input id="friendSearch" placeholder="Search" value="${esc(ui.friendsQuery || '')}" autocomplete="off" aria-label="Search friends">${I.search}</div>
    ${rows.length ? `<div class="fr-count">${esc(label)}</div>${rows.join('')}` : `<div class="empty-state"><span class="emoji">${empty[0]}</span>${esc(empty[1])}</div>`}`;
  const fs = $('friendSearch');
  fs.addEventListener('input', () => { ui.friendsQuery = fs.value; const pos = fs.selectionStart; renderFriendList(); const n = $('friendSearch'); n.focus(); n.setSelectionRange(pos, pos); });
}
function renderActiveNow() {
  const host = $('activeNow');
  if (!host) return;
  const cards = state.friends.map(getUser).filter((u) => u.status !== 'offline' && u.activity && (u.activity.type !== 'custom' || Object.values(ui.voiceStates).some((l) => l.includes(u.id))));
  host.innerHTML = `<h2>Active Now</h2>${cards.length ? cards.map((u) => {
    const vc = Object.entries(ui.voiceStates).find(([, l]) => l.includes(u.id));
    const vinfo = vc ? chInfo(vc[0]) : null;
    const a = u.activity;
    return `<div class="an-card" data-act="profile" data-uid="${esc(u.id)}" data-pop="left"><div class="an-top">${avatarHtml(u.id, 40)}<div><b>${esc(u.name)}</b><small>${vinfo ? esc(vinfo.server.name) : esc(activityText(u))}</small></div></div>
      ${vinfo ? `<div class="an-act"><span class="an-ico">${I.speaker}</span><div><b>${esc(vinfo.ch.name)}</b><small>${plural(voiceUsers(vinfo.ch.id).length, 'person')} in voice</small></div></div>`
        : a.type !== 'custom' ? `<div class="an-act"><span class="an-ico emoji">${a.type === 'listening' ? '🎵' : '🎮'}</span><div><b>${esc(a.text)}</b><small>${esc(a.detail || (a.type === 'playing' ? 'Playing' : 'Listening'))}</small></div></div>` : ''}</div>`;
  }).join('') : '<div class="pop-empty"><b>It\'s quiet for now…</b>When a friend starts an activity, like playing a game or hanging out on voice, it will show here.</div>'}`;
}
function sendFriendRequest(raw) {
  const name = raw.trim().toLowerCase().replace(/^@/, '');
  const msg = $('addFriendMsg');
  const id = Object.keys(USERS).find((k) => USERS[k].username === name);
  if (!id || USERS[id].bot) { msg.className = 'add-msg err'; msg.textContent = id ? 'Apps can\'t be added as friends.' : 'Hm, didn\'t work. Double check that the username is correct.'; return; }
  if (state.friends.includes(id)) { msg.className = 'add-msg err'; msg.textContent = 'You\'re already friends with that user!'; return; }
  const inc = state.pending.find((p) => p.id === id && p.dir === 'in');
  if (inc) { acceptFriend(id); msg.className = 'add-msg ok'; msg.textContent = `You and ${USERS[id].name} are now friends!`; return; }
  if (!state.pending.some((p) => p.id === id)) state.pending.push({ id, dir: 'out' });
  save();
  msg.className = 'add-msg ok';
  msg.textContent = `Success! Your friend request to ${USERS[id].name} was sent.`;
  $('addFriendInput').value = ''; $('addFriendBtn').disabled = true;
  later(() => {
    if (!state.pending.some((p) => p.id === id && p.dir === 'out')) return;
    acceptFriend(id, true);
    toast(`${USERS[id].name} accepted your friend request.`, '🤝');
  }, 4000);
}
function acceptFriend(id, quiet) {
  state.pending = state.pending.filter((p) => p.id !== id);
  if (!state.friends.includes(id)) state.friends.push(id);
  save();
  if (!quiet) toast(`You and ${getUser(id).name} are now friends.`, '🤝');
  renderRail(); renderSidebar(); if (state.route.kind === 'home' && !state.route.dm) renderFriends(); updateTitle();
}

/* ---------- Voice stage ---------- */
function renderStage() {
  const chId = state.route.channelId;
  const info = chInfo(chId);
  if (!info) { state.route = { kind: 'home' }; renderAll(); return; }
  if (info.ch.stage) { renderStageChannel(info); return; }
  const connected = ui.voice.channelId === chId;
  const people = voiceUsers(chId);
  const tiles = people.map((id) => {
    const u = getUser(id), me = id === 'you';
    const muted = me && (ui.voice.muted || ui.voice.deaf);
    const video = me && ui.voice.video && ui.voice.stream;
    return `<div class="tile${ui.speaking.has(id) ? ' speaking' : ''}" data-vuid="${esc(id)}" data-act="profile" data-uid="${esc(id)}" style="--tile:color-mix(in srgb, ${esc(u.color)} 30%, #1e1f22)">
      ${video ? '<video data-stream="cam" autoplay muted playsinline></video>' : avatarHtml(id, 80, { status: false })}
      <span class="t-name">${muted ? I.micOff : ''}${esc(u.name)}${ui.live[id] ? ' <span class="live" style="background:var(--red);border-radius:4px;padding:0 4px;font-size:11px">LIVE</span>' : ''}</span></div>`;
  }).join('') + (connected && ui.voice.screen && ui.voice.screenStream ? `<div class="tile" data-vuid="screen"><video data-stream="screen" autoplay muted playsinline></video><span class="t-name">${esc(getUser('you').name)}'s screen</span></div>` : '');
  $('main').innerHTML = `<div class="stage">
    <div class="stage-top"><button class="ico-btn menu-btn" type="button" data-act="nav-toggle" style="color:#fff">${I.menu}</button>${I.speaker}<span>${esc(info.ch.name)}</span><span class="grow" style="flex:1"></span>
      <button class="ico-btn" type="button" data-act="invite" data-tip="Invite to Voice" style="color:#b5bac1">${I.invite}</button></div>
    <div class="stage-grid" id="stageGrid">${people.length ? tiles : `<div class="stage-empty"><span class="emoji" style="font-size:64px">🔊</span><h2>${esc(info.ch.name)}</h2><p>No one is currently in voice.</p></div>`}</div>
    <div class="stage-bar">${connected ? `
      <button type="button" class="${ui.voice.video ? 'on' : ''}" data-act="toggle-video" data-tip="${ui.voice.video ? 'Turn Off Camera' : 'Turn On Camera'}">${I.video}</button>
      <button type="button" class="${ui.voice.screen ? 'on' : ''}" data-act="toggle-screen" data-tip="${ui.voice.screen ? 'Stop Streaming' : 'Share Your Screen'}">${I.screen}</button>
      <button type="button" class="${ui.voice.muted ? 'off' : ''}" data-act="mute" data-tip="${ui.voice.muted ? 'Unmute' : 'Mute'}">${ui.voice.muted ? I.micOff : I.mic}</button>
      <button type="button" data-act="soundboard" data-tip="Soundboard">${I.sound}</button>
      <button type="button" class="hang" data-act="disconnect" data-tip="Disconnect">${I.hang}</button>` : `<button class="btn green" type="button" data-act="join-voice" data-cid="${esc(chId)}" style="width:auto;border-radius:8px;height:44px;padding:0 24px">Join Voice</button>`}</div>
  </div>`;
  for (const v of $('main').querySelectorAll('video[data-stream]')) {
    v.srcObject = v.dataset.stream === 'cam' ? ui.voice.stream : ui.voice.screenStream;
  }
}
function updateSpeaking() {
  document.querySelectorAll('[data-vuid]').forEach((el) => el.classList.toggle('speaking', ui.speaking.has(el.dataset.vuid)));
}

/* ---------- Render everything ---------- */
function renderAll() {
  renderTitlebar();
  renderRail();
  renderSidebar();
  renderUserArea();
  renderMain();
  updateTitle();
}
