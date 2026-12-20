'use strict';
/* ============================================================================
   GIF search and favorites.

   Giphy is the live provider and Klipy is a second provider. Tenor is kept
   only as an optional old fallback (Google closed the public Tenor API on
   June 30, 2026). The offline library is used last, when no GIF source answers.
   Live GIFs need one of these:
   - the ChudCord server running with GIPHY_KEY (and/or an old TENOR_KEY) set;
     the server's /api/gif tries Tenor only when TENOR_KEY is set, then Giphy, or
   - keys in js/config.js: window.CHUDCORD = { tenorKey: '...', giphyKey: '...', klipyKey: '...' }.
   Klipy asks that API requests come from the end-user browser, so Klipy is
   called directly from the page and is not part of the server proxy.

   Favorites are stored in state.gifFavs as { id, source, label, emo, h, url, prev }.
   ========================================================================== */
const GIF_LIMIT = 24;
const GIF_TTL = 10 * 60 * 1000;
const GIF_CACHE = new Map();
const gifNet = { reqId: 0, noProxy: false };

function gifCfg(key) { return window.CHUDCORD && typeof window.CHUDCORD[key] === 'string' ? window.CHUDCORD[key].trim() : ''; }
function gifProxyBase() {
  if (gifNet.noProxy) return '';
  const s = gifCfg('server').replace(/\/+$/, '');
  if (s) return s;
  return /^https?:$/.test(location.protocol) ? location.origin : '';
}
function gifId(g) { return g && g.id ? String(g.id) : 'off:' + String((g && g.label) || ''); }
function gifIsRemote(g) { return !!g && (g.source === 'tenor' || g.source === 'giphy' || g.source === 'klipy') && !!safeGifUrl(g.url); }
function gifSourceName(src) { return src === 'tenor' ? 'Tenor' : src === 'giphy' ? 'Giphy' : src === 'klipy' ? 'Klipy' : 'offline library'; }
function gifSourceHome(src) { return src === 'tenor' ? 'https://tenor.com/' : src === 'giphy' ? 'https://giphy.com/' : src === 'klipy' ? 'https://klipy.com/' : ''; }
function gifPrefixId(src, raw) { return (src + ':' + String(raw || '').replace(new RegExp('^' + src + ':'), '')).slice(0, 160); }

function gifCleanRemote(x, src) {
  if (!x || typeof x !== 'object') return null;
  const url = safeGifUrl(x.url);
  if (!url) return null;
  const prev = safeGifUrl(x.prev) || url;
  const label = String(x.label || 'GIF').replace(/\s+/g, ' ').trim().slice(0, 100) || 'GIF';
  return { id: gifPrefixId(src, x.id || url), source: src, label, emo: '', h: 0, url, prev, w: Math.max(0, Math.round(+x.w || 0)), ht: Math.max(0, Math.round(+x.ht || 0)) };
}

async function gifJson(url, ms = 8000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

/* 1. ChudCord server proxy: the server tries Tenor, then Giphy (keys stay on the server) */
async function gifFromProxy(q, trending) {
  const base = gifProxyBase();
  if (!base) throw new Error('no server');
  const p = new URLSearchParams(trending ? { trending: '1' } : { q });
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 9500);
  let r;
  try { r = await fetch(base + '/api/gif?' + p.toString(), { signal: ctl.signal, cache: 'no-store' }); }
  finally { clearTimeout(timer); }
  if (!r.ok) {
    if ([404, 405, 501].includes(r.status)) gifNet.noProxy = true;
    let serverMsg = '';
    try { const ej = await r.json(); if (ej && typeof ej.error === 'string') serverMsg = ej.error.slice(0, 200); } catch (e) { /* not JSON */ }
    const err = new Error('HTTP ' + r.status);
    err.serverMsg = serverMsg;
    throw err;
  }
  const j = await r.json();
  if (!j || (j.source !== 'tenor' && j.source !== 'giphy') || !Array.isArray(j.results)) throw new Error('no results');
  const src = j.source;
  const list = j.results.map((x) => gifCleanRemote(x, src)).filter(Boolean);
  if (!list.length) throw new Error('no results');
  const note = typeof j.note === 'string' ? j.note.slice(0, 160) : '';
  return { source: src, list, note };
}

/* 2. Tenor API v2 directly from the browser (needs CHUDCORD.tenorKey) */
async function gifFromTenor(q, trending) {
  const key = gifCfg('tenorKey');
  if (!key) throw new Error('no Tenor key');
  const p = new URLSearchParams({ key, client_key: 'chudcord_web', limit: String(GIF_LIMIT), media_filter: 'tinygif,gif', contentfilter: 'high', locale: 'en_US' });
  if (!trending) p.set('q', q);
  const j = await gifJson('https://tenor.googleapis.com/v2/' + (trending ? 'featured' : 'search') + '?' + p.toString());
  const list = (Array.isArray(j.results) ? j.results : []).map((it) => {
    const mf = it.media_formats || {};
    const full = mf.gif || mf.mediumgif || mf.tinygif || {};
    const tiny = mf.tinygif || full;
    return gifCleanRemote({ id: it.id, label: it.content_description || it.title || 'GIF', url: full.url, prev: tiny.url, w: full.dims && full.dims[0], ht: full.dims && full.dims[1] }, 'tenor');
  }).filter(Boolean);
  if (!list.length) throw new Error('no results');
  return { source: 'tenor', list, note: '' };
}

