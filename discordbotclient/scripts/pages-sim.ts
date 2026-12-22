// Local GitHub Pages simulator: serves dist-pages/ under /chudcord/ with
// Pages-like behavior — directory index, unknown /chudcord/* paths fall back
// to 404.html (the baked client shell). Used for the static-deploy E2E.
import { serve } from "bun";

const ROOT = new URL("../dist-pages/", import.meta.url).pathname;
const BASE = "/chudcord";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".map": "application/json",
};

const server = serve({
  port: Number(process.env.PORT || 8095),
  async fetch(req) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith(BASE)) {
      return new Response("not found (outside /chudcord)", { status: 404 });
    }
    let rel = url.pathname.slice(BASE.length) || "/";
    if (rel.endsWith("/")) rel += "index.html";

    // GitHub Pages also serves files directly under the mount point; unknown
    // paths fall back to the project 404.html.
    const file = Bun.file(ROOT + rel);
    let body = null;
    let status = 200;
    if (await file.exists()) {
      body = file;
    } else {
      // GitHub Pages: unknown paths get the project 404.html WITH status 404
      // (the SW's 404-detection relies on the status, not the body).
      body = Bun.file(ROOT + "404.html");
      status = 404;
      console.log(`[pages-sim] MISS ${url.pathname}`);
    }
    // Content type follows the SERVED file, not the requested path: the 404
    // fallback serves 404.html for extension-less deep links (/channels/@me)
    // — deriving the type from `rel` returned application/octet-stream, which
    // Chrome refuses to render as a document (ERR_INVALID_RESPONSE).
    const served = status === 404 ? "404.html" : rel;
    const ext = (served.match(/\.[a-z0-9]+$/) || [""])[0];
    const type = TYPES[ext] || "application/octet-stream";
    const headers: Record<string, string> = { "content-type": type };
    // Pages-accurate caching: hashed assets get a short max-age (GitHub Pages
    // default), 404 fallbacks carry NO long-lived caching (a negative cache
    // would poison the boot forever), documents are no-store.
    if (status === 404) {
      headers["cache-control"] = "no-store";
    } else if (rel.startsWith("/assets/") || rel.startsWith("/discord-assets/") || rel.startsWith("/vendor/") || rel.startsWith("/wasm/")) {
      headers["cache-control"] = "public, max-age=600";
    } else if (ext === ".html") {
      headers["cache-control"] = "no-store";
    }
    return new Response(body, { status, headers });
  },
});

console.log(`[pages-sim] serving ${ROOT} at http://localhost:${server.port}${BASE}/`);
