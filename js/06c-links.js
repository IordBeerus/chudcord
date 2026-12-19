'use strict';
/* ============================================================================
   Link previews.

   When a message contains a link (and has no embed of its own), ChudCord builds
   a Discord-style card from the page's Open Graph / Twitter tags:
   - static previews in LINK_PREVIEWS (js/04-views.js) always work offline,
   - otherwise GET <server>/api/preview?url=... (the server reads the page),
   - when no server is reachable, a direct fetch is tried (only works when the
     page allows cross-origin requests),
   - when nothing answers, a simple card with the site name and path is shown.

   Resolved previews are cached in localStorage ('chudcord-link-previews-v1')
   for 7 days (150 links at most). Previews are resolved at render time, so
   messages from other people in online mode get cards too.
   ========================================================================== */
const LINKPV_STORE = 'chudcord-link-previews-v1';
const LINKPV_TTL = 7 * 24 * 60 * 60 * 1000;
const LINKPV_MAX = 150;
const LINKPV_FAIL_MS = 5 * 60 * 1000;
const LINKPV_PALETTE = ['#5865f2', '#eb459e', '#23a55a', '#f0b232', '#f74c00', '#3b82f6', '#9b59b6', '#e91e63', '#00b8d9'];
let linkPvCache = null;
let linkPvNoProxy = false;
const linkPvPending = new Set();
const linkPvFailed = new Map();
let linkPvRenderQueued = false;

