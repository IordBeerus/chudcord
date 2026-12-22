"use client";

// "Add a Server" modal — bots can't create guilds; offer the OAuth invite link instead

import React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Copy, X } from "lucide-react";
import { useStore } from "@/lib/discord/store";

export function InviteModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const user = useStore((s) => s.user);
  const pushToast = useStore((s) => s.pushToast);
  const [copied, setCopied] = React.useState(false);

  const inviteUrl = user
    ? `https://discord.com/oauth2/authorize?client_id=${user.id}&scope=bot%20applications.commands&permissions=8`
    : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      pushToast("Couldn't copy to clipboard", "error");
    }
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[260] bg-black/70" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-[270] w-[440px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-md bg-dc-chat shadow-2xl dc-fade-up">
          <DialogPrimitive.Title className="px-4 pt-5 text-center text-xl font-bold text-dc-header">
            Add a Server
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="px-6 pt-2 text-center text-sm leading-relaxed text-dc-muted">
            Bots can&apos;t create servers or accept invite links. Share this OAuth2 URL with a server administrator to
            add <strong className="text-dc-text">{user?.username ?? "your bot"}</strong> to a server.
          </DialogPrimitive.Description>

          <div className="px-6 pb-6 pt-4">
            <div className="flex items-center gap-2 rounded bg-dc-rail p-2">
              <span className="flex-1 truncate text-xs text-dc-muted">{inviteUrl}</span>
              <button
                onClick={copy}
                className="flex h-8 shrink-0 items-center gap-1.5 rounded bg-dc-blurple px-3 text-sm font-medium text-white transition hover:bg-dc-blurple-hover"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? "Copied!" : "Copy"}
              </button>
            </div>
            <a
              href={inviteUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-3 block text-center text-sm text-dc-link hover:underline"
            >
              Open invite link in a new tab ↗
            </a>
          </div>

          <DialogPrimitive.Close className="absolute right-3 top-3 p-1 text-dc-interactive hover:text-white" aria-label="Close">
            <X className="h-5 w-5" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
