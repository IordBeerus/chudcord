// Mock Discord API + Gateway for end-to-end testing of the web client.
// REST:   http://localhost:3030/api/v10/*
// Gateway: ws://localhost:3030/?v=10&encoding=json

const PORT = 3030;

// ─── fixtures ────────────────────────────────────────────────────
const BOT = { id: "1000000000000000001", username: "DemoBot", discriminator: "0", global_name: "DemoBot", avatar: null, bot: true, accent_color: 0x5865f2, public_flags: 0 };

const USERS = {
  alice: { id: "1000000000000000101", username: "alice_w", discriminator: "0", global_name: "Alice Wonders", avatar: null, bot: false, accent_color: 0xeb459e },
  bob: { id: "1000000000000000102", username: "bobbybuilds", discriminator: "0", global_name: "Bobby Builds", avatar: null, bot: false, accent_color: 0x23a55a },
  carol: { id: "1000000000000000103", username: "carol.codes", discriminator: "0", global_name: "Carol", avatar: null, bot: false, accent_color: 0xf0b232 },
  dave: { id: "1000000000000000104", username: "dave", discriminator: "2048", global_name: null, avatar: null, bot: false },
  erin: { id: "1000000000000000105", username: "erin_z", discriminator: "0", global_name: "Erin Z", avatar: null, bot: false },
  // Fixture BOT member — lets the E2E exercise the mention → profile popout →
  // DM-a-bot flow (client behavior tests only; real env proxies to Discord).
  helperBot: { id: "1000000000000000110", username: "helperbot", discriminator: "0", global_name: "HelperBot", avatar: null, bot: true, bot_public: true, public_flags: 0 },
};

const ROLE_IDS = { admin: "9000000000000000091", mods: "9000000000000000092", everyone: "9001" };

const GUILD1 = "9001";
const GUILD2 = "9100";

const CH = {
  g1General: "9002",
  g1Dev: "9003",
  g1Voice: "9004",
  g1Cat: "9010",
  g1Announce: "9011",
  g1Off: "9012",
  g1Voice2: "9013",
  g2Lobby: "9101",
  g2Clips: "9102",
  g2Announce: "9103",
  g2Voice: "9104",
  dm1: "9200",
  dm2: "9201",
};

const now = Date.now();
const sf = (i: number) => String(1000000000000000000n + BigInt(i) - BigInt(500));

const role = (id: string, name: string, color: number, hoist: boolean, position: number) => ({
  id, name, color, hoist, position, permissions: "1374891284041", managed: false, mentionable: true,
});

const member = (user: { id: string; username: string; global_name?: string | null; discriminator: string }, roles: string[], nick?: string | null) => ({
  user, roles, nick: nick ?? null, joined_at: new Date(now - 86400000 * 200).toISOString(), deaf: false, mute: false,
});

const presence = (id: string, status: string) => ({ user: { id }, status, activities: status === "idle" ? [] : [], client_status: { web: status } });

