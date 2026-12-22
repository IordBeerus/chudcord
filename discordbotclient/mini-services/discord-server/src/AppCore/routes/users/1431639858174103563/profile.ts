/* Copyright Elysia © 2025. All rights reserved */

import { Router } from "express";
import Constants from "src/AppCore/Constants";
import Util from "src/AppUtils/Utils";

const app = Router({ mergeParams: true });

// Real public-profile data for 1431639858174103563 (fetched unauthenticated
// from Discord's public profile endpoint — no token involved). The welcome
// persona gets their REAL badges/connections, not the fake-profile set.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const REAL_BADGES: any[] = [
    {
        id: "quest_completed",
        description: "Completed a Quest",
        icon: "7d9ae358c8c5e118768335dbe68b4fb8",
        link: "https://discord.com/discovery/quests",
    },
    {
        id: "orb_profile_badge",
        description: "Collected the Orb Profile Badge",
        icon: "83d8a1eb09a8d64e59233eec5d4d5c2d",
    },
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const REAL_ACCOUNTS: any[] = [
    { type: "epicgames", id: "d209647a60d448ab93ab10b4e09fcec1", name: "Phant0m0565", verified: true },
    { type: "github", id: "297956591", name: "Phant0m0567", verified: true },
    {
        type: "steam",
        id: "76561198684306171",
        name: "aurelium.support",
        verified: true,
        metadata: { created_at: "2026-06-21T23:06:47", game_count: "-1", item_count_dota2: "-1", item_count_tf2: "-1" },
    },
];

const REAL_BIO =
    "mostly frontend dev, good with html, css, js, decent with react and scss.\nhttps://guns.lol/phant0m0565/\nhttps://discord.gg/D2WktEecNh";

app.get("/", (req, res) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const profile: any = Util.ProfilePatch(Constants.UserWelcome, null, null, REAL_BIO);
    profile.badges = REAL_BADGES;
    profile.connected_accounts = REAL_ACCOUNTS;
    profile.legacy_username = null;
    // No Nitro for this user — never fake premium on the real persona.
    profile.premium_since = null;
    profile.premium_guild_since = null;
    profile.premium_type = 0;
    profile.user_profile.pronouns = "He/Him";
    profile.user_profile.accent_color = 986147;
    res.send(profile);
});

export default app;
