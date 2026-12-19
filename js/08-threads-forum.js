'use strict';
/* ============================================================================
   Threads, forum channels, Super Reactions, file previews, cosmetics,
   pinned channels, Move to…, formatting toolbar
   ========================================================================== */

/* ---------- Threads ---------- */
function threadsIn(chId) { return Object.values(state.threads).filter((t) => t.parent === chId).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || lastActivity(b) - lastActivity(a)); }
function lastActivity(t) { const l = msgs(t.id); return l.length ? l[l.length - 1].ts : t.created; }
function threadCount(t) { return msgs(t.id).filter((m) => !m.sys).length; }
function createThread({ parent, name, starter = null, forum = false, tags = [], firstText = '' }) {
  const id = 'th:' + uid();
  state.threads[id] = { id, parent, name: String(name).slice(0, 100), starter, forum, tags, created: Date.now(), by: 'you' };
  state.messages[id] = [];
  if (firstText) state.messages[id].push({ id: uid(), authorId: 'you', ts: Date.now(), text: prepareText(firstText) });
  if (starter) { const f = findMsg(starter); if (f) f.m.threadId = id; }
  if (!forum) msgs(parent).push({ id: uid(), authorId: 'you', ts: Date.now(), sys: 'thread', ref: id, text: '' });
  save();
  return id;
}
function threadNameModal({ parent, starter }) {
  const f = starter ? findMsg(starter) : null;
  const def = f ? plainText(f.m.text).replace(/\s+/g, ' ').trim().slice(0, 40) || 'New Thread' : '';
  openModal({
    title: 'Create Thread', sub: f ? 'Start a thread from this message.' : 'Threads are temporary channels for a side conversation.',
    body: `<div class="field"><label for="thName">Thread Name</label><input class="input" id="thName" maxlength="100" value="${esc(def)}" placeholder="New Thread"></div>
      ${f ? `<div class="msg-preview"><ol class="msgs" style="padding:0">${msgHtml(f.m, null, f.chId, { preview: true })}</ol></div>` : `<div class="field"><label for="thFirst">Starter Message</label><textarea class="input" id="thFirst" placeholder="Say something to start it off" maxlength="2000"></textarea></div>`}`,
    foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn" type="button" id="thGo">Create Thread</button>`,
    onMount(l) {
      const go = () => {
        const name = l.querySelector('#thName').value.trim() || 'New Thread';
        const first = l.querySelector('#thFirst') ? l.querySelector('#thFirst').value.trim() : '';
        closeModal(l);
        const id = createThread({ parent, name, starter, firstText: first });
        renderMessages({ keep: true });
        openThread(id);
      };
      l.querySelector('#thGo').addEventListener('click', go);
      l.querySelector('#thName').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } });
    }
  });
}
function openThread(id, flashMid) {
  if (!state.threads[id]) return;
  ui.thread = id;
  ui.search.open = false;
  closePopouts();
  renderSidePanel();
  if (innerWidth <= 1240) { document.body.classList.add('members-drawer'); syncScrim(); }
  if (flashMid) {
    ui.flash = flashMid;
    renderThreadMsgs(flashMid);
    setTimeout(() => { if (ui.flash === flashMid) ui.flash = null; }, 2200);
  }
  setTimeout(() => $('tpComposer')?.focus(), 30);
}
function closeThread() {
  ui.thread = null;
  document.body.classList.remove('members-drawer'); syncScrim();
  renderSidePanel();
}
function threadPanelHtml() {
  const t = state.threads[ui.thread];
  const parent = chInfo(t.parent);
  return `<aside class="thread-panel" aria-label="Thread ${esc(t.name)}">
    <div class="tp-head"><span class="tp-ico">${t.forum ? I.forum : I.thread}</span><b class="ellip">${esc(t.name)}</b>
      ${parent ? `<span class="tp-parent ellip">${channelGlyph(parent.ch).replace('<svg', '<svg width="14" height="14"')}${esc(parent.ch.name)}</span>` : ''}<span class="grow"></span>
      <button class="ico-btn" type="button" data-act="thread-menu" data-tid="${esc(t.id)}" data-tip="More" aria-label="Thread options">${I.more}</button>
      <button class="ico-btn" type="button" data-act="close-thread" data-tip="Close" aria-label="Close thread">${I.x}</button></div>
    <div class="scroller" id="tpScroll"><ol class="msgs" id="tpMsgs"></ol></div>
    <div class="tp-compose"><form class="composer" id="tpForm" autocomplete="off"><span style="width:16px;flex:0 0 16px"></span>
      <textarea id="tpComposer" rows="1" placeholder="Message ${esc(t.name.length > 40 ? t.name.slice(0, 40) + '…' : t.name)}" aria-label="Message thread"></textarea>
      <div class="c-btns"><button class="ico-btn emoji-btn" type="button" data-act="tp-emoji" data-tip="Select emoji" aria-label="Select emoji">${I.smile}</button></div></form></div>
  </aside>`;
}
function bindThreadPanel() {
  const ta = $('tpComposer'), form = $('tpForm');
  if (!ta) return;
  ta.value = ui.drafts[ui.thread] || '';
  autoGrow(ta);
  ta.addEventListener('input', () => { autoGrow(ta); ui.drafts[ui.thread] = ta.value; });
  ta.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); sendThread(); }
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeThread(); }
  });
  form.addEventListener('submit', (ev) => { ev.preventDefault(); sendThread(); });
}
function sendThread() {
  const ta = $('tpComposer');
  const tid = ui.thread;
  if (!ta || !tid) return;
  let raw = ta.value.trim();
  if (!raw) return;
  if (raw.length > 2000) { toast('Thread messages can be up to 2,000 characters.', '✋'); return; }
  if (raw.startsWith('/')) { const r = runSlash(raw); if (r.error) { toast(r.error, '⚠️'); return; } if (r.handled) { ta.value = ''; return; } raw = r.text || ''; }
  const text = prepareText(raw);
  msgs(tid).push({ id: uid(), authorId: 'you', ts: Date.now(), text });
  ta.value = ''; autoGrow(ta); delete ui.drafts[tid];
  save();
  renderThreadMsgs();
  if ($('msgs')) renderMessages({ keep: true });
  if ($('forumList')) renderForumList();
}
function renderThreadMsgs(jumpMid) {
  const ol = $('tpMsgs'), box = $('tpScroll');
  const t = state.threads[ui.thread];
  if (!ol || !t) return;
  const near = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  const starter = t.starter ? findMsg(t.starter) : null;
  let html = `<li class="tp-intro"><div class="w-ico">${t.forum ? I.forum : I.thread}</div><h2>${esc(t.name)}</h2>
    <p>Started by <b>${esc(getUser(t.by || 'you').name)}</b> ${esc(fmtRelative(t.created))}${t.tags && t.tags.length ? ' · ' + t.tags.map((x) => `<span class="ftag">${esc(x)}</span>`).join(' ') : ''}</p></li>`;
  if (starter) html += `<li class="divider"><span>Original message</span></li>` + msgHtml(starter.m, null, starter.chId, { preview: true });
  let prev = null;
  for (const m of msgs(t.id)) {
    if (!prev || !sameDay(prev.ts, m.ts)) html += `<li class="divider" role="separator"><span>${esc(fmtDay(m.ts))}</span></li>`;
    html += msgHtml(m, prev, t.id, { inThread: true });
    prev = m;
  }
  if (!msgs(t.id).length) html += `<li class="hint" style="padding:16px;text-align:center">No messages yet. Say something!</li>`;
  ol.innerHTML = html;
  if (jumpMid) { const el = ol.querySelector(`[data-mid="${CSS.escape(jumpMid)}"]`); if (el) { el.scrollIntoView({ block: 'center' }); return; } }
  if (near || !box.dataset.init) { box.scrollTop = box.scrollHeight; box.dataset.init = '1'; }
}
function threadBoxHtml(m) {
  const t = state.threads[m.threadId];
  if (!t) return '';
  const list = msgs(t.id).filter((x) => !x.sys);
  const last = list[list.length - 1];
  return `<div class="thread-box" data-act="open-thread" data-tid="${esc(t.id)}"><div class="tb-top"><b>${esc(t.name)}</b><span>${plural(list.length, 'Message')} ›</span></div>
    <div class="tb-last">${last ? `${avatarHtml(last.authorId, 16, { status: false })}<b>${esc(getUser(last.authorId).name)}</b><span class="ellip">${esc(plainText(last.text).slice(0, 80) || 'Attachment')}</span><span class="tb-when">${esc(fmtRelative(last.ts))}</span>` : '<span>There are no recent messages in this thread.</span>'}</div></div>`;
}
function openThreadsPopout(anchor) {
  if (popoutIs('threads')) { closePopouts(); return; }
  const chId = currentChannelId();
  const list = threadsIn(chId);
  const body = list.length ? list.map((t) => { const n = threadCount(t); return `<div class="res" data-act="open-thread" data-tid="${esc(t.id)}" style="padding-left:12px;min-height:0"><div class="m-head" style="display:flex;gap:8px;align-items:center">${I.thread.replace('<svg', '<svg width="18" height="18"')}<b style="color:var(--header)" class="ellip">${esc(t.name)}</b><span style="flex:1"></span><span class="m-time">${esc(fmtRelative(lastActivity(t)))}</span></div><div class="m-content" style="font-size:13px;color:var(--header2)">${plural(n, 'message')} · started by ${esc(getUser(t.by || 'you').name)}</div></div>`; }).join('')
    : `<div class="pop-empty"><span class="emoji">🧵</span><b>There are no threads.</b>Stay focused on a conversation with a thread — a temporary text channel.</div>`;
  openPopout(`<div class="pop-panel" style="width:440px"><div class="pop-head">${I.thread}<span class="grow">Threads</span><button class="btn sm" type="button" data-act="new-thread">Create</button></div><div class="pop-body">${body}</div></div>`, anchor, 'bottom-end', { key: 'threads' });
}
function threadMenu(tid, anchor) {
  const t = state.threads[tid];
  if (!t) return;
  openMenu([
    { label: 'Copy Link', icon: I.link, act: () => copyText(`https://rustcord.invalid/channels/${chInfo(t.parent)?.server?.id || '@me'}/${tid}`, 'Link copied!') },
    { label: t.pinned ? 'Unpin Post' : 'Pin Post', icon: I.pin, act: () => { t.pinned = !t.pinned; save(); if ($('forumList')) renderForumList(); } },
    { label: 'Rename', icon: I.edit, act: () => { const n = prompt('Thread name', t.name); if (n && n.trim()) { t.name = n.trim().slice(0, 100); save(); renderSidePanel(); if ($('msgs')) renderMessages({ keep: true }); if ($('forumList')) renderForumList(); } } },
    { sep: true },
    { label: 'Delete Thread', icon: I.trash, danger: true, act: () => confirmModal({ title: 'Delete Thread', danger: true, confirm: 'Delete', html: `<p>Delete <b>${esc(t.name)}</b> and all of its messages?</p>`, onConfirm() {
      if (t.starter) { const f = findMsg(t.starter); if (f) delete f.m.threadId; }
      delete state.threads[tid]; delete state.messages[tid]; save(); closeThread(); if ($('msgs')) renderMessages({ keep: true }); if ($('forumList')) renderForumList();
    } }) }
  ], anchor, 'bottom-end');
}

