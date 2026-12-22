import { NextRequest } from "next/server";

// REST proxy — mirrors the original DiscordBotClient's APIServer: it forwards
// every client request to Discord with the bot token attached, so the browser
// never talks to discord.com directly (no CORS, no token leaks).
//
// Same behavior as the Electron app:
//   • Authorization: Bot <token>
//   • User-Agent: DiscordBot (https://github.com/aiko-chan-ai/DiscordBotClient, v3)
//   • API v10 (the original also registers /api/v9 → v10 equivalents)
//   • single 429 retry honoring retry_after
//
// Demo mode: the token "demo" is routed to the local mock Discord server so
// the UI can be explored without a real bot.

const DISCORD_API = process.env.DISCORD_API_BASE ?? "https://discord.com/api";
const MOCK_API = process.env.MOCK_API_BASE ?? "http://127.0.0.1:3030/api";
const DEMO_TOKEN = "demo";
const UA = "DiscordBot (https://github.com/aiko-chan-ai/DiscordBotClient, v3)";

type Ctx = { params: Promise<{ path: string[] }> };

async function handle(req: NextRequest, ctx: Ctx) {
  const token = req.headers.get("x-discord-token");
  if (!token) {
    return Response.json({ message: "Missing bot token", code: 0 }, { status: 401 });
  }

  const { path } = await ctx.params;
  const isDemo = token === DEMO_TOKEN;
  const base = isDemo ? MOCK_API : DISCORD_API;
  const target = `${base}/v10/${path.join("/")}${req.nextUrl.search}`;

  const headers: Record<string, string> = {
    Authorization: `Bot ${token}`,
    "User-Agent": UA,
    Accept: "application/json",
  };
  const ct = req.headers.get("content-type");
  if (ct) headers["Content-Type"] = ct;
  const reason = req.headers.get("x-audit-reason");
  if (reason) headers["X-Audit-Log-Reason"] = encodeURIComponent(reason);

  const method = req.method.toUpperCase();
  let body: ArrayBuffer | undefined;
  if (method !== "GET" && method !== "HEAD") {
    body = await req.arrayBuffer();
  }

  const doFetch = () =>
    fetch(target, { method, headers, body, cache: "no-store" }).catch((err) => {
      throw new Error(`upstream-unreachable: ${String(err)}`);
    });

  let res: Response;
  try {
    res = await doFetch();
  } catch {
    return Response.json(
      {
        message: isDemo
          ? "The demo server is not running."
          : "Could not reach discord.com from the server. Check your network and try again.",
        code: 0,
      },
      { status: 502 }
    );
  }

  // Handle rate limits with a single retry (same as the original client)
  if (res.status === 429) {
    const data = (await res.json().catch(() => null)) as { retry_after?: number } | null;
    const retryAfter = Math.min(Number(data?.retry_after ?? 1), 5);
    await new Promise((r) => setTimeout(r, retryAfter * 1000));
    try {
      res = await doFetch();
    } catch {
      return Response.json({ message: "Rate limited and retry failed.", code: 0 }, { status: 502 });
    }
  }

  const out = new Headers();
  out.set("content-type", res.headers.get("content-type") ?? "application/json");
  out.set("cache-control", "no-store");
  return new Response(res.body, { status: res.status, headers: out });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
