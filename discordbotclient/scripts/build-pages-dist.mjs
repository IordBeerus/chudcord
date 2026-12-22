/*
 * build-pages-dist.mjs — bakes a fully STATIC deployment of the Discord
 * Bot Client for GitHub Pages (or any pure static host).
 *
 * GitHub Pages serves files only — no Next.js server, no API proxy, no
 * gateway relay. The bake therefore:
 *   1. copies public/ (the real Discord web client assets + shim + SW +
 *      WASM core + vendored hasher), dropping server-only leftovers
 *      (the old chudcord wasm copy, Cloudflare challenge assets, the
 *      unreferenced unpatched/older main-bundle versions);
 *   2. rewrites every LOCAL absolute path ("/assets/…", CSS url(), the
 *      webpack runtime publicPath, the offline-package manifest) to the
 *      deployment base ("/chudcord") — the client assumes domain root;
 *   3. bakes index.html from the crawled Discord snapshot with STOCK
 *      Discord endpoints (the browser talks straight to
 *      discord.com/api, wss://gateway.discord.gg and the real CDNs —
 *      all CORS-enabled), the shim inlined with the static base
 *      injected, the PWA tags and the boot splash (the same transforms
 *      serveDiscordHtml applies server-side);
 *   4. emits 404.html (= index.html) so /chudcord/* deep links boot the
 *      client, .nojekyll for Pages, and a base-prefixed PWA manifest.
 *
 * The shim + service worker are base-aware at runtime (DBC_STATIC_BASE /
 * registration scope); everything else is resolved at bake time.
 *
 * Usage: node scripts/build-pages-dist.mjs [--base /chudcord] [--out dist-pages]
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ── Args ─────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
function argOf(name, fallback) {
    const i = args.indexOf(name);
    return i !== -1 && args[i + 1] ? args[i + 1] : fallback;
}
const BASE = argOf("--base", "/chudcord").replace(/\/+$/, "");
const OUT = path.resolve(root, argOf("--out", "dist-pages"));
const PUBLIC_DIR = path.join(root, "public");
const SNAPSHOT = path.join(root, "mini-services", "discord-server", "assets", "snapshot", "index.html");

if (!fs.existsSync(SNAPSHOT)) {
    console.error(`snapshot not found: ${SNAPSHOT}`);
    process.exit(1);
}

// ── Server-only files that must NOT ship to the static host ──────────────────
const PRUNE_FILES = new Set([
    // Stock + superseded main bundles: the bake swaps the snapshot's script
    // tags to the current patched build (dbc6) — the other 11MB copies are
    // dead weight on a static host.
    "assets/web.6d63a33a2f3badf3.js",
    "assets/web.6d63a33a2f3badf3.dbc.js",
    "assets/web.6d63a33a2f3badf3.dbc4.js",
    "assets/web.6d63a33a2f3badf3.dbc5.js",
]);
const PRUNE_DIRS = ["chudcord", "cdn-cgi", "securly"]; // old wasm port / CF challenge / cached extras

// ── 1. Copy public/ → OUT ────────────────────────────────────────────────────
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

let fileCount = 0;
function copyTree(src, rel = "") {
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
        const relEntry = rel ? `${rel}/${entry.name}` : entry.name;
        if (PRUNE_DIRS.includes(relEntry.split("/")[0])) continue;
        const srcPath = path.join(src, entry.name);
        if (entry.isDirectory()) {
            copyTree(srcPath, relEntry);
        } else {
            if (PRUNE_FILES.has(relEntry)) continue;
            const dstPath = path.join(OUT, relEntry);
            fs.mkdirSync(path.dirname(dstPath), { recursive: true });
            fs.copyFileSync(srcPath, dstPath);
            fileCount++;
        }
    }
}
copyTree(PUBLIC_DIR);

// ── 2. Path rewrites inside the copied tree ──────────────────────────────────
function walkFiles(dir, fn) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) walkFiles(p, fn);
        else fn(p);
    }
}

// 2a. webpack runtime publicPath: chunks lazy-load via `.p="/assets/"`.
const assetsDir = path.join(OUT, "assets");
let publicPathPatched = 0;
walkFiles(assetsDir, p => {
    if (!p.endsWith(".js")) return;
    const src = fs.readFileSync(p, "utf8");
    if (!src.includes('.p="/assets/"')) return;
    fs.writeFileSync(p, src.split('.p="/assets/"').join(`.p="${BASE}/assets/"`));
    publicPathPatched++;
});

// 2b. CSS url(/assets/…) references (chunk stylesheets + the production
// stylesheet) — fonts/images inside CSS resolve from the page origin.
let cssPatched = 0;
function patchCss(p) {
    const src = fs.readFileSync(p, "utf8");
    if (!src.includes("url(/assets/")) return;
    fs.writeFileSync(p, src.split("url(/assets/").join(`url(${BASE}/assets/`));
    cssPatched++;
}
walkFiles(assetsDir, p => p.endsWith(".css") && patchCss(p));
patchCss(path.join(OUT, "discord.css"));

// ── 3. Bake index.html from the snapshot ─────────────────────────────────────
const shimSource = fs.readFileSync(path.join(root, "public", "dbc-web.js"), "utf8");
let html = fs.readFileSync(SNAPSHOT, "utf8");

// The crawled snapshot carries Cloudflare's edge-injected challenge bootstrap
// (hidden iframe + /cdn-cgi/challenge-platform script) — strip it (same as
// serveDiscordHtml does server-side).
html = html.replace(
    /<script[^>]*>(?:(?!<\/script>)[\s\S])*?<\/script>/gi,
    m => (m.includes("__CF$cv$params") || m.includes("challenge-platform") ? "" : m),
);

// Stock Discord endpoints stay untouched (no GLOBAL_ENV rewrite): the browser
// talks to discord.com/api, wss://gateway.discord.gg and the real CDNs.
//
// EXCEPT the static-asset base: every webpack runtime derives its publicPath
// from GLOBAL_ENV (STATIC_ENDPOINT + PUBLIC_PATH) — the baked value below is
// what makes lazy chunks load from /chudcord/assets/ instead of the domain
// root (on GitHub Pages a root-absolute /assets/… 404s outside our scope).
html = html.split('"STATIC_ENDPOINT": ""').join(`"STATIC_ENDPOINT": "${BASE}"`);

// Serve the bot-patched main bundle (scripts/patch-discord-bundle.mjs):
//   1. stock LOGOUT inversion for bot READY payloads;
//   2. plaintext gateway frames (works against the real gateway);
//   3+4. users_size/read_states_size metrics stubs.
html = html.split("/assets/web.6d63a33a2f3badf3.js").join("/assets/web.6d63a33a2f3badf3.dbc6.js");
html = html.replace(
    '<link as="script" href="/assets/web.6d63a33a2f3badf3.dbc6.js" rel="preload">',
    `<link as="script" href="${BASE}/assets/web.6d63a33a2f3badf3.dbc6.js" rel="preload" fetchpriority="high">`,
);

// The snapshot preconnects to real Discord CDNs — those are still the real
// endpoints here (cross-origin API/CDN), so preconnects are KEPT.

// Local absolute paths → deployment base (script/preload/img/link tags).
html = html.split('="/assets/').join(`="${BASE}/assets/`);
html = html.split('="/discord-assets/').join(`="${BASE}/discord-assets/`);
html = html.split('="/icons/').join(`="${BASE}/icons/`);
html = html.split('="/discord.css').join(`="${BASE}/discord.css`);

// Inject the shim (inlined, static base config first) before every Discord
// script executes — identical position to the server-side renderer.
const shimWithConfig = `window.DBC_STATIC_BASE=${JSON.stringify(BASE)};\n${shimSource.replace(/<\/script/gi, "<\\/script")}`;
const inject = `<script>${shimWithConfig}</script>`;

// The standalone shim copy (service-worker precache / fallback loader) gets
// the same config prepended so it boots in static mode wherever it runs.
fs.writeFileSync(path.join(OUT, "dbc-web.js"), `window.DBC_STATIC_BASE=${JSON.stringify(BASE)};\n${shimSource}`);

const pwaTags = [
    `<link rel="manifest" href="${BASE}/manifest.webmanifest">`,
    `<meta name="theme-color" content="#1e1f22">`,
    `<meta name="mobile-web-app-capable" content="yes">`,
    `<meta name="apple-mobile-web-app-capable" content="yes">`,
    `<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">`,
    `<meta name="apple-mobile-web-app-title" content="DBC">`,
    `<link rel="apple-touch-icon" href="${BASE}/icons/apple-touch-icon.png">`,
].join("\n    ");
html = html.replace(/<head[^>]*>/i, match => `${match}\n    ${inject}\n    ${pwaTags}`);

// Boot splash right after the (empty) client mount point — copied verbatim
// from serveHtml (BOOT_MARKER doubles as the SW's freshness token).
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

const mountTag = '<div id="app-mount"></div>';
if (html.includes(mountTag)) {
    html = html.replace(mountTag, `${mountTag}\n${SPLASH_HTML}`);
} else {
    html = html.replace(/<\/body>/i, `${SPLASH_HTML}\n</body>`);
}

fs.writeFileSync(path.join(OUT, "index.html"), html);
fs.writeFileSync(path.join(OUT, "404.html"), html); // /chudcord/* deep links boot the client
fs.writeFileSync(path.join(OUT, ".nojekyll"), "");

// ── 4. PWA manifest: mount-point aware ───────────────────────────────────────
const manifestPath = path.join(OUT, "manifest.webmanifest");
const pwaManifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
pwaManifest.id = BASE + "/";
pwaManifest.start_url = BASE + "/?source=pwa";
pwaManifest.scope = BASE + "/";
if (Array.isArray(pwaManifest.icons)) {
    pwaManifest.icons = pwaManifest.icons.map(icon => ({
        ...icon,
        src: icon.src.startsWith("/") ? BASE + icon.src : icon.src,
    }));
}
if (Array.isArray(pwaManifest.shortcuts)) {
    pwaManifest.shortcuts = pwaManifest.shortcuts.map(sc => ({
        ...sc,
        url: sc.url.startsWith("/") ? BASE + sc.url : sc.url,
    }));
}
fs.writeFileSync(manifestPath, JSON.stringify(pwaManifest, null, 2));

// ── 5. Offline package manifest: regenerate against THIS tree ────────────────
// The installer WASM-verifies every file against the per-file sha256 (h) and
// uses the manifest digest for the fast path — recompute all of it over the
// baked bytes so the numbers describe exactly what is deployed.
const pkgFiles = [];
// The installer covers the client asset tree (same scope as the original
// generate-asset-manifest.mjs run over public/).
function scanPackageFiles(dir, rel = "") {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const relEntry = rel ? `${rel}/${entry.name}` : entry.name;
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (relEntry.split("/").length === 1 && !["assets", "discord-assets", "icons", "wasm"].includes(relEntry)) continue;
            scanPackageFiles(p, relEntry);
            continue;
        }
        if (relEntry === "discord.css" || relEntry === "logo.svg") {
            scanAdd(p, relEntry);
        } else if (relEntry.startsWith("assets/") || relEntry.startsWith("discord-assets/") || relEntry.startsWith("icons/") || relEntry.startsWith("wasm/")) {
            scanAdd(p, relEntry);
        }
    }
}
function scanAdd(p, relEntry) {
    if (relEntry.endsWith(".map") || relEntry.endsWith(".txt")) return;
    const bytes = fs.readFileSync(p);
    pkgFiles.push({
        u: BASE + "/" + relEntry,
        h: createHash("sha256").update(bytes).digest("hex"),
        s: bytes.length,
    });
}
scanPackageFiles(OUT);
pkgFiles.sort((a, b) => a.s - b.s || (a.u < b.u ? -1 : 1));
const digest = createHash("sha256")
    .update(pkgFiles.map(e => `${e.u} ${e.h}\n`).join(""))
    .digest("hex");
const totalBytes = pkgFiles.reduce((acc, e) => acc + e.s, 0);
fs.writeFileSync(
    path.join(OUT, "dbc-package.json"),
    JSON.stringify({ v: 1, generatedAt: new Date().toISOString(), digest, count: pkgFiles.length, totalBytes, files: pkgFiles }),
);

// ── Summary ──────────────────────────────────────────────────────────────────
let baked = 0;
function countTree(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) countTree(path.join(dir, entry.name));
        else baked++;
    }
}
countTree(OUT);
console.log(`[pages] baked ${baked} files to ${OUT}`);
console.log(`[pages] base=${BASE}  publicPath patched in ${publicPathPatched} js, ${cssPatched} css`);
console.log(`[pages] package: ${pkgFiles.length} files, ${(totalBytes / 1048576).toFixed(1)} MB, digest ${digest.slice(0, 16)}…`);
