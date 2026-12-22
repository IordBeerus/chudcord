"use client";

// Discord-styled dropdown/context menus (Radix) — Discord's own menu module
// (menu__e3444d / menuItem_ce8328) and interaction colors.

import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import React from "react";
import { cn } from "@/lib/utils";

export const DcMenu = DropdownMenuPrimitive.Root;
export const DcMenuTrigger = DropdownMenuPrimitive.Trigger;

export function DcMenuContent({
  children,
  className,
  align = "start",
  side = "bottom",
  sideOffset = 6,
}: {
  children: React.ReactNode;
  className?: string;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom" | "left" | "right";
  sideOffset?: number;
}) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        align={align}
        side={side}
        sideOffset={sideOffset}
        className={cn("menu__e3444d", className)}
        style={{
          zIndex: 1002,
          minWidth: 188,
          borderRadius: 4,
          background: "var(--background-surface-high)",
          border: "1px solid var(--border-subtle)",
          boxShadow: "var(--shadow-elevation-high)",
          padding: 6,
          outline: "none",
        }}
      >
        {children}
      </DropdownMenuPrimitive.Content>
    </DropdownMenuPrimitive.Portal>
  );
}

export function DcMenuItem({
  children,
  danger,
  className,
  onSelect,
  disabled,
}: {
  children: React.ReactNode;
  danger?: boolean;
  className?: string;
  onSelect?: () => void;
  disabled?: boolean;
}) {
  return (
    <DropdownMenuPrimitive.Item
      disabled={disabled}
      onSelect={onSelect}
      className={cn("menuItem_ce8328", disabled && "pointer-events-none opacity-50", className)}
      style={{
        display: "flex",
        cursor: disabled ? "default" : "pointer",
        userSelect: "none",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        borderRadius: 2,
        padding: "6px 8px",
        fontSize: 14,
        fontWeight: 500,
        lineHeight: "18px",
        outline: "none",
        color: danger ? "var(--text-danger)" : "var(--interactive-normal)",
        ["--interactive-hover" as string]: danger ? "var(--red-400)" : undefined,
        ["--interactive-active" as string]: danger ? "var(--white)" : undefined,
      }}
      data-danger={danger ? "" : undefined}
      onMouseEnter={(e) => {
        if (disabled) return;
        e.currentTarget.style.background = danger ? "var(--red-360)" : "var(--brand-500)";
        e.currentTarget.style.color = "var(--white)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = "transparent";
        e.currentTarget.style.color = danger ? "var(--text-danger)" : "var(--interactive-normal)";
      }}
    >
      {children}
    </DropdownMenuPrimitive.Item>
  );
}

export function DcMenuLabel({ children }: { children: React.ReactNode }) {
  return (
    <DropdownMenuPrimitive.Label
      className="eyebrow__5126c"
      style={{ padding: "6px 8px", color: "var(--interactive-muted)" }}
    >
      {children}
    </DropdownMenuPrimitive.Label>
  );
}

export function DcMenuDivider() {
  return (
    <DropdownMenuPrimitive.Separator
      className="divider__0f481"
      style={{ margin: "4px 4px", height: 1, background: "var(--border-subtle)" }}
    />
  );
}