function linkPvCfgBase() {
  if (linkPvNoProxy) return '';
  const raw = window.CHUDCORD && typeof window.CHUDCORD.server === 'string' ? window.CHUDCORD.server.trim().replace(/\/+$/, '') : '';
  if (raw) return raw;
  return /^https?:$/.test(location.protocol) ? location.origin : '';
}
function linkPvSafeUrl(u) { return typeof u === 'string' && u.length <= 1000 && /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; }
function linkPvClean(s, n) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n); }
function linkPvHost(url) { try { return new URL(url).hostname.replace(/^www\./i, ''); } catch { return ''; } }
function linkPvColor(host) {
  let h = 7;
  for (const c of String(host || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return LINKPV_PALETTE[h % LINKPV_PALETTE.length];
}
function linkPvNorm(raw) {
  try { const u = new URL(raw); if (!/^https?:$/.test(u.protocol)) return ''; u.hash = ''; return u.href; } catch { return ''; }
}
function linkPvFirstUrl(text) {
  const scan = String(text || '').replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ');
  const m = scan.match(/https?:\/\/[^\s<>`"]+/);
  if (!m) return '';
  let u = m[0].split('||')[0];
  while (u.endsWith(')') && (u.match(/\(/g) || []).length < (u.match(/\)/g) || []).length) u = u.slice(0, -1);
  return u.replace(/[.,!?;:'"|*_~]+$/, '');
}
function linkPvSanitize(p, fallbackUrl) {
  if (!p || typeof p !== 'object') return null;
  const url = linkPvSafeUrl(p.url) || linkPvSafeUrl(fallbackUrl);
  if (!url) return null;
  const host = linkPvHost(url);
  return {
    url,
    provider: linkPvClean(p.provider, 80) || host,
    title: linkPvClean(p.title, 160) || host,
    desc: linkPvClean(p.desc, 320),
    image: linkPvSafeUrl(p.image),
    color: isHex(p.color) ? p.color : ''
  };
}
function linkPvLoad() {
  if (linkPvCache) return linkPvCache;
  linkPvCache = {};
  try {
    const raw = JSON.parse(localStorage.getItem(LINKPV_STORE) || 'null');
    if (raw && typeof raw === 'object') {
      for (const [k, v] of Object.entries(raw)) {
        const p = v && linkPvSanitize(v.p, k);
        if (p && Number.isFinite(v.t)) linkPvCache[k] = { p, t: v.t };
      }
    }
  } catch { linkPvCache = {}; }
  return linkPvCache;
}
function linkPvSave() {
  try {
    const top = Object.entries(linkPvCache || {}).sort((a, b) => b[1].t - a[1].t).slice(0, LINKPV_MAX);
    linkPvCache = Object.fromEntries(top);
    localStorage.setItem(LINKPV_STORE, JSON.stringify(linkPvCache));
  } catch { /* storage full or blocked: previews still work for this visit */ }
}
function linkPvToEmbed(p) {
  return { color: p.color || linkPvColor(linkPvHost(p.url)), provider: p.provider, title: p.title, url: p.url, desc: p.desc, image: p.image || '' };
}
function linkPvGeneric(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  const host = u.hostname.replace(/^www\./i, '');
  let path = '';
  try { path = decodeURIComponent(u.pathname + u.search).replace(/\/+$/, ''); } catch { path = u.pathname; }
  return { color: linkPvColor(host), provider: host, title: host, url, desc: host + path, image: '' };
}
function linkPvBlockedHost(host) {
  const h = String(host || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || /\.(localhost|local|internal|home\.arpa)$/.test(h)) return true;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h)) return true;
  if (h === '::1' || h === '::' || /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(h) || h.startsWith('::ffff:')) return true;
  return false;
}
function linkPvParseHtml(html, baseUrl) {
  let doc;
  try { doc = new DOMParser().parseFromString(String(html), 'text/html'); } catch { return null; }
  if (!doc) return null;
  const meta = (sel) => { const el = doc.querySelector(sel); const c = el && el.getAttribute('content'); return c ? c.trim() : ''; };
  const first = (...sels) => { for (const s of sels) { const v = meta(s); if (v) return v; } return ''; };
  const abs = (v) => { if (!v) return ''; try { const u = new URL(v, baseUrl); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
  let title = first('meta[property="og:title"]', 'meta[name="og:title"]', 'meta[name="twitter:title"]');
  if (!title) { const t = doc.querySelector('title'); title = t && t.textContent ? t.textContent.trim() : ''; }
  const desc = first('meta[property="og:description"]', 'meta[name="og:description"]', 'meta[name="twitter:description"]', 'meta[name="description"]');
  const image = abs(first('meta[property="og:image:secure_url"]', 'meta[property="og:image"]', 'meta[name="og:image"]', 'meta[name="twitter:image"]', 'meta[name="twitter:image:src"]'));
  const provider = first('meta[property="og:site_name"]', 'meta[name="og:site_name"]', 'meta[name="application-name"]');
  let color = first('meta[name="theme-color"]');
  if (!/^#[0-9a-f]{6}$/i.test(color)) color = '';
  if (!title && !desc && !image && !provider) return null;
  return linkPvSanitize({ url: baseUrl, title, desc, image, provider, color }, baseUrl);
}
async function linkPvFetchServer(url) {
  const base = linkPvCfgBase();
  if (!base) return { p: null, final: false };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 9000);
  let r;
  try {
    r = await fetch(base + '/api/preview?url=' + encodeURIComponent(url), { signal: ctl.signal, cache: 'no-store' });
  } catch { return { p: null, final: false }; }
  finally { clearTimeout(timer); }
  if (r.status === 404 || r.status === 405 || r.status === 501) { linkPvNoProxy = true; return { p: null, final: false }; }
  if (!r.ok) return { p: null, final: true };
  let j;
  try { j = await r.json(); } catch { return { p: null, final: true }; }
  const p = j && j.ok ? linkPvSanitize(j.preview, url) : null;
  return { p, final: true };
}
async function linkPvFetchDirect(url) {
  const host = linkPvHost(url);
  if (!host || linkPvBlockedHost(host)) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { Accept: 'text/html,application/xhtml+xml' } });
    if (!r.ok) return null;
    const ct = (r.headers.get('content-type') || '').toLowerCase();
    if (ct && !ct.includes('html')) return null;
    const html = String(await r.text()).slice(0, 400000);
    return linkPvParseHtml(html, r.url || url);
  } catch { return null; }
  finally { clearTimeout(timer); }
}
function linkPvQueueRender() {
  if (linkPvRenderQueued) return;
  linkPvRenderQueued = true;
  setTimeout(() => {
    linkPvRenderQueued = false;
    if ($('msgs')) renderMessages();
  }, 0);
}
function linkPvFetch(url) {
  const cache = linkPvLoad();
  if (linkPvPending.has(url) || linkPvPending.size > 8) return;
  const hit = cache[url];
  if (hit && Date.now() - hit.t < LINKPV_TTL) return;
  linkPvPending.add(url);
  (async () => {
    const s = await linkPvFetchServer(url);
    let p = s.p;
    if (!p && !s.final) p = await linkPvFetchDirect(url);
    linkPvPending.delete(url);
    if (p) {
      /* Write to the current cache object: linkPvSave() may have replaced it
         while this lookup was in flight. */
      linkPvLoad()[url] = { p, t: Date.now() };
      linkPvFailed.delete(url);
      linkPvSave();
    } else {
      linkPvFailed.set(url, Date.now());
      if (linkPvFailed.size > 100) linkPvFailed.clear();
    }
    if (p) linkPvQueueRender();
  })();
}
/* Called by msgHtml (js/04-views.js) for the first link in a message. Returns an
   embed object right away (built-in, cached or simple fallback) and starts the
   network lookup in the background when needed. */
function linkPreviewEmbed(rawUrl) {
  const url = linkPvNorm(rawUrl);
  if (!url) return null;
  let host = '';
  try { host = new URL(url).hostname; } catch { return null; }
  if (linkPvBlockedHost(host)) return null;
  const st = LINK_PREVIEWS[host] || LINK_PREVIEWS[host.replace(/^www\./i, '')];
  if (st) return { color: st.color, provider: st.provider, title: st.title, url, desc: st.desc, thumb: st.thumb, hero: st.hero };
  const cache = linkPvLoad();
  const hit = cache[url];
  if (hit && Date.now() - hit.t < LINKPV_TTL) return linkPvToEmbed(hit.p);
  const failedAt = linkPvFailed.get(url);
  if (failedAt === undefined || Date.now() - failedAt > LINKPV_FAIL_MS) linkPvFetch(url);
  const g = linkPvGeneric(url);
  return g ? linkPvToEmbed(g) : null;
}
