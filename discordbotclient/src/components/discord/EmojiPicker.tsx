"use client";

// Emoji picker: guild emojis + unicode categories, Discord-style popover

import React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Search, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { EMOJI_CATEGORIES } from "@/lib/discord/constants";
import { emojiUrl } from "@/lib/discord/utils";
import { useStore } from "@/lib/discord/store";
import type { APIEmoji } from "@/lib/discord/types";
import { Tooltip } from "./common";

export interface EmojiPick {
  unicode?: string;
  custom?: APIEmoji;
  key: string; // "name:id" for custom, raw emoji for unicode
}

export function EmojiPicker({
  open,
  onOpenChange,
  onPick,
  children,
  align = "center",
  side = "top",
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onPick: (pick: EmojiPick) => void;
  children: React.ReactNode;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom";
}) {
  const guildId = useStore((s) => s.selectedGuildId);
  const guild = useStore((s) => (guildId && guildId !== "@me" ? s.guilds[guildId] : undefined));
  const [cat, setCat] = React.useState(0);
  const [query, setQuery] = React.useState("");
  const [frequent, setFrequent] = React.useState<string[]>([]);
  const gridRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    try {
      setFrequent(JSON.parse(localStorage.getItem("dbc_frequent_emoji") ?? "[]"));
    } catch {
      /* ignore */
    }
  }, [open]);

  const remember = (key: string) => {
    const next = [key, ...frequent.filter((f) => f !== key)].slice(0, 24);
    setFrequent(next);
    localStorage.setItem("dbc_frequent_emoji", JSON.stringify(next));
  };

  const q = query.toLowerCase().trim();
  const guildEmojis = (guild?.emojis ?? []).filter((e) => e.name && !q) || [];

  const categories = React.useMemo(() => {
    if (!q) return EMOJI_CATEGORIES;
    return EMOJI_CATEGORIES.map((c) => ({
      ...c,
      emojis: c.emojis.filter((e) => e.name.includes(q)),
    })).filter((c) => c.emojis.length);
  }, [q]);

  const activeCat = categories[Math.min(cat, Math.max(0, categories.length - 1))];

  const pickUnicode = (name: string, emoji: string) => {
    remember(emoji);
    onPick({ unicode: emoji, key: emoji });
  };

  const renderGrid = (items: { name: string; emoji: string }[], prefix = "") => (
    <div className="grid grid-cols-9 gap-0.5 px-2">
      {items.map((it) => (
        <Tooltip key={prefix + it.name} label={`:${it.name}:`}>
          <button
            onClick={() => pickUnicode(it.name, it.emoji)}
            className="flex h-8 w-8 items-center justify-center rounded text-[22px] leading-none transition hover:bg-dc-hover"
          >
            {it.emoji}
          </button>
        </Tooltip>
      ))}
    </div>
  );

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <PopoverPrimitive.Trigger asChild>{children}</PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          side={side}
          align={align}
          sideOffset={8}
          className="z-[250] flex h-[360px] w-[340px] flex-col overflow-hidden rounded-lg bg-dc-menu shadow-2xl outline-none dc-fade-up"
          style={{ border: "1px solid rgba(255,255,255,0.06)" }}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <div className="flex items-center gap-2 p-3 pb-2">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-dc-muted" />
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setCat(0);
                }}
                placeholder="Search emoji"
                className="w-full rounded bg-dc-input py-1.5 pl-8 pr-2 text-sm text-dc-text outline-none placeholder:text-dc-muted"
              />
            </div>
          </div>

          <div ref={gridRef} className="flex-1 overflow-y-auto dc-scroll pb-2">
            {!q && (
              <div className="mb-1 px-3 pb-1 pt-1 text-xs font-semibold uppercase tracking-wide text-dc-muted">
                Frequently Used
              </div>
            )}
            {!q && (frequent.length > 0
              ? renderGrid(frequent.map((f) => ({ name: f.length <= 2 ? f : f, emoji: f })), "freq-")
              : renderGrid([{ name: "smile", emoji: "🙂" }, { name: "thumbsup", emoji: "👍" }, { name: "fire", emoji: "🔥" }], "freq-d-"))}

            {!q && guildEmojis.length > 0 && (
              <>
                <div className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-dc-muted">
                  {guild?.raw.name ?? "Server"} Emojis
                </div>
                <div className="grid grid-cols-9 gap-0.5 px-2">
                  {guildEmojis.map((e) => (
                    <Tooltip key={e.id} label={`:${e.name}:`}>
                      <button
                        onClick={() => {
                          remember(e.name ?? "");
                          onPick({ custom: e, key: `${e.name}:${e.id}` });
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded transition hover:bg-dc-hover"
                      >
                        { }
                        <img src={emojiUrl(e as APIEmoji, 32) ?? ""} alt={e.name ?? ""} className="h-6 w-6" loading="lazy" />
                      </button>
                    </Tooltip>
                  ))}
                </div>
              </>
            )}

            {q && categories.length === 0 && (
              <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                <Search className="h-8 w-8 text-dc-muted" />
                <p className="text-sm text-dc-muted">No emoji matches &quot;{query}&quot;</p>
              </div>
            )}

            {activeCat && (
              <>
                <div className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-dc-muted">
                  {activeCat.label}
                </div>
                {renderGrid(activeCat.emojis)}
              </>
            )}
          </div>

          {!q && (
            <div className="flex items-center gap-0.5 border-t border-white/5 px-2 py-1.5">
              <Clock className="mr-1 h-4 w-4 text-dc-muted" />
              {EMOJI_CATEGORIES.map((c, i) => (
                <Tooltip key={c.label} label={c.label}>
                  <button
                    onClick={() => {
                      setCat(i);
                      gridRef.current?.scrollTo({ top: 0 });
                    }}
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded text-lg leading-none transition",
                      Math.min(cat, categories.length - 1) === i ? "bg-dc-hover" : "hover:bg-dc-hover"
                    )}
                  >
                    {c.icon}
                  </button>
                </Tooltip>
              ))}
            </div>
          )}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
