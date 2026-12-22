/* Copyright Elysia © 2025. All rights reserved */

import { Router } from "express";
import fs from "node:fs";
import Util from "src/AppUtils/Utils";

const app = Router({ mergeParams: true });

// Fixture user for the LOCAL e2e environment (see discord-mock/index.ts
// USERS.helperBot and channels/#id/messages fixtures). Sentinel-gated: only
// answers while /tmp/dbc-test-token exists AND the request carries that exact
// token — the file never exists in production, where this route proxies to
// Discord like any other id.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const FIXTURE_USER: any = {
    id: "1000000000000000110",
    username: "helperbot",
    global_name: "HelperBot",
    discriminator: "0",
    avatar: null,
    bot: true,
    bot_public: true,
    public_flags: 0,
    flags: 0,
    system: false,
    banner: null,
    accent_color: 0x23a55a,
    clan: null,
    primary_guild: null,
    avatar_decoration: null,
    avatar_decoration_data: null,
    bio: "",
};

export function isSentinelRequest (req: { headers: Record<string, unknown> }): boolean {
    let sentinel: string | null = null;
    try {
        sentinel = fs.readFileSync("/tmp/dbc-test-token", "utf8").trim() || null;
    } catch {
        sentinel = null;
    }
    if (!sentinel) return false;
    const auth = String(req.headers.authorization ?? "")
        .replace(/^Bot\s*/i, "")
        .trim();
    return auth === sentinel;
}

app.get("/", (req, res) => {
    if (!isSentinelRequest(req)) return Util.proxy(req, res);
    res.send(FIXTURE_USER);
});

export default app;

// reload marker 1792717800
