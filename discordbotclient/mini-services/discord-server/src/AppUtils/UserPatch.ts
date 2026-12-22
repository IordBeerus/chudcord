/* Copyright Elysia © 2025. All rights reserved */

import { APIUser } from "discord-api-types/v10";

export default {
    // Welcome-DM persona — the "starting DM" conversation is with this user
    // (channel 1000000000000000000, see AppUtils/SystemMessages.ts).
    // REAL Discord user: every field below (username, display name, avatar,
    // avatar decoration, clan tag + badge, accent color, bio) is copied from
    // their public profile — fetched unauthenticated, no token involved.
    "1431639858174103563": {
        id: "1431639858174103563",
        username: "phant0m0565",
        global_name: "GrumpyKitten863 🎃",
        avatar: "28c3cba488689c21073fae95cbcc17a7",
        avatar_decoration: null,
        avatar_decoration_data: {
            asset: "a_9532e6bc08133eb1401c654a4f1a800e",
            sku_id: "1332505467980873728",
            expires_at: null,
        },
        discriminator: "0",
        public_flags: 0,
        flags: 0,
        bot: false,
        system: false,
        banner: null,
        accent_color: 986147,
        banner_color: "#0f0c23",
        clan: {
            identity_guild_id: "1019789934246252655",
            identity_enabled: true,
            tag: "YCG",
            badge: "bdf7998de2b7f8d2153aa572b8cf2e82",
        },
        primary_guild: {
            identity_guild_id: "1019789934246252655",
            identity_enabled: true,
            tag: "YCG",
            badge: "bdf7998de2b7f8d2153aa572b8cf2e82",
        },
        bio: "mostly frontend dev, good with html, css, js, decent with react and scss.\nhttps://guns.lol/phant0m0565/\nhttps://discord.gg/D2WktEecNh",
    } as unknown as APIUser,
    "1056491867375673424": {
        id: "1056491867375673424",
        username: "aiko-chan-ai",
        global_name: "Elysia",
        avatar: "93fb88f6b8c0a2a33c437d0fff4c6625",
        avatar_decoration: null,
        discriminator: "0000",
        public_flags: 1,
        flags: 1,
        bot: true,
        system: true,
        banner: null,
        accent_color: null,
    },
} as Record<string, APIUser>;
