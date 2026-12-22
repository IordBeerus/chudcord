/* Copyright Elysia © 2025. All rights reserved */

import { Router } from "express";
import fs from "node:fs";
import Util from "src/AppUtils/Utils";

const app = Router({ mergeParams: true });

// Message-list fixtures for the LOCAL e2e test environment (sentinel token
// only — never active in production): the test gateway mock's channels
// (9002/9003/9101) have no message store, so the client gets a fixture list
// instead of a proxied 401. All other channels proxy to Discord unchanged.
const MOCK_CHANNEL_IDS = new Set(["9002", "9003", "9101"]);
// Mock DM channel ids created by the sentinel-gated POST /users/@me/channels
// route (users/@me/channels.ts): "92" + last 3 digits of the recipient id.
const MOCK_DM_PATTERN = /^92\d{3}$/;

// Fixture member of the test gateway mock's guild 9001 (see
// discord-mock/index.ts USERS.helperBot). The mention message below gives the
// E2E a clickable @HelperBot mention — the entry point of the
// "mention → profile popout → DM a bot" flow.
const HELPER_BOT = {
    id: "1000000000000000110",
    username: "helperbot",
    global_name: "HelperBot",
    discriminator: "0",
    avatar: null,
    bot: true,
    public_flags: 0,
};

function mockMessage (id: string, channelId: string, author: object, content: string, extra: Record<string, unknown> = {}) {
    return {
        id,
        type: 0,
        channel_id: channelId,
        author,
        content,
        timestamp: "2025-01-02T00:00:00.000000+00:00",
        edited_timestamp: null,
        tts: false,
        mention_everyone: false,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        mentions: [] as any[],
        mention_roles: [],
        attachments: [],
        embeds: [],
        pinned: false,
        flags: 0,
        components: [],
        ...extra,
    };
}

const MOCK_MESSAGES: Record<string, unknown[]> = {
    "9002": [
        mockMessage("1000000000000000902", "9002", HELPER_BOT, "Hi! I'm a fixture bot — mention me and open my profile to test the DM flow."),
        mockMessage("1000000000000000903", "9002", HELPER_BOT, "Fixture message from HelperBot — click my avatar or name.", {
            // A bot author's message gets an interaction hint for free realism
            application_id: "1000000000000000110",
        }),
        mockMessage("1000000000000000904", "9002", HELPER_BOT, "", {
            embeds: [
                {
                    type: "rich",
                    title: "HelperBot",
                    description: "Fixture embed so the channel looks alive.",
                    color: 0x23a55a,
                },
            ],
        }),
        mockMessage("1000000000000000905", "9002", HELPER_BOT, "", {
            type: 7, // GUILD_MEMBER_JOIN — system message variant
            content: "joined the team",
        }),
    ],
};

function readSentinel (): string | null {
    try {
        return fs.readFileSync("/tmp/dbc-test-token", "utf8").trim() || null;
    } catch {
        return null;
    }
}

function isMockRequest (req: express.Request): boolean {
    const sentinel = readSentinel();
    const auth = String(req.headers.authorization ?? "")
        .replace(/^Bot\s*/i, "")
        .trim();
    if (!sentinel || auth !== sentinel) return false;
    const id = String(req.params.id ?? "");
    return MOCK_CHANNEL_IDS.has(id) || MOCK_DM_PATTERN.test(id);
}

app.get("/", (req, res) => {
    if (isMockRequest(req)) {
        return res.send(MOCK_MESSAGES[String(req.params.id)] ?? []);
    }
    return Util.proxy(req, res);
});

// POST echo for mock channels/DMs (sentinel only): lets the E2E exercise
// sending messages into a freshly created mock DM without touching Discord.
app.post("/", (req, res) => {
    if (!isMockRequest(req)) return Util.proxy(req, res);
    const channelId = String(req.params.id);
    Util.getDataFromRequest(req, res, (reqC, resC) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const body: any = (reqC as any).body ?? {};
        const messageId = String(BigInt(Date.now() - 1420070400000) << 22n) + "1";
        // The echo author is the logged-in mock bot (DemoBot), mirroring a real
        // message-create response — never the fixture bot.
        resC.send(
            mockMessage(messageId, channelId, { ...HELPER_BOT, id: "1000000000000000001", username: "DemoBot", global_name: "DemoBot", bot: true }, String(body.content ?? "")),
        );
    });
});

export default app;
