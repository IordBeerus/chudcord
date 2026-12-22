"use client";

// Server rail (far-left 72px column) — DOM uses Discord's production guild-rail
// module classes, verified rule-by-rule against public/discord.css (the
// stylesheet this app loads) and /tmp/dcss/discord-full.css:
//   nav.guilds__5e434 > .wrapper_ef3116 > .tree_ef3116 (role=tree)
//     > .scroller_ef3116 (top: DM home + guilds) / .scroller_ef3116 (bottom:
//     add/explore/download) — rows touch (listItem margin:0, no gap rules);
//     the 8px visual rhythm comes from the 48px blob padding around the 40px
//     avatar (--guildbar-folder-size vs --guildbar-avatar-size).
// Row: .listItem__650eb (flex justify-center, position:relative — the pill
//   anchor) > .wrapper__58105.overlay__58105 (absolute, inset-inline-start:0,
//   top:0, 8px wide, overflow:hidden) > .item__58105 (white bar, 8px; states
//   visible__/hovered__(20px)/selected__(40px); .full-motion enables the
//   height/opacity/transform transition) + content:
//   - DM home: .tutorialContainer__650eb[data-guilds-bar-home] >
//     .blobContainer_e5445c (48px, sized inline like the real client — the
//     module has no base size/radius rules) > button.wrapper__6e9f8 >
//     .childWrapper__6e9f8.childWrapperNoHoverBg__6e9f8.childWrapperHoverScale__6e9f8
//     (40px circle; hover/selected → --background-brand + scale 1.1) >
//     svg.homeIcon__1f388 (20×28)
//   - guild: .blobContainer_e5445c (48px inline) > button.wrapper__6e9f8 >
//     img.icon__6e9f8 | .childWrapper__6e9f8 > span.acronym__6e9f8; mention
//     badge .lowerBadge_cc5dd2 > .numberBadge__463b7.textBadge__463b7
//   - bottom buttons: button.circleIconButton__5bc7e (40px, --background-mod-
//     subtle → brand on hover) > svg.circleIcon__5bc7e (20px)
//   - separators: .guildSeparator__252b6 (32×1px) centered by wrapping it in
//     its own .listItem__650eb (the module's justify-content:center — Discord
//     ships no margin/centering on the separator itself)
// Hash notes (every rule checked in the stylesheet): this build's rail
// row/indicator module is listItem__650eb + wrapper/item__58105 — the
// listItem_bb27fe (a bordered FAQ card) and pill_c582b4 (an inline chip)
// basenames are unrelated modules, and the classic rail hashes
// (listItem_c96c45 / pill_e1cd5c / modeSelected) do not exist here.
// `refresh-fast-follow-avatars` on the nav is the real density flag that
// redefines --custom-guild-list-padding:min(var(--space-md),var(--space-16));
// under the app's density-cozy root (--space-md:20px) that resolves to 16px,
// so --custom-guild-list-width = 40px avatar + 2×16 = exactly 72px (without
// the flag cozy would give 80px). Nav height = 100vh minus the title-bar row
// (--custom-app-top-bar-height) — the real client stretches the nav over the
// titleBarEnd→end grid rows of .sidebar__5e434; we pin the same calc so the
// bottom section is never clipped.