const GUILD1_OBJ = {
  id: GUILD1,
  name: "Demo Community",
  icon: null,
  banner: null,
  splash: null,
  discovery_splash: null,
  owner_id: USERS.alice.id,
  features: [],
  premium_tier: 1,
  premium_subscription_count: 3,
  member_count: 6,
  verification_level: 0,
  roles: [
    role("9001", "@everyone", 0, false, 0),
    role(ROLE_IDS.admin, "Admin", 0xf23f43, true, 3),
    role(ROLE_IDS.mods, "Mods", 0x23a55a, true, 2),
    role("9000000000000000093", "Developers", 0x5865f2, true, 1),
  ],
  emojis: [],
  channels: [
    { id: CH.g1Cat, type: 4, guild_id: GUILD1, name: "Text Channels", position: 0 },
    { id: CH.g1General, type: 0, guild_id: GUILD1, name: "general", position: 1, parent_id: CH.g1Cat, topic: "Welcome to the demo community! Be nice. <a:wow:123>" ? "Welcome to the demo community! Be nice." : "", last_message_id: sf(80), rate_limit_per_user: 0 },
    { id: CH.g1Dev, type: 0, guild_id: GUILD1, name: "dev-talk", position: 2, parent_id: CH.g1Cat, topic: "Engineering chatter", last_message_id: sf(60) },
    { id: CH.g1Off, type: 0, guild_id: GUILD1, name: "off-topic", position: 3, parent_id: CH.g1Cat, nsfw: false, last_message_id: sf(40) },
    { id: CH.g1Announce, type: 5, guild_id: GUILD1, name: "announcements", position: 0, parent_id: null, topic: "Big news only", last_message_id: sf(70) },
    { id: CH.g1Voice, type: 2, guild_id: GUILD1, name: "General Voice", position: 4, parent_id: null },
    { id: CH.g1Voice2, type: 13, guild_id: GUILD1, name: "Stage", position: 5, parent_id: null },
  ],
  members: [
    member(USERS.alice, [ROLE_IDS.admin]),
    member(USERS.bob, [ROLE_IDS.mods, "9000000000000000093"], "Bob the Builder"),
    member(USERS.carol, ["9000000000000000093"]),
    member(USERS.dave, []),
    member(USERS.helperBot, []),
    member(BOT, [ROLE_IDS.mods]),
  ],
  presences: [presence(USERS.alice.id, "online"), presence(USERS.bob.id, "idle"), presence(USERS.carol.id, "dnd"), presence(USERS.erin.id, "online")],
  voice_states: [
    { guild_id: GUILD1, channel_id: CH.g1Voice, user_id: USERS.bob.id, session_id: "s1", deaf: false, mute: false, self_deaf: true, self_mute: true, self_video: false, suppress: false },
    { guild_id: GUILD1, channel_id: CH.g1Voice, user_id: USERS.carol.id, session_id: "s2", deaf: false, mute: false, self_deaf: false, self_mute: false, self_video: false, suppress: false },
  ],
};

const GUILD2_OBJ = {
  id: GUILD2,
  name: "Gaming Hub",
  icon: null,
  banner: null,
  splash: null,
  discovery_splash: null,
  owner_id: USERS.erin.id,
  features: [],
  premium_tier: 0,
  member_count: 4,
  roles: [role("9100", "@everyone", 0, false, 0), role("9100000000000000091", "Gamers", 0x9b59b6, true, 1)],
  emojis: [],
  channels: [
    { id: CH.g2Lobby, type: 0, guild_id: GUILD2, name: "lobby", position: 0, topic: "Say hi", last_message_id: sf(50) },
    { id: CH.g2Clips, type: 0, guild_id: GUILD2, name: "clips", position: 1, last_message_id: sf(45) },
    { id: CH.g2Announce, type: 5, guild_id: GUILD2, name: "patch-notes", position: 2, topic: "Game updates", last_message_id: sf(44) },
    { id: CH.g2Voice, type: 2, guild_id: GUILD2, name: "Squad Up", position: 3 },
  ],
  members: [member(USERS.erin, ["9100000000000000091"]), member(USERS.alice, ["9100000000000000091"]), member(BOT, [])],
  presences: [presence(USERS.erin.id, "online"), presence(USERS.alice.id, "online")],
  voice_states: [],
};

const DM1 = { id: CH.dm1, type: 1, recipients: [USERS.alice], last_message_id: sf(90) };
const DM2 = { id: CH.dm2, type: 3, recipients: [USERS.alice, USERS.bob, USERS.carol], name: "Weekend Plans", owner_id: USERS.alice.id, last_message_id: sf(85) };
// Pre-seeded DM with the fixture BOT (E2E: direct navigation + composer send
// against the sentinel-gated mock REST; mirrors a REST-created DM channel).
const DM3 = { id: "92110", type: 1, recipients: [USERS.helperBot], last_message_id: null, flags: 0 };

// ─── messages ────────────────────────────────────────────────────
type Msg = Record<string, unknown>;
const messages = new Map<string, Msg[]>();
let msgSeq = 1;

function addMessage(channelId: string, m: Msg) {
  if (!messages.has(channelId)) messages.set(channelId, []);
  messages.get(channelId)!.push(m);
  return m;
}