/* ---------- Forum channels ---------- */
let forumQuery = '', forumTag = null, forumSort = 'activity';
function renderForum(info) {
  const ch = info.ch;
  forumQuery = ''; forumTag = null;
  $('main').innerHTML = `<div class="chat-head"><button class="ico-btn menu-btn" type="button" data-act="nav-toggle" aria-label="Open navigation">${I.menu}</button>
      <span class="h-ico">${I.forum}</span><h1>${esc(ch.name)}</h1>${ch.topic ? `<span class="topic" data-act="topic">${esc(ch.topic)}</span>` : ''}<span class="grow"></span>
      <div class="h-acts"><button class="ico-btn" type="button" data-act="notif-menu" id="notifBtn" data-tip="Notification Settings">${I.bell}</button>
      <button class="ico-btn${ui.membersOpen ? ' on' : ''}" type="button" data-act="toggle-members" id="membersBtn" data-tip="Member List">${I.users}</button></div></div>
    <div class="chat-body"><div class="forum-col" id="chatCol">
      <div class="forum-top"><label class="forum-search">${I.search}<input id="forumSearch" placeholder="Search or create a post..." autocomplete="off"></label><button class="btn" type="button" data-act="new-post">${I.edit} New Post</button></div>
      ${(ch.tags || []).length ? `<div class="forum-tags" id="forumTags"></div>` : ''}
      <div class="forum-sort"><span>Sort &amp; View</span><select class="input" id="forumSort" style="height:30px;width:auto;font-size:13px"><option value="activity">Recently Active</option><option value="created">Date Posted</option></select></div>
      <div class="forum-list" id="forumList"></div>
    </div><div id="sidePanel" style="display:contents"></div></div>`;
  $('forumSearch').addEventListener('input', (ev) => { forumQuery = ev.target.value.trim().toLowerCase(); renderForumList(); });
  $('forumSearch').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); const list = forumPosts(); if (!list.length && forumQuery) newPostModal(ev.target.value.trim()); } });
  $('forumSort').addEventListener('change', (ev) => { forumSort = ev.target.value; renderForumList(); });
  renderForumTags(); renderForumList(); renderSidePanel();
}
function forumPosts() {
  const chId = currentChannelId();
  let list = threadsIn(chId).filter((t) => (!forumTag || (t.tags || []).includes(forumTag)) && (!forumQuery || t.name.toLowerCase().includes(forumQuery) || plainText((msgs(t.id)[0] || {}).text).toLowerCase().includes(forumQuery)));
  if (forumSort === 'created') list = list.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.created - a.created);
  return list;
}
function renderForumTags() {
  const host = $('forumTags');
  const info = chInfo(currentChannelId());
  if (!host || !info) return;
  host.innerHTML = (info.ch.tags || []).map((tg) => `<button class="ftag-btn${forumTag === tg ? ' on' : ''}" type="button" data-act="forum-tag" data-tag="${esc(tg)}">${esc(tg)}</button>`).join('');
}
function renderForumList() {
  const host = $('forumList');
  if (!host) return;
  const list = forumPosts();
  host.innerHTML = list.length ? list.map((t) => {
    const first = msgs(t.id)[0];
    const n = Math.max(0, threadCount(t) - 1);
    const reacts = first ? Object.entries(first.reactions || {}).filter(([, u]) => u && u.length) : [];
    return `<div class="post${ui.thread === t.id ? ' on' : ''}" data-act="open-thread" data-tid="${esc(t.id)}" data-ctx="thread">
      <div class="post-main"><div class="post-title">${t.pinned ? `<span class="post-pin">${I.pinFill}</span>` : ''}${esc(t.name)}</div>
        ${(t.tags || []).length ? `<div class="post-tags">${t.tags.map((x) => `<span class="ftag">${esc(x)}</span>`).join('')}</div>` : ''}
        ${first ? `<div class="post-prev"><b style="color:${nameColor(first.authorId) || 'var(--header2)'}">${esc(getUser(first.authorId).name)}:</b> ${esc(plainText(first.text).replace(/\s+/g, ' ').slice(0, 160))}</div>` : ''}
        <div class="post-foot">${reacts.slice(0, 1).map(([e, u]) => `<span class="post-react"><span class="emoji">${e}</span>${u.length}</span>`).join('')}<span>${I.chat.replace('<svg', '<svg width="15" height="15"')}${n}</span><span>·</span><span>${esc(fmtRelative(lastActivity(t)))}</span></div></div>
      ${first && first.attachments && first.attachments[0] && (first.attachments[0].type || '').startsWith('image/') ? `<img class="post-thumb" src="${esc(first.attachments[0].url)}" alt="">` : ''}
    </div>`;
  }).join('') : `<div class="pop-empty" style="padding:60px 20px"><span class="emoji">💬</span><b>${forumQuery ? 'No posts match.' : 'No posts yet.'}</b>${forumQuery ? 'Press Enter to start a new post with that title.' : 'Be the first to start a discussion.'}</div>`;
}
function newPostModal(title = '') {
  const info = chInfo(currentChannelId());
  if (!info || info.ch.type !== 'forum') return;
  const picked = new Set();
  openModal({
    title: 'New Post', sub: 'in ' + esc(info.ch.name),
    body: `<div class="field"><label for="npTitle">Post Title</label><input class="input" id="npTitle" maxlength="100" value="${esc(title)}" placeholder="What's it about?"></div>
      <div class="field"><label for="npBody">Message</label><textarea class="input" id="npBody" maxlength="2000" placeholder="Share the details. Markdown works."></textarea></div>
      ${(info.ch.tags || []).length ? `<div class="field"><label>Tags</label><div class="forum-tags" id="npTags" style="padding:0">${info.ch.tags.map((tg) => `<button class="ftag-btn" type="button" data-tg="${esc(tg)}">${esc(tg)}</button>`).join('')}</div></div>` : ''}`,
    foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn" type="button" id="npGo">Post</button>`,
    onMount(l) {
      l.querySelector('#npTags')?.addEventListener('click', (ev) => { const b = ev.target.closest('[data-tg]'); if (!b) return; const tg = b.dataset.tg; if (picked.has(tg)) picked.delete(tg); else if (picked.size < 5) picked.add(tg); b.classList.toggle('on', picked.has(tg)); });
      l.querySelector('#npGo').addEventListener('click', () => {
        const t = l.querySelector('#npTitle').value.trim(), b = l.querySelector('#npBody').value.trim();
        if (!t || !b) { toast('Add a title and a message.', '✍️'); return; }
        closeModal(l);
        const id = createThread({ parent: info.ch.id, name: t, forum: true, tags: [...picked], firstText: b });
        renderForumList(); openThread(id);
      });
    }
  });
}

