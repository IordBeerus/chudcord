// discord-gateway-pipe — web port of the Discord gateway connection layer
// used by DiscordBotClient.
//
// The real Discord web client connects here (wss://<host>/gateway via the
// Caddy gateway) expecting the standard Discord gateway protocol. This relay
// pipes frames 1:1 to wss://gateway.discord.gg and applies the same bot
// account fix-ups the desktop app's VencordDBCPlugin does client-side:
//
//   - IDENTIFY: inject the login-derived intents/shard/botId (dbc_* metadata
//     stamped by dbc-web.js from the mock login response, which computed them
//     from the application flags — plugin: doIdentifyFirstPatch + sharding
//     patch). CRITICAL DEPLOYMENT CONSTRAINT: on the published FC runtime,
//     promise continuations scheduled from inside Bun.serve websocket
//     callbacks never resume (an `await` — even on an immediately-resolved
//     promise — freezes the session; sync-only handlers work). So EVERY
//     websocket callback below is fully synchronous: no await, no .then
//     chaining. The old await-getBotInfo identify path hung the session on
//     FC exactly like that (splash → reconnect loop → "connection lost").
//     Without dbc_* metadata the frame is forwarded verbatim with a safe
//     default intents mask; Discord itself rejects bad tokens (close 4004).
//   - HEARTBEAT: this build heartbeats with QOS_HEARTBEAT (op40, object
//     payload); translated to the classic bot {op:1,d:null} upstream (plugin:
//     _sendHeartbeat patch) — an object qos payload kills bot sessions.
//   - NEW-PROTOCOL OPS: the 2025 web build also sends opcodes the v9 bot
//     gateway doesn't know (GUILD_SUBSCRIPTIONS_BULK 37, RESYNC 38,
//     UPDATE_TIME_SPENT_SESSION_ID 41, ...) — every one closes the session
//     with 4001 "Unknown opcode", so anything above op11 is swallowed.
//   - MEMBER BAR: op37 GUILD_SUBSCRIPTIONS_BULK (the new client protocol's
//     member-list subscription) is answered by the pipe itself with
//     synthesized GUILD_MEMBER_LIST_UPDATE dispatches built from the member
//     data bots receive (GUILD_CREATE members/presences/roles, op8 chunks,
//     live PRESENCE/GUILD_MEMBER/GUILD_ROLE events) — bot sessions never
//     receive member list updates from the real gateway. Layout follows
//     Discord's role hierarchy: online members under their highest hoisted
//     role (position desc), then Online, then Offline.
//   - READY: shape the bot READY payload the web client expects (plugin:
//     handleDispatchPatch READY section) — user patch, empty arrays, DM
//     channels from the local store, experiments from the snapshot files.
//   - READY_SUPPLEMENTAL: send the bot presence update (status: online).
//   - MESSAGE_CREATE (DM, unknown channel): fetch the channel and dispatch a
//     synthetic CHANNEL_CREATE first (plugin: handleDispatchPatch) so new
//     DMs appear live; persist DM channels to disk (plugin: dexie DB).
//   - CLOSE 4013/4014: forwarded as 4004 so the client logs out cleanly
//     (plugin: handleClosePatch).
import fs from "node:fs";
import path from "node:path";
import { ApplicationFlags, GatewayIntentBits } from "discord-api-types/v10";
import { v3 } from "murmurhash";
import { maintainTestMockUpstream } from "./test-mock-upstream";
import { ensureDiscordServerUp } from "./keeper";

// Start/stop the gated in-process test mock. Runs once per module
// evaluation: bun --hot re-executes this module (and re-binds its Bun.serve
// listeners) on every reload, which keeps exactly one current mock instance.
// There is deliberately NO polling interval here — intervals from old hot
// generations keep running and would stack duplicate mock servers.
maintainTestMockUpstream();
ensureDiscordServerUp();

const PORT = 3032;
const UA = "DiscordBot (https://github.com/aiko-chan-ai/DiscordBotClient, v3.9.3)";
const GUILDS_PER_SHARD = 100;

// Snapshot files: dev layout keeps them in ../discord-server/assets; the
// published package ships them at <package root>/assets (cwd). Pick the first
// dir that actually contains the experiment tables (readJson already degrades
// to empty sets if none exists — this just restores full data on publish).
const SNAPSHOT_CANDIDATES = [
    path.resolve(import.meta.dir, "..", "discord-server", "assets", "snapshot"),
    path.join(process.cwd(), "assets", "snapshot"),
];
const SNAPSHOT_DIR =
    SNAPSHOT_CANDIDATES.find(p => {
        try {
            return fs.existsSync(path.join(p, "user_experiments.json"));
        } catch {
            return false;
        }
    }) ?? SNAPSHOT_CANDIDATES[0];
const DATA_DIR = path.join(import.meta.dir, "data");

// Local e2e testing only: when the marker file /tmp/dbc-pipe-mock exists, the
// pipe connects to the local discord-mock service instead of
// gateway.discord.gg and skips token validation. Deployed environments never
// create this file, so this branch is dead in production (mirrors the
// /tmp/dbc-test-token sentinel in discord-server).
const TEST_UPSTREAM_URL = "ws://127.0.0.1:3030/?v=9&encoding=json";
function testUpstream(): string | null {
    try {
        return fs.existsSync("/tmp/dbc-pipe-mock") ? TEST_UPSTREAM_URL : null;
    } catch {
        return null;
    }
}

const QUIET_OPS = new Set([1, 3, 11]); // heartbeat / presence / heartbeat-ack
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function frameLog(dir: string, frame: any) {
    if (QUIET_OPS.has(frame?.op)) return;
    const ms = Date.now() % 100000;
    log(`${dir} +${ms}ms op=${frame.op} t=${frame.t ?? "-"} s=${frame.s ?? "-"}`);
}

// ─── Experiments (port of src/AppUtils/Experiments.ts) ─────────────────────

