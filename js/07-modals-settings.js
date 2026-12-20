'use strict';
/* ============================================================================
   Modals
   ========================================================================== */
const slug = (name) => String(name).toLowerCase().trim().replace(/\s+/g, '-').replace(/[^a-z0-9_\-\u00a0-\uffff]/g, '').replace(/-+/g, '-').slice(0, 100);
function createChannelModal(catId) {
  const s = currentServer();
  if (!s) return;
  const cat = s.categories.find((c) => c.id === catId) || s.categories[0];
  let type = 'text', priv = false;
  openModal({
    title: 'Create Channel', sub: cat ? `in ${esc(cat.name)}` : '',
    body: `<div class="field"><label>Channel Type</label>
        <button class="radio-card on" type="button" data-type="text">${I.hash}<span class="rc-t"><b>Text</b><small>Send messages, images, GIFs, emoji, opinions, and puns</small></span><span class="rdo"></span></button>
        <button class="radio-card" type="button" data-type="voice">${I.speaker}<span class="rc-t"><b>Voice</b><small>Hang out together with voice, video, and screen share</small></span><span class="rdo"></span></button>
        <button class="radio-card" type="button" data-type="stage">${I.stage}<span class="rc-t"><b>Stage</b><small>Host events for an audience: speakers up top, listeners below</small></span><span class="rdo"></span></button>
        <button class="radio-card" type="button" data-type="forum">${I.forum}<span class="rc-t"><b>Forum</b><small>Create a space for organized discussions</small></span><span class="rdo"></span></button></div>
      <div class="field"><label for="newChName">Channel Name</label><div class="prefix-input"><span id="newChIco">${I.hash}</span><input id="newChName" placeholder="new-channel" maxlength="100" autocomplete="off"></div></div>
      <div class="set-row" style="border:0;padding:0"><div class="sr-t"><b style="display:flex;gap:6px;align-items:center">${I.lock.replace('<svg', '<svg width="16" height="16"')} Private Channel</b><small>Only selected members and roles will be able to view this channel.</small></div><button type="button" class="toggle" id="newChPriv" role="switch" aria-checked="false" aria-label="Private channel"></button></div>`,
    foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn" type="button" id="newChGo" disabled>Create Channel</button>`,
    onMount(l) {
      const name = l.querySelector('#newChName'), go = l.querySelector('#newChGo');
      l.querySelectorAll('[data-type]').forEach((b) => b.addEventListener('click', () => {
        type = b.dataset.type;
        l.querySelectorAll('[data-type]').forEach((x) => x.classList.toggle('on', x === b));
        l.querySelector('#newChIco').innerHTML = type === 'voice' ? I.speaker : type === 'stage' ? I.stage : type === 'forum' ? I.forum : I.hash;
        name.placeholder = type === 'voice' ? 'New Voice Channel' : type === 'stage' ? 'New Stage' : 'new-channel';
      }));
      l.querySelector('#newChPriv').addEventListener('click', (ev) => { priv = !priv; ev.currentTarget.classList.toggle('on', priv); ev.currentTarget.setAttribute('aria-checked', String(priv)); });
      name.addEventListener('input', () => { if (type !== 'voice' && type !== 'stage') { const p = name.selectionStart; const v = name.value.toLowerCase().replace(/\s/g, '-'); if (v !== name.value) { name.value = v; name.setSelectionRange(p, p); } } go.disabled = !name.value.trim(); });
      const create = () => {
        const raw = name.value.trim();
        if (!raw) return;
        const isVoice = type === 'voice' || type === 'stage';
        const n = !isVoice ? slug(raw) || 'new-channel' : raw.slice(0, 100);
        const ch = { id: (slug(n).replace(/[^a-z0-9-]/g, '') || 'channel') + '-' + uid().slice(-5), name: n, type: isVoice ? 'voice' : type, topic: '' };
        if (type === 'stage') ch.stage = true;
        if (type === 'forum') ch.tags = ['Discussion', 'Question', 'Idea'];
        if (priv) ch.private = true;
        const target = (isVoice && !cat ? s.categories.find((c) => /voice/i.test(c.name)) : cat) || (s.categories[0] = s.categories[0] || { id: 'cat-' + uid(), name: 'Text Channels', channels: [] });
        target.channels.push(ch);
        rebuildIndex(); save(); closeModal(l);
        if (!isVoice) selectChannel(ch.id); else renderSidebar();
        toast(`Created ${!isVoice ? '#' : ''}${n}.`, '✨');
      };
      go.addEventListener('click', create);
      name.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); create(); } });
    }
  });
}
function editChannelModal(chId) {
  const info = chInfo(chId);
  if (!info || !info.server) return;
  const ch = info.ch;
  openModal({
    title: (ch.type === 'voice' ? '' : '#') + ch.name, sub: 'Channel overview',
    body: `<div class="field"><label for="ecName">Channel Name</label><input class="input" id="ecName" value="${esc(ch.name)}" maxlength="100"></div>
      ${ch.type !== 'voice' ? `<div class="field"><label for="ecTopic">Channel Topic</label><textarea class="input" id="ecTopic" maxlength="1024" placeholder="Let everyone know how to use this channel!">${esc(ch.topic || '')}</textarea></div>` : ''}
      <button class="btn red sm" type="button" id="ecDelete">${I.trash} Delete Channel</button>`,
    foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn green" type="button" id="ecSave">Save Changes</button>`,
    onMount(l) {
      l.querySelector('#ecSave').addEventListener('click', () => {
        const n = l.querySelector('#ecName').value.trim();
        if (n) ch.name = ch.type === 'voice' ? n.slice(0, 100) : slug(n) || ch.name;
        const tp = l.querySelector('#ecTopic');
        if (tp) ch.topic = tp.value.trim().slice(0, 1024);
        rebuildIndex(); save(); closeModal(l); renderAll(); toast('Channel updated.', '✅');
      });
      l.querySelector('#ecDelete').addEventListener('click', () => { closeModal(l); deleteChannel(chId); });
    }
  });
}
function deleteChannel(chId) {
  const info = chInfo(chId);
  if (!info || !info.server) return;
  confirmModal({
    title: 'Delete Channel', danger: true, confirm: 'Delete Channel',
    html: `<p>Are you sure you want to delete <b>${info.ch.type === 'voice' ? '' : '#'}${esc(info.ch.name)}</b>? This cannot be undone (until you press Reset in settings).</p>`,
    onConfirm() {
      info.cat.channels = info.cat.channels.filter((c) => c.id !== chId);
      delete state.messages[chId]; delete state.unread[chId];
      for (const t of Object.values(state.threads)) if (t.parent === chId) { delete state.threads[t.id]; delete state.messages[t.id]; }
      state.pinnedCh = state.pinnedCh.filter((x) => x !== chId);
      if (ui.voice.channelId === chId) disconnectVoice();
      rebuildIndex(); save();
      if (currentChannelId() === chId || (state.route.kind === 'voice' && state.route.channelId === chId)) selectServer(info.server.id);
      renderAll();
    }
  });
}
function categoryModal(catId) {
  const s = currentServer();
  if (!s) return;
  const cat = catId ? s.categories.find((c) => c.id === catId) : null;
  openModal({
    title: cat ? 'Edit Category' : 'Create Category',
    body: `<div class="field"><label for="catName">Category Name</label><input class="input" id="catName" value="${esc(cat ? cat.name : '')}" placeholder="New Category" maxlength="100"></div>`,
    foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn" type="button" id="catGo">${cat ? 'Save' : 'Create Category'}</button>`,
    onMount(l) {
      const doIt = () => {
        const n = l.querySelector('#catName').value.trim();
        if (!n) return;
        if (cat) cat.name = n.slice(0, 100); else s.categories.push({ id: 'cat-' + uid(), name: n.slice(0, 100), channels: [] });
        save(); closeModal(l); renderSidebar();
      };
      l.querySelector('#catGo').addEventListener('click', doIt);
      l.querySelector('#catName').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') doIt(); });
    }
  });
}
function inviteModal(sid) {
  const s = serverById(sid) || currentServer();
  if (!s) { toast('Open a server to invite people.', '🏠'); return; }
  const code = (s.id + 'crab').slice(0, 4) + Math.abs([...s.name].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 99999).toString(36);
  const link = onlineInviteLink(s) || `https://rustcord.invalid/${code}`;
  const friends = state.friends.filter((id) => !s.members.includes(id)).concat(state.friends.filter((id) => s.members.includes(id)));
  const sent = new Set();
  openModal({
    title: `Invite friends to ${s.name}`,
    body: `<div class="fr-search" style="margin-bottom:10px"><input id="invSearch" placeholder="Search for friends" autocomplete="off">${I.search}</div>
      <div id="invList" style="max-height:220px;overflow-y:auto;margin:0 -8px"></div>
      <div class="field" style="margin:16px 0 0"><label>Or, send a server invite link to a friend</label><div class="invite-link"><input id="invLink" readonly value="${esc(link)}"><button class="btn sm" type="button" id="invCopy">Copy</button></div>
      <p class="hint" style="font-size:12px;margin-top:8px">${onlineInviteLink(s) ? 'Anyone with this link can join the server.' : 'Your invite link expires in 7 days. This is a demo link and goes nowhere. Go online (Settings → Online) for real invites.'}</p></div>`,
    onMount(l) {
      const draw = () => {
        const q = l.querySelector('#invSearch').value.toLowerCase();
        l.querySelector('#invList').innerHTML = friends.filter((id) => getUser(id).name.toLowerCase().includes(q)).map((id) => `<div class="check-row">${avatarHtml(id, 32, { ring: 'var(--chat)' })}<span class="ch-l"><b>${esc(getUser(id).name)}</b><small>${esc(getUser(id).username)}</small></span>
          ${s.members.includes(id) ? '<span class="hint" style="font-size:12px">Already a member</span>' : `<button class="btn ${sent.has(id) ? 'outline' : 'green'} sm" type="button" data-inv="${esc(id)}"${sent.has(id) ? ' disabled' : ''}>${sent.has(id) ? 'Sent' : 'Invite'}</button>`}</div>`).join('') || '<p class="hint" style="padding:8px">No friends match.</p>';
      };
      draw();
      l.querySelector('#invSearch').addEventListener('input', draw);
      l.querySelector('#invList').addEventListener('click', (ev) => { const b = ev.target.closest('[data-inv]'); if (!b) return; sent.add(b.dataset.inv); draw(); });
      l.querySelector('#invCopy').addEventListener('click', (ev) => { copyText(link, 'Invite link copied!'); ev.currentTarget.textContent = 'Copied'; ev.currentTarget.classList.add('green'); });
    }
  });
}
function forwardModal(mid) {
  const f = findMsg(mid);
  if (!f) return;
  const targets = state.dms.map((id) => ({ id: 'dm:' + id, name: getUser(id).name, sub: 'Direct Message', avatar: id }))
    .concat(allTextChannels().map(({ ch, server }) => ({ id: ch.id, name: ch.name, sub: server.name, ch })));
  const picked = new Set();
  openModal({
    title: 'Forward To', sub: 'Select where you want to share this message.', wide: false,
    body: `<div class="fr-search" style="margin-bottom:10px"><input id="fwSearch" placeholder="Search" autocomplete="off">${I.search}</div>
      <div id="fwList" style="max-height:260px;overflow-y:auto;margin:0 -8px"></div>
      <div class="msg-preview" style="max-height:120px"><ol class="msgs" style="padding:0">${msgHtml(f.m, null, f.chId, { preview: true })}</ol></div>
      <input class="input" id="fwText" placeholder="Add an optional message..." maxlength="2000" style="margin-top:8px">`,
    foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn" type="button" id="fwGo" disabled>Send</button>`,
    onMount(l) {
      const draw = () => {
        const q = l.querySelector('#fwSearch').value.toLowerCase();
        l.querySelector('#fwList').innerHTML = targets.filter((t) => (t.name + ' ' + t.sub).toLowerCase().includes(q)).map((t) => `<button class="check-row" type="button" data-fw="${esc(t.id)}">${t.avatar ? avatarHtml(t.avatar, 32, { status: false }) : `<span class="gly" style="width:32px;display:grid;place-items:center;color:var(--muted)">${channelGlyph(t.ch)}</span>`}<span class="ch-l"><b>${esc(t.name)}</b><small>${esc(t.sub)}</small></span><span class="cbox${picked.has(t.id) ? ' on' : ''}">${picked.has(t.id) ? I.check : ''}</span></button>`).join('');
        const go = l.querySelector('#fwGo');
        go.disabled = !picked.size;
        go.textContent = picked.size > 1 ? `Send (${picked.size})` : 'Send';
      };
      draw();
      l.querySelector('#fwSearch').addEventListener('input', draw);
      l.querySelector('#fwList').addEventListener('click', (ev) => { const b = ev.target.closest('[data-fw]'); if (!b) return; const id = b.dataset.fw; if (picked.has(id)) picked.delete(id); else if (picked.size < 5) picked.add(id); draw(); });
      l.querySelector('#fwGo').addEventListener('click', () => {
        const extra = l.querySelector('#fwText').value.trim();
        const fw = { id: f.m.id, chId: f.chId, authorId: f.m.authorId, ts: f.m.ts, text: f.m.text, attachments: f.m.attachments, gif: f.m.gif, sticker: f.m.sticker, embed: f.m.embed, poll: f.m.poll };
        for (const chId of picked) {
          msgs(chId).push({ id: uid(), authorId: 'you', ts: Date.now(), text: '', forward: fw });
          if (extra) msgs(chId).push({ id: uid(), authorId: 'you', ts: Date.now() + 1, text: prepareText(extra) });
        }
        save(); closeModal(l);
        if (picked.has(currentChannelId())) renderMessages({ toBottom: true });
        toast(picked.size > 1 ? `Message forwarded to ${picked.size} places.` : 'Message forwarded.', '↪️');
      });
    }
  });
}
function reactionsModal(mid) {
  const f = findMsg(mid);
  if (!f) return;
  const entries = Object.entries(f.m.reactions || {}).filter(([, u]) => u && u.length);
  if (!entries.length) return;
  let cur = entries[0][0];
  openModal({
    title: 'Reactions', wide: true,
    body: `<div style="display:grid;grid-template-columns:140px 1fr;gap:12px;min-height:220px"><div id="rxTabs" style="border-right:1px solid var(--border);padding-right:8px"></div><div id="rxUsers"></div></div>`,
    onMount(l) {
      const draw = () => {
        l.querySelector('#rxTabs').innerHTML = entries.map(([e, u]) => `<button class="check-row${e === cur ? ' sel' : ''}" type="button" data-rx="${esc(e)}" style="${e === cur ? 'background:var(--active)' : ''}"><span class="emoji" style="font-size:20px">${e}</span><b style="color:var(--header)">${u.length}</b></button>`).join('');
        const users = (f.m.reactions[cur] || []);
        l.querySelector('#rxUsers').innerHTML = users.map((id) => `<div class="check-row">${avatarHtml(id, 32, { status: false })}<span class="ch-l"><b>${esc(getUser(id).name)}</b><small>${esc(getUser(id).username)}</small></span>${id === 'you' ? `<button class="ico-btn" type="button" data-rxrm aria-label="Remove reaction">${I.x}</button>` : ''}</div>`).join('');
      };
      draw();
      l.addEventListener('click', (ev) => {
        const t = ev.target.closest('[data-rx]'); if (t) { cur = t.dataset.rx; draw(); return; }
        if (ev.target.closest('[data-rxrm]')) { toggleReaction(mid, cur); closeModal(l); }
      });
    }
  });
}
function newDmModal() {
  const picked = new Set();
  openModal({
    title: 'Select Friends', sub: 'You can add up to 9 more friends. (Group DMs open a 1:1 DM in this demo.)',
    body: `<div class="fr-search" style="margin-bottom:10px"><input id="ndSearch" placeholder="Type the username of a friend" autocomplete="off">${I.search}</div><div id="ndList" style="max-height:300px;overflow-y:auto;margin:0 -8px"></div>`,
    foot: `<button class="btn" type="button" id="ndGo" style="width:100%">Create DM</button>`,
    onMount(l) {
      const draw = () => {
        const q = l.querySelector('#ndSearch').value.toLowerCase();
        l.querySelector('#ndList').innerHTML = state.friends.filter((id) => getUser(id).name.toLowerCase().includes(q)).map((id) => `<button class="check-row" type="button" data-nd="${esc(id)}">${avatarHtml(id, 32, { ring: 'var(--chat)' })}<span class="ch-l"><b>${esc(getUser(id).name)}</b><small>${esc(getUser(id).username)}</small></span><span class="cbox${picked.has(id) ? ' on' : ''}">${picked.has(id) ? I.check : ''}</span></button>`).join('') || '<p class="hint" style="padding:8px">No friends found.</p>';
      };
      draw();
      l.querySelector('#ndSearch').addEventListener('input', draw);
      l.querySelector('#ndList').addEventListener('click', (ev) => { const b = ev.target.closest('[data-nd]'); if (!b) return; const id = b.dataset.nd; if (picked.has(id)) picked.delete(id); else picked.add(id); draw(); });
      l.querySelector('#ndGo').addEventListener('click', () => { const first = [...picked][0]; if (!first) { toast('Pick at least one friend.', '👆'); return; } closeModal(l); openDm(first); if (picked.size > 1) toast('Group DMs are not part of this demo, so a 1:1 DM was opened.', '👥'); });
    }
  });
}
function createServerModal() {
  const colors = ['#5865f2', '#eb459e', '#23a55a', '#f0b232', '#ed4245', '#00a8fc', '#9b59b6', '#e8502b'];
  let color = colors[Math.floor(Math.random() * colors.length)];
  openModal({
    title: 'Create Your Server', center: true, sub: 'Your server is where you and your friends hang out. Make yours and start talking.',
    body: `<div style="display:grid;place-items:center;margin:8px 0 16px"><div id="csPrev" class="rail-btn" style="border-radius:16px;width:80px;height:80px;font-size:24px;background:${color};color:#fff">${esc(initials(getUser('you').name + 's'))}</div></div>
      <div class="field"><label for="csName">Server Name</label><input class="input" id="csName" value="${esc(getUser('you').name)}'s server" maxlength="100"></div>
      <div class="accent-row" id="csColors">${colors.map((c) => `<button type="button" class="swatch${c === color ? ' on' : ''}" style="--c:${c}" data-c="${c}" aria-label="${c}"></button>`).join('')}</div>
      <p class="hint" style="font-size:12px;margin-top:12px">${isOnline() ? 'Your server is shared with everyone you invite.' : 'By creating a server you agree to be nice to crabs. (It is saved only in this browser.)'}</p>${isOnline() ? '<div class="join-alt"><h3>Have an invite already?</h3><button class="btn grey" type="button" id="csJoin" style="width:100%">Join a Server</button></div>' : ''}`,
    foot: `<button class="btn link" type="button" data-close>Back</button><button class="btn" type="button" id="csGo">Create</button>`,
    onMount(l) {
      const name = l.querySelector('#csName'), prev = l.querySelector('#csPrev');
      const sync = () => { prev.textContent = initials(name.value || '?'); prev.style.background = color; };
      name.addEventListener('input', sync);
      sync();
      l.querySelector('#csColors').addEventListener('click', (ev) => { const b = ev.target.closest('[data-c]'); if (!b) return; color = b.dataset.c; l.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('on', x === b)); sync(); });
      l.querySelector('#csJoin')?.addEventListener('click', () => { closeModal(l); joinServerModal(); });
      l.querySelector('#csGo').addEventListener('click', () => {
        const n = name.value.trim() || 'New Server';
        const id = 'srv-' + uid();
        const gen = 'general-' + uid().slice(-5);
        const s = { id, name: n.slice(0, 100), icon: initials(n).slice(0, 3), color, boosts: 0, members: ['you', 'rencord'],
          categories: [{ id: 'cat-' + uid(), name: 'Text Channels', channels: [{ id: gen, name: 'general', type: 'text', topic: '' }] }, { id: 'cat-' + uid(), name: 'Voice Channels', channels: [{ id: 'vc-' + uid().slice(-6), name: 'General', type: 'voice' }] }] };
        normalizeServer(s); s.createdAt = Date.now(); s.banner = 'purple'; s.invite = uid().replace(/[^a-z0-9]/gi, '').slice(0, 8);
        state.servers.push(s); state.order.push(id);
        state.messages[gen] = [{ id: uid(), authorId: 'rencord', ts: Date.now() + 1, text: `Welcome to **${n}**! Invite friends with the button next to a channel, or right-click the server icon.` }];
        rebuildIndex(); save(); closeModal(l);
        go({ kind: 'server', serverId: id, channelId: gen });
      });
    }
  });
}
function serverSettingsModal(sid) {
  const s = serverById(sid);
  if (!s) return;
  const colors = ['#5865f2', '#eb459e', '#23a55a', '#f0b232', '#ed4245', '#00a8fc', '#9b59b6', '#e8502b'];
  let color = s.color;
  openModal({
    title: 'Server Overview',
    body: `<div style="display:flex;gap:16px;align-items:center;margin-bottom:16px"><div id="ssPrev" class="rail-btn" style="border-radius:16px;width:80px;height:80px;font-size:22px;background:${esc(color)};color:#fff;flex:0 0 80px">${esc(s.icon)}</div>
      <div style="flex:1"><div class="field" style="margin-bottom:10px"><label for="ssName">Server Name</label><input class="input" id="ssName" value="${esc(s.name)}" maxlength="100"></div>
      <div class="field" style="margin:0"><label for="ssIcon">Icon Text</label><input class="input" id="ssIcon" value="${esc(s.icon)}" maxlength="3"></div></div></div>
      <div class="field"><label for="ssDesc">Server Description</label><textarea class="input" id="ssDesc" maxlength="300" placeholder="Tell new members what this server is about. Shown in the Server Guide.">${esc(s.description || '')}</textarea></div>
      <div class="field"><label>Icon Color</label><div class="accent-row" id="ssColors">${colors.map((c) => `<button type="button" class="swatch${c === color ? ' on' : ''}" style="--c:${c}" data-c="${c}" aria-label="${c}"></button>`).join('')}</div></div>`,
    foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn green" type="button" id="ssSave">Save Changes</button>`,
    onMount(l) {
      const prev = l.querySelector('#ssPrev');
      l.querySelector('#ssIcon').addEventListener('input', (ev) => { prev.textContent = ev.target.value.toUpperCase(); });
      l.querySelector('#ssColors').addEventListener('click', (ev) => { const b = ev.target.closest('[data-c]'); if (!b) return; color = b.dataset.c; prev.style.background = color; l.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('on', x === b)); });
      l.querySelector('#ssSave').addEventListener('click', () => {
        s.name = l.querySelector('#ssName').value.trim().slice(0, 100) || s.name;
        s.icon = (l.querySelector('#ssIcon').value.trim() || initials(s.name)).toUpperCase().slice(0, 3);
        s.color = color;
        s.description = l.querySelector('#ssDesc').value.trim().slice(0, 300);
        save(); closeModal(l); renderAll(); toast('Server updated.', '✅');
      });
    }
  });
}
function leaveServer(sid) {
  const s = serverById(sid);
  if (!s) return;
  confirmModal({
    title: `Leave '${s.name}'`, danger: true, confirm: 'Leave Server',
    html: `<p>Are you sure you want to leave <b>${esc(s.name)}</b>? You won't be able to rejoin this server unless you reset the demo.</p>`,
    onConfirm() {
      if (ui.voice.channelId && chInfo(ui.voice.channelId)?.server?.id === sid) disconnectVoice();
      state.servers = state.servers.filter((x) => x.id !== sid);
      state.order = state.order.filter((x) => x !== sid);
      state.folders.forEach((f) => { f.servers = f.servers.filter((x) => x !== sid); });
      rebuildIndex(); save();
      if (state.route.serverId === sid) go({ kind: 'home' }, { force: true }); else renderAll();
      toast(`You left ${s.name}.`, '👋');
    }
  });
}
function topicModal() {
  const info = chInfo(currentChannelId());
  if (!info || !info.ch.topic) return;
  openModal({ title: '#' + info.ch.name, body: `<div class="md" style="line-height:1.5">${md(info.ch.topic)}</div>` });
}
function lightbox(src, name) {
  openModal({ raw: true, body: `<div class="modal lightbox"><img src="${esc(src)}" alt="${esc(name || '')}"><a href="${esc(src)}" download="${esc(name || 'image')}">Download original</a></div>` });
}
function boostsModal() {
  const s = currentServer();
  if (s) openServerBoosts(s.id);
}

