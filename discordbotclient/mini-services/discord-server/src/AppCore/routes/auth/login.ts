/* Web addition: intercept the client's login request.

   TWO session kinds:

   1. BOT TOKEN (password field looks like a Discord token) — validated with
      the `Bot ` prefix and answered with a Discord-compatible login response
      so the real login form works with bot accounts (the desktop app replaces
      this form via the Vencord plugin; on web we handle it here).

   2. HUMAN EMAIL + PASSWORD (anything else) — forwarded VERBATIM to Discord's
      real auth/login endpoint. The response (token, MFA ticket, captcha
      challenge, rate limit, invalid-credential error) is forwarded verbatim
      too, so the real client renders every one of those flows natively. The
      shim stays out of the way for human sessions (no dbcBotLogin hijack —
      the client continues its own native post-login flow).

   Every response also carries dbc_* gateway metadata consumed by dbc-web.js:
   bot responses get computed intents/shard/botId; human responses get
   dbc_kind:"user" (the user gateway needs NO intents — it receives presence
   and member data natively). Token kinds are recorded in the TokenKinds
   registry so the REST proxy knows to send `Bot <token>` for bots and the raw
   token for humans.

   The response metadata is stamped onto the client's IDENTIFY frame by the
   shim — the gateway pipe consumes it WITHOUT any outbound request of its
   own. Rationale: on the published FC runtime, promise continuations inside
   Bun.serve websocket callbacks never resume, so the pipe's old
   validate-via-REST identify path hung every session. Doing the computation
   HERE (an express request handler, where outbound fetch demonstrably works
   on every runtime) keeps the WS path completely network-free. */
import { Router } from "express";
import type { Response as ExpressResponse } from "express";
import fs from "node:fs";
import { ApplicationFlags, GatewayIntentBits } from "discord-api-types/v10";
import Constants from "src/AppCore/Constants";
import Util from "src/AppUtils/Utils";
import { setTokenKind } from "src/AppUtils/TokenKinds";

const app = Router({ mergeParams: true });

// Same token regex as VencordDBCPlugin
const RegExToken = /(mfa\.[a-z0-9_-]{20,})|([a-z0-9_-]{23,28}\.[a-z0-9_-]{6,7}\.[a-z0-9_-]{27})/i;

// Shard math mirrors the pipe (GUILDS_PER_SHARD = 100).
const GUILDS_PER_SHARD = 100;

// Allowed-intents computation — a faithful port of the pipe's former
// getBotInfo() logic (privileged intents only when the application flag
// allows them).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function computeDbcAuth(appData: any): { intents: number; shards: number } {
    const flags = Number(appData?.flags ?? 0);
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
        Math.ceil(
            (Number(appData?.bot_approximate_guild_count ?? appData?.approximate_guild_count ?? 0) || 0) / GUILDS_PER_SHARD,
        ) || 1;
    return { intents, shards: allShards };
}

// Short-lived cache so repeat logins skip the extra round trip.
const dbcAuthCache = new Map<string, { auth: { intents: number; shards: number } | null; expires: number }>();

async function fetchDbcAuth(token: string): Promise<{ intents: number; shards: number } | null> {
    const cached = dbcAuthCache.get(token);
    if (cached && cached.expires > Date.now()) return cached.auth;
    // Bounded: login must never hang on this (a tarpitted endpoint would
    // otherwise stall the very request the user is waiting on). On failure we
    // simply omit the metadata — the pipe forwards the IDENTIFY with a safe
    // default intents mask and Discord validates the token itself.
    try {
        const res = await fetch("https://canary.discord.com/api/v9/applications/@me?with_counts=true", {
            headers: { authorization: `Bot ${token}`, "user-agent": Constants.UserAgentDiscordBot },
            signal: AbortSignal.timeout(4_000),
        });
        if (!res.ok) {
            dbcAuthCache.set(token, { auth: null, expires: Date.now() + 60_000 });
            return null;
        }
        const auth = computeDbcAuth(await res.json());
        dbcAuthCache.set(token, { auth, expires: Date.now() + 10 * 60_000 });
        return auth;
    } catch {
        dbcAuthCache.set(token, { auth: null, expires: Date.now() + 60_000 });
        return null;
    }
}