interface TUserExperiment {
    revision: number;
    population: number;
    bucket: number;
    override: boolean;
    aaMode: boolean;
    triggerDebuggingEnabled: boolean;
    holdoutName: null | string;
    holdoutRevision: number | null;
    holdoutBucket: number | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function readJson<T>(file: string, fallback: T): T {
    try {
        return JSON.parse(fs.readFileSync(file, "utf8")) as T;
    } catch {
        return fallback;
    }
}

const bucketReplacement = readJson<Record<string, TUserExperiment>>(
    path.join(SNAPSHOT_DIR, "user_experiments.json"),
    {},
);
const apexExperimentRaw = readJson<{ evaluation_id: string; assignments: number[] }>(
    path.join(SNAPSHOT_DIR, "apex_experiments.json"),
    { evaluation_id: "", assignments: [] },
);

const disabledBuckets = [
    "2023-03_pomelo_debounce_delay",
    "2023-04_pomelo_attempt",
    "2023-04_pomelo_suggestions",
    "2023-03_pomelo",
];

function buildUserExperiment(id: string, botId: string) {
    const dataFromBucket = bucketReplacement[id];
    if (!dataFromBucket || disabledBuckets.includes(id)) return null;
    const hash = v3(id);
    const { revision, population } = dataFromBucket;
    let { bucket } = dataFromBucket;
    const override = dataFromBucket.override === false ? -1 : 0;
    const hash_result = v3(`${id}:${botId}`) % 10000;
    const aa_mode = Number(dataFromBucket.aaMode);
    const trigger_debugging = Number(dataFromBucket.triggerDebuggingEnabled);
    const arr: unknown[] = [hash, revision, bucket, override, population, hash_result, aa_mode, trigger_debugging];
    if (dataFromBucket.holdoutName) {
        arr.push(dataFromBucket.holdoutName, dataFromBucket.holdoutRevision, dataFromBucket.holdoutBucket);
    } else {
        arr.push(null, null, null);
    }
    return arr;
}

function userExperiments(botId: string): unknown[] {
    try {
        return Object.keys(bucketReplacement)
            .map(id => buildUserExperiment(id, botId))
            .filter(x => x !== null);
    } catch {
        return [];
    }
}

let cachedGuildExperiments: unknown = null;
function guildExperiments(): unknown {
    if (!cachedGuildExperiments) {
        cachedGuildExperiments = readJson(path.join(SNAPSHOT_DIR, "guild_experiments.json"), {});
    }
    return cachedGuildExperiments;
}

function apexExperiments(botId: string): unknown {
    return { assignments: { "1": { [botId]: apexExperimentRaw } } };
}

// ─── Identify auth metadata (login-derived, zero network in the WS path) ───

// The mock login route (auth/login.ts) validates the token against Discord
// and — in the SAME express request context, where outbound fetch works on
// every runtime — computes the allowed gateway intents from the application
// flags and returns them as dbc_* fields. dbc-web.js stores them per token
// and stamps them onto the client's IDENTIFY frame. See the header comment
// for why the identify path must not perform (or await) any network I/O.
interface DbcAuth {
    kind: "bot" | "user";
    intents: number;
    botId: string;
    shards: number;
}

// Every non-privileged gateway intent. Used when a session has no dbc_*
// metadata (token restored from an older shim version): privileged intents
// would close the session with 4014 for bots that never enabled them, and
// the client's own intents field is meaningless for bot accounts.
const SAFE_DEFAULT_INTENTS:
    | GatewayIntentBits
    | number =
    GatewayIntentBits.Guilds |
    GatewayIntentBits.GuildModeration |
    GatewayIntentBits.GuildEmojisAndStickers |
    GatewayIntentBits.GuildIntegrations |
    GatewayIntentBits.GuildWebhooks |
    GatewayIntentBits.GuildInvites |
    GatewayIntentBits.GuildVoiceStates |
    GatewayIntentBits.GuildMessages |
    GatewayIntentBits.GuildMessageReactions |
    GatewayIntentBits.GuildMessageTyping |
    GatewayIntentBits.DirectMessages |
    GatewayIntentBits.DirectMessageReactions |
    GatewayIntentBits.DirectMessageTyping |
    GatewayIntentBits.GuildScheduledEvents |
    GatewayIntentBits.AutoModerationConfiguration |
    GatewayIntentBits.AutoModerationExecution |
    GatewayIntentBits.GuildMessagePolls |
    GatewayIntentBits.DirectMessagePolls;

function sanitizeDbcAuth(d: {
    dbc_kind?: unknown;
    dbc_intents?: unknown;
    dbc_bot_id?: unknown;
    dbc_shards?: unknown;
}): DbcAuth | null {
    // HUMAN sessions (email/password login): the login response carries only
    // dbc_kind:"user" — the user gateway needs NO intents (presence/member
    // data arrive natively) and the client's IDENTIFY already has every
    // field it needs. The relay goes near-transparent for these sessions.
    if (d.dbc_kind === "user") return { kind: "user", intents: 0, botId: "", shards: 1 };
    const intents = Number(d.dbc_intents);
    const botId = String(d.dbc_bot_id ?? "").replace(/[^0-9]/g, "");
    const shards = Number(d.dbc_shards);
    if (!Number.isFinite(intents) || intents < 0 || intents > 0x7fffffff) return null;
    if (!botId) return null;
    return { kind: "bot", intents, botId, shards: Number.isFinite(shards) && shards > 0 ? Math.floor(shards) : 1 };
}

// ─── DM persistence (port of the plugin's dexie DB) ────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function dmFile(botId: string) {
    return path.join(DATA_DIR, "dms", `${botId}.json`);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function loadDMs(botId: string): any[] {
    try {
        return JSON.parse(fs.readFileSync(dmFile(botId), "utf8"));
    } catch {
        return [];
    }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function saveDMs(botId: string, channels: any[]) {
    try {
        fs.mkdirSync(path.join(DATA_DIR, "dms"), { recursive: true });
        fs.writeFileSync(dmFile(botId), JSON.stringify(channels), "utf8");
    } catch (err) {
        console.error("[pipe] failed to save DMs:", err);
    }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function upsertDM(botId: string, channel: any) {
    const list = loadDMs(botId);
    const idx = list.findIndex(c => c.id === channel.id);
    if (idx >= 0) list[idx] = channel;
    else list.push(channel);
    saveDMs(botId, list);
}

function removeDM(botId: string, channelId: string) {
    const list = loadDMs(botId).filter(c => c.id !== channelId);
    saveDMs(botId, list);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const USER_PATCH: any = {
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
};

// The welcome DM persona (must mirror AppUtils/UserPatch.ts in
// discord-server) — the starting DM conversation is with this user, not with
// the Elysia/aiko-chan-ai app identity. Real Discord user 1431639858174103563
// (public profile data; see UserPatch.ts for provenance).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const WELCOME_DM_USER: any = {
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
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function defaultPrivateChannel(): any {
    return {
        type: 1,
        recipients: [WELCOME_DM_USER],
        last_message_id: "1000000000000000000",
        is_spam: false,
        id: "1000000000000000000",
        flags: 0,
    };
}

// ─── READY shaping (port of plugin handleDispatchPatch READY section) ──────

// Newer web builds iterate these guild array fields unconditionally
// (e.g. NotificationCenterItemsStore CONNECTION_OPEN ->
// guild.guild_scheduled_events.forEach). Bot READYs and mock guilds don't
// carry them — ensure they're always arrays.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function hardenGuild(guild: any) {
    if (guild && typeof guild === "object" && !Array.isArray(guild.guild_scheduled_events)) {
        guild.guild_scheduled_events = [];
    }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function shapeReady(data: any, botId: string, kind: "bot" | "user" = "bot") {
    // HUMAN READYs are natively complete (real email/premium/experiments/
    // private_channels/…) — the client consumes its own protocol untouched;
    // only the crash-hardening blocks below are worth keeping. All fake-
    // profile injections below are BOT-only (bot READYs lack those fields).
    const isUser = kind === "user";
    if (!isUser) {
        data.user.premium = true;
        data.user.premium_type = 2;
        data.user.mfa_enabled = 1;
        data.user.purchased_flags = 3;
        data.user.phone = "33550336";
        data.user.verified = true;
        data.user.mobile = true;
        data.user.desktop = true;
        data.user.nsfw_allowed = true;
        data.user.email = `${data.user.id}@cyrene.moe`;
        data.user.age_verification_status = 3;
    }

    if (!isUser) {
        data.sessions = [];
        data.relationships = [];
        data.connected_accounts = [];
        data.broadcaster_user_ids = [];
        data.linked_users = [];
        data.guild_join_requests = [];

        data.tutorial = null;
        data.pending_payments = null;
        data.analytics_token = null;

        data.explicit_content_scan_version = 4;
        data.friend_suggestion_count = 0;
        data.api_code_version = 1;
        data.ad_personalization_toggles_disabled = true;

        data.read_state = { version: 0, partial: false, entries: [] };
        data.auth = { authenticator_types: [2, 3] };
        data.consents = { personalization: { consented: false } };
        data.notification_settings = { flags: 0 };
        data.user_guild_settings = { entries: [], version: 0, partial: false };
        data.regional_feature_config = { age_gated_features: 0, teen_by_default_settings: 0 };

        data.country_code = "US";
        data.subdivision_code = "CA";
    }
    if (!isUser) {
        data.private_channels = [defaultPrivateChannel(), ...(data.private_channels || []), ...loadDMs(botId)];
        data.guild_experiments = guildExperiments();
        data.experiments = userExperiments(botId);
        data.apex_experiments = apexExperiments(botId);
        data.auth_session_id_hash = Buffer.from("aiko-chan-ai/DiscordBotClient").toString("base64");
        data.static_client_session_id = crypto.randomUUID();
        data.users = [USER_PATCH, ...(data.users || [])];
    }

    // Web-build-only hardening (newer than the desktop plugin's patch set):
    // the web bundle's CONNECTION_OPEN stores iterate these unconditionally —
    // bot READYs don't carry them and JSON.stringify(undefined).length /
    // undefined.forEach crash the whole dispatch (boot splash forever).
    if (!Array.isArray(data.game_relationships)) data.game_relationships = [];
    if (!Array.isArray(data.failed_states)) data.failed_states = [];
    if (!Array.isArray(data.geo_ordered_rtc_countries)) data.geo_ordered_rtc_countries = [];
    if (data.required_action === undefined) data.required_action = null;
    // Upgrade READY guilds for the 2025 client as well: CONNECTION_OPEN's
    // deferred store handlers iterate guilds[].stickers/emojis unconditionally
    // (plain bot shapes crash the hydrater → eternal boot splash).
    for (const guild of data.guilds || []) {
        hardenGuild(guild);
        upgradeGuildPayloadForClient(guild);
    }
    // 2025 web build: GuildReadStateStore's GUILD_CREATE handler reads the
    // guild's notification settings (ReadStateStore.isMuted → destructure of
    // {muted, mute_config}) and THROWS for a guild without a
    // user_guild_settings entry ("Cannot destructure property 'muted' of 'e'
    // as it is undefined" → socket reset → crash screen). Real USER READYs
    // carry one entry per guild; bot READYs carry none. Synthesize a benign
    // entry per known guild (unmuted, all-messages).
    try {
        const existing = new Set<string>(
            ((data.user_guild_settings && data.user_guild_settings.entries) || []).map((s: { guild_id?: string }) => String(s?.guild_id ?? "")),
        );
        const synthesized = (data.guilds || [])
            .map((guild: { id?: unknown }) => String(guild?.id ?? ""))
            .filter(id => id && !existing.has(id))
            .map((id: string) => ({
                guild_id: id,
                // 2025 web build: the CategoryCollapseStore iterates
                // channel_overrides AS AN ARRAY of {channel_id, collapsed}
                // (classic keyed objects throw "not iterable").
                channel_overrides: [],
                message_notifications: 1,
                mobile_push: true,
                mute_config: null,
                muted: false,
                suppress_everyone: false,
                suppress_roles: false,
                mute_scheduled_events: false,
                flags: 0,
                version: 1,
            }));
        if (synthesized.length) {
            data.user_guild_settings = {
                entries: [...((data.user_guild_settings && data.user_guild_settings.entries) || []), ...synthesized],
                version: data.user_guild_settings?.version ?? 0,
                partial: data.user_guild_settings?.partial ?? false,
            };
        }
    } catch {}
    // Keep READY self-consistent: every DM recipient must resolve in the
    // users store, or PrivateChannelList render throws
    // "PrivateChannel.renderAvatar: Invalid prop configuration - no user or
    // channel" and the app error-boundaries. Real Discord includes them; the
    // mock (and reduced bot READYs) may not.
    try {
        const have = new Set<string>(data.users.map((u: { id: string }) => u.id));
        for (const channel of data.private_channels || []) {
            for (const recipient of channel.recipients || []) {
                if (recipient && recipient.id && !have.has(recipient.id)) {
                    data.users.push(recipient);
                    have.add(recipient.id);
                }
            }
        }
    } catch {}
    return data;
}

// ─── Client guild payload upgrade (2025 web protocol) ──────────────────────
// The 2025 web build normalizes every GUILD_CREATE through its guild
// normalizer (module ~4323k, `function ey(e)`), which maps the classic
// gateway guild onto the store shape and builds the sync descriptors ITSELF:
//     roles/emojis/stickers: {op:"full_sync", items:e.<field>}
//     channels: {op:"full_sync", items:e.channels.map(...)}
// CONSEQUENCE: `stickers`/`emojis` MUST arrive as PLAIN ARRAYS. Wrapping them
// into descriptors here yields {op:"full_sync",items:{op:"full_sync",...}} —
// the GuildStickersStore then throws "e is not iterable" → socket reset →
// "Well, this is awkward" crash loop. A MISSING field is just as bad
// (items:undefined). The pipe therefore guarantees plain arrays.
//   - `properties`: the guild identity block (id/name/features/owner_id/...).
//     Several client stores GATE their GUILD_CREATE sync on it —
//     GuildRolesStore skips the whole guild without it (so the member bar
//     would never get role sections), ReadState reads properties.id, and the
//     guild record merger asserts on it.
//   - `joined_at`: set — the sticker store ignores GUILD_CREATE without it.
// The pipe upgrades every GUILD_CREATE (and READY.guilds) in-flight.
const GUILD_IDENTITY_FIELDS = [
    "id",
    "name",
    "description",
    "icon",
    "splash",
    "discovery_splash",
    "banner",
    "home_header",
    "features",
    "preferred_locale",
    "owner_id",
    "application_id",
    "afk_channel_id",
    "afk_timeout",
    "system_channel_id",
    "system_channel_flags",
    "rules_channel_id",
    "safety_alerts_channel_id",
    "public_updates_channel_id",
    "verification_level",
    "explicit_content_filter",
    "default_message_notifications",
    "mfa_level",
    "vanity_url_code",
    "premium_tier",
    "premium_subscription_count",
    "premium_progress_bar_enabled",
    "nsfw_level",
    "max_members",
    "max_stage_video_channel_users",
    "max_video_channel_users",
    "hub_type",
    "owner_configured_content_level",
    "latest_onboarding_question_id",
    "verification_role_id",
    "game_application_ids",
    "official_message_color",
    "profile",
    "theme",
    "premium_features",
    "moderator_reporting",
    "incidents_data",
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function upgradeGuildPayloadForClient(guild: any) {
    if (!guild || typeof guild !== "object") return;
    if (guild.id == null) return;
    // NOTE: no `guild.properties` early-return here — the identity block and
    // the collection shapes are INDEPENDENT requirements of the 2025 client;
    // a payload that already carries properties (e.g. replayed/cached guilds)
    // would otherwise keep a stale/malformed collection shape.
    if (!guild.properties) {
        const properties: Record<string, unknown> = {};
        for (const key of GUILD_IDENTITY_FIELDS) {
            if (guild[key] !== undefined) properties[key] = guild[key];
        }
        guild.properties = properties;
    }
    // Root joined_at gates the sticker sync and the joined-vs-preview UI.
    if (guild.joined_at == null) guild.joined_at = new Date().toISOString();
    // PLAIN ARRAYS ONLY (see section comment): the client's normalizer wraps
    // stickers/emojis into {op:"full_sync",items:...} itself — pre-wrapped
    // descriptors double-nest and crash the GuildStickersStore, and missing
    // fields become items:undefined inside the descriptor.
    if (!Array.isArray(guild.stickers)) guild.stickers = [];
    if (!Array.isArray(guild.emojis)) guild.emojis = [];
}

// ─── Member list synthesis (op37 GUILD_SUBSCRIPTIONS_BULK) ─────────────────
// The 2025 web build populates the guild member bar exclusively from
// GUILD_MEMBER_LIST_UPDATE dispatches: `groups` defines the row slots (1
// header row + `count` member rows per group) and SYNC ops fill rows
// range[0]..range[1] with {group:{id,count}} / {member:{...member, presence}}
// items (the dispatch handler upserts the item's member object + embedded
// presence into the client's stores). The client requests those rows via
// op37 `subscriptions: { <guildId>: { channels: { <channelId>: [[lo,hi]] } } }`
// and renders the text-channel list under the shared id "everyone".
// Bot sessions never receive member list updates from the real gateway (and
// op37 itself would kill the upstream session), so the pipe keeps its own
// member/presence state from the events bots DO get (GUILD_CREATE
// members/presences, op8 chunks, live GUILD_MEMBER_*/PRESENCE_UPDATE) and
// answers op37 subscriptions with synthesized dispatches.

interface MemberEntry {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    member: any;
    // {status, activities, client_status} — null = offline/unknown
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    presence: any | null;
}

interface GuildMemberState {
    members: Map<string, MemberEntry>;
    memberCount: number | null;
    // Guild roles (id -> role object) — drives the member bar's role-hierarchy
    // sections (hoisted roles only).
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    roles: Map<string, any>;
}

interface MemberListLayout {
    groups: { id: string; count: number }[];
    rows: unknown[];
    onlineCount: number;
    memberCount: number;
}

// Sessions opened before a hot reload carry ClientData objects created by
// the previous module version — lazily backfill the member fields so live
// frames can never throw on missing state.
function initMemberFields(data: ClientData) {
    data.memberGuilds ??= new Map();
    data.memberLayouts ??= new Map();
    data.memberRangeRequests ??= new Map();
    data.chunkingGuilds ??= new Set();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function memberGuild(data: ClientData, guildId: string): GuildMemberState {
    initMemberFields(data);
    let g = data.memberGuilds.get(guildId);
    if (!g) {
        g = { members: new Map(), memberCount: null, roles: new Map() };
        data.memberGuilds.set(guildId, g);
    }
    // Sessions opened before a hot reload carry states without the roles map.
    g.roles ??= new Map();
    return g;
}

function shapePresence(value: {
    status?: unknown;
    activities?: unknown;
    client_status?: unknown;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
}): any | null {
    if (!value || value.status === "offline") return null;
    return {
        status: value.status,
        activities: Array.isArray(value.activities) ? value.activities : [],
        client_status: value.client_status ?? null,
    };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function upsertMember(data: ClientData, guildId: string, member: any, presence?: any | null) {
    const userId = String(member?.user?.id ?? "");
    if (!guildId || !userId) return;
    const g = memberGuild(data, guildId);
    const prev = g.members.get(userId);
    g.members.set(userId, {
        member: { ...(prev?.member ?? {}), ...member },
        presence: presence !== undefined ? shapePresence(presence) : (prev?.presence ?? null),
    });
    data.memberLayouts.delete(guildId);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ingestPresenceUpdate(data: ClientData, d: any) {
    const guildId = String(d?.guild_id ?? "");
    const userId = String(d?.user?.id ?? "");
    if (!guildId || !userId) return;
    initMemberFields(data);
    const guild = data.memberGuilds.get(guildId);
    const entry = guild?.members.get(userId);
    if (!entry) {
        // Presence for a member we never saw in GUILD_CREATE/chunks (huge
        // guilds, cold RESUME sessions): keep it as a stub row so the member
        // bar can render an ONLINE section instead of silently dropping the
        // event and showing everyone offline. The user object rides along —
        // the client's presence shaper requires it.
        if (!guild) return;
        guild.members.set(userId, {
            member: { user: d.user },
            presence: shapePresence(d),
        });
        data.memberLayouts.delete(guildId);
        return;
    }
    entry.presence = shapePresence(d);
    data.memberLayouts.delete(guildId);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ingestGuildCreate(data: ClientData, d: any) {
    const guildId = String(d?.id ?? "");
    if (!guildId) return;
    const g = memberGuild(data, guildId);
    g.members.clear();
    g.roles = new Map();
    for (const r of d.roles ?? []) {
        if (r && r.id != null) g.roles.set(String(r.id), r);
    }
    for (const m of d.members ?? []) upsertMember(data, guildId, m);
    for (const p of d.presences ?? []) {
        const entry = g.members.get(String(p?.user?.id ?? ""));
        if (!entry) continue;
        entry.presence = shapePresence(p);
    }
    // The bot's own presence never arrives via GUILD_CREATE presences — it is
    // obviously online in its own client.
    const self = g.members.get(String(data.botId ?? ""));
    if (self && !self.presence) {
        self.presence = { status: "online", activities: [], client_status: "web" };
    }
    g.memberCount = typeof d.member_count === "number" ? d.member_count : g.members.size || null;
    data.memberLayouts.delete(guildId);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ingestMembersChunk(data: ClientData, d: any) {
    const guildId = String(d?.guild_id ?? "");
    if (!guildId) return;
    initMemberFields(data);
    for (const m of d.members ?? []) upsertMember(data, guildId, m);
    for (const p of d.presences ?? []) {
        const entry = data.memberGuilds.get(guildId)?.members.get(String(p?.user?.id ?? ""));
        if (!entry) continue;
        entry.presence = shapePresence(p);
    }
    data.memberLayouts.delete(guildId);
}

function removeMember(data: ClientData, guildId: string, userId: string) {
    if (!guildId || !userId) return;
    initMemberFields(data);
    if (data.memberGuilds.get(guildId)?.members.delete(userId)) data.memberLayouts.delete(guildId);
}

// Role cache maintenance: GUILD_ROLE_CREATE/UPDATE carry {guild_id, role},
// GUILD_ROLE_DELETE carries {guild_id, role_id}, and GUILD_UPDATE carries the
// guild object (roles array, no members) — used to resection the member bar.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ingestRoleUpsert(data: ClientData, d: any) {
    const guildId = String(d?.guild_id ?? "");
    const role = d?.role;
    if (!guildId || !role?.id) return;
    const g = data.memberGuilds.get(guildId);
    if (!g) return;
    (g.roles ??= new Map()).set(String(role.id), role);
    data.memberLayouts.delete(guildId);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ingestRoleDelete(data: ClientData, d: any) {
    const guildId = String(d?.guild_id ?? "");
    const roleId = String(d?.role_id ?? "");
    if (!guildId || !roleId) return;
    const g = data.memberGuilds.get(guildId);
    if (!g?.roles) return;
    if (g.roles.delete(roleId)) data.memberLayouts.delete(guildId);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ingestGuildRolesReplace(data: ClientData, d: any) {
    const guildId = String(d?.id ?? "");
    if (!guildId || !Array.isArray(d.roles)) return;
    const g = data.memberGuilds.get(guildId);
    if (!g) return;
    g.roles = new Map();
    for (const r of d.roles) {
        if (r && r.id != null) g.roles.set(String(r.id), r);
    }
    data.memberLayouts.delete(guildId);
}

function buildMemberLayout(data: ClientData, guildId: string): MemberListLayout | null {
    const cached = data.memberLayouts.get(guildId);
    if (cached) return cached;
    const g = data.memberGuilds.get(guildId);
    if (!g || g.members.size === 0) return null;
    const nameOf = (e: MemberEntry) =>
        String(e.member?.nick ?? e.member?.user?.global_name ?? e.member?.user?.username ?? "").toLowerCase();
    const byName = (a: MemberEntry, b: MemberEntry) => {
        const x = nameOf(a);
        const y = nameOf(b);
        return x < y ? -1 : x > y ? 1 : 0;
    };
    // Discord member-list semantics: ONLINE members are sectioned under their
    // highest-position hoisted role (one member = one section), online members
    // without any hoisted role land in the shared "online" section, and ALL
    // offline members land in "offline" regardless of roles. Sections render
    // hoisted roles first (highest position at the top), then Online, then
    // Offline.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const hoistedRoles = [...(g.roles?.values() ?? [])]
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .filter((r: any) => r && r.hoist)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .sort((a: any, b: any) => (Number(b.position) || 0) - (Number(a.position) || 0) || String(a.id).localeCompare(String(b.id)));
    const roleBuckets = new Map<string, MemberEntry[]>();
    const online: MemberEntry[] = [];
    const offline: MemberEntry[] = [];
    for (const entry of g.members.values()) {
        if (!entry.presence) {
            offline.push(entry);
            continue;
        }
        let top: { id: string; position: number } | null = null;
        for (const roleId of entry.member?.roles ?? []) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const role: any = g.roles?.get(String(roleId));
            if (!role?.hoist) continue;
            const position = Number(role.position) || 0;
            if (!top || position > top.position) top = { id: String(role.id), position };
        }
        if (top) {
            let bucket = roleBuckets.get(top.id);
            if (!bucket) roleBuckets.set(top.id, (bucket = []));
            bucket.push(entry);
        } else {
            online.push(entry);
        }
    }
    for (const bucket of roleBuckets.values()) bucket.sort(byName);
    online.sort(byName);
    offline.sort(byName);
    const groups: { id: string; count: number }[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows: any[] = [];
    const pushGroup = (id: string, entries: MemberEntry[]) => {
        if (entries.length === 0) return; // no empty "Online — 0" headers
        groups.push({ id, count: entries.length });
        rows.push({ group: { id, count: entries.length } });
        for (const e of entries) {
            rows.push({
                member: {
                    ...e.member,
                    // The client upserts the embedded presence into its
                    // presence store via the PRESENCE_UPDATES batch — that
                    // shaper reads payload.user (and hidden_activities), so
                    // the member's user object MUST ride along.
                    presence: {
                        user: e.member.user,
                        ...(e.presence ?? { status: "offline", activities: [], client_status: null }),
                        hidden_activities: [],
                    },
                },
            });
        }
    };
    for (const role of hoistedRoles) {
        pushGroup(String(role.id), roleBuckets.get(String(role.id)) ?? []);
    }
    pushGroup("online", online);
    pushGroup("offline", offline);
    const layout: MemberListLayout = {
        groups,
        rows,
        onlineCount: online.length + [...roleBuckets.values()].reduce((n, b) => n + b.length, 0),
        memberCount: g.memberCount ?? g.members.size,
    };
    data.memberLayouts.set(guildId, layout);
    return layout;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sendMemberListSync(ws: any, data: ClientData, guildId: string, layout: MemberListLayout, ranges: number[][]) {
    const ops: unknown[] = [];
    for (const range of ranges.slice(0, 24)) {
        if (!Array.isArray(range) || range.length < 2) continue;
        const lo = Math.max(0, Math.floor(Number(range[0])) || 0);
        const hi = Math.max(lo, Math.floor(Number(range[1])) || lo);
        if (lo >= layout.rows.length) continue;
        const end = Math.min(hi, layout.rows.length - 1);
        ops.push({ op: "SYNC", range: [lo, end], items: layout.rows.slice(lo, end + 1) });
    }
    if (ops.length === 0) return;
    if (!data.memberSynthLogged) {
        data.memberSynthLogged = true;
        log(`first GUILD_MEMBER_LIST_UPDATE synthesized (guild ${guildId}, ${layout.onlineCount} online / ${layout.memberCount} members, groups: ${layout.groups.map(g => `${g.id}:${g.count}`).join(", ")})`);
    }
    sendClient(
        ws,
        JSON.stringify({
            op: 0,
            t: "GUILD_MEMBER_LIST_UPDATE",
            s: data.lastSeq,
            d: {
                guild_id: guildId,
                id: "everyone",
                ops,
                groups: layout.groups,
                online_count: layout.onlineCount,
                member_count: layout.memberCount,
            },
        }),
    );
}

async function fetchMembersRest(data: ClientData, guildId: string): Promise<boolean> {
    try {
        const res = await fetch(`https://canary.discord.com/api/v9/guilds/${guildId}/members?limit=1000`, {
            headers: { Authorization: `Bot ${data.lastToken}`, "User-Agent": UA },
            // Always bounded: this runs detached from the WS dispatch, and a
            // hung fetch must never leak a socket or wedge the session.
            signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) return false;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const members: any[] = await res.json();
        if (!Array.isArray(members) || members.length === 0) return false;
        for (const m of members) upsertMember(data, guildId, m);
        return true;
    } catch {
        return false;
    }
}

// Cold or incomplete member state (fresh session after RESUME, or large
// guilds whose GUILD_CREATE only carried online members): pull the full list
// once per guild. op8 REQUEST_GUILD_MEMBERS asks WITH presences so the
// chunks carry status data (that is the whole point of the backfill —
// without `presences: true` every chunked member lands as offline).
//   - members intent          -> full list (query "" limit 0) + presences
//   - presence intent only    -> query "" limit 0 + presences (Discord
//                                returns the ONLINE members with their
//                                presences — the documented behavior)
//   - neither                 -> one REST members page (presence-less)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ensureMemberState(ws: any, data: ClientData, guildId: string) {
    if (data.chunkingGuilds.has(guildId)) return;
    data.chunkingGuilds.add(guildId);
    if (data.membersIntent || data.presenceIntent) {
        sendUpstream(ws, JSON.stringify({ op: 8, d: { guild_id: guildId, query: "", limit: 0, presences: true } }));
        log(`member state cold — requested member chunks (op8, presences) for guild ${guildId}`);
        return;
    }
    void fetchMembersRest(data, guildId).then(ok => {
        if (ok) log(`member state cold — REST member fetch ok for guild ${guildId}`);
        else log(`member state cold — REST member fetch failed for guild ${guildId}`);
    });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function handleGuildSubscriptionsBulk(ws: any, data: ClientData, subscriptions: any) {
    if (!subscriptions || typeof subscriptions !== "object") return;
    initMemberFields(data);
    if (!data.sawOp37Dump) {
        data.sawOp37Dump = true;
        try {
            log(`op37 payload sample: ${JSON.stringify(subscriptions).slice(0, 900)}`);
        } catch {}
    }
    for (const [guildId, sub] of Object.entries(subscriptions)) {
        if (!sub || typeof sub !== "object") continue;
        const channels = (sub as Record<string, unknown>).channels;
        if (!channels || typeof channels !== "object") continue;
        // Union of requested ranges for this guild's shared "everyone" list
        // (normally just the viewing channel's viewport windows).
        const ranges: number[][] = [];
        let any = false;
        for (const value of Object.values(channels)) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const list: any = Array.isArray(value)
                ? value
                : Array.isArray((value as { ranges?: unknown })?.ranges)
                  ? (value as { ranges: number[][] }).ranges
                  : null;
            if (!list) continue;
            any = true;
            for (const r of list) {
                if (Array.isArray(r) && r.length >= 2 && ranges.length < 48) {
                    ranges.push([Number(r[0]), Number(r[1])]);
                }
            }
        }
        if (!any) continue;
        data.memberRangeRequests.set(guildId, ranges);
        let layout = buildMemberLayout(data, guildId);
        if (!layout) ensureMemberState(ws, data, guildId);
        layout = buildMemberLayout(data, guildId);
        if (!layout) continue;
        sendMemberListSync(ws, data, guildId, layout, ranges);
        // Large guild: GUILD_CREATE carried fewer members than exist — pull
        // the full list once so the offline section fills in.
        const memberRows = layout.rows.length - layout.groups.length;
        if (layout.memberCount > memberRows) ensureMemberState(ws, data, guildId);
    }
}

// ─── Relay server ──────────────────────────────────────────────────────────

interface ClientData {
    upstream: WebSocket | null;
    version: string;
    // Session kind: "bot" (token login, bot-shaped protocol fixes) or
    // "user" (human email/password login — near-transparent native relay).
    kind: "bot" | "user";
    botId: string | null;
    lastToken: string;
    knownDMs: Set<string>;
    closing: boolean;
    testMode: boolean;
    // ws(s)://<host>/?XTransformPort=3032 — the relay address as seen from
    // THIS client's browser (scheme/host derived from its upgrade request).
    // Written into READY.resume_gateway_url so reconnects come back through
    // the pipe instead of hitting the upstream gateway directly.
    clientWsOrigin: string | null;
    // heartbeat diagnostics + synthesized ACKs
    heartbeatCount: number;
    sawAck: boolean;
    // Last upstream dispatch sequence (sent as the op1 heartbeat payload).
    lastSeq: number | null;
    // New-protocol client opcodes we already logged dropping once (spam guard).
    droppedOps: Set<number>;
    // Member bar state (op37 synthesis) — see Member list synthesis section.
    memberGuilds: Map<string, GuildMemberState>;
    memberLayouts: Map<string, MemberListLayout>;
    memberRangeRequests: Map<string, number[][]>;
    chunkingGuilds: Set<string>;
    membersIntent: boolean;
    // True when the identify's intents mask includes GuildPresences — gates
    // whether op8 backfills may ask for presence data.
    presenceIntent: boolean;
    sawOp37Dump: boolean;
    memberSynthLogged: boolean;
    droppedNullDispatch: boolean;
    // Client frames that arrived while the upstream handshake was still in
    // flight. The web client sends IDENTIFY the moment its socket opens —
    // BEFORE the upstream connection (and thus HELLO) is ready. With a warm
    // getBotInfo cache the identify handling used to win that race and the
    // frame was silently dropped (readyState CONNECTING) — Discord never
    // received IDENTIFY, so READY never arrived and the client sat on the
    // boot splash forever. Frames are queued here and flushed in order on
    // upstream open.
    pendingUpstream: (string | Uint8Array)[];
}

function log(...args: unknown[]) {
    console.log("[pipe]", ...args);
}

Bun.serve<ClientData>({
    port: PORT,
    async fetch(req, server) {
        const url = new URL(req.url);
        // Relay address as seen from this client's browser. READY.resume_gateway_url
        // is rewritten to it so reconnects re-enter the pipe (with its bot fix-ups)
        // instead of connecting straight to the upstream gateway.
        let clientWsOrigin: string | null = null;
        try {
            // Prefer the browser's Origin header (scheme + host + port exactly
            // as the client sees itself). Caddy rewrites Host without the port
            // (header_up Host {host}), so Host alone would produce a port-less
            // resume URL the browser can't reconnect to.
            const origin = req.headers.get("origin");
            if (origin) {
                const o = new URL(origin);
                const wsScheme = o.protocol === "https:" ? "wss" : "ws";
                clientWsOrigin = `${wsScheme}://${o.host}/?XTransformPort=3032`;
            } else {
                const reqHost = req.headers.get("host") || "";
                const fwdProto = (req.headers.get("x-forwarded-proto") || "").split(",")[0].trim();
                const wsScheme = fwdProto === "https" ? "wss" : fwdProto === "http" ? "ws" : /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(reqHost) ? "ws" : "wss";
                if (reqHost) clientWsOrigin = `${wsScheme}://${reqHost}/?XTransformPort=3032`;
            }
        } catch {}
        if (server.upgrade(req, { data: {
            upstream: null,
            version: url.searchParams.get("v") || "10",
            kind: "bot",
            botId: null,
            lastToken: "",
            knownDMs: new Set<string>(),
            closing: false,
            testMode: false,
            clientWsOrigin,
            heartbeatCount: 0,
            sawAck: false,
            lastSeq: null,
            droppedOps: new Set<number>(),
            memberGuilds: new Map(),
            memberLayouts: new Map(),
            memberRangeRequests: new Map(),
            chunkingGuilds: new Set(),
            membersIntent: false,
            presenceIntent: false,
            sawOp37Dump: false,
            memberSynthLogged: false,
            droppedNullDispatch: false,
            pendingUpstream: [],
        } as ClientData })) {
            return;
        }
        return new Response("Expected WebSocket", { status: 426 });
    },
    websocket: {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        open(ws: any) {
            const data = ws.data as ClientData;
            log(`client connected (v=${data.version})`);
            connectUpstream(ws);
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        message(ws: any, message: string | Uint8Array) {
            const data = ws.data as ClientData;
            if (data.closing) return;
            if (typeof message !== "string") {
                sendUpstream(ws, message);
                return;
            }
            {
                // SYNCHRONOUS dispatch — FC constraint (see header comment):
                // no await, no promise chain. Heartbeat/identify/subscription
                // handling all complete within this callback; the only async
                // work (REST member enrichment) is detached inside
                // ensureMemberState/fetchMembersRest.
                try {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    let frame: any;
                    try {
                        frame = JSON.parse(message);
                    } catch {
                        sendUpstream(ws, message);
                        return;
                    }
                    frameLog("C->U", frame);
                    if (frame.op === 2) {
                        handleIdentify(ws, frame);
                        return;
                    }
                    if (data.kind === "user") {
                        // HUMAN session: everything except IDENTIFY is the
                        // client's NATIVE gateway protocol (op40 QoS
                        // heartbeats, op37 subscriptions, op8, call/stream
                        // ops, …) — forward verbatim, no translation, no
                        // synthesized ACKs. The real user gateway speaks all
                        // of it.
                        sendUpstream(ws, JSON.stringify(frame));
                        return;
                    }
                    if (frame.op === 1 || frame.op === 40) {
                        // Heartbeats (op1 classic, op40 QOS_HEARTBEAT): this
                        // web build's _sendHeartbeat() sends op40 with a
                        // {seq,qos} OBJECT payload, but bot connections must
                        // heartbeat with the classic {op:1,d:null} (the
                        // desktop plugin patches _sendHeartbeat for exactly
                        // this). Translate BOTH to op1 upstream — keeps the
                        // upstream session alive without relying on
                        // new-protocol opcodes — and ack the client from the
                        // relay itself; duplicate op11s are harmless.
                        sendUpstream(ws, JSON.stringify({ op: 1, d: data.lastSeq }));
                        data.heartbeatCount += 1;
                        if (data.heartbeatCount === 1) log(`first client heartbeat (op${frame.op} -> upstream op1 d=${data.lastSeq ?? "null"})`);
                        if (!data.closing) sendClient(ws, JSON.stringify({ t: null, s: null, op: 11, d: null }));
                        return;
                    }
                    if (frame.op === 2) {
                        handleIdentify(ws, frame);
                        return;
                    }
                    if (frame.op === 37) {
                        // GUILD_SUBSCRIPTIONS_BULK: the new client protocol's
                        // member-list subscription frame (per-guild `channels:
                        // {channelId: ranges}` member ranges + typing/threads
                        // flags). The upstream bot gateway rejects the opcode,
                        // and bot sessions get all events without
                        // subscriptions — but this build renders the member
                        // bar ONLY from GUILD_MEMBER_LIST_UPDATE dispatches
                        // that bot sessions never receive. The pipe answers
                        // these subscriptions itself from its member state.
                        handleGuildSubscriptionsBulk(ws, data, frame.d?.subscriptions);
                        return;
                    }
                    if (frame.op > 11) {
                        // This 2025 web build speaks a newer client-gateway
                        // dialect on top of the classic ops:
                        // GUILD_SUBSCRIPTIONS_BULK (37), GUILD_CHANNELS_RESYNC
                        // (38), REQUEST_CHANNEL_MEMBER_COUNT (39),
                        // UPDATE_TIME_SPENT_SESSION_ID (41),
                        // REQUEST_CHANNEL_INFO (43), call/stream ops (13,
                        // 18-22), ... The v9 bot gateway knows none of them
                        // and closes the session with 4001 "Unknown opcode"
                        // — that killed every session right after READY (only
                        // the first few GUILD_CREATEs arrived, so navigating
                        // to the remaining servers never loaded their
                        // channels/messages). Bot connections receive ALL
                        // guild events without subscriptions, so these
                        // frames are safe to swallow.
                        if (!data.droppedOps.has(frame.op)) {
                            data.droppedOps.add(frame.op);
                            log(`dropping client op${frame.op} (not in the upstream gateway protocol)`);
                        }
                        return;
                    }
                    sendUpstream(ws, JSON.stringify(frame));
                } catch (err) {
                    console.error("[pipe] client frame error:", err);
                }
            }
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        close(ws: any, code: number, reason: string) {
            const data = ws.data as ClientData;
            data.closing = true;
            data.pendingUpstream = [];
            log(`client disconnected (${code})`);
            try {
                data.upstream?.close(1000, "");
            } catch {}
        },
    },
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sendUpstream(ws: any, payload: string | Uint8Array) {
    const data = ws.data as ClientData;
    const upstream = data.upstream;
    if (!upstream) return;
    if (upstream.readyState === WebSocket.OPEN) {
        upstream.send(payload);
    } else if (upstream.readyState === WebSocket.CONNECTING) {
        // Queue until the handshake completes (flushed by upstream.onopen).
        if (data.pendingUpstream.length < 256) data.pendingUpstream.push(payload);
    }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sendClient(ws: any, payload: string) {
    if (!(ws.data as ClientData).closing) ws.send(payload);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function handleIdentify(ws: any, frame: any) {
    // SYNCHRONOUS by contract (see header comment): on the FC runtime an
    // await inside a websocket callback never resumes — the old async
    // validate-then-forward flow hung every published session here.
    const data = ws.data as ClientData;
    const rawToken = String(frame.d?.token || "");
    const token = rawToken.replace(/^(Bot|Bearer)\s*/i, "").trim();
    if (!token) {
        try {
            ws.close(4004, "Authentication failed.");
        } catch {}
        return;
    }
    data.lastToken = token;
    const dbc = data.testMode
        ? { kind: "bot" as const, intents: 53608447, botId: "1000000000000000001", shards: 1 }
        : sanitizeDbcAuth(frame.d || {});
    frame.d.token = token;
    // dbc_* transport fields are pipe-internal — never forward them upstream.
    delete frame.d.dbc_kind;
    delete frame.d.dbc_intents;
    delete frame.d.dbc_bot_id;
    delete frame.d.dbc_shards;
    if (dbc && dbc.kind === "user") {
        // ── HUMAN session — native protocol, near-transparent relay ──
        // The user gateway needs NO intents field (presence/member data
        // arrive natively) and no shard assignment; the client's own
        // IDENTIFY already carries capabilities/client_state/properties in
        // the exact shape the real gateway expects. op37/op8/op40+ are
        // forwarded verbatim (see the message handlers below) instead of
        // being intercepted+synthesized like the bot path.
        data.kind = "user";
        data.botId = null; // derived from READY.user.id when it arrives
        data.membersIntent = false; // unused in user mode
        data.presenceIntent = false; // unused in user mode
        delete frame.d.intents;
        delete frame.d.shard;
        log(`identify ok: HUMAN user session (native gateway protocol, no intents)`);
        sendUpstream(ws, JSON.stringify(frame));
        return;
    }
    data.kind = "bot";
    if (dbc) {
        data.botId = dbc.botId;
        data.knownDMs = new Set<string>(loadDMs(dbc.botId).map(c => c.id));
        data.memberGuilds = new Map();
        data.memberLayouts = new Map();
        data.memberRangeRequests = new Map();
        data.chunkingGuilds = new Set();
        data.sawOp37Dump = false;
        data.memberSynthLogged = false;
        data.membersIntent = (dbc.intents & GatewayIntentBits.GuildMembers) !== 0;
        data.presenceIntent = (dbc.intents & GatewayIntentBits.GuildPresences) !== 0;
        frame.d.intents = dbc.intents;
        frame.d.shard = [0, dbc.shards];
        log(
            `identify ok: bot ${dbc.botId}, intents ${dbc.intents}, shards ${dbc.shards}` +
                `${data.presenceIntent ? ", presence intent" : ", NO presence intent"}${data.testMode ? " (test)" : ""}`,
        );
    } else {
        // No login-derived metadata (token restored from an older shim, or a
        // login response without dbc_* fields). Forward verbatim with the
        // safe non-privileged intents mask; Discord validates the token and
        // closes 4004/4013/4014 for bad tokens/ints, which we relay to the
        // client. botId is derived from READY when it arrives.
        data.membersIntent = false;
        frame.d.intents = SAFE_DEFAULT_INTENTS;
        log("identify (verbatim, no dbc auth metadata — safe default intents)");
    }
    sendUpstream(ws, JSON.stringify(frame));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function connectUpstream(ws: any) {
    const data = ws.data as ClientData;
    const mock = testUpstream();
    data.testMode = !!mock;
    const upstream = new WebSocket(mock ?? `wss://gateway.discord.gg/?v=${data.version}&encoding=json`);
    data.upstream = upstream;
    if (mock) log("upstream => TEST mock (ws://127.0.0.1:3030)");

    upstream.onopen = () => {
        log(`upstream gateway connected${mock ? " (test)" : ""}`);
        // Flush frames the client sent during the handshake (IDENTIFY etc.)
        // BEFORE anything upstream is forwarded, preserving order.
        const queue = data.pendingUpstream;
        data.pendingUpstream = [];
        for (const pending of queue) {
            try {
                upstream.send(pending);
            } catch {}
        }
        if (queue.length) log(`flushed ${queue.length} queued client frame(s) to upstream`);
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    upstream.onmessage = (event: any) => {
        const payload = event.data as string | Uint8Array;
        if (typeof payload !== "string") {
            // Compressed frame — passthrough untouched.
            if (!(ws.data as ClientData).closing) ws.send(payload);
            return;
        }
        // eslint-disable-next-line no-lone-blocks
        {
            // SYNCHRONOUS dispatch (FC constraint — see header comment): the
            // old promise-chain wrapper made every continuation after an
            // await unreachable on the published runtime. Every branch below
            // is sync; the single async side-effect (unknown-DM channel
            // fetch) is detached with a timeout so it can never gate or
            // reorder the relay.
            try {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                let frame: any;
                try {
                    frame = JSON.parse(payload);
                } catch {
                    if (!data.closing) ws.send(payload);
                    return;
                }
                frameLog("U->C", frame);
                if (typeof frame.s === "number") data.lastSeq = frame.s;
                if (data.kind === "user") {
                    // HUMAN session: real user READYs are natively complete —
                    // NO shaping, NO persona seeding, NO experiments/fake-
                    // profile injection. Only the pipe bookkeeping (DM store
                    // key + reconnect address) applies; everything else goes
                    // through untouched.
                    if (frame.op === 0 && frame.t === "READY") {
                        if (!data.botId && frame.d?.user?.id) {
                            data.botId = String(frame.d.user.id);
                            data.knownDMs = new Set<string>(loadDMs(data.botId).map(c => c.id));
                        }
                        if (data.clientWsOrigin && frame.d) frame.d.resume_gateway_url = data.clientWsOrigin;
                        log(`READY (user session${data.botId ? `, user ${data.botId}` : ""}) — relayed verbatim`);
                    }
                    if (frame.op === 0 && frame.t === "CHANNEL_CREATE" && frame.d?.type === 1 && data.botId) {
                        data.knownDMs.add(String(frame.d.id));
                        upsertDM(data.botId, frame.d);
                    }
                    if (frame.op === 0 && frame.t === "CHANNEL_DELETE" && frame.d?.type === 1 && data.botId) {
                        data.knownDMs.delete(String(frame.d.id));
                        removeDM(data.botId, String(frame.d.id));
                    }
                    sendClient(ws, JSON.stringify(frame));
                    return;
                }
                if (frame.op === 0 && frame.t == null) {
                    // op0 without a dispatch type is never legitimate on the
                    // wire (some upstreams/tests answer op8 with junk like
                    // this) — swallow it instead of confusing the client.
                    if (!data.droppedNullDispatch) {
                        data.droppedNullDispatch = true;
                        log("dropping upstream op0 with null type (junk dispatch)");
                    }
                    return;
                }
                if (frame.op === 11 && !data.sawAck) {
                    data.sawAck = true;
                    log("first upstream heartbeat ACK");
                }
                if (frame.op === 0 && frame.t === "READY") {
                    // Sessions identified without dbc_* metadata learn their
                    // botId only here (READY.user IS the bot) — the DM store
                    // and shapeReady's persisted channels key off it.
                    if (!data.botId && frame.d?.user?.id) {
                        data.botId = String(frame.d.user.id);
                        data.knownDMs = new Set<string>(loadDMs(data.botId).map(c => c.id));
                    }
                    if (data.botId) {
                        shapeReady(frame.d, data.botId);
                        for (const ch of frame.d.private_channels || []) data.knownDMs.add(ch.id);
                        log("READY shaped");
                    }
                    // Keep reconnects on the relay: the client stores
                    // resume_gateway_url verbatim (query params preserved) and
                    // reconnects there directly. If it pointed at the upstream
                    // (gateway.discord.gg / mock), reconnects would bypass every
                    // pipe fix-up and hydrate a raw, bot-unshaped READY.
                    if (data.clientWsOrigin) frame.d.resume_gateway_url = data.clientWsOrigin;
                    sendClient(ws, JSON.stringify(frame));
                    return;
                }
                if (frame.op === 0 && frame.t === "READY_SUPPLEMENTAL") {
                    // Seed the welcome persona's presence so the DM list dot
                    // renders ONLINE (the mock's supplemental presences use
                    // this exact shape; bot supplemental payloads carry none
                    // of their own).
                    try {
                        if (Array.isArray(frame.d)) frame.d = { guilds: [], presences: [] };
                        if (!Array.isArray(frame.d.presences)) frame.d.presences = [];
                        frame.d.presences = frame.d.presences.filter(
                            (p: any) => String(p?.user?.id ?? "") !== WELCOME_DM_USER.id,
                        );
                        frame.d.presences.push({
                            user: { id: WELCOME_DM_USER.id },
                            status: "online",
                            activities: [],
                            client_status: { web: "online" },
                        });
                    } catch {}
                    sendClient(ws, JSON.stringify(frame));
                    // Welcome persona presence — delivered as a raw
                    // guild-less PRESENCE_UPDATE dispatch: the client's
                    // presence reducer keys guild-less updates under @me,
                    // which is exactly what the DM-list avatar dot reads.
                    // (The supplemental presences array alone is NOT picked
                    // up for users who share no guild with the bot.)
                    sendClient(
                        ws,
                        JSON.stringify({
                            op: 0,
                            t: "PRESENCE_UPDATE",
                            s: data.lastSeq,
                            d: {
                                user: { id: WELCOME_DM_USER.id },
                                status: "online",
                                activities: [],
                                client_status: { web: "online" },
                            },
                        }),
                    );
                    // Presence update — the bot's client status (the plugin does
                    // this from READY_SUPPLEMENTAL too).
                    sendClient(
                        ws,
                        JSON.stringify({ op: 3, d: { status: "online", since: null, activities: [], afk: false } }),
                    );
                    return;
                }
                if (frame.op === 0 && frame.t === "MESSAGE_CREATE" && frame.d && !frame.d.guild_id) {
                    const channelId = String(frame.d.channel_id || "");
                    if (channelId && data.botId && !data.knownDMs.has(channelId)) {
                        // Unknown DM channel — fetch it out-of-band (detached:
                        // never inside this synchronous dispatch) and dispatch
                        // a synthetic CHANNEL_CREATE when it resolves. The
                        // MESSAGE_CREATE itself relays immediately below.
                        const seq = frame.s ?? null;
                        const botId = data.botId;
                        const token = data.lastToken;
                        void (async () => {
                            try {
                                const res = await fetch(`https://canary.discord.com/api/v9/channels/${channelId}`, {
                                    headers: { Authorization: `Bot ${token}`, "User-Agent": UA },
                                    signal: AbortSignal.timeout(10_000),
                                });
                                if (!res.ok) return;
                                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                const channel: any = await res.json();
                                if (channel.type !== 1) return;
                                data.knownDMs.add(channel.id);
                                upsertDM(botId, channel);
                                sendClient(
                                    ws,
                                    JSON.stringify({ op: 0, t: "CHANNEL_CREATE", s: seq, d: channel }),
                                );
                                log(`synthetic CHANNEL_CREATE for unknown DM ${channelId}`);
                            } catch {
                                // Timed out / offline — the DM simply appears on
                                // the next full resync. Never fatal.
                            }
                        })();
                    }
                    sendClient(ws, JSON.stringify(frame));
                    return;
                }
                if (frame.op === 0 && (frame.t === "GUILD_CREATE" || frame.t === "GUILD_UPDATE")) {
                    hardenGuild(frame.d);
                }
                if (frame.op === 0 && frame.t === "GUILD_CREATE" && frame.d) {
                    ingestGuildCreate(data, frame.d);
                    upgradeGuildPayloadForClient(frame.d);
                }
                if (frame.op === 0 && frame.t === "GUILD_UPDATE" && frame.d) {
                    ingestGuildRolesReplace(data, frame.d);
                }
                if (frame.op === 0 && (frame.t === "GUILD_ROLE_CREATE" || frame.t === "GUILD_ROLE_UPDATE") && frame.d) {
                    ingestRoleUpsert(data, frame.d);
                }
                if (frame.op === 0 && frame.t === "GUILD_ROLE_DELETE" && frame.d) {
                    ingestRoleDelete(data, frame.d);
                }
                if (frame.op === 0 && frame.t === "GUILD_MEMBERS_CHUNK" && frame.d) {
                    ingestMembersChunk(data, frame.d);
                    // Chunks arrived in response to an op8 pull — re-serve the
                    // ranges the client already asked for with the fuller list.
                    initMemberFields(data);
                    const chunkGuildId = String(frame.d.guild_id ?? "");
                    const pendingRanges = data.memberRangeRequests.get(chunkGuildId);
                    const chunkLayout = buildMemberLayout(data, chunkGuildId);
                    if (pendingRanges && chunkLayout) {
                        sendMemberListSync(ws, data, chunkGuildId, chunkLayout, pendingRanges);
                    }
                }
                if (frame.op === 0 && (frame.t === "GUILD_MEMBER_ADD" || frame.t === "GUILD_MEMBER_UPDATE") && frame.d) {
                    upsertMember(data, String(frame.d.guild_id ?? ""), frame.d);
                }
                if (frame.op === 0 && frame.t === "GUILD_MEMBER_REMOVE" && frame.d) {
                    removeMember(data, String(frame.d.guild_id ?? ""), String(frame.d.user?.id ?? ""));
                }
                if (frame.op === 0 && frame.t === "PRESENCE_UPDATE" && frame.d) {
                    ingestPresenceUpdate(data, frame.d);
                }
                if (frame.op === 0 && frame.t === "GUILD_DELETE" && frame.d) {
                    initMemberFields(data);
                    const goneGuildId = String(frame.d.id ?? "");
                    data.memberGuilds.delete(goneGuildId);
                    data.memberLayouts.delete(goneGuildId);
                    data.memberRangeRequests.delete(goneGuildId);
                }
                if (frame.op === 0 && frame.t === "CHANNEL_CREATE" && frame.d?.type === 1 && data.botId) {
                    data.knownDMs.add(String(frame.d.id));
                    upsertDM(data.botId, frame.d);
                }
                if (frame.op === 0 && frame.t === "CHANNEL_DELETE" && frame.d?.type === 1 && data.botId) {
                    data.knownDMs.delete(String(frame.d.id));
                    removeDM(data.botId, String(frame.d.id));
                }
                sendClient(ws, JSON.stringify(frame));
            } catch (err) {
                console.error("[pipe] upstream frame error:", err);
            }
        }
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    upstream.onclose = (event: any) => {
        const code: number = typeof event.code === "number" ? event.code : 1006;
        const reason: string = event.reason || "";
        log(`upstream closed (${code}) ${reason}`);
        data.pendingUpstream = [];
        if (data.closing) return;
        data.closing = true;
        // 4013/4014 (invalid / disallowed intents) -> 4004 so the client
        // logs out cleanly instead of retry-looping (plugin handleClosePatch).
        const clientCode = code === 4013 || code === 4014 ? 4004 : code;
        try {
            ws.close(clientCode, code === 4013 || code === 4014 ? "Login Failure: Invalid intent(s)" : reason);
        } catch {}
    };

    upstream.onerror = () => {
        log("upstream error");
    };
}

log(`Discord gateway pipe listening on ws://127.0.0.1:${PORT}/gateway`);

