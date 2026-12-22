"use client";

// Channel sidebar: guild header, category/channel tree, voice states, DM list,
// user panel — DOM uses Discord's production sidebar modules:
//   sidebarList__5e434, guildSidebarHeader__1add6, channel/link rows __972a0,
//   privateChannels/searchBar _e6b769, voiceUser __07f91, panels/container __5e434/__37e49.

import React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import {
  ChevronDown,
  Mic,
  MicOff,
  Headphones,
  Settings,
  Users,
  X,
  Search,
  Plus,
  UserPlus,
  Copy,
  MessageSquare,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/discord/store";
import type { APIChannel, GuildState } from "@/lib/discord/types";
import { ChannelType } from "@/lib/discord/constants";
import { computePerms, hasPerm } from "@/lib/discord/utils";
import { PermissionFlags } from "@/lib/discord/constants";
import { avatarUrl, displayNameOf } from "@/lib/discord/utils";
import { ChannelIcon, DiscordAvatar, MentionBadge, Tooltip, StatusDot, type StatusKind } from "./common";
import { DcMenu, DcMenuContent, DcMenuDivider, DcMenuItem, DcMenuLabel, DcMenuTrigger } from "./menu";
import { InviteModal } from "./InviteModal";

const TEXTISH = [ChannelType.GUILD_TEXT, ChannelType.GUILD_ANNOUNCEMENT];

const rowBase: React.CSSProperties = {
  color: "var(--channel-default, var(--interactive-normal))",
  fontWeight: 500,
};

// ─── Sidebar root ────────────────────────────────────────────────
export function ChannelSidebar() {
  const selectedGuildId = useStore((s) => s.selectedGuildId);
  const isDM = !selectedGuildId || selectedGuildId === "@me";
  return (
    <div
      className="sidebar__5e434"
      style={{ display: "flex", flexDirection: "column", flexShrink: 0, minHeight: 0, position: "relative", width: "var(--custom-guild-sidebar-width, 300px)" }}
    >
      {isDM ? <DMHeader /> : <GuildHeader guildId={selectedGuildId} />}
      <div className="sidebarList__5e434" style={{ flex: 1, minHeight: 0, width: "100%" }}>
        <div
          className="scroller__99f8c scrollerBase__99f8c thin__99f8c"
          style={{ overflowY: "auto", height: "100%", padding: "8px 0 16px", background: "var(--background-base-lower)" }}
        >
          {isDM ? <DMList /> : <ChannelList guildId={selectedGuildId} />}
        </div>
      </div>
      <UserPanel />
    </div>
  );
}

// ─── Guild header ────────────────────────────────────────────────
function GuildHeader({ guildId }: { guildId: string }) {
  const guild = useStore((s) => s.guilds[guildId]);
  const pushToast = useStore((s) => s.pushToast);
  const [inviteOpen, setInviteOpen] = React.useState(false);
  if (!guild) return <div className="guildSidebarHeader__1add6" />;
  return (
    <DcMenu>
      <DcMenuTrigger asChild>
        <button
          className="guildSidebarHeader__1add6 group"
          style={{ width: "100%", gap: 4, cursor: "pointer", textAlign: "left", color: "unset" }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "var(--background-mod-hover)")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
        >
          <span
            className="text-md/semibold__6ec1a"
            style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--header-primary, var(--text-default))" }}
          >
            {guild.raw.name}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0" style={{ color: "var(--interactive-normal)" }} />
        </button>
      </DcMenuTrigger>
      <DcMenuContent align="start" className="w-56">
        <DcMenuLabel>{guild.raw.name}</DcMenuLabel>
        <DcMenuItem
          onSelect={() => {
            setInviteOpen(true);
          }}
        >
          Invite People
          <UserPlus className="h-4 w-4" />
        </DcMenuItem>
        <DcMenuItem
          onSelect={() => {
            navigator.clipboard
              .writeText(guildId)
              .then(() => pushToast("Server ID copied", "success"))
              .catch(() => pushToast("Couldn't copy", "error"));
          }}
        >
          Copy Server ID
          <Copy className="h-4 w-4" />
        </DcMenuItem>
      </DcMenuContent>
      <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </DcMenu>
  );
}