import React from "react";
import { Compass, Plus, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/discord/store";
import { Tooltip, DiscordLogo } from "./common";
import { InviteModal } from "./InviteModal";
import type { APIGuild } from "@/lib/discord/types";
import { guildAccentColor, guildAcronym, guildIconUrl } from "@/lib/discord/utils";

// One rail row: the left-edge indicator (white bar — 8px unread, 20px hovered,
// 40px selected; all geometry comes from the .item__58105 state classes in
// discord.css) + the centered blob. .listItem__650eb itself supplies
// position:relative (indicator anchor) and justify-content:center.
function RailRow({
  selected,
  visible,
  children,
}: {
  selected?: boolean;
  visible?: boolean;
  children: React.ReactNode | ((hovered: boolean) => React.ReactNode);
}) {
  // Discord toggles the hovered__58105 indicator state from JS on row hover.
  const [hovered, setHovered] = React.useState(false);
  return (
    <div
      role="listitem"
      className="listItem__650eb"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div aria-hidden="true" className="wrapper__58105 overlay__58105">
        <span
          className={cn(
            "item__58105",
            visible && "visible__58105",
            hovered && "hovered__58105",
            selected && "selected__58105"
          )}
        />
      </div>
      {typeof children === "function" ? children(hovered) : children}
    </div>
  );
}

export function GuildRail() {
  const guildOrder = useStore((s) => s.guildOrder);
  const guilds = useStore((s) => s.guilds);
  const selectedGuildId = useStore((s) => s.selectedGuildId);
  const selectGuild = useStore((s) => s.selectGuild);
  const mentionCounts = useStore((s) => s.mentionCounts);
  const pushToast = useStore((s) => s.pushToast);
  const [inviteOpen, setInviteOpen] = React.useState(false);

  const guildMentions = React.useMemo(() => {
    const totals: Record<string, number> = {};
    for (const [cid, count] of Object.entries(mentionCounts)) {
      for (const g of Object.values(guilds)) {
        if (g.channels[cid]) {
          totals[g.raw.id] = (totals[g.raw.id] ?? 0) + count;
        }
      }
    }
    return totals;
  }, [mentionCounts, guilds]);

  return (
    // refresh-fast-follow-avatars: Discord's density flag — redefines
    // --custom-guild-list-padding to min(--space-md,--space-16)=16px under the
    // app's density-cozy root, so --custom-guild-list-width resolves to exactly
    // 72px (40px avatar + 2×16). full-motion: real app-root flag; powers the
    // indicator's grow transition. Height: the real nav stretches across the
    // sidebar grid's titleBarEnd→end rows (viewport minus the 32px title bar);
    // pinned via the same var so tree_ef3116's space-between pins add/explore
    // to the rail's bottom without clipping.
    <nav
      aria-label="Servers sidebar"
      className="guilds__5e434 refresh-fast-follow-avatars full-motion"
      style={{ width: "var(--custom-guild-list-width, 72px)", flexShrink: 0, minHeight: 0 }}
    >
      {/* h-full glue: the real wrapper is a stretched grid item; here it must fill the nav for tree_ef3116's height:100% to resolve */}
      <div className="wrapper_ef3116" style={{ height: "100%" }}>
        <div className="tree_ef3116" role="tree">
          {/* ─── Top: DM home + guild list ─── */}
          {/* Rows touch (listItem margin:0); the 48px blob around each 40px
              avatar supplies the 8px visual rhythm — no flex gap, like the
              real client. managedReactiveScroller gives overflow-y:scroll,
              scrollerBase flex:1 1 auto, thin__99f8c the 8px thin scrollbar. */}
          <div className="scroller_ef3116 managedReactiveScroller__99f8c scrollerBase__99f8c thin__99f8c">
            {/* DM home */}
            <RailRow selected={selectedGuildId === "@me"} visible={selectedGuildId === "@me"}>
              <Tooltip label="Direct Messages" side="right">
                <div className="tutorialContainer__650eb" data-guilds-bar-home="">
                  {/* Blob container sized inline exactly like the real client
                      (this build's chunk has no base .blobContainer_e5445c rule) */}
                  <div
                    className="blobContainer_e5445c flex items-center justify-center"
                    style={{
                      width: "var(--guildbar-folder-size)",
                      height: "var(--guildbar-folder-size)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => selectGuild("@me")}
                      aria-label="Direct Messages"
                      className={cn("wrapper__6e9f8", selectedGuildId === "@me" && "selected__6e9f8")}
                    >
                      <div className="childWrapper__6e9f8 childWrapperNoHoverBg__6e9f8 childWrapperHoverScale__6e9f8 rounded-full">
                        <DiscordLogo className="homeIcon__1f388" />
                      </div>
                    </button>
                  </div>
                </div>
              </Tooltip>
            </RailRow>

            {/* Separator centered by its own listItem row (the module's
                justify-content:center — Discord ships no centering margin) */}
            <div aria-hidden="true" className="listItem__650eb">
              <div className="guildSeparator__252b6" />
            </div>

            {/* Guilds */}
            {guildOrder.map((gid) => {
              const g = guilds[gid];
              if (!g || !g.raw?.name) return null; // skeleton guild (unavailable) — skip
              const guild = g.raw as APIGuild;
              const active = selectedGuildId === gid;
              const mentions = guildMentions[gid] ?? 0;
              const iconUrl = guildIconUrl(guild, 80);
              return (
                <RailRow key={gid} selected={active} visible={active || mentions > 0}>
                  {(hovered) => (
                    <Tooltip label={guild.name} side="right">
                      {/* Blob container is sized inline exactly like the real client
                          (this build's chunk has no base .blobContainer_e5445c rule) */}
                      <div
                        className="blobContainer_e5445c flex items-center justify-center"
                        style={{
                          width: "var(--guildbar-folder-size)",
                          height: "var(--guildbar-folder-size)",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => selectGuild(gid)}
                          aria-label={guild.name}
                          className="wrapper__6e9f8"
                        >
                          {iconUrl ? (
                            <img
                              src={iconUrl}
                              alt=""
                              loading="lazy"
                              draggable={false}
                              className={cn(
                                "icon__6e9f8 transition-[border-radius] duration-150 ease-out",
                                active || hovered ? "rounded-2xl" : "rounded-full"
                              )}
                            />
                          ) : (
                            <div
                              className={cn(
                                "childWrapper__6e9f8 transition-[border-radius] duration-150 ease-out",
                                active || hovered ? "rounded-2xl" : "rounded-full"
                              )}
                              style={{ backgroundColor: guildAccentColor(guild.id) }}
                            >
                              <span className="acronym__6e9f8" style={{ fontSize: 16 }}>
                                {guildAcronym(guild.name)}
                              </span>
                            </div>
                          )}
                        </button>
                        {/* Mention badge (bottom-right of the blob) */}
                        {mentions > 0 && (
                          <div className="lowerBadge_cc5dd2">
                            <div
                              className="numberBadge__463b7 textBadge__463b7 text-xs/semibold__463b7"
                              style={{
                                backgroundColor: "var(--background-feedback-notification)",
                                color: "var(--white)",
                                minWidth: 16,
                                height: 16,
                              }}
                            >
                              {mentions > 99 ? "99+" : mentions}
                            </div>
                          </div>
                        )}
                      </div>
                    </Tooltip>
                  )}
                </RailRow>
              );
            })}

            <div aria-hidden="true" className="listItem__650eb">
              <div className="guildSeparator__252b6" />
            </div>
          </div>

          {/* ─── Bottom: add server / explore / download ─── */}
          <div className="scroller_ef3116">
            <RailRow>
              <Tooltip label="Add a Server" side="right">
                <button
                  type="button"
                  onClick={() => setInviteOpen(true)}
                  aria-label="Add a Server"
                  className="circleIconButton__5bc7e rounded-full"
                >
                  <Plus className="circleIcon__5bc7e" strokeWidth={2.5} />
                </button>
              </Tooltip>
            </RailRow>

            {/* Explore (decorative for bots) */}
            <RailRow>
              <Tooltip label="Explore Discoverable Servers" side="right">
                <button
                  type="button"
                  onClick={() => pushToast("Server Discovery isn't available for bots.")}
                  aria-label="Explore Discoverable Servers"
                  className="circleIconButton__5bc7e rounded-full"
                >
                  <Compass className="circleIcon__5bc7e" strokeWidth={2.5} />
                </button>
              </Tooltip>
            </RailRow>

            <RailRow>
              <div aria-hidden="true" className="circleIconButton_a2be55 rounded-full">
                <Users className="h-4 w-4" style={{ color: "var(--text-muted)" }} />
              </div>
            </RailRow>
          </div>
        </div>
      </div>

      <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </nav>
  );
}
