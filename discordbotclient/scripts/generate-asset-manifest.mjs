// generate-asset-manifest.mjs — bakes the "Discord package" manifest.
//
// The whole Discord web client (JS chunks, CSS, fonts, icons) is served
// locally from public/ (assets/, discord-assets/, discord.css, logo.svg,
// icons/). This script walks those files, hashes every one with SHA-256 and
// writes public/dbc-package.json — the content-addressed manifest the browser
// package installer (public/dbc-web.js) uses to prefetch + integrity-verify
// the full client into a dedicated Service-Worker cache so the app runs
// 100% offline and boots instantly on every load.
//
// Run:  bun scripts/generate-asset-manifest.mjs
// Re-run whenever the client snapshot under public/assets changes.

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const PUBLIC_DIR = path.resolve(process.cwd(), "public");

// url path -> absolute file path
const files = new Map();

function walkDir(relDir, urlPrefix) {
    const abs = path.join(PUBLIC_DIR, relDir);
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
        const rel = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) {
            walkDir(rel, urlPrefix);
        } else {
            files.set(`${urlPrefix}/${entry.name}`, path.join(PUBLIC_DIR, rel));
        }
    }
}

// 1. The client content itself (hashed filenames — immutable content).
walkDir("assets", "/assets");
walkDir("discord-assets", "/discord-assets");

// 2. Shell content the package should also guarantee (fixed names).
for (const extra of [
    "/discord.css",
    "/logo.svg",
    "/wasm/discord-core.wasm",
    "/icons/icon.svg",
    "/icons/icon-192.png",
    "/icons/icon-512.png",
    "/icons/maskable-192.png",
    "/icons/maskable-512.png",
    "/icons/apple-touch-icon.png",
]) {
    const abs = path.join(PUBLIC_DIR, extra);
    try {
        statSync(abs);
        files.set(extra, abs);
    } catch {
        console.warn(`[manifest] missing optional file: ${extra}`);
    }
}

// 3. Hash everything. Small-first order: the browser installer iterates in
// this sequence so early progress is visible while the big JS chunks stream.
const entries = [];
for (const [url, abs] of files) {
    const bytes = readFileSync(abs);
    entries.push({
        u: url,
        h: createHash("sha256").update(bytes).digest("hex"),
        s: bytes.length,
    });
}
entries.sort((a, b) => a.s - b.s || (a.u < b.u ? -1 : 1));

// 4. Package digest — hash over the sorted manifest lines. Stored client-side
// to decide between the fast path (digest unchanged -> skip) and an
// incremental reconcile (new digest -> verify/install what moved).
const digest = createHash("sha256")
    .update(entries.map(e => `${e.u} ${e.h}\n`).join(""))
    .digest("hex");

const totalBytes = entries.reduce((acc, e) => acc + e.s, 0);
const manifest = {
    v: 1,
    generatedAt: new Date().toISOString(),
    digest,
    count: entries.length,
    totalBytes,
    files: entries,
};

writeFileSync(path.join(PUBLIC_DIR, "dbc-package.json"), JSON.stringify(manifest));
console.log(
    `[manifest] ${entries.length} files, ${(totalBytes / 1048576).toFixed(1)} MB, digest ${digest.slice(0, 16)}… -> public/dbc-package.json`,
);