// ─── DM header ───────────────────────────────────────────────────
function DMHeader() {
  const pushToast = useStore((s) => s.pushToast);
  return (
    <div className="searchBar_e6b769">
      <button
        onClick={() => pushToast("Quick switcher isn't available in this client yet.")}
        className="text-sm/medium__6ec1a"
        style={{
          width: "100%",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          textAlign: "left",
          background: "var(--background-base-lower)",
          borderRadius: 4,
          padding: "6px 8px",
          color: "var(--text-muted)",
          cursor: "pointer",
          border: "none",
        }}
        onMouseEnter={(e) => (e.currentTarget.style.color = "var(--interactive-hover)")}
        onMouseLeave={(e) => (e.currentTarget.style.color = "var(--text-muted)")}
      >
        Find or start a conversation
      </button>
    </div>
  );
}

// ─── Channel list ────────────────────────────────────────────────
function ChannelList({ guildId }: { guildId: string }) {
  const guild = useStore((s) => s.guilds[guildId]);
  const user = useStore((s) => s.user);
  const selectedChannelId = useStore((s) => s.selectedChannelId);
  const collapsed = useStore((s) => s.collapsed);
  const toggleCategory = useStore((s) => s.toggleCategory);
  const selectChannel = useStore((s) => s.selectChannel);
  const pushToast = useStore((s) => s.pushToast);
  const mentionCounts = useStore((s) => s.mentionCounts);

  if (!guild || !user) return null;

  const channels = Object.values(guild.channels).filter((c) => c.type !== 11 && c.type !== 12 && c.type !== 14);
  const canView = (c: APIChannel) => {
    if (c.type === ChannelType.GUILD_CATEGORY) return true;
    return hasPerm(computePerms(guild, user.id, c), PermissionFlags.VIEW_CHANNEL);
  };

  const categories = channels
    .filter((c) => c.type === ChannelType.GUILD_CATEGORY)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const viewable = channels.filter(canView);
  const orphans = viewable
    .filter((c) => c.type !== ChannelType.GUILD_CATEGORY && (!c.parent_id || !categories.some((cat) => cat.id === c.parent_id)))
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

  const renderChannel = (c: APIChannel) => {
    const active = selectedChannelId === c.id;
    const mentions = mentionCounts[c.id] ?? 0;
    const isVoice = c.type === ChannelType.GUILD_VOICE || c.type === ChannelType.GUILD_STAGE;
    const unsupported = c.type === ChannelType.GUILD_FORUM || c.type === ChannelType.GUILD_MEDIA || c.type === ChannelType.GUILD_STORE;
    return (
      <React.Fragment key={c.id}>
        <div className="channel__972a0">
          <button
            onClick={() => {
              if (isVoice) {
                pushToast("Bots can't join voice channels.", "info");
                return;
              }
              if (unsupported) {
                pushToast("Forum and media channels aren't supported in this client yet.", "info");
                return;
              }
              selectChannel(c.id);
            }}
            aria-current={active ? "page" : undefined}
            className="link__972a0"
            style={{
              ...rowBase,
              display: "flex",
              alignItems: "center",
              gap: 6,
              width: "100%",
              borderRadius: 4,
              padding: "6px 8px",
              cursor: "pointer",
              background: active ? "var(--background-mod-strong)" : "transparent",
              color: active ? "var(--interactive-active)" : undefined,
              border: "none",
              textAlign: "left",
            }}
            onMouseEnter={(e) => {
              if (!active) {
                e.currentTarget.style.background = "var(--background-mod-hover)";
                e.currentTarget.style.color = "var(--interactive-hover)";
              }
            }}
            onMouseLeave={(e) => {
              if (!active) {
                e.currentTarget.style.background = "transparent";
                e.currentTarget.style.color = "var(--channel-default, var(--interactive-normal))";
              }
            }}
          >
            <ChannelIcon channel={c} className="h-5 w-5" />
            <span className="name__972a0" style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {c.name}
            </span>
            {mentions > 0 && <MentionBadge count={mentions} />}
          </button>
        </div>
        {isVoice && <VoiceUsers guild={guild} channelId={c.id} />}
      </React.Fragment>
    );
  };

  return (
    <div>
      {orphans.map(renderChannel)}
      {categories.map((cat) => {
        const children = viewable
          .filter((c) => c.parent_id === cat.id && c.type !== ChannelType.GUILD_CATEGORY)
          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
        if (!children.length) return null;
        const key = `${guildId}:${cat.id}`;
        const isCollapsed = collapsed[key] ?? false;
        const activeInside = !!selectedChannelId && children.some((c) => c.id === selectedChannelId);
        const showChildren = !isCollapsed || activeInside;
        return (
          <div key={cat.id} style={{ marginTop: 12 }}>
            <button
              onClick={() => toggleCategory(guildId, cat.id)}
              className="link__972a0"
              style={{
                ...rowBase,
                display: "flex",
                alignItems: "center",
                gap: 2,
                width: "calc(100% - 16px)",
                margin: "0 8px",
                borderRadius: 4,
                padding: "2px 2px",
                fontSize: 12,
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: ".02em",
                color: "var(--interactive-normal)",
                cursor: "pointer",
                border: "none",
                textAlign: "left",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = "var(--interactive-hover)")}
              onMouseLeave={(e) => (e.currentTarget.style.color = "var(--interactive-normal)")}
            >
              <ChevronDown
                className={cn("h-3 w-3 transition-transform", isCollapsed && "-rotate-90")}
              />
              <span className="truncate">{cat.name}</span>
              <Plus
                className="ml-auto h-4 w-4 opacity-0 transition group-hover:opacity-100"
                onClick={(e) => {
                  e.stopPropagation();
                  pushToast("Bots can't create channels. Use the Discord developer tools instead.", "info");
                }}
              />
            </button>
            {showChildren && children.map(renderChannel)}
          </div>
        );
      })}
    </div>
  );
}

