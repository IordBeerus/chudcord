"use client";

// User settings — full-screen Discord settings overlay

import React from "react";
import { X, CircleCheck, Signal } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/discord/store";
import { DiscordAvatar, BotTag, DiscordLogo } from "./common";
import { displayNameOf } from "@/lib/discord/utils";
import { gateway } from "@/lib/discord/gateway";

type Section = "My Account" | "Appearance" | "Voice & Video" | "Advanced";
export type { Section };

export function SettingsModal() {
  const open = useStore((s) => s.settingsOpen);
  const section = useStore((s) => s.settingsSection);
  const openSettings = useStore((s) => s.openSettings);
  const closeSettings = useStore((s) => s.closeSettings);
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const user = useStore((s) => s.user);
  const latency = useStore((s) => s.latency);
  const conn = useStore((s) => s.conn);
  const logout = useStore((s) => s.logout);
  const token = useStore((s) => s.token);
  const pushToast = useStore((s) => s.pushToast);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeSettings();
    };
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, closeSettings]);

  if (!open || !user) return null;

  const sections: { group: string; items: Section[] }[] = [
    { group: "User Settings", items: ["My Account", "Appearance", "Voice & Video", "Advanced"] },
  ];

  const masked = token ? `${token.slice(0, 12)}${"•".repeat(24)}` : "";

  return (
    <div className="fixed inset-0 z-[240] flex bg-dc-chat" role="dialog" aria-label="User Settings">
      {/* sidebar */}
      <nav className="flex w-[232px] shrink-0 flex-col overflow-y-auto bg-dc-sidebar px-3 py-14 dc-scroll dc-scroll-thin">
        {sections.map((g) => (
          <div key={g.group} className="mb-4">
            <div className="px-2 pb-1.5 text-xs font-bold uppercase tracking-wide text-dc-muted">{g.group}</div>
            {g.items.map((item) => (
              <button
                key={item}
                onClick={() => openSettings(item)}
                className={cn(
                  "mb-0.5 block w-full rounded px-2.5 py-1.5 text-left text-[15px] font-medium transition",
                  section === item
                    ? "bg-dc-interactive/20 text-dc-header"
                    : "text-dc-muted hover:bg-dc-hover hover:text-dc-text"
                )}
              >
                {item}
              </button>
            ))}
          </div>
        ))}
        <button
          onClick={logout}
          className="mt-2 block w-full rounded px-2.5 py-1.5 text-left text-[15px] font-medium text-[#f23f43] transition hover:bg-[#f23f43] hover:text-white"
        >
          Log Out
        </button>
        <div className="mt-auto px-2 pb-2 pt-4 text-[11px] leading-relaxed text-dc-muted">
          <DiscordLogo className="mb-1 h-4 w-6 opacity-60" />
          Discord Bot Client (web) — unofficial, inspired by aiko-chan-ai/DiscordBotClient.
        </div>
      </nav>

      {/* content */}
      <div className="relative flex-1 overflow-y-auto dc-scroll">
        <div className="mx-auto max-w-[740px] px-10 py-14">
          {section === "My Account" && (
            <>
              <h1 className="mb-5 text-xl font-semibold text-dc-header">My Account</h1>
              <div className="overflow-hidden rounded-lg bg-dc-sidebar">
                <div className="h-[100px] bg-dc-blurple" />
                <div className="relative px-4 pb-4">
                  <div className="absolute -top-10 rounded-full border-[6px] border-dc-sidebar bg-dc-sidebar">
                    <DiscordAvatar user={user} size={80} />
                  </div>
                  <div className="flex items-end justify-between pt-14">
                    <div>
                      <div className="text-xl font-bold text-dc-header">
                        {displayNameOf(user)}
                        {user.bot && <BotTag />}
                      </div>
                      <div className="text-sm text-dc-muted">
                        {displayNameOf(user)}
                        {user.discriminator !== "0" && <span className="text-dc-interactive">#{user.discriminator}</span>}
                      </div>
                    </div>
                    <button
                      onClick={() => pushToast("Bot profiles are managed in the Developer Portal.")}
                      className="rounded bg-dc-blurple px-4 py-1.5 text-sm font-medium text-white transition hover:bg-dc-blurple-hover"
                    >
                      Edit User Profile
                    </button>
                  </div>
                  <div className="mt-4 rounded-lg bg-black/20 p-3.5">
                    <div className="text-xs font-bold uppercase tracking-wide text-dc-muted">About Me</div>
                    <p className="mt-1 text-sm text-dc-text">
                      I&apos;m a bot, viewed through the Discord Bot Client (web). Beep boop.
                    </p>
                    <div className="mt-4 text-xs font-bold uppercase tracking-wide text-dc-muted">Discord Member Since</div>
                    <p className="mt-1 text-sm text-dc-text">
                      {new Date(Number(BigInt(user.id) >> 22n) + 1420070400000).toLocaleDateString(undefined, {
                        dateStyle: "long",
                      })}
                    </p>
                    <div className="mt-4 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wide text-dc-muted">User ID</div>
                        <p className="mt-1 text-sm text-dc-text">{user.id}</p>
                      </div>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(user.id).then(() => {
                            setCopied(true);
                            setTimeout(() => setCopied(false), 1500);
                          });
                        }}
                        className="rounded bg-dc-btn-secondary px-3 py-1.5 text-xs font-medium text-dc-btn-secondary-text transition hover:opacity-90"
                      >
                        {copied ? "Copied!" : "Copy ID"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-6">
                <button
                  onClick={logout}
                  className="rounded bg-dc-danger px-4 py-2 text-sm font-medium text-white transition hover:opacity-90"
                >
                  Log Out
                </button>
              </div>
            </>
          )}

          {section === "Appearance" && (
            <>
              <h1 className="mb-5 text-xl font-semibold text-dc-header">Appearance</h1>
              <div className="mb-1.5 text-sm font-bold uppercase tracking-wide text-dc-muted">Theme</div>
              <div className="flex gap-4">
                {(
                  [
                    ["dark", "DARK", ["#1e1f22", "#2b2d31", "#313338"]],
                    ["light", "LIGHT", ["#e3e5e8", "#f2f3f5", "#ffffff"]],
                  ] as ["dark" | "light", string, string[]][]
                ).map(([key, label, colors]) => (
                  <button
                    key={key}
                    onClick={() => setTheme(key)}
                    className={cn(
                      "flex-1 rounded-lg p-3 text-center transition",
                      theme === key ? "bg-dc-blurple/20 ring-2 ring-dc-blurple" : "bg-dc-sidebar hover:bg-dc-hover"
                    )}
                    aria-pressed={theme === key}
                  >
                    <div className="mb-3 flex h-[72px] overflow-hidden rounded-md">
                      <div className="flex h-full w-1/4 items-center justify-center" style={{ background: colors[0] }}>
                        <DiscordLogo className="h-5 w-5 text-white/70" />
                      </div>
                      <div className="h-full w-1/4" style={{ background: colors[1] }} />
                      <div className="h-full flex-1" style={{ background: colors[2] }} />
                    </div>
                    <div className="flex items-center justify-center gap-2 text-sm font-semibold text-dc-header">
                      {label}
                      {theme === key && <CircleCheck className="h-4 w-4 text-dc-blurple" />}
                    </div>
                  </button>
                ))}
              </div>
              <p className="mt-4 text-xs text-dc-muted">Theme preference is stored on this device.</p>
            </>
          )}

          {section === "Voice & Video" && (
            <>
              <h1 className="mb-5 text-xl font-semibold text-dc-header">Voice &amp; Video</h1>
              <div className="rounded-lg bg-dc-sidebar p-6 text-center">
                <p className="text-sm font-semibold text-dc-header">Voice isn&apos;t available for bots</p>
                <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-dc-muted">
                  The Discord API doesn&apos;t transmit voice audio through bot accounts. You can still see who&apos;s
                  connected in voice channels from the sidebar.
                </p>
              </div>
            </>
          )}

          {section === "Advanced" && (
            <>
              <h1 className="mb-5 text-xl font-semibold text-dc-header">Advanced</h1>
              <div className="space-y-3">
                <div className="rounded-lg bg-dc-sidebar p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-dc-header">Gateway Connection</span>
                    <span className="flex items-center gap-2 text-sm text-dc-muted">
                      <Signal className={cn("h-4 w-4", conn === "ready" ? "text-dc-green" : "text-dc-yellow")} />
                      {conn}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-dc-muted">
                    Discord gateway via server relay (wss://gateway.discord.gg) · Heartbeat latency:{" "}
                    <strong className="text-dc-text">
                      {conn === "ready" ? `${Math.max(latency, 0)} ms` : "—"}
                    </strong>
                  </p>
                </div>
                <div className="rounded-lg bg-dc-sidebar p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-dc-header">Token</span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(token ?? "").then(() => pushToast("Token copied", "success"));
                      }}
                      className="rounded bg-dc-btn-secondary px-3 py-1.5 text-xs font-medium text-dc-btn-secondary-text transition hover:opacity-90"
                    >
                      Copy
                    </button>
                  </div>
                  <p className="mt-1 break-all font-mono text-xs text-dc-muted">{masked}</p>
                  <p className="mt-2 text-xs leading-relaxed text-dc-muted">
                    Stored only in this browser (localStorage). Requests are proxied server-side to
                    discord.com/api/v10 and never logged.
                  </p>
                </div>
                <div className="rounded-lg bg-dc-sidebar p-4">
                  <div className="text-sm font-semibold text-dc-header">Session</div>
                  <p className="mt-1 break-all font-mono text-xs text-dc-muted">
                    {gateway.getSessionId() ?? "no session"}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* close */}
      <button
        onClick={closeSettings}
        aria-label="Close Settings"
        className="group absolute right-8 top-14 flex flex-col items-center gap-1 text-dc-interactive hover:text-dc-interactive-hover"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-current">
          <X className="h-5 w-5" />
        </span>
        <span className="text-xs font-semibold opacity-0 transition group-hover:opacity-100">ESC</span>
      </button>
    </div>
  );
}
