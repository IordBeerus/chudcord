/* Copyright Elysia © 2025. All rights reserved */

import { APIApplication, APIGuildMember, APIUser } from "discord-api-types/v10";
import { net } from "electron";
import { Request, Router } from "express";
import Constants from "src/AppCore/Constants";
import Util from "src/AppUtils/Utils";

const app = Router({ mergeParams: true });

// Bot users: real Discord's /users/:id/profile response carries the owning
// `application` object (the client's bot popout reads it — PROFILE_FETCH_SUCCESS
// does `{user, application} = userProfile; user.bot && application != null && …`
// in the web bundle). The plain /users/:id endpoint never includes it, so fetch
// the public application data and merge it in. Bounded: a popout must never
// hang on this; on failure a minimal application is synthesized from the user.
async function attachBotApplication (
    req: Request<{ id: string }>,
    user: APIUser,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    profile: any,
): Promise<void> {
    let appData: Partial<APIApplication> | null = null;
    try {
        const res = await fetch(`https://canary.discord.com/api/v9/applications/${user.id}/rpc`, {
            headers: {
                authorization: String(req.headers.authorization ?? ""),
                "user-agent": Constants.UserAgentDiscordBot,
            },
            signal: AbortSignal.timeout(5_000),
        });
        if (res.ok) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const data: any = await res.json();
            // Whitelist — the client builds an Application record from this.
            appData = {
                id: String(data.id ?? user.id),
                name: typeof data.name === "string" ? data.name : undefined,
                icon: data.icon ?? null,
                description: typeof data.description === "string" ? data.description : "",
                summary: typeof data.summary === "string" ? data.summary : "",
                hook: !!data.hook,
                bot_public: data.bot_public ?? true,
                bot_require_code_grant: !!data.bot_require_code_grant,
                verify_key: typeof data.verify_key === "string" ? data.verify_key : "",
                flags: Number(data.flags ?? 0),
                custom_install_url: data.custom_install_url ?? null,
                install_params: data.install_params ?? null,
                role_connections_verification_url: data.role_connections_verification_url ?? null,
                tags: Array.isArray(data.tags) ? data.tags : [],
                integration_types_config: data.integration_types_config ?? {},
            };
        }
    } catch {
        // fall through to the synthesized application
    }
    if (!appData) {
        appData = {
            id: user.id,
            name: user.global_name ?? user.username,
            icon: user.avatar,
            description: "",
            summary: "",
            bot_public: true,
            bot_require_code_grant: false,
            verify_key: "",
            flags: 0,
        };
    }
    profile.application = appData;
    // On real Discord a bot's popout "About Me" is the application description.
    if (appData.description && !profile.user_profile?.bio) {
        profile.user_profile = profile.user_profile ?? {};
        profile.user_profile.bio = appData.description;
    }
}

app.get("/", async (req: Request<{ id: string }>, res) => {
    const { guild_id } = req.query;
    let guild_member: APIGuildMember | null = null;
    const botId = Util.getIDFromToken(req.headers.authorization);
    const isCurrentUser = req.params.id === botId;
    if (guild_id) {
        if (isCurrentUser) {
            // ??? https://canary.discord.com/api/v9/users/@me/guilds/${guild_id}/member
            const body: Record<string, unknown> = {
                avatar_decoration_id: null,
            };
            // ??? monkey patching — a self-profile popout must NEVER hang the
            // whole route on this optional enrichment (guilds where the bot
            // cannot PATCH its own member would otherwise stall the request).
            guild_member = await net
                .fetch(`https://canary.discord.com/api/v10/guilds/${guild_id}/members/@me`, {
                    headers: {
                        authorization: req.headers.authorization,
                        "user-agent": Constants.UserAgentDiscordBot,
                        "Content-Type": "application/json",
                    } as Record<string, string>,
                    method: "PATCH",
                    body: JSON.stringify(body),
                })
                .then(r => r.json() as Promise<APIGuildMember>)
                .catch(() => null);
        } else {
            guild_member = await net
                .fetch(`https://canary.discord.com/api/v9/guilds/${guild_id}/members/${req.params.id}`, {
                    headers: {
                        authorization: req.headers.authorization,
                        "user-agent": Constants.UserAgentDiscordBot,
                    } as Record<string, string>,
                })
                .then(r => r.json() as Promise<APIGuildMember>)
                .catch(() => null);
        }
    }
    let bio: string | null = null;
    if (isCurrentUser) {
        // Using bio from applications/@me
        try {
            const applicationData = await net
                .fetch("https://canary.discord.com/api/v9/applications/@me", {
                    headers: {
                        Authorization: req.headers.authorization,
                        "User-Agent": Constants.UserAgentDiscordBot,
                    } as Record<string, string>,
                })
                .then(resF => {
                    return resF.json() as Promise<APIApplication>;
                });
            bio = applicationData.description;
        } catch (err) {
            console.error("Error fetching application data:", err);
        }
    }
    try {
        const d = await net
            .fetch("https://canary.discord.com/api/v9/users/" + req.params.id, {
                headers: {
                    authorization: req.headers.authorization,
                    "user-agent": Constants.UserAgentDiscordBot,
                } as Record<string, string>,
            })
            .then(r => {
                if (!r.ok) throw new Error(`Discord API ${r.status}`);
                return r.json() as Promise<APIUser>;
            });
        const profile = Util.ProfilePatch(d, guild_member, (guild_id as string) ?? null, bio);
        if (d.bot) await attachBotApplication(req, d, profile);
        res.send(profile);
    } catch (err) {
        console.error("Error fetching user profile (/:id):", err);
        if (!res.headersSent) res.status(500).send({ message: "Internal Server Error" });
    }
});

app.patch("/", (req, res) => {
    req.url = "/api/v9/users/@me";
    return Util.proxy(req, res);
});

export default app;
