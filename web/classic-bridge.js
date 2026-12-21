/* Static asset data and tiny browser helpers for the WASM Classic app.
   Feature logic, state and rendering all live in the Rust/WASM binary. */
(function () {
  // No demo people: offline mode starts with only you. Any new name added with
  // Add Friend becomes a local demo user (online mode uses server users).

  const byName = {};
  for (const [k, v] of EMOJI_BY_NAME.entries()) byName[k] = v;
  const byChar = {};
  for (const [k, v] of EMOJI_BY_CHAR.entries()) byChar[k] = v;

  window.CC_DATA = {
    CFG: window.CHUDCORD || {},
    BADGES, BADGE_CATS, DECO_ASSETS, NAMEPLATE_ASSETS, FRAME_ASSETS, PROFILE_EFFECT_ASSETS,
    ACCOUNT_AGE_TIERS, STREAMING_TIERS, GAME_VARIETY_TIERS, NITRO_TIERS, NITRO_STARTER_ICON, BOOSTER_TIERS,
    CHANGELOG, APP_VERSION, NEWS_SEEN_KEY, THEMES, GRADIENTS, BASE_THEMES, ACCENTS, PLUGINS, ROLES, USERS,
    EMOJI_CATS, EMOJIS, EMOJI_BY_NAME: byName, EMOJI_BY_CHAR: byChar, DEFAULT_FREQ, TONES, TONEABLE: Object.assign({}, TONEABLE),
    EMOTICONS, GIF_CATS, STICKERS, DEFAULT_CONFIG, NAME_FONTS, NAME_EFFECTS, DECORATIONS, NAMEPLATES, FRAMES,
    PROFILE_EFFECTS, ICONS: I, LOGO_SVG, LINK_PREVIEWS: typeof LINK_PREVIEWS !== 'undefined' ? LINK_PREVIEWS : {}
  };

  // Play effect previews on hover in the Studio and Shop tiles (old app did this).
  document.addEventListener('pointerover', function (ev) {
    const v = ev.target && ev.target.closest ? ev.target.closest('video.pfx-video[data-pfx]') : null;
    if (!v) return;
    const a = typeof PROFILE_EFFECT_ASSETS !== 'undefined' && PROFILE_EFFECT_ASSETS[v.getAttribute('data-pfx')];
    if (!a || !a.src) return;
    if (!v.getAttribute('src')) v.setAttribute('src', a.src);
    const p = v.play();
    if (p && p.catch) p.catch(function () {});
  });
  document.addEventListener('pointerout', function (ev) {
    const v = ev.target && ev.target.closest ? ev.target.closest('video.pfx-video[data-pfx]') : null;
    if (v && !(ev.relatedTarget && v.contains(ev.relatedTarget))) {
      try { v.pause(); } catch (e) { /* ignore */ }
    }
  });

  window.ccCopy = function (text) {
    const s = String(text);
    const fallback = function () {
      try {
        const ta = document.createElement('textarea');
        ta.value = s;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (e) { /* ignore */ }
        ta.remove();
      } catch (e) { /* ignore */ }
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(s).catch(fallback);
      } else {
        fallback();
      }
    } catch (e) { fallback(); }
  };
  window.ccDownload = function (name, text) {
    try {
      const a = document.createElement('a');
      const url = URL.createObjectURL(new Blob([String(text)], { type: 'application/json' }));
      a.href = url;
      a.download = name;
      // Keep the synthetic click away from the app's delegated handlers.
      a.addEventListener('click', function (ev) { ev.stopPropagation(); });
      document.body.appendChild(a);
      setTimeout(function () { try { a.click(); } catch (e) {} a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); }, 0);
    } catch (e) { /* ignore */ }
  };
  // ----- Voice call media: microphone, screen share and Go Live (browser plumbing only) -----
  // muted is the desired state: it applies even before the microphone grant arrives.
  const call = { mic: null, screen: null, deaf: false, muted: false, wantMic: false, wantScreen: false, screenAsk: false, micAsk: false };
  function callCb(obj) {
    // Always answer on a later tick: the Rust side holds its state lock while it calls these helpers.
    const text = JSON.stringify(obj);
    setTimeout(function () { try { if (window.ccVoiceCb) window.ccVoiceCb(text); } catch (e) { /* ignore */ } }, 0);
  }
  function callErr(prefix, err) {
    const name = err && err.name ? String(err.name) : '';
    if (prefix === 'mic') {
      if (name === 'NotAllowedError' || name === 'SecurityError') return 'Microphone access was blocked. You are muted.';
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'No microphone was found. You are muted.';
      return 'The microphone could not be started. You are muted.';
    }
    if (name === 'NotAllowedError' || name === 'AbortError' || name === 'SecurityError') return 'Screen share was cancelled or blocked.';
    if (name === 'NotFoundError') return 'No screen was found to share.';
    return 'Screen share could not start.';
  }
  function callApplyMic() {
    try { if (call.mic) call.mic.getAudioTracks().forEach(function (t) { t.enabled = !call.muted; }); } catch (e) { /* ignore */ }
  }
  window.ccCallJoin = async function (muted, deaf) {
    call.deaf = !!deaf;
    call.muted = !!muted;
    if (call.mic) {
      callApplyMic();
      callCb({ type: 'call-mic-ok' });
      return;
    }
    call.wantMic = true;
    if (call.micAsk) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      callCb({ type: 'call-mic-error', msg: 'This browser has no microphone access. You are muted.' });
      return;
    }
    call.micAsk = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      call.micAsk = false;
      if (!call.wantMic) { stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { /* ignore */ } }); return; }
      call.mic = stream;
      callApplyMic();
      callCb({ type: 'call-mic-ok' });
    } catch (e) {
      call.micAsk = false;
      if (call.wantMic) callCb({ type: 'call-mic-error', msg: callErr('mic', e) });
    }
  };
  window.ccCallMute = function (muted) { call.muted = !!muted; callApplyMic(); };
  window.ccCallDeaf = function (on) { call.deaf = !!on; };
  function callDropScreen() {
    if (call.screen) {
      call.screen.getTracks().forEach(function (t) { t.onended = null; try { t.stop(); } catch (e) { /* ignore */ } });
      call.screen = null;
    }
  }
  function callAttach() {
    document.querySelectorAll('video.call-video').forEach(function (v) {
      if (call.screen) {
        if (v.srcObject !== call.screen) v.srcObject = call.screen;
        const p = v.play(); if (p && p.catch) p.catch(function () {});
      } else if (v.srcObject) {
        v.srcObject = null;
      }
    });
  }
  window.ccCallSync = function () { try { callAttach(); } catch (e) { /* ignore */ } };
  window.ccCallScreen = async function (on) {
    if (!on) {
      call.wantScreen = false;
      call.screenAsk = false;
      callDropScreen();
      callAttach();
      return;
    }
    if (call.screen) { callCb({ type: 'screen-started' }); return; }
    if (call.screenAsk) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      callCb({ type: 'screen-error', msg: 'This browser cannot share a screen.' });
      return;
    }
    call.screenAsk = true;
    call.wantScreen = true;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      call.screenAsk = false;
      if (!call.wantScreen) { stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { /* ignore */ } }); return; }
      call.screen = stream;
      const vt = stream.getVideoTracks()[0];
      if (vt) vt.onended = function () {
        // The user used the browser's own "Stop sharing" control.
        callDropScreen();
        call.wantScreen = false;
        callAttach();
        callCb({ type: 'screen-ended' });
      };
      callCb({ type: 'screen-started' });
    } catch (e) {
      call.screenAsk = false;
      if (call.wantScreen) callCb({ type: 'screen-error', msg: callErr('screen', e) });
    }
  };
  window.ccCallLeave = function () {
    call.wantMic = false;
    call.wantScreen = false;
    call.screenAsk = false;
    call.micAsk = false;
    call.deaf = false;
    call.muted = false;
    try { if (call.mic) call.mic.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { /* ignore */ } }); } catch (e) { /* ignore */ }
    call.mic = null;
    try { callDropScreen(); } catch (e) { /* ignore */ }
    try { callAttach(); } catch (e) { /* ignore */ }
  };

  let ac = null;
  window.ccTone = function (kind) {
    if (call.deaf) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const freqs = {
        ping: [880], ding: [660, 880], join: [520, 660, 820], leave: [660, 440], crab: [220, 330, 260],
        drum: [120, 90], fanfare: [440, 550, 660, 880], boom: [160, 80], sad: [440, 330, 220]
      }[kind] || [880];
      let t = ac.currentTime;
      for (const f of freqs) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.18);
        t += 0.13;
      }
    } catch (e) { /* audio blocked */ }
  };
  const BANNER_W = 680, BANNER_H = 210, BANNER_IMG_MAX = 290000, BANNER_GIF_MAX = 2000000, BANNER_FILL = '#5865f2';
  function ccBannerCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';
    x.fillStyle = BANNER_FILL;
    x.fillRect(0, 0, w, h);
    return c;
  }
  function ccBannerResize(img) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (iw < BANNER_W || ih < BANNER_H) return 'too-small';
    let cw = iw, ch = Math.round(iw * BANNER_H / BANNER_W);
    if (ch > ih) { ch = ih; cw = Math.round(ih * BANNER_W / BANNER_H); }
    const sx = Math.round((iw - cw) / 2), sy = Math.round((ih - ch) / 2);
    let src = img, ssx = sx, ssy = sy, ssw = cw, ssh = ch;
    // Very large uploads go through a half-size copy first so fine detail does not alias.
    if (cw > BANNER_W * 2) {
      const mid = ccBannerCanvas(BANNER_W * 2, BANNER_H * 2);
      mid.getContext('2d').drawImage(img, sx, sy, cw, ch, 0, 0, mid.width, mid.height);
      src = mid; ssx = 0; ssy = 0; ssw = mid.width; ssh = mid.height;
    }
    const canvas = ccBannerCanvas(BANNER_W, BANNER_H);
    canvas.getContext('2d').drawImage(src, ssx, ssy, ssw, ssh, 0, 0, BANNER_W, BANNER_H);
    const tryUrl = function (c, type, q) {
      let u = '';
      try { u = c.toDataURL(type, q); } catch (e) { return ''; }
      return u.startsWith('data:' + type + ';') ? u : '';
    };
    const tries = [['image/webp', 0.9], ['image/jpeg', 0.86], ['image/webp', 0.78], ['image/jpeg', 0.72], ['image/jpeg', 0.6]];
    for (const t of tries) {
      const u = tryUrl(canvas, t[0], t[1]);
      if (u && u.length <= BANNER_IMG_MAX) return u;
    }
    // Very noisy pictures: try a half-size JPEG, and refuse if it still does not fit.
    const small = ccBannerCanvas(BANNER_W / 2, BANNER_H / 2);
    small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
    const tiny = tryUrl(small, 'image/jpeg', 0.72);
    return tiny && tiny.length <= BANNER_IMG_MAX ? tiny : '';
  }
  function ccPrepAvatar(f, cb) {
    if (!f.type || !f.type.startsWith('image/') || f.type === 'image/svg+xml') { cb({ error: 'Pick an image file (PNG, JPG, WebP, GIF, BMP or AVIF).' }); return; }
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      try {
        const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
        const s = Math.min(iw, ih);
        if (!s) { URL.revokeObjectURL(url); cb({ error: 'Could not read that image.' }); return; }
        const c = document.createElement('canvas'); c.width = c.height = 128;
        c.getContext('2d').drawImage(img, (iw - s) / 2, (ih - s) / 2, s, s, 0, 0, 128, 128);
        const data = c.toDataURL('image/png');
        URL.revokeObjectURL(url);
        if (!data || data.length > 300000) { cb({ error: 'Could not prepare that avatar image.' }); return; }
        cb({ name: f.name, size: data.length, type: 'image/png', url: data, count: 1 });
      } catch (e) { URL.revokeObjectURL(url); cb({ error: 'Could not read that image.' }); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); cb({ error: 'Could not read that image.' }); };
    img.src = url;
  }
  function ccPrepBanner(f, cb) {
    const isGif = f.type === 'image/gif' || String(f.name || '').toLowerCase().endsWith('.gif');
    if (f.type === 'image/svg+xml' || (f.type && !f.type.startsWith('image/') && !isGif)) { cb({ error: 'Pick an image file (PNG, JPG, WebP, GIF, BMP or AVIF).' }); return; }
    if (f.size > 20 * 1024 * 1024) { cb({ error: 'That image is over 20 MB. Pick a smaller file.' }); return; }
    if (isGif) {
      const r = new FileReader();
      r.onload = () => {
        let data = typeof r.result === 'string' ? r.result : '';
        const comma = data.indexOf(',');
        if (data.startsWith('data:') && comma > 0) data = 'data:image/gif;base64,' + data.slice(comma + 1);
        if (!data.startsWith('data:image/gif;base64,')) { cb({ error: 'Could not read that GIF.' }); return; }
        const b64 = data.slice(22);
        let sig = '';
        try { sig = atob(b64.slice(0, 8)); } catch (e) { /* ignore */ }
        if (sig !== 'GIF87a' && sig !== 'GIF89a') { cb({ error: 'That file is not a real GIF image.' }); return; }
        if (data.length > BANNER_GIF_MAX) { cb({ error: 'That GIF is too big for a banner. Use one up to 1.5 MB.' }); return; }
        cb({ name: f.name, size: data.length, type: 'image/gif', url: data, count: 1 });
      };
      r.onerror = () => cb({ error: 'Could not read that GIF.' });
      r.readAsDataURL(f);
      return;
    }
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      try {
        const data = ccBannerResize(img);
        URL.revokeObjectURL(url);
        if (data === 'too-small') { cb({ error: 'That image is too small. Use one at least 680 \u00d7 210 (wider is fine) so the banner stays sharp.' }); return; }
        if (!data) { cb({ error: 'Could not prepare that image. Try a smaller or simpler picture.' }); return; }
        const semi = data.indexOf(';');
        cb({ name: f.name, size: data.length, type: semi > 5 ? data.slice(5, semi) : 'image/png', url: data, count: 1 });
      } catch (e) { URL.revokeObjectURL(url); cb({ error: 'Could not prepare that image. Try a smaller or simpler picture.' }); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); cb({ error: 'Could not read that image.' }); };
    img.src = url;
  }
  window.ccReadFile = function (inputId, maxBytes, cb) {
    try {
      const input = document.getElementById(inputId);
      input.value = '';
      // Keep the synthetic click away from the app's delegated root handler.
      input.onclick = function (ev) { ev.stopPropagation(); };
      input.onchange = () => {
        const f = input.files && input.files[0];
        if (!f) return;
        if (inputId === 'avatarInput') { ccPrepAvatar(f, cb); return; }
        if (inputId === 'bannerInput') { ccPrepBanner(f, cb); return; }
        if (f.size > maxBytes) { cb({ error: `File is too large (${Math.round(f.size / 1024)} KB).` }); return; }
        const r = new FileReader();
        r.onload = () => cb({ name: f.name, size: f.size, type: f.type || '', url: String(r.result || ''), count: input.files.length });
        r.onerror = () => cb({ error: 'Could not read that file.' });
        r.readAsDataURL(f);
      };
      input.click();
    } catch (e) { cb({ error: 'Could not open the file picker.' }); }
  };
  window.ccReadText = function (inputId, maxBytes, cb) {
    try {
      const input = document.getElementById(inputId);
      input.value = '';
      input.onclick = function (ev) { ev.stopPropagation(); };
      input.onchange = () => {
        const f = input.files && input.files[0];
        if (!f) return;
        const limit = maxBytes || 8 * 1024 * 1024;
        if (f.size > limit) { cb({ error: `File is too large (${Math.round(f.size / 1024)} KB).` }); return; }
        const r = new FileReader();
        r.onload = () => cb({ name: f.name, size: f.size, text: String(r.result || '') });
        r.onerror = () => cb({ error: 'Could not read that file.' });
        r.readAsText(f);
      };
      input.click();
    } catch (e) { cb({ error: 'Could not open the file picker.' }); }
  };
  window.ccFetchGifs = async function (query, trending) {
    // Network plumbing only: tries the ChudCord server proxy, then Giphy. The
    // Rust app falls back to its offline GIF library when this returns nothing.
    const finish = (source, list) => { try { if (window.ccGifCb) window.ccGifCb(JSON.stringify({ source, list: list || [] })); } catch (e) { /* ignore */ } };
    const cfg = window.CHUDCORD || {};
    const q = String(query || '').trim();
    const qs = trending ? 'trending=1' : 'q=' + encodeURIComponent(q);
    const bases = [];
    if (cfg.server) bases.push(String(cfg.server).replace(/\/+$/, ''));
    if (/^https?:/.test(location.origin)) bases.push(location.origin);
    const getJson = async (url) => {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 2800);
      try {
        const res = await fetch(url, { signal: ctl.signal });
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('json')) return null;
        return await res.json();
      } catch (e) { return null; }
      finally { clearTimeout(timer); }
    };
    const norm = (list) => list.map((g, i) => ({
      id: String(g.id || ('gif' + i)), source: g.source || 'giphy', label: String(g.label || g.title || q || 'GIF').slice(0, 80),
      url: g.url, prev: g.prev || g.url, w: g.w || 0, ht: g.ht || 0
    })).filter((g) => /^https:\/\//.test(g.url || ''));
    for (const base of bases) {
      const data = await getJson(base + '/api/gif?' + qs);
      if (data && Array.isArray(data.list) && data.list.length) { finish(data.source || 'giphy', norm(data.list)); return; }
    }
    const key = String(cfg.giphyKey || '').trim();
    if (key) {
      const url = 'https://api.giphy.com/v1/gifs/' + (trending || !q ? 'trending?api_key=' + encodeURIComponent(key) + '&limit=24&rating=pg-13' : 'search?api_key=' + encodeURIComponent(key) + '&limit=24&rating=pg-13&q=' + encodeURIComponent(q));
      const data = await getJson(url);
      if (data && Array.isArray(data.data) && data.data.length) {
        const list = data.data.map((g) => {
          const im = g.images || {};
          const fixed = im.fixed_height || im.downsized || im.original || {};
          const orig = im.original || fixed;
          return { id: g.id, source: 'giphy', label: g.title || q || 'GIF', url: fixed.url || orig.url, prev: (im.fixed_height_small || fixed).url, w: Number(orig.width) || 0, ht: Number(orig.height) || 0 };
        });
        finish('giphy', norm(list));
        return;
      }
    }
    finish('offline', []);
  };
  window.ccReadUploads = function (cb, maxBytes) {
    // Reads every selected file from #fileInput, then calls back once with a JSON string.
    try {
      const input = document.getElementById('fileInput');
      input.value = '';
      // Keep the synthetic click away from the app's delegated root handler.
      input.onclick = function (ev) { ev.stopPropagation(); };
      input.onchange = () => {
        const files = Array.from(input.files || []);
        if (!files.length) return;
        const out = [];
        let left = files.length;
        files.forEach((f, i) => {
          const finish = (item) => { out[i] = item; if (--left === 0) cb(JSON.stringify(out.filter(Boolean))); };
          if (f.size > maxBytes) { finish({ name: f.name, size: f.size, type: f.type || '', error: 'File is too large (5 MB max).' }); return; }
          const r = new FileReader();
          r.onload = () => finish({ name: f.name, size: f.size, type: f.type || '', url: String(r.result || '') });
          r.onerror = () => finish(null);
          r.readAsDataURL(f);
        });
      };
      input.click();
    } catch (e) { cb('[]'); }
  };

  // ----- Voice messages and microphone test (browser audio plumbing only) -----
  function vmCb(obj) { try { if (window.ccVoiceCb) window.ccVoiceCb(JSON.stringify(obj)); } catch (e) { /* ignore */ } }
  function fmtDur(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  const VM = { STEP: 48, PITCH: 6, BAR: 2, MAX: 24, EASE: 0.45, LIMIT: 1200 };
  let vmRec = null;
  window.ccVoiceStart = async function () {
    if (vmRec) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      vmCb({ type: 'error', msg: 'Voice messages need a browser with microphone recording.' });
      return;
    }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { vmCb({ type: 'error', msg: 'Microphone access was blocked, so the voice message could not start.' }); return; }
    let ctx, an, rec;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      an = ctx.createAnalyser(); an.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(an);
      rec = new MediaRecorder(stream);
    } catch (e) {
      try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e2) { /* ignore */ }
      vmCb({ type: 'error', msg: 'Voice messages are not supported in this browser.' });
      return;
    }
    const chunks = [];
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    vmRec = { stream: stream, ctx: ctx, an: an, rec: rec, chunks: chunks, start: performance.now(), bars: [], level: 0, raf: 0, last: performance.now() };
    try { rec.start(250); } catch (e) { /* ignore */ }
    const buf = new Uint8Array(an.fftSize);
    const tick = function () {
      if (!vmRec) return;
      const now = performance.now();
      try {
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
        const loud = Math.min(1, Math.sqrt(sum / buf.length) * 4);
        while (now - vmRec.last >= VM.STEP) { vmRec.level += (loud - vmRec.level) * VM.EASE; vmRec.bars.push(vmRec.level); vmRec.last += VM.STEP; }
        if (vmRec.bars.length > 600) vmRec.bars.splice(0, vmRec.bars.length - 600);
      } catch (e) { /* ignore */ }
      const secs = (now - vmRec.start) / 1000;
      const tEl = document.getElementById('vmTime');
      if (tEl) { tEl.textContent = fmtDur(secs); tEl.classList.toggle('blink', secs >= 1169.5); }
      const cv = document.getElementById('vmWave');
      if (cv && cv.getContext) {
        const w = cv.clientWidth, h = cv.clientHeight, dpr = window.devicePixelRatio || 1;
        if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
        const g = cv.getContext('2d');
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, w, h);
        g.fillStyle = getComputedStyle(cv).color || '#5865f2';
        const n = Math.max(1, Math.floor(w / VM.PITCH));
        const bars = vmRec.bars.slice(-n);
        bars.forEach(function (v, i) {
          const bh = 2 + Math.max(0, Math.min(1, v)) * (VM.MAX - 2);
          g.fillRect(w - (bars.length - i) * VM.PITCH, (h - bh) / 2, VM.BAR, bh);
        });
      }
      if (secs >= VM.LIMIT) { window.ccVoiceStop(); return; }
      vmRec.raf = requestAnimationFrame(tick);
    };
    vmRec.raf = requestAnimationFrame(tick);
  };
  function vmCleanup(r) {
    try { cancelAnimationFrame(r.raf); } catch (e) { /* ignore */ }
    try { r.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* ignore */ }
    try { r.ctx.close(); } catch (e) { /* ignore */ }
  }
  window.ccVoiceStop = function () {
    const r = vmRec;
    if (!r || r.stopping) return;
    r.stopping = true;
    vmRec = null;
    const dur = (performance.now() - r.start) / 1000;
    const bars = r.bars.slice();
    r.rec.onstop = function () {
      let blob = null;
      try { blob = new Blob(r.chunks, { type: r.rec.mimeType || 'audio/webm' }); } catch (e) { /* ignore */ }
      if (dur < 1 || !blob || !blob.size) { vmCb({ type: 'error', msg: 'That was too short to send.' }); return; }
      const N = Math.min(64, Math.max(16, Math.round(dur * 4)));
      const wave = Array.from({ length: N }, function (_, i) {
        const a = Math.floor(i * bars.length / N), b = Math.max(a + 1, Math.floor((i + 1) * bars.length / N));
        const seg = bars.slice(a, b);
        const v = seg.length ? Math.max.apply(null, seg) : 0;
        return Math.round(Math.max(0.05, Math.min(1, v)) * 100) / 100;
      });
      const fr = new FileReader();
      fr.onload = function () { vmCb({ type: 'recorded', url: String(fr.result || ''), dur: Math.round(dur * 10) / 10, wave: wave }); };
      fr.onerror = function () { vmCb({ type: 'error', msg: 'Could not save that voice message.' }); };
      fr.readAsDataURL(blob);
    };
    try { r.rec.stop(); } catch (e) { vmCb({ type: 'error', msg: 'Could not stop the recording.' }); }
    vmCleanup(r);
  };
  window.ccVoiceCancel = function () {
    const r = vmRec;
    if (!r) return;
    vmRec = null;
    try { r.rec.onstop = null; r.rec.stop(); } catch (e) { /* ignore */ }
    vmCleanup(r);
  };
  const vmPlayer = { audio: null, mid: null };
  function vmSyncDom(reset) {
    try {
      document.querySelectorAll('.vm').forEach(function (el) {
        const mine = el.dataset.vm === vmPlayer.mid && vmPlayer.audio;
        const a = vmPlayer.audio;
        const total = (a && isFinite(a.duration) && a.duration > 0) ? a.duration : Number(el.dataset.dur || 0) || 1;
        const p = mine && !reset ? Math.max(0, Math.min(1, a.currentTime / total)) : 0;
        el.style.setProperty('--p', String(p));
        el.classList.toggle('playing', !!(mine && !reset && !a.paused));
        el.querySelectorAll('.vm-bars i').forEach(function (b) { b.classList.toggle('on', !!(mine && !reset && Number(b.dataset.i) < p)); });
        const durEl = el.querySelector('.vm-dur');
        if (durEl) durEl.textContent = fmtDur(mine && !reset ? a.currentTime : Number(el.dataset.dur || 0));
      });
    } catch (e) { /* ignore */ }
  }
  window.ccVoicePlay = function (mid, url, speed) {
    if (!url) return;
    if (vmPlayer.audio && vmPlayer.mid !== mid) {
      try { vmPlayer.audio.pause(); } catch (e) { /* ignore */ }
      vmPlayer.audio = null; vmPlayer.mid = null;
    }
    if (vmPlayer.mid === mid && vmPlayer.audio) {
      vmPlayer.audio.playbackRate = Number(speed) || 1;
      try { vmPlayer.audio.play().catch(function () {}); } catch (e) { /* ignore */ }
      vmSyncDom(false);
      return;
    }
    let a;
    try { a = new Audio(String(url)); } catch (e) { vmCb({ type: 'error', msg: 'This voice message could not be played.' }); return; }
    a.playbackRate = Number(speed) || 1;
    vmPlayer.audio = a; vmPlayer.mid = mid;
    a.addEventListener('timeupdate', function () { vmSyncDom(false); });
    a.addEventListener('ended', function () {
      const ended = vmPlayer.mid;
      vmPlayer.audio = null; vmPlayer.mid = null;
      vmSyncDom(true);
      if (ended) vmCb({ type: 'ended', mid: ended });
    });
    const p = a.play();
    if (p && p.catch) p.catch(function () {
      vmPlayer.audio = null; vmPlayer.mid = null;
      vmSyncDom(true);
      vmCb({ type: 'error', msg: 'This voice message could not be played.' });
    });
    setTimeout(function () { vmSyncDom(false); }, 30);
  };
  window.ccVoicePause = function () {
    if (vmPlayer.audio) { try { vmPlayer.audio.pause(); } catch (e) { /* ignore */ } vmSyncDom(false); }
  };
  window.ccVoiceResume = function () {
    if (vmPlayer.audio && vmPlayer.audio.play) { try { vmPlayer.audio.play().catch(function () {}); } catch (e) { /* ignore */ } vmSyncDom(false); }
  };
  window.ccVoiceSetRate = function (speed) {
    if (vmPlayer.audio) vmPlayer.audio.playbackRate = Number(speed) || 1;
  };
  window.ccVoiceSeek = function (mid, frac) {
    if (!vmPlayer.audio || vmPlayer.mid !== mid) return;
    const a = vmPlayer.audio;
    const total = isFinite(a.duration) && a.duration > 0 ? a.duration : 0;
    if (total) a.currentTime = Math.max(0, Math.min(total - 0.05, Number(frac) * total));
    vmSyncDom(false);
  };
  window.ccVoiceStopPlayback = function () {
    if (vmPlayer.audio) { try { vmPlayer.audio.pause(); } catch (e) { /* ignore */ } }
    vmPlayer.audio = null; vmPlayer.mid = null;
    vmSyncDom(true);
  };
  let micTest = null;
  window.ccMicTest = async function (on) {
    if (!on) {
      if (micTest) {
        try { cancelAnimationFrame(micTest.raf); } catch (e) { /* ignore */ }
        try { micTest.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* ignore */ }
        try { micTest.ctx.close(); } catch (e) { /* ignore */ }
        micTest = null;
      }
      const bar = document.getElementById('micBar');
      if (bar) bar.style.width = '0%';
      return;
    }
    if (micTest) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { vmCb({ type: 'mic-error', msg: 'This browser has no microphone access.' }); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { vmCb({ type: 'mic-error', msg: 'Microphone access was blocked.' }); return; }
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const an = ctx.createAnalyser(); an.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const m = { stream: stream, ctx: ctx, an: an, raf: 0 };
      const loop = function () {
        if (!micTest) return;
        try {
          an.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
          const lvl = Math.min(1, Math.sqrt(sum / buf.length) * 4);
          const bar = document.getElementById('micBar');
          if (bar) bar.style.width = Math.round(lvl * 100) + '%';
        } catch (e) { /* ignore */ }
        if (micTest) micTest.raf = requestAnimationFrame(loop);
      };
      micTest = m;
      micTest.raf = requestAnimationFrame(loop);
    } catch (e) {
      try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e2) { /* ignore */ }
      vmCb({ type: 'mic-error', msg: 'Could not start the microphone.' });
    }
  };

  // ----- Sidebar resize handle and drag-and-drop uploads -----
  (function initResize() {
    const handle = document.getElementById('sideResize');
    if (!handle) return;
    let dragging = false;
    const setWidth = function (ev, done) {
      const x = ev.clientX;
      const w = Math.max(180, Math.min(440, x - 72));
      if (window.ccSideResize) window.ccSideResize(w, done);
    };
    handle.addEventListener('pointerdown', function (ev) {
      dragging = true;
      document.body.classList.add('resizing');
      try { handle.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      ev.preventDefault();
    });
    window.addEventListener('pointermove', function (ev) { if (dragging) setWidth(ev, false); });
    window.addEventListener('pointerup', function (ev) { if (dragging) { dragging = false; document.body.classList.remove('resizing'); setWidth(ev, true); } });
    window.addEventListener('pointercancel', function (ev) { if (dragging) { dragging = false; document.body.classList.remove('resizing'); setWidth(ev, true); } });
    handle.addEventListener('dblclick', function () { if (window.ccSideResize) window.ccSideResize(240, true); });
  })();
  (function initDrop() {
    const hasFiles = function (ev) {
      const dt = ev.dataTransfer;
      if (!dt) return false;
      const types = dt.types || [];
      for (let i = 0; i < types.length; i++) if (types[i] === 'Files') return true;
      return false;
    };
    window.addEventListener('dragover', function (ev) { if (hasFiles(ev)) ev.preventDefault(); });
    window.addEventListener('drop', function (ev) {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      const files = Array.from(ev.dataTransfer.files || []);
      if (!files.length) return;
      const out = [];
      let left = files.length;
      const maxBytes = 5 * 1024 * 1024;
      files.forEach(function (f, i) {
        const finish = function (item) {
          out[i] = item;
          if (--left === 0 && window.ccFileCb) window.ccFileCb('uploads', JSON.stringify(out.filter(Boolean)));
        };
        if (files.length > 10) { finish({ error: 'You can attach up to 10 files at once.' }); return; }
        if (f.size > maxBytes) { finish({ name: f.name, size: f.size, type: f.type || '', error: 'File is too large (5 MB max).' }); return; }
        const r = new FileReader();
        r.onload = function () { finish({ name: f.name, size: f.size, type: f.type || '', url: String(r.result || '') }); };
        r.onerror = function () { finish(null); };
        r.readAsDataURL(f);
      });
    });
  })();
})();