function seed() {
  // general — rich variety
  addMessage(CH.g1General, { id: sf(10), channel_id: CH.g1General, author: USERS.alice, content: "Welcome to **Demo Community**! This client is a web version of @aiko-chan-ai/DiscordBotClient.", timestamp: new Date(now - 86400000 * 2).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], type: 0, pinned: true });
  addMessage(CH.g1General, { id: sf(11), channel_id: CH.g1General, author: USERS.bob, content: "Whoa, it really looks like the desktop app 👀\n- coherent member list\n- reactions\n- embeds\n- even the typing dots", timestamp: new Date(now - 86400000 * 2 + 60000).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], type: 0, pinned: false });
  addMessage(CH.g1General, { id: sf(12), channel_id: CH.g1General, author: USERS.carol, content: "Here's a `code` test:\n```ts\nconst wow = true;\nconsole.log(\"it works\", wow);\n```\nAnd a quote:\n> Everything looks identical\n> even the scrollbars", timestamp: new Date(now - 3600000 * 5).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], type: 0, pinned: false });
  addMessage(CH.g1General, { id: sf(13), channel_id: CH.g1General, author: USERS.alice, content: "Rich embed incoming:", timestamp: new Date(now - 3600000 * 2).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], type: 0, pinned: false });
  addMessage(CH.g1General, { id: sf(14), channel_id: CH.g1General, author: BOT, content: "", timestamp: new Date(now - 3600000 * 2 + 2000).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [{ title: "DiscordBotClient — GitHub", url: "https://github.com/aiko-chan-ai/DiscordBotClient", description: "A **Discord bot client** that lets you use Discord through a bot token. This web version recreates the whole experience in the browser.", color: 0x5865f2, fields: [{ name: "Messages", value: "Full render", inline: true }, { name: "Embeds", value: "Like this one", inline: true }, { name: "Reactions", value: "Yes", inline: true }], footer: { text: "Demo Mode" }, timestamp: new Date(now - 3600000 * 2).toISOString(), thumbnail: { url: "https://picsum.photos/seed/dclogo/128/128" }, image: { url: "https://picsum.photos/seed/dcchat/640/360" }, author: { name: "aiko-chan-ai", icon_url: "https://picsum.photos/seed/aiko/64/64" } }], type: 0, pinned: false });
  addMessage(CH.g1General, { id: sf(15), channel_id: CH.g1General, author: USERS.erin, content: "Reaction test — click these!", timestamp: new Date(now - 3600000).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], type: 0, pinned: false, reactions: [{ count: 5, me: false, emoji: { id: null, name: "🔥" } }, { count: 2, me: true, emoji: { id: null, name: "🎉" } }] });
  addMessage(CH.g1General, { id: sf(16), channel_id: CH.g1General, author: USERS.bob, content: "Reply thread test", timestamp: new Date(now - 1800000).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], type: 19, pinned: false, message_reference: { message_id: sf(15), channel_id: CH.g1General, guild_id: GUILD1 }, referenced_message: null });
  addMessage(CH.g1General, { id: sf(17), channel_id: CH.g1General, author: USERS.carol, content: "Hello <@1000000000000000001> and @Mods, check <#9003> — image below 👇", timestamp: new Date(now - 900000).toISOString(), tts: false, mention_everyone: false, mentions: [BOT], mention_roles: [ROLE_IDS.mods], attachments: [], embeds: [], type: 0, pinned: false });
  addMessage(CH.g1General, { id: sf(18), channel_id: CH.g1General, author: USERS.alice, content: "", timestamp: new Date(now - 600000).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [{ id: "att1", filename: "sunset.png", size: 1234567, url: "https://picsum.photos/seed/sunset/640/400", proxy_url: "https://picsum.photos/seed/sunset/640/400", content_type: "image/png", width: 640, height: 400 }], embeds: [], type: 0, pinned: false });
  addMessage(CH.g1General, { id: sf(19), channel_id: CH.g1General, author: USERS.dave, content: "Timestamp test: meeting at <t:" + Math.floor((now + 7200000) / 1000) + ":F> (<t:" + Math.floor((now + 7200000) / 1000) + ":R>)", timestamp: new Date(now - 300000).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], type: 0, pinned: false });
  addMessage(CH.g1General, { id: sf(20), channel_id: CH.g1General, author: BOT, content: "Joined **Demo Community** — say hello! You can find me via the rail on the left.", timestamp: new Date(now - 86400000 * 3).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], type: 7, pinned: false });
  // dev-talk
  addMessage(CH.g1Dev, { id: sf(30), channel_id: CH.g1Dev, author: USERS.carol, content: "The gateway client in this app handles **resume + heartbeat** automatically.", timestamp: new Date(now - 7200000).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], type: 0 });
  addMessage(CH.g1Dev, { id: sf(31), channel_id: CH.g1Dev, author: USERS.bob, content: "And the REST proxy retries on 429s. Neat.", timestamp: new Date(now - 7100000).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], type: 0 });
  // announcements
  addMessage(CH.g1Announce, { id: sf(70), channel_id: CH.g1Announce, author: USERS.alice, content: "# v1.0 of the web client is live 🎉", timestamp: new Date(now - 86400000).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], type: 0 });
  // off-topic
  addMessage(CH.g1Off, { id: sf(40), channel_id: CH.g1Off, author: USERS.erin, content: "lol ||spoiler|| test", timestamp: new Date(now - 400000).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], type: 0 });
  // guild 2
  addMessage(CH.g2Lobby, { id: sf(50), channel_id: CH.g2Lobby, author: USERS.erin, content: "GGs only in this server 😤", timestamp: new Date(now - 3600000 * 8).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], type: 0 });
  addMessage(CH.g2Clips, { id: sf(45), channel_id: CH.g2Clips, author: USERS.alice, content: "Post your clips! Files work too 📎", timestamp: new Date(now - 3600000 * 7).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], type: 0 });
  addMessage(CH.g2Announce, { id: sf(44), channel_id: CH.g2Announce, author: USERS.erin, content: "Patch 2.4.2 — bots now allowed in the lobby.", timestamp: new Date(now - 3600000 * 9).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], type: 0 });
  // DMs
  addMessage(CH.dm1, { id: sf(90), channel_id: CH.dm1, author: USERS.alice, content: "Hey <@1000000000000000001>, the web client works! DMs included 📬", timestamp: new Date(now - 600000).toISOString(), tts: false, mention_everyone: false, mentions: [BOT], mention_roles: [], attachments: [], embeds: [], type: 0 });
  addMessage(CH.dm2, { id: sf(85), channel_id: CH.dm2, author: USERS.bob, content: "Group DM test — anyone up for games tonight?", timestamp: new Date(now - 1200000).toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], type: 0 });
}

