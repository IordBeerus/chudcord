"use client";

// Loading screen shown while the gateway connects & guilds sync — mirrors the
// client boot state (dark background, centered spinner).

import React from "react";
import { DiscordLogo } from "./common";
import { useStore } from "@/lib/discord/store";

const PHRASES = [
  "Starting up...",
  "Reticulating splines...",
  "Fetching the channels...",
  "Warming up the bots...",
  "Herding cats...",
  "Sharpening pencils...",
  "Counting members...",
  "Almost there...",
];

export function BootLoader({ error, onRetry }: { error?: string | null; onRetry?: () => void }) {
  const conn = useStore((s) => s.conn);
  const [idx, setIdx] = React.useState(0);

  React.useEffect(() => {
    const t = setInterval(() => setIdx((i) => (i + 1) % PHRASES.length), 1600);
    return () => clearInterval(t);
  }, []);

  const reconnecting = conn === "reconnecting" || conn === "resuming" || conn === "identifying";

  return (
    <div className="theme-dark" style={{ display: "flex", height: "100vh", width: "100%", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
      <DiscordLogo style={{ height: 64, width: 96, color: "var(--brand-500)" }} />
      {error ? (
        <div style={{ marginTop: 32, maxWidth: 448, display: "flex", flexDirection: "column", alignItems: "center", gap: 16, textAlign: "center" }}>
          <p className="defaultColor__43313" style={{ fontSize: 18, fontWeight: 600, color: "var(--text-danger)" }}>
            Connection failed
          </p>
          <p className="secondaryHeader__43313" style={{ fontSize: 14, lineHeight: "20px" }}>
            {error}
          </p>
          {onRetry && (
            <button
              onClick={onRetry}
              className="button__201d5 lookFilled__201d5 colorBrand__201d5 sizeMedium__201d5 grow__201d5"
            >
              <span className="contents__201d5">Try again</span>
            </button>
          )}
          <button
            onClick={() => {
              window.location.reload();
            }}
            className="colorLink__201d5"
            style={{ fontSize: 14, background: "none", border: "none", cursor: "pointer" }}
          >
            Log out
          </button>
        </div>
      ) : (
        <div style={{ marginTop: 32, display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
          <svg className="spinner__0f074" width="32" height="32" viewBox="0 0 36 36" style={{ animation: "spinner-rotate 1s steps(12) infinite" }}>
            <circle cx="18" cy="18" r="15" fill="none" stroke="var(--interactive-muted)" strokeWidth="3" />
            <path d="M 18 3 A 15 15 0 0 1 33 18" fill="none" stroke="var(--white)" strokeWidth="3" strokeLinecap="round" />
          </svg>
          <p className="secondaryHeader__43313" style={{ fontSize: 14 }}>
            {reconnecting ? "Reconnecting..." : PHRASES[idx]}
          </p>
        </div>
      )}
    </div>
  );
}
