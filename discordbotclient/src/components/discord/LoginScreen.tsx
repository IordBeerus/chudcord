"use client";

// Login screen — Discord-style welcome card with bot token auth

import React from "react";
import { Eye, EyeOff, ExternalLink, Play, ShieldAlert } from "lucide-react";
import { DiscordLogo, Spinner } from "./common";
import { useStore } from "@/lib/discord/store";

export function LoginScreen() {
  const login = useStore((s) => s.login);
  const storeError = useStore((s) => s.connError);
  const [token, setToken] = React.useState("");
  const [remember, setRemember] = React.useState(true);
  const [show, setShow] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const displayError = error ?? storeError;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await login(token.trim(), remember);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed — check your token and try again.");
      setBusy(false);
    }
  };

  return (
    <div
      className="flex h-screen w-full items-center justify-center overflow-y-auto p-4"
      style={{
        background:
          "radial-gradient(ellipse at top left, #7289da 0%, #5865f2 35%, #404eed 100%)",
      }}
    >
      <div className="w-full max-w-[480px] rounded-md bg-[#313338] p-8 shadow-xl dc-fade-up">
        <form onSubmit={submit} className="flex flex-col items-center text-center">
          <DiscordLogo className="h-[38px] w-[62px] text-white" />
          <h1 className="mt-6 text-2xl font-bold text-white">Welcome back!</h1>
          <p className="mt-1 text-base text-[#b5bac1]">
            Logging in with a <strong>bot token</strong> — see Discord through your bot&apos;s eyes.
          </p>

          <div className="mt-6 w-full text-left">
            <label htmlFor="token" className="mb-2 block text-xs font-bold uppercase tracking-wide text-[#b5bac1]">
              Bot Token <span className="text-[#f23f43]">*</span>
            </label>
            <div className="relative">
              <input
                id="token"
                type={show ? "text" : "password"}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="MTA4NzY1NDMyMTA5ODc2NTQzNA.GxYz..."
                autoFocus
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-[3px] border border-black/30 bg-[#1e1f22] px-3 py-2.5 pr-10 text-base text-[#dbdee1] outline-none transition placeholder:text-[#5c5e66] focus:border-[#00a8fc]"
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#b5bac1] hover:text-white"
                aria-label={show ? "Hide token" : "Show token"}
              >
                {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>

            <label className="mt-3 flex cursor-pointer select-none items-center gap-2 text-sm text-[#dbdee1]">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-4 w-4 rounded accent-[#5865f2]"
              />
              Remember token on this device
            </label>
          </div>

          {displayError && (
            <div className="mt-4 w-full rounded bg-[#f23f43]/10 px-3 py-2 text-sm font-medium text-[#f23f43]">
              {displayError}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !token.trim()}
            className="mt-5 flex h-11 w-full items-center justify-center rounded-[3px] bg-[#5865f2] text-base font-medium text-white transition hover:bg-[#4752c4] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? <Spinner size={20} /> : "Log In"}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await login("demo", false);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Demo failed to start.");
                setBusy(false);
              }
            }}
            className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-[3px] border border-[#4e5058] text-sm font-medium text-[#dbdee1] transition hover:bg-[#4e5058]/40 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            Explore with the demo bot
          </button>

          <div className="mt-4 flex w-full items-start gap-2 rounded bg-[#2b2d31] p-3 text-left text-xs leading-relaxed text-[#949ba4]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#f0b232]" />
            <span>
              Your token is only sent to Discord through this app&apos;s server proxy — never stored server-side.
              Privileged intents are detected automatically: without <strong>Presence</strong>, <strong>Server
              Members</strong> or <strong>Message Content</strong> intent the client still works, but presences, the
              member list and message contents may be limited. Enable them in the{" "}
              <a
                href="https://discord.com/developers/applications"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 text-[#00a8fc] hover:underline"
              >
                Developer Portal <ExternalLink className="h-3 w-3" />
              </a>
              .
            </span>
          </div>

          <p className="mt-4 text-xs text-[#6d6f78]">
            Inspired by aiko-chan-ai/DiscordBotClient · Not affiliated with Discord
          </p>
        </form>
      </div>
    </div>
  );
}
