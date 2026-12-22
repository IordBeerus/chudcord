/* Copyright Elysia © 2025. All rights reserved */

import { Router } from "express";
import fs from "node:fs";
import Util from "src/AppUtils/Utils";

const app = Router({ mergeParams: true });

// Channel fixtures for the LOCAL e2e test environment — these mirror the test
// gateway mock (discord-gateway-pipe/test-mock-upstream.ts: guilds 9001/9100).
// They are ONLY served when the request carries the sentinel token from
// /tmp/dbc-test-token (a file that never exists in production); every other
// request proxies to Discord unchanged, exactly like before this route
// existed. Without the fixture the client's GET /channels/:id 401s and the
// channel view never finishes loading (member list never subscribes).
const MOCK_CHANNELS: Record<string, unknown> = {
    "9002": {
        id: "9002",
        type: 0,
        guild_id: "9001",
        name: "general",
        position: 0,
        parent_id: null,
        topic: "Welcome to the demo community!",
        last_message_id: "1000000000000000999",
        rate_limit_per_user: 0,
        permission_overwrites: [],
        flags: 0,
    },
    "9003": {
        id: "9003",
        type: 0,
        guild_id: "9001",
        name: "dev-talk",
        position: 1,
        parent_id: null,
        topic: "Engineering chatter",
        last_message_id: "1000000000000000999",
        rate_limit_per_user: 0,
        permission_overwrites: [],
        flags: 0,
    },
    "9101": {
        id: "9101",
        type: 0,
        guild_id: "9100",
        name: "lobby",
        position: 0,
        parent_id: null,
        topic: "Say hi",
        last_message_id: "1000000000000000999",
        rate_limit_per_user: 0,
        permission_overwrites: [],
        flags: 0,
    },
};

app.get("/", (req, res) => {
    let sentinel: string | null = null;
    try {
        sentinel = fs.readFileSync("/tmp/dbc-test-token", "utf8").trim() || null;
    } catch {
        sentinel = null;
    }
    const auth = String(req.headers.authorization ?? "")
        .replace(/^Bot\s*/i, "")
        .trim();
    const fixture = sentinel && auth === sentinel ? MOCK_CHANNELS[String(req.params.id)] : null;
    if (fixture !== null && fixture !== undefined) {
        return res.send(fixture);
    }
    return Util.proxy(req, res);
});

// No catch-all: deeper paths (messages, threads, ...) must fall through to
// their own routes / the proxy.

export default app;
