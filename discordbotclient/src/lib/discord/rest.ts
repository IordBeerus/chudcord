// REST client wrapper — goes through the /api/discord proxy (handles CORS + rate limits)

import { sleep } from "./utils";

export class DiscordError extends Error {
  status: number;
  code?: number;
  errors?: unknown;

  constructor(status: number, message: string, code?: number, errors?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

let token: string | null = null;

export function setRestToken(t: string | null) {
  token = t;
}

export function getRestToken(): string | null {
  return token;
}

export interface ApiOptions {
  method?: string;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  reason?: string;
  raw?: boolean;
}

function buildQuery(query?: ApiOptions["query"]): string {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null) params.set(k, String(v));
  }
  const s = params.toString();
  return s ? `?${s}` : "";
}

export async function api<T = unknown>(path: string, opts: ApiOptions = {}): Promise<T> {
  if (!token) throw new DiscordError(401, "Not logged in");
  const method = (opts.method ?? "GET").toUpperCase();
  const isForm = typeof FormData !== "undefined" && opts.body instanceof FormData;

  const doFetch = async () => {
    const headers: Record<string, string> = { "X-Discord-Token": token! };
    if (opts.reason) headers["X-Audit-Reason"] = opts.reason;
    let body: BodyInit | undefined;
    if (isForm) {
      body = opts.body as FormData;
    } else if (opts.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(opts.body);
    }
    return fetch(`/api/discord/${path}${buildQuery(opts.query)}`, {
      method,
      headers,
      body,
    });
  };

  let res = await doFetch();

  // retry once on rate limit (proxy handles one retry too, this is belt & braces)
  if (res.status === 429) {
    const rl = (await res.json().catch(() => null)) as { retry_after?: number } | null;
    const wait = Math.min(rl?.retry_after ?? 1, 5);
    await sleep(wait * 1000);
    res = await doFetch();
  }

  if (res.status === 204) return undefined as T;

  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    if (!res.ok) throw new DiscordError(res.status, `Request failed (${res.status})`);
    return (await res.blob()) as unknown as T;
  }

  const data = (await res.json().catch(() => null)) as
    | (T & { message?: string; code?: number; errors?: unknown })
    | null;

  if (!res.ok) {
    throw new DiscordError(res.status, data?.message ?? `Request failed (${res.status})`, data?.code, data?.errors);
  }
  return data as T;
}

// Convenience wrappers
export const rest = {
  getUser: () => api<import("./types").APIUser>("users/@me"),
  getMessages: (channelId: string, query?: Record<string, string | number>) =>
    api<import("./types").APIMessage[]>(`channels/${channelId}/messages`, { query }),
  getMessage: (channelId: string, messageId: string) =>
    api<import("./types").APIMessage>(`channels/${channelId}/messages/${messageId}`),
  sendMessage: (channelId: string, body: unknown) =>
    api<import("./types").APIMessage>(`channels/${channelId}/messages`, { method: "POST", body }),
  sendFiles: (channelId: string, payload: Record<string, unknown>, files: File[]) => {
    const form = new FormData();
    const attachments = files.map((f, i) => ({ id: String(i), filename: f.name }));
    form.append("payload_json", JSON.stringify({ ...payload, attachments }));
    files.forEach((f, i) => form.append(`files[${i}]`, f, f.name));
    return api<import("./types").APIMessage>(`channels/${channelId}/messages`, { method: "POST", body: form });
  },
  editMessage: (channelId: string, messageId: string, body: unknown) =>
    api<import("./types").APIMessage>(`channels/${channelId}/messages/${messageId}`, { method: "PATCH", body }),
  deleteMessage: (channelId: string, messageId: string) =>
    api<void>(`channels/${channelId}/messages/${messageId}`, { method: "DELETE" }),
  triggerTyping: (channelId: string) => api<void>(`channels/${channelId}/typing`, { method: "POST" }),
  addReaction: (channelId: string, messageId: string, emoji: string) =>
    api<void>(`channels/${channelId}/messages/${messageId}/reactions/${encodeURIComponent(emoji)}/@me`, { method: "PUT" }),
  removeReaction: (channelId: string, messageId: string, emoji: string) =>
    api<void>(`channels/${channelId}/messages/${messageId}/reactions/${encodeURIComponent(emoji)}/@me`, { method: "DELETE" }),
  getPins: (channelId: string) =>
    api<{ items?: { message: import("./types").APIMessage }[] } | import("./types").APIMessage[]>(
      `channels/${channelId}/pins`
    ),
  getCommands: (appId: string, guildId?: string) =>
    api<import("./types").APIApplicationCommand[]>(
      guildId ? `guilds/${guildId}/commands` : `applications/${appId}/commands`,
      { query: { with_localizations: "false" } }
    ),
  sendInteraction: (payload: Record<string, unknown>) => api<void>("interactions", { method: "POST", body: payload }),
  getUserGuilds: () => api<import("./types").APIGuild[]>("users/@me/guilds", { query: { with_counts: "true" } }),
  getApplication: () => api<import("./types").APIApplication>("applications/@me", { query: { with_counts: "true" } }),
};