function pollModal() {
  if (!currentChannelId()) return;
  openModal({
    title: 'Create a poll',
    body: `<div class="field"><label for="pqQ">Question</label><input class="input" id="pqQ" maxlength="300" placeholder="What question do you want to ask?"></div>
      <div class="field"><label>Answers</label><div id="pqAns">${[1, 2, 3].map((n) => `<div class="poll-ans-row"><input class="input" data-pa maxlength="55" placeholder="Type your answer"></div>`).join('')}</div>
      <button class="btn grey sm" type="button" id="pqAdd">${I.plus} Add another answer</button></div>
      <div class="field"><label for="pqDur">Duration</label><select class="input" id="pqDur"><option value="1">1 hour</option><option value="4">4 hours</option><option value="8">8 hours</option><option value="24" selected>24 hours</option><option value="72">3 days</option><option value="168">1 week</option></select></div>`,
    foot: `<button class="btn link" type="button" data-close>Cancel</button><button class="btn" type="button" id="pqGo">Post</button>`,
    onMount(l) {
      l.querySelector('#pqAdd').addEventListener('click', () => {
        const host = l.querySelector('#pqAns');
        if (host.children.length >= 10) { toast('Polls can have up to 10 answers.', '📊'); return; }
        host.insertAdjacentHTML('beforeend', '<div class="poll-ans-row"><input class="input" data-pa maxlength="55" placeholder="Type your answer"></div>');
        host.lastElementChild.querySelector('input').focus();
      });
      l.querySelector('#pqGo').addEventListener('click', () => {
        const q = l.querySelector('#pqQ').value.trim();
        const answers = [...l.querySelectorAll('[data-pa]')].map((i) => i.value.trim()).filter(Boolean);
        if (!q || answers.length < 2) { toast('Add a question and at least two answers.', '📊'); return; }
        closeModal(l);
        sendExtra({ poll: makePoll(q, answers, Number(l.querySelector('#pqDur').value) || 24) });
      });
    }
  });
}
function combosModal() {
  const rows = [['Quick switcher', 'Ctrl K'], ['Open Inbox', 'Ctrl I'], ['Keyboard combos', 'Ctrl /'], ['Navigate channels', 'Alt ↑ / Alt ↓'], ['Unread channels', 'Alt Shift ↑ / ↓'], ['Mark channel read', 'Esc'], ['Mark server read', 'Shift Esc'], ['Edit last message', '↑'], ['Reply to hovered message', 'R'], ['Emoji picker', 'Ctrl E'], ['Toggle mute', 'Ctrl Shift M'], ['Toggle deafen', 'Ctrl Shift D'], ['User Settings', 'Ctrl ,'], ['Back / Forward', 'Alt ← / Alt →'], ['Skip confirmations', 'Hold Shift']];
  openModal({ title: 'Keyboard Combos', wide: true, body: `<table class="kb-table"><tbody>${rows.map(([l, k]) => `<tr><td>${esc(l)}</td><td>${k.split(' ').map((x) => x === '/' ? ' / ' : `<kbd>${esc(x)}</kbd>`).join('')}</td></tr>`).join('')}</tbody></table>` });
}

