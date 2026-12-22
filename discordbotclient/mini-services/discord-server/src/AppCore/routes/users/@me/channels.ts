/* Copyright Elysia © 2025. All rights reserved */

import { Router } from "express";
import fs from "node:fs";
import Constants from "src/AppCore/Constants";
import Util from "src/AppUtils/Utils";

const app = Router({ mergeParams: true });

// Create/open a DM channel (POST {recipients: [userId]}).
//
// The 2025 web client uses this endpoint for the whole "DM a user" surface:
// the profile-popout message box, mention/avatar popouts, the context menu
// "Message" action, /msg — everything funnels into POST /users/@me/channels.
// The upstream Electron app has no local handler, so these requests fall
// through to the Discord proxy. That stays EXACTLY the same for real tokens.
//
// LOCAL e2e ONLY: when the request carries the sentinel test token
// (/tmp/dbc-test-token — a file that never exists in production), we answer
// from a tiny in-memory DM store so the E2E can exercise the full
// mention → popout → DM flow without touching Discord. Any other request is
// proxied to Discord verbatim, byte-for-byte as before.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const FIXTURE_USERS: Record<string, any> = {
    // HelperBot — the fixture bot member of mock guild 9001.
    "1000000000000000110": {
        id: "1000000000000000110",
        username: "helperbot",
        global_name: "HelperBot",
        discriminator: "0",
        avatar: null,
        bot: true,
        bot_public: true,
        public_flags: 0,
        flags: 0,
    },
};

// sentinel → (recipientId → channel)
const mockDmStore = new Map<string, Map<string, Record<string, unknown>>>();

function readSentinel (): string | null {
    try {
        return fs.readFileSync("/tmp/dbc-test-token", "utf8").trim() || null;
    } catch {
        return null;
    }
}

function mockDmId (recipientId: string): string {
    // Deterministic, numeric, unique per recipient (mirrors Discord's
    // user-pair channel id semantics closely enough for the client).
    return "92" + recipientId.slice(-3).padStart(3, "0");
}

app.post("/", (req, res) => {
    const auth = String((req.headers.authorization as string) ?? "")
        .replace(/^Bot\s*/i, "")
        .trim();
    const sentinel = readSentinel();

    if (!sentinel || auth !== sentinel) {
        // Production path — proxy to Discord exactly as before this route
        // existed (the Electron app never handled it locally either).
        return Util.proxy(req, res);
    }

    Util.getDataFromRequest(req, res, (reqC, resC) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const body: any = (reqC as any).body ?? {};
        const recipients: string[] = Array.isArray(body.recipients) ? body.recipients.map(String) : [];
        if (recipients.length !== 1) {
            // Group DMs are out of scope for the fixture store.
            return resC.status(400).send({ message: "Invalid Recipients", code: 50035 });
        }
        const recipientId = recipients[0];
        let store = mockDmStore.get(sentinel);
        if (!store) {
            store = new Map();
            mockDmStore.set(sentinel, store);
        }
        const existing = store.get(recipientId);
        if (existing) return resC.send(existing);

        // Recipient user: fixture if known, otherwise a benign synthetic user
        // so arbitrary ids still open a DM in mock mode.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const recipientUser: any = FIXTURE_USERS[recipientId] ?? {
            id: recipientId,
            username: `user-${recipientId.slice(-4)}`,
            global_name: `User ${recipientId.slice(-4)}`,
            discriminator: "0",
            avatar: null,
            bot: false,
            public_flags: 0,
            flags: 0,
        };
        const channel = {
            id: mockDmId(recipientId),
            type: 1, // DM
            recipients: [recipientUser],
            last_message_id: null,
            flags: 0,
        };
        store.set(recipientId, channel);
        return resC.send(channel);
    });
});

// GET /users/@me/channels — only answered in mock mode (the client fetches
// the DM list on boot for some surfaces). Real tokens keep proxying via the
// fallback, so no explicit handler is registered for them: we answer mock
// requests and let everything else fall through by calling the proxy only
// when sentinel-gated... except express requires a response, so for non-mock
// GETs we proxy too (identical behavior to having no route at all).
app.get("/", (req, res) => {
    const auth = String((req.headers.authorization as string) ?? "")
        .replace(/^Bot\s*/i, "")
        .trim();
    const sentinel = readSentinel();
    if (!sentinel || auth !== sentinel) return Util.proxy(req, res);

    const store = mockDmStore.get(sentinel);
    return res.send(store ? [...store.values()] : []);
});

// Keep Constants import used (route files conventionally pin the import for
// the UserAgent header in proxied requests).
void Constants;

export default app;
