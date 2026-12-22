// Gated in-process mock Discord GATEWAY for end-to-end testing of the pipe
// (member bar synthesis etc.) without ever touching a real token.
//
// SAME gate as the pipe's test-upstream override: only active while the
// marker file /tmp/dbc-pipe-mock exists (never true in production). When the
// marker appears, a tiny gateway that speaks just enough of the protocol for
// the web client to boot is served on ws://127.0.0.1:3030 (the pipe's
// TEST_UPSTREAM_URL). The handle is kept on globalThis so bun --hot reloads
// reuse/close the same listener instead of fighting EADDRINUSE.
//
// REST is NOT mocked here — the sentinel-gated discord-server (3033) already
// covers REST; this is gateway-only mocking, so message lists stay empty in
// test sessions (expected).

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const MOCK_PORT = 3030;
const MARKER = "/tmp/dbc-pipe-mock";

const BOT = { id: "1000000000000000001", username: "DemoBot", discriminator: "0", global_name: "DemoBot", avatar: null, bot: true, public_flags: 0 };

const USERS = {
    alice: { id: "1000000000000000101", username: "alice_w", discriminator: "0", global_name: "Alice Wonders", avatar: null, bot: false, public_flags: 0 },
    bob: { id: "1000000000000000102", username: "bobbybuilds", discriminator: "0", global_name: "Bobby Builds", avatar: null, bot: false, public_flags: 0 },
    carol: { id: "1000000000000000103", username: "carol.codes", discriminator: "0", global_name: "Carol", avatar: null, bot: false, public_flags: 0 },
    dave: { id: "1000000000000000104", username: "dave", discriminator: "2048", global_name: null, avatar: null, bot: false, public_flags: 0 },
    erin: { id: "1000000000000000105", username: "erin_z", discriminator: "0", global_name: "Erin Z", avatar: null, bot: false, public_flags: 0 },
};

const member = (user: { id: string; username: string; global_name?: string | null; discriminator: string }, roles: string[], nick: string | null = null) => ({
    user,
    roles,
    nick,
    joined_at: "2024-01-01T00:00:00.000000+00:00",
    deaf: false,
    mute: false,
    flags: 0,
    pending: false,
});

const presence = (id: string, status: string) => ({ user: { id }, status, activities: [], client_status: { web: status } });

const G1 = "9001";
const G2 = "9100";
const CH_G1_GENERAL = "9002";
const CH_G1_DEV = "9003";
const CH_G2_LOBBY = "9101";

const textChannel = (id: string, guildId: string, name: string, position: number, extra: Any = {}) => ({
    id,
    type: 0,
    guild_id: guildId,
    name,
    position,
    parent_id: null,
    topic: null,
    last_message_id: "1000000000000000999",
    rate_limit_per_user: 0,
    permission_overwrites: [],
    flags: 0,
    ...extra,
});

const ROLES_G1 = [
    { id: G1, name: "@everyone", color: 0, hoist: false, position: 0, permissions: "104324673", managed: false, mentionable: false, flags: 0 },
    { id: "9000000000000000091", name: "Admin", color: 0xf23f43, hoist: true, position: 3, permissions: "8", managed: false, mentionable: true, flags: 0 },
    { id: "9000000000000000092", name: "Mods", color: 0x23a55a, hoist: true, position: 2, permissions: "1374391697927", managed: false, mentionable: true, flags: 0 },
];

const GUILD1 = {
    id: G1,
    name: "Demo Community",
    joined_at: "2024-01-01T00:00:00.000000+00:00",
    // 2025 client protocol: these guild fields ride as sync objects/arrays in
    // GUILD_CREATE — missing ones crash stores during dispatch (e.g.
    // GuildStickersStore "e is not iterable" → socket reset → boot splash).
    stickers: [],
    emojis: [],
    icon: null,
    banner: null,
    splash: null,
    discovery_splash: null,
    owner_id: USERS.alice.id,
    afk_channel_id: null,
    afk_timeout: 300,
    verification_level: 0,
    default_message_notifications: 0,
    explicit_content_filter: 0,
    roles: ROLES_G1,
    emojis: [],
    features: [],
    mfa_level: 0,
    application_id: null,
    system_channel_id: CH_G1_GENERAL,
    system_channel_flags: 0,
    rules_channel_id: null,
    max_presences: null,
    max_members: 500000,
    vanity_url_code: null,
    description: null,
    premium_tier: 0,
    premium_subscription_count: 0,
    preferred_locale: "en-US",
    public_updates_channel_id: null,
    nsfw_level: 0,
    premium_progress_bar_enabled: false,
    hub_type: null,
    incidents_data: null,
    member_count: 6,
    large: false,
    unavailable: false,
    channels: [
        textChannel(CH_G1_GENERAL, G1, "general", 0, { topic: "Welcome to the demo community!" }),
        textChannel(CH_G1_DEV, G1, "dev-talk", 1, { topic: "Engineering chatter" }),
    ],
    members: [
        member(USERS.alice, ["9000000000000000091"]),
        member(USERS.bob, ["9000000000000000092"], "Bob the Builder"),
        member(USERS.carol, []),
        member(USERS.dave, []),
        member(BOT, ["9000000000000000092"]),
    ],
    presences: [presence(USERS.alice.id, "online"), presence(USERS.bob.id, "idle"), presence(USERS.carol.id, "dnd"), presence(USERS.erin.id, "online")],
    voice_states: [],
    guild_scheduled_events: [],
    threads: [],
    stage_instances: [],
};

