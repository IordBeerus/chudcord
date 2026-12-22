"use client";

// Message composer: send, files, emoji, slash commands, typing indicators, reply bar

import React from "react";
import { Plus, Smile, X, ChevronRight, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  APIApplicationCommand,
  APIApplicationCommandOption,
  APIChannel,
  APIMessage,
  GuildState,
} from "@/lib/discord/types";
import { ChannelType, PermissionFlags } from "@/lib/discord/constants";
import { computePerms, hasPerm } from "@/lib/discord/utils";
import { rest, DiscordError } from "@/lib/discord/rest";
import { useStore, maybeSendTyping, newNonce, waitForSessionId } from "@/lib/discord/store";
import { avatarUrl, displayNameOf } from "@/lib/discord/utils";
import { EmojiPicker, type EmojiPick } from "./EmojiPicker";
import { Tooltip } from "./common";

type ArgToken = { type: "text" | "quoted"; value: string };

function tokenizeArgs(input: string): ArgToken[] {
  const tokens: ArgToken[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '"') {
      if (quoted && cur) {
        tokens.push({ type: "quoted", value: cur });
        cur = "";
      }
      quoted = !quoted;
    } else if (/\s/.test(ch) && !quoted) {
      if (cur) tokens.push({ type: "text", value: cur });
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur) tokens.push({ type: quoted ? "quoted" : "text", value: cur });
  return tokens;
}

function resolveMentionArg(token: string, kind: number): string {
  if (kind === 6) return /^<@!?(\d+)>$/.exec(token)?.[1] ?? (token.replace(/\D/g, "") || token);
  if (kind === 7) return /^<#(\d+)>$/.exec(token)?.[1] ?? (token.replace(/\D/g, "") || token);
  if (kind === 8) return /^<@&(\d+)>$/.exec(token)?.[1] ?? (token.replace(/\D/g, "") || token);
  return token;
}