function VoiceUsers({ guild, channelId }: { guild: GuildState; channelId: string }) {
  const users = Object.values(guild.voiceStates).filter((v) => v.channel_id === channelId);
  if (!users.length) return null;
  return (
    <div className="voiceUsers__68617" style={{ margin: "0 8px 4px 28px", flexDirection: "column", flexWrap: "nowrap", alignItems: "stretch" }}>
      {users.map((v) => {
        const member = guild.members[v.user_id];
        const user = member?.user;
        if (!user) return null;
        return (
          <div
            key={v.user_id}
            className="voiceUser__07f91"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              borderRadius: 4,
              padding: "4px 8px",
              color: "var(--interactive-normal)",
              fontSize: 14,
              fontWeight: 500,
              cursor: "default",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "var(--background-mod-hover)")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
          >
            <img src={avatarUrl(user, 32)} alt="" className="avatar__68617" style={{ height: 24, width: 24 }} loading="lazy" />
            <span className="name__972a0" style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {member?.nick ?? displayNameOf(user)}
            </span>
            {(v.self_mute || v.mute) && <MicOff className="h-3.5 w-3.5" style={{ color: "var(--text-danger)" }} />}
            {(v.self_deaf || v.deaf) && <Headphones className="h-3.5 w-3.5" style={{ color: "var(--text-danger)" }} />}
          </div>
        );
      })}
    </div>
  );
}

// ─── DM list ─────────────────────────────────────────────────────
function DMList() {
  const privateChannels = useStore((s) => s.privateChannels);
  const selectedChannelId = useStore((s) => s.selectedChannelId);
  const selectedGuildId = useStore((s) => s.selectedGuildId);
  const selectChannel = useStore((s) => s.selectChannel);
  const hideDM = useStore((s) => s.hideDM);
  const hiddenDMs = useStore((s) => s.hiddenDMs);
  const mentionCounts = useStore((s) => s.mentionCounts);

  const list = privateChannels
    .filter((c) => !hiddenDMs.includes(c.id))
    .sort((a, b) => (b.last_message_id ?? b.id).localeCompare(a.last_message_id ?? a.id));

  const friendsActive = (selectedGuildId === "@me" || !selectedGuildId) && !selectedChannelId;

  return (
    <div className="privateChannels_e6b769">
      <div className="channel__972a0">
        <button
          onClick={() => useStore.getState().selectGuild("@me")}
          className="link__972a0"
          style={{
            ...rowBase,
            display: "flex",
            alignItems: "center",
            gap: 12,
            width: "100%",
            borderRadius: 4,
            padding: "10px 8px",
            cursor: "pointer",
            background: friendsActive ? "var(--background-mod-strong)" : "transparent",
            color: friendsActive ? "var(--interactive-active)" : undefined,
            border: "none",
            textAlign: "left",
          }}
          onMouseEnter={(e) => {
            if (!friendsActive) {
              e.currentTarget.style.background = "var(--background-mod-hover)";
              e.currentTarget.style.color = "var(--interactive-hover)";
            }
          }}
          onMouseLeave={(e) => {
            if (!friendsActive) {
              e.currentTarget.style.background = "transparent";
              e.currentTarget.style.color = "var(--channel-default, var(--interactive-normal))";
            }
          }}
        >
          <Users className="h-6 w-6" />
          <span className="name__972a0" style={{ flex: 1 }}>Friends</span>
        </button>
      </div>

      <div className="eyebrow__5126c" style={{ padding: "18px 8px 4px", color: "var(--interactive-normal)" }}>
        Direct Messages
      </div>

      {list.length === 0 && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: "24px 16px", textAlign: "center" }}>
          <MessageSquare className="h-8 w-8" style={{ color: "var(--interactive-muted)" }} />
          <p className="text-xs/normal__6ec1a" style={{ color: "var(--text-muted)", lineHeight: "16px" }}>
            DMs appear here once someone messages your bot.
          </p>
        </div>
      )}

      {list.map((c) => (
        <DMRow key={c.id} channel={c} active={selectedChannelId === c.id} mentions={mentionCounts[c.id] ?? 0} />
      ))}
    </div>
  );
}

