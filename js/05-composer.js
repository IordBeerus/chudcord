'use strict';
/* ============================================================================
   Composer, autocomplete, sending, bots, editing, reactions
   ========================================================================== */
function later(fn, ms) {
  const id = setTimeout(() => { ui.pendingTimers.delete(id); fn(); }, ms);
  ui.pendingTimers.add(id);
  return id;
}
function autoGrow(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, innerHeight * 0.5) + 'px'; }

const COMMANDS = [
  { name: 'shrug', desc: 'Appends ¯\\_(ツ)_/¯ to your message.', arg: 'message' },
  { name: 'tableflip', desc: 'Appends (╯°□°)╯︵ ┻━┻ to your message.', arg: 'message' },
  { name: 'unflip', desc: 'Appends ┬─┬ノ( º _ ºノ) to your message.', arg: 'message' },
  { name: 'me', desc: 'Displays text with emphasis.', arg: 'message' },
  { name: 'spoiler', desc: 'Marks your message as a spoiler.', arg: 'message' },
  { name: 'nick', desc: 'Change your nickname on this server.', arg: 'new nickname' },
  { name: 'gif', desc: 'Send a GIF from the offline library. Use the GIF button for Giphy, Klipy and Tenor search.', arg: 'search' },
  { name: 'flip', desc: 'Flip a coin.' },
  { name: 'roll', desc: 'Roll a die. Try /roll 20.', arg: 'sides' },
  { name: 'theme', desc: 'Switch theme: light, ash, dark, onyx, navy, or a Nitro color such as Midnight Blurple.', arg: 'name' },
  { name: 'poll', desc: 'Create a poll. Separate the question and answers with |', arg: 'question | answer | answer' },
  { name: 'help', desc: 'Show what this demo can do.' }
];

function composerPlaceholder(info) {
  if (info.ch.type === 'dm') return 'Message @' + getUser(info.ch.userId).name;
  return 'Message ' + (info.ch.type === 'voice' ? '' : '#') + info.ch.name;
}
function renderComposer() {
  const wrap = $('composerWrap');
  const chId = currentChannelId();
  const info = chInfo(chId);
  if (!wrap || !info) return;
  const P = state.config.plugins;
  const blocked = info.ch.type === 'dm' && state.blocked.includes(info.ch.userId);
  wrap.innerHTML = `<div class="jump-bar" id="jumpBar" hidden><span>You're viewing older messages</span><button type="button" data-act="jump-present">Jump To Present</button></div>
    <div id="acHost"></div><div id="composerTop"></div>
    <form class="composer${blocked ? ' locked' : ''}" id="composerForm" autocomplete="off">
      <button class="attach" type="button" data-act="attach-menu" data-tip="Upload a File or Send Invites" aria-label="Upload a file"><span>${I.plus}</span></button>
      <textarea id="composer" rows="1" placeholder="${esc(blocked ? 'You cannot send messages to a user you have blocked.' : composerPlaceholder(info))}" aria-label="${esc(composerPlaceholder(info))}"${blocked ? ' disabled' : ''}></textarea>
      <span class="count" id="charCount" hidden></span>
      <div class="c-btns">
        ${P.silentMessageToggle ? `<button class="ico-btn${ui.silent ? ' on' : ''}" type="button" data-act="toggle-silent" id="silentBtn" data-tip="${ui.silent ? 'Silent messages: ON' : 'Silent messages: OFF'}" aria-pressed="${ui.silent}">${I.moon}</button>` : ''}
        <button class="ico-btn hide-sm" type="button" data-act="gift" data-tip="Send a gift" aria-label="Send a gift">${I.gift}</button>
        <button class="ico-btn" type="button" data-act="picker" data-tab="gif" id="gifBtn" data-tip="Open GIF picker" aria-label="Open GIF picker">${I.gif}</button>
        <button class="ico-btn" type="button" data-act="picker" data-tab="sticker" id="stickerBtn" data-tip="Open sticker picker" aria-label="Open sticker picker">${I.sticker}</button>
        <button class="ico-btn emoji-btn" type="button" data-act="picker" data-tab="emoji" id="emojiBtn" data-tip="Select emoji" aria-label="Select emoji">${I.smile}</button>
        <button class="ico-btn hide-sm" type="button" data-act="apps" data-tip="Apps" aria-label="Apps">${I.apps}</button>
        ${blocked ? '' : `<button class="ico-btn vm-mic" type="button" data-act="vm-start" data-tip="Send voice message" aria-label="Send voice message">${I.mic}</button>`}
      </div>
    </form>
    <div class="typing" id="typing" aria-live="polite"></div>`;
  const ta = $('composer');
  ta.value = ui.drafts[chId] || '';
  autoGrow(ta); updateCount();
  ta.addEventListener('input', () => { autoGrow(ta); updateCount(); ui.drafts[chId] = ta.value; updateAc(); });
  ta.addEventListener('keydown', onComposerKey);
  ta.addEventListener('click', updateAc);
  for (const evName of ['select', 'keyup', 'mouseup']) ta.addEventListener(evName, () => setTimeout(updateFormatBar, 0));
  ta.addEventListener('blur', () => setTimeout(updateFormatBar, 120));
  ta.addEventListener('paste', (ev) => {
    const files = [...(ev.clipboardData?.files || [])];
    if (files.length) { ev.preventDefault(); addUploads(files); return; }
    const text = ev.clipboardData?.getData('text/plain') || '';
    if (text.length + ta.value.length > 2000) { ev.preventDefault(); addTextFile(text); toast('That paste was over 2,000 characters, so it was added as message.txt.', '📄'); }
  });
  $('composerForm').addEventListener('submit', (ev) => { ev.preventDefault(); send(); });
  renderComposerTop();
  renderTyping();
  if (innerWidth > 860 && !modals.length) setTimeout(() => { try { ta.focus({ preventScroll: true }); } catch { /* ignore */ } }, 0);
}
function updateCount() {
  const ta = $('composer'), c = $('charCount');
  if (!ta || !c) return;
  const left = 2000 - ta.value.length;
  c.hidden = left > 200;
  c.textContent = String(left);
  c.classList.toggle('over', left < 0);
}
function renderComposerTop() {
  const host = $('composerTop');
  if (!host) return;
  let html = '';
  if (ui.uploads.length) {
    html += `<div class="uploads">${ui.uploads.map((u) => `<div class="up-card"><div class="up-prev${u.spoiler ? ' sp' : ''}">${u.type.startsWith('image/') ? `<img src="${esc(u.url)}" alt="">` : I.file}</div><div class="up-name">${u.spoiler ? 'SPOILER_' : ''}${esc(u.name)}</div>
      <div class="up-acts"><button type="button" data-act="up-spoiler" data-upid="${u.id}" data-tip="${u.spoiler ? 'Remove Spoiler' : 'Spoiler Attachment'}">${u.spoiler ? I.eye : I.eyeOff}</button><button type="button" class="danger" data-act="up-remove" data-upid="${u.id}" data-tip="Remove Attachment">${I.trash}</button></div></div>`).join('')}</div>`;
  }
  if (ui.reply) {
    const t = findMsg(ui.reply.id);
    if (t) {
      const u = getUser(t.m.authorId);
      html += `<div class="reply-bar"><span class="rb-txt">Replying to <b>${esc(u.name)}</b></span>
        ${t.m.authorId !== 'you' ? `<button class="ping${ui.reply.ping ? ' on' : ''}" type="button" data-act="reply-ping" data-tip="${ui.reply.ping ? 'Click to disable pinging the original author.' : 'Click to enable pinging the original author.'}">${I.at}${ui.reply.ping ? 'ON' : 'OFF'}</button><span class="vs"></span>` : ''}
        <button class="ico-btn" type="button" data-act="cancel-reply" aria-label="Cancel reply">${I.x}</button></div>`;
    } else ui.reply = null;
  }
  host.innerHTML = html;
}
function renderTyping() {
  const el = $('typing');
  if (!el) return;
  const chId = currentChannelId();
  const who = ui.typing[chId];
  el.innerHTML = who ? `<span class="dots"><i></i><i></i><i></i></span><span><b>${esc(getUser(who).name)}</b> is typing…</span>` : '';
}

