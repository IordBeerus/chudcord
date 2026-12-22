// Serves the real Discord web client HTML (the same snapshot the desktop app
// uses) with `window.GLOBAL_ENV` rewritten so the client runs against this
// origin: API -> /api (discord-server), gateway -> /gateway (WS relay),
// CDN/media proxies -> this origin. Injects the client-side bot shim
// (/dbc-web.js) before any Discord bundle executes.
import fs from "node:fs";
import path from "node:path";

// Resolution order (first existing wins):
//   1. process.cwd()/assets/snapshot        — published Next standalone (cwd =
//      next-service-dist, build ships assets/ there) and published mini-service
//      bundle (cwd = package root, build ships /app/assets)
//   2. process.cwd()/mini-services/discord-server/… — dev sandbox, when this
//      module runs inside the Next.js dev server (cwd = project root)
//   3. bundle-relative (import.meta.dir)    — any other bundled layout
const bundleDir: string | null =
    typeof import.meta !== "undefined" && typeof (import.meta as { dir?: string }).dir === "string"
        ? (import.meta as { dir?: string }).dir!
        : null;
const SNAPSHOT_CANDIDATES: string[] = [
    path.join(process.cwd(), "assets", "snapshot", "index.html"),
    // When imported from the Next.js app the cwd is the project root.
    path.join(process.cwd(), "mini-services", "discord-server", "assets", "snapshot", "index.html"),
    ...(bundleDir
        ? [
              path.resolve(bundleDir, "assets", "snapshot", "index.html"),
              path.resolve(bundleDir, "..", "assets", "snapshot", "index.html"),
          ]
        : []),
];

let cachedHtml: string | null = null;

function loadSnapshot(): string {
    if (cachedHtml === null) {
        let snapshotPath = SNAPSHOT_CANDIDATES[0];
        for (const candidate of SNAPSHOT_CANDIDATES) {
            if (fs.existsSync(candidate)) {
                snapshotPath = candidate;
                break;
            }
        }
        cachedHtml = fs.readFileSync(snapshotPath, "utf8");
        // The crawled snapshot carries Cloudflare's edge-injected challenge
        // bootstrap (hidden iframe + /cdn-cgi/challenge-platform script). It
        // can never work on this origin and only produces 404s / reload noise
        // — strip it before caching.
        cachedHtml = cachedHtml.replace(
            /<script[^>]*>(?:(?!<\/script>)[\s\S])*?<\/script>/gi,
            m => (m.includes("__CF$cv$params") || m.includes("challenge-platform") ? "" : m),
        );
        console.log(`[serveHtml] loaded Discord snapshot (${cachedHtml.length} bytes)`);
    }
    return cachedHtml;
}

function sanitizeHost(rawHost: string | undefined): string {
    const host = (rawHost || "localhost").split(",")[0].trim();
    // Allow only hostname[:port] characters to avoid header injection.
    const safe = host.replace(/[^A-Za-z0-9.\-:\[\]]/g, "");
    return safe || "localhost";
}

// ─── Inline shim loading ──────────────────────────────────────────────────────
// The shim used to be injected as <script src="/dbc-web.js?v=N"> — a BLOCKING
// head fetch that was served no-store, so every single page load paid a full
// network round-trip before the first paint (and browsers that predated the
// no-store header kept stale copies forever). Inlining the shim into the HTML
// removes that round-trip entirely and, because the document itself is
// no-store, guarantees the CURRENT shim always ships with every load.
let cachedShim: { mtimeMs: number; source: string } | null | undefined;

