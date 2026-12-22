import { NextRequest } from "next/server";

// Public Discord CDN passthrough for asset paths the client derives from
// CDN_HOST (serveHtml rewrites CDN_HOST to this origin). Requests arrive as
// e.g. /avatars/<id>/<hash>.png?size=80 and are forwarded verbatim to
// cdn.discordapp.com. Everything under these prefixes is unauthenticated
// public content, and the object hash is part of the URL, so responses are
// effectively immutable and safe to cache hard.
//
// A 404 from the CDN is passed through as-is: the client treats a failed
// avatar/decoration load as "use the default asset", never as an error.

const CDN_BASE = process.env.DISCORD_CDN_BASE ?? "https://cdn.discordapp.com";

type Ctx = { params: Promise<{ path: string[] }> };

// `prefix` is the mount segment (e.g. "badge-icons"): Next's [...path] param
// only carries segments AFTER the route folder, so it must be re-added to
// rebuild the true CDN path.
export async function proxyDiscordCdn(req: NextRequest, ctx: Ctx, prefix: string): Promise<Response> {
  const { path } = await ctx.params;
  const target = `${CDN_BASE}/${prefix}/${path.join("/")}${req.nextUrl.search}`;
  try {
    const upstream = await fetch(target, {
      method: req.method === "HEAD" ? "HEAD" : "GET",
      headers: {
        // Forward the BROWSER user-agent: the CDN sits behind Cloudflare and
        // rejects non-browser UAs on some prefixes (clan-badges/badge-icons
        // 403 with the bot UA, while avatars pass). The real client always
        // fetches these with a normal browser UA, so mirror it.
        "user-agent": req.headers.get("user-agent") ?? "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        accept: req.headers.get("accept") ?? "*/*",
      },
      cache: "no-store",
    });
    const headers = new Headers();
    const ct = upstream.headers.get("content-type");
    const cl = upstream.headers.get("content-length");
    if (ct) headers.set("content-type", ct);
    if (cl) headers.set("content-length", cl);
    headers.set("cache-control", "public, max-age=604800, immutable");
    headers.set("access-control-allow-origin", "*");
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch {
    return new Response("cdn upstream unreachable", { status: 502 });
  }
}

export type DiscordCdnCtx = Ctx;
