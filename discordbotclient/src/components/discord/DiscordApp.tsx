"use client";

// Application root: boot flow, layout composition, global overlays.
// DOM mirrors the real Discord client shell exactly:
//   .appAsidePanelWrapper_a3002d > .app_a3002d > .layers__960e4 > .layer__960e4
//     > .base__5e434 (app grid) > .sidebar__5e434 (guilds + channels + panels)
//     > .page__5e434 (chat)

import React from "react";
import { useStore } from "@/lib/discord/store";
import { CloakScreen } from "./CloakScreen";
import { LoginScreen } from "./LoginScreen";
import { BootLoader } from "./BootLoader";
import { GuildRail } from "./GuildRail";
import { ChannelSidebar } from "./ChannelSidebar";
import { ChatArea } from "./ChatArea";
import { FriendsHome } from "./FriendsHome";
import { MemberList } from "./MemberList";
import { SettingsModal } from "./SettingsModal";
import { Toasts } from "./Toasts";

function EmptyChatMain() {
  return (
    <main className="page__5e434" style={{ flex: 1, minWidth: 0 }}>
      <div className="chat_f75fb0">
        <div className="chatContent_f75fb0" style={{ alignItems: "center", justifyContent: "center", gap: 8 }}>
          <h2 className="defaultColor__43313" style={{ fontSize: 20, fontWeight: 700 }}>
            No Text Channels
          </h2>
          <p className="secondaryHeader__43313" style={{ fontSize: 14, maxWidth: 360, textAlign: "center" }}>
            You don&apos;t have access to any text channels in this server, or none exist. Try another server or send
            your bot a DM.
          </p>
        </div>
      </div>
    </main>
  );
}

function usePlatformClass(): string {
  const [platform, setPlatform] = React.useState("platform-web");
  React.useEffect(() => {
    const ua = navigator.userAgent;
    if (ua.includes("Win")) setPlatform("platform-win");
    else if (ua.includes("Mac")) setPlatform("platform-osx");
    else if (ua.includes("Linux") || ua.includes("X11")) setPlatform("platform-linux");
  }, []);
  return platform;
}

export function DiscordApp() {
  const init = useStore((s) => s.init);
  const token = useStore((s) => s.token);
  const conn = useStore((s) => s.conn);
  const connError = useStore((s) => s.connError);
  const readyComplete = useStore((s) => s.readyComplete);
  const user = useStore((s) => s.user);
  const guilds = useStore((s) => s.guilds);
  const selectedGuildId = useStore((s) => s.selectedGuildId);
  const selectedChannelId = useStore((s) => s.selectedChannelId);
  const memberListOpen = useStore((s) => s.memberListOpen);
  const theme = useStore((s) => s.theme);
  const selectChannel = useStore((s) => s.selectChannel);
  const [mounted, setMounted] = React.useState(false);
  // Cloak: show the securly.com homepage replica for the first 2s after load.
  const [cloaked, setCloaked] = React.useState(true);
  const platform = usePlatformClass();

  React.useEffect(() => {
    const t = window.setTimeout(() => setCloaked(false), 2000);
    return () => window.clearTimeout(t);
  }, []);

  React.useEffect(() => {
    setMounted(true);
    init();
  }, [init]);

  // theme → html class so portals + body background match the app
  React.useEffect(() => {
    if (!mounted) return;
    const root = document.documentElement;
    root.classList.toggle("theme-dark", theme === "dark");
    root.classList.toggle("theme-light", theme === "light");
    root.classList.add("density-cozy");
  }, [theme, mounted]);

  // auto-open first viewable channel when a guild is selected
  React.useEffect(() => {
    if (!mounted || !selectedGuildId || selectedGuildId === "@me") return;
    if (selectedChannelId) return;
    const guild = guilds[selectedGuildId];
    if (!guild) return;
    const pick = Object.values(guild.channels)
      .filter((c) => c.type === 0)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))[0];
    if (pick) selectChannel(pick.id);
  }, [mounted, selectedGuildId, selectedChannelId, guilds, selectChannel]);

  let content: React.ReactNode;
  if (!mounted) {
    content = <div className="theme-dark" style={{ height: "100vh", width: "100%" }} />;
  } else if (!token) {
    content = (
      <>
        <LoginScreen />
        <Toasts />
      </>
    );
  } else if (!readyComplete || !user || conn === "error") {
    content = (
      <>
        <BootLoader
          error={conn === "error" ? connError : null}
          onRetry={() => {
            if (token) useStore.getState().login(token, true);
          }}
        />
        <Toasts />
      </>
    );
  } else {
    const guild = selectedGuildId && selectedGuildId !== "@me" ? guilds[selectedGuildId] : undefined;
    const channel = selectedChannelId
      ? guild?.channels[selectedChannelId] ??
        useStore.getState().privateChannels.find((c) => c.id === selectedChannelId)
      : undefined;

    content = (
    <div
      id="app-mount"
      className={`theme-${theme} ${platform} density-cozy`}
      style={{ height: "100vh", width: "100%", display: "flex" }}
    >
      <div className="appAsidePanelWrapper_a3002d" style={{ flex: 1 }}>
        <main className="app_a3002d" style={{ flex: 1, display: "flex", flexDirection: "column", position: "relative" }}>
          <div className="layers__960e4" style={{ flex: 1, height: "100%" }}>
            <div className="layer__960e4">
              <div className="base__5e434" style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "row" }}>
                <GuildRail />
                <ChannelSidebar />
                {channel ? (
                  <div className="page__5e434" style={{ flex: 1, minWidth: 0 }}>
                    <ChatArea channel={channel} guild={guild} />
                    {guild && memberListOpen && <MemberList guild={guild} />}
                  </div>
                ) : selectedGuildId === "@me" || !selectedGuildId ? (
                  <FriendsHome />
                ) : (
                  <EmptyChatMain />
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
      <SettingsModal />
      <Toasts />
    </div>
    );
  }

  return (
    <>
      {content}
      {cloaked && <CloakScreen />}
    </>
  );
}