/* 3. Giphy API directly from the browser (needs CHUDCORD.giphyKey) */
async function gifFromGiphy(q, trending) {
  const key = gifCfg('giphyKey');
  if (!key) throw new Error('no Giphy key');
  const p = new URLSearchParams({ api_key: key, limit: String(GIF_LIMIT), rating: 'pg-13', lang: 'en' });
  if (!trending) p.set('q', q);
  const j = await gifJson('https://api.giphy.com/v1/gifs/' + (trending ? 'trending' : 'search') + '?' + p.toString());
  const list = (Array.isArray(j.data) ? j.data : []).map((it) => {
    const im = it.images || {};
    const full = im.fixed_height || im.downsized || im.original || {};
    const small = im.fixed_height_small || im.downsized_small || im.fixed_height_downsampled || im.fixed_height || im.downsized || {};
    return gifCleanRemote({ id: it.id, label: it.title || it.slug || 'GIF', url: full.url, prev: small.url, w: full.width, ht: full.height }, 'giphy');
  }).filter(Boolean);
  if (!list.length) throw new Error('no results');
  return { source: 'giphy', list, note: '' };
}

/* 4. Klipy API directly from the browser (needs CHUDCORD.klipyKey) */
async function gifFromKlipy(q, trending) {
  const key = gifCfg('klipyKey');
  if (!key) throw new Error('no Klipy key');
  const p = new URLSearchParams({ page: '1', per_page: String(GIF_LIMIT), content_filter: 'high', format_filter: 'gif,webp' });
  if (!trending) p.set('q', q);
  const j = await gifJson('https://api.klipy.com/api/v1/' + encodeURIComponent(key) + '/gifs/' + (trending ? 'trending' : 'search') + '?' + p.toString());
  const arr = j && j.data && Array.isArray(j.data.data) ? j.data.data : [];
  const one = (size, pref) => {
    if (!size || typeof size !== 'object') return {};
    const order = pref === 'webp' ? [size.webp, size.gif] : [size.gif, size.webp];
    for (const f of order) if (f && typeof f.url === 'string') return f;
    return {};
  };
  const list = arr.map((it) => {
    const f = it && it.file && typeof it.file === 'object' ? it.file : {};
    const full = one(f.md || f.hd || f.sm || f.xs, 'gif');
    const small = one(f.sm || f.xs || f.md || f.hd, 'webp');
    return gifCleanRemote({ id: it.id || it.slug, label: it.title || it.slug || 'GIF', url: full.url, prev: small.url, w: full.width, ht: full.height }, 'klipy');
  }).filter(Boolean);
  if (!list.length) throw new Error('no results');
  return { source: 'klipy', list, note: '' };
}

function gifFetch(q, trending) {
  const qq = String(q || '').trim();
  const key = trending ? 'trend' : 'q:' + qq.toLowerCase();
  const hit = GIF_CACHE.get(key);
  if (hit && Date.now() - hit.ts < GIF_TTL) return Promise.resolve(hit);
  const store = (source, list, note) => {
    if (GIF_CACHE.size > 40) GIF_CACHE.clear();
    const out = { ts: Date.now(), source, list, note: note || '' };
    GIF_CACHE.set(key, out);
    return out;
  };
  return (async () => {
    const hadProxy = !!gifProxyBase(), hadTenor = !!gifCfg('tenorKey'), hadGiphy = !!gifCfg('giphyKey'), hadKlipy = !!gifCfg('klipyKey');
    let proxyMsg = '';
    /* Server proxy first. With no Tenor key set, Tenor is skipped at once. */
    try {
      const r = await gifFromProxy(qq, trending);
      const note = r.note || (r.source === 'giphy' ? 'Tenor did not answer, so these come from Giphy.' : '');
      return store(r.source, r.list, note);
    } catch (e) { if (e && e.serverMsg) proxyMsg = e.serverMsg; }
    try { const r = await gifFromTenor(qq, trending); return store('tenor', r.list, ''); }
    catch (e) { /* fall back to Giphy */ }
    try {
      const r = await gifFromGiphy(qq, trending);
      return store('giphy', r.list, hadTenor ? 'Tenor did not answer, so these come from Giphy.' : '');
    } catch (e) { /* fall back to Klipy */ }
    try {
      const r = await gifFromKlipy(qq, trending);
      const note = hadTenor && !hadGiphy ? 'Tenor did not answer, so these come from Klipy.' : hadGiphy ? 'Giphy did not answer, so these come from Klipy.' : '';
      return store('klipy', r.list, note);
    } catch (e) { /* fall back to the offline library */ }
    const list = trending ? gifResults('').filter((_, i) => i % 6 === 0) : gifResults(qq);
    const note = proxyMsg || (hadProxy || hadTenor || hadGiphy || hadKlipy
      ? 'Tenor, Giphy and Klipy could not be reached, so this is the offline library.'
      : 'No Tenor, Giphy or Klipy key is set, so this is the offline library. Add tenorKey, giphyKey or klipyKey in js/config.js, or run the ChudCord server with TENOR_KEY and GIPHY_KEY.');
    return { ts: 0, source: 'offline', list, note };
  })();
}

