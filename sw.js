/*
 * sw.js — DiscordBotClient app-shell service worker.
 *
 * Makes the installed PWA feel like a real desktop app:
 *   • instant launches (static assets served cache-first, refreshed in the
 *     background — stale-while-revalidate),
 *   • offline shell (last-seen client page + a branded offline fallback),
 *   • zero interference with live data: REST (/api/*), media proxies
 *     (/mediaproxy, /imgproxy*), Cloudflare (/cdn-cgi) and the WebSocket
 *     gateway always hit the network untouched.
 *
 * Cache design is strictly bounded so it can never bloat: hashed asset
 * chunks are immutable, the page cache is capped at 8 entries.
 *
 * The PACKAGE cache (dbc-package, unversioned — content-addressed by the
 * manifest digest) holds the full offline client installed by the shim
 * (see dbc-web.js "Discord package"): every file WASM-SHA-256 verified
 * before being stored, served cache-first for all client asset paths.
 *
 * The login-screen Client/WASM toggle (dbc-web.js) gates that serving:
 * "wasm" (default) serves package-first, "client" bypasses the package
 * cache entirely (plain network + runtime SWR, like pre-package builds).
 * The choice arrives via DBC_SET_MODE postMessage and is persisted here
 * in IndexedDB so it survives worker restarts.
 */
"use strict";

const VERSION = "dbc-shell-v3";
const SHELL_CACHE = `${VERSION}-shell`;
const RUNTIME_CACHE = `${VERSION}-assets`;
const PAGE_CACHE = `${VERSION}-pages`;
const PACKAGE_CACHE = "dbc-package";

/* Base-path awareness: the worker is registered with a scope that matches the
 * deployment mount point ("/" at the root, "/chudcord/" on GitHub Pages
 * project sites). Every path literal below is resolved against it, so ONE
 * worker file serves both layouts. */
const BASE = (() => {
    try {
        return new URL(self.registration.scope).pathname.replace(/\/+$/, "");
    } catch (e) {
        return "";
    }
})();
const U = p => BASE + p;
// The full client is ~200 JS chunks + ~90 CSS/font files — the old cap of 250
// sat right at that boundary and kept evicting live entries (thrash on every
// load). 700 covers the whole app with headroom.
const RUNTIME_MAX = 700;
const PAGES_MAX = 8;

/* Freshness token embedded in every served app-shell document (see
 * serveHtml.ts BOOT_MARKER). A cached navigation is only served cache-first
 * when it carries this marker — anything else (stale shells from older
 * deploys, error fallback pages) falls back to the network. Bump together
 * with the marker when the served shell changes. */
const HTML_MARKER = "<!--dbc-boot-v3-->";

/* Precached at install: the offline fallback + everything the boot screen
 * needs to paint without a network round-trip, plus the package manifest
 * and the WASM hasher so the offline package installer itself is
 * offline-capable. */
const PRECACHE_URLS = [
    U("/offline.html"),
    U("/manifest.webmanifest"),
    U("/discord.css"),
    U("/dbc-web.js"),
    U("/dbc-package.json"),
    U("/vendor/hash-wasm-sha256.umd.min.js"),
    U("/wasm/discord-core.wasm"),
    U("/icons/icon-192.png"),
    U("/icons/icon-512.png"),
    U("/icons/maskable-192.png"),
    U("/icons/maskable-512.png"),
    U("/icons/apple-touch-icon.png"),
];

/* Only these paths are ever runtime-cached — known-static, bounded sets. */
function isCacheableAsset(url) {
    if (url.pathname.startsWith(U("/assets/"))) return true;         // Discord chunks (hashed)
    if (url.pathname.startsWith(U("/_next/static/"))) return true;   // Next chunks (hashed)
    if (url.pathname.startsWith(U("/discord-assets/"))) return true; // bundled fonts/svg
    if (url.pathname.startsWith(U("/icons/"))) return true;          // PWA icons (fixed names)
    if (url.pathname.startsWith(U("/vendor/"))) return true;         // vendored libs (hash-wasm)
    if (url.pathname.startsWith(U("/wasm/"))) return true;           // WASM client core (discord-core.wasm)
    if (url.pathname === U("/discord.css")) return true;             // production stylesheet
    if (url.pathname === U("/dbc-package.json")) return true;        // offline package manifest
    return false;
}

/* Live data the worker must never touch. */
function isBypassed(url) {
    if (url.pathname.startsWith(U("/api/"))) return true;      // REST proxy
    if (url.pathname.startsWith(U("/mediaproxy"))) return true; // media proxy
    if (url.pathname.startsWith(U("/imgproxy"))) return true;   // image proxies
    if (url.pathname.startsWith(U("/cdn-cgi/"))) return true;   // edge challenge scripts
    return false;
}