/* ---------- Quick switcher ---------- */
function quickSwitcher() {
  if (document.querySelector('.qs')) { closeTopModal(); return; }
  let sel = 0, results = [];
  const layer = openModal({ raw: true, body: `<div class="qs" role="dialog" aria-label="Quick switcher"><input class="qs-input" id="qsIn" placeholder="Where would you like to go?" autocomplete="off" aria-label="Where would you like to go?"><div class="qs-list" id="qsList" role="listbox"></div><div class="qs-tip"><b>PROTIP:</b> Start searches with @, #, ! or * to narrow down results.</div></div>` });
  const input = layer.querySelector('#qsIn'), list = layer.querySelector('#qsList');
  const all = () => {
    const out = [];
    for (const id of state.dms.concat(state.friends.filter((f) => !state.dms.includes(f)))) out.push({ kind: '@', label: getUser(id).name, sub: getUser(id).username, go: () => openDm(id), lead: avatarHtml(id, 20), unread: (unreadOf('dm:' + id) || {}).m });
    for (const s of state.servers) {
      out.push({ kind: '*', label: s.name, sub: '', go: () => selectServer(s.id), lead: `<span class="tb-ico" style="background:${esc(s.color)};width:20px;height:20px">${esc(s.icon.slice(0, 2))}</span>`, unread: serverUnread(s).m });
      for (const cat of s.categories) for (const ch of cat.channels) out.push({ kind: ch.type === 'voice' ? '!' : '#', label: ch.name, sub: s.name, go: () => selectChannel(ch.id), lead: channelGlyph(ch), unread: (unreadOf(ch.id) || {}).m, isUnread: !!(unreadOf(ch.id) || {}).n });
    }
    return out;
  };
  const draw = () => {
    let q = input.value.trim().toLowerCase();
    let kind = null;
    if (/^[@#!*]/.test(q)) { kind = q[0]; q = q.slice(1); }
    let pool = all().filter((r) => (!kind || r.kind === kind));
    if (q) pool = pool.filter((r) => r.label.toLowerCase().includes(q) || r.sub.toLowerCase().includes(q)).sort((a, b) => (a.label.toLowerCase().startsWith(q) ? 0 : 1) - (b.label.toLowerCase().startsWith(q) ? 0 : 1));
    else pool = pool.filter((r) => r.isUnread || r.unread || r.kind === '@').slice(0, 12);
    results = pool.slice(0, 30);
    sel = Math.min(sel, Math.max(0, results.length - 1));
    list.innerHTML = results.map((r, i) => `<div class="qs-row${i === sel ? ' sel' : ''}" data-qi="${i}" role="option">${r.lead}<span class="ellip">${esc(r.label)}</span>${r.unread ? `<span class="badge">${r.unread}</span>` : ''}<span class="qs-srv">${esc(r.sub && r.kind !== '@' ? r.sub : '')}</span></div>`).join('') || `<div class="hint" style="padding:12px">${q ? 'Can\'t find what you\'re looking for?' : 'Type to search.'}</div>`;
    list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  };
  draw();
  input.addEventListener('input', () => { sel = 0; draw(); });
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown') { ev.preventDefault(); sel = (sel + 1) % Math.max(1, results.length); draw(); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); sel = (sel - 1 + results.length) % Math.max(1, results.length); draw(); }
    else if (ev.key === 'Enter') { ev.preventDefault(); const r = results[sel]; if (r) { closeModal(layer); r.go(); } }
  });
  list.addEventListener('click', (ev) => { const row = ev.target.closest('[data-qi]'); if (!row) return; const r = results[Number(row.dataset.qi)]; closeModal(layer); r.go(); });
}

