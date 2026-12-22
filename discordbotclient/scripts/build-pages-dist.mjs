/*
 * build-pages-dist.mjs — bakes a fully STATIC deployment of the Discord
 * Bot Client for GitHub Pages (or any pure static host).
 *
 * GitHub Pages serves files only — no Next.js server, no API proxy, no
 * gateway relay. The bake therefore:
 *   1. copies public/ (the real Discord web client assets + shim + SW),
 *      dropping server-only leftovers (the old chudcord wasm copy,
 *      Cloudflare challenge assets, the unreferenced unpatched/older
 *      main-bundle versions);
 *   2. rewrites every LOCAL absolute path ("/assets/…", CSS url(), the
 *      webpack runtime publicPath) to the deployment base ("/chudcord")
 *      — the client assumes domain root;
 *   3. bakes index.html from the crawled Discord snapshot with STOCK
 *      Discord endpoints (the browser talks straight to
 *      discord.com/api, wss://gateway.discord.gg and the real CDNs —
 *      all CORS-enabled), the shim inlined with the static base
 *      injected, and the shell freshness marker (the same transforms
 *      serveDiscordHtml applies server-side);
 *   4. emits 404.html (= index.html) so /chudcord/* deep links boot the
 *      client, plus .nojekyll for Pages.
 *
 * The shim + service worker are base-aware at runtime (DBC_STATIC_BASE /
 * registration scope); everything else is resolved at bake time.
 *
 * Usage: node scripts/build-pages-dist.mjs [--base /chudcord] [--out dist-pages]
 */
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
    `<meta name="theme-color" content="#1e1f22">`,
    `<meta name="mobile-web-app-capable" content="yes">`,
    `<meta name="apple-mobile-web-app-capable" content="yes">`,
    `<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">`,
    `<meta name="apple-mobile-web-app-title" content="DBC">`,
    `<link rel="apple-touch-icon" href="${BASE}/icons/apple-touch-icon.png">`,
].join("\n    ");
html = html.replace(/<head[^>]*>/i, match => `${match}\n    ${inject}\n    ${pwaTags}`);

// Freshness marker + dark background right after the (empty) client mount
// point — copied verbatim from serveHtml (BOOT_MARKER doubles as the SW's
// freshness token; bump BOTH sw.js VERSION and the marker together).
const BOOT_MARKER = "<!--dbc-boot-v4-->";
const SHELL_BOOTSTRAP_HTML = `${BOOT_MARKER}
    <style>html, body { background: #1e1f22; }</style>`;

const mountTag = '<div id="app-mount"></div>';
if (html.includes(mountTag)) {
    html = html.replace(mountTag, `${mountTag}\n${SHELL_BOOTSTRAP_HTML}`);
} else {
    html = html.replace(/<\/body>/i, `${SHELL_BOOTSTRAP_HTML}\n</body>`);
}

fs.writeFileSync(path.join(OUT, "index.html"), html);
fs.writeFileSync(path.join(OUT, "404.html"), html); // /chudcord/* deep links boot the client
fs.writeFileSync(path.join(OUT, ".nojekyll"), "");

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