seed();

const COMMANDS = [
  { id: "7700000000000000001", type: 1, application_id: BOT.id, version: "1690000000000000001", name: "echo", description: "Repeats what you say", options: [{ type: 3, name: "text", description: "Text to repeat", required: true }] },
  { id: "7700000000000000002", type: 1, application_id: BOT.id, version: "1690000000000000002", name: "stats", description: "Shows bot stats", options: [] },
  { id: "7700000000000000003", type: 1, application_id: BOT.id, version: "1690000000000000003", name: "role", description: "Assign a role", options: [{ type: 1, name: "add", description: "Add a role", options: [{ type: 8, name: "role", description: "The role", required: true }] }] },
];

// ─── snowflake ───────────────────────────────────────────────────
let snowflakeCounter = 1000n;
function nextSnowflake(): string {
  snowflakeCounter += 1n;
  return String((BigInt(Date.now() - 1420070400000) << 22n) | (snowflakeCounter & 0x3fffffn));
}

// ─── gateway ─────────────────────────────────────────────────────
let ws = null as any; // Bun WebSocket set
const clients = new Set<any>();

function dispatchToAll(t: string, d: unknown) {
  for (const c of clients) {
    try {
      c.send(JSON.stringify({ t, s: c.__seq++, op: 0, d }));
    } catch {}
  }
}

function fakeReply() {
  const chans = [CH.g1General, CH.g1Dev, CH.g2Lobby, CH.dm1, CH.dm2];
  const target = chans[Math.floor(Math.random() * chans.length)];
  const who = [USERS.alice, USERS.bob, USERS.carol, USERS.erin][Math.floor(Math.random() * 4)];
  const lines = ["Interesting…", "Works on my machine 🤷", "This client is smooth!", "Reacted and approved ✅", "Anyone else seeing the member list? It's perfect.", "gg", "The gateway heartbeat is steady ❤️", "Try the slash commands too!"];
  dispatchToAll("TYPING_START", { channel_id: target, user_id: who.id, timestamp: Math.floor(Date.now() / 1000), member: member(who, []) });
  setTimeout(() => {
    const content = lines[Math.floor(Math.random() * lines.length)];
    const m = addMessage(target, {
      id: nextSnowflake(), channel_id: target, author: who, content, timestamp: new Date().toISOString(),
      tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], type: 0, pinned: false,
    });
    dispatchToAll("MESSAGE_CREATE", m);
  }, 2500);
}