function loadShimSource(): string | null {
    // mtime-aware cache: the shim is a live-edited data file (public/dbc-web.js).
    // Caching forever pins the FIRST read into a long-lived process (the Next
    // /client route) — shim edits would never reach the served HTML without a
    // full server restart. A stat() per document request is effectively free
    // (documents are no-store and low-frequency).
    const candidates = [
        path.join(process.cwd(), "public", "dbc-web.js"),
        // published Next standalone layout (cwd = next-service-dist)
        path.join(process.cwd(), "next-service-dist", "public", "dbc-web.js"),
        // published mini-service bundle (cwd = package root)
        path.join(process.cwd(), "next-service-dist", "public", "dbc-web.js"),
        // dev sandbox when this runs from the mini-service's own cwd
        path.join(process.cwd(), "..", "..", "public", "dbc-web.js"),
        ...(bundleDir
            ? [
                  // dev: <root>/mini-services/discord-server/src/web → <root>/public
                  path.resolve(bundleDir, "..", "..", "..", "..", "public", "dbc-web.js"),
                  path.resolve(bundleDir, "..", "..", "..", "..", "..", "public", "dbc-web.js"),
                  path.resolve(bundleDir, "public", "dbc-web.js"),
              ]
            : []),
    ];
    let newest: { mtimeMs: number; source: string } | null = null;
    for (const candidate of candidates) {
        try {
            if (!fs.existsSync(candidate)) continue;
            const mtimeMs = fs.statSync(candidate).mtimeMs;
            if (cachedShim && cachedShim.mtimeMs === mtimeMs && newest === null) {
                // unchanged file — keep the cached read (per-candidate mtime
                // identity is stable in every layout)
                newest = cachedShim;
                break;
            }
            const source = fs.readFileSync(candidate, "utf8");
            newest = { mtimeMs, source };
            break;
        } catch {
            // try the next candidate
        }
    }
    if (newest && (!cachedShim || cachedShim.source !== newest.source)) {
        console.log(`[serveHtml] inlined bot shim (${newest.source.length} bytes, mtime ${newest.mtimeMs.toFixed(0)})`);
    }
    if (newest) cachedShim = newest;
    if (!cachedShim && cachedShim === undefined) {
        console.log("[serveHtml] shim source not found — falling back to <script src>");
        cachedShim = null;
    }
    return cachedShim ? cachedShim.source : null;
}

// ─── Boot splash ──────────────────────────────────────────────────────────────
// The Discord snapshot ships an EMPTY body (<div id="app-mount"> only) — the
// browser shows a pure WHITE page until ~15 MB of JS chunks download and
// execute, which reads as "broken" on every cold/first load. This splash is
// inline (zero extra requests) and paints the branded dark boot screen the
// instant the HTML arrives. It removes itself the moment the client renders
// anything into #app-mount. Marker `<!--dbc-boot-v3-->` doubles as the
// freshness token the service worker checks before serving a cached page —
// bump BOTH sw.js VERSION and this marker together when the shell changes.
const BOOT_MARKER = "<!--dbc-boot-v3-->";

