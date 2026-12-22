"use client";

// A single message (or system event) — DOM uses Discord's own message modules:
// __5126c (messageListItem/message/divider/states), _c19a55 (cozy content),
// _f8896c (reactions), __82f07 (bot tag), __299eb/_623de (embeds/attachments).

import React from "react";
import {
  SmilePlus,
  Reply,
  Pencil,
  Trash2,
  ArrowRight,
  FileText,
  Download,
  Plus,
  ChevronRight,
  BarChart3,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { APIChannel, APIMessage, APIUser, GuildState } from "@/lib/discord/types";
import { ChannelType, MessageType, MessageFlags, PermissionFlags } from "@/lib/discord/constants";
import { computePerms, hasPerm, topRoleColor } from "@/lib/discord/utils";
import { rest } from "@/lib/discord/rest";
import { useStore } from "@/lib/discord/store";
import { avatarUrl, displayNameOf, formatBytes, fmtMessageHeader, fmtDayDivider } from "@/lib/discord/utils";
import { Tooltip } from "./common";
import { MarkdownText, EMPTY_CTX, type MdResolverCtx } from "./MarkdownText";
import { Embed } from "./Embed";
import { EmojiPicker, type EmojiPick } from "./EmojiPicker";
import { ProfilePopout } from "./ProfilePopout";

// ─── Attachments ─────────────────────────────────────────────────
function Attachment({ a }: { a: APIMessage["attachments"][number] }) {
  const [revealed, setRevealed] = React.useState(false);
  const isImage = (a.content_type?.startsWith("image/") ?? false) || /\.(png|jpe?g|gif|webp|avif)$/i.test(a.filename);
  const isVideo = a.content_type?.startsWith("video/") ?? false;
  const isAudio = a.content_type?.startsWith("audio/") ?? false;
  const spoiler = a.filename.toUpperCase().startsWith("SPOILER_");

  if (isImage) {
    const maxW = Math.min(400, a.width ?? 400);
    return (
      <div
        className={cn("attachmentContainer__299eb", spoiler && !revealed && "hiddenSpoiler__299eb")}
        onClick={() => spoiler && setRevealed(true)}
        style={{ width: a.width ? maxW : undefined, maxWidth: 400, marginTop: 6 }}
      >
        <div className="imageWrapper_af017a" style={{ maxHeight: 350 }}>
          <img
            src={a.url}
            alt={a.filename}
            loading="lazy"
            className="h-auto w-full object-cover"
            style={spoiler && !revealed ? { filter: "blur(28px)" } : undefined}
          />
        </div>
        {spoiler && !revealed && (
          <div
            className="spoilerWarning__299eb"
            style={{ marginTop: -60, height: 60, display: "flex", alignItems: "center", justifyContent: "center" }}
          >
            SPOILER
          </div>
        )}
      </div>
    );
  }
  if (isVideo) {
    return <video src={a.url} controls className="embedVideo__623de" style={{ marginTop: 6, maxHeight: 350, maxWidth: 400, borderRadius: 4 }} />;
  }
  if (isAudio) {
    return <audio src={a.url} controls style={{ marginTop: 6, maxWidth: 400 }} />;
  }
  return (
    <a
      href={a.url}
      target="_blank"
      rel="noreferrer"
      className="attachmentContainer__299eb"
      style={{
        marginTop: 6,
        maxWidth: 400,
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "10px 12px",
        borderRadius: 4,
        background: "var(--background-base-lower)",
        border: "1px solid var(--border-subtle)",
      }}
    >
      <FileText className="h-6 w-6 shrink-0" style={{ color: "var(--interactive-normal)" }} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium" style={{ color: "var(--text-link)" }}>
          {a.title ?? a.filename}
        </span>
        <span className="text-xs" style={{ color: "var(--text-muted)" }}>
          {formatBytes(a.size)}
        </span>
      </span>
      <Download className="h-4 w-4 shrink-0" style={{ color: "var(--interactive-normal)" }} />
    </a>
  );
}

// ─── Reactions ───────────────────────────────────────────────────
function Reactions({
  message,
  channel,
  guild,
}: {
  message: APIMessage;
  channel: APIChannel;
  guild?: GuildState;
}) {
  const user = useStore((s) => s.user);
  const toggleReaction = useStore((s) => s.toggleReaction);
  const [pickerOpen, setPickerOpen] = React.useState(false);

  const canReact =
    !guild ||
    hasPerm(computePerms(guild, user?.id ?? "", channel), PermissionFlags.ADD_REACTIONS);

  const onPick = (pick: EmojiPick) => {
    setPickerOpen(false);
    toggleReaction(channel.id, message.id, pick.key);
  };

  if (!message.reactions?.length && !canReact) return null;

  return (
    <div className="reactions_f8896c">
      {message.reactions?.map((r) => {
        const key = r.emoji.id ? `${r.emoji.name}:${r.emoji.id}` : r.emoji.name ?? "";
        return (
          <Tooltip key={key} label={r.emoji.name ?? "emoji"} disabled={false}>
            <div
              onClick={() => toggleReaction(channel.id, message.id, key)}
              className={cn("reaction_f8896c", r.me && "reactionMe_f8896c")}
              role="button"
              aria-label={`${r.emoji.name} ${r.count}`}
            >
              <div className="reactionInner_f8896c">
                {r.emoji.id ? (
                  <img
                    src={`https://cdn.discordapp.com/emojis/${r.emoji.id}.${r.emoji.animated ? "gif" : "png"}?size=32&quality=lossless`}
                    alt={r.emoji.name ?? ""}
                    className="emoji"
                    loading="lazy"
                  />
                ) : (
                  <span className="emoji" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>
                    {r.emoji.name}
                  </span>
                )}
                <div className="reactionCount_f8896c">{r.count}</div>
              </div>
            </div>
          </Tooltip>
        );
      })}
      {canReact && (
        <EmojiPicker open={pickerOpen} onOpenChange={setPickerOpen} onPick={onPick}>
          <Tooltip label="Add Reaction">
            <div className="reactionBtn_f8896c" role="button" aria-label="Add reaction">
              <Plus className="h-4 w-4" />
            </div>
          </Tooltip>
        </EmojiPicker>
      )}
    </div>
  );
}

// ─── System message ──────────────────────────────────────────────
function SystemMessage({ message, ctx }: { message: APIMessage; ctx: MdResolverCtx }) {
  const content = message.content;
  let icon: React.ReactNode = null;
  let text: React.ReactNode = null;

  const strongName = (name: string) => (
    <strong style={{ color: "var(--text-default)", fontWeight: 600 }}>{name}</strong>
  );

  switch (message.type) {
    case MessageType.GUILD_MEMBER_JOIN: {
      const name = ctx.members[message.author.id]?.nick ?? displayNameOf(message.author);
      icon = <ArrowRight className="h-4 w-4" style={{ color: "var(--text-positive)" }} />;
      text = <span>{strongName(name)} joined the party.</span>;
      break;
    }
    case MessageType.RECIPIENT_ADD: {
      const added = message.mentions?.[0];
      icon = <Plus className="h-4 w-4" style={{ color: "var(--text-positive)" }} />;
      text = <span>{strongName(added ? displayNameOf(added) : "someone")} joined the group.</span>;
      break;
    }
    case MessageType.RECIPIENT_REMOVE: {
      const removed = message.mentions?.[0];
      const left = removed?.id === message.author.id;
      icon = <ArrowRight className="h-4 w-4 rotate-180" style={{ color: "var(--text-danger)" }} />;
      text = left ? (
        <span>{strongName(removed ? displayNameOf(removed) : "someone")} left the group.</span>
      ) : (
        <span>{strongName(removed ? displayNameOf(removed) : "someone")} was removed from the group.</span>
      );
      break;
    }
    case MessageType.CHANNEL_NAME_CHANGE:
      icon = <ChevronRight className="h-4 w-4" style={{ color: "var(--text-muted)" }} />;
      text = <span>changed the channel name: {content}</span>;
      break;
    case MessageType.CHANNEL_PINNED_MESSAGE:
      icon = <ChevronRight className="h-4 w-4" style={{ color: "var(--text-muted)" }} />;
      text = <span>pinned a message to this channel.</span>;
      break;
    case MessageType.THREAD_CREATED:
      icon = <ChevronRight className="h-4 w-4" style={{ color: "var(--text-muted)" }} />;
      text = <span>started a thread: {content}</span>;
      break;
    case MessageType.USER_PREMIUM_GUILD_SUBSCRIPTION:
    case MessageType.USER_PREMIUM_GUILD_TIER_1:
    case MessageType.USER_PREMIUM_GUILD_TIER_2:
    case MessageType.USER_PREMIUM_GUILD_TIER_3:
      icon = <span className="text-base leading-none">💎</span>;
      text = <span>just boosted the server!</span>;
      break;
    default:
      icon = <ChevronRight className="h-4 w-4" style={{ color: "var(--text-muted)" }} />;
      text = <span>{content}</span>;
  }

  return (
    <li className="messageListItem__5126c" data-msg-id={message.id}>
      <div className="message__5126c systemMessage__5126c cozy_c19a55 wrapper_c19a55 group/sys" style={{ cursor: "default" }}>
        <div className="contents_c19a55">
          <div className="systemMessageAccessories_c19a55">
            {icon}
            <span className="markup__75297" style={{ fontSize: 14, lineHeight: "18px", color: "var(--text-muted)" }}>
              {text}
            </span>
            <Tooltip label={fmtMessageHeader(new Date(message.timestamp))} side="top">
              <span className="timestamp_c19a55 hideIfMessageNotFocused__5126c" style={{ fontSize: 11 }}>
                {fmtMessageHeader(new Date(message.timestamp))}
              </span>
            </Tooltip>
          </div>
        </div>
      </div>
    </li>
  );
}

// ─── Hover toolbar ───────────────────────────────────────────────
function ToolbarButton({
  label,
  onClick,
  danger,
  children,
}: {
  label: string;
  onClick?: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Tooltip label={label}>
      <button
        onClick={onClick}
        aria-label={label}
        className="group/tb flex h-8 w-8 items-center justify-center"
        style={{
          color: danger ? "var(--interactive-normal)" : "var(--interactive-normal)",
          borderRadius: 6,
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.color = danger ? "var(--text-danger)" : "var(--interactive-hover)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.color = "var(--interactive-normal)";
        }}
      >
        {children}
      </button>
    </Tooltip>
  );
}

// ─── Main message ────────────────────────────────────────────────
export function MessageItem({
  message,
  channel,
  guild,
  isGroupStart,
  compact,
  onReply,
  onJump,
  flash,
}: {
  message: APIMessage;
  channel: APIChannel;
  guild?: GuildState;
  isGroupStart: boolean;
  compact: boolean;
  onReply: (m: APIMessage) => void;
  onJump: (channelId: string, messageId: string) => void;
  flash: boolean;
}) {
  const user = useStore((s) => s.user);
  const editMessage = useStore((s) => s.editMessage);
  const deleteMessage = useStore((s) => s.deleteMessage);
  const [editing, setEditing] = React.useState(false);
  const [editText, setEditText] = React.useState(message.content);
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [refMsg, setRefMsg] = React.useState<APIMessage | null>(message.referenced_message ?? null);
  const [refDeleted, setRefDeleted] = React.useState(false);
  const editRef = React.useRef<HTMLTextAreaElement>(null);

  const isDM = channel.type === ChannelType.DM || channel.type === ChannelType.GROUP_DM;
  const canManage =
    isDM || (guild ? hasPerm(computePerms(guild, user?.id ?? "", channel), PermissionFlags.MANAGE_MESSAGES) : false);
  const isMine = message.author.id === user?.id;
  const canEdit = isMine && !message.webhook_id;

  // resolver context
  const ctx: MdResolverCtx = React.useMemo(() => {
    const users: Record<string, APIUser> = {};
    for (const u of message.mentions ?? []) users[u.id] = u;
    if (guild) {
      for (const m of Object.values(guild.members)) if (m.user) users[m.user.id] = m.user;
    } else if (channel.recipients) {
      for (const r of channel.recipients) users[r.id] = r;
    }
    return {
      users,
      members: guild?.members ?? {},
      roles: guild?.roles ?? {},
      channels: guild?.channels ?? {},
      meId: user?.id ?? "",
    };
  }, [message, guild, channel, user]);

  // fetch missing referenced message
  React.useEffect(() => {
    if (message.referenced_message) {
      setRefMsg(message.referenced_message);
      return;
    }
    if (message.message_reference?.message_id) {
      setRefDeleted(false);
      let alive = true;
      rest
        .getMessage(channel.id, message.message_reference.message_id)
        .then((m) => alive && setRefMsg(m))
        .catch(() => alive && setRefDeleted(true));
      return () => {
        alive = false;
      };
    }
  }, [message, channel.id]);

  React.useEffect(() => {
    if (editing) {
      setEditText(message.content);
      setTimeout(() => editRef.current?.focus(), 30);
    }
  }, [editing, message.content]);

  const roleColor = guild && message.member ? topRoleColor(guild, message.member.roles) : null;
  const member = guild?.members[message.author.id];

  if (
    message.type !== MessageType.DEFAULT &&
    message.type !== MessageType.REPLY &&
    message.type !== MessageType.CHAT_INPUT_COMMAND &&
    message.type !== MessageType.CONTEXT_MENU_COMMAND &&
    message.type !== MessageType.THREAD_STARTER_MESSAGE
  ) {
    return <SystemMessage message={message} ctx={ctx} />;
  }

  const mentionsMe = message.mentions?.some((u) => u.id === user?.id) || message.mention_everyone;
  const isCommand = message.type === MessageType.CHAT_INPUT_COMMAND || message.type === MessageType.CONTEXT_MENU_COMMAND;
  const isComponentsV2 = (message.flags ?? 0) & MessageFlags.IS_COMPONENTS_V2;
  const edited = !!message.edited_timestamp;
  const hasReply = !!message.message_reference;

  const saveEdit = async () => {
    setEditing(false);
    if (editText.trim() !== message.content) {
      await editMessage(channel.id, message.id, editText.trim());
    }
  };

  const toolbar = (
    <div
      className={cn("buttons__5126c", editing && "!hidden")}
      style={{ position: "absolute", top: -16, right: 16, zIndex: 3 }}
    >
      <div
        className="buttonsInner__5126c flex items-center"
        style={{
          background: "var(--background-surface-highest)",
          border: "1px solid var(--border-subtle)",
          borderRadius: 8,
          boxShadow: "var(--shadow-elevation-high, 0 4px 12px rgba(0,0,0,.24))",
          overflow: "hidden",
        }}
      >
        <EmojiPicker open={pickerOpen} onOpenChange={setPickerOpen} onPick={(p) => {
          setPickerOpen(false);
          useStore.getState().toggleReaction(channel.id, message.id, p.key);
        }}>
          <ToolbarButton label="Add Reaction">
            <SmilePlus className="h-5 w-5" />
          </ToolbarButton>
        </EmojiPicker>
        <ToolbarButton label="Reply" onClick={() => onReply(message)}>
          <Reply className="h-5 w-5" />
        </ToolbarButton>
        {canEdit && (
          <ToolbarButton label="Edit" onClick={() => setEditing(true)}>
            <Pencil className="h-5 w-5" />
          </ToolbarButton>
        )}
        {(canEdit || canManage) && (
          <ToolbarButton label="Delete" danger onClick={() => deleteMessage(channel.id, message.id)}>
            <Trash2 className="h-5 w-5" />
          </ToolbarButton>
        )}
      </div>
    </div>
  );

  const replyBlock = message.message_reference ? (
    <div className="repliedMessage_c19a55">
      <div
        className="messageSpine_c19a55"
        aria-hidden
        style={{ width: 30, alignSelf: "stretch", flexShrink: 0 }}
      />
      {refMsg ? (
        <div
          className="repliedTextPreview_c19a55 cursor-pointer"
          onClick={() => onJump(channel.id, refMsg.id)}
          role="button"
        >
          <img
            src={avatarUrl(refMsg.author, 32)}
            alt=""
            className="replyAvatar_c19a55"
            loading="lazy"
            style={{ height: 16, width: 16, borderRadius: "50%", marginInlineEnd: 4, objectFit: "cover" }}
          />
          <span
            className="username_c19a55"
            style={{
              color:
                guild && refMsg.member ? topRoleColor(guild, refMsg.member.roles) ?? "var(--interactive-normal)" : "var(--interactive-normal)",
              opacity: 1,
              fontSize: 13,
              lineHeight: "18px",
            }}
          >
            {refMsg.member?.nick ?? displayNameOf(refMsg.author)}
          </span>
          <div className="repliedTextContent_c19a55" style={{ color: "var(--text-muted)", fontSize: 13 }}>
            {refMsg.content ? refMsg.content.slice(0, 120) : refMsg.attachments?.length ? "Click to see attachment" : "Click to see embed"}
          </div>
        </div>
      ) : refDeleted ? (
        <span className="repliedTextContent_c19a55" style={{ fontStyle: "italic", color: "var(--text-muted)", fontSize: 13 }}>
          Original message was deleted
        </span>
      ) : (
        <span className="repliedTextContent_c19a55" style={{ color: "var(--text-muted)", fontSize: 13 }}>
          Replying to a message…
        </span>
      )}
    </div>
  ) : null;

  const body = (
    <>
      {editing ? (
        <div className="channelTextArea__5126c">
          <textarea
            ref={editRef}
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                saveEdit();
              }
              if (e.key === "Escape") setEditing(false);
            }}
            rows={Math.min(6, editText.split("\n").length + 1)}
            style={{
              width: "100%",
              resize: "none",
              borderRadius: 8,
              background: "var(--background-base-lower)",
              color: "var(--text-default)",
              padding: "10px 12px",
              fontSize: 15,
              outline: "none",
              border: "1px solid var(--border-subtle)",
            }}
          />
          <div className="eyebrow__5126c" style={{ marginTop: 4, textTransform: "none", letterSpacing: 0 }}>
            escape to{" "}
            <button
              onClick={() => setEditing(false)}
              style={{ color: "var(--text-link)", background: "none", border: "none", cursor: "pointer" }}
            >
              cancel
            </button>{" "}
            • enter to{" "}
            <button
              onClick={saveEdit}
              style={{ color: "var(--text-link)", background: "none", border: "none", cursor: "pointer" }}
            >
              save
            </button>
          </div>
        </div>
      ) : (
        <div className="messageContent_c19a55">
          {isComponentsV2 && !message.content ? (
            <div
              className="eyebrow__5126c"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                border: "1px dashed var(--border-subtle)",
                borderRadius: 8,
                padding: "8px 12px",
                textTransform: "none",
                fontWeight: 500,
              }}
            >
              <BarChart3 className="h-4 w-4" /> Components V2 message — partial support
            </div>
          ) : (
            <MarkdownText content={message.content} ctx={ctx} />
          )}
          {edited && message.content && (
            <span className="edited_c19a55" style={{ fontSize: 10, color: "var(--text-muted)" }}>
              (edited)
            </span>
          )}
        </div>
      )}

      {message.poll && (
        <div
          style={{
            marginTop: 6,
            maxWidth: 440,
            borderRadius: 8,
            border: "1px solid var(--border-subtle)",
            background: "var(--background-base-lower)",
            padding: 12,
          }}
        >
          <div className="eyebrow__5126c" style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <BarChart3 className="h-4 w-4" /> Poll
          </div>
          <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-default)" }}>{message.poll.question.text}</div>
          <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
            {message.poll.answers.map((ans) => {
              const total = message.poll?.results?.answer_counts.reduce((a, b) => a + b.count, 0) ?? 0;
              const count = message.poll?.results?.answer_counts.find((a) => a.id === ans.answer_id)?.count ?? 0;
              const pct = total ? Math.round((count / total) * 100) : 0;
              return (
                <div key={ans.answer_id}>
                  <div className="flex justify-between" style={{ fontSize: 12, color: "var(--text-default)" }}>
                    <span>{ans.poll_media.text}</span>
                    <span style={{ color: "var(--text-muted)" }}>{pct}%</span>
                  </div>
                  <div style={{ marginTop: 2, height: 6, borderRadius: 999, background: "var(--background-base-lowerst, var(--background-base-lower))" }}>
                    <div style={{ height: "100%", borderRadius: 999, background: "var(--brand-500)", width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {message.attachments?.map((a) => (
        <Attachment key={a.id} a={a} />
      ))}
      {message.embeds?.map((e, i) => (
        <Embed key={i} embed={e} ctx={ctx} />
      ))}
    </>
  );

  // ── compact continuation row (no avatar/header) ──
  if (compact && !isGroupStart) {
    return (
      <li className="messageListItem__5126c" data-msg-id={message.id} id={`chat-messages-${channel.id}-${message.id}`}>
        <div
          className={cn(
            "message__5126c compact_c19a55 wrapper_c19a55",
            hasReply && "hasReply_c19a55",
            mentionsMe && "mentioned__5126c",
            flash && "backgroundFlash__5126c"
          )}
        >
          {toolbar}
          <div className="contents_c19a55">
            <Tooltip label={fmtMessageHeader(new Date(message.timestamp))} side="top">
              <span className="timestamp_c19a55 latin12CompactTimeStamp_c19a55">
                {fmtMessageHeader(new Date(message.timestamp)).split(", ").pop()}
              </span>
            </Tooltip>
            {replyBlock}
            {body}
          </div>
          <Reactions message={message} channel={channel} guild={guild} />
        </div>
      </li>
    );
  }

  // ── full group-start row ──
  return (
    <li
      className="messageListItem__5126c"
      data-msg-id={message.id}
      id={`chat-messages-${channel.id}-${message.id}`}
    >
      <div
        className={cn(
          "message__5126c cozyMessage__5126c cozy_c19a55 wrapper_c19a55 groupStart__5126c",
          hasReply && "hasReply_c19a55",
          mentionsMe && "mentioned__5126c",
          flash && "backgroundFlash__5126c"
        )}
      >
        {toolbar}
        <div className="contents_c19a55">
          {replyBlock}
          {isCommand && message.interaction && (
            <div className="eyebrow__5126c" style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 2, textTransform: "none", fontWeight: 500 }}>
              <ChevronRight className="h-3.5 w-3.5" />
              <span style={{ color: "var(--interactive-active)" }}>{displayNameOf(message.interaction.user)}</span>
              used <span style={{ fontWeight: 600 }} className="commandName_c19a55">/{message.interaction.name}</span>
            </div>
          )}
          <ProfilePopout user={message.author} member={member} guild={guild}>
            <img
              src={avatarUrl(message.author, 80)}
              alt=""
              className="avatar_c19a55"
              loading="lazy"
              draggable={false}
              style={{ cursor: "pointer" }}
            />
          </ProfilePopout>
          <h2 className="header_c19a55">
            <ProfilePopout user={message.author} member={member} guild={guild}>
              <span
                className="username_c19a55 clickable_c19a55"
                style={{ color: roleColor ?? "var(--text-default)", cursor: "pointer" }}
              >
                {member?.nick ?? displayNameOf(message.author)}
              </span>
            </ProfilePopout>
            {message.author.bot && (
              <span className="botTag_c19a55 botTagCozy_c19a55">
                <span className="botTag__82f07 botTagRegular__82f07">App</span>
              </span>
            )}
            <Tooltip label={fmtMessageHeader(new Date(message.timestamp))} side="top">
              <span className="timestamp_c19a55" style={{ color: "var(--text-muted)", fontSize: 12 }}>
                {fmtMessageHeader(new Date(message.timestamp))}
              </span>
            </Tooltip>
          </h2>
          {body}
        </div>
        <Reactions message={message} channel={channel} guild={guild} />
      </div>
    </li>
  );
}

// day divider used by MessageList
export function DayDivider({ date }: { date: Date }) {
  return (
    <li className="divider__5126c hasContent__5126c" role="separator">
      <div className="flex items-center" style={{ marginInline: "1rem .875rem", gap: 8 }}>
        <span className="h-px flex-1" style={{ background: "var(--background-mod-accent)" }} />
        <span className="eyebrow__5126c" style={{ color: "var(--text-muted)" }}>
          {fmtDayDivider(date)}
        </span>
        <span className="h-px flex-1" style={{ background: "var(--background-mod-accent)" }} />
      </div>
    </li>
  );
}
