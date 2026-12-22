/* Web addition: bot token validation + intents computation, used by the
   window.BotClientNative bridge in dbc-web.js (same logic as the desktop
   app's IPCEvent.GetBotInfo handler). */
import { ApplicationFlags, GatewayIntentBits } from "discord-api-types/v10";
import { Router } from "express";
import Constants from "src/AppCore/Constants";
import Util from "src/AppUtils/Utils";

const app = Router({ mergeParams: true });

app.post("/", (req, res) => {
    Util.getDataFromRequest(req, res, async (reqC, resC) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const body: any = (reqC as any).body || {};
        const token = String(body.token || "").replace(/^(Bot|Bearer)\s*/i, "").trim();
        if (!token) {
            return resC.send({ success: false, message: "No token provided" });
        }
        try {
            const r = await fetch("https://canary.discord.com/api/v9/applications/@me?with_counts=true", {
                headers: {
                    authorization: `Bot ${token}`,
                    "user-agent": Constants.UserAgentDiscordBot,
                },
            });
            if (!r.ok) {
                return resC.send({
                    success: false,
                    message: r.status === 401 ? "Invalid bot token." : `Discord API ${r.status}`,
                });
            }
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const data: any = await r.json();
            const flags = Number(data.flags ?? 0);
        const has = (bit: number) => (flags & bit) !== 0;
            const skipIntents = new Set<GatewayIntentBits>([
                GatewayIntentBits.GuildPresences,
                GatewayIntentBits.GuildMembers,
                GatewayIntentBits.MessageContent,
            ]);
            if (has(ApplicationFlags.GatewayPresence) || has(ApplicationFlags.GatewayPresenceLimited)) {
                skipIntents.delete(GatewayIntentBits.GuildPresences);
            }
            if (has(ApplicationFlags.GatewayGuildMembers) || has(ApplicationFlags.GatewayGuildMembersLimited)) {
                skipIntents.delete(GatewayIntentBits.GuildMembers);
            }
            if (has(ApplicationFlags.GatewayMessageContent) || has(ApplicationFlags.GatewayMessageContentLimited)) {
                skipIntents.delete(GatewayIntentBits.MessageContent);
            }
            let intents = 0;
            for (const bit of Object.values(GatewayIntentBits)) {
                if (!skipIntents.has(bit as GatewayIntentBits)) intents |= bit as number;
            }
            const allShards =
                Math.ceil(((data.bot_approximate_guild_count ?? data.approximate_guild_count ?? 0) as number) / 100) || 1;
            return resC.send({ success: true, data, intents, allShards });
        } catch (err) {
            return resC.send({
                success: false,
                message: err instanceof Error ? err.message : "validation failed",
            });
        }
    });
});

export default app;