/* ---------- Autocomplete ---------- */
function closeAc() { ui.ac = null; const h = $('acHost'); if (h) h.innerHTML = ''; }
function acMembers() {
  const s = currentServer();
  if (s) return s.members;
  const info = chInfo(currentChannelId());
  return info && info.ch.type === 'dm' ? [info.ch.userId, 'you'] : ['you'];
}
function updateAc() {
  const ta = $('composer');
  if (!ta) return;
  const caret = ta.selectionStart;
  const before = ta.value.slice(0, caret);
  let m, ac = null;
  if ((m = before.match(/^\/([a-z]*)$/i))) {
    const q = m[1].toLowerCase();
    const items = COMMANDS.filter((c) => c.name.startsWith(q)).map((c) => ({ kind: 'cmd', value: '/' + c.name + ' ', main: '/' + c.name + (c.arg ? ` <span style="color:var(--muted);font-weight:400">${esc(c.arg)}</span>` : ''), side: c.desc }));
    if (items.length) ac = { title: 'Commands', items, start: 0 };
  } else if ((m = before.match(/(^|\s)@([^\s@]{0,32})$/))) {
    const q = m[2].toLowerCase();
    const items = acMembers().map(getUser).filter((u) => !q || u.name.toLowerCase().includes(q) || (u.username || '').includes(q))
      .slice(0, 9).map((u) => ({ kind: 'user', value: '@' + u.name + ' ', main: esc(u.name), side: esc(u.username || ''), id: u.id }));
    if (currentServer()) ['everyone', 'here'].filter((x) => x.startsWith(q)).forEach((x) => items.push({ kind: 'role', value: '@' + x + ' ', main: '@' + x, side: x === 'everyone' ? 'Notify everyone who has permission to view this channel.' : 'Notify everyone online who has permission to view this channel.' }));
    if (items.length) ac = { title: 'Members', items, start: caret - m[2].length - 1 };
  } else if ((m = before.match(/(^|\s)#([^\s#]{0,32})$/)) && currentServer()) {
    const q = m[2].toLowerCase();
    const items = textChannels(currentServer()).filter((c) => c.name.toLowerCase().includes(q)).slice(0, 10).map((c) => ({ kind: 'channel', value: '#' + c.name + ' ', main: esc(c.name), side: esc(currentServer().categories.find((cat) => cat.channels.includes(c))?.name || ''), ch: c }));
    if (items.length) ac = { title: 'Text Channels', items, start: caret - m[2].length - 1 };
  } else if ((m = before.match(/(^|\s):([a-z0-9_+-]{2,32})$/i))) {
    const q = m[2].toLowerCase();
    const starts = EMOJIS.filter((e) => e.n.startsWith(q));
    const contains = EMOJIS.filter((e) => !e.n.startsWith(q) && e.k.includes(q));
    const items = [...starts, ...contains].filter((e, i, arr) => arr.findIndex((x) => x.e === e.e) === i).slice(0, 10).map((e) => ({ kind: 'emoji', value: toned(e.e) + ' ', main: `:${esc(e.n)}:`, e: toned(e.e) }));
    if (items.length) ac = { title: `Emoji matching <span>:${esc(q)}</span>`, items, start: caret - m[2].length - 1 };
  }
  if (!ac) { closeAc(); return; }
  ac.sel = ui.ac && ui.ac.title === ac.title ? Math.min(ui.ac.sel, ac.items.length - 1) : 0;
  ac.end = caret;
  ui.ac = ac;
  drawAc();
}
function drawAc() {
  const ac = ui.ac, host = $('acHost');
  if (!ac || !host) return;
  host.innerHTML = `<div class="ac" role="listbox"><div class="ac-head">${ac.title}</div>${ac.items.map((it, i) => {
    const lead = it.kind === 'user' ? avatarHtml(it.id, 24, { status: false }) : it.kind === 'emoji' ? `<span class="emoji">${it.e}</span>` : it.kind === 'channel' ? `<span class="gly">${channelGlyph(it.ch)}</span>` : it.kind === 'cmd' ? `<span class="cmd-ico">/</span>` : `<span class="gly">${I.at}</span>`;
    return `<div class="ac-row${i === ac.sel ? ' sel' : ''}" data-ac="${i}" role="option" aria-selected="${i === ac.sel}">${lead}<span class="ac-main">${it.main}</span>${it.side ? `<span class="ac-side">${it.side}</span>` : ''}</div>`;
  }).join('')}</div>`;
  host.querySelector('.ac').addEventListener('mousedown', (ev) => {
    const row = ev.target.closest('[data-ac]');
    if (!row) return;
    ev.preventDefault();
    ui.ac.sel = Number(row.dataset.ac);
    pickAc();
  });
  host.querySelector('.ac-row.sel')?.scrollIntoView({ block: 'nearest' });
}
function pickAc() {
  const ac = ui.ac, ta = $('composer');
  if (!ac || !ta) return;
  const it = ac.items[ac.sel];
  ta.value = ta.value.slice(0, ac.start) + it.value + ta.value.slice(ac.end);
  const pos = ac.start + it.value.length;
  ta.setSelectionRange(pos, pos);
  ui.drafts[currentChannelId()] = ta.value;
  if (it.kind === 'emoji') recordEmoji(it.e);
  closeAc(); autoGrow(ta); updateCount(); ta.focus();
}

function onComposerKey(ev) {
  const ta = ev.target;
  if (ui.ac) {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); ui.ac.sel = (ui.ac.sel + (ev.key === 'ArrowDown' ? 1 : -1) + ui.ac.items.length) % ui.ac.items.length; drawAc(); return; }
    if (ev.key === 'Tab' || (ev.key === 'Enter' && !ev.shiftKey)) { ev.preventDefault(); pickAc(); return; }
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeAc(); return; }
  }
  if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
    if (/^```/.test(ta.value) && (ta.value.match(/```/g) || []).length % 2 === 1) return;
    ev.preventDefault(); send(); return;
  }
  if (ev.key === 'ArrowUp' && ta.value === '' && !ev.isComposing) {
    const own = [...msgs(currentChannelId())].reverse().find((m) => m.authorId === 'you' && !m.deleted && !m.sys && m.text);
    if (own) { ev.preventDefault(); startEdit(own.id); }
    return;
  }
  if (ev.key === 'Escape') {
    if (ui.reply) { ev.preventDefault(); ev.stopPropagation(); ui.reply = null; renderComposerTop(); return; }
  }
}

