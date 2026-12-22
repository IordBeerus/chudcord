/* Copyright Elysia © 2025. All rights reserved */

import { Router } from "express";
import fs from "node:fs";
import Util from "src/AppUtils/Utils";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
import { FIXTURE_USER, isSentinelRequest } from "./index";

const app = Router({ mergeParams: true });

// Fixture profile for the LOCAL e2e environment (sentinel-gated — see
// index.ts). Mirrors what Discord returns for a BOT user's profile: real bot
// profiles carry the owning `application` object (the client's bot popout
// reads it, see PROFILE_FETCH_SUCCESS in the web bundle).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const FIXTURE_APPLICATION: any = {
    id: "1000000000000000110",
    name: "HelperBot",
    icon: null,
    description: "Fixture bot used by the local end-to-end tests.",
    summary: "",
    type: null,
    hook: true,
    bot_public: true,
    bot_require_code_grant: false,
    verify_key: "x",
    flags: 0,
};

app.get("/", (req, res) => {
    if (!isSentinelRequest(req)) return Util.proxy(req, res);
    const profile = Util.ProfilePatch(FIXTURE_USER, null, null, null);
    // Real Discord includes the application object for bot profiles.
    profile.application = FIXTURE_APPLICATION;
    // Bots are never premium.
    profile.premium_since = null;
    profile.premium_guild_since = null;
    res.send(profile);
});

export default app;
