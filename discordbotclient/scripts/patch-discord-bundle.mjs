// Builds the bot-patched main Discord bundle: public/assets/web.<hash>.dbc.js
//
// Patch 1 — bot READY check (desktop DiscordBotClient parity):
// The stock Discord web client logs out any account whose gateway READY
// payload has user.bot — the single check lives in the READY hydrater:
//
//     e.user.bot ? eH({type:"LOGOUT"}) : er.A.ready.measure(() => ...)
//
// The desktop DiscordBotClient keeps bot sessions alive by inverting exactly
// that check (VencordDBCPlugin string patch `(\w+)\.user\.bot\?` →
// `!$1.user.bot?`).
//
// Patch 2 — plaintext gateway (web relay parity):
// The stock web client connects with compress=zlib-stream and inflates every
// gateway frame. This deployment talks to the local discord-gateway-pipe
// relay, which forwards plain JSON text frames, so every connect attempt died
// with "A decompression error occurred" and the client reboot-looped on the
// boot splash. The bundle ships a built-in plaintext-gateway mode guarded by
// `isDiscordGatewayPlaintextSet(){return!1}` (Electron build flag): when true
// the client uses JSON encoding with NO compress param and a pass-through
// frame handler. Flipping it to !0 activates that mode.
//
// The patched file gets a NEW filename (.dbc2.js — bumped whenever the patch
// set changes, because /assets/* is served immutable-cached) so browsers that
// cached an older build re-fetch it; serveHtml.ts rewrites the HTML references.
//
// Usage: node scripts/patch-discord-bundle.mjs
import fs from "node:fs";
import path from "node:path";

const ASSETS = path.join(process.cwd(), "public", "assets");
const DBC_SUFFIX = ".dbc6.js";
// [source file, find, replacement] — keep in sync with serveHtml.ts.
const PATCHES = [
    [
        "web.6d63a33a2f3badf3.js",
        'e.user.bot?eH({type:"LOGOUT"})',
        '!e.user.bot?eH({type:"LOGOUT"})',
    ],
    [
        "web.6d63a33a2f3badf3.js",
        "static isDiscordGatewayPlaintextSet(){return!1}",
        "static isDiscordGatewayPlaintextSet(){return!0}",
    ],
    // Payload size bookkeeping (READY hydrater analytics): it measures fields
    // bot READY payloads legitimately lack (users/read_state are absent from
    // raw bot READYs), and JSON.stringify(undefined).length throws — crashing
    // the whole dispatch. The desktop VencordDBCPlugin stubs exactly these two
    // metrics to 0 ("empty payload size bookkeeping"). Mirrored here because
    // the shim's runtime patch machinery is disabled on this rspack build.
    [
        "web.6d63a33a2f3badf3.js",
        "users_size:JSON.stringify(E).length",
        "users_size:0",
    ],
    [
        "web.6d63a33a2f3badf3.js",
        "read_states_size:JSON.stringify(a).length",
        "read_states_size:0",
    ],
    // Guild hash-sync digest store: on GUILD_CREATE it throws when the payload
    // has no hash `properties` AND no cached digest for the guild — i.e. every
    // old-style (v9, full-object) GUILD_CREATE on a fresh boot. Seed the digest
    // from the full guild object (same builder CACHE_LOADED uses) instead of
    // killing the socket.
    [
        "web.6d63a33a2f3badf3.js",
        'GUILD_CREATE:(e,t)=>{let{guild:n}=e,i=t.get(n.id);if(null==n.properties&&null==i)throw Error("Guild data was missing from store, but hash was still available.");t.set(n.id,d.Wj(n,i))}',
        'GUILD_CREATE:(e,t)=>{let{guild:n}=e,i=t.get(n.id);if(null==n.properties&&null==i)t.set(n.id,d.$O(n));else t.set(n.id,d.Wj(n,i))}',
    ],
    // Patch 6 — message-load failure reporter (diagnostics):
    // LOAD_MESSAGES_FAILURE's onRejected discards the rejection reason, so a
    // client-side "Messages Failed To Load" is undebuggable server-side
    // (Sentry discards the event before send). Report the reason
    // (status/stack/url) to the local error-reporting route (the same one the
    // client's Sentry client_reports already use) before dispatching the
    // failure. Harmless when messages load fine — the branch only runs on
    // failure.
    [
        "web.6d63a33a2f3badf3.js",
        '()=>(eB.log(`Failed to fetch messages for ${t}`),o.h.dispatch({type:"LOAD_MESSAGES_FAILURE",channelId:t}),!1)',
        'e=>(function(){try{var n={type:"messages_load_failed",channelId:t,string:String(e)};if(e)for(var r of["message","name","status","statusText","url","code","stack"])try{if(null!=e[r])n[r]=String(e[r]).slice(0,1500)}catch(o){}fetch("/api/error-reporting-proxy/web",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(n)}).catch(function(){})}catch(o){}}(),eB.log(`Failed to fetch messages for ${t}`),o.h.dispatch({type:"LOAD_MESSAGES_FAILURE",channelId:t}),!1)',
    ],
];

// Apply ALL patches per file in one chained pass (each patch must match
// exactly once in the evolving content).

const byFile = new Map();
for (const [file, find, replace] of PATCHES) {
    if (!byFile.has(file)) byFile.set(file, []);
    byFile.get(file).push([find, replace]);
}

for (const [file, patches] of byFile) {
    const srcPath = path.join(ASSETS, file);
    const dstPath = srcPath.replace(/\.js$/, DBC_SUFFIX);
    let src = fs.readFileSync(srcPath, "utf8");
    for (const [find, replace] of patches) {
        const occurrences = src.split(find).length - 1;
        if (occurrences !== 1) {
            console.error(`[patch] ${file}: expected exactly 1 occurrence of ${JSON.stringify(find.slice(0, 60))}…, found ${occurrences} — aborting`);
            process.exit(1);
        }
        src = src.replace(find, replace);
    }
    fs.writeFileSync(dstPath, src);
    const origSize = fs.statSync(srcPath).size;
    const newSize = fs.statSync(dstPath).size;
    console.log(`[patch] ${file} -> ${path.basename(dstPath)} (${origSize} -> ${newSize} bytes, ${patches.length} patches)`);
}
console.log("[patch] done");