/* ---------- Uploads ---------- */
const MAX_UPLOAD = 8 * 1024 * 1024;
function addUploads(files) {
  const info = chInfo(currentChannelId());
  if (!info) return;
  for (const f of files.slice(0, 10)) {
    if (f.size > MAX_UPLOAD) { toast(`${f.name} is over 8 MB, the demo upload limit.`, '📦'); continue; }
    const reader = new FileReader();
    reader.onload = () => {
      ui.uploads.push({ id: uid(), name: f.name || 'pasted-image.png', size: f.size, type: f.type || 'application/octet-stream', url: String(reader.result), spoiler: false });
      if (ui.uploads.length > 10) ui.uploads = ui.uploads.slice(0, 10);
      renderComposerTop();
    };
    reader.onerror = () => toast(`Could not read ${f.name}.`, '⚠️');
    reader.readAsDataURL(f);
  }
}

function addTextFile(text) {
  const bytes = new Blob([text]).size;
  ui.uploads.push({ id: uid(), name: 'message.txt', size: bytes, type: 'text/plain', url: 'data:text/plain;charset=utf-8,' + encodeURIComponent(text), spoiler: false });
  renderComposerTop();
}
function makePoll(q, answers, hours) {
  return { q: String(q).slice(0, 300), answers: answers.map((t) => ({ t: String(t).slice(0, 55), v: [] })), ends: Date.now() + hours * 3600000 };
}

