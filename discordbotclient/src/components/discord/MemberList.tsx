"use client";

// Member list grouped by hoisted roles — Discord's own members modules
// (_c8ffbb members/groups, _fffc15 layout, __91a9d row content).

import React from "react";
import type { GuildState, APIGuildMember } from "@/lib/discord/types";
import { useStore } from "@/lib/discord/store";
import { displayNameOf, topRoleColor } from "@/lib/discord/utils";
import { BotTag, DiscordAvatar, type StatusKind } from "./common";
import { ProfilePopout } from "./ProfilePopout";

function memberStatus(guild: GuildState, userId: string): StatusKind {
  const p = guild.presences[userId] ?? (useStore.getState().globalPresence[userId] as { status?: string } | undefined);
  const status = p?.status ?? "offline";
  return (status === "invisible" ? "offline" : status) as StatusKind;
}

function MemberRow({
  member,
  guild,
  status,
}: {
  member: APIGuildMember;
  guild: GuildState;
  status: StatusKind;
}) {
  const user = member.user;
  if (!user) return null;
  const roleColor = topRoleColor(guild, member.roles);
  const customActivity = guild.presences[user.id]?.activities?.find((a) => a.type === 4)?.state
    ?? guild.presences[user.id]?.activities?.find((a) => a.type === 0)?.state;
  const name = member.nick ?? displayNameOf(user);
  const offline = status === "offline";

  return (
    <div className="member_c8ffbb" role="listitem" style={{ position: "relative", ...(offline ? { opacity: 0.3 } : {}) }}>
      <ProfilePopout user={user} member={member} guild={guild} side="left">
        <div
          className="layout_fffc15"
          role="button"
          aria-label={name}
          style={{
            position: "static",
            display: "flex",
            alignItems: "center",
            height: 42,
            marginInline: 8,
            borderRadius: 4,
            padding: "0 8px",
            cursor: "pointer",
            boxSizing: "border-box",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "var(--background-mod-hover)")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
        >
          <div className="avatar__91a9d" style={offline ? { opacity: 0.3 } : undefined}>
            <DiscordAvatar user={user} size={32} status={status} ringColor="var(--background-base-lower)" />
          </div>
          <div className="content__91a9d" style={{ flex: 1, minWidth: 0 }}>
            <div className="nameAndDecorators__91a9d" style={{ display: "flex", alignItems: "center", gap: 4, overflow: "hidden" }}>
              <span
                className="name__91a9d"
                style={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  fontSize: 15,
                  fontWeight: 500,
                  lineHeight: "18px",
                  color: roleColor ?? "var(--text-default)",
                }}
              >
                {name}
              </span>
              {user.bot && <BotTag small />}
            </div>
            {customActivity && (
              <div className="subText__91a9d">
                <span
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    fontSize: 12,
                    lineHeight: "14px",
                    color: "var(--text-muted)",
                  }}
                >
                  {customActivity}
                </span>
              </div>
            )}
          </div>
        </div>
      </ProfilePopout>
    </div>
  );
}

export function MemberList({ guild }: { guild: GuildState }) {
  const collapsed = useStore((s) => s.collapsed);

  const { groups } = React.useMemo(() => {
    const members = Object.values(guild.members);
    const hoisted = Object.values(guild.roles)
      .filter((r) => r.hoist && r.id !== guild.raw.id)
      .sort((a, b) => b.position - a.position);

    const buckets = new Map<string, APIGuildMember[]>();
    const unassigned: APIGuildMember[] = [];
    let onlineCount = 0;
    let offlineCount = 0;

    for (const m of members) {
      if (!m.user) continue;
      const status = memberStatus(guild, m.user.id);
      if (status === "offline") {
        offlineCount++;
      } else {
        onlineCount++;
      }
      let bucket: string | null = null;
      let bestPos = -1;
      for (const rid of m.roles) {
        const role = guild.roles[rid];
        if (role?.hoist && role.position > bestPos) {
          bucket = rid;
          bestPos = role.position;
        }
      }
      if (bucket && hoisted.some((h) => h.id === bucket)) {
        if (status !== "offline") {
          if (!buckets.has(bucket)) buckets.set(bucket, []);
          buckets.get(bucket)!.push(m);
        }
        // offline members go to Offline regardless of hoist role (Discord behavior)
        if (status === "offline") unassigned.push(m);
      } else {
        unassigned.push(m);
      }
    }

    const groups: { id: string; label: string; members: APIGuildMember[]; offline: boolean }[] = [];
    for (const role of hoisted) {
      const list = (buckets.get(role.id) ?? []).sort((a, b) =>
        (a.nick ?? a.user?.username ?? "").localeCompare(b.nick ?? b.user?.username ?? "")
      );
      if (list.length)
        groups.push({ id: role.id, label: `${role.name} — ${list.length}`, members: list, offline: false });
    }
    const onlineUnassigned = unassigned.filter(
      (m) => m.user && memberStatus(guild, m.user.id) !== "offline"
    );
    const offlineUnassigned = unassigned.filter(
      (m) => !m.user || memberStatus(guild, m.user.id) === "offline"
    );
    if (onlineUnassigned.length)
      groups.push({
        id: "online",
        label: `Online — ${onlineCount}`,
        members: onlineUnassigned.sort((a, b) =>
          (a.nick ?? a.user?.username ?? "").localeCompare(b.nick ?? b.user?.username ?? "")
        ),
        offline: false,
      });
    if (offlineUnassigned.length)
      groups.push({
        id: "offline",
        label: `Offline — ${offlineCount}`,
        members: offlineUnassigned.sort((a, b) =>
          (a.nick ?? a.user?.username ?? "").localeCompare(b.nick ?? b.user?.username ?? "")
        ),
        offline: true,
      });

    return { groups, online: onlineCount, offline: offlineCount };
  }, [guild]);

  return (
    <nav className="membersWrap_c8ffbb" aria-label="Member list" style={{ flexShrink: 0, width: "var(--custom-member-list-width, 240px)", borderInlineStart: "1px solid var(--border-subtle)" }}>
      <div
        className="members_c8ffbb scroller__99f8c scrollerBase__99f8c thin__99f8c"
        style={{ overflowY: "auto", height: "100%", width: "100%", padding: 0 }}
      >
        {groups.map((g) => {
          const key = `ml:${guild.raw.id}:${g.id}`;
          const isCollapsed = collapsed[key] ?? false;
          return (
            <div key={g.id}>
              <button
                onClick={() =>
                  useStore.setState((s) => {
                    const c = { ...s.collapsed, [key]: !isCollapsed };
                    localStorage.setItem("dbc_collapsed", JSON.stringify(c));
                    return { collapsed: c };
                  })
                }
                className="membersGroup_c8ffbb"
                style={{
                  display: "flex",
                  width: "100%",
                  textAlign: "left",
                  alignItems: "center",
                  cursor: "pointer",
                  background: "none",
                  border: "none",
                  paddingBlock: 20,
                  paddingInline: "16px 8px",
                  fontSize: 12,
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: ".02em",
                  color: "var(--interactive-muted)",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--interactive-hover)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--interactive-muted)")}
              >
                <span className="truncate">{g.label}</span>
              </button>
              {!isCollapsed &&
                g.members.map((m) => (
                  <MemberRow key={m.user?.id ?? Math.random()} member={m} guild={guild} status={m.user ? memberStatus(guild, m.user.id) : "offline"} />
                ))}
            </div>
          );
        })}
      </div>
    </nav>
  );
}
