// Global application state (zustand) + gateway event wiring

import { create } from "zustand";
import { gateway, type GatewayStatus } from "./gateway";
import { setRestToken, rest, DiscordError } from "./rest";
import type {
  APIChannel,
  APIGuildMember,
  APIMessage,
  APIPresence,
  APIUser,
  ChannelMessages,
  GuildState,
  ReadyPayload,
  TypingUser,
  APIApplicationCommand,
} from "./types";
import { ChannelType, MessageType, computeIntents } from "./constants";
import { displayNameOf, nonce, sleep } from "./utils";

const LS_TOKEN = "dbc_token";
const LS_THEME = "dbc_theme";
const LS_COLLAPSED = "dbc_collapsed";

export type Toast = { id: number; message: string; kind: "info" | "error" | "success" };

interface Store {
  // auth / connection
  token: string | null;
  conn: GatewayStatus;
  connError: string | null;
  readyComplete: boolean;
  user: APIUser | null;
  applicationId: string | null;
  selfMemberRoles: Record<string, string[]>; // guildId -> my role ids (from members map)
  latency: number;
  myPresence: { status: string; custom: string };
  guildCountTarget: number;

  // data
  guilds: Record<string, GuildState>;
  guildOrder: string[];
  privateChannels: APIChannel[];
  messages: Record<string, ChannelMessages>;
  typing: Record<string, Record<string, TypingUser>>;
  globalPresence: Record<string, { status: string; activities: { name: string; type: number; state?: string }[] }>;
  mentionCounts: Record<string, number>;
  commands: APIApplicationCommand[];
  commandsGuildId: string | null;

  // ui
  selectedGuildId: string | null; // '@me' for DMs
  selectedChannelId: string | null;
  collapsed: Record<string, boolean>;
  memberListOpen: boolean;
  settingsOpen: boolean;
  settingsSection: string;
  theme: "dark" | "light";
  jumpTarget: { channelId: string; messageId: string; n: number } | null;
  toasts: Toast[];
  hiddenDMs: string[];

  // actions
  init: () => void;
  login: (token: string, remember: boolean) => Promise<void>;
  logout: () => void;
  handleDispatch: (t: string, d: Record<string, unknown>) => void;
  onConnStatus: (s: GatewayStatus, latency: number) => void;
  onConnError: (m: string) => void;
  selectGuild: (id: string) => void;
  selectChannel: (channelId: string, jumpTo?: string) => Promise<void>;
  loadOlder: (channelId: string) => Promise<void>;
  fetchAround: (channelId: string, messageId: string) => Promise<void>;
  setJumpTarget: (t: Store["jumpTarget"]) => void;
  toggleCategory: (guildId: string, catId: string) => void;
  toggleMemberList: () => void;
  openSettings: (section?: string) => void;
  closeSettings: () => void;
  setTheme: (t: "dark" | "light") => void;
  setPresence: (status: string, custom?: string) => void;
  pushToast: (message: string, kind?: Toast["kind"]) => void;
  dismissToast: (id: number) => void;
  hideDM: (channelId: string) => void;
  editMessage: (channelId: string, messageId: string, content: string) => Promise<void>;
  deleteMessage: (channelId: string, messageId: string) => Promise<void>;
  toggleReaction: (channelId: string, messageId: string, emojiKey: string) => Promise<void>;
  ensureCommands: (guildId: string | null) => Promise<void>;
}

let typingSentAt: Record<string, number> = {};
let toastId = 1;
let booted = false;

function normalizeGuild(raw: Record<string, unknown>): GuildState {
  const channels: Record<string, APIChannel> = {};
  for (const c of (raw.channels as APIChannel[]) ?? []) channels[c.id] = c;
  for (const c of (raw.threads as APIChannel[]) ?? []) channels[c.id] = c;
  const roles: Record<string, GuildState["roles"][string]> = {};
  for (const r of (raw.roles as GuildState["roles"][string][]) ?? []) roles[r.id] = r;
  const members: Record<string, APIGuildMember> = {};
  for (const m of (raw.members as APIGuildMember[]) ?? []) {
    if (m.user) members[m.user.id] = m;
  }
  const presences: Record<string, APIPresence> = {};
  for (const p of (raw.presences as APIPresence[]) ?? []) presences[p.user.id] = p;
  const voiceStates: Record<string, GuildState["voiceStates"][string]> = {};
  for (const v of ((raw.voice_states as GuildState["voiceStates"][string][]) ?? [])) {
    voiceStates[v.user_id] = v;
  }
  return {
    raw: raw as unknown as GuildState["raw"],
    channels,
    roles,
    members,
    presences,
    voiceStates,
    emojis: (raw.emojis as GuildState["emojis"]) ?? [],
  };
}

