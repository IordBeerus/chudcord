// Discord Gateway Relay — DiscordBotClient (web)
// The browser cannot reach wss://gateway.discord.gg directly from the sandboxed
// preview, so this service owns the real gateway WebSocket and relays every
// event to the UI over socket.io. It handles the full gateway protocol exactly
// like the original Electron app's renderer did:
//   HELLO → IDENTIFY/RESUME → heartbeat → DISPATCH relay
//   reconnect w/ resume, invalid-session, 4014 auto-degrade, close-code errors.
//
// Browser → relay (socket.io, path "/", port 3031):
//   gw:start          { sessionKey, token, intents }
//   gw:presence       { status, activities, afk, since }
//   gw:request_members { guild_ids }
//   gw:stop
// Relay → browser:
//   gw:status   { status, latency }
//   gw:dispatch { t, d }
//   gw:error    { message }

import { createServer } from "http";
import { Server, type Socket } from "socket.io";
import WebSocket from "ws";

const PORT = 3031;
const DISCORD_API = process.env.DISCORD_API_BASE ?? "https://discord.com/api/v10";
const GATEWAY_DEFAULT = process.env.DISCORD_GATEWAY_URL ?? "wss://gateway.discord.gg";
const DEMO_TOKEN = "demo";
const DEMO_GATEWAY = process.env.DEMO_GATEWAY_URL ?? "ws://127.0.0.1:3030/?v=10&encoding=json";
const GRACE_MS = 15_000; // keep the Discord session briefly after browser disconnect

const OP = {
  DISPATCH: 0,
  HEARTBEAT: 1,
  IDENTIFY: 2,
  PRESENCE: 3,
  VOICE_STATE: 4,
  RESUME: 6,
  RECONNECT: 7,
  REQUEST_MEMBERS: 8,
  INVALID_SESSION: 9,
  HELLO: 10,
  HEARTBEAT_ACK: 11,
} as const;

const CLOSE_MESSAGES: Record<number, string> = {
  4004: "Authentication failed — this bot token is invalid.",
  4010: "Invalid shard payload.",
  4011: "Sharding required — this bot is in too many servers for a single connection.",
  4012: "Invalid API version.",
  4013: "Invalid intents.",
  4014: "Disallowed intents — enable 'Presence Intent', 'Server Members Intent' and 'Message Content Intent' for your bot in the Discord Developer Portal (Bot → Privileged Gateway Intents).",
};

const PRIVILEGED_MASK = (1 << 1) | (1 << 8) | (1 << 15); // GUILD_MEMBERS | GUILD_PRESENCES | MESSAGE_CONTENT

interface RelayState {
  sessionKey: string;
  token: string;
  intents: number;
  demo: boolean;
  baseUrl: string | null;
  ws: WebSocket | null;
  seq: number;
  sessionId: string | null;
  resumeUrl: string | null;
  hbInterval: number;
  hbTimer: ReturnType<typeof setTimeout> | null;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  attempts: number;
  acked: boolean;
  lastBeat: number;
  latency: number;
  destroyed: boolean;
  degraded: boolean; // already retried without privileged intents
  status: string;
}

const httpServer = createServer();
const io = new Server(httpServer, {
  path: "/",
  cors: { origin: "*", methods: ["GET", "POST"] },
  pingTimeout: 60_000,
  pingInterval: 25_000,
});

/** sessionKey → live gateway state (survives short browser reconnects) */
const sessions = new Map<string, RelayState>();
/** sessionKey → grace timer after browser disconnect */
const graceTimers = new Map<string, ReturnType<typeof setTimeout>>();

function sendTo(socket: Socket, event: string, payload: unknown) {
  if (socket.connected) socket.emit(event, payload);
}

function setStatus(socket: Socket, s: RelayState, status: string) {
  s.status = status;
  sendTo(socket, "gw:status", { status, latency: s.latency });
}