/* ---------- Super Reactions ---------- */
function toggleBurst(mid, emoji) {
  const f = findMsg(mid);
  if (!f || f.m.deleted) return;
  f.m.burst = f.m.burst && typeof f.m.burst === 'object' ? f.m.burst : {};
  const users = Array.isArray(f.m.burst[emoji]) ? f.m.burst[emoji] : [];
  const i = users.indexOf('you');
  if (i >= 0) users.splice(i, 1); else users.push('you');
  if (users.length) f.m.burst[emoji] = users; else delete f.m.burst[emoji];
  save();
  renderMessages({ keep: true });
  if (i < 0) requestAnimationFrame(() => {
    const pill = document.querySelector(`[data-mid="${CSS.escape(mid)}"] .reaction.burst[data-emoji="${CSS.escape(emoji)}"]`);
    burstAt(pill ? pill.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 }, emoji);
  });
}
function burstAt(r, emoji) {
  if (state.config.appearance.reduceMotion) return;
  const host = document.createElement('div');
  host.className = 'burst-fx';
  host.style.left = (r.left + r.width / 2) + 'px';
  host.style.top = (r.top + r.height / 2) + 'px';
  let html = `<span class="b-big emoji">${esc(emoji)}</span>`;
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2, d = 60 + Math.random() * 50;
    html += `<span class="b-p emoji" style="--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d}px;--r:${Math.round(Math.random() * 360)}deg;animation-delay:${Math.random() * 80}ms">${k % 3 === 0 ? '✨' : esc(emoji)}</span>`;
  }
  host.innerHTML = html;
  document.body.appendChild(host);
  setTimeout(() => host.remove(), 1100);
}
function burstHtml(m) {
  const entries = Object.entries(m.burst || {}).filter(([, u]) => Array.isArray(u) && u.length);
  return entries.map(([e, users]) => `<button class="reaction burst${users.includes('you') ? ' me' : ''}" type="button" data-act="burst" data-emoji="${esc(e)}" data-tip="Super Reaction: ${esc(reactionTip(e, users))}" data-tip-pos="top"><span class="emoji">${esc(e)}</span><b>${users.length}</b></button>`).join('');
}