const ROLES_G2 = [
    { id: G2, name: "@everyone", color: 0, hoist: false, position: 0, permissions: "104324673", managed: false, mentionable: false, flags: 0 },
    { id: "9100000000000000091", name: "Gamers", color: 0x9b59b6, hoist: true, position: 1, permissions: "104324673", managed: false, mentionable: true, flags: 0 },
];

// member_count (4) deliberately exceeds the members array (3): the client's
// first member-list request triggers the pipe's op8 full-chunk pull and the
// mock answers with the missing member — exercising the chunk ingest +
// re-sync path end to end.
const GUILD2 = {
    id: G2,
    name: "Gaming Hub",
    joined_at: "2024-01-01T00:00:00.000000+00:00",
    stickers: [],
    emojis: [],
    icon: null,
    banner: null,
    splash: null,
    discovery_splash: null,
    owner_id: USERS.erin.id,
    afk_channel_id: null,
    afk_timeout: 300,
    verification_level: 0,
    default_message_notifications: 0,
    explicit_content_filter: 0,
    roles: ROLES_G2,
    emojis: [],
    features: [],
    mfa_level: 0,
    application_id: null,
    system_channel_id: CH_G2_LOBBY,
    system_channel_flags: 0,
    rules_channel_id: null,
    max_presences: null,
    max_members: 500000,
    vanity_url_code: null,
    description: null,
    premium_tier: 0,
    premium_subscription_count: 0,
    preferred_locale: "en-US",
    public_updates_channel_id: null,
    nsfw_level: 0,
    premium_progress_bar_enabled: false,
    hub_type: null,
    incidents_data: null,
    member_count: 4,
    large: false,
    unavailable: false,
    channels: [textChannel(CH_G2_LOBBY, G2, "lobby", 0, { topic: "Say hi" })],
    members: [member(USERS.erin, ["9100000000000000091"]), member(USERS.alice, ["9100000000000000091"]), member(BOT, [])],
    presences: [presence(USERS.erin.id, "online"), presence(USERS.alice.id, "online")],
    voice_states: [],
    guild_scheduled_events: [],
    threads: [],
    stage_instances: [],
};

const DM1 = { id: "9200", type: 1, recipients: [USERS.alice], last_message_id: "1000000000000000900", flags: 0 };
const DM2 = { id: "9201", type: 3, recipients: [USERS.alice, USERS.bob, USERS.carol], name: "Weekend Plans", owner_id: USERS.alice.id, last_message_id: "1000000000000000901", flags: 0 };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const globalAny = globalThis as any;

// Unique per module evaluation. bun --hot re-executes this module on every
// reload, and servers from STALE generations keep their sockets but their
// runtime timers silently stop firing — so the mock must be restarted by the
// CURRENT generation instead of being parked on globalThis forever.
const GENERATION = Symbol("dbc-test-mock-generation");