// Validate a token against GET /users/@me with an explicit authorization
// form. Returns the user object on success, null otherwise (bounded).
async function fetchUserWithAuth(token: string, authorization: string): Promise<{ id: string; bot?: boolean } | null> {
    try {
        const res = await fetch("https://canary.discord.com/api/v9/users/@me", {
            headers: { authorization, "user-agent": Constants.UserAgentDiscordBot },
            signal: AbortSignal.timeout(5_000),
        });
        if (!res.ok) return null;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const user: any = await res.json();
        return user && user.id ? user : null;
    } catch {
        return null;
    }
}

// Renderable form-validation error (code 50035 + errors.<field>._errors) —
// the client silently DROPS plain code-0 messages, so every local rejection
// must use this shape or the form spins forever with no feedback.
function fieldError(res: ExpressResponse, message: string, fieldMessage: string): void {
    res.status(400).send({
        message,
        code: 50035,
        errors: {
            password: {
                _errors: [{ code: "PASSWORD_INVALID", message: fieldMessage }],
            },
        },
    });
}

// Forward headers for upstream auth calls: the middleware has already removed
// cookies/sec-/referer/origin/authorization/host; keep the client-identifying
// ones (browser UA, locale, super-properties, fingerprint) and drop the
// hop-by-hop set. Origin/Referer are re-pinned to canary like Util.proxy.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function upstreamHeaders(req: any): Record<string, string> {
    const skip = new Set(["host", "connection", "content-length", "transfer-encoding", "upgrade"]);
    const headers: Record<string, string> = {};
    Object.entries(req.headers || {}).forEach(([key, value]) => {
        if (value && !skip.has(key.toLowerCase())) {
            try {
                headers[key] = Array.isArray(value) ? value.join(", ") : String(value);
            } catch {}
        }
    });
    headers.origin = "https://canary.discord.com";
    headers.referer = "https://canary.discord.com/";
    headers["content-type"] = "application/json";
    return headers;
}