/* ---------- Text and Markdown file previews ---------- */
const TEXT_EXT = /\.(txt|md|markdown|log|js|mjs|ts|tsx|jsx|rs|py|json|css|html|toml|ya?ml|sh|ini|csv|c|h|cpp|java|go|lua|sql)$/i;
const fileTextCache = new Map();
function attachmentText(a) {
  if (fileTextCache.has(a.id)) return fileTextCache.get(a.id);
  let text = '';
  try {
    const comma = a.url.indexOf(',');
    const meta = a.url.slice(0, comma), data = a.url.slice(comma + 1);
    if (/;base64/.test(meta)) { const bin = atob(data); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); text = new TextDecoder().decode(bytes); }
    else text = decodeURIComponent(data);
  } catch { text = ''; }
  text = text.slice(0, 200000);
  fileTextCache.set(a.id, text);
  return text;
}
function mdTables(text) {
  const lines = text.split('\n');
  const out = [];
  let buf = [];
  const flush = () => { if (buf.length) { out.push(md(buf.join('\n'))); buf = []; } };
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*\|.*\|\s*$/.test(lines[i]) && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] || '')) {
      flush();
      const row = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = row(lines[i]);
      i += 2;
      const body = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { body.push(row(lines[i])); i++; }
      i--;
      out.push(`<table class="md-table"><thead><tr>${head.map((h) => `<th>${inline(h)}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
    } else buf.push(lines[i]);
  }
  flush();
  return out.join('');
}
function textPreviewHtml(m, a) {
  const text = attachmentText(a);
  const ext = (a.name.match(/\.([a-z0-9]+)$/i) || [])[1] || '';
  const isMd = /^(md|markdown)$/i.test(ext);
  const open = ui.expanded && ui.expanded.has(m.id + a.id);
  const lines = text.split('\n').length;
  return `<div class="att-text${open ? ' open' : ''}">
    <div class="att-text-body">${isMd ? `<div class="md md-doc">${mdTables(text)}</div>` : `<pre><code>${highlight(text, ext)}</code></pre>`}</div>
    <div class="att-text-foot">${I.file.replace('<svg', '<svg width="16" height="16"')}<a href="${esc(a.url)}" download="${esc(a.name)}" class="ellip">${esc(a.name)}</a><small>${fmtBytes(a.size || 0)}${lines > 1 ? ' · ' + plural(lines, 'line') : ''}</small><span style="flex:1"></span>
      ${lines > 12 || isMd ? `<button class="btn grey sm" type="button" data-act="att-expand" data-aid="${esc(a.id)}">${open ? 'Collapse' : 'Expand'}</button>` : ''}
      <a class="ico-btn" href="${esc(a.url)}" download="${esc(a.name)}" data-tip="Download" aria-label="Download">${I.download}</a></div></div>`;
}