function rawSend(s: RelayState, op: number, d: unknown) {
  if (s.ws?.readyState === WebSocket.OPEN) {
    s.ws.send(JSON.stringify({ op, d }));
  }
}

function clearTimers(s: RelayState) {
  if (s.hbTimer) { clearTimeout(s.hbTimer); s.hbTimer = null; }
  if (s.reconnectTimer) { clearTimeout(s.reconnectTimer); s.reconnectTimer = null; }
}

function cleanupWs(s: RelayState) {
  if (s.ws) {
    s.ws.removeAllListeners();
    try { s.ws.close(1000); } catch { /* noop */ }
    s.ws = null;
  }
}

function scheduleHeartbeat(socket: Socket, s: RelayState) {
  if (s.hbTimer) clearTimeout(s.hbTimer);
  const beat = () => {
    if (s.destroyed || !s.ws) return;
    if (!s.acked) {
      // missed ACK — force reconnect (resumable)
      s.ws.close(4000, "heartbeat timeout");
      return;
    }
    s.acked = false;
    s.lastBeat = Date.now();
    rawSend(s, OP.HEARTBEAT, s.seq > 0 ? s.seq : null);
    s.hbTimer = setTimeout(() => beat(), s.hbInterval);
  };
  s.hbTimer = setTimeout(() => beat(), s.hbInterval * (0.4 + Math.random() * 0.2));
  void socket;
}

const IDENTIFY_PROPERTIES = {
  os: "Windows",
  browser: "DiscordBotClient (https://github.com/aiko-chan-ai/DiscordBotClient)",
  device: "desktop",
};

const IDENTIFY_PRESENCE = { status: "online", since: null, activities: [], afk: false };

function openGateway(socket: Socket, s: RelayState) {
  if (s.destroyed) return;
  clearTimers(s);
  cleanupWs(s);
  setStatus(socket, s, s.sessionId ? "resuming" : "connecting");

  let url: string;
  if (s.demo) {
    url = DEMO_GATEWAY;
  } else if (s.resumeUrl && s.sessionId) {
    url = `${s.resumeUrl}/?v=10&encoding=json`;
  } else {
    url = `${s.baseUrl ?? GATEWAY_DEFAULT}/?v=10&encoding=json`;
  }

  let ws: WebSocket;
  try {
    ws = new WebSocket(url);
  } catch {
    scheduleReconnect(socket, s);
    return;
  }
  s.ws = ws;

  ws.on("message", (raw) => {
    let p: { op: number; d?: Record<string, unknown>; t?: string; s?: number };
    try {
      p = JSON.parse(String(raw));
    } catch {
      return;
    }
    switch (p.op) {
      case OP.HELLO: {
        s.hbInterval = Number(p.d?.heartbeat_interval ?? 41_250);
        if (s.sessionId && s.seq > 0) {
          setStatus(socket, s, "resuming");
          rawSend(s, OP.RESUME, {
            token: s.token,
            session_id: s.sessionId,
            seq: s.seq,
          });
        } else {
          setStatus(socket, s, "identifying");
          rawSend(s, OP.IDENTIFY, {
            token: s.token,
            intents: s.intents,
            properties: IDENTIFY_PROPERTIES,
            presence: IDENTIFY_PRESENCE,
          });
        }
        s.acked = true;
        scheduleHeartbeat(socket, s);
        break;
      }
      case OP.HEARTBEAT:
        rawSend(s, OP.HEARTBEAT, s.seq > 0 ? s.seq : null);
        break;
      case OP.HEARTBEAT_ACK:
        s.acked = true;
        s.latency = Date.now() - s.lastBeat;
        if (s.status === "ready") sendTo(socket, "gw:status", { status: "ready", latency: s.latency });
        break;
      case OP.RECONNECT:
        try { ws.close(4900, "reconnect requested"); } catch { /* noop */ }
        break;
      case OP.INVALID_SESSION: {
        const resumable = Boolean(p.d);
        if (!resumable) { s.sessionId = null; s.seq = 0; }
        setTimeout(() => {
          if (s.destroyed || !s.ws) return;
          if (s.sessionId && s.seq > 0) {
            rawSend(s, OP.RESUME, { token: s.token, session_id: s.sessionId, seq: s.seq });
          } else {
            rawSend(s, OP.IDENTIFY, {
              token: s.token,
              intents: s.intents,
              properties: IDENTIFY_PROPERTIES,
              presence: IDENTIFY_PRESENCE,
            });
          }
        }, Math.random() * 3000 + 1000);
        break;
      }
      case OP.DISPATCH: {
        if (typeof p.s === "number") s.seq = p.s;
        const t = p.t ?? "";
        const d = (p.d ?? {}) as Record<string, unknown>;
        if (t === "READY") {
          s.sessionId = (d.session_id as string) ?? null;
          s.resumeUrl = (d.resume_gateway_url as string) ?? null;
          s.attempts = 0;
          setStatus(socket, s, "ready");
        } else if (t === "RESUMED") {
          s.attempts = 0;
          setStatus(socket, s, "ready");
        }
        sendTo(socket, "gw:dispatch", { t, d });
        break;
      }
    }
  });

  ws.on("close", (code) => handleClose(socket, s, code));
  ws.on("error", () => { /* the close handler deals with it */ });
}