// ─── http handler ────────────────────────────────────────────────
async function handleRest(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\/v10\/?/, "");
  const method = req.method.toUpperCase();
  const ok = (data: unknown, status = 200) =>
    new Response(status === 204 ? null : JSON.stringify(data), {
      status,
      headers: {
        "content-type": "application/json",
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "Content-Type, Authorization",
        "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      },
    });

  // auth check (any token accepted in mock)
  if (!req.headers.get("authorization")) return ok({ message: "401: Unauthorized", code: 0 }, 401);

  const [seg0, seg1, seg2, seg3] = path.split("/");

  if (path === "users/@me" && method === "GET") return ok(BOT);
  if (path === "users/@me/channels") return ok([DM1, DM2, DM3]);
  if (seg0 === "guilds" && seg1 && seg2 === "channels") return ok((seg1 === GUILD1 ? GUILD1_OBJ.channels : GUILD2_OBJ.channels) ?? []);
  if (seg0 === "guilds" && seg1 && seg2 === "members") return ok((seg1 === GUILD1 ? GUILD1_OBJ.members : GUILD2_OBJ.members) ?? []);
  if (path === "applications/@me") return ok({ id: BOT.id, name: "DemoBot", icon: null, description: "Demo bot for the web client", approximate_guild_count: 2 });
  if (path.startsWith("users/@me/guilds")) return ok([GUILD1_OBJ, GUILD2_OBJ].map((g) => ({ id: g.id, name: g.name, icon: g.icon, banner: g.banner, owner: false, permissions: "8", features: [] })));

  if (seg0 === "applications" && seg1 && seg2 === "commands") return ok(COMMANDS);
  if (seg0 === "guilds" && seg2 === "commands") return ok(COMMANDS);
  if (path === "interactions" && method === "POST") {
    const body = await req.json().catch(() => null);
    if (body?.data?.name === "echo") {
      const arg = body.data.options?.[0]?.value ?? "";
      const m = addMessage(body.channel_id, {
        id: nextSnowflake(), channel_id: body.channel_id, author: BOT,
        content: `🔁 ${arg}`, timestamp: new Date().toISOString(), tts: false, mention_everyone: false,
        mentions: [], mention_roles: [], attachments: [], embeds: [], type: 20, pinned: false,
        interaction: { id: nextSnowflake(), type: 2, name: "echo", user: BOT },
      });
      dispatchToAll("MESSAGE_CREATE", m);
    } else if (body?.data?.name === "stats") {
      const m = addMessage(body.channel_id, {
        id: nextSnowflake(), channel_id: body.channel_id, author: BOT,
        content: "", timestamp: new Date().toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [
          { title: "Bot Stats", color: 0x23a55a, fields: [{ name: "Servers", value: "2", inline: true }, { name: "Latency", value: "42 ms", inline: true }, { name: "Uptime", value: "99.9%", inline: true }], footer: { text: "Demo Mode" } },
        ], type: 20, pinned: false, interaction: { id: nextSnowflake(), type: 2, name: "stats", user: BOT },
      });
      dispatchToAll("MESSAGE_CREATE", m);
    }
    return ok(null, 204);
  }

  if (seg0 === "channels" && seg1) {
    const channelId = seg1;
    if (seg2 === "messages" && !seg3 && method === "GET") {
      const limit = Number(url.searchParams.get("limit") ?? 50);
      const before = url.searchParams.get("before");
      const around = url.searchParams.get("around");
      let list = [...(messages.get(channelId) ?? [])].sort((a, b) => String(a.id).localeCompare(String(b.id)));
      if (before) list = list.filter((m) => String(m.id) < before!);
      if (around) {
        const idx = list.findIndex((m) => m.id === around);
        if (idx >= 0) list = list.slice(Math.max(0, idx - 25), idx + 25);
      }
      return ok(list.slice(-limit).reverse());
    }
    if (seg2 === "messages" && seg3 && method === "GET") {
      const found = (messages.get(channelId) ?? []).find((m) => m.id === seg3);
      return found ? ok(found) : ok({ message: "Unknown Message", code: 10008 }, 404);
    }
    if (seg2 === "messages" && !seg3 && method === "POST") {
      const ct = req.headers.get("content-type") ?? "";
      let payload: any = {};
      let attachments: any[] = [];
      if (ct.includes("multipart/form-data")) {
        const form = await req.formData();
        payload = JSON.parse(String(form.get("payload_json") ?? "{}"));
        for (const [k, v] of form.entries()) {
          if (k.startsWith("files[")) {
            const f = v as File;
            attachments.push({ id: attachments.length, filename: f.name, size: f.size, url: `https://picsum.photos/seed/${encodeURIComponent(f.name)}/480/320`, proxy_url: `https://picsum.photos/seed/${encodeURIComponent(f.name)}/480/320`, content_type: f.type, width: 480, height: 320 });
          }
        }
      } else {
        payload = await req.json().catch(() => ({}));
      }
      const replyRef = payload.message_reference?.message_id;
      const referenced = replyRef ? (messages.get(channelId) ?? []).find((m) => m.id === replyRef) ?? null : null;
      const m: any = {
        id: nextSnowflake(), channel_id: channelId, author: BOT, content: payload.content ?? "",
        timestamp: new Date().toISOString(), tts: false, mention_everyone: false, mentions: [], mention_roles: [],
        attachments, embeds: [], type: 0, pinned: false,
      };
      if (replyRef) {
        m.message_reference = { message_id: replyRef, channel_id: channelId };
        m.referenced_message = referenced;
      }
      addMessage(channelId, m);
      dispatchToAll("MESSAGE_CREATE", m);
      fakeReply();
      return ok(m);
    }
    if (seg2 === "messages" && seg3 && method === "PATCH") {
      const body = await req.json().catch(() => ({}));
      const list = messages.get(channelId) ?? [];
      const m: any = list.find((x) => x.id === seg3);
      if (m) {
        m.content = body.content ?? m.content;
        m.edited_timestamp = new Date().toISOString();
        dispatchToAll("MESSAGE_UPDATE", { id: m.id, channel_id: channelId, content: m.content, edited_timestamp: m.edited_timestamp, embeds: m.embeds, attachments: m.attachments, reactions: m.reactions, author: m.author, type: m.type });
        return ok(m);
      }
      return ok({ message: "Unknown Message", code: 10008 }, 404);
    }
    if (seg2 === "messages" && seg3 && method === "DELETE") {
      const list = messages.get(channelId) ?? [];
      const idx = list.findIndex((x) => x.id === seg3);
      if (idx >= 0) {
        list.splice(idx, 1);
        dispatchToAll("MESSAGE_DELETE", { id: seg3, channel_id: channelId });
        return ok(null, 204);
      }
      return ok(null, 204);
    }
    if (seg2 === "typing" && method === "POST") return ok(null, 204);
    if (seg2 === "pins" && method === "GET") {
      const pinned = (messages.get(channelId) ?? []).filter((m: any) => m.pinned);
      return ok({ items: pinned.map((message: any) => ({ message, pinned_at: (message as any).timestamp })) });
    }
    // reactions: channels/:id/messages/:mid/reactions/:emoji/@me
    const reactMatch = /^channels\/([^/]+)\/messages\/([^/]+)\/reactions\/(.+)\/@me$/.exec(path);
    if (reactMatch) {
      const [, cid, mid, emojiRaw] = reactMatch;
      let emojiName = decodeURIComponent(emojiRaw);
      let emojiId: string | null = null;
      if (emojiName.includes(":")) {
        const [n, i] = emojiName.split(":");
        emojiName = n;
        emojiId = i;
      }
      const list = messages.get(cid) ?? [];
      const m: any = list.find((x) => x.id === mid);
      if (m) {
        m.reactions = m.reactions ?? [];
        let r = m.reactions.find((x: any) => (x.emoji.id ?? x.emoji.name) === (emojiId ?? emojiName));
        if (method === "PUT") {
          if (r) {
            r.count += 1;
            r.me = true;
          } else {
            r = { count: 1, me: true, emoji: { id: emojiId, name: emojiName, animated: false } };
            m.reactions.push(r);
          }
          dispatchToAll("MESSAGE_REACTION_ADD", { user_id: BOT.id, channel_id: cid, message_id: mid, emoji: r.emoji });
        } else {
          if (r) {
            r.count -= 1;
            r.me = false;
            if (r.count <= 0) m.reactions = m.reactions.filter((x: any) => x !== r);
            else m.reactions[m.reactions.indexOf(r)] = r;
          }
          dispatchToAll("MESSAGE_REACTION_REMOVE", { user_id: BOT.id, channel_id: cid, message_id: mid, emoji: { id: emojiId, name: emojiName } });
        }
        return ok(null, 204);
      }
      return ok({ message: "Unknown Message", code: 10008 }, 404);
    }
  }

  return ok({ message: "404: Not Found (mock)", code: 0 }, 404);
}

