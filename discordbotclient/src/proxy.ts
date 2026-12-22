import { NextRequest, NextResponse } from "next/server";

// (Next 16 "proxy" convention, formerly middleware.) The preview gateway only delivers document requests for "/" and URLs carrying
// ?XTransformPort= (page paths like /channels/@me or /login never reach this
// app untagged). So the Discord client HTML is served AT "/" — and, for
// reload-safety, at every SPA app path a user might reload on: dbc-web.js
// boots at /login (bot-token screen) and pushes clean, UNTAGGED app URLs via
// the History API, so a plain browser reload of /login or /channels/@me must
// render the client, not a 404.

// App shell paths the discord-server itself serves as client HTML (mirrors
// its fallback route list). Everything else (/, /api, /_next, /assets, …)
// keeps its normal Next.js behavior.
const APP_SHELL_RE = /^\/(login|register|app|popout)(\/|$)|^\/channels\//;

export function proxy(req: NextRequest) {
    const path = req.nextUrl.pathname;
    if (path === "/" || APP_SHELL_RE.test(path)) {
        const url = req.nextUrl.clone();
        url.pathname = "/client";
        return NextResponse.rewrite(url);
    }
    return NextResponse.next();
}

export const config = {
    matcher: ["/", "/login", "/register", "/app", "/popout", "/login/:path*", "/register/:path*", "/app/:path*", "/popout/:path*", "/channels/:path*"],
};
