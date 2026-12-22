import { NextRequest } from "next/server";
// Ported from the repo's APIServer; lives in mini-services (excluded from the
// root tsconfig program, but bundled fine at runtime).
import { serveDiscordHtml } from "../../../mini-services/discord-server/src/web/serveHtml";

// Internal document route: serves the real Discord web client HTML (snapshot)
// with GLOBAL_ENV rewritten against the incoming host. The middleware rewrites
// "/" here so the preview environment — which only delivers "/" — boots the
// whole client from the root URL. Not linked anywhere; it is an internal
// render target.

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
    try {
        const html = serveDiscordHtml({
            headers: { host: req.headers.get("host") ?? "localhost" },
            path: "/channels/@me",
        });
        return new Response(html, {
            status: 200,
            headers: {
                "content-type": "text/html; charset=utf-8",
                "cache-control": "no-store, must-revalidate",
            },
        });
    } catch (err) {
        // Transient backend failure — self-retry instead of a dead error page.
        console.error("[client-route] failed to serve Discord HTML:", err);
        return new Response(
            `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="2"><title>Loading…</title></head><body style="background:#313338;color:#b5bac1;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0">Loading…</body></html>`,
            { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }
        );
    }
}
