"use client";

// Shared Discord-style primitives: tooltips, avatars, status dots, icons

import React from "react";
import { Hash, Volume2, Megaphone, MessagesSquare, Image as ImageIcon, ScrollText, Radio, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import type { APIChannel, APIUser } from "@/lib/discord/types";
import { ChannelType } from "@/lib/discord/constants";
import { avatarUrl, guildAccentColor, guildIconUrl, guildAcronym } from "@/lib/discord/utils";

// ─── Tooltip ─────────────────────────────────────────────────────
export function Tooltip({
  label,
  side = "top",
  children,
  className,
  disabled,
}: {
  label: React.ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  if (disabled) return <>{children}</>;
  return (
    <span className={cn("group/dc-tip relative inline-flex", className)}>
      {children}
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute z-[2002] hidden whitespace-nowrap opacity-0 transition-opacity duration-100 group-hover/dc-tip:block group-hover/dc-tip:opacity-100",
          "tooltip_c36707",
          side === "top" && "bottom-[calc(100%+10px)] left-1/2 -translate-x-1/2",
          side === "bottom" && "top-[calc(100%+10px)] left-1/2 -translate-x-1/2",
          side === "right" && "left-[calc(100%+12px)] top-1/2 -translate-y-1/2",
          side === "left" && "right-[calc(100%+12px)] top-1/2 -translate-y-1/2"
        )}
        style={{ background: "var(--background-elevated)", color: "var(--text-default)", boxShadow: "var(--shadow-elevation-high)" }}
      >
        <span
          className="tooltipPointer_c36707"
          style={{
            background: "transparent",
            ...(side === "top" && { top: "100%", transform: "none" }),
            ...(side === "bottom" && { bottom: "100%", top: "auto", transform: "rotate(180deg)" }),
          }}
        >
          <svg width="10" height="5" viewBox="0 0 10 5" style={{ display: "block" }}>
            <path
              d={side === "top" ? "M0 5 L5 0 L10 5 Z" : "M0 0 L5 5 L10 0 Z"}
              fill="var(--background-elevated)"
            />
          </svg>
        </span>
        <span className="tooltipContent_c36707">{label}</span>
      </span>
    </span>
  );
}

// ─── Status dot ──────────────────────────────────────────────────
export type StatusKind = "online" | "idle" | "dnd" | "offline" | "invisible";

const STATUS_COLORS: Record<StatusKind, string> = {
  online: "#23a55a",
  idle: "#f0b232",
  dnd: "#f23f43",
  offline: "#80848e",
  invisible: "#80848e",
};

let dotId = 0;

export function StatusDot({ status, size = 12, className }: { status: StatusKind; size?: number; className?: string }) {
  const idRef = React.useId().replace(/[:]/g, "");
  const color = STATUS_COLORS[status] ?? STATUS_COLORS.offline;
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden>
      <mask id={`m-${idRef}`}>
        <rect width="16" height="16" fill="white" />
        {status === "idle" && <circle cx="3.6" cy="3.6" r="5.4" fill="black" />}
        {status === "dnd" && <rect x="1.5" y="6.25" width="13" height="3.5" rx="1.75" fill="black" />}
        {status === "offline" && <circle cx="8" cy="8" r="3.5" fill="black" />}
      </mask>
      <circle cx="8" cy="8" r="8" fill={color} mask={`url(#m-${idRef})`} />
    </svg>
  );
}

// ─── Avatar ──────────────────────────────────────────────────────
export function DiscordAvatar({
  user,
  size = 40,
  status,
  ringColor,
  className,
  onClick,
}: {
  user: Pick<APIUser, "id" | "avatar">;
  size?: number;
  status?: StatusKind;
  ringColor?: string;
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
}) {
  const dotSize = Math.max(10, Math.round(size * 0.34));
  return (
    <div className={cn("relative shrink-0", className)} style={{ width: size, height: size }} onClick={onClick}>
      { }
      <img
        src={avatarUrl(user, Math.min(size * 2, 256))}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        draggable={false}
        className={cn("h-full w-full rounded-full object-cover select-none", onClick && "cursor-pointer")}
      />
      {status && (
        <span
          className="absolute -bottom-[3px] -right-[3px] rounded-full"
          style={{
            boxShadow: `0 0 0 ${Math.max(3, Math.round(size * 0.09))}px ${ringColor ?? "var(--dc-chat)"}`,
            background: ringColor ?? "var(--dc-chat)",
            borderRadius: "50%",
          }}
        >
          <StatusDot status={status} size={dotSize} />
        </span>
      )}
    </div>
  );
}

// ─── Guild icon ──────────────────────────────────────────────────
export function GuildIcon({
  guild,
  size = 48,
  className,
}: {
  guild: { id: string; name: string; icon: string | null };
  size?: number;
  className?: string;
}) {
  const url = guildIconUrl(guild as never, Math.min(size * 2, 256));
  return (
    <div
      className={cn("flex shrink-0 items-center justify-center overflow-hidden text-white select-none", className)}
      style={{ width: size, height: size, borderRadius: "50%" }}
    >
      {url ? (
         
        <img src={url} alt={guild.name} width={size} height={size} loading="lazy" draggable={false} className="h-full w-full object-cover" />
      ) : (
        <span
          className="flex h-full w-full items-center justify-center font-semibold"
          style={{ background: guildAccentColor(guild.id), fontSize: size * 0.33 }}
        >
          {guildAcronym(guild.name)}
        </span>
      )}
    </div>
  );
}

// ─── Channel icon ────────────────────────────────────────────────
export function ChannelIcon({ channel, className }: { channel: APIChannel; className?: string }) {
  const cls = cn("h-5 w-5 shrink-0", className);
  switch (channel.type) {
    case ChannelType.GUILD_VOICE:
      return <Volume2 className={cls} strokeWidth={2} />;
    case ChannelType.GUILD_ANNOUNCEMENT:
      return <Megaphone className={cls} strokeWidth={2} />;
    case ChannelType.GUILD_STAGE:
      return <Radio className={cls} strokeWidth={2} />;
    case ChannelType.GUILD_FORUM:
      return <MessagesSquare className={cls} strokeWidth={2} />;
    case ChannelType.GUILD_MEDIA:
      return <ImageIcon className={cls} strokeWidth={2} />;
    case ChannelType.GUILD_DIRECTORY:
      return <ScrollText className={cls} strokeWidth={2} />;
    default:
      return <Hash className={cls} strokeWidth={2} />;
  }
}

export function LockedIcon({ className }: { className?: string }) {
  return <Lock className={cn("h-3.5 w-3.5 shrink-0", className)} />;
}

// ─── Discord logo ────────────────────────────────────────────────
export function DiscordLogo({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="currentColor" aria-hidden>
      <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
    </svg>
  );
}

// ─── Spinner ─────────────────────────────────────────────────────
export function Spinner({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <span
      className={cn("dc-spinner inline-block rounded-full", className)}
      style={{
        width: size,
        height: size,
        border: `${Math.max(2, size * 0.09)}px solid rgba(255,255,255,0.15)`,
        borderTopColor: "#fff",
      }}
      aria-label="Loading"
    />
  );
}

// ─── APP tag (bot badge) ─────────────────────────────────────────
export function BotTag({ small }: { small?: boolean }) {
  return (
    <span
      className={cn(
        "botTag__82f07 botTagRegular__82f07",
        small ? "botTagOP__82f07" : ""
      )}
    >
      App
    </span>
  );
}

// ─── Mention count badge ─────────────────────────────────────────
export function MentionBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="numberBadge__463b7">
      {count > 99 ? "99+" : count}
    </span>
  );
}