function startMock() {
    globalAny.__dbcMockGen = (globalAny.__dbcMockGen ?? 0) + 1;
    let seq = 0;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sockets = new Set<any>();
    const send = (ws: Any, t: string | null, d: Any, op = 0) => {
        ws.send(JSON.stringify({ t, s: t === null ? null : ++seq, op, d }));
    };

    const server = Bun.serve({
        port: MOCK_PORT,
        fetch(req, server) {
            if (server.upgrade(req)) return;
            return new Response("mock gateway", { status: 426 });
        },
        websocket: {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            open(ws: any) {
                sockets.add(ws);
                ws.send(JSON.stringify({ t: null, s: null, op: 10, d: { heartbeat_interval: 10000, _trace: ["mock-test"] } }));
            },
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            message(ws: any, raw: string | Uint8Array) {
                let p: Any;
                try {
                    p = JSON.parse(String(raw));
                } catch {
                    return;
                }
                switch (p.op) {
                    case 1: // heartbeat
                        ws.send(JSON.stringify({ t: null, s: null, op: 11, d: null }));
                        break;
                    case 2: {
                        // identify
                        console.log("[pipe-test-mock] identify received, generation", globalAny.__dbcMockGen);
                        // Empty-gateway bisect mode (local diagnostics only):
                        // /tmp/dbc-mock-empty → READY with NO guilds and no
                        // further dispatches. Isolates payload-driven boot
                        // crashes from gateway/shim ones.
                        if (require("node:fs").existsSync("/tmp/dbc-mock-empty")) {
                            send(ws, "READY", {
                                v: 10,
                                user: BOT,
                                session_id: "mock-session-empty",
                                resume_gateway_url: `ws://127.0.0.1:${MOCK_PORT}`,
                                private_channels: [DM1, DM2],
                                guilds: [],
                                application: { id: BOT.id, flags: 0 },
                                presences: [],
                                session_type: "normal",
                                user_settings: {},
                                relationships: [],
                            });
                            console.log("[pipe-test-mock] EMPTY mode — no guilds sent");
                            break;
                        }
                        send(ws, "READY", {
                            v: 10,
                            user: BOT,
                            session_id: "mock-session-1",
                            resume_gateway_url: `ws://127.0.0.1:${MOCK_PORT}`,
                            private_channels: [DM1, DM2],
                            guilds: [
                                { id: G1, unavailable: true },
                                { id: G2, unavailable: true },
                            ],
                            application: { id: BOT.id, flags: 0 },
                            presences: [],
                            session_type: "normal",
                            user_settings: {},
                            relationships: [],
                        });
                        send(ws, "READY_SUPPLEMENTAL", {
                            guilds: [
                                { id: G1, presences: GUILD1.presences },
                                { id: G2, presences: GUILD2.presences },
                            ],
                            presences: [...GUILD1.presences, ...GUILD2.presences],
                            private_channels: [DM1, DM2],
                        });
                        // NOTE: sent synchronously — bun --hot generations
                        // serve stale closures whose timers never fire.
                        send(ws, "GUILD_CREATE", GUILD1);
                        send(ws, "GUILD_CREATE", GUILD2);
                        // Self membership dispatch — the client's
                        // joined-vs-preview UI checks the self member record
                        // (getSelfMember), which for bots otherwise never
                        // arrives outside GUILD_CREATE processing.
                        send(ws, "GUILD_MEMBER_ADD", {
                            guild_id: G1,
                            ...member(BOT, ["9000000000000000092"]),
                            pending: false,
                        });
                        send(ws, "GUILD_MEMBER_ADD", {
                            guild_id: G2,
                            ...member(BOT, []),
                            pending: false,
                        });
                        break;
                    }
                    case 6: // resume
                        send(ws, "RESUMED", { _trace: ["mock-test"] });
                        break;
                    case 8: {
                        console.log("[pipe-test-mock] op8 received gen", globalAny.__dbcMockGen);
                        // REQUEST_GUILD_MEMBERS — GUILD2 is short one member;
                        // deliver the missing one as a chunk so the pipe's
                        // chunk ingest + member-bar re-sync path is covered.
                        const guildId = String(p.d?.guild_id ?? "");
                        if (guildId === G1) {
                            send(ws, "GUILD_MEMBERS_CHUNK", {
                                guild_id: G1,
                                members: [member({ id: "1000000000000000106", username: "frank_f", discriminator: "0", global_name: "Frank Fresh", avatar: null, bot: false, public_flags: 0 }, [])],
                                presences: [],
                                chunk_index: 0,
                                chunk_count: 1,
                                not_found: [],
                            });
                        }
                        if (guildId === G2) {
                            send(ws, "GUILD_MEMBERS_CHUNK", {
                                guild_id: G2,
                                members: [member(USERS.dave, [])],
                                presences: [],
                                chunk_index: 0,
                                chunk_count: 1,
                                not_found: [],
                            });
                        }
                        break;
                    }
                    default:
                        break;
                }
            },
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            close(ws: any) {
                sockets.delete(ws);
            },
        },
    });

    return {
        stop() {
            try {
                server.stop(true);
            } catch {}
        },
    };
}

/** Idempotent: starts the mock while the gate file exists, stops it when it
 * disappears. Safe across bun --hot reloads (handle parked on globalThis). */
export function maintainTestMockUpstream() {
    let gated = false;
    try {
        gated = require("node:fs").existsSync(MARKER);
    } catch {}
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const handle = globalAny.__dbcTestMockServer as any;
    if (gated && (!handle || handle.__gen !== GENERATION)) {
        if (handle) {
            try {
                handle.stop();
            } catch {}
        }
        let fresh: { stop: () => void; __gen?: symbol } | null = null;
        try {
            fresh = startMock();
        } catch (err) {
            // Port already owned (e.g. the standalone discord-mock mini-service
            // is running). Its protocol is identical and testUpstream() dials
            // ws://127.0.0.1:3030 either way — keep booting the pipe instead
            // of dying at module scope (a dead pipe looks like a "broken
            // gateway" to every client).
            console.log(`[pipe-test-mock] in-process mock not started: ${err instanceof Error ? err.message : err}`);
        }
        if (fresh) {
            fresh.__gen = GENERATION;
            globalAny.__dbcTestMockServer = fresh;
            console.log("[pipe-test-mock] mock gateway listening on ws://127.0.0.1:" + MOCK_PORT);
        }
    } else if (!gated && handle) {
        handle.stop();
        globalAny.__dbcTestMockServer = undefined;
        console.log("[pipe-test-mock] mock gateway stopped (gate removed)");
    }
}