export function Composer({
  channel,
  guild,
  replyTo,
  clearReplyTo,
}: {
  channel: APIChannel;
  guild?: GuildState;
  replyTo: APIMessage | null;
  clearReplyTo: () => void;
}) {
  const user = useStore((s) => s.user);
  const pushToast = useStore((s) => s.pushToast);
  const applicationId = useStore((s) => s.applicationId);
  const commands = useStore((s) => s.commands);
  const ensureCommands = useStore((s) => s.ensureCommands);
  const [text, setText] = React.useState("");
  const [files, setFiles] = React.useState<File[]>([]);
  const [sending, setSending] = React.useState(false);
  const [cmdIndex, setCmdIndex] = React.useState(-1);
  const taRef = React.useRef<HTMLTextAreaElement>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const isDM = channel.type === ChannelType.DM || channel.type === ChannelType.GROUP_DM;
  const perms = guild && user ? computePerms(guild, user.id, channel) : BigInt(1 << 40);
  const canSend = isDM || hasPerm(perms, PermissionFlags.SEND_MESSAGES);
  const canAttach = isDM || hasPerm(perms, PermissionFlags.ATTACH_FILES);

  const slashActive = text.startsWith("/") && !text.includes("\n");
  const slashQuery = slashActive ? text.slice(1).split(" ")[0].toLowerCase() : "";
  const matchedCommands = slashActive
    ? commands
        .filter((c) => c.name.toLowerCase().startsWith(slashQuery) && (c.type ?? 1) === 1)
        .slice(0, 10)
    : [];
  const spaceIdx = slashActive ? text.indexOf(" ") : -1;
  const selectedCommand =
    slashActive && spaceIdx > 0 ? commands.find((c) => "/" + c.name === text.slice(0, spaceIdx)) : null;

  React.useEffect(() => {
    ensureCommands(channel.guild_id ?? null);
  }, [channel.guild_id, ensureCommands]);

  React.useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 220) + "px";
  }, [text]);

  React.useEffect(() => {
    setText("");
    setFiles([]);
    setCmdIndex(-1);
  }, [channel.id]);

  const insertAtCursor = (insert: string) => {
    const ta = taRef.current;
    if (!ta) {
      setText((t) => t + insert);
      return;
    }
    const start = ta.selectionStart ?? text.length;
    const end = ta.selectionEnd ?? text.length;
    const next = text.slice(0, start) + insert + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      ta.focus();
      const pos = start + insert.length;
      ta.setSelectionRange(pos, pos);
    });
  };

  const onPickEmoji = (pick: EmojiPick) => {
    insertAtCursor(pick.custom ? `<${pick.custom.animated ? "a" : ""}:${pick.custom.name}:${pick.custom.id}>` : pick.unicode ?? "");
  };

  const mapOptions = (opts: APIApplicationCommandOption[], tokens: ArgToken[]) => {
    const out: { name: string; type: number; value: string | number | boolean }[] = [];
    let ti = 0;
    for (let oi = 0; oi < opts.length; oi++) {
      const opt = opts[oi];
      if (ti >= tokens.length) {
        if (opt.required) pushToast(`Missing required option: ${opt.name}`, "error");
        continue;
      }
      const tok = tokens[ti++];
      let value: string | number | boolean = tok.value;
      // like the real Discord client: an unquoted multi-word string is allowed
      // for the final string option
      const isLastOption = oi === opts.length - 1;
      if (opt.type === 3 && isLastOption && ti < tokens.length) {
        value = [tok, ...tokens.slice(ti)].map((t) => t.value).join(" ");
        ti = tokens.length;
      } else if (opt.type === 4 || opt.type === 10) value = Number(tok.value) || 0;
      else if (opt.type === 5) value = tok.value.toLowerCase() === "true" || tok.value === "1";
      else if ([6, 7, 8, 9, 11].includes(opt.type)) value = resolveMentionArg(tok.value, opt.type);
      out.push({ name: opt.name, type: opt.type, value });
    }
    return out;
  };

  const buildCommandData = (cmd: APIApplicationCommand, tokens: ArgToken[]): Record<string, unknown> => {
    const data: Record<string, unknown> = { name: cmd.name, type: 1 };
    const opts = cmd.options ?? [];
    const first = opts[0];
    if (first && (first.type === 1 || first.type === 2)) {
      const subName = tokens[0]?.value;
      const sub = opts.find((o) => o.name === subName);
      if (sub && sub.type === 1) {
        data.options = [{ name: sub.name, type: 1, options: mapOptions(sub.options ?? [], tokens.slice(1)) }];
        return data;
      }
      if (sub && sub.type === 2) {
        const subSubName = tokens[1]?.value;
        const subSub = (sub.options ?? []).find((o) => o.name === subSubName);
        if (subSub) {
          data.options = [
            {
              name: sub.name,
              type: 2,
              options: [{ name: subSub.name, type: 1, options: mapOptions(subSub.options ?? [], tokens.slice(2)) }],
            },
          ];
          return data;
        }
      }
      const fallback = opts.find((o) => o.type === 1);
      if (fallback) {
        data.options = [
          {
            name: fallback.name,
            type: 1,
            options: mapOptions(fallback.options ?? [], tokens[0]?.value === fallback.name ? tokens.slice(1) : tokens),
          },
        ];
      }
      return data;
    }
    data.options = mapOptions(opts, tokens);
    return data;
  };

  const doSend = async () => {
    const content = text.trim();
    if ((!content && !files.length) || sending || !canSend) return;
    setSending(true);
    setCmdIndex(-1);
    try {
      if (selectedCommand && content.startsWith("/")) {
        const sid = await waitForSessionId();
        if (!sid || !applicationId) {
          pushToast("Couldn't send command — no gateway session", "error");
          return;
        }
        const argText = content.slice(selectedCommand.name.length + 2);
        const payload = {
          type: 2,
          application_id: selectedCommand.application_id || applicationId,
          guild_id: channel.guild_id ?? null,
          channel_id: channel.id,
          session_id: sid,
          nonce: newNonce(),
          data: buildCommandData(selectedCommand, tokenizeArgs(argText)),
        };
        try {
          await rest.sendInteraction(payload);
          setText("");
        } catch (e) {
          pushToast(
            e instanceof DiscordError
              ? `Command failed: ${e.message}`
              : "This application command could not be invoked.",
            "error"
          );
        }
        return;
      }

      const payload: Record<string, unknown> = { content: content || undefined, nonce: newNonce() };
      if (replyTo) payload.message_reference = { message_id: replyTo.id, channel_id: channel.id };
      if (files.length) await rest.sendFiles(channel.id, payload, files);
      else await rest.sendMessage(channel.id, payload);
      setText("");
      setFiles([]);
      clearReplyTo();
    } catch (e) {
      if (e instanceof DiscordError) {
        if (e.code === 40032 || e.message.toLowerCase().includes("slow")) {
          pushToast(`Slowmode: ${e.message}`, "error");
        } else {
          pushToast(`Failed to send: ${e.message}`, "error");
        }
      } else {
        pushToast("Failed to send message", "error");
      }
    } finally {
      setSending(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (matchedCommands.length && slashQuery && spaceIdx < 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setCmdIndex((i) => Math.min(i + 1, matchedCommands.length - 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setCmdIndex((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === "Tab" && matchedCommands[Math.max(0, cmdIndex)]) {
        e.preventDefault();
        setText(`/${matchedCommands[Math.max(0, cmdIndex)].name} `);
        setCmdIndex(-1);
        return;
      }
      if (e.key === "Enter" && cmdIndex >= 0) {
        e.preventDefault();
        setText(`/${matchedCommands[cmdIndex].name} `);
        setCmdIndex(-1);
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      doSend();
    }
    if (e.key === "Escape" && replyTo) clearReplyTo();
  };

  const placeholder = canSend
    ? isDM
      ? `Message ${channel.recipients?.[0] ? "@" + displayNameOf(channel.recipients[0]) : ""}`
      : `Message #${channel.name ?? ""}`
    : "You do not have permission to send messages in this channel.";

  return (
    <div className="relative shrink-0">
      {/* slash autocomplete */}
      {slashActive && spaceIdx < 0 && matchedCommands.length > 0 && (
        <div
          className="menu__e3444d"
          style={{
            position: "absolute",
            bottom: "100%",
            left: 8,
            right: 8,
            marginBottom: 8,
            maxHeight: 288,
            overflowY: "auto",
            borderRadius: 8,
            background: "var(--background-surface-high)",
            border: "1px solid var(--border-subtle)",
            boxShadow: "var(--shadow-elevation-high)",
            padding: 6,
            zIndex: 20,
          }}
        >
          <div className="eyebrow__5126c" style={{ padding: "4px 8px", color: "var(--interactive-muted)", textTransform: "none", fontWeight: 500 }}>
            {channel.guild_id ? "Guild Commands" : "Commands"} — matching /{slashQuery}
          </div>
          {matchedCommands.map((c, i) => (
            <button
              key={c.id}
              onMouseEnter={() => setCmdIndex(i)}
              onClick={() => {
                setText(`/${c.name} `);
                taRef.current?.focus();
              }}
              className="menuItem_ce8328"
              style={{
                display: "flex",
                width: "100%",
                alignItems: "flex-start",
                gap: 8,
                borderRadius: 4,
                padding: "6px 8px",
                textAlign: "left",
                cursor: "pointer",
                border: "none",
                background: i === Math.max(0, cmdIndex) ? "var(--background-mod-hover)" : "transparent",
              }}
            >
              <span className="text-sm/semibold__6ec1a" style={{ flexShrink: 0, marginTop: 2, color: "var(--text-default)" }}>/{c.name}</span>
              <span className="text-sm/normal__6ec1a" style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--text-muted)" }}>
                {c.description}
              </span>
            </button>
          ))}
          <div className="text-xxs/normal__6ec1a" style={{ padding: "4px 8px", color: "var(--interactive-muted)" }}>
            Tab to complete · arguments are passed positionally · quotes group words
          </div>
        </div>
      )}

      {/* selected command hint */}
      {selectedCommand && (
        <div
          style={{
            marginBottom: -8,
            marginInline: 8,
            display: "flex",
            alignItems: "center",
            gap: 8,
            borderTopLeftRadius: 8,
            borderTopRightRadius: 8,
            background: "var(--background-base-lowest)",
            border: "1px solid var(--border-subtle)",
            borderBottom: "none",
            padding: "8px 12px",
            position: "relative",
            zIndex: 1,
          }}
        >
          <ChevronRight className="h-4 w-4" style={{ color: "var(--interactive-muted)" }} />
          <span className="text-sm/semibold__6ec1a" style={{ color: "var(--text-default)" }}>/{selectedCommand.name}</span>
          <span className="text-sm/normal__6ec1a truncate" style={{ color: "var(--text-muted)" }}>{selectedCommand.description}</span>
        </div>
      )}

      {/* reply bar */}
      {replyTo && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginInline: 8,
            padding: "8px 12px",
            background: "var(--background-base-lowest)",
            border: "1px solid var(--border-subtle)",
            borderBottom: "none",
            borderTopLeftRadius: 8,
            borderTopRightRadius: 8,
            fontSize: 13,
            color: "var(--text-muted)",
            position: "relative",
            zIndex: 1,
          }}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            Replying to
            <img src={avatarUrl(replyTo.author, 32)} alt="" className="h-4 w-4 rounded-full" loading="lazy" />
            <span style={{ fontWeight: 600, color: "var(--interactive-active)" }}>
              {replyTo.member?.nick ?? displayNameOf(replyTo.author)}
            </span>
          </span>
          <button
            onClick={clearReplyTo}
            aria-label="Cancel reply"
            style={{ background: "none", border: "none", cursor: "pointer", padding: 2, color: "var(--interactive-normal)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* attachment previews */}
      {files.length > 0 && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            marginInline: 8,
            padding: 12,
            background: "var(--background-base-lowest)",
            border: "1px solid var(--border-subtle)",
            borderBottom: "none",
            borderTopLeftRadius: replyTo ? 0 : 8,
            borderTopRightRadius: replyTo ? 0 : 8,
            position: "relative",
            zIndex: 1,
          }}
        >
          {files.map((f, i) => (
            <div
              key={i}
              style={{
                position: "relative",
                width: 190,
                borderRadius: 8,
                background: "var(--background-surface-high)",
                border: "1px solid var(--border-subtle)",
                padding: 8,
              }}
            >
              <button
                onClick={() => setFiles((fs) => fs.filter((_, j) => j !== i))}
                aria-label={`Remove ${f.name}`}
                style={{
                  position: "absolute",
                  right: -6,
                  top: -6,
                  borderRadius: "50%",
                  background: "var(--background-surface-high)",
                  border: "1px solid var(--border-subtle)",
                  cursor: "pointer",
                  padding: 2,
                  color: "var(--interactive-normal)",
                }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
              <div className="flex items-center gap-2">
                <FileText className="h-7 w-7 shrink-0" style={{ color: "var(--interactive-normal)" }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm" style={{ color: "var(--text-default)" }}>{f.name}</span>
                  <span className="text-xs" style={{ color: "var(--text-muted)" }}>{(f.size / 1024).toFixed(1)} KB</span>
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="channelTextArea_f75fb0">
        <div className="channelTextArea__74017">
          <div className="scrollableContainer__74017">
            <div className="inner__74017" style={{ alignItems: "flex-end" }}>
              <Tooltip label={canAttach ? "Upload a File" : "You can't attach files here"}>
                <div className="buttonContainer__74017 attachButton__74017">
                  <button
                    onClick={() => (canAttach ? fileRef.current?.click() : pushToast("You can't attach files in this channel.", "error"))}
                    className="button__74017 emojiButton__74017"
                    aria-label="Upload a file"
                    disabled={!canSend}
                    style={{ display: "flex", alignItems: "center", justifyContent: "center", color: "var(--interactive-normal)", cursor: canSend ? "pointer" : "default" }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = "var(--interactive-hover)")}
                    onMouseLeave={(e) => (e.currentTarget.style.color = "var(--interactive-normal)")}
                  >
                    <Plus className="h-6 w-6" strokeWidth={2.2} />
                  </button>
                </div>
              </Tooltip>
              <input
                ref={fileRef}
                type="file"
                multiple
                hidden
                onChange={(e) => {
                  if (e.target.files) setFiles((f) => [...f, ...Array.from(e.target.files!)]);
                  e.target.value = "";
                }}
              />

              <textarea
                ref={taRef}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  if (canSend && !slashActive) maybeSendTyping(channel.id);
                }}
                onKeyDown={onKeyDown}
                rows={1}
                disabled={!canSend}
                placeholder={placeholder}
                aria-label="Message input"
                className="textArea__74017 slateTextArea_ec4baf"
                style={{
                  position: "static",
                  height: "auto",
                  minHeight: "var(--custom-channel-textarea-text-area-height, 44px)",
                  maxHeight: 220,
                  flex: 1,
                  padding: "11px 0",
                  background: "transparent",
                  border: "none",
                  outline: "none",
                  resize: "none",
                  color: "var(--text-default)",
                  fontSize: 16,
                  lineHeight: "22px",
                }}
              />

              <div className="buttons__74017">
                <div className="buttonContainer__74017">
                  <SmileButton onPick={onPickEmoji} disabled={!canSend} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SmileButton({ onPick, disabled }: { onPick: (p: EmojiPick) => void; disabled?: boolean }) {
  const [open, setOpen] = React.useState(false);
  return (
    <EmojiPicker
      open={open}
      onOpenChange={setOpen}
      onPick={(p) => {
        setOpen(false);
        onPick(p);
      }}
    >
      <button
        disabled={disabled}
        onClick={() => setOpen(true)}
        aria-label="Emoji"
        className="button__74017 emojiButton__74017"
        style={{ display: "flex", alignItems: "center", justifyContent: "center", color: "var(--interactive-normal)", cursor: disabled ? "default" : "pointer", border: "none", background: "none" }}
      >
        <Smile className="h-6 w-6" strokeWidth={2.2} />
      </button>
    </EmojiPicker>
  );
}
