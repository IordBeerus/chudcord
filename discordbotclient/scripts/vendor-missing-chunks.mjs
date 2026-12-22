/*
 * vendor-missing-chunks.mjs — downloads chunk files that the vendored crawl
 * missed but the client build can lazy-load, from Discord's own asset host,
 * into public/assets/. Takes filenames on argv or from a log file (one
 * /chudcord/assets/<name> path or bare filename per line).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(root, "public", "assets");
const args = process.argv.slice(2);

let names = [];
for (const a of args) {
    if (a.startsWith("@")) {
        const lines = fs.readFileSync(a.slice(1), "utf8").split("\n");
        for (const line of lines) {
            const t = line.trim();
            if (!t) continue;
            const m = t.match(/assets\/([A-Za-z0-9._-]+)$/) || t.match(/^([A-Za-z0-9._-]+\.(?:js|css|svg|png|woff2|mp3|webm|wasm))$/);
            if (m) names.push(m[1]);
        }
    } else {
        names.push(a);
    }
}
names = [...new Set(names)];
if (!names.length) {
    console.error("no filenames given (argv or @logfile)");
    process.exit(1);
}

let ok = 0;
let fail = [];
const CONCURRENCY = 8;
async function worker(queue) {
    while (queue.length) {
        const name = queue.shift();
        const dst = path.join(OUT_DIR, name);
        if (fs.existsSync(dst)) { ok++; continue; }
        try {
            const res = await fetch(`https://discord.com/assets/${name}`);
            if (!res.ok) { fail.push(`${name} http ${res.status}`); continue; }
            const bytes = Buffer.from(await res.arrayBuffer());
            if (bytes.length === 0) { fail.push(`${name} empty`); continue; }
            fs.writeFileSync(dst, bytes);
            ok++;
        } catch (e) {
            fail.push(`${name} ${String(e).slice(0, 80)}`);
        }
    }
}
const queue = [...names];
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker(queue)));
console.log(`[vendor] ok=${ok}/${names.length} into ${OUT_DIR}`);
if (fail.length) {
    console.log(`[vendor] failed (${fail.length}):`);
    for (const f of fail) console.log("  -", f);
    process.exitCode = 2;
}
