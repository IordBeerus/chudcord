// Utility helpers for Discord data

import type { APIChannel, APIEmbed, APIEmoji, APIGuild, APIGuildMember, APIRole, APIUser } from "./types";
import { DEFAULT_AVATAR_COLORS, PermissionFlags, permissionsOf, withOverwrites, type Overwrite } from "./constants";

// ─── Permission helpers ──────────────────────────────────────────
export function computePerms(
  guild: { raw: APIGuild; roles: Record<string, APIRole>; members: Record<string, APIGuildMember> },
  userId: string,
  channel?: APIChannel
): bigint {
  const member = guild.members[userId];
  const roleIds = member?.roles ?? [];
  const base = permissionsOf(guild.roles, guild.raw.id, guild.raw.owner_id, userId, roleIds);
  if (!channel) return base;
  const ows = (channel.permission_overwrites ?? []) as Overwrite[];
  return withOverwrites(base, guild.raw.id, userId, roleIds, ows);
}

export function hasPerm(perms: bigint, flag: bigint): boolean {
  return (perms & flag) === flag || (perms & PermissionFlags.ADMINISTRATOR) === PermissionFlags.ADMINISTRATOR;
}

export function topRoleColor(guild: { roles: Record<string, APIRole> }, roleIds: string[]): string | null {
  let best: APIRole | null = null;
  for (const rid of roleIds) {
    const r = guild.roles[rid];
    if (r && r.color !== 0 && (!best || r.position > best.position)) best = r;
  }
  return best ? colorIntToHex(best.color) : null;
}

export const CDN = "https://cdn.discordapp.com";

export function snowflakeToDate(id: string): Date {
  try {
    return new Date(Number(BigInt(id) >> 22n) + 1420070400000);
  } catch {
    return new Date();
  }
}

export function defaultAvatarIndex(id: string): number {
  try {
    return Number((BigInt(id) >> 22n) % 6n);
  } catch {
    return 0;
  }
}

export function avatarUrl(user: APIUser | { id: string; avatar: string | null; discriminator?: string }, size = 64): string {
  if (user.avatar) {
    const ext = user.avatar.startsWith("a_") ? "gif" : "png";
    return `${CDN}/avatars/${user.id}/${user.avatar}.${ext}?size=${size}`;
  }
  return `${CDN}/embed/avatars/${defaultAvatarIndex(user.id)}.png`;
}

export function guildIconUrl(guild: Pick<APIGuild, "id" | "icon">, size = 64): string | null {
  if (!guild.icon) return null;
  const ext = guild.icon.startsWith("a_") ? "gif" : "png";
  return `${CDN}/icons/${guild.id}/${guild.icon}.${ext}?size=${size}`;
}

export function guildBannerUrl(guild: Pick<APIGuild, "id" | "banner">, size = 256): string | null {
  if (!guild.banner) return null;
  const ext = guild.banner.startsWith("a_") ? "gif" : "png";
  return `${CDN}/banners/${guild.id}/${guild.banner}.${ext}?size=${size}`;
}

export function emojiUrl(emoji: APIEmoji, size = 32): string | null {
  if (!emoji.id) return null;
  const ext = emoji.animated ? "gif" : "png";
  return `${CDN}/emojis/${emoji.id}.${ext}?size=${size}&quality=lossless`;
}

export function guildAcronym(name: string): string {
  const n = name ?? "";
  const words = n.split(/[\s-_]+/).filter(Boolean).filter((w) => /[a-z0-9]/i.test(w));
  if (words.length === 0) return n.slice(0, 1).toUpperCase() || "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export function guildAccentColor(id: string): string {
  try {
    return DEFAULT_AVATAR_COLORS[Number((BigInt(id) >> 22n) % 6n)];
  } catch {
    return DEFAULT_AVATAR_COLORS[0];
  }
}

export function colorIntToHex(color: number | null | undefined): string | null {
  if (color == null || color === 0) return null;
  return `#${color.toString(16).padStart(6, "0")}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const headerFmt = new Intl.DateTimeFormat(undefined, { month: "2-digit", day: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", year: "numeric" });

export function fmtTime(ts: number | Date): string {
  return timeFmt.format(ts);
}

export function fmtMessageHeader(ts: number | Date): string {
  return headerFmt.format(ts);
}

export function fmtDayDivider(ts: number | Date): string {
  const d = ts instanceof Date ? ts : new Date(ts);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const that = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = Math.round((today.getTime() - that.getTime()) / 86400000);
  if (diff === 0) return `Today at ${timeFmt.format(d)}`;
  if (diff === 1) return `Yesterday at ${timeFmt.format(d)}`;
  return dayFmt.format(d);
}

export function fmtRelative(unixSeconds: number): string {
  const diff = Date.now() / 1000 - unixSeconds;
  const abs = Math.abs(diff);
  const units: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, "second"],
    [3600, "minute"],
    [86400, "hour"],
    [604800, "day"],
    [2629800, "week"],
    [31557600, "month"],
  ];
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (abs < 45) return rtf.format(Math.round(-diff), "second");
  for (let i = 1; i < units.length; i++) {
    if (abs < units[i][0]) {
      const div = units[i - 1][0];
      return rtf.format(Math.round(-diff / div), units[i - 1][1]);
    }
  }
  return rtf.format(Math.round(-diff / 31557600), "year");
}

export function fmtTimestampTag(unix: number, style: string): string {
  switch (style) {
    case "t":
      return timeFmt.format(new Date(unix * 1000));
    case "T": {
      const f = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      return f.format(new Date(unix * 1000));
    }
    case "d": {
      const f = new Intl.DateTimeFormat(undefined, { dateStyle: "short" });
      return f.format(new Date(unix * 1000));
    }
    case "D": {
      const f = new Intl.DateTimeFormat(undefined, { dateStyle: "long" });
      return f.format(new Date(unix * 1000));
    }
    case "F": {
      const f = new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeStyle: "short" });
      return f.format(new Date(unix * 1000));
    }
    case "R":
      return fmtRelative(unix);
    case "f":
    default: {
      const f = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
      return f.format(new Date(unix * 1000));
    }
  }
}

export function fmtMemberSince(ts: string | number): string {
  const d = typeof ts === "string" ? new Date(ts) : new Date(ts);
  const f = new Intl.DateTimeFormat(undefined, { dateStyle: "long" });
  return f.format(d);
}

export function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function nonce(): string {
  let s = "";
  for (let i = 0; i < 18; i++) s += Math.floor(Math.random() * 10);
  return s;
}

export function usernameOf(u: { username: string; discriminator: string; global_name?: string | null }): string {
  if (u.discriminator && u.discriminator !== "0") return `${u.username}#${u.discriminator}`;
  return u.username;
}

export function displayNameOf(u: { username: string; discriminator: string; global_name?: string | null }): string {
  return u.global_name || u.username;
}

export function imageExtent(url: string): string | null {
  const m = /\.(png|jpe?g|gif|webp|avif)(\?|$)/i.exec(url);
  return m ? m[1].toLowerCase() : null;
}