function memberName(guild: GuildState | undefined, member: APIGuildMember | undefined, user: APIUser | undefined): string {
  if (member?.nick) return member.nick;
  if (user) return displayNameOf(user);
  if (guild && member?.user) return displayNameOf(member.user);
  return "Unknown User";
}

export const useStore = create<Store>((set, get) => ({
  token: null,
  conn: "idle",
  connError: null,
  readyComplete: false,
  user: null,
  applicationId: null,
  selfMemberRoles: {},
  latency: 0,
  myPresence: { status: "online", custom: "" },
  guildCountTarget: 0,

  guilds: {},
  guildOrder: [],
  privateChannels: [],
  messages: {},
  typing: {},
  globalPresence: {},
  mentionCounts: {},
  commands: [],
  commandsGuildId: null,

  selectedGuildId: null,
  selectedChannelId: null,
  collapsed: {},
  memberListOpen: true,
  settingsOpen: false,
  settingsSection: "My Account",
  theme: "dark",
  jumpTarget: null,
  toasts: [],
  hiddenDMs: [],

  // ─── boot / auth ───────────────────────────────────────────────
  init: () => {
    if (booted) return;
    booted = true;
    const theme = (localStorage.getItem(LS_THEME) as "dark" | "light") ?? "dark";
    set({ theme, collapsed: JSON.parse(localStorage.getItem(LS_COLLAPSED) ?? "{}") });
    try {
      set({ hiddenDMs: JSON.parse(localStorage.getItem("dbc_hidden_dms") ?? "[]") });
    } catch {
      /* ignore */
    }
    gateway.setHandlers({
      onDispatch: (t, d) => get().handleDispatch(t, d),
      onStatus: (s, l) => get().onConnStatus(s, l),
      onError: (m) => get().onConnError(m),
    });
    const saved = localStorage.getItem(LS_TOKEN);
    if (saved) {
      get().login(saved, true).catch(() => {
        localStorage.removeItem(LS_TOKEN);
      });
    }
  },

  login: async (token, remember) => {
    setRestToken(token);
    set({
      token,
      conn: "connecting",
      connError: null,
      readyComplete: false,
      user: null,
      guilds: {},
      guildOrder: [],
      privateChannels: [],
      messages: {},
      typing: {},
      mentionCounts: {},
      globalPresence: {},
      selectedGuildId: null,
      selectedChannelId: null,
      commands: [],
      commandsGuildId: null,
    });
    if (remember) localStorage.setItem(LS_TOKEN, token);
    else localStorage.removeItem(LS_TOKEN);
    try {
      const me = await rest.getUser();
      set({ user: me });
    } catch (e) {
      setRestToken(null);
      const msg =
        e instanceof DiscordError && e.status === 401
          ? "Invalid bot token — double-check it in the Developer Portal (Bot → Reset Token)."
          : e instanceof Error
            ? e.message
            : "Invalid token";
      set({ token: null, conn: "idle", connError: msg });
      throw e;
    }
    // Read application flags to decide which intents we may request (the same
    // thing the original client does before identifying).
    let intents = 0;
    try {
      const app = await rest.getApplication();
      intents = computeIntents(app.flags);
    } catch {
      intents = computeIntents();
    }
    gateway.connect(token, intents);
  },

  logout: () => {
    gateway.destroy();
    setRestToken(null);
    localStorage.removeItem(LS_TOKEN);
    typingSentAt = {};
    set({
      token: null,
      conn: "idle",
      connError: null,
      readyComplete: false,
      user: null,
      guilds: {},
      guildOrder: [],
      privateChannels: [],
      messages: {},
      typing: {},
      mentionCounts: {},
      globalPresence: {},
      selectedGuildId: null,
      selectedChannelId: null,
      settingsOpen: false,
    });
  },

  onConnStatus: (s, latency) => set({ conn: s, latency }),
  onConnError: (m) => set({ conn: "error", connError: m }),

  // ─── gateway dispatch ──────────────────────────────────────────
  handleDispatch: (t, d) => {
    const st = get();
    switch (t) {
      case "READY": {
        const ready = d as unknown as ReadyPayload;
        const guilds: Record<string, GuildState> = {};
        const order: string[] = [];
        for (const g of ready.guilds) {
          guilds[g.id] = normalizeGuild(g as unknown as Record<string, unknown>);
          order.push(g.id);
        }
        set({
          user: ready.user,
          applicationId: ready.application?.id ?? ready.user.id,
          guilds,
          guildOrder: order,
          guildCountTarget: ready.guilds.length,
          privateChannels: ready.private_channels ?? [],
          conn: "ready",
          readyComplete: ready.guilds.length === 0,
        });
        // supplemental presences for DM users
        const presences = (ready as unknown as { presences?: APIPresence[] }).presences ?? [];
        const gp = { ...st.globalPresence };
        for (const p of presences) {
          gp[p.user.id] = { status: p.status, activities: p.activities ?? [] };
        }
        // wait for GUILD_CREATEs, with a fallback timeout
        setTimeout(() => {
          if (!get().readyComplete && get().conn === "ready") set({ readyComplete: true });
        }, 6000);
        break;
      }
      case "READY_SUPPLEMENTAL": {
        const gp = { ...st.globalPresence };
        for (const p of ((d.presences as APIPresence[]) ?? [])) {
          gp[p.user.id] = { status: p.status, activities: p.activities ?? [] };
        }
        const g = { ...st.guilds };
        for (const [gid, gu] of Object.entries(g)) {
          const map = { ...gu.presences };
          for (const p of ((d.guilds as { id: string; presences?: APIPresence[] }[]) ?? [])) {
            if (p.id === gid) for (const pr of p.presences ?? []) map[pr.user.id] = pr;
          }
          g[gid] = { ...gu, presences: map };
        }
        set({ globalPresence: gp, guilds: g });
        break;
      }
      case "RESUMED":
        set({ readyComplete: true, conn: "ready" });
        break;
      case "GUILD_CREATE": {
        const g = { ...st.guilds };
        const exists = !!g[d.id as string];
        g[d.id as string] = normalizeGuild(d);
        const order = exists ? [...st.guildOrder] : [...st.guildOrder, d.id as string];
        const selfRoles: Record<string, string[]> = { ...st.selfMemberRoles };
        const me = st.user;
        if (me && g[d.id as string].members[me.id]) {
          selfRoles[d.id as string] = g[d.id as string].members[me.id].roles;
        }
        set({ guilds: g, guildOrder: order, selfMemberRoles: selfRoles });
        const target = get().guildCountTarget;
        if (!get().readyComplete && target > 0 && order.length >= target) {
          set({ readyComplete: true });
        }
        if (target === 0 && order.length > 0) set({ readyComplete: true });
        break;
      }
      case "GUILD_UPDATE": {
        const g = { ...st.guilds };
        const cur = g[d.id as string];
        if (cur) {
          g[d.id as string] = { ...cur, raw: { ...cur.raw, ...(d as unknown as GuildState["raw"]) } };
          set({ guilds: g });
        }
        break;
      }
      case "GUILD_DELETE": {
        const g = { ...st.guilds };
        const removed = g[d.id as string];
        delete g[d.id as string];
        const order = st.guildOrder.filter((x) => x !== d.id);
        const patch: Partial<Store> = { guilds: g, guildOrder: order };
        if (!d.unavailable && removed) {
          get().pushToast(`Removed from ${removed.raw.name}`, "info");
          if (st.selectedGuildId === d.id) {
            patch.selectedGuildId = order.length ? order[0] : "@me";
            patch.selectedChannelId = null;
          }
        }
        set(patch);
        break;
      }
      case "GUILD_ROLE_CREATE":
      case "GUILD_ROLE_UPDATE": {
        const role = (d.role as GuildState["roles"][string]) ?? null;
        const gid = d.guild_id as string;
        const g = { ...st.guilds };
        if (g[gid] && role) {
          g[gid] = { ...g[gid], roles: { ...g[gid].roles, [role.id]: role } };
          set({ guilds: g });
        }
        break;
      }
      case "GUILD_ROLE_DELETE": {
        const g = { ...st.guilds };
        const gid = d.guild_id as string;
        if (g[gid]) {
          const roles = { ...g[gid].roles };
          delete roles[d.role_id as string];
          g[gid] = { ...g[gid], roles };
          set({ guilds: g });
        }
        break;
      }
      case "GUILD_EMOJIS_UPDATE": {
        const g = { ...st.guilds };
        const gid = d.guild_id as string;
        if (g[gid]) {
          g[gid] = { ...g[gid], emojis: (d.emojis as GuildState["emojis"]) ?? [] };
          set({ guilds: g });
        }
        break;
      }
      case "GUILD_MEMBER_ADD": {
        const m = d as unknown as APIGuildMember;
        const gid = d.guild_id as string;
        const g = { ...st.guilds };
        if (g[gid] && m.user) {
          g[gid] = { ...g[gid], members: { ...g[gid].members, [m.user.id]: m } };
          const patch: Partial<Store> = { guilds: g };
          if (m.user.id === st.user?.id) {
            patch.selfMemberRoles = { ...st.selfMemberRoles, [gid]: m.roles };
          }
          set(patch);
        }
        break;
      }
      case "GUILD_MEMBER_UPDATE": {
        const m = d as unknown as APIGuildMember;
        const gid = d.guild_id as string;
        const g = { ...st.guilds };
        if (g[gid] && m.user) {
          const existing = g[gid].members[m.user.id];
          g[gid] = {
            ...g[gid],
            members: { ...g[gid].members, [m.user.id]: { ...existing, ...m, user: m.user } },
          };
          const patch: Partial<Store> = { guilds: g };
          if (m.user.id === st.user?.id) patch.selfMemberRoles = { ...st.selfMemberRoles, [gid]: m.roles };
          set(patch);
        }
        break;
      }
      case "GUILD_MEMBER_REMOVE": {
        const u = d.user as { id: string } | undefined;
        const gid = d.guild_id as string;
        const g = { ...st.guilds };
        if (g[gid] && u) {
          const members = { ...g[gid].members };
          delete members[u.id];
          g[gid] = { ...g[gid], members };
          set({ guilds: g });
        }
        break;
      }
      case "GUILD_MEMBERS_CHUNK": {
        const gid = d.guild_id as string;
        const g = { ...st.guilds };
        if (g[gid]) {
          const members = { ...g[gid].members };
          for (const m of (d.members as APIGuildMember[]) ?? []) {
            if (m.user) members[m.user.id] = m;
          }
          const presences = { ...g[gid].presences };
          for (const p of (d.presences as APIPresence[]) ?? []) presences[p.user.id] = p;
          g[gid] = { ...g[gid], members, presences };
          set({ guilds: g });
        }
        break;
      }
      case "CHANNEL_CREATE": {
        const c = d as unknown as APIChannel;
        if (c.guild_id) {
          const g = { ...st.guilds };
          if (g[c.guild_id]) {
            g[c.guild_id] = { ...g[c.guild_id], channels: { ...g[c.guild_id].channels, [c.id]: c } };
            set({ guilds: g });
          }
        } else if (c.type === ChannelType.DM || c.type === ChannelType.GROUP_DM) {
          const list = st.privateChannels.filter((x) => x.id !== c.id);
          set({ privateChannels: [c, ...list] });
        }
        break;
      }
      case "CHANNEL_UPDATE": {
        const c = d as unknown as APIChannel;
        if (c.guild_id) {
          const g = { ...st.guilds };
          if (g[c.guild_id]?.channels[c.id]) {
            g[c.guild_id] = {
              ...g[c.guild_id],
              channels: { ...g[c.guild_id].channels, [c.id]: c },
            };
            set({ guilds: g });
          }
        }
        break;
      }
      case "CHANNEL_DELETE": {
        const c = d as unknown as APIChannel;
        if (c.guild_id) {
          const g = { ...st.guilds };
          if (g[c.guild_id]) {
            const channels = { ...g[c.guild_id].channels };
            delete channels[c.id];
            g[c.guild_id] = { ...g[c.guild_id], channels };
            const patch: Partial<Store> = { guilds: g };
            if (st.selectedChannelId === c.id) {
              patch.selectedChannelId = null;
            }
            set(patch);
          }
        } else {
          set({ privateChannels: st.privateChannels.filter((x) => x.id !== c.id) });
        }
        break;
      }
      case "CHANNEL_PINS_UPDATE":
        break;
      case "MESSAGE_CREATE": {
        const msg = d as unknown as APIMessage;
        const cur = st.messages[msg.channel_id];
        const patch: Partial<Store> = {};
        if (cur && !cur.items.some((m) => m.id === msg.id)) {
          const items = [...cur.items, msg].slice(-250);
          patch.messages = { ...st.messages, [msg.channel_id]: { ...cur, items } };
        }
        // clear typing for author
        const ty = st.typing[msg.channel_id];
        if (ty && ty[msg.author.id]) {
          const t2 = { ...ty };
          delete t2[msg.author.id];
          patch.typing = { ...st.typing, [msg.channel_id]: t2 };
        }
        // mention of me → badge (only when not currently viewing the channel)
        if (msg.author.id !== st.user?.id && st.selectedChannelId !== msg.channel_id) {
          const mentionsMe = msg.mentions?.some((u) => u.id === st.user?.id) || msg.mention_everyone;
          if (mentionsMe) {
            patch.mentionCounts = { ...st.mentionCounts, [msg.channel_id]: (st.mentionCounts[msg.channel_id] ?? 0) + 1 };
          }
        }
        if (Object.keys(patch).length) set(patch);
        break;
      }
      case "MESSAGE_UPDATE": {
        const msg = d as unknown as APIMessage;
        const cur = st.messages[msg.channel_id];
        if (cur) {
          const items = cur.items.map((m) => {
            if (m.id !== msg.id) return m;
            const merged: APIMessage = { ...m, ...msg, author: msg.author ?? m.author };
            // keep fields gateway doesn't send
            merged.embeds = msg.embeds?.length ? msg.embeds : m.embeds;
            merged.attachments = msg.attachments?.length ? msg.attachments : m.attachments;
            merged.reactions = msg.reactions ?? m.reactions;
            merged.content = msg.content ?? m.content;
            return merged;
          });
          set({ messages: { ...st.messages, [msg.channel_id]: { ...cur, items } } });
        }
        break;
      }
      case "MESSAGE_DELETE": {
        const cur = st.messages[d.channel_id as string];
        if (cur) {
          const removed = cur.items.find((m) => m.id === d.id);
          const items = cur.items.filter((m) => m.id !== d.id);
          const patch: Partial<Store> = { messages: { ...st.messages, [d.channel_id as string]: { ...cur, items } } };
          if (removed) {
            const mentionsMe = removed.mentions?.some((u) => u.id === st.user?.id) || removed.mention_everyone;
            if (mentionsMe && st.mentionCounts[d.channel_id as string]) {
              patch.mentionCounts = {
                ...st.mentionCounts,
                [d.channel_id as string]: Math.max(0, (st.mentionCounts[d.channel_id as string] ?? 0) - 1),
              };
            }
          }
          set(patch);
        }
        break;
      }
      case "MESSAGE_DELETE_BULK": {
        const cur = st.messages[d.channel_id as string];
        if (cur) {
          const ids = new Set((d.ids as string[]) ?? []);
          const items = cur.items.filter((m) => !ids.has(m.id));
          set({ messages: { ...st.messages, [d.channel_id as string]: { ...cur, items } } });
        }
        break;
      }
      case "MESSAGE_REACTION_ADD": {
        const cur = st.messages[d.channel_id as string];
        if (!cur) break;
        const emoji = d.emoji as { id: string | null; name: string | null; animated?: boolean };
        const items = cur.items.map((m) => {
          if (m.id !== d.message_id) return m;
          const reactions = [...(m.reactions ?? [])];
          const idx = reactions.findIndex((r) => (r.emoji.id ?? r.emoji.name) === (emoji.id ?? emoji.name));
          if (idx >= 0) {
            const r = { ...reactions[idx] };
            r.count += 1;
            r.me = r.me || d.user_id === st.user?.id;
            if (r.count_details) r.count_details = { ...r.count_details, normal: r.count_details.normal + 1 };
            reactions[idx] = r;
          } else {
            reactions.push({
              count: 1,
              me: d.user_id === st.user?.id,
              emoji,
            });
          }
          return { ...m, reactions };
        });
        set({ messages: { ...st.messages, [d.channel_id as string]: { ...cur, items } } });
        break;
      }
      case "MESSAGE_REACTION_REMOVE": {
        const cur = st.messages[d.channel_id as string];
        if (!cur) break;
        const emoji = d.emoji as { id: string | null; name: string | null };
        const items = cur.items.map((m) => {
          if (m.id !== d.message_id) return m;
          const reactions = [...(m.reactions ?? [])];
          const idx = reactions.findIndex((r) => (r.emoji.id ?? r.emoji.name) === (emoji.id ?? emoji.name));
          if (idx >= 0) {
            const r = { ...reactions[idx] };
            r.count -= 1;
            r.me = r.me && d.user_id !== st.user?.id;
            if (r.count_details) r.count_details = { ...r.count_details, normal: Math.max(0, r.count_details.normal - 1) };
            if (r.count <= 0) reactions.splice(idx, 1);
            else reactions[idx] = r;
          }
          return { ...m, reactions };
        });
        set({ messages: { ...st.messages, [d.channel_id as string]: { ...cur, items } } });
        break;
      }
      case "MESSAGE_REACTION_REMOVE_ALL": {
        const cur = st.messages[d.channel_id as string];
        if (cur) {
          const items = cur.items.map((m) => (m.id === d.message_id ? { ...m, reactions: [] } : m));
          set({ messages: { ...st.messages, [d.channel_id as string]: { ...cur, items } } });
        }
        break;
      }
      case "MESSAGE_REACTION_REMOVE_EMOJI": {
        const cur = st.messages[d.channel_id as string];
        if (!cur) break;
        const emoji = d.emoji as { id: string | null; name: string | null };
        const items = cur.items.map((m) => {
          if (m.id !== d.message_id) return m;
          const reactions = (m.reactions ?? []).filter((r) => (r.emoji.id ?? r.emoji.name) !== (emoji.id ?? emoji.name));
          return { ...m, reactions };
        });
        set({ messages: { ...st.messages, [d.channel_id as string]: { ...cur, items } } });
        break;
      }
      case "TYPING_START": {
        const channelId = d.channel_id as string;
        const uid = d.user_id as string;
        if (uid === st.user?.id) break;
        let name = "Someone";
        if (d.member) {
          const m = d.member as APIGuildMember;
          name = m.nick ?? (m.user ? displayNameOf(m.user) : name);
        } else {
          const dm = st.privateChannels.find((c) => c.id === channelId);
          const u = dm?.recipients?.find((r) => r.id === uid);
          if (u) name = displayNameOf(u);
          else {
            for (const g of Object.values(st.guilds)) {
              const mem = g.members[uid];
              if (mem) {
                name = memberName(g, mem, mem.user);
                break;
              }
            }
          }
        }
        const ty = { ...(st.typing[channelId] ?? {}) };
        ty[uid] = { name, ts: Date.now() };
        set({ typing: { ...st.typing, [channelId]: ty } });
        break;
      }
      case "PRESENCE_UPDATE": {
        const p = d as unknown as APIPresence;
        const patch: Partial<Store> = {};
        const gp = { ...st.globalPresence };
        gp[p.user.id] = { status: p.status, activities: p.activities ?? [] };
        patch.globalPresence = gp;
        if (p.guild_id) {
          const g = { ...st.guilds };
          const gu = g[p.guild_id];
          if (gu && gu.members[p.user.id]) {
            g[p.guild_id] = { ...gu, presences: { ...gu.presences, [p.user.id]: p } };
            patch.guilds = g;
          }
        }
        if (p.user.id === st.user?.id) {
          const custom = (p.activities ?? []).find((a) => a.type === 4)?.state ?? "";
          patch.myPresence = { status: p.status, custom };
        }
        set(patch);
        break;
      }
      case "USER_UPDATE": {
        const u = d as unknown as APIUser;
        if (st.user?.id === u.id) set({ user: { ...st.user, ...u } });
        break;
      }
      case "VOICE_STATE_UPDATE": {
        const vs = d as unknown as GuildState["voiceStates"][string];
        const gid = (d.guild_id as string) ?? undefined;
        if (!gid) break;
        const g = { ...st.guilds };
        if (g[gid]) {
          const voiceStates = { ...g[gid].voiceStates };
          if (!vs.channel_id) delete voiceStates[vs.user_id];
          else voiceStates[vs.user_id] = vs;
          g[gid] = { ...g[gid], voiceStates };
          set({ guilds: g });
        }
        break;
      }
      default:
        break;
    }
  },

  // ─── selection ─────────────────────────────────────────────────
  selectGuild: (id) => {
    const st = get();
    if (id === "@me") {
      set({ selectedGuildId: "@me", selectedChannelId: null });
      return;
    }
    const guild = st.guilds[id];
    if (!guild) return;
    set({ selectedGuildId: id, selectedChannelId: null });
  },

  selectChannel: async (channelId) => {
    const st = get();
    set({ selectedChannelId: channelId, jumpTarget: null });
    const cur = st.messages[channelId];
    if (!cur || (!cur.items.length && !cur.loading && !cur.hasMore === false)) {
      // fetch initial page
      const loading = { items: [], hasMore: false, loading: true } as ChannelMessages;
      set({ messages: { ...get().messages, [channelId]: loading } });
      try {
        const items = await rest.getMessages(channelId, { limit: 50 });
        items.reverse();
        const withRef = items.filter((m) => m.type !== MessageType.RECIPIENT_ADD || true);
        set({
          messages: {
            ...get().messages,
            [channelId]: { items: withRef, hasMore: items.length >= 50, loading: false },
          },
        });
      } catch (e) {
        const msg = e instanceof DiscordError ? e.message : "Failed to load messages";
        set({
          messages: { ...get().messages, [channelId]: { items: [], hasMore: false, loading: false } },
        });
        get().pushToast(msg, "error");
      }
    }
    // clear mention badge
    if (get().mentionCounts[channelId]) {
      const mc = { ...get().mentionCounts };
      delete mc[channelId];
      set({ mentionCounts: mc });
    }
  },

  loadOlder: async (channelId) => {
    const st = get();
    const cur = st.messages[channelId];
    if (!cur || !cur.hasMore || cur.loading) return;
    const oldest = cur.items[0]?.id;
    if (!oldest) return;
    set({ messages: { ...st.messages, [channelId]: { ...cur, loading: true } } });
    try {
      const items = await rest.getMessages(channelId, { limit: 50, before: oldest });
      items.reverse();
      const merged = [...items, ...get().messages[channelId].items].slice(-500);
      set({
        messages: { ...get().messages, [channelId]: { items: merged, hasMore: items.length >= 50, loading: false } },
      });
    } catch {
      set({ messages: { ...get().messages, [channelId]: { ...get().messages[channelId], loading: false } } });
      get().pushToast("Failed to load older messages", "error");
    }
  },

  fetchAround: async (channelId, messageId) => {
    const st = get();
    const loading = { items: st.messages[channelId]?.items ?? [], hasMore: false, loading: true };
    set({ messages: { ...st.messages, [channelId]: loading } });
    try {
      const items = await rest.getMessages(channelId, { limit: 50, around: messageId });
      items.reverse();
      set({
        messages: {
          ...get().messages,
          [channelId]: { items, hasMore: items.length >= 50, loading: false },
        },
      });
    } catch {
      set({ messages: { ...get().messages, [channelId]: { items: loading.items, hasMore: false, loading: false } } });
      get().pushToast("Failed to jump to message", "error");
    }
  },

  setJumpTarget: (t) => set({ jumpTarget: t }),

  toggleCategory: (guildId, catId) => {
    const key = `${guildId}:${catId}`;
    const collapsed = { ...get().collapsed, [key]: !get().collapsed[key] };
    set({ collapsed });
    localStorage.setItem(LS_COLLAPSED, JSON.stringify(collapsed));
  },

  toggleMemberList: () => set({ memberListOpen: !get().memberListOpen }),
  openSettings: (section) => set({ settingsOpen: true, settingsSection: section ?? "My Account" }),
  closeSettings: () => set({ settingsOpen: false }),
  setTheme: (t) => {
    set({ theme: t });
    localStorage.setItem(LS_THEME, t);
  },
  setPresence: (status, custom) => {
    set({ myPresence: { status, custom: custom ?? get().myPresence.custom } });
    const acts: { name: string; type: number; state?: string }[] = [];
    const c = custom ?? get().myPresence.custom;
    if (c) acts.push({ name: "Custom Status", type: 4, state: c });
    gateway.updatePresence({ status, activities: acts });
  },

  pushToast: (message, kind = "info") => {
    const id = toastId++;
    set({ toasts: [...get().toasts, { id, message, kind }] });
    setTimeout(() => get().dismissToast(id), 5000);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),

  hideDM: (channelId) => {
    const hiddenDMs = [...get().hiddenDMs, channelId];
    set({ hiddenDMs, selectedChannelId: get().selectedChannelId === channelId ? null : get().selectedChannelId });
    localStorage.setItem("dbc_hidden_dms", JSON.stringify(hiddenDMs));
  },

  editMessage: async (channelId, messageId, content) => {
    try {
      await rest.editMessage(channelId, messageId, { content });
    } catch (e) {
      get().pushToast(e instanceof DiscordError ? e.message : "Failed to edit message", "error");
    }
  },

  deleteMessage: async (channelId, messageId) => {
    try {
      await rest.deleteMessage(channelId, messageId);
    } catch (e) {
      get().pushToast(e instanceof DiscordError ? e.message : "Failed to delete message", "error");
    }
  },

  toggleReaction: async (channelId, messageId, emojiKey) => {
    const st = get();
    const cur = st.messages[channelId];
    const msg = cur?.items.find((m) => m.id === messageId);
    const reaction = msg?.reactions?.find((r) => (r.emoji.id ? r.emoji.id : r.emoji.name) === emojiKey.split(":").pop());
    const hasMe = reaction?.me;
    try {
      if (hasMe) await rest.removeReaction(channelId, messageId, emojiKey);
      else await rest.addReaction(channelId, messageId, emojiKey);
    } catch (e) {
      get().pushToast(e instanceof DiscordError ? e.message : "Failed to update reaction", "error");
    }
  },

  ensureCommands: async (guildId) => {
    const st = get();
    if (st.commandsGuildId === (guildId ?? "dm") && st.commands.length) return;
    if (!st.applicationId) return;
    try {
      const [global, guildCmds] = await Promise.all([
        rest.getCommands(st.applicationId).catch(() => []),
        guildId ? rest.getCommands(st.applicationId, guildId).catch(() => []) : Promise.resolve([]),
      ]);
      const seen = new Set<string>();
      const commands = [...global, ...guildCmds].filter((c) => {
        if (seen.has(c.id)) return false;
        seen.add(c.id);
        return true;
      });
      set({ commands, commandsGuildId: guildId ?? "dm" });
    } catch {
      set({ commands: [], commandsGuildId: guildId ?? "dm" });
    }
  },
}));

// typing throttle helper: call on composer input
export function maybeSendTyping(channelId: string) {
  const now = Date.now();
  if (!typingSentAt[channelId] || now - typingSentAt[channelId] > 8000) {
    typingSentAt[channelId] = now;
    rest.triggerTyping(channelId).catch(() => {
      /* ignore */
    });
  }
}

export function newNonce() {
  return nonce();
}

// helper: wait until session id is available (for slash commands)
export async function waitForSessionId(): Promise<string | null> {
  for (let i = 0; i < 20; i++) {
    const sid = gateway.getSessionId();
    if (sid) return sid;
    await sleep(150);
  }
  return null;
}

// debugging handle (dev convenience)
if (typeof window !== "undefined") {
  (window as unknown as Record<string, unknown>).__dbc = useStore;
}

export { displayNameOf };
