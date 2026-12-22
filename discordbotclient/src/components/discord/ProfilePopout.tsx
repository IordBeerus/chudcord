"use client";

// User profile popout card (Discord-style)

import React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { cn } from "@/lib/utils";
import type { APIUser, GuildState } from "@/lib/discord/types";
import { useStore } from "@/lib/discord/store";
import { DiscordAvatar, BotTag, type StatusKind } from "./common";
import { colorIntToHex, displayNameOf, fmtMemberSince, usernameOf } from "@/lib/discord/utils";
import { snowflakeToDate } from "@/lib/discord/utils";

export function ProfilePopout({
  user,
  member,
  guild,
  children,
  side = "right",
  align = "start",
}: {
  user: APIUser;
  member?: { nick?: string | null; roles: string[]; joined_at?: string | null };
  guild?: GuildState;
  children: React.ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
}) {
  const globalPresence = useStore((s) => s.globalPresence);
  const status = (globalPresence[user.id]?.status ?? (user.bot ? "online" : "offline")) as StatusKind;
  const bannerColor = colorIntToHex(user.accent_color) ?? (guild ? colorIntToHex(guild.roles[guild.raw.id]?.color) ?? "#5865f2" : "#5865f2");

  return (
    <PopoverPrimitive.Root>
      <PopoverPrimitive.Trigger asChild>{children}</PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          side={side}
          align={align}
          sideOffset={8}
          className="z-[250] w-[340px] overflow-hidden rounded-lg bg-dc-popout shadow-2xl outline-none dc-fade-up"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <div className="h-[60px]" style={{ background: bannerColor }} />
          <div className="relative px-4 pb-4">
            <div className="absolute -top-[38px] rounded-full bg-dc-popout p-1">
              <DiscordAvatar user={user} size={80} status={status} ringColor="var(--dc-popout)" />
            </div>
            <div className="h-10" />
            <div className="rounded-lg bg-black/20 p-3">
              <div className="text-xl font-bold leading-6 text-white">
                {member?.nick ?? displayNameOf(user)}
                {user.bot && <BotTag />}
              </div>
              <div className="mt-0.5 text-sm text-[#dbdee1]">
                {user.global_name ? usernameOf(user) : `${displayNameOf(user)}`}
                {user.discriminator !== "0" && <span className="text-[#b5bac1]">#{user.discriminator}</span>}
              </div>
              <div className="my-3 h-px bg-white/10" />
              {guild && (
                <>
                  <div className="text-xs font-bold uppercase tracking-wide text-[#b5bac1]">
                    {member?.joined_at ? "Member Since" : "Discord Member Since"}
                  </div>
                  <div className="mt-0.5 text-sm text-[#dbdee1]">
                    {fmtMemberSince(member?.joined_at ?? snowflakeToDate(user.id).toISOString())}
                  </div>
                </>
              )}
              {guild && member && member.roles.length > 1 && (
                <>
                  <div className="mt-3 text-xs font-bold uppercase tracking-wide text-[#b5bac1]">Roles</div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {member.roles
                      .filter((r) => r !== guild.raw.id)
                      .map((rid) => guild.roles[rid])
                      .filter(Boolean)
                      .sort((a, b) => b.position - a.position)
                      .slice(0, 12)
                      .map((role) => (
                        <span
                          key={role.id}
                          className={cn("flex items-center gap-1 rounded bg-white/5 px-1.5 py-0.5 text-xs text-[#dbdee1]")}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ background: colorIntToHex(role.color) ?? "#4e5058" }}
                          />
                          {role.name}
                        </span>
                      ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