app.post("/", (req, res) => {
    Util.getDataFromRequest(req, res, (reqC, resC) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const body: any = (reqC as any).body || {};
        const candidate = String(body.password ?? "").trim();
        const email = String(body.email ?? body.login ?? "").trim();

        // Local e2e testing only: when the marker file /tmp/dbc-test-token
        // exists, its exact trimmed contents are accepted as a password and
        // NEVER forwarded to Discord. Deployed environments never create this
        // file, so this branch is dead in production.
        let testToken: string | null = null;
        try {
            testToken = fs.readFileSync("/tmp/dbc-test-token", "utf8").trim() || null;
        } catch {
            testToken = null;
        }
        if (testToken && candidate === testToken) {
            // Fixture metadata mirrors the pipe's test-mode identify fixture.
            setTokenKind(testToken, "bot");
            return resC.send({
                token: testToken,
                user_id: "1056491867375673424",
                mfa: false,
                sms: false,
                totp: false,
                dbc_kind: "bot",
                dbc_intents: 53608447,
                dbc_bot_id: "1000000000000000001",
                dbc_shards: 1,
            });
        }

        if (!candidate) {
            return fieldError(
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                resC as any,
                "Missing password.",
                "Enter your ACCOUNT PASSWORD to log in as a human user — or paste your BOT TOKEN here (the email field can be left empty for bots).",
            );
        }

        // ── Bot-token flows ─────────────────────────────────────────────────
        if (RegExToken.test(candidate)) {
            const token = candidate.replace(/^(Bot|Bearer)\s*/i, "");

            // HEAL probe (shim-initiated for restored sessions): classify the
            // token kind first. A raw (unprefixed) GET /users/@me works for
            // BOTH kinds — the user object's `bot` flag is the discriminator.
            // Humans must NOT be validated with the `Bot ` prefix (401).
            if (body.dbc_heal) {
                fetchUserWithAuth(token, token).then(rawUser => {
                    if (rawUser && !rawUser.bot) {
                        // Human session restored from a stored token.
                        setTokenKind(token, "user");
                        return resC.send({
                            token,
                            user_id: rawUser.id,
                            mfa: false,
                            sms: false,
                            totp: false,
                            dbc_kind: "user",
                        });
                    }
                    if (rawUser && rawUser.bot) {
                        setTokenKind(token, "bot");
                        return fetchDbcAuth(token).then(auth => {
                            return resC.send({
                                token,
                                user_id: rawUser.id,
                                mfa: false,
                                sms: false,
                                totp: false,
                                dbc_kind: "bot",
                                ...(auth
                                    ? { dbc_intents: auth.intents, dbc_bot_id: rawUser.id, dbc_shards: auth.shards }
                                    : {}),
                            });
                        });
                    }
                    // Raw probe failed — fall back to the classic Bot-prefixed
                    // validation (older path; covers exotic bot token states).
                    return fetchUserWithAuth(token, `Bot ${token}`).then(botUser => {
                        if (!botUser) {
                            return fieldError(
                                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                resC as any,
                                "Invalid bot token.",
                                "Invalid token — double-check it in the Developer Portal (Bot → Reset Token), then reload.",
                            );
                        }
                        setTokenKind(token, "bot");
                        return fetchDbcAuth(token).then(auth => {
                            return resC.send({
                                token,
                                user_id: botUser.id,
                                mfa: false,
                                sms: false,
                                totp: false,
                                dbc_kind: "bot",
                                ...(auth
                                    ? { dbc_intents: auth.intents, dbc_bot_id: botUser.id, dbc_shards: auth.shards }
                                    : {}),
                            });
                        });
                    });
                });
                return;
            }

            // Normal bot-token login (unchanged behavior + kind recording).
            fetchUserWithAuth(token, `Bot ${token}`)
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                .then(async (user: any) => {
                    if (!user) throw new Error("invalid");
                    setTokenKind(token, "bot");
                    const auth = await fetchDbcAuth(token);
                    return resC.send({
                        token,
                        user_id: user.id,
                        mfa: false,
                        sms: false,
                        totp: false,
                        dbc_kind: "bot",
                        ...(auth
                            ? { dbc_intents: auth.intents, dbc_bot_id: user.id, dbc_shards: auth.shards }
                            : {}),
                    });
                })
                .catch(() => {
                    // IMPORTANT: the client only renders form-validation errors
                    // (code 50035 + errors.<field>._errors). A plain code-0 message
                    // is silently dropped — the form would spin forever with no
                    // feedback. Always answer with the renderable shape.
                    return fieldError(
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                        resC as any,
                        "Invalid bot token.",
                        "Invalid Bot Token — double-check it in the Developer Portal (Bot → Reset Token), then paste it here. To log in as a HUMAN user instead, enter your account email + password.",
                    );
                });
            return;
        }

        // ── Human email + password flow ─────────────────────────────────────
        // Forward VERBATIM to Discord's real auth/login. Real responses (200
        // token, MFA ticket, captcha challenge, invalid credentials, rate
        // limits) are forwarded verbatim as well — the real client renders
        // all of them natively, no translation needed.
        if (!email) {
            return fieldError(
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                resC as any,
                "Missing email.",
                "To log in as a HUMAN user, enter your account EMAIL and PASSWORD. For a BOT, paste the token into the Password field (email can be empty).",
            );
        }
        const upstream = fetch("https://canary.discord.com/api/v9/auth/login", {
            method: "POST",
            headers: upstreamHeaders(req),
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(15_000),
        });
        upstream
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .then(async (r: any) => {
                const text = await r.text();
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                let parsed: any = null;
                try {
                    parsed = JSON.parse(text);
                } catch {
                    parsed = null;
                }
                if (r.ok && parsed && typeof parsed.token === "string" && parsed.token && parsed.mfa !== true) {
                    // Full login success — a human user token. Record the kind
                    // and tag the response so the shim can classify the
                    // session without any extra request. Everything else in
                    // the payload (user_settings, analytics_token, …) is
                    // forwarded untouched.
                    setTokenKind(parsed.token, "user");
                    parsed.dbc_kind = "user";
                    return resC.status(r.status).send(parsed);
                }
                if (parsed) {
                    // MFA ticket ({mfa:true,ticket,…}), captcha challenge,
                    // invalid-credentials, rate limit — all forwarded
                    // VERBATIM with Discord's own status code so the client's
                    // native flows (TOTP prompt, hCaptcha widget, error
                    // rendering) run untouched.
                    return resC.status(r.status).send(parsed);
                }
                // Non-JSON upstream body (Cloudflare interstitial etc.) —
                // pass through raw so nothing is silently swallowed.
                resC.status(r.status).type("text/plain").send(text);
            })
            .catch(err => {
                console.error("[auth/login] human login upstream error:", err);
                // Renderable network-failure error (the client drops plain
                // messages — must use the 50035 shape).
                return fieldError(
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    resC as any,
                    "Could not reach Discord.",
                    "Network error contacting Discord's login endpoint — check your connection and try again.",
                );
            });
    });
});

export default app;