// ─── server ──────────────────────────────────────────────────────
Bun.serve({
  port: PORT,
  async fetch(req, server) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "Content-Type, Authorization",
          "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
        },
      });
    }
    if (url.pathname === "/" || url.pathname.startsWith("/?") || url.searchParams.has("v")) {
      // websocket upgrade (gateway)
      if (server.upgrade(req, { data: { seq: 1 } })) return;
      return new Response("Expected WebSocket", { status: 426 });
    }
    try {
      return await handleRest(req);
    } catch (e) {
      return new Response(JSON.stringify({ message: String(e) }), { status: 500, headers: { "content-type": "application/json" } });
    }
  },
  websocket: {
    open(ws) {
      clients.add(ws);
      ws.__seq = 1;
      ws.send(JSON.stringify({ t: null, s: null, op: 10, d: { heartbeat_interval: 10000, _trace: ["mock"] } }));
    },
    message(ws, raw) {
      const p = JSON.parse(String(raw));
      switch (p.op) {
        case 1: // heartbeat
          ws.send(JSON.stringify({ t: null, s: null, op: 11, d: null }));
          break;
        case 2: { // identify
          ws.__session = "mock-session-" + Math.random().toString(36).slice(2, 10);
          ws.__seq++;
          const send = (t: string, d: unknown) => ws.send(JSON.stringify({ t, s: ws.__seq++, op: 0, d }));
          send("READY", {
            v: 10, user: BOT, session_id: ws.__session, resume_gateway_url: "ws://localhost:3030",
            private_channels: [DM1, DM2, DM3],
            guilds: [{ id: GUILD1, unavailable: true }, { id: GUILD2, unavailable: true }],
            application: { id: BOT.id, flags: 0 },
            presences: [presence(USERS.erin.id, "online"), presence(USERS.alice.id, "online")],
            session_type: "normal", user_settings: {}, relationships: [],
          });
          send("READY_SUPPLEMENTAL", {
            guilds: [{ id: GUILD1, presences: GUILD1_OBJ.presences }, { id: GUILD2, presences: GUILD2_OBJ.presences }],
            presences: [...GUILD1_OBJ.presences, ...GUILD2_OBJ.presences],
            private_channels: [DM1, DM2, DM3],
          });
          setTimeout(() => send("GUILD_CREATE", GUILD1_OBJ), 120);
          setTimeout(() => send("GUILD_CREATE", GUILD2_OBJ), 240);
          break;
        }
        case 6: // resume
          ws.send(JSON.stringify({ t: "RESUMED", s: ws.__seq++, op: 0, d: { _trace: ["mock"] } }));
          break;
        case 3: // presence update
          break;
        case 8: { // request members
          const guildId = Array.isArray(p.d?.guild_id) ? p.d.guild_id[0] : p.d?.guild_id;
          if (guildId === GUILD1) ws.send(JSON.stringify({ t: null, s: ws.__seq++, op: 0, t2: "x", d: {} , __ignore: true }));
          break;
        }
      }
    },
    close(ws) {
      clients.delete(ws);
    },
  },
});

// ambient activity: presence flip + occasional message every ~45s
setInterval(() => {
  const flips = [[USERS.alice.id, "online"], [USERS.bob.id, "idle"], [USERS.carol.id, "dnd"], [USERS.erin.id, "online"], [USERS.dave.id, "online"]];
  const [uid, status] = flips[Math.floor(Math.random() * flips.length)];
  dispatchToAll("PRESENCE_UPDATE", { user: { id: uid }, guild_id: GUILD1, status, activities: [], client_status: { web: status } });
}, 30000);

setInterval(() => {
  if (clients.size > 0 && Math.random() < 0.5) fakeReply();
}, 45000);

console.log(`Mock Discord server listening on http://localhost:${PORT} (REST + WS)`);