function DMRow({ channel, active, mentions }: { channel: APIChannel; active: boolean; mentions: number }) {
  const selectChannel = useStore((s) => s.selectChannel);
  const hideDM = useStore((s) => s.hideDM);
  const globalPresence = useStore((s) => s.globalPresence);
  const isGroup = channel.type === ChannelType.GROUP_DM;
  const recipient = channel.recipients?.[0];
  const name = isGroup
    ? channel.name ?? (channel.recipients?.map((r) => displayNameOf(r)).slice(0, 3).join(", ") || "Group")
    : recipient
      ? displayNameOf(recipient)
      : "Unknown";
  const status = ((recipient && globalPresence[recipient.id]?.status) ?? "offline") as StatusKind;
  return (
    <div className="channel__972a0 dm__972a0 group">
      <div
        className="link__972a0"
        style={{
          ...rowBase,
          display: "flex",
          alignItems: "center",
          gap: 12,
          borderRadius: 4,
          padding: "6px 8px",
          background: active ? "var(--background-mod-strong)" : "transparent",
          color: active ? "var(--interactive-active)" : undefined,
        }}
        onMouseEnter={(e) => {
          if (!active) {
            e.currentTarget.style.background = "var(--background-mod-hover)";
            e.currentTarget.style.color = "var(--interactive-hover)";
          }
        }}
        onMouseLeave={(e) => {
          if (!active) {
            e.currentTarget.style.background = "transparent";
            e.currentTarget.style.color = "var(--channel-default, var(--interactive-normal))";
          }
        }}
      >
        <button
          onClick={() => selectChannel(channel.id)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
          style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: "inherit", font: "inherit" }}
        >
          {isGroup || !recipient ? (
            <span
              className="avatar__68617"
              style={{ height: 32, width: 32, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--background-mod-hover)", borderRadius: "50%" }}
            >
              <Users className="h-4 w-4" />
            </span>
          ) : (
            <DiscordAvatar user={recipient} size={32} status={status} ringColor={active ? "var(--background-mod-strong)" : "var(--background-base-lower)"} />
          )}
          <span className="name__972a0" style={{ minWidth: 0, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {name}
          </span>
          {mentions > 0 && <MentionBadge count={mentions} />}
        </button>
        <Tooltip label="Close DM" side="top" className="shrink-0">
          <button
            onClick={() => hideDM(channel.id)}
            aria-label={`Close conversation with ${name}`}
            className="closeButton__972a0 hidden p-0.5 group-hover:block"
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--interactive-muted)" }}
          >
            <X className="closeIcon__972a0 h-4 w-4" />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}

// ─── User panel (bottom) ─────────────────────────────────────────
function UserPanel() {
  const user = useStore((s) => s.user);
  const myPresence = useStore((s) => s.myPresence);
  const setPresence = useStore((s) => s.setPresence);
  const openSettings = useStore((s) => s.openSettings);
  const pushToast = useStore((s) => s.pushToast);
  const [custom, setCustom] = React.useState("");
  const [open, setOpen] = React.useState(false);

  if (!user) return <div className="panels__5e434" style={{ height: 56 }} />;
  const status = (myPresence.status === "invisible" ? "invisible" : myPresence.status || "online") as StatusKind;

  return (
    <div className="panels__5e434">
      <div className="container__37e49">
        <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
          <PopoverPrimitive.Trigger asChild>
            <button
              className="accountPopoutButton__37e49"
              aria-label="User status options"
              style={{ background: "none", border: "none", cursor: "pointer", padding: 4, borderRadius: 4, minWidth: 0, flex: 1 }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "var(--background-mod-hover)")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            >
              <DiscordAvatar user={user} size={32} status={status} ringColor="var(--background-base-low)" />
              <span className="nameTag__37e49 flex min-w-0 flex-col items-start">
                <span className="usernameContainer__37e49 text-sm/semibold__6ec1a" style={{ maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--text-default)" }}>
                  {displayNameOf(user)}
                </span>
                <span className="customStatus__37e49 text-xs/normal__6ec1a" style={{ maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--text-muted)" }}>
                  {myPresence.custom || (user.discriminator !== "0" ? `#${user.discriminator}` : "")}
                </span>
              </span>
            </button>
          </PopoverPrimitive.Trigger>
          <PopoverPrimitive.Portal>
            <PopoverPrimitive.Content
              side="top"
              align="start"
              sideOffset={8}
              className="menu__e3444d"
              style={{
                zIndex: 1002,
                width: 288,
                borderRadius: 8,
                background: "var(--background-surface-high)",
                border: "1px solid var(--border-subtle)",
                boxShadow: "var(--shadow-elevation-high)",
                padding: 6,
                outline: "none",
              }}
            >
              <div className="eyebrow__5126c" style={{ padding: "6px 8px", color: "var(--interactive-muted)" }}>
                Status
              </div>
              {(
                [
                  ["online", "Online"],
                  ["idle", "Idle"],
                  ["dnd", "Do Not Disturb"],
                  ["invisible", "Invisible"],
                ] as [StatusKind, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => {
                    setPresence(key);
                    setOpen(false);
                  }}
                  className="menuItem_ce8328"
                  style={{
                    display: "flex",
                    width: "100%",
                    alignItems: "center",
                    gap: 8,
                    borderRadius: 4,
                    padding: "6px 8px",
                    fontSize: 14,
                    fontWeight: 500,
                    color: "var(--interactive-normal)",
                    cursor: "pointer",
                    background: "none",
                    border: "none",
                    textAlign: "left",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "var(--background-mod-hover)";
                    e.currentTarget.style.color = "var(--interactive-active)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "transparent";
                    e.currentTarget.style.color = "var(--interactive-normal)";
                  }}
                >
                  <StatusDot status={key} size={12} />
                  {label}
                </button>
              ))}
              <div className="divider__0f481" style={{ margin: "6px 4px", height: 1, background: "var(--border-subtle)" }} />
              <div className="eyebrow__5126c" style={{ padding: "0 8px 6px", color: "var(--interactive-muted)" }}>
                Custom Status
              </div>
              <div style={{ padding: "0 4px 4px" }}>
                <input
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      setPresence(myPresence.status, custom);
                      setOpen(false);
                      pushToast("Custom status updated", "success");
                    }
                  }}
                  maxLength={128}
                  placeholder={myPresence.custom || "What's happening?"}
                  style={{
                    width: "100%",
                    borderRadius: 4,
                    background: "var(--background-base-lower)",
                    color: "var(--text-default)",
                    padding: "8px 10px",
                    fontSize: 14,
                    outline: "none",
                    border: "1px solid var(--border-subtle)",
                  }}
                />
                <button
                  onClick={() => {
                    setPresence(myPresence.status, custom);
                    setOpen(false);
                    pushToast("Custom status updated", "success");
                  }}
                  className="button__201d5 lookFilled__201d5 colorBrand__201d5 sizeSmall__201d5 grow__201d5"
                  style={{ marginTop: 8, width: "100%" }}
                >
                  <span className="contents__201d5">Save</span>
                </button>
              </div>
            </PopoverPrimitive.Content>
          </PopoverPrimitive.Portal>
        </PopoverPrimitive.Root>

        <div className="buttons__37e49 flex items-center">
          <Tooltip label="Mute" side="top">
            <button
              onClick={() => pushToast("Voice isn't available for bots.", "info")}
              aria-label="Mute"
              className="button__67645"
              style={{ background: "transparent" }}
            >
              <Mic className="iconForeground__37e49 h-5 w-5" />
            </button>
          </Tooltip>
          <Tooltip label="Deafen" side="top">
            <button
              onClick={() => pushToast("Voice isn't available for bots.", "info")}
              aria-label="Deafen"
              className="button__67645"
              style={{ background: "transparent" }}
            >
              <Headphones className="iconForeground__37e49 h-5 w-5" />
            </button>
          </Tooltip>
          <Tooltip label="User Settings" side="top">
            <button
              onClick={() => openSettings()}
              aria-label="User Settings"
              className="button__67645"
              style={{ background: "transparent" }}
            >
              <Settings className="iconForeground__37e49 h-5 w-5" />
            </button>
          </Tooltip>
        </div>
      </div>
    </div>
  );
}
