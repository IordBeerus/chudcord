"use client";

// Typing indicator strip under the composer area

import React from "react";
import { useStore } from "@/lib/discord/store";
import type { APIChannel } from "@/lib/discord/types";

export function TypingIndicator({ channel }: { channel: APIChannel }) {
  const typingMap = useStore((s) => s.typing[channel.id]);
  const [, force] = React.useReducer((x) => x + 1, 0);

  // prune expired entries every second
  React.useEffect(() => {
    const t = setInterval(force, 1000);
    return () => clearInterval(t);
  }, []);

  const now = Date.now();
  const users = Object.values(typingMap ?? {}).filter((u) => now - u.ts < 8000);
  if (!users.length) return <div className="h-6" />;

  let label: string;
  if (users.length === 1) label = `${users[0].name} is typing`;
  else if (users.length === 2) label = `${users[0].name} and ${users[1].name} are typing`;
  else if (users.length === 3) label = `${users[0].name}, ${users[1].name}, and ${users[2].name} are typing`;
  else label = "Several people are typing";

  return (
    <div className="typing_f75fb0" style={{ height: 24, alignItems: "center", gap: 8, paddingInline: 18, paddingBottom: 4 }} aria-live="polite">
      <span className="flex items-end gap-[3px]" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="dc-tdot h-[5px] w-[5px] rounded-full"
            style={{ animationDelay: `${i * 0.15}s`, background: "var(--interactive-muted)" }}
          />
        ))}
      </span>
      <span className="text-sm/normal__6ec1a truncate" style={{ color: "var(--text-muted)", fontSize: 13 }}>
        {label}…
      </span>
    </div>
  );
}