function gifSourceHtml(source, note) {
  const home = gifSourceHome(source);
  const name = gifSourceName(source);
  const label = home ? `<a href="${home}" target="_blank" rel="noopener noreferrer">${name}</a>` : name;
  return `<div class="gif-src"><span>Fetched from ${label}</span>${note ? `<small>${esc(note)}</small>` : ''}</div>`;
}

function gifSendObj(g) {
  if (gifIsRemote(g)) return { label: g.label || 'GIF', emo: '', h: 0, source: g.source, url: g.url, prev: g.prev || g.url, w: g.w || 0, ht: g.ht || 0 };
  return { label: g.label, emo: g.emo || '🎞️', h: Number(g.h) || 0 };
}
function gifFavObj(g) {
  if (gifIsRemote(g)) return Object.assign({ id: gifId(g), source: g.source }, gifSendObj(g));
  return { id: gifId(g), source: 'offline', label: g.label, emo: g.emo || '🎞️', h: Number(g.h) || 0 };
}
function isGifFav(g) { const id = gifId(g); return state.gifFavs.some((f) => gifId(f) === id); }
function toggleGifFav(g) {
  const id = gifId(g);
  const i = state.gifFavs.findIndex((f) => gifId(f) === id);
  if (i >= 0) { state.gifFavs.splice(i, 1); save(); toast('Removed from Favorites', '☆'); return false; }
  state.gifFavs.unshift(gifFavObj(g));
  if (state.gifFavs.length > 100) state.gifFavs.length = 100;
  save(); toast('Saved to Favorites', '★'); return true;
}
function findGifById(id) {
  if (pk && pk.gifs && Array.isArray(pk.gifs.list)) { const g = pk.gifs.list.find((x) => gifId(x) === id); if (g) return g; }
  const f = state.gifFavs.find((x) => gifId(x) === id);
  if (f) return f;
  return gifResults('').find((x) => gifId(x) === id) || null;
}

function gifTileHtml(g) {
  const id = gifId(g);
  const starred = isGifFav(g);
  const label = g.label || 'GIF';
  const star = `<button type="button" class="gif-star${starred ? ' on' : ''}" data-giffav="${esc(id)}" data-tip="${starred ? 'Remove from Favorites' : 'Add to Favorites'}" aria-label="${starred ? 'Remove from Favorites' : 'Add to Favorites'}" aria-pressed="${starred}">${starred ? '★' : '☆'}</button>`;
  const art = gifIsRemote(g)
    ? `<img class="gif-pic" src="${esc(g.prev || g.url)}" alt="${esc(label)}" loading="lazy" referrerpolicy="no-referrer"><span class="g-badge">GIF</span>`
    : `<div class="gif sm" style="--h:${Number(g.h) || 0}"><span class="g-badge">GIF</span><span><span class="g-emo emoji">${esc(g.emo || '🎞️')}</span>${esc(label)}</span></div>`;
  return `<div class="gif-cat gif-item" data-gif="${esc(JSON.stringify(gifSendObj(g)))}" data-tip="${esc(label)}${starred ? ' · Favorited' : ''}" data-tip-pos="top">${art}${star}</div>`;
}

/* Starts the search for the current GIF category or query and redraws when it lands */
function startGifSearch() {
  if (!pk || pk.tab !== 'gif' || pk.gifCat === '__fav') return;
  const trending = pk.gifCat === '__trend';
  const term = trending ? '' : (pk.gifCat || pk.query.trim());
  if (!term && !trending) return;
  const key = trending ? 'trend' : 'q:' + term.toLowerCase();
  const req = ++gifNet.reqId;
  gifFetch(term, trending).then((res) => {
    if (!pk || req !== gifNet.reqId || pk.tab !== 'gif' || pk.gifCat === '__fav') return;
    const curTrend = pk.gifCat === '__trend';
    const curKey = curTrend ? 'trend' : 'q:' + String(pk.gifCat || pk.query.trim()).toLowerCase();
    if (curKey !== key) return;
    pk.gifs = { key, loading: false, source: res.source, list: res.list, note: res.note || '' };
    drawPickerBody();
  });
}
