"use client";

// Main chat column: header + messages + typing + composer (or empty states)
// DOM mirrors the real Discord client shell exactly:
//   .chat_f75fb0
//     > section.title_f75fb0        (ChatHeader)
//     > .chatContent_f75fb0         (flex column: messages + composer + typing strip)

import React from "react";
import { MessagesSquare } from "lucide-react";
import type { APIChannel, GuildState } from "@/lib/discord/types";
import { ChannelType } from "@/lib/discord/constants";
import { ChatHeader } from "./ChatHeader";
import { MessageList } from "./MessageList";
import { TypingIndicator } from "./TypingIndicator";

export function ChatArea({ channel, guild }: { channel: APIChannel; guild?: GuildState }) {
  const unsupported =
    channel.type === ChannelType.GUILD_FORUM ||
    channel.type === ChannelType.GUILD_MEDIA ||
    channel.type === ChannelType.GUILD_STORE;

  return (
    <div className="chat_f75fb0">
      <ChatHeader channel={channel} guild={guild} />
      {unsupported ? (
        <div
          className="chatContent_f75fb0"
          style={{ alignItems: "center", justifyContent: "center", gap: 12, textAlign: "center", paddingInline: 24 }}
        >
          <MessagesSquare style={{ width: 56, height: 56, color: "var(--text-muted)" }} aria-hidden />
          <h2 className="heading-xl/bold__6ec1a defaultColor__4bd52">
            #{channel.name} is a {channel.type === ChannelType.GUILD_FORUM ? "forum" : "media"} channel
          </h2>
          <p className="text-sm/normal__6ec1a muted__20a53" style={{ maxWidth: 448 }}>
            Forum and media channels aren&apos;t fully supported in this client yet. Threads will still arrive in the
            channel list once created.
          </p>
        </div>
      ) : (
        <div className="chatContent_f75fb0">
          <MessageList channel={channel} guild={guild} />
          <div className="typing_f75fb0" style={{ flexShrink: 0 }}>
            <TypingIndicator channel={channel} />
          </div>
        </div>
      )}
    </div>
  );
}
