// Discord Gateway client (browser side).
// The real WebSocket to wss://gateway.discord.gg is owned by the gateway relay
// mini-service (port 3031) — the sandboxed preview cannot open outbound
// WebSockets, so the browser talks socket.io to the relay which relays every
// DISPATCH back. Protocol handling (identify/resume/heartbeat) lives in the
// relay, exactly mirroring the original Electron app's renderer behavior.

import { io, type Socket } from "socket.io-client";

export type GatewayStatus = "idle" | "connecting" | "identifying" | "ready" | "resuming" | "reconnecting" | "error";

export interface GatewayHandlers {
  onDispatch?: (t: string, d: Record<string, unknown>) => void;
  onStatus?: (status: GatewayStatus, latency: number) => void;
  onError?: (message: string) => void;
}

const RELAY_PORT = 3031;

export class DiscordGateway {
  private socket: Socket | null = null;
  private sessionKey = typeof crypto !== "undefined" ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  private seq = 0;
  private sessionId: string | null = null;
  private latency = 0;
  private handlers: GatewayHandlers = {};
  private connectTimer: ReturnType<typeof setTimeout> | null = null;

  status: GatewayStatus = "idle";

  setHandlers(h: GatewayHandlers) {
    this.handlers = h;
  }

  getStatus(): GatewayStatus {
    return this.status;
  }

  getLatency(): number {
    return this.latency;
  }

  getSessionId(): string | null {
    return this.sessionId;
  }

  private setStatus(s: GatewayStatus) {
    this.status = s;
    this.handlers.onStatus?.(s, this.latency);
  }

  connect(token: string, intents: number) {
    this.destroy();
    this.seq = 0;
    this.sessionId = null;
    this.latency = 0;
    this.setStatus("connecting");

    const socket = io(`/?XTransformPort=${RELAY_PORT}`, {
      path: "/",
      transports: ["websocket", "polling"],
      forceNew: true,
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      timeout: 10_000,
    });
    this.socket = socket;

    // hard timeout — relay unreachable
    this.connectTimer = setTimeout(() => {
      if (this.status !== "ready") {
        this.setStatus("error");
        this.handlers.onError?.(
          "Could not reach the gateway relay server. Refresh the page and try again."
        );
      }
    }, 15_000);

    socket.on("connect", () => {
      if (this.connectTimer) { clearTimeout(this.connectTimer); this.connectTimer = null; }
      socket.emit("gw:start", { sessionKey: this.sessionKey, token, intents });
    });

    socket.on("disconnect", () => {
      if (this.status === "ready") {
        // socket.io will auto-reconnect and re-start the session
        this.setStatus("reconnecting");
      }
    });

    socket.on("connect_error", () => {
      /* the hard timeout above surfaces this as an error */
    });

    socket.on("gw:status", (p: { status: string; latency: number }) => {
      if (!p) return;
      if (typeof p.latency === "number") this.latency = p.latency;
      const map: Record<string, GatewayStatus> = {
        connecting: "connecting",
        identifying: "identifying",
        ready: "ready",
        resuming: "resuming",
        reconnecting: "reconnecting",
        error: "error",
      };
      const status = map[p.status] ?? "connecting";
      // only surface "error" via gw:error so the message rides along
      if (status !== "error") this.setStatus(status);
    });

    socket.on("gw:dispatch", (p: { t: string; d: Record<string, unknown> }) => {
      if (!p || typeof p.t !== "string") return;
      if (p.t === "READY") {
        this.sessionId = (p.d?.session_id as string) ?? null;
      }
      this.handlers.onDispatch?.(p.t, p.d ?? {});
    });

    socket.on("gw:error", (p: { message: string }) => {
      this.setStatus("error");
      this.handlers.onError?.(p?.message ?? "Gateway error.");
    });
  }

  requestAllMembers(guildIds: string[]) {
    this.socket?.emit("gw:request_members", guildIds);
  }

  updatePresence(p: { status?: string; activities?: unknown[]; afk?: boolean; since?: number | null }) {
    this.socket?.emit("gw:presence", {
      status: p.status ?? "online",
      activities: p.activities ?? [],
      afk: p.afk ?? false,
      since: p.since ?? null,
    });
  }

  destroy() {
    if (this.connectTimer) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
    if (this.socket) {
      this.socket.emit("gw:stop");
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    this.sessionId = null;
    this.seq = 0;
    this.latency = 0;
    this.status = "idle";
  }
}

// Singleton
export const gateway = new DiscordGateway();