async function trimCache(cacheName, maxEntries) {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length <= maxEntries) return;
    // Delete oldest-first (insertion order in Cache.keys()).
    for (let i = 0; i < keys.length - maxEntries; i++) {
        await cache.delete(keys[i]);
    }
}

self.addEventListener("install", event => {
    event.waitUntil(
        (async () => {
            const cache = await caches.open(SHELL_CACHE);
            // addAll fails the whole install if ONE url 404s — add individually.
            await Promise.all(
                PRECACHE_URLS.map(url =>
                    cache.add(new Request(url, { cache: "reload" })).catch(() => {}),
                ),
            );
            await self.skipWaiting();
        })(),
    );
});

self.addEventListener("activate", event => {
    event.waitUntil(
        (async () => {
            const names = await caches.keys();
            await Promise.all(
                names
                    .filter(n => n !== SHELL_CACHE && n !== RUNTIME_CACHE && n !== PAGE_CACHE && n !== PACKAGE_CACHE)
                    .map(n => caches.delete(n)),
            );
            await self.clients.claim();
        })(),
    );
});

self.addEventListener("message", event => {
    if (event.data === "SKIP_WAITING") self.skipWaiting();
    else if (event.data && event.data.type === "DBC_SET_MODE") {
        // Login-screen Client/WASM toggle: update the memoized mode live
        // (no reload needed) and persist it for future worker boots.
        const mode = event.data.mode === "client" ? "client" : "wasm";
        dbcModePromise = Promise.resolve(mode);
        event.waitUntil(idbModeSet(mode));
    }
});

/* ── Client loading mode ("client" | "wasm") ───────────────────────────
 * Persisted in IndexedDB (localStorage is unavailable to workers and the
 * mode must survive worker restarts). Memoized after the first read.
 * Anything other than a stored "client" resolves to the default "wasm". */
const MODE_DB = "dbc-sw";
const MODE_STORE = "kv";
let dbcModePromise = null;

function idbModeGet() {
    return new Promise(resolve => {
        try {
            const open = indexedDB.open(MODE_DB, 1);
            open.onupgradeneeded = () => {
                try {
                    open.result.createObjectStore(MODE_STORE);
                } catch (e) {}
            };
            open.onsuccess = () => {
                try {
                    const db = open.result;
                    const rq = db.transaction(MODE_STORE, "readonly").objectStore(MODE_STORE).get("mode");
                    rq.onsuccess = () => resolve(rq.result);
                    rq.onerror = () => resolve(null);
                } catch (e) {
                    resolve(null);
                }
            };
            open.onerror = () => resolve(null);
        } catch (e) {
            resolve(null);
        }
    });
}

function idbModeSet(mode) {
    return new Promise(resolve => {
        try {
            const open = indexedDB.open(MODE_DB, 1);
            open.onupgradeneeded = () => {
                try {
                    open.result.createObjectStore(MODE_STORE);
                } catch (e) {}
            };
            open.onsuccess = () => {
                try {
                    const db = open.result;
                    const tx = db.transaction(MODE_STORE, "readwrite");
                    tx.objectStore(MODE_STORE).put(mode, "mode");
                    tx.oncomplete = () => {
                        db.close();
                        resolve();
                    };
                    tx.onerror = () => {
                        db.close();
                        resolve();
                    };
                } catch (e) {
                    resolve();
                }
            };
            open.onerror = () => resolve();
        } catch (e) {
            resolve();
        }
    });
}

function currentMode() {
    if (!dbcModePromise) {
        dbcModePromise = idbModeGet().then(m => (m === "client" ? "client" : "wasm"));
    }
    return dbcModePromise;
}

