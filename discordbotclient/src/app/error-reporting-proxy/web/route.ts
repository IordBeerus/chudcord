// The Discord client posts client-error reports (Sentry envelopes) to
// /error-reporting-proxy/web — typically via navigator.sendBeacon, which the
// dbc-web.js URL-tagger cannot rewrite. Accept them and stash the payload in
// /tmp/dbc-client-errors.log so client-side boot failures are debuggable
// (the boot splash can hide thrown errors from the UI).
import { appendFile } from "node:fs/promises";

export const dynamic = "force-dynamic";

function discard() {
    return new Response(null, { status: 204 });
}

export async function POST(req: Request) {
    try {
        const body = await req.text();
        if (body) {
            const line = `[${new Date().toISOString()}] ${body.slice(0, 200000)}\n\n`;
            console.log("[error-report]", body.slice(0, 800).replace(/\s+/g, " "));
            try {
                await appendFile("/tmp/dbc-client-errors.log", line, "utf8");
            } catch {}
        }
    } catch {}
    return discard();
}

export async function GET() {
    return discard();
}
