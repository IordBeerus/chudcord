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

// ─── Shell freshness marker ───────────────────────────────────────────────────
// Marker `<!--dbc-boot-v4-->` is the freshness token the service worker checks
// before serving a cached page — cached documents from older deploys (which
// carried the removed boot splash) fail the check and are replaced by the
// network copy. The inline style paints Discord's dark background while the
// client chunks download (the snapshot body is empty until the bundles boot).
// Bump BOTH sw.js VERSION and this marker together when the shell changes.
const BOOT_MARKER = "<!--dbc-boot-v4-->";

const SHELL_BOOTSTRAP_HTML = `${BOOT_MARKER}
    <style>html, body { background: #1e1f22; }</style>`;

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

    // App metas: theme color for mobile browser chrome + iOS home-screen
    // fallbacks for anyone who adds the client manually. No manifest link —
    // the install affordances (omnibox icon, beforeinstallprompt) are gone
    // by design. No tag here duplicates the Discord snapshot head (verified:
    // it ships neither a theme-color nor a manifest link).
    const pwaTags = [
        `<meta name="theme-color" content="#1e1f22">`,
        `<meta name="mobile-web-app-capable" content="yes">`,
        `<meta name="apple-mobile-web-app-capable" content="yes">`,
        `<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">`,
        `<meta name="apple-mobile-web-app-title" content="DBC">`,
        `<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">`,
    ].join("\n    ");
    html = html.replace(/<head[^>]*>/i, match => `${match}\n    ${inject}\n    ${pwaTags}`);

    // Freshness marker + dark background right after the (empty) mount point.
    const mountTag = '<div id="app-mount"></div>';
    if (html.includes(mountTag)) {
        html = html.replace(mountTag, `${mountTag}\n${SHELL_BOOTSTRAP_HTML}`);
    } else {
        html = html.replace(/<\/body>/i, `${SHELL_BOOTSTRAP_HTML}\n</body>`);
    }

    return html;
}