/* ---------- Text preparation ---------- */
function applyTextReplace(text) {
  for (const line of String(state.config.plugins.textReplaceRules || '').split('\n')) {
    const at = line.indexOf('=>');
    if (at < 1) continue;
    const find = line.slice(0, at).trim(), rep = line.slice(at + 2).trim();
    if (!find) continue;
    let pat = escRe(find);
    if (/^\w/.test(find)) pat = '\\b' + pat;
    if (/\w$/.test(find)) pat += '\\b';
    try { text = text.replace(new RegExp(pat, 'gi'), () => rep); } catch { /* skip bad rule */ }
  }
  return text;
}
function convertMentions(text) {
  const ids = [...new Set(acMembers().concat(Object.keys(USERS)))].map((id) => ({ id, name: getUser(id).name })).sort((a, b) => b.name.length - a.name.length);
  for (const { id, name } of ids) text = text.replace(new RegExp(`(?<![\\w<])@${escRe(name)}(?![\\w])`, 'gi'), `<@${id}>`);
  const chans = (currentServer() ? textChannels(currentServer()).concat(currentServer().categories.flatMap((c) => c.channels.filter((x) => x.type === 'voice'))) : []).sort((a, b) => b.name.length - a.name.length);
  for (const ch of chans) text = text.replace(new RegExp(`(?<![\\w<&])#${escRe(ch.name)}(?![\\w-])`, 'g'), `<#${ch.id}>`);
  return text;
}
function stampTimes(text) {
  return text.replace(/(^|[\s(])([01]?\d|2[0-3]):([0-5]\d)(?=$|[\s).,!?;:])/g, (full, pre, hh, mm) => {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(hh), Number(mm));
    if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
    return `${pre}<t:${Math.floor(d.getTime() / 1000)}:t>`;
  });
}
function protectCode(text, fn) {
  const parts = text.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  return parts.map((p, i) => (i % 2 ? p : fn(p))).join('');
}
function prepareText(raw) {
  const P = state.config.plugins, C = state.config.chat;
  let text = raw;
  if (P.textReplace) text = protectCode(text, applyTextReplace);
  if (C.emoticons) text = protectCode(text, (t) => t.replace(/(^|\s)(:\)|:-\)|:\(|:-\(|:D|;\)|:P|:p|:O|:o|<\/3|<3|:\||xD|XD|:'\(|B\))(?=$|\s)/g, (f, pre, e) => pre + EMOTICONS[e]));
  if (P.clearUrls) text = text.replace(/https?:\/\/[^\s<>"']+/g, (u) => { let trail = ''; while (/[.,!?;:)\]]$/.test(u)) { trail = u.slice(-1) + trail; u = u.slice(0, -1); } return cleanUrl(u) + trail; });
  if (P.sendTimestamps) text = protectCode(text, stampTimes);
  text = protectCode(text, convertMentions);
  return text;
}

/* ---------- Slash commands ---------- */
function runSlash(raw) {
  const m = raw.match(/^\/(\w+)(?:\s+([\s\S]*))?$/);
  if (!m) return { text: raw };
  const cmd = m[1].toLowerCase(), arg = (m[2] || '').trim();
  switch (cmd) {
    case 'shrug': return { text: (arg ? arg + ' ' : '') + '¯\\\\_(ツ)\\_/¯' };
    case 'tableflip': return { text: (arg ? arg + ' ' : '') + '(╯°□°)╯︵ ┻━┻' };
    case 'unflip': return { text: (arg ? arg + ' ' : '') + '┬─┬ノ( º _ ºノ)' };
    case 'me': return arg ? { text: '_' + arg + '_' } : { handled: true, error: 'Type something after /me.' };
    case 'spoiler': return arg ? { text: '||' + arg + '||' } : { handled: true, error: 'Type something after /spoiler.' };
    case 'flip': return { text: '🪙 **' + (Math.random() < 0.5 ? 'Heads' : 'Tails') + '!**' };
    case 'roll': { const n = Math.max(2, Math.min(1000, parseInt(arg, 10) || 6)); return { text: `🎲 Rolled a d${n}: **${1 + Math.floor(Math.random() * n)}**` }; }
    case 'gif': { const g = gifResults(arg)[0] || gifResults('')[0]; return { gif: { label: g.label, emo: g.emo, h: g.h } }; }
    case 'theme': {
      const key = themeKeyFromName(arg);
      if (key && setTheme(key)) return { handled: true };
      return { handled: true, error: 'Unknown theme. Try light, ash, dark, onyx, navy, or a Nitro color like Midnight Blurple.' };
    }
    case 'nick': {
      const s = currentServer();
      if (!s) return { handled: true, error: 'Nicknames only work in servers.' };
      const key = s.id + ':you';
      if (arg) state.nicknames[key] = arg.slice(0, 32); else delete state.nicknames[key];
      save(); renderMain();
      botSay(currentChannelId(), 'rencord', arg ? `Your nickname on this server is now **${arg.slice(0, 32)}**.` : 'Your nickname was reset.', { ephemeral: true });
      return { handled: true };
    }
    case 'poll': {
      const parts = arg.split('|').map((x) => x.trim()).filter(Boolean);
      if (parts.length < 3) return { handled: true, error: 'Use /poll Question | Answer 1 | Answer 2 (up to 10 answers).' };
      return { poll: makePoll(parts[0], parts.slice(1, 11), 24) };
    }
    case 'help': {
      botSay(currentChannelId(), 'rencord', '', { embed: { color: '#5865f2', title: 'ChudCord Web commands', desc: COMMANDS.map((c) => `\`/${c.name}\` ${c.desc}`).join('\n'), fields: [{ name: 'Shortcuts', value: '`Ctrl K` quick switcher • `↑` edit last • `Esc` mark read • `Alt ↑/↓` switch channels' }], footer: 'Only you can see this • Dismiss message' } });
      return { handled: true };
    }
    default: return { handled: true, error: `/${cmd} is not a command in this demo. Type / to see the list.` };
  }
}

/* ---------- Send ---------- */
function send() {
  const ta = $('composer');
  const chId = currentChannelId();
  const info = chInfo(chId);
  if (!ta || !info) return;
  if (info.ch.type === 'dm' && state.blocked.includes(info.ch.userId)) return;
  let raw = ta.value.trim();
  if (!raw && !ui.uploads.length) return;
  if (raw.length > 2000) { addTextFile(raw); ta.value = ''; autoGrow(ta); updateCount(); toast('Your message was over 2,000 characters, so it was added as message.txt. Press Enter to send it.', '📄'); return; }
  let silent = !!(state.config.plugins.silentMessageToggle && ui.silent);
  if (/^@silent\s/i.test(raw)) { silent = true; raw = raw.replace(/^@silent\s+/i, ''); }
  let extra = {};
  if (raw.startsWith('/')) {
    const r = runSlash(raw);
    if (r.error) { toast(r.error, '⚠️'); return; }
    if (r.handled) { clearComposer(chId); return; }
    if (r.gif) { extra.gif = r.gif; raw = ''; } else if (r.poll) { extra.poll = r.poll; raw = ''; } else raw = r.text;
  }
  const text = raw ? prepareText(raw) : '';
  if (!text.trim() && !ui.uploads.length && !extra.gif && !extra.poll) { toast('Your TextReplace rules removed the whole message.', '⚠️'); return; }
  if (info.server) {
    if (timedOutUntil(info.server.id, 'you')) { toast('You are timed out in this server.', '⏳'); return; }
    const hit = automodHit(info.server, text);
    if (hit) { msgs(chId).push({ id: uid(), authorId: 'rencord', ts: Date.now(), text: `Your message was blocked by **AutoMod** in **${info.server.name}** because it contains a word this server has blocked. Only you can see this.`, ephemeral: true }); save(); renderMessages({ toBottom: true }); toast('Message blocked by AutoMod.', '🛡️'); return; }
  }
  const msg = Object.assign({ id: uid(), authorId: 'you', ts: Date.now(), text }, extra);
  if (ui.uploads.length) msg.attachments = ui.uploads.map((u) => ({ id: u.id, name: u.name, size: u.size, type: u.type, url: u.url, spoiler: u.spoiler }));
  if (ui.reply) { const t = findMsg(ui.reply.id); if (t) { msg.replyTo = t.m.id; msg.replyPing = ui.reply.ping; } }
  if (silent) msg.silent = true;
  msgs(chId).push(msg);
  ui.newDivider[chId] = null;
  if (ui.newBar) delete ui.newBar[chId];
  clearComposer(chId);
  save();
  renderMessages({ toBottom: true });
  if (silent) toast('Sent silently. No one was notified.', '🌙');
  else scheduleReplies(chId, raw, msg);
}
function clearComposer(chId) {
  const ta = $('composer');
  if (ta) { ta.value = ''; autoGrow(ta); }
  delete ui.drafts[chId];
  ui.uploads = []; ui.reply = null;
  closeAc(); updateCount(); renderComposerTop();
}
function botSay(chId, authorId, text, extra = {}) {
  const msg = Object.assign({ id: uid(), authorId, ts: Date.now(), text }, extra);
  delete msg.ephemeral;
  msgs(chId).push(msg);
  save();
  if (currentChannelId() === chId) renderMessages({ toBottom: true });
  return msg;
}

/* ---------- Demo replies: removed. Demo members never type, reply or react on their own. ---------- */
let replyBusy = {};
function scheduleReplies() { /* intentionally empty */ }
function renderTypingAll() { renderTyping(); renderSidebar(); }
function incoming(chId, msg) {
  msgs(chId).push(msg);
  const active = currentChannelId() === chId;
  const me = mentionsMe(msg);
  const isDm = chId.startsWith('dm:');
  if (isDm && !state.dms.includes(chId.slice(3))) state.dms.unshift(chId.slice(3));
  if (!active) {
    const u = state.unread[chId] || { n: 0, m: 0, from: msg.id };
    u.n += 1; if (me || isDm) u.m += 1;
    state.unread[chId] = u;
    if ((me || isDm) && !isMuted(chId)) notify(chId, msg);
  } else if (document.hidden && (me || isDm)) notify(chId, msg);
  save();
  renderTyping();
  if (active) renderMessages();
  renderRail(); renderSidebar(); renderTitlebar(); updateTitle();
}
function notify(chId, msg) {
  const N = state.config.notif;
  if (N.sounds && state.config.plugins.fakeMuteSounds && state.config.profile.status !== 'dnd') playTone('ping');
  if (N.desktop && state.config.profile.status !== 'dnd' && 'Notification' in window && Notification.permission === 'granted') {
    try { const info = chInfo(chId); new Notification(`${getUser(msg.authorId).name}${info && info.server ? ' (#' + info.ch.name + ')' : ''}`, { body: plainText(msg.text).slice(0, 140), silent: true }); } catch { /* ignore */ }
  }
}

/* ---------- Tiny synth for pings and the soundboard ---------- */
let audioCtx = null;
function playTone(kind) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const ctx = audioCtx, now = ctx.currentTime;
    const seq = {
      ping: [[880, 0, 0.09], [1320, 0.08, 0.16]], join: [[523, 0, 0.1], [784, 0.09, 0.18]], leave: [[784, 0, 0.1], [523, 0.09, 0.18]],
      crab: [[330, 0, 0.08], [440, 0.1, 0.08], [330, 0.2, 0.08], [660, 0.3, 0.2]], drum: [[110, 0, 0.12], [90, 0.18, 0.12], [1800, 0.36, 0.25]],
      fanfare: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.12], [1046, 0.36, 0.35]], ding: [[1568, 0, 0.5]], boom: [[60, 0, 0.6]],
      sad: [[392, 0, 0.3], [370, 0.3, 0.3], [349, 0.6, 0.3], [330, 0.9, 0.7]]
    }[kind] || [[660, 0, 0.1]];
    for (const [f, t, d] of seq) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = kind === 'boom' || kind === 'drum' ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(f, now + t);
      if (kind === 'boom') o.frequency.exponentialRampToValueAtTime(30, now + t + d);
      g.gain.setValueAtTime(0.0001, now + t);
      g.gain.exponentialRampToValueAtTime(0.18, now + t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + t + d);
      o.connect(g).connect(ctx.destination);
      o.start(now + t); o.stop(now + t + d + 0.02);
    }
  } catch { /* audio blocked */ }
}

