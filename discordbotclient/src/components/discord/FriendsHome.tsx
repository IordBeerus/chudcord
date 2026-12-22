"use client";

// DM home: Friends page — Discord's own friends-page modules (_133bf/_5ec2f)
// with exact typography/toolbar classes.

import React from "react";
import { Users, Search, UserPlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/discord/store";

type Tab = "online" | "all" | "pending" | "blocked" | "add";

export function FriendsHome() {
  const [tab, setTab] = React.useState<Tab>("online");
  const pushToast = useStore((s) => s.pushToast);
  const user = useStore((s) => s.user);

  const tabs: { id: Tab; label: string }[] = [
    { id: "online", label: "Online" },
    { id: "all", label: "All" },
    { id: "pending", label: "Pending" },
    { id: "blocked", label: "Blocked" },
  ];

  return (
    <main className="page__5e434" style={{ flex: 1, minWidth: 0 }}>
      <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, background: "var(--background-base-low)" }}>
        <header
          className="chatHeaderBar_dc83f5"
          style={{ height: 48, paddingInlineStart: 16 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Users className="h-6 w-6" style={{ color: "var(--interactive-muted)" }} />
            <h1 className="text-md/semibold__6ec1a defaultColor__5345c" style={{ fontSize: 16 }}>
              Friends
            </h1>
          </div>
          <div style={{ width: 1, height: 24, background: "var(--border-subtle)" }} />
          <nav className="tabBar__133bf" style={{ display: "flex", alignItems: "center", gap: 8, overflowX: "auto" }}>
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn("text-sm/medium__6ec1a", tab === t.id ? "selected__133bf" : undefined)}
                style={{
                  borderRadius: 4,
                  padding: "2px 8px",
                  cursor: "pointer",
                  border: "none",
                  background: tab === t.id ? "var(--background-mod-selected)" : "transparent",
                  color: tab === t.id ? "var(--text-default)" : "var(--interactive-muted)",
                }}
                onMouseEnter={(e) => {
                  if (tab !== t.id) {
                    e.currentTarget.style.background = "var(--background-mod-hover)";
                    e.currentTarget.style.color = "var(--interactive-hover)";
                  }
                }}
                onMouseLeave={(e) => {
                  if (tab !== t.id) {
                    e.currentTarget.style.background = "transparent";
                    e.currentTarget.style.color = "var(--interactive-muted)";
                  }
                }}
              >
                {t.label}
              </button>
            ))}
            <button
              onClick={() => setTab("add")}
              className="text-sm/medium__6ec1a"
              style={{
                borderRadius: 4,
                padding: "2px 8px",
                cursor: "pointer",
                border: "none",
                background: tab === "add" ? "var(--green-360)" : "color-mix(in srgb, var(--green-360) 20%, transparent)",
                color: tab === "add" ? "var(--white)" : "var(--green-360)",
              }}
            >
              Add Friend
            </button>
          </nav>
        </header>

        <div style={{ display: "flex", minHeight: 0, flex: 1 }}>
          <div
            className="scroller__99f8c scrollerBase__99f8c thin__99f8c"
            style={{ flex: 1, display: "flex", flexDirection: "column", overflowY: "auto", padding: "24px 32px" }}
          >
            {tab === "add" ? (
              <div>
                <h2 className="eyebrow__5126c" style={{ color: "var(--text-default)", letterSpacing: ".02em" }}>
                  Add Friend
                </h2>
                <p className="text-sm/normal__6ec1a" style={{ marginTop: 4, color: "var(--text-muted)" }}>
                  Bots can&apos;t send friend requests. You can add a bot by inviting it to a server instead.
                </p>
                <div
                  style={{
                    marginTop: 16,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    borderRadius: 8,
                    border: "1px solid var(--border-subtle)",
                    background: "var(--input-background-default, var(--background-base-lower))",
                    padding: 8,
                  }}
                >
                  <input
                    className="text-sm/normal__6ec1a"
                    style={{ flex: 1, background: "transparent", color: "var(--text-default)", outline: "none", border: "none" }}
                    placeholder="You can't add friends with a bot account"
                    disabled
                  />
                  <button
                    onClick={() => pushToast("Bots can't send friend requests.", "error")}
                    className="button__201d5 lookFilled__201d5 colorBrand__201d5 sizeSmall__201d5"
                  >
                    <span className="contents__201d5">Send Friend Request</span>
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", flex: 1, flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, textAlign: "center" }}>
                <div style={{ position: "relative" }}>
                  <Users className="h-16 w-16" style={{ color: "var(--interactive-muted)", opacity: 0.5 }} />
                  <UserPlus className="absolute h-6 w-6" style={{ right: -8, top: -4, color: "var(--interactive-muted)", opacity: 0.5 }} />
                </div>
                <h2 className="heading-lg/semibold__6ec1a defaultColor__5345c">No one&apos;s around to play with Wumpus.</h2>
                <p className="text-sm/normal__6ec1a" style={{ maxWidth: 384, color: "var(--text-muted)", lineHeight: "18px" }}>
                  Bots don&apos;t have friends lists. Guild members will show up with full profiles — DMs land here once
                  someone messages your bot.
                </p>
              </div>
            )}
          </div>

          <aside
            className="nowPlayingColumn__133bf"
            aria-label="Active Now"
            style={{ width: 360, flexShrink: 0, padding: 16, borderInlineStart: "1px solid var(--border-subtle)" }}
          >
            <h2 className="text-md/semibold__6ec1a defaultColor__5345c">Active Now</h2>
            <div
              style={{
                marginTop: 16,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 8,
                borderRadius: 8,
                background: "var(--background-base-lower)",
                padding: 24,
                textAlign: "center",
              }}
            >
              <Search className="h-10 w-10" style={{ color: "var(--interactive-muted)" }} />
              <h3 className="text-sm/semibold__6ec1a defaultColor__5345c">It&apos;s quiet for now…</h3>
              <p className="text-sm/normal__6ec1a" style={{ color: "var(--text-muted)", lineHeight: "18px" }}>
                When a friend starts an activity — like playing a game or hanging out on voice — we&apos;ll show it here!
              </p>
            </div>
            {user?.bot && (
              <p className="text-xs/normal__6ec1a" style={{ marginTop: 16, textAlign: "center", color: "var(--text-muted)" }}>
                …but bots don&apos;t have friends, so. Yeah.
              </p>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