const SPLASH_HTML = `${BOOT_MARKER}
    <style id="dbc-boot-style">
        html, body { background: #1e1f22 !important; }
        #dbc-boot { position: fixed; inset: 0; z-index: 2147483647; display: flex; flex-direction: column; align-items: center; justify-content: center; background: #1e1f22; transition: opacity .25s ease; }
        #dbc-boot.dbc-hide { opacity: 0; pointer-events: none; }
        #dbc-boot .dbc-logo { width: 88px; height: 88px; animation: dbc-pulse 2.2s ease-in-out infinite; }
        @keyframes dbc-pulse { 0%, 100% { opacity: .45; transform: scale(.96); } 50% { opacity: 1; transform: scale(1); } }
        #dbc-boot .dbc-ring { width: 26px; height: 26px; margin-top: 30px; border: 3px solid rgba(255,255,255,.14); border-top-color: #5865f2; border-radius: 50%; animation: dbc-spin .8s linear infinite; }
        @keyframes dbc-spin { to { transform: rotate(360deg); } }
        #dbc-boot .dbc-tip { margin: 26px 16px 0; max-width: 430px; text-align: center; font: 500 14px/20px 'gg sans','Noto Sans',Helvetica,Arial,sans-serif; color: #949ba4; }
        #dbc-boot .dbc-slow { display: none; margin-top: 8px; font: 500 12px/16px 'gg sans','Noto Sans',Helvetica,Arial,sans-serif; color: #6d6f78; text-align: center; }
        #dbc-boot.dbc-slowing .dbc-slow { display: block; }
        #dbc-boot noscript div { margin-top: 22px; font: 500 13px/18px 'gg sans','Noto Sans',Helvetica,Arial,sans-serif; color: #f23f43; text-align: center; padding: 0 16px; }
    </style>
    <div id="dbc-boot" aria-hidden="false">
        <svg class="dbc-logo" viewBox="0 0 24 24" role="img" aria-label="Loading Discord"><path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" fill="#5865f2"/></svg>
        <div class="dbc-ring"></div>
        <div class="dbc-tip" id="dbc-boot-tip" role="status">Loading…</div>
        <div class="dbc-slow">Still loading — if this sticks, check your connection.</div>
        <noscript><div>This app requires JavaScript to run.</div></noscript>
    </div>
    <script>
    (function () {
        var tips = [
            "Tip: paste a bot token on the sign-in screen — no OAuth dance needed.",
            "Tip: the status picker supports Online, Idle, Do Not Disturb and Invisible.",
            "Tip: install this app from your address bar to run it in its own window.",
            "Tip: click a member's avatar and use the message box in their profile to DM them.",
            "Did you know? This is the real Discord web client, booted straight from your browser."
        ];
        var el = document.getElementById("dbc-boot");
        var tipEl = document.getElementById("dbc-boot-tip");
        if (tipEl) tipEl.textContent = tips[Math.floor(Math.random() * tips.length)];
        if (!el) return;
        var done = false;
        function hide() {
            if (done) return;
            done = true;
            el.classList.add("dbc-hide");
            setTimeout(function () {
                if (el.parentNode) el.parentNode.removeChild(el);
                var style = document.getElementById("dbc-boot-style");
                if (style && style.parentNode) style.parentNode.removeChild(style);
            }, 350);
        }
        var obs = new MutationObserver(function () {
            var am = document.getElementById("app-mount");
            if (am && am.firstElementChild) { obs.disconnect(); hide(); }
        });
        function arm() {
            var am = document.getElementById("app-mount");
            if (!am) return;
            if (am.firstElementChild) { hide(); return; }
            obs.observe(am, { childList: true, subtree: true });
        }
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", arm);
        else arm();
        setTimeout(function () { if (!done) el.classList.add("dbc-slowing"); }, 8000);
    })();
    </script>`;