/* ============================================================================
   User Settings (full screen)
   ========================================================================== */
let settingsEl = null, settingsSec = 'account', micStream = null, micRaf = 0;
const SET_SECTIONS = [
  ['User Settings'], ['account', 'Account'], ['profiles', 'Profiles'], ['privacy', 'Data & Privacy'], ['messaging', 'Messaging Permissions'], ['notifications', 'Notifications'],
  ['App Settings'], ['appearance', 'Appearance'], ['accessibility', 'Accessibility'], ['voice', 'Voice & Video'], ['system', 'System'], ['chat', 'Chat'], ['keybinds', 'Keybinds'], ['language', 'Language & Time'], ['advanced', 'Advanced'],
  ['Billing'], ['nitro', 'Nitro'], ['serverboost', 'Server Boost'], ['subscriptions', 'Subscriptions'], ['gifts', 'Gift Inventory'], ['billing', 'Billing'],
  ['Games & Apps'], ['registered', 'Registered Games'], ['activity', 'Activity Privacy'], ['overlay', 'Game Overlay'], ['connected', 'Connected Apps'],
  ['Staff Only'], ['experiments', 'Experiments'], ['builds', 'Build Overrides'], ['devopts', 'Developer Options'],
  ['Rencord'], ['online', 'Online'], ['plugins', 'Plugins'], ['quickcss', 'Themes & QuickCSS'], ['backup', 'Backup & Config'],
];
function openSettings(sec) {
  closePopouts(); closeMenus(); hideTip();
  if (shopEl) closeShop();
  if (sec) settingsSec = sec;
  if (!settingsEl) {
    settingsEl = document.createElement('div');
    settingsEl.className = 'settings';
    settingsEl.setAttribute('role', 'dialog');
    settingsEl.setAttribute('aria-label', 'User Settings');
    document.getElementById('layers').appendChild(settingsEl);
    settingsEl.addEventListener('click', onSettingsClick);
    settingsEl.addEventListener('input', onSettingsInput);
    settingsEl.addEventListener('change', onSettingsInput);
  }
  drawSettings();
}
function closeSettings() {
  if (!settingsEl) return false;
  stopMicTest();
  settingsEl.remove(); settingsEl = null;
  renderAll();
  return true;
}
const tog = (key, on) => `<button type="button" class="toggle${on ? ' on' : ''}" role="switch" aria-checked="${!!on}" data-tog="${key}" aria-label="Toggle"></button>`;
const row = (title, sub, ctrl) => `<div class="set-row"><div class="sr-t"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div>${ctrl}</div>`;
function drawSettings() {
  if (!settingsEl) return;
  const q = (settingsEl.querySelector('#setSearch')?.value || '').toLowerCase();
  const secOn = (k) => settingsSec === k || (k === 'account' && String(settingsSec).startsWith('account')) || (k === 'notifications' && String(settingsSec).startsWith('notifications')) || (k === 'connected' && String(settingsSec).startsWith('connected'));
  const nav = SET_SECTIONS.map((s) => { if (s.length === 1) return `<div class="set-h">${esc(s[0])}</div>`; if (q && !s[1].toLowerCase().includes(q)) return ''; const on = secOn(s[0]); return `<button class="set-item${on ? ' on' : ''}" type="button" data-sec="${s[0]}">${esc(s[1])}</button>` + (on && typeof videoSettingsSubnav === 'function' ? videoSettingsSubnav(s[0]) : ''); }).join('');
  const scrollTop = settingsEl.querySelector('.set-main')?.scrollTop || 0;
  settingsEl.innerHTML = `<div class="set-side"><nav class="set-nav"><label class="set-search"><input id="setSearch" placeholder="Search" value="${esc(q)}" aria-label="Search settings">${I.search}</label>${nav}
      <div class="set-sep"></div><button class="set-item${settingsSec === 'whatsnew' ? ' on' : ''}" type="button" data-sec="whatsnew">What's New${newsIsNew() && settingsSec !== 'whatsnew' ? '<span class="news-dot">NEW</span>' : ''}</button><div class="set-sep"></div>
      <button class="set-item red" type="button" data-set-act="logout">Log Out ${I.logout}</button><div class="set-sep"></div>
      <div class="set-foot">${esc(state.config.meta.appName)} ${esc(APP_VERSION)} (fan-made demo)<br>Rencord 13 plugins<br>Not affiliated with Discord</div></nav></div>
    <div class="set-main"><div class="set-content" id="setContent"><button class="btn grey sm set-menu-btn" type="button" data-set-act="menu">${I.menu} Menu</button>${settingsBody(settingsSec)}</div>
      <div class="set-close"><button type="button" data-set-act="close" aria-label="Close settings"><span>${I.x}</span>ESC</button></div></div>`;
  settingsEl.querySelector('.set-main').scrollTop = scrollTop;
  if (q) { const si = settingsEl.querySelector('#setSearch'); si.focus(); si.setSelectionRange(q.length, q.length); }
  if (settingsSec === 'profiles') updateProfilePreview();
  if (settingsSec === 'whatsnew' && newsIsNew()) { markNewsSeen(); renderUserArea(); }
}
function settingsBody(sec) {
  if (typeof videoSettingsBody === 'function') { const extra = videoSettingsBody(sec); if (extra != null) return extra; }
  const c = state.config, p = c.profile, a = c.appearance, ch = c.chat, n = c.notif, P = c.plugins;
  switch (sec) {
    case 'account': return `<h2>My Account</h2>
      <div class="acct-card" style="${esc(bannerStyleAttr(p.banner, p.bannerImg))}"><div class="ac-banner"></div><div class="ac-top">${avatarHtml('you', 80)}<h3>${esc(p.name)}</h3><button class="btn sm" type="button" data-sec="profiles">Edit User Profile</button></div>
        <div class="ac-box">
          <div class="acct-line"><div><small>Display Name</small><span>${esc(p.name)}</span></div><button class="btn grey sm" type="button" data-sec="profiles">Edit</button></div>
          <div class="acct-line"><div><small>Username</small><span>${esc(p.username)}</span></div><button class="btn grey sm" type="button" data-sec="profiles">Edit</button></div>
          <div class="acct-line"><div><small>Email</small><span>••••••••@example.invalid <a data-set-act="reveal-email" style="font-size:14px">Reveal</a></span></div><button class="btn grey sm" type="button" data-set-act="demo">Edit</button></div>
          <div class="acct-line"><div><small>Phone Number</small><span>You haven't added a phone number yet.</span></div><button class="btn grey sm" type="button" data-set-act="demo">Add</button></div>
        </div></div>
      <h3>Password and Authentication</h3><div class="note-box warn">This demo has no real account, password or login. Nothing you type here leaves your browser.</div>
      <h3>Account Removal</h3><p class="hint" style="margin-bottom:12px">Resetting the demo clears every setting, message and server change in this browser.</p>
      <button class="btn red" type="button" data-set-act="reset">Reset Demo</button>`;
    case 'profiles': return `<h2>Profiles</h2><div class="prof-grid"><div>
      <div class="field"><label for="pfName">Display Name</label><input class="input" id="pfName" data-cfg="profile.name" value="${esc(p.name)}" maxlength="32"></div>
      <div class="field"><label for="pfUser">Username</label><input class="input" id="pfUser" data-cfg="profile.username" value="${esc(p.username)}" maxlength="32"></div>
      <div class="field"><label for="pfPron">Pronouns</label><input class="input" id="pfPron" data-cfg="profile.pronouns" value="${esc(p.pronouns)}" maxlength="40" placeholder="Add your pronouns"></div>
      <div class="field"><label>Avatar</label><div class="btn-row" style="margin:0"><button class="btn sm" type="button" data-set-act="avatar">Change Avatar</button>${p.avatarImg ? '<button class="btn link sm" type="button" data-set-act="avatar-remove">Remove Avatar</button>' : ''}</div></div>
      <div class="field"><label>Avatar Color</label><div class="accent-row"><input type="color" data-cfg="profile.color" value="${esc(p.color)}" aria-label="Avatar color"></div></div>
      <div class="field"><label>Banner Color</label><div class="accent-row"><input type="color" data-cfg="profile.banner" value="${esc(p.banner)}" aria-label="Banner color"></div></div>
      <div class="field"><label>Banner Image</label><div class="btn-row" style="margin:0"><button class="btn sm" type="button" data-set-act="banner">Upload Banner</button>${p.bannerImg ? '<button class="btn link sm" type="button" data-set-act="banner-remove">Remove Banner Image</button>' : ''}</div><small class="hint">PNG, JPG, WebP, BMP or AVIF up to 20 MB, at least 680 × 210: ChudCord keeps the middle, crops the rest, and resizes the picture to 680 × 210 so it stays sharp in the 340 × 105 banner. Smaller still pictures are refused. GIFs up to 1.5 MB keep their animation and are sized to fit the banner for you, even if they are smaller than 680 × 210. Animated WebP files use the first frame only.</small></div>
      <div class="field"><label>Profile Theme</label>${row('Use a two-colour profile theme', 'Like Nitro profile themes: your card is drawn in these colours.', tog('profile.themeOn', p.themeOn))}<div class="accent-row"${p.themeOn ? '' : ' hidden'}><label class="pt-pick"><input type="color" data-cfg="profile.themeP" value="${esc(p.themeP)}" aria-label="Primary profile colour"><small>Primary</small></label><label class="pt-pick"><input type="color" data-cfg="profile.themeS" value="${esc(p.themeS)}" aria-label="Accent profile colour"><small>Accent</small></label></div></div>
      <div class="field"><label for="pfTag">Server Tag</label><input class="input" id="pfTag" data-cfg="profile.clan" value="${esc(p.clan)}" maxlength="4" placeholder="RUST"></div>
      <div class="field"><label for="pfBio">About Me</label><textarea class="input" id="pfBio" data-cfg="profile.bio" maxlength="300" placeholder="You can use markdown and links if you'd like.">${esc(p.bio)}</textarea><small class="hint">You can use markdown and links if you'd like.</small></div>
      <div class="field"><label>Custom Status</label><div class="prefix-input"><input data-cfg="profile.customEmoji" value="${esc(p.customEmoji)}" maxlength="8" style="flex:0 0 40px;font-size:18px" aria-label="Status emoji"><input data-cfg="profile.customText" value="${esc(p.customText)}" maxlength="128" placeholder="What's on your mind?" aria-label="Status text"></div></div>
      <div class="field"><label>Profile Badges</label>${(() => { const cur = Array.isArray(p.badges) ? p.badges : []; return `<div class="badge-picker">${BADGE_CATS.map(([cat, label]) => { const ids = Object.keys(BADGES).filter((id) => BADGES[id].cat === cat); return `<div><span class="bp-h">${label}</span><div class="bp-row">${ids.map((id) => `<button type="button" class="badge-pick${cur.includes(id) ? ' on' : ''}" data-badge="${id}" aria-pressed="${cur.includes(id)}" aria-label="${esc(BADGES[id].name)}">${badgeHtml(id)}</button>`).join('')}</div></div>`; }).join('')}</div><small class="hint">Pick up to 8 badges to show on your profile. Icons come from two open-source MIT collections: Discord Badges Collection by JackMa, and Discord Badges by Dominik K. (mezotv). The Nitro Starter badge uses an icon supplied by the ChudCord author.</small>`; })()}</div>
      <div class="note-box">Want a name style, avatar decoration, nameplate, profile effect or profile frame? <a data-set-act="open-shop">Open the Shop</a> (everything is free in this demo).</div>
      </div><div><div class="flabel">Preview</div><div id="pfPreview"></div></div></div>`;
    case 'privacy': return `<h2>Content &amp; Social</h2>${row('Allow DMs from server members', 'Demo only. Everyone in this demo can DM you.', tog('privacy.dms', true))}${row('Show current activity as a status message', 'Your custom status shows in the member list and on your profile.', tog('privacy.activity', true))}`;
    case 'appearance': return `<h2>Appearance</h2>
      <h3>Theme</h3><div class="theme-grid">${BASE_THEMES.map((k) => themeTile(k)).join('')}</div>
      <h3>Color</h3><p class="theme-row-h">Discord's Nitro gradient themes, with its own colours and mixing. Free in this demo.</p><div class="theme-grid">${GRADIENTS.map((g) => themeTile(g.key)).join('')}</div>
      <h3>Accent Color</h3><div class="accent-row">${ACCENTS.map((x) => `<button type="button" class="swatch${a.accent.toLowerCase() === x ? ' on' : ''}" style="--c:${x}" data-accent="${x}" aria-label="Accent ${x}"></button>`).join('')}<input type="color" data-cfg="appearance.accent" value="${esc(a.accent)}" aria-label="Custom accent color"></div>
      <h3>Message Display</h3><div class="seg" role="group">${['cozy', 'compact'].map((d) => `<button type="button" class="${a.density === d ? 'on' : ''}" data-density="${d}">${d[0].toUpperCase() + d.slice(1)}</button>`).join('')}</div>
      <h3>Chat Font Scaling</h3><div class="range-row"><input type="range" min="12" max="20" step="1" value="${a.fontSize}" data-cfg="appearance.fontSize" data-num aria-label="Chat font size"><output>${a.fontSize}px</output></div>
      <h3>Space Between Message Groups</h3><div class="range-row"><input type="range" min="0" max="4" step="1" value="${[0, 4, 8, 16, 24].indexOf(a.groupGap)}" data-gap aria-label="Space between message groups"><output>${a.groupGap}px</output></div>`;
    case 'accessibility': return `<h2>Accessibility</h2>
      <h3>Saturation</h3><div class="range-row"><input type="range" min="0" max="100" step="5" value="${a.saturation}" data-cfg="appearance.saturation" data-num aria-label="Saturation"><output>${a.saturation}%</output></div>
      ${row('Reduce Motion', 'Turns off most animations and transitions.', tog('appearance.reduceMotion', a.reduceMotion))}
      ${row('Always underline links', 'Make links stand out more in chat.', tog('appearance.underlineLinks', a.underlineLinks))}
      ${row('Role colors in names', 'Show role colors next to and in names.', tog('appearance.roleColors', a.roleColors))}`;
    case 'voice': return `<h2>Voice &amp; Video</h2>
      <div class="grid-2" style="display:grid;grid-template-columns:1fr 1fr;gap:16px"><div class="field"><label>Input Device</label><select class="input"><option>Default</option><option>Microphone (Demo)</option></select></div><div class="field"><label>Output Device</label><select class="input"><option>Default</option><option>Speakers (Demo)</option></select></div></div>
      <h3>Mic Test</h3><p class="hint">Check your microphone. This uses your real mic and nothing is recorded or sent anywhere.</p>
      <div class="btn-row"><button class="btn" type="button" data-set-act="mic-test">${micStream ? 'Stop Testing' : 'Let\'s Check'}</button></div><div class="mic-meter"><span id="micBar"></span></div>
      ${row('Echo Cancellation', '', tog('voice.echo', true))}${row('Noise Suppression', 'Demo only.', tog('voice.noise', true))}`;
    case 'chat': return `<h2>Chat</h2>
      ${row('Show embeds and preview website links', 'Link previews and bot embeds.', tog('chat.embeds', ch.embeds))}
      ${row('Show emoji reactions on messages', '', tog('chat.reactions', ch.reactions))}
      ${row('Automatically convert emoticons', 'For example, :) turns into 🙂 when you send it.', tog('chat.emoticons', ch.emoticons))}
      ${row('Jumbo emoji', 'Messages with only emoji show them bigger.', tog('chat.jumbo', ch.jumbo))}
      <h3>Show spoiler content</h3><div class="seg">${[['click', 'On click'], ['always', 'Always']].map(([k, l]) => `<button type="button" class="${ch.spoilers === k ? 'on' : ''}" data-spoilers="${k}">${l}</button>`).join('')}</div>`;
    case 'notifications': return `<h2>Notifications</h2>
      ${row('Enable Desktop Notifications', 'Shows a system notification when someone mentions you while this tab is in the background.', tog('notif.desktop', n.desktop))}
      ${row('Enable Unread Message Badge', 'Shows your mention count in the browser tab title.', tog('notif.titleBadge', n.titleBadge))}
      ${row('Sounds', 'Plays a short ping for mentions and DMs in other channels.', tog('notif.sounds', n.sounds))}
      <div class="btn-row"><button class="btn grey sm" type="button" data-set-act="test-sound">Play test sound</button></div>`;
    case 'keybinds': return `<h2>Keybinds</h2><table class="kb-table"><tbody>
      ${[['Quick switcher', 'Ctrl K'], ['Open Inbox', 'Ctrl I'], ['Keyboard combos', 'Ctrl /'], ['Navigate channels', 'Alt ↑ / Alt ↓'], ['Navigate unread channels', 'Alt Shift ↑ / ↓'], ['Mark channel as read', 'Esc'], ['Mark server as read', 'Shift Esc'], ['Edit last message', '↑'], ['Reply to message', 'R (while hovering)'], ['Toggle mute', 'Ctrl Shift M'], ['Toggle deafen', 'Ctrl Shift D'], ['Open emoji picker', 'Ctrl E'], ['Open settings', 'Ctrl ,'], ['Back / Forward', 'Alt ← / Alt →'], ['Skip confirmations', 'Hold Shift']].map(([l, k]) => `<tr><td>${esc(l)}</td><td>${k.split(' ').map((x) => x === '/' ? ' / ' : `<kbd>${esc(x)}</kbd>`).join('')}</td></tr>`).join('')}</tbody></table>`;
    case 'language': return `<h2>Language &amp; Time</h2>
      <div class="field"><label>Date and time format</label><select class="input" data-cfg="chat.locale">${[['', 'Browser default'], ['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['de-DE', 'Deutsch'], ['fr-FR', 'Français'], ['es-ES', 'Español'], ['ja-JP', '日本語'], ['pt-BR', 'Português (Brasil)']].map(([k, l]) => `<option value="${k}"${ch.locale === k ? ' selected' : ''}>${l}</option>`).join('')}</select><small class="hint">The app text stays in English. This changes how dates and times are written.</small></div>
      ${row('24-Hour Time', 'Show times like 18:30 instead of 6:30 PM.', tog('chat.hour24', ch.hour24))}`;
    case 'advanced': return `<h2>Advanced</h2>
      ${row('Developer Mode', 'Adds "Copy ID" to messages, channels, servers and users. Shift shows more message actions.', tog('advanced.devMode', c.advanced.devMode))}
      ${row('Hardware Acceleration', 'Demo only. Your browser decides this.', tog('adv.hw', true))}`;
    case 'plugins': {
      const fq = settingsEl?.querySelector('#plugSearch')?.value || '';
      return `<h2>Plugins</h2><p class="note-box">Rencord is RustCord's plugin system. These demo plugins only change this page. Flip one and watch the chat.</p>
      <div class="fr-search plug-search"><input id="plugSearch" placeholder="Search for a plugin..." value="${esc(fq)}" autocomplete="off">${I.search}</div>
      <div class="plug-grid">${PLUGINS.filter((pl) => !fq || (pl.name + pl.desc).toLowerCase().includes(fq.toLowerCase())).map((pl) => `<div class="plug"><div class="pl-top"><span class="emoji">${pl.icon}</span><b>${esc(pl.name)}</b>${tog('plugins.' + pl.id, P[pl.id])}</div><p>${esc(pl.desc)}</p>${pl.id === 'textReplace' ? '<button class="btn grey sm" type="button" data-set-act="rules" style="align-self:flex-start;margin-top:4px">Edit rules</button>' : ''}</div>`).join('')}</div>
      <h3 id="rulesHead">TextReplace rules</h3><textarea class="input mono" rows="5" data-cfg="plugins.textReplaceRules" spellcheck="false" placeholder="brb => be right back"${P.textReplace ? '' : ' disabled'}>${esc(P.textReplaceRules)}</textarea>
      <small class="hint">One rule per line: <code>find =&gt; replace</code>. Rules ignore case, skip code blocks, and run before your message is sent.</small>`;
    }
    case 'quickcss': return `<h2>Themes &amp; QuickCSS</h2><p class="note-box">Write CSS that applies to this page right away. Every color is a CSS variable, for example <code>--accent</code>, <code>--chat</code>, <code>--side</code>, <code>--rail</code>.</p>
      <textarea class="input mono" rows="16" data-cfg="quickCss" spellcheck="false" placeholder=":root { --accent: #f74c00; }\n.msg:hover { background: rgba(247, 76, 0, .08); }" style="min-height:300px">${esc(c.quickCss)}</textarea>
      <div class="btn-row"><button class="btn grey sm" type="button" data-set-act="css-sample">Insert crab theme</button><button class="btn link sm" type="button" data-set-act="css-clear">Clear</button></div>`;
    case 'backup': return `<h2>Backup &amp; Config</h2>
      <h3>Config JSON</h3><p class="hint" style="margin-bottom:8px">Edit settings as text, then press Apply. Unknown keys are ignored. Nothing leaves this page.</p>
      <textarea class="input mono" id="jsonEditor" rows="14" spellcheck="false" style="min-height:260px;white-space:pre">${esc(JSON.stringify(c, null, 2))}</textarea>
      <div class="json-err" id="jsonErr" hidden></div>
      <div class="btn-row"><button class="btn" type="button" data-set-act="json-apply">Apply JSON</button><button class="btn grey" type="button" data-set-act="json-copy">Copy</button><button class="btn grey" type="button" data-set-act="json-download">Download config</button></div>
      <h3>Full Backup</h3><p class="hint">Export settings, servers and chat history to one file, or restore one. Limit 5 MB.</p>
      <div class="btn-row"><button class="btn grey" type="button" data-set-act="backup-export">${I.download} Export backup</button><button class="btn grey" type="button" data-set-act="backup-import">${I.upload} Import backup</button></div>
      <h3>Reset</h3><button class="btn red" type="button" data-set-act="reset">Reset Demo</button>`;
    case 'online': return onlineSettingsHtml();
    case 'whatsnew': return whatsNewHtml();
    default: return '';
  }
}
function themeTile(k) {
  const t = THEMES[k], on = state.config.appearance.theme === k;
  const bg = t.gradient ? t.vars['--app-bg'] : `conic-gradient(${t.vars['--rail']} 0 120deg, ${t.vars['--chat']} 0 240deg, ${t.accent} 0)`;
  return `<button class="theme-tile${on ? ' on' : ''}" type="button" data-theme="${k}" aria-pressed="${on}"><span class="tt" style="--tbg:${bg}"><i></i>${on ? I.check : ''}</span>${esc(t.name)}</button>`;
}
function setCfg(path, value) {
  const keys = path.split('.');
  let obj = state.config;
  for (let i = 0; i < keys.length - 1; i++) { if (!obj[keys[i]] || typeof obj[keys[i]] !== 'object') return false; obj = obj[keys[i]]; }
  if (!(keys[keys.length - 1] in obj)) return false;
  obj[keys[keys.length - 1]] = value;
  return true;
}
function getCfg(path) { return path.split('.').reduce((o, k) => (o ? o[k] : undefined), state.config); }
function afterCfgChange(path) {
  state.config = sanitizeConfig(state.config);
  applyTheme(); save();
  if (path.startsWith('profile') || path.startsWith('plugins') || path.startsWith('chat') || path.startsWith('advanced') || path === 'appearance.roleColors' || path === 'appearance.density') {
    renderRail(); renderSidebar(); renderUserArea();
    if (state.route.kind !== 'voice') { if ($('msgs')) { renderMessages({ keep: true }); renderSidePanel(); } }
  }
  if (path === 'notif.desktop' && state.config.notif.desktop && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
}
function updateProfilePreview() {
  const np = settingsEl && settingsEl.querySelector('#npPreview');
  if (np) np.innerHTML = memberRow('you', currentServer());
  const host = settingsEl && settingsEl.querySelector('#pfPreview');
  if (host) host.innerHTML = profileCard('you', { panel: false }).replace('class="profile"', 'class="profile" style="position:relative"').replace('class="frame-layer"', 'class="frame-layer inline"').replace(/<div class="pf-menu">[\s\S]*?<\/div>\s*<\/div><\/div>$/, '</div></div>');
}
function onSettingsInput(ev) {
  const t = ev.target;
  if (t.id === 'setSearch') { drawSettings(); return; }
  if (t.id === 'plugSearch') { const pos = t.selectionStart; drawSettings(); const n = settingsEl.querySelector('#plugSearch'); n.focus(); n.setSelectionRange(pos, pos); return; }
  if (t.dataset.gap !== undefined) {
    state.config.appearance.groupGap = [0, 4, 8, 16, 24][Number(t.value)] ?? 16;
    t.nextElementSibling.textContent = state.config.appearance.groupGap + 'px';
    applyTheme(); save(); return;
  }
  const path = t.dataset.cfg;
  if (!path) return;
  if (ev.type === 'change' && t.tagName !== 'SELECT' && t.type !== 'color') return;
  let val = t.value;
  if (path === 'profile.nameFont' || path === 'profile.nameEffect') { setCfg(path, val); afterCfgChange(path); updateProfilePreview(); return; }
  if (t.dataset.num !== undefined) { val = Number(val); if (t.nextElementSibling) t.nextElementSibling.textContent = val + (path.includes('saturation') ? '%' : 'px'); }
  if (path === 'profile.clan') val = val.toUpperCase();
  if (!setCfg(path, val)) return;
  if (path === 'quickCss') { $('quickCss').textContent = val; save(); return; }
  if (path === 'plugins.textReplaceRules') { save(); return; }
  afterCfgChange(path);
  if (path.startsWith('profile')) updateProfilePreview();
  if (path === 'appearance.accent' || path === 'chat.locale') drawSettings();
}
async function onSettingsClick(ev) {
  const t = ev.target;
  const secBtn = t.closest('[data-sec]');
  if (secBtn) { settingsSec = secBtn.dataset.sec; stopMicTest(); settingsEl.classList.remove('nav'); drawSettings(); settingsEl.querySelector('.set-main').scrollTop = 0; return; }
  const tg = t.closest('[data-tog]');
  if (tg) {
    const path = tg.dataset.tog;
    const cur = getCfg(path);
    if (typeof cur === 'boolean') { setCfg(path, !cur); afterCfgChange(path); }
    else { tg.classList.toggle('on'); toast('This switch is decorative in the demo.', '🎛️'); return; }
    if (path === 'plugins.textReplace' || path === 'profile.themeOn') { drawSettings(); return; }
    tg.classList.toggle('on', getCfg(path)); tg.setAttribute('aria-checked', String(getCfg(path)));
    if (path.startsWith('plugins.')) { const pl = PLUGINS.find((x) => 'plugins.' + x.id === path); if (pl) toast(`${pl.name} ${getCfg(path) ? 'enabled' : 'disabled'}.`, pl.icon); }
    return;
  }
  const cos = t.closest('[data-cos]');
  if (cos) { state.config.profile[cos.dataset.cos] = cos.dataset.val; afterCfgChange('profile.' + cos.dataset.cos); drawSettings(); return; }
  const bd = t.closest('[data-badge]');
  if (bd) {
    const id = bd.dataset.badge;
    const cur = Array.isArray(state.config.profile.badges) ? state.config.profile.badges.slice() : [];
    const i = cur.indexOf(id);
    if (i >= 0) cur.splice(i, 1);
    else { if (cur.length >= 8) { toast('You can show up to 8 badges on your profile.', '🎖️'); return; } cur.push(id); }
    state.config.profile.badges = cur;
    afterCfgChange('profile.badges'); drawSettings(); return;
  }
  const th = t.closest('[data-theme]');
  if (th) { setTheme(th.dataset.theme, true); drawSettings(); return; }
  const ac = t.closest('[data-accent]');
  if (ac) { state.config.appearance.accent = ac.dataset.accent; applyTheme(); save(); drawSettings(); return; }
  const dn = t.closest('[data-density]');
  if (dn) { state.config.appearance.density = dn.dataset.density; afterCfgChange('appearance.density'); drawSettings(); return; }
  const sp = t.closest('[data-spoilers]');
  if (sp) { state.config.chat.spoilers = sp.dataset.spoilers; applyTheme(); save(); drawSettings(); return; }
  const actBtn = t.closest('[data-set-act]');
  if (!actBtn) return;
  const act = actBtn.dataset.setAct;
  if (typeof videoSettingsAction === 'function' && videoSettingsAction(act, actBtn)) return;
  switch (act) {
    case 'close': closeSettings(); break;
    case 'open-shop': closeSettings(); openShop(); break;
    case 'menu': settingsEl.classList.toggle('nav'); break;
    case 'online-logout': onlineLogoutConfirm(); break;
    case 'online-connect': onlineConnectFromSettings(); break;
    case 'logout': if (isOnline()) { onlineLogoutConfirm(); break; } confirmModal({ title: 'Log Out', html: '<p>Are you sure you want to log out? (There is no real account, so this just closes settings.)</p>', confirm: 'Log Out', danger: true, onConfirm: () => { closeSettings(); toast('You are still here. This is a demo. 🦀', '👋'); } }); break;
    case 'demo': toast('This field is demo-only.', '🔒'); break;
    case 'reveal-email': toast('There is no email. This is a demo. 🦀', '📧'); break;
    case 'reset': resetDemo(); break;
    case 'avatar': $('avatarInput').click(); break;
    case 'avatar-remove': state.config.profile.avatarImg = ''; afterCfgChange('profile.avatarImg'); drawSettings(); break;
    case 'banner': $('bannerInput').click(); break;
    case 'banner-remove': state.config.profile.bannerImg = ''; afterCfgChange('profile.bannerImg'); drawSettings(); toast('Banner image removed.', '🖼️'); break;
    case 'mic-test': if (micStream) stopMicTest(); else await startMicTest(); drawSettings(); break;
    case 'test-sound': playTone('ping'); break;
    case 'rules': settingsEl.querySelector('#rulesHead')?.scrollIntoView({ behavior: 'smooth' }); break;
    case 'css-sample': state.config.quickCss = ':root {\n  --accent: #f74c00;\n  --accent-rgb: 247, 76, 0;\n}\n.msg:hover { background: rgba(247, 76, 0, .07); }\n.rail-btn:hover .clip { transform: rotate(-6deg); transition: transform .2s; }\n'; applyTheme(); save(); drawSettings(); break;
    case 'css-clear': state.config.quickCss = ''; applyTheme(); save(); drawSettings(); break;
    case 'json-apply': {
      const err = settingsEl.querySelector('#jsonErr');
      try {
        const parsed = JSON.parse(settingsEl.querySelector('#jsonEditor').value);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('The config must be a JSON object.');
        state.config = sanitizeConfig(parsed); applyTheme(); save(); drawSettings(); toast('Config applied and saved.', '✅');
      } catch (e) { err.hidden = false; err.textContent = 'That is not valid JSON: ' + e.message; }
      break;
    }
    case 'json-copy': copyText(JSON.stringify(state.config, null, 2), 'Config JSON copied!'); break;
    case 'json-download': downloadJson('rustcord-web-config.json', state.config); break;
    case 'backup-export': downloadJson('rustcord-web-backup.json', { app: 'rustcord-web', version: 2, exportedAt: new Date().toISOString(), state }); break;
    case 'backup-import': $('backupInput').click(); break;
  }
}
async function startMicTest() {
  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const src = audioCtx.createMediaStreamSource(micStream);
    const an = audioCtx.createAnalyser(); an.fftSize = 512;
    src.connect(an);
    const data = new Uint8Array(an.fftSize);
    const loop = () => {
      an.getByteTimeDomainData(data);
      let peak = 0; for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
      const bar = document.getElementById('micBar');
      if (bar) bar.style.width = Math.min(100, peak / 64 * 100) + '%';
      micRaf = requestAnimationFrame(loop);
    };
    loop();
  } catch { micStream = null; toast('No microphone found, or access was blocked.', '🎙️'); }
}
function stopMicTest() { if (micStream) micStream.getTracks().forEach((tr) => tr.stop()); micStream = null; cancelAnimationFrame(micRaf); }
function downloadJson(name, data) {
  try {
    const blob = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast(`Downloaded ${name}.`, '⬇️');
  } catch { toast('Could not download in this browser. Use Copy instead.', '⚠️'); }
}
function importBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { toast('That backup is not valid JSON: ' + e.message, '⚠️'); return; }
  if (!data || data.app !== 'rustcord-web' || !data.state || typeof data.state !== 'object') { toast('That file is not a ChudCord Web 2 backup.', '⚠️'); return; }
  confirmModal({
    title: 'Import Backup', confirm: 'Import', danger: true,
    html: '<p>This replaces your current settings, servers and messages in this browser.</p>',
    onConfirm() {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(Object.assign({}, data.state, { v: 2 }))); } catch { toast('Storage is full or blocked, so the backup could not be saved.', '⚠️'); return; }
      state = loadState(); rebuildIndex(); applyTheme();
      if (settingsEl) drawSettings();
      renderAll(); toast('Backup imported.', '✅');
    }
  });
}
function resetDemo() {
  confirmModal({
    title: 'Reset Demo', danger: true, confirm: 'Reset',
    html: '<p>Reset everything? This clears your settings, messages, servers, friends and theme in this browser.</p>',
    onConfirm() {
      for (const id of ui.pendingTimers) clearTimeout(id);
      ui.pendingTimers.clear();
      stopMedia(); ui.voice.channelId = null; ui.typing = {}; replyBusy = {};
      try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
      state = freshState(); rebuildIndex();
      ui.history = []; ui.future = []; ui.newDivider = {}; ui.newBar = {}; ui.drafts = {}; ui.voiceStates = clone(SEED_VOICE);
      applyTheme(); save(true);
      if (settingsEl) { settingsEl.remove(); settingsEl = null; }
      renderAll(); toast('Demo reset to its first run.', '🔄');
    }
  });
}