self.addEventListener("fetch", event => {
    const req = event.request;
    if (req.method !== "GET") return;

    let url;
    try {
        url = new URL(req.url);
    } catch (e) {
        return;
    }
    if (url.origin !== self.location.origin) return;
    if (isBypassed(url)) return; // network only — client handles its own errors

    // ── Navigations: cache-first with background revalidation ──────────────
    // Repeat loads paint INSTANTLY from the cached shell (validated by
    // HTML_MARKER) while the network copy refreshes the cache for next time.
    // Unknown/stale cached documents fall back to plain network-first, and
    // network failures still serve the last good page / offline.html.
    if (req.mode === "navigate") {
        event.respondWith(
            (async () => {
                const pageCache = await caches.open(PAGE_CACHE);
                const network = fetch(req)
                    .then(res => {
                        if (res && res.ok && (res.headers.get("content-type") || "").includes("text/html")) {
                            pageCache.put(req, res.clone());
                            trimCache(PAGE_CACHE, PAGES_MAX).catch(() => {});
                        }
                        return res;
                    })
                    .catch(() => undefined);

                const cached = await pageCache.match(req, { ignoreSearch: true });
                if (cached) {
                    let body = null;
                    try {
                        body = await cached.text();
                    } catch (e) {
                        body = null;
                    }
                    if (body && body.includes(HTML_MARKER)) {
                        network.catch(() => {}); // revalidate in the background
                        return new Response(body, {
                            status: cached.status,
                            statusText: cached.statusText,
                            headers: cached.headers,
                        });
                    }
                    // stale/unrecognized document — drop it and go to network
                    pageCache.delete(req, { ignoreSearch: true }).catch(() => {});
                }

                const res = await network;
                if (res) return res;

                const fallback =
                    (await pageCache.match(self.location.origin + (BASE ? BASE + "/" : "/"))) ||
                    (await caches.match(U("/offline.html"))) ||
                    new Response("<h1>You are offline</h1>", {
                        status: 503,
                        headers: { "content-type": "text/html" },
                    });
                return fallback;
            })(),
        );
        return;
    }

    // ── The client shim: network-first so updates land immediately ────────
    if (url.pathname === U("/dbc-web.js")) {
        event.respondWith(
            (async () => {
                const runtime = await caches.open(RUNTIME_CACHE);
                try {
                    const res = await fetch(req);
                    if (res && res.ok) runtime.put(req, res.clone());
                    return res;
                } catch (err) {
                    return (await runtime.match(req)) || Response.error();
                }
            })(),
        );
        return;
    }

    // ── Package installer passthrough ─────────────────────────────────────
    // Requests carrying this header come from the shim's package installer.
    // It verifies + stores bytes itself (into PACKAGE_CACHE); passing them
    // through untouched keeps the 74MB package from being DUPLICATED into
    // the runtime cache. Also used for the manifest fetch so a deploy's new
    // digest is seen immediately instead of SWR-stale.
    if (req.headers.get("x-dbc-package") === "1") return; // plain network

    // ── Static assets: package-first (WASM mode), then SWR ────────────────
    if (isCacheableAsset(url)) {
        event.respondWith(
            (async () => {
                // In WASM mode (default) the offline package is the primary
                // source: verified bytes, never evicted. In client mode the
                // toggle skipped the installer and the package cache is
                // bypassed entirely — assets go through the runtime SWR
                // flow only, exactly like pre-package builds. Package hits
                // carry x-dbc-source: package (serving-path diagnostics).
                const mode = await currentMode();
                if (mode !== "client") {
                    const pkg = await caches.open(PACKAGE_CACHE);
                    const packaged = await pkg.match(req);
                    if (packaged) {
                        const headers = new Headers(packaged.headers);
                        headers.set("x-dbc-source", "package");
                        return new Response(packaged.body, {
                            status: packaged.status,
                            statusText: packaged.statusText,
                            headers,
                        });
                    }
                }

                const runtime = await caches.open(RUNTIME_CACHE);
                const cached = await runtime.match(req);
                const network = fetch(req)
                    .then(res => {
                        if (res && res.ok) {
                            runtime.put(req, res.clone()).then(() => trimCache(RUNTIME_CACHE, RUNTIME_MAX)).catch(() => {});
                        }
                        return res;
                    })
                    .catch(() => undefined);
                const netRes = await network;
                if (netRes && netRes.ok) return netRes;

                // Static-host fallback: the vendored crawl covers everything
                // boot + the main flows need, but the build can lazy-load
                // chunks the crawl never captured. Missing files retry from
                // Discord's own asset host (script/link tag loads need no
                // CORS; wasm/manifest fetches use cors mode) and are
                // runtime-cached — parity with the server-backed deploy,
                // whose /assets/* proxy served the same role.
                try {
                    const fbUrl = "https://discord.com" + url.pathname.slice(BASE.length) + url.search;
                    const fbMode = req.mode === "cors" ? "cors" : "no-cors";
                    const fbRes = await fetch(fbUrl, { mode: fbMode });
                    if (fbRes && (fbRes.ok || fbRes.type === "opaque")) {
                        runtime.put(req, fbRes.clone()).then(() => trimCache(RUNTIME_CACHE, RUNTIME_MAX)).catch(() => {});
                        return fbRes;
                    }
                } catch (e) {}

                return cached || netRes || Response.error();
            })(),
        );
    }
    // everything else: default network behavior
});