/* ---------- Edit / delete / pin / react ---------- */
function startEdit(id) {
  const f = findMsg(id);
  if (!f || f.m.authorId !== 'you' || f.m.deleted) return;
  ui.editingId = id;
  closeMenus(); closePopouts();
  renderMessages({ keep: true });
  const eb = $('editBox');
  if (eb) { eb.focus(); eb.setSelectionRange(eb.value.length, eb.value.length); eb.closest('.msg')?.scrollIntoView({ block: 'nearest' }); }
}
function bindEditBox(eb) {
  if (eb.dataset.bound) return;
  eb.dataset.bound = '1';
  eb.addEventListener('input', () => autoGrow(eb));
  eb.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); saveEdit(); }
    else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cancelEdit(); }
  });
}
function cancelEdit() { ui.editingId = null; renderMessages({ keep: true }); $('composer')?.focus(); }
function saveEdit() {
  const eb = $('editBox');
  const f = findMsg(ui.editingId);
  if (!eb || !f) { cancelEdit(); return; }
  const raw = eb.value.trim();
  if (!raw && !(f.m.attachments || []).length) { const id = f.m.id; cancelEdit(); deleteMsg(id); return; }
  const next = raw ? prepareText(raw) : '';
  if (next !== f.m.text) {
    if (state.config.plugins.messageLogger) f.m.history = (f.m.history || []).concat(f.m.text).slice(-5);
    f.m.text = next; f.m.edited = true; f.m.editedAt = Date.now();
    save();
  }
  cancelEdit();
}
function deleteMsg(id, skip) {
  const f = findMsg(id);
  if (!f) return;
  const go = () => {
    if (state.config.plugins.messageLogger && f.m.text && !f.m.deleted) f.m.deleted = true;
    else state.messages[f.chId] = msgs(f.chId).filter((m) => m.id !== id);
    if (ui.reply && ui.reply.id === id) ui.reply = null;
    save(); renderMessages({ keep: true }); renderComposerTop();
  };
  if (skip || ui.shift) { go(); return; }
  confirmModal({
    title: 'Delete Message', danger: true, confirm: 'Delete',
    html: `<p>Are you sure you want to delete this message?</p><div class="msg-preview"><ol class="msgs" style="padding:0">${msgHtml(f.m, null, f.chId, { preview: true })}</ol></div>
      <p class="hint" style="margin-top:12px;font-size:12px"><b style="color:var(--green)">PROTIP:</b> You can hold down shift when clicking <b>delete message</b> to bypass this confirmation entirely.</p>`,
    onConfirm: go
  });
}
function togglePin(id) {
  const f = findMsg(id);
  if (!f) return;
  const info = chInfo(f.chId);
  const go = () => {
    f.m.pinned = !f.m.pinned;
    if (f.m.pinned) msgs(f.chId).push({ id: uid(), authorId: 'you', ts: Date.now(), sys: 'pin', ref: id, text: '' });
    save(); renderMessages(); toast(f.m.pinned ? 'Message pinned.' : 'Message unpinned.', '📌');
  };
  if (ui.shift) { go(); return; }
  confirmModal(f.m.pinned
    ? { title: 'Unpin Message', html: `<p>You sure you want to remove this pinned message?</p><div class="msg-preview"><ol class="msgs" style="padding:0">${msgHtml(f.m, null, f.chId, { preview: true })}</ol></div>`, confirm: 'Remove it please!', danger: true, onConfirm: go }
    : { title: 'Pin It. Pin It Good.', html: `<p>Hey, just double checking that you want to pin this message to ${info.ch.type === 'dm' ? '@' : '#'}${esc(info.ch.name)} for posterity and greatness?</p><div class="msg-preview"><ol class="msgs" style="padding:0">${msgHtml(f.m, null, f.chId, { preview: true })}</ol></div>`, confirm: 'Oh yeah. Pin it', onConfirm: go, hint: '<b style="color:var(--green)">PROTIP:</b> Hold shift to skip this.' });
}
function toned(e) {
  const t = TONES[state.skinTone];
  if (!t || !TONEABLE.has(e)) return e;
  return e.replace(/\uFE0F/g, '') + t;
}
function recordEmoji(e) {
  state.emojiFreq = [e, ...state.emojiFreq.filter((x) => x !== e)].slice(0, 27);
  save();
}
function toggleReaction(id, emoji, who = 'you') {
  const f = findMsg(id);
  if (!f || f.m.deleted) return;
  f.m.reactions = f.m.reactions && typeof f.m.reactions === 'object' ? f.m.reactions : {};
  const users = Array.isArray(f.m.reactions[emoji]) ? f.m.reactions[emoji] : [];
  const i = users.indexOf(who);
  if (i >= 0) users.splice(i, 1); else users.push(who);
  if (users.length) f.m.reactions[emoji] = users; else delete f.m.reactions[emoji];
  if (who === 'you' && i < 0) recordEmoji(emoji);
  save();
  if (currentChannelId() === f.chId) renderMessages({ keep: true });
}
function markUnreadFrom(id) {
  const f = findMsg(id);
  if (!f) return;
  const list = msgs(f.chId);
  const idx = list.findIndex((m) => m.id === id);
  const after = list.slice(idx).filter((m) => !m.sys);
  state.unread[f.chId] = { n: Math.max(1, after.filter((m) => m.authorId !== 'you').length), m: 0, from: id };
  ui.newDivider[f.chId] = id;
  ui.newBar = ui.newBar || {};
  ui.newBar[f.chId] = { n: after.length, since: list[idx].ts };
  ui.keepUnread = f.chId;
  save();
  renderRail(); renderSidebar(); renderMessages({ keep: true }); updateTitle();
}
async function copyText(text, what = 'Copied to clipboard!') {
  try {
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
    else throw new Error('no clipboard');
    toast(what, '📋');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    toast(ok ? what : 'Could not copy. Your browser blocked the clipboard.', ok ? '📋' : '⚠️');
  }
}
function speak(m) {
  if (!('speechSynthesis' in window)) { toast('Text to speech is not available in this browser.', '🔇'); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(`${getUser(m.authorId).name} said ${plainText(m.text) || 'an attachment'}`);
  speechSynthesis.speak(u);
}
const msgLink = (m, chId) => { const info = chInfo(chId); return `https://rustcord.invalid/channels/${info && info.server ? info.server.id : '@me'}/${chId}/${m.id}`; };

/* ============================================================================
   Navigation
   ========================================================================== */
function leaveCurrent() {
  const chId = currentChannelId();
  if (chId) {
    if (ui.keepUnread !== chId) { if (ui.newDivider[chId]) ui.newDivider[chId] = null; if (ui.newBar) delete ui.newBar[chId]; }
    const ta = $('composer'); if (ta) ui.drafts[chId] = ta.value;
  }
  ui.keepUnread = null;
  ui.editingId = null; ui.reply = null; ui.uploads = [];
  ui.search = { query: '', open: false, results: null };
  if (ui.thread) { const t = state.threads[ui.thread]; ui.thread = null; if (t) ui.lastThread = t.id; }
  closeAc(); closePopouts(); closeMenus();
}
function enterChannel(chId) {
  const u = state.unread[chId];
  if (u && u.n) {
    const list = msgs(chId);
    const from = list.find((m) => m.id === u.from) || list[Math.max(0, list.length - u.n)];
    if (from) {
      ui.newDivider[chId] = from.id;
      ui.newBar = ui.newBar || {};
      ui.newBar[chId] = { n: u.n, since: from.ts };
    }
  }
  markRead(chId);
}
function go(route, opts = {}) {
  const same = JSON.stringify(route) === JSON.stringify(state.route);
  if (same && !opts.force) { document.body.classList.remove('nav-open'); syncScrim(); return; }
  if (!opts.noHistory) { ui.history.push(clone(state.route)); if (ui.history.length > 50) ui.history.shift(); ui.future = []; }
  leaveCurrent();
  state.route = route;
  if (route.kind === 'server' && route.channelId) { state.lastChannel[route.serverId] = route.channelId; enterChannel(route.channelId); }
  if (route.kind === 'home') { state.lastHome = route.dm || null; if (route.dm) enterChannel('dm:' + route.dm); }
  stickBottom = true;
  document.body.classList.remove('nav-open');
  syncScrim();
  save();
  renderAll();
}
function selectChannel(chId) {
  const info = chInfo(chId);
  if (!info) return;
  if (info.ch.type === 'dm') { openDm(info.ch.userId); return; }
  if (info.ch.type === 'thread') { const p = info.ch.parent; if (currentChannelId() !== p) selectChannel(p); openThread(chId); return; }
  if (info.ch.type === 'voice') { joinVoice(chId); return; }
  go({ kind: 'server', serverId: info.server.id, channelId: chId });
}
function selectServer(sid) {
  const s = serverById(sid);
  if (!s) return;
  let target = state.lastChannel[sid];
  if (!target || !chInfo(target) || chInfo(target).server.id !== sid || chInfo(target).ch.type === 'voice') target = (textChannels(s)[0] || {}).id;
  if (target) go({ kind: 'server', serverId: sid, channelId: target });
  else if (ui.voice.channelId && chInfo(ui.voice.channelId)?.server?.id === sid) go({ kind: 'voice', serverId: sid, channelId: ui.voice.channelId });
  else go({ kind: 'server', serverId: sid, channelId: null });
}
function openDm(userId) {
  if (!USERS[userId] && userId !== 'you') return;
  if (userId === 'you') { toast('You can\'t DM yourself in this demo.', '🙃'); return; }
  state.dms = [userId, ...state.dms.filter((x) => x !== userId)];
  go({ kind: 'home', dm: userId });
}
function goHome() { go({ kind: 'home', dm: state.lastHome && state.dms.includes(state.lastHome) ? state.lastHome : null }); }
function navStep(dir) {
  const all = state.route.kind === 'home' ? state.dms.map((id) => 'dm:' + id) : currentServer() ? textChannels(currentServer()).map((c) => c.id) : [];
  const cur = currentChannelId();
  const i = all.indexOf(cur);
  const next = all[(i + dir + all.length) % all.length];
  if (next) selectChannel(next);
}
function navUnread(dir) {
  const all = allTextChannels().map((x) => x.ch.id).concat(state.dms.map((id) => 'dm:' + id));
  const cur = currentChannelId();
  const start = Math.max(0, all.indexOf(cur));
  for (let k = 1; k <= all.length; k++) {
    const id = all[(start + dir * k + all.length * 2) % all.length];
    if (state.unread[id] && state.unread[id].n) { selectChannel(id); return; }
  }
  toast('No unread channels.', '✅');
}
function syncScrim() {
  const need = document.body.classList.contains('nav-open') || document.body.classList.contains('members-drawer');
  $('scrim').hidden = !need;
}

/* ============================================================================
   Voice (demo)
   ========================================================================== */
function joinVoice(chId) {
  const info = chInfo(chId);
  if (!info) return;
  if (ui.voice.channelId !== chId) {
    if (ui.voice.channelId) stopMedia();
    ui.voice.channelId = chId;
    ui.voice.joinedAt = Date.now();
    playTone('join');
  }
  go({ kind: 'voice', serverId: info.server.id, channelId: chId }, { force: true });
}
function stopMedia() {
  for (const s of [ui.voice.stream, ui.voice.screenStream]) if (s) s.getTracks().forEach((t) => t.stop());
  ui.voice.stream = null; ui.voice.screenStream = null; ui.voice.video = false; ui.voice.screen = false;
}
function disconnectVoice() {
  if (!ui.voice.channelId) return;
  const chId = ui.voice.channelId;
  const secs = Math.floor((Date.now() - ui.voice.joinedAt) / 1000);
  stopMedia();
  if (ui.stages && ui.stages[chId]) { ui.stages[chId].speakers.delete('you'); ui.stages[chId].hands.delete('you'); }
  ui.voice.channelId = null;
  ui.speaking.delete('you');
  playTone('leave');
  if (state.route.kind === 'voice' && state.route.channelId === chId) {
    const s = serverById(state.route.serverId);
    const t = s && (state.lastChannel[s.id] || (textChannels(s)[0] || {}).id);
    if (t && chInfo(t) && chInfo(t).ch.type !== 'voice') go({ kind: 'server', serverId: s.id, channelId: t }, { noHistory: true });
    else go(s ? { kind: 'server', serverId: s.id, channelId: null } : { kind: 'home' }, { noHistory: true });
  } else { renderAll(); }
  if (secs > 3) toast(`Disconnected. Call lasted ${callDuration(secs)}.`, '👋');
}
function callDuration(secs) { return secs < 60 ? plural(secs, 'second') : plural(Math.round(secs / 60), 'minute'); }
async function toggleVideo() {
  if (!ui.voice.channelId) { toast('Join a voice channel first.', '🔊'); return; }
  if (ui.voice.video) { if (ui.voice.stream) ui.voice.stream.getTracks().forEach((t) => t.stop()); ui.voice.stream = null; ui.voice.video = false; refreshVoiceViews(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    ui.voice.stream = stream; ui.voice.video = true;
    stream.getVideoTracks()[0].addEventListener('ended', () => { ui.voice.video = false; ui.voice.stream = null; refreshVoiceViews(); });
  } catch { toast('No camera found, or camera access was blocked.', '📷'); }
  refreshVoiceViews();
}
async function toggleScreen() {
  if (!ui.voice.channelId) { toast('Join a voice channel first.', '🔊'); return; }
  if (ui.voice.screen) { if (ui.voice.screenStream) ui.voice.screenStream.getTracks().forEach((t) => t.stop()); ui.voice.screenStream = null; ui.voice.screen = false; refreshVoiceViews(); return; }
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    ui.voice.screenStream = stream; ui.voice.screen = true;
    stream.getVideoTracks()[0].addEventListener('ended', () => { ui.voice.screen = false; ui.voice.screenStream = null; refreshVoiceViews(); });
  } catch { toast('Screen sharing was cancelled or is not available here.', '🖥️'); }
  refreshVoiceViews();
}
function refreshVoiceViews() { renderUserArea(); renderSidebar(); if (state.route.kind === 'voice') renderStage(); }

function toggleMute() {
  if (ui.voice.deaf) { ui.voice.deaf = false; ui.voice.muted = false; }
  else ui.voice.muted = !ui.voice.muted;
  playTone(ui.voice.muted ? 'leave' : 'join');
  refreshVoiceViews();
}
function toggleDeafen() {
  if (!ui.voice.deaf) { ui.voice.preMute = ui.voice.muted; ui.voice.deaf = true; ui.voice.muted = true; }
  else { ui.voice.deaf = false; ui.voice.muted = !!ui.voice.preMute; }
  playTone(ui.voice.deaf ? 'leave' : 'join');
  refreshVoiceViews();
}