/* ---------- Cosmetics: name styles, decorations, nameplates, frames ---------- */
// Cosmetics come from your own settings, or from another person's online profile.
function profOf(id) { return id === 'you' ? state.config.profile : (USERS[id] && USERS[id].profile) || null; }
const okHex = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const okKey = (list, k) => list.some((x) => x[0] === k);
/* Name colors must stay readable on the theme. Keep hue and saturation, and
   move lightness until the contrast against the theme background is at least 4.5:1. */
const NS_READ_CACHE = new Map();
function nsReadable(hex, light) {
  const key = hex + (light ? ':light' : ':dark');
  const hit = NS_READ_CACHE.get(key);
  if (hit) return hit;
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const rl = (h) => { const [r, g, b] = hexToRgbArr(h); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
  const bgL = light ? 1 : 0.016;
  const ratio = (h) => { const x = rl(h); return light ? 1.05 / (x + 0.05) : (x + 0.05) / (bgL + 0.05); };
  let out = hex;
  if (ratio(hex) < 4.5) {
    const [r, g, b] = hexToRgbArr(hex).map((v) => v / 255);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    const l0 = (mx + mn) / 2, sat = d ? d / (1 - Math.abs(2 * l0 - 1)) : 0, h = hueOf(hex);
    let lo = light ? 0 : l0, hi = light ? l0 : 1;
    out = light ? '#111111' : '#ffffff';
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2, c = hslHex(h, sat, mid);
      if (ratio(c) >= 4.5) { out = c; if (light) lo = mid; else hi = mid; }
      else if (light) hi = mid; else lo = mid;
    }
  }
  NS_READ_CACHE.set(key, out);
  return out;
}
function nameStyleAttrs(id) {
  const p = profOf(id);
  if (!p || !okKey(NAME_FONTS, p.nameFont || 'default') || !okKey(NAME_EFFECTS, p.nameEffect || 'solid') || !okHex(p.nameC1 || '#ffffff') || !okHex(p.nameC2 || '#5865f2')) return { cls: '', style: '' };
  if ((p.nameFont || 'default') === 'default' && (p.nameEffect || 'solid') === 'solid' && (p.nameC1 || '#ffffff').toLowerCase() === '#ffffff') return { cls: '', style: '' };
  const th = (typeof THEMES !== 'undefined' && THEMES[state.config.appearance.theme]) || THEMES.dark;
  const light = !!th.light;
  return { cls: ` ns ns-f-${p.nameFont || 'default'} ns-x-${p.nameEffect || 'solid'}`, style: `--n1:${nsReadable(p.nameC1 || '#ffffff', light)};--n2:${nsReadable(p.nameC2 || '#5865f2', light)};` };
}
function decorationHtml(id, s) {
  const p = profOf(id);
  if (!p || s < 24) return '';
  const d = p.decoration;
  if (!d || d === 'none' || !okKey(DECORATIONS, d)) return '';
  const asset = DECO_ASSETS[d];
  if (asset) return `<img class="deco-img" style="--ds:${asset.fit || 1.7}" src="${esc(asset.src)}" alt="" draggable="false">`;
  const em = (DECORATIONS.find((x) => x[0] === d) || [])[2] || '';
  return `<span class="deco deco-${esc(d)}" aria-hidden="true">${em && s >= 32 ? `<i class="emoji">${em}</i>` : ''}</span>`;
}
function nameplateInfo(id) {
  const p = profOf(id); const n = p && p.nameplate;
  if (!n || n === 'none' || !okKey(NAMEPLATES, n)) return { cls: '', video: '' };
  const asset = NAMEPLATE_ASSETS[n];
  if (asset) {
    if (asset.img) return { cls: ` np np-anim np-${n}`, video: `<img class="np-img" src="${esc(asset.img)}" alt="" aria-hidden="true">` };
    return { cls: ` np np-anim np-${n}`, video: `<video class="np-video" src="${esc(asset.src)}" autoplay loop muted playsinline aria-hidden="true"></video>` };
  }
  return { cls: ` np np-${n}`, video: '' };
}
function nameplateCls(id) { return nameplateInfo(id).cls; }
function nameplateVideo(id) { return nameplateInfo(id).video; }
function npTilePlay(v) { const a = NAMEPLATE_ASSETS[v.dataset.np]; if (!a) return; if (!v.src) v.src = a.src; v.play().catch(() => {}); }
document.addEventListener('pointerover', (ev) => { const v = ev.target.closest && ev.target.closest('video.np-video[data-np]'); if (v) npTilePlay(v); });
document.addEventListener('pointerout', (ev) => { const v = ev.target.closest && ev.target.closest('video.np-video[data-np]'); if (v && !v.contains(ev.relatedTarget)) v.pause(); });
function frameCls(id) {
  const p = profOf(id); const f = p && p.frame;
  if (!f || f === 'none' || !okKey(FRAMES, f)) return '';
  const art = typeof FRAME_ASSETS !== 'undefined' && FRAME_ASSETS[f];
  return ` frame frame-${f}${art ? ' frame-art' + (art.pb && art.pb !== 90 ? ' fpb-' + art.pb : '') : ''}`;
}
function frameLayerHtml(id, o = {}) {
  const p = profOf(id); const f = p && p.frame;
  if (!f || f === 'none' || !okKey(FRAMES, f)) return '';
  const a = typeof FRAME_ASSETS !== 'undefined' && FRAME_ASSETS[f];
  if (!a) return '';
  const part = (cls, src) => src ? `<img class="frame-${cls}" src="${esc(src)}" alt="" draggable="false">` : '';
  return `<div class="frame-layer${o.panel ? ' inline' : ''}" style="--fpb:${a.pb || 90}px" aria-hidden="true">${part('mid', a.mid)}${part('top', a.top)}${part('bottom', a.bottom)}</div>`;
}
function profileEffectHtml(id) {
  const p = profOf(id); const e = p && p.profileEffect;
  if (!e || e === 'none' || !okKey(PROFILE_EFFECTS, e)) return '';
  const a = typeof PROFILE_EFFECT_ASSETS !== 'undefined' && PROFILE_EFFECT_ASSETS[e];
  return a ? `<div class="pfx-layer" aria-hidden="true"><video class="pfx-video" src="${esc(a.src)}"${a.poster ? ` poster="${esc(a.poster)}"` : ''} autoplay loop muted playsinline></video></div>` : '';
}
function cosmeticsSettingsHtml() {
  const p = state.config.profile;
  const tiles = (list, key, render) => `<div class="cos-grid">${list.map(([k, label, em]) => `<button type="button" class="cos-tile${p[key] === k ? ' on' : ''}" data-cos="${key}" data-val="${k}">${render(k, em)}<span>${esc(label)}</span></button>`).join('')}</div>`;
  const decoTile = (k) => {
    const base = `<span class="avatar" style="--s:48px;--av:${esc(p.color)}"><span class="face">${esc(initials(p.name))}</span>`;
    if (k === 'none') return base + '</span>';
    const a = DECO_ASSETS[k];
    if (a) return base + `<img class="deco-img" style="--ds:${a.fit || 1.7}" src="${a.src}" alt="" draggable="false"></span>`;
    const em = (DECORATIONS.find((x) => x[0] === k) || [])[2] || '';
    return base + `<span class="deco deco-${k}">${em ? `<i class="emoji">${em}</i>` : ''}</span></span>`;
  };
  const npTile = (k) => {
    const a = NAMEPLATE_ASSETS[k];
    if (!a) return `<span class="np-demo np np-${k}">${esc(p.name)}</span>`;
    return `<span class="np-demo np np-${k} np-anim"><video class="np-video" poster="${a.poster}" data-np="${k}" muted loop playsinline preload="none"></video><span>${esc(p.name)}</span></span>`;
  };
  return `<h3>Display Name Style</h3><p class="theme-row-h">Pick a font and an effect for your display name. It shows in chat, the member list and your profile.</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      <div class="field"><label>Font</label><select class="input" data-cfg="profile.nameFont">${NAME_FONTS.map(([k, l]) => `<option value="${k}"${p.nameFont === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>Effect</label><select class="input" data-cfg="profile.nameEffect">${NAME_EFFECTS.map(([k, l]) => `<option value="${k}"${p.nameEffect === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div></div>
    <div class="field"><label>Colors</label><div class="accent-row"><input type="color" data-cfg="profile.nameC1" value="${esc(p.nameC1)}" aria-label="Primary name color"><input type="color" data-cfg="profile.nameC2" value="${esc(p.nameC2)}" aria-label="Secondary name color"><span class="hint">Effects like Gradient and Pop use both colors.</span></div></div>
    <h3>Avatar Decoration</h3>${tiles(DECORATIONS, 'decoration', decoTile)}
    <h3>Nameplate</h3>${tiles(NAMEPLATES, 'nameplate', npTile)}
    <h3>Profile Frame</h3>${tiles(FRAMES, 'frame', (k) => `<span class="frame-demo frame frame-${k}"></span>`)}`;
}

/* ---------- Pinned channels and DMs ---------- */
const isPinned = (id) => state.pinnedCh.includes(id);
function togglePinCh(id) {
  if (isPinned(id)) state.pinnedCh = state.pinnedCh.filter((x) => x !== id);
  else state.pinnedCh.unshift(id);
  save(); renderSidebar();
  toast(isPinned(id) ? 'Pinned to the top.' : 'Unpinned.', '📌');
}

/* ---------- Move to… ---------- */
function moveChannelTo(chId, catId) {
  const info = chInfo(chId);
  if (!info || !info.server) return;
  const dest = info.server.categories.find((c) => c.id === catId);
  if (!dest || dest === info.cat) return;
  info.cat.channels = info.cat.channels.filter((c) => c.id !== chId);
  dest.channels.push(info.ch);
  rebuildIndex(); save(); renderSidebar();
  toast(`Moved to ${dest.name}.`, '📦');
}
function moveServerTo(sid, target) {
  const cur = folderOfServer(sid);
  const orderIdx = cur ? state.order.indexOf(cur.id) : state.order.indexOf(sid);
  if (cur) cur.servers = cur.servers.filter((x) => x !== sid);
  state.order = state.order.filter((x) => x !== sid);
  if (target === 'none') state.order.splice(Math.max(0, orderIdx + 1), 0, sid);
  else if (target === 'new') {
    const colors = ['#5865f2', '#eb459e', '#23a55a', '#f0b232', '#00a8fc', '#9b59b6'];
    const f = { id: 'f' + uid(), name: 'New Folder', color: colors[state.folders.length % colors.length], servers: [sid], open: true };
    state.folders.push(f);
    state.order.splice(Math.max(0, orderIdx + (cur ? 1 : 0)), 0, f.id);
  } else { const f = serverOfFolder(target); if (f) f.servers.push(sid); }
  state.folders = state.folders.filter((f) => { if (f.servers.length) return true; state.order = state.order.filter((x) => x !== f.id); return false; });
  save(); renderRail();
}
function folderSettingsModal(fid) {
  const f = serverOfFolder(fid);
  if (!f) return;
  const colors = ['#5865f2', '#eb459e', '#23a55a', '#f0b232', '#ed4245', '#00a8fc', '#9b59b6', '#e8502b'];
  let color = f.color;
  openModal({
    title: 'Folder Settings',
    body: `<div class="field"><label for="fsName">Folder Name</label><input class="input" id="fsName" value="${esc(f.name)}" maxlength="40"></div><div class="field"><label>Folder Color</label><div class="accent-row" id="fsColors">${colors.map((c) => `<button type="button" class="swatch${c === color ? ' on' : ''}" style="--c:${c}" data-c="${c}" aria-label="${c}"></button>`).join('')}</div></div>`,
    foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn" type="button" id="fsGo">Done</button>`,
    onMount(l) {
      l.querySelector('#fsColors').addEventListener('click', (ev) => { const b = ev.target.closest('[data-c]'); if (!b) return; color = b.dataset.c; l.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('on', x === b)); });
      l.querySelector('#fsGo').addEventListener('click', () => { f.name = l.querySelector('#fsName').value.trim() || 'Folder'; f.color = color; save(); closeModal(l); renderRail(); });
    }
  });
}

/* ---------- Formatting toolbar (select text in the message box) ---------- */
function updateFormatBar() {
  const ta = $('composer'), wrap = $('composerWrap');
  if (!ta || !wrap) return;
  let bar = $('fmtBar');
  const has = document.activeElement === ta && ta.selectionStart !== ta.selectionEnd;
  if (!has) { if (bar) bar.remove(); return; }
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'fmtBar'; bar.className = 'fmt-bar';
    bar.innerHTML = [['**', 'Bold', '<b>B</b>'], ['*', 'Italics', '<i style="font-family:Georgia,serif">I</i>'], ['~~', 'Strikethrough', '<s>S</s>'], ['`', 'Code', I.code], ['||', 'Spoiler', I.eyeOff], ['> ', 'Quote', '<b style="font-size:18px;line-height:1">❝</b>'], ['[](url)', 'Link', I.link]]
      .map(([m, l, ic]) => `<button type="button" data-fmt="${esc(m)}" data-tip="${l}" aria-label="${l}">${ic}</button>`).join('');
    bar.addEventListener('mousedown', (ev) => {
      const b = ev.target.closest('[data-fmt]');
      if (!b) return;
      ev.preventDefault();
      applyFormat(b.dataset.fmt);
    });
    wrap.appendChild(bar);
  }
}
function applyFormat(mark) {
  const ta = $('composer');
  const s = ta.selectionStart, e = ta.selectionEnd;
  const sel = ta.value.slice(s, e);
  let out, cs, ce;
  if (mark === '> ') { out = sel.split('\n').map((l) => '> ' + l).join('\n'); cs = s; ce = s + out.length; }
  else if (mark === '[](url)') { out = `[${sel}](https://)`; cs = s + sel.length + 3; ce = cs + 8; }
  else {
    const wrapped = ta.value.slice(s - mark.length, s) === mark && ta.value.slice(e, e + mark.length) === mark;
    if (wrapped) { ta.value = ta.value.slice(0, s - mark.length) + sel + ta.value.slice(e + mark.length); ta.setSelectionRange(s - mark.length, e - mark.length); finishFmt(ta); return; }
    out = mark + sel + mark; cs = s + mark.length; ce = cs + sel.length;
  }
  ta.value = ta.value.slice(0, s) + out + ta.value.slice(e);
  ta.setSelectionRange(cs, ce);
  finishFmt(ta);
}
function finishFmt(ta) { ui.drafts[currentChannelId()] = ta.value; autoGrow(ta); updateCount(); ta.focus(); updateFormatBar(); }