function handleClose(socket: Socket, s: RelayState, code: number) {
  clearTimers(s);
  s.ws = null;
  if (s.destroyed) return;

  if (code === 4004 || code === 4010 || code === 4011 || code === 4012) {
    s.destroyed = true;
    sessions.delete(s.sessionKey);
    setStatus(socket, s, "error");
    sendTo(socket, "gw:error", { message: CLOSE_MESSAGES[code] ?? `Gateway closed (${code})` });
    return;
  }

  if (code === 4013 || code === 4014) {
    // Auto-degrade once: drop privileged intents and retry (the original client
    // avoids this by reading application flags first).
    if (!s.degraded && s.intents & PRIVILEGED_MASK) {
      s.degraded = true;
      s.sessionId = null;
      s.seq = 0;
      s.intents &= ~PRIVILEGED_MASK;
      setStatus(socket, s, "reconnecting");
      s.reconnectTimer = setTimeout(() => openGateway(socket, s), 1500);
      return;
    }
    s.destroyed = true;
    sessions.delete(s.sessionKey);
    setStatus(socket, s, "error");
    sendTo(socket, "gw:error", { message: CLOSE_MESSAGES[code] ?? `Gateway closed (${code})` });
    return;
  }

  scheduleReconnect(socket, s);
}

function scheduleReconnect(socket: Socket, s: RelayState) {
  if (s.destroyed) return;
  s.attempts++;
  if (s.attempts >= 8) {
    s.destroyed = true;
    sessions.delete(s.sessionKey);
    setStatus(socket, s, "error");
    sendTo(socket, "gw:error", {
      message: "Could not reach the Discord gateway. Check your network connection and try again.",
    });
    return;
  }
  setStatus(socket, s, "reconnecting");
  const delay = Math.min(1000 * 2 ** s.attempts, 15_000) + Math.random() * 500;
  s.reconnectTimer = setTimeout(() => openGateway(socket, s), delay);
}

async function validateToken(token: string): Promise<{ ok: boolean; url?: string; message?: string }> {
  try {
    const res = await fetch(`${DISCORD_API}/gateway/bot`, {
      headers: {
        Authorization: `Bot ${token}`,
        "User-Agent": "DiscordBot (https://github.com/aiko-chan-ai/DiscordBotClient, v3)",
      },
    });
    if (res.status === 401) {
      return {
        ok: false,
        message: "Invalid bot token — double-check it in the Developer Portal (Bot → Reset Token).",
      };
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { message?: string } | null;
      return { ok: false, message: body?.message ?? `Gateway handshake failed (${res.status}).` };
    }
    const data = (await res.json()) as { url?: string };
    return { ok: true, url: data.url };
  } catch {
    return { ok: false, message: "Could not reach discord.com from the server. Try again shortly." };
  }
}

