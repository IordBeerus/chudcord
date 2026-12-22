"use client";

// Toasts pinned bottom-left — Discord notification style (surface-high + border)

import React from "react";
import { useStore } from "@/lib/discord/store";
import { cn } from "@/lib/utils";
import { CircleCheck, CircleX, Info } from "lucide-react";

const ICONS = {
  info: Info,
  error: CircleX,
  success: CircleCheck,
} as const;

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismissToast);

  if (!toasts.length) return null;
  return (
    <div className="pointer-events-none fixed bottom-4 left-4 z-[3000] flex flex-col gap-2">
      {toasts.map((t) => {
        const Icon = ICONS[t.kind];
        return (
          <button
            key={t.id}
            onClick={() => dismiss(t.id)}
            className="pointer-events-auto flex max-w-md items-start gap-2.5"
            style={{
              borderRadius: 8,
              background: "var(--background-surface-high)",
              border: "1px solid var(--border-subtle)",
              boxShadow: "var(--shadow-elevation-high)",
              padding: "12px 16px",
              textAlign: "left",
              fontSize: 14,
              cursor: "pointer",
              color: t.kind === "error" ? "var(--text-danger)" : "var(--text-default)",
            }}
          >
            <Icon
              className={cn("mt-0.5 h-4 w-4 shrink-0")}
              style={{ color: t.kind === "info" ? "var(--interactive-normal)" : undefined }}
            />
            <span>{t.message}</span>
          </button>
        );
      })}
    </div>
  );
}