export function serveDiscordHtml(req: {
    headers: Record<string, unknown>;
    path?: string;
    originalUrl?: string;
}): string {
    const host = sanitizeHost(req.headers.host as string);
    let html = loadSnapshot();

    const replacements: Array<[string, string]> = [
        ['"API_ENDPOINT": "//discord.com/api"', `"API_ENDPOINT": "//${host}/api"`],
        ['"GATEWAY_ENDPOINT": "wss://gateway.discord.gg"', `"GATEWAY_ENDPOINT": "wss://${host}/gateway"`],
        ['"GATEWAY_ALT_ENDPOINT": "wss://gateway-aws.discord.gg"', `"GATEWAY_ALT_ENDPOINT": "wss://${host}/gateway"`],
        ['"ASSET_ENDPOINT": "//discord.com"', `"ASSET_ENDPOINT": "//${host}"`],
        ['"MEDIA_PROXY_ENDPOINT": "//media.discordapp.net"', `"MEDIA_PROXY_ENDPOINT": "//${host}/mediaproxy"`],
        [
            '"IMAGE_PROXY_ENDPOINTS": "//images-ext-1.discordapp.net,//images-ext-2.discordapp.net"',
            `"IMAGE_PROXY_ENDPOINTS": "//${host}/imgproxy1,//${host}/imgproxy2"`,
        ],
        ['"CDN_HOST": "cdn.discordapp.com"', `"CDN_HOST": "${host}"`],
        ['"DEVELOPERS_ENDPOINT": "//discord.com"', `"DEVELOPERS_ENDPOINT": "//${host}"`],
        ['"MARKETING_ENDPOINT": "//discord.com"', `"MARKETING_ENDPOINT": "//${host}"`],
        ['"WEBAPP_ENDPOINT": "//discord.com"', `"WEBAPP_ENDPOINT": "//${host}"`],
        ['"WIDGET_ENDPOINT": "//discord.com/widget"', `"WIDGET_ENDPOINT": "//${host}/widget"`],
        ['"ADS_MANAGER_ENDPOINT": "//ads.discord.com"', `"ADS_MANAGER_ENDPOINT": "//${host}"`],
        ['"MIGRATION_DESTINATION_ORIGIN": "https://discord.com"', `"MIGRATION_DESTINATION_ORIGIN": "https://${host}"`],
        ['"MIGRATION_SOURCE_ORIGIN": "https://discordapp.com"', `"MIGRATION_SOURCE_ORIGIN": "https://${host}"`],
        ['"PRIMARY_DOMAIN": "discord.com"', `"PRIMARY_DOMAIN": "${host}"`],
        ['"WEBAUTHN_ORIGIN": "discord.com"', `"WEBAUTHN_ORIGIN": "${host}"`],
    ];

    for (const [find, replace] of replacements) {
        html = html.split(find).join(replace);
    }
    // Catch any remaining absolute discord.com references (e.g. canary).
    html = html.replace(/\/\/(canary\.)?discord\.com/g, `//${host}`);

    // Serve the bot-patched main bundle: FOUR patches (see
    // scripts/patch-discord-bundle.mjs):
    //   1. the stock web client LOGS OUT any account whose READY payload has
    //      user.bot — inverted like the desktop Vencord plugin does;
    //   2. isDiscordGatewayPlaintextSet() flipped to true so the client
    //      connects to our gateway-pipe relay with plain JSON frames instead
    //      of zlib-stream (stock behavior dies with "A decompression error
    //      occurred" against the relay);
    //   3+4. users_size/read_states_size metrics stubbed to 0 (plugin parity)
    //      so a READY without those fields can't crash the hydrater.
    // web.<hash>.dbc5.js is the patched output. The suffix is bumped whenever
    // the patch set changes (assets are served immutable-cached).
    html = html.split("/assets/web.6d63a33a2f3badf3.js").join("/assets/web.6d63a33a2f3badf3.dbc6.js");

    // Perf: the entry bundle is the biggest + most critical download — hoist
    // its fetch priority above the other ~200 preloads.
    html = html.replace(
        '<link as="script" href="/assets/web.6d63a33a2f3badf3.dbc6.js" rel="preload">',
        '<link as="script" href="/assets/web.6d63a33a2f3badf3.dbc6.js" rel="preload" fetchpriority="high">',
    );

    // The snapshot still preconnects to real Discord CDNs — every asset on
    // this origin is same-origin now, so those are wasted DNS+TLS handshakes.
    html = html.replace(/<link rel="preconnect" href="https:\/\/[^"]*discordapp[^"]*">\s*/g, "");

    // Inject the bot-patched shim (inlined — see loadShimSource) before every
    // Discord script executes.
    const shimSource = loadShimSource();
    const inject = shimSource
        ? `<script>${shimSource.replace(/<\/script/gi, "<\\/script")}</script>`
        : `<script src="/dbc-web.js?v=25"></script>`;

    // PWA metadata: makes the client installable as a desktop/mobile app
    // (own window, taskbar/dock icon, offline shell via /sw.js). No tag here
    // duplicates the Discord snapshot head (verified: it ships neither a
    // theme-color nor a manifest link).
    const pwaTags = [
        `<link rel="manifest" href="/manifest.webmanifest">`,
        `<meta name="theme-color" content="#1e1f22">`,
        `<meta name="mobile-web-app-capable" content="yes">`,
        `<meta name="apple-mobile-web-app-capable" content="yes">`,
        `<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">`,
        `<meta name="apple-mobile-web-app-title" content="DBC">`,
        `<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">`,
    ].join("\n    ");
    html = html.replace(/<head[^>]*>/i, match => `${match}\n    ${inject}\n    ${pwaTags}`);

    // Boot splash right after the (empty) client mount point.
    const mountTag = '<div id="app-mount"></div>';
    if (html.includes(mountTag)) {
        html = html.replace(mountTag, `${mountTag}\n${SPLASH_HTML}`);
    } else {
        html = html.replace(/<\/body>/i, `${SPLASH_HTML}\n</body>`);
    }

    return html;
}