function destroySession(s: RelayState) {
  s.destroyed = true;
  clearTimers(s);
  cleanupWs(s);
  sessions.delete(s.sessionKey);
}

async function startGateway(
  socket: Socket,
  payload: { sessionKey: string; token: string; intents: number }
) {
  const { sessionKey, token, intents } = payload;
  if (!sessionKey || !token) return;

  // kill any existing session for this browser tab
  const existing = sessions.get(sessionKey);
  if (existing) destroySession(existing);
  const grace = graceTimers.get(sessionKey);
  if (grace) { clearTimeout(grace); graceTimers.delete(sessionKey); }

  const s: RelayState = {
    sessionKey,
    token,
    intents: Number(intents) || 0,
    demo: token === DEMO_TOKEN,
    baseUrl: null,
    ws: null,
    seq: 0,
    sessionId: null,
    resumeUrl: null,
    hbInterval: 41_250,
    hbTimer: null,
    reconnectTimer: null,
    attempts: 0,
    acked: true,
    lastBeat: 0,
    latency: 0,
    destroyed: false,
    degraded: false,
    status: "connecting",
  };
  sessions.set(sessionKey, s);

  if (!s.demo) {
    const v = await validateToken(token);
    if (!s || sessions.get(sessionKey) !== s || s.destroyed) return;
    if (!v.ok) {
      destroySession(s);
      setStatus(socket, s, "error");
      sendTo(socket, "gw:error", { message: v.message ?? "Invalid bot token." });
      return;
    }
    s.baseUrl = v.url ?? GATEWAY_DEFAULT;
  }

  openGateway(socket, s);
}

io.on("connection", (socket) => {
  let boundKey: string | null = null;

  socket.on("gw:start", (payload: { sessionKey: string; token: string; intents: number }) => {
    boundKey = payload?.sessionKey ?? null;
    void startGateway(socket, payload);
  });

  socket.on("gw:presence", (p: { status?: string; activities?: unknown[]; afk?: boolean; since?: number | null }) => {
    const s = boundKey ? sessions.get(boundKey) : undefined;
    if (!s || s.destroyed) return;
    rawSend(s, OP.PRESENCE, {
      status: p?.status ?? "online",
      activities: p?.activities ?? [],
      afk: p?.afk ?? false,
      since: p?.since ?? null,
    });
  });

  socket.on("gw:request_members", (guildIds: string[]) => {
    const s = boundKey ? sessions.get(boundKey) : undefined;
    if (!s || s.destroyed || !Array.isArray(guildIds) || !guildIds.length) return;
    rawSend(s, OP.REQUEST_MEMBERS, {
      guild_id: guildIds,
      query: "",
      limit: 0,
      presences: true,
    });
  });

  socket.on("gw:stop", () => {
    const s = boundKey ? sessions.get(boundKey) : undefined;
    if (s) destroySession(s);
  });

  socket.on("disconnect", () => {
    const key = boundKey;
    if (!key) return;
    const s = sessions.get(key);
    if (!s || s.destroyed) return;
    // keep the Discord session alive briefly in case the browser reconnects
    const t = setTimeout(() => {
      const st = sessions.get(key);
      if (st && !st.destroyed) destroySession(st);
      graceTimers.delete(key);
    }, GRACE_MS);
    graceTimers.set(key, t);
  });

  socket.on("error", () => { /* ignore */ });
});

httpServer.listen(PORT, () => {
  console.log(`Discord gateway relay running on port ${PORT}`);
});

process.on("SIGTERM", () => {
  httpServer.close(() => process.exit(0));
});
process.on("SIGINT", () => {
  httpServer.close(() => process.exit(0));
});
