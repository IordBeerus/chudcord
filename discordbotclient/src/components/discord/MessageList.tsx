"use client";

// Scrollable message list — Discord's own messagesWrapper/scrollerInner/divider
// modules (__36d07, __5126c, _99f8c scrollbar).

import React from "react";
import { Hash, ChevronDown } from "lucide-react";
import type { APIChannel, APIMessage, GuildState } from "@/lib/discord/types";
import { MessageType } from "@/lib/discord/constants";
import { useStore } from "@/lib/discord/store";
import { isSameDay, snowflakeToDate } from "@/lib/discord/utils";
import { MessageItem, DayDivider } from "./MessageItem";
import { Spinner } from "./common";
import { Composer } from "./Composer";

const GROUP_WINDOW = 7 * 60 * 1000;

export function MessageList({ channel, guild }: { channel: APIChannel; guild?: GuildState }) {
  const messages = useStore((s) => s.messages[channel.id]);
  const user = useStore((s) => s.user);
  const jumpTarget = useStore((s) => s.jumpTarget);
  const setJumpTarget = useStore((s) => s.setJumpTarget);
  const loadOlder = useStore((s) => s.loadOlder);
  const [replyTo, setReplyTo] = React.useState<APIMessage | null>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const stickBottom = React.useRef(true);
  const [flashId, setFlashId] = React.useState<string | null>(null);

  const items = messages?.items ?? [];
  const lastId = items.length ? items[items.length - 1].id : null;

  // scroll to bottom on channel switch
  React.useEffect(() => {
    stickBottom.current = true;
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [channel.id]);

  // scroll to bottom when new message arrives (if stuck to bottom)
  React.useEffect(() => {
    const el = scrollRef.current;
    if (el && stickBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [lastId]);

  // jump to message
  React.useEffect(() => {
    if (!jumpTarget || jumpTarget.channelId !== channel.id) return;
    const el = document.querySelector(`[data-msg-id="${jumpTarget.messageId}"]`);
    if (el) {
      el.scrollIntoView({ block: "center" });
      setFlashId(jumpTarget.messageId);
      setTimeout(() => setFlashId(null), 1800);
      setJumpTarget(null);
    }
  }, [jumpTarget, channel.id, items.length, setJumpTarget]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 150;
  };

  if (messages?.loading && !items.length) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner size={28} />
      </div>
    );
  }

  // group computation
  const rendered: React.ReactNode[] = [];
  let prev: APIMessage | null = null;
  let prevDay: Date | null = null;

  for (let i = 0; i < items.length; i++) {
    const m = items[i];
    const day = snowflakeToDate(m.id);
    const newDay = !prevDay || !isSameDay(prevDay, day);
    if (newDay) rendered.push(<DayDivider key={`day-${m.id}`} date={day} />);

    const isSystem =
      m.type !== MessageType.DEFAULT &&
      m.type !== MessageType.REPLY &&
      m.type !== MessageType.CHAT_INPUT_COMMAND &&
      m.type !== MessageType.CONTEXT_MENU_COMMAND &&
      m.type !== MessageType.THREAD_STARTER_MESSAGE;

    const groupStart =
      !prev ||
      isSystem ||
      prev.author.id !== m.author.id ||
      newDay ||
      snowflakeToDate(m.id).getTime() - snowflakeToDate(prev.id).getTime() > GROUP_WINDOW ||
      !!m.message_reference ||
      (m.interaction?.id ?? null) !== (prev.interaction?.id ?? null) ||
      prev.webhook_id !== m.webhook_id;

    rendered.push(
      <MessageItem
        key={m.id}
        message={m}
        channel={channel}
        guild={guild}
        isGroupStart={groupStart}
        compact={!groupStart}
        onReply={setReplyTo}
        onJump={(cid, mid) => {
          if (cid !== channel.id || !items.some((x) => x.id === mid)) {
            useStore.getState().fetchAround(cid, mid);
          }
          useStore.getState().setJumpTarget({ channelId: cid, messageId: mid, n: Date.now() });
        }}
        flash={flashId === m.id}
      />
    );
    prev = m;
    prevDay = day;
  }

  const channelName = channel.name ?? (channel.recipients?.[0] ? channel.recipients[0].username : "DM");

  return (
    <>
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="messagesWrapper__36d07 scroller__99f8c scrollerBase__99f8c thin__99f8c"
      >
        <ol className="scrollerInner__36d07" role="list" style={{ paddingInlineEnd: 0 }}>
          {/* load older */}
          {messages?.hasMore && (
            <li style={{ display: "flex", justifyContent: "center", padding: "12px 0", listStyle: "none" }}>
              <button
                onClick={() => loadOlder(channel.id)}
                className="button__201d5 lookFilled__201d5 colorBrand__201d5 sizeSmall__201d5"
                style={{ display: "flex", alignItems: "center", gap: 8 }}
              >
                {messages.loading ? <Spinner size={16} /> : <ChevronDown className="h-4 w-4 rotate-180" />}
                Load Older Messages
              </button>
            </li>
          )}

          {/* channel intro */}
          <li style={{ listStyle: "none" }}>
            <div style={{ padding: "32px 16px 4px", paddingLeft: 20 }}>
              <div
                style={{
                  marginBottom: 8,
                  width: 68,
                  height: 68,
                  borderRadius: "50%",
                  background: "var(--background-accent)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Hash className="h-10 w-10" style={{ color: "var(--white)", width: 40, height: 40 }} />
              </div>
              <h2 className="heading-xl/bold__6ec1a defaultColor__4bd52" style={{ fontSize: 32, lineHeight: "40px" }}>
                Welcome to #{channelName}!
              </h2>
              <p className="text-md/normal__6ec1a muted__20a53" style={{ marginTop: 4 }}>
                This is the start of the #{channelName} channel.
              </p>
              {user?.bot && (
                <p className="text-sm/normal__6ec1a muted__20a53" style={{ marginTop: 4 }}>
                  You&apos;re viewing this channel through your bot&apos;s eyes.
                </p>
              )}
            </div>
          </li>

          {rendered}
          <li style={{ height: 24, listStyle: "none" }} />
        </ol>
      </div>
      <Composer channel={channel} guild={guild} replyTo={replyTo} clearReplyTo={() => setReplyTo(null)} />
    </>
  );
}
