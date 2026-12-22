import { NextRequest } from "next/server";
import { proxyDiscordCdn, type DiscordCdnCtx } from "../../../lib/discordCdn";

// Public Discord CDN passthrough — see src/lib/discordCdn.ts.
export const GET = (req: NextRequest, ctx: DiscordCdnCtx) => proxyDiscordCdn(req, ctx, "avatar-decoration-presets");
export const HEAD = (req: NextRequest, ctx: DiscordCdnCtx) => proxyDiscordCdn(req, ctx, "avatar-decoration-presets");
