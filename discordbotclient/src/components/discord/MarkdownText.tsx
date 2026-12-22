"use client";

// Discord-flavored markdown renderer (mentions, emoji, timestamps, spoilers, etc.)
// DOM classes are Discord's own markup module (__75297) + shared spoiler/mention classes.

import React from "react";
import { cn } from "@/lib/utils";
import type { APIChannel, APIEmoji, APIGuildMember, APIRole, APIUser } from "@/lib/discord/types";
import { emojiUrl, fmtTimestampTag, displayNameOf } from "@/lib/discord/utils";

export interface MdResolverCtx {
  users: Record<string, APIUser>;
  members: Record<string, APIGuildMember>;
  roles: Record<string, APIRole>;
  channels: Record<string, APIChannel>;
  meId: string;
}

export const EMPTY_CTX: MdResolverCtx = { users: {}, members: {}, roles: {}, channels: {}, meId: "" };

const INLINE_RE =
  /(`[^`\n]+`)|(\|\|(?:(?!\|\|)[\s\S])+\|\|)|(<@!?(\d+)>)|(<@&(\d+)>)|(<#(\d+)>)|(<(:|a:)([A-Za-z0-9_~]+):(\d+)>)|(<t:(\d+)(?::([tTdDfFR]))?>)|(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))|(\*\*\*([\s\S]+?)\*\*\*)|(\*\*([\s\S]+?)\*\*)|(__([\s\S]+?)__)|(~~([\s\S]+?)~~)|(\*([^*\n]+?)\*)|(_([^_\n]+?)_)|(https?:\/\/[^\s<>()]+[^\s<>()`.,;:!?"'\]])/g;

function isEmojiOnly(content: string): boolean {
  const stripped = content
    .replace(/<a?:[A-Za-z0-9_~]+:\d+>/g, "E")
    .replace(/[\s\u200d\ufe0f]/g, "");
  if (!stripped || stripped.length > 6) return false;
  const picto = stripped.replace(/E/g, "").length;
  return picto === 0 || /^[\p{Extended_Pictographic}\p{Emoji_Presentation}]+$/u.test(stripped);
}

function Spoiler({ children }: { children: React.ReactNode }) {
  const [shown, setShown] = React.useState(false);
  return (
    <span
      onClick={(e) => {
        e.stopPropagation();
        setShown(true);
      }}
      className={cn("spoilerMarkdownContent__299eb", !shown && "hidden__299eb")}
    >
      {children}
    </span>
  );
}

function Mention({ children, me }: { children: React.ReactNode; me?: boolean }) {
  return (
    <span
      className="mention__23463"
      style={{
        background: me ? "rgba(250,166,26,0.25)" : "color-mix(in srgb, var(--brand-500) 30%, transparent)",
        color: me ? "var(--yellow-300)" : "var(--brand-300)",
        borderRadius: 3,
        padding: "0 2px",
        cursor: "pointer",
        fontWeight: 500,
      }}
    >
      {children}
    </span>
  );
}

function CustomEmoji({ emoji, large }: { emoji: APIEmoji; large?: boolean }) {
  const url = emojiUrl(emoji, large ? 64 : 22);
  if (!url) return <span>:{emoji.name}:</span>;
  return (
    <img
      src={url}
      alt={`:${emoji.name}:`}
      title={`:${emoji.name}:`}
      loading="lazy"
      draggable={false}
      className={cn("emoji", large && "jumboable")}
    />
  );
}

function inline(text: string, ctx: MdResolverCtx, keyPrefix: string, large: boolean): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let last = 0;
  let i = 0;
  const re = new RegExp(INLINE_RE.source, "g"); // fresh instance: inline() recurses
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const [full, code, spoiler, userMention, userId, roleMention, roleId, chanMention, chanId, customEmoji, anim, emojiName, emojiId, tsTag, tsUnix, tsStyle, mdLinkFull, mdLinkText, mdLinkUrl, boldItalic, biInner, bold, bInner, underline, uInner, strike, sInner, italic, iInner, italic2, i2Inner, url] = m;
    const key = `${keyPrefix}-${i++}`;

    if (code) {
      out.push(
        <code key={key} className="inline">
          {code.slice(1, -1)}
        </code>
      );
    } else if (spoiler) {
      out.push(<Spoiler key={key}>{inline(spoiler.slice(2, -2), ctx, key, large)}</Spoiler>);
    } else if (userMention) {
      const uid = userId!;
      const member = ctx.members[uid];
      const user = member?.user ?? ctx.users[uid];
      const name = member?.nick ?? (user ? displayNameOf(user) : "Unknown User");
      out.push(
        <Mention key={key} me={uid === ctx.meId}>
          @{name}
        </Mention>
      );
    } else if (roleMention) {
      const role = ctx.roles[roleId!];
      out.push(
        <Mention key={key} me={false}>
          @{role?.name ?? "unknown-role"}
        </Mention>
      );
    } else if (chanMention) {
      const ch = ctx.channels[chanId!];
      out.push(
        <Mention key={key}>#{ch?.name ?? "unknown"}</Mention>
      );
    } else if (customEmoji) {
      out.push(<CustomEmoji key={key} emoji={{ id: emojiId!, name: emojiName!, animated: anim === "a:" }} large={large} />);
    } else if (tsTag) {
      out.push(<span key={key}>{fmtTimestampTag(Number(tsUnix), tsStyle ?? "f")}</span>);
    } else if (mdLinkFull) {
      out.push(
        <a key={key} href={mdLinkUrl} target="_blank" rel="noreferrer noopener">
          {inline(mdLinkText, ctx, key, large)}
        </a>
      );
    } else if (boldItalic) {
      out.push(
        <strong key={key}>
          <em>{inline(biInner, ctx, key, large)}</em>
        </strong>
      );
    } else if (bold) {
      out.push(<strong key={key}>{inline(bInner, ctx, key, large)}</strong>);
    } else if (underline) {
      out.push(<u key={key}>{inline(uInner, ctx, key, large)}</u>);
    } else if (strike) {
      out.push(<s key={key}>{inline(sInner, ctx, key, large)}</s>);
    } else if (italic) {
      out.push(<em key={key}>{inline(iInner, ctx, key, large)}</em>);
    } else if (italic2) {
      out.push(<em key={key}>{inline(i2Inner, ctx, key, large)}</em>);
    } else if (url) {
      out.push(
        <a key={key} href={url} target="_blank" rel="noreferrer noopener">
          {url}
        </a>
      );
    }
    last = m.index + full.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const CODEBLOCK_RE = /```(?:(\w+)\n)?([\s\S]*?)```/g;

export function MarkdownText({
  content,
  ctx = EMPTY_CTX,
  className,
  compact,
}: {
  content: string;
  ctx?: MdResolverCtx;
  className?: string;
  compact?: boolean;
}) {
  const large = !compact && isEmojiOnly(content);

  // extract code blocks
  const blocks: { lang: string | null; code: string; idx: number }[] = [];
  let text = content.replace(CODEBLOCK_RE, (_m, lang, code, idx) => {
    blocks.push({ lang: lang ?? null, code: code.replace(/\n$/, ""), idx });
    return `\u0000CB${blocks.length - 1}\u0000`;
  });

  // block-level: split lines, handle quotes / headers / lists
  const lines = text.split("\n");
  const out: React.ReactNode[] = [];
  let quote: string[] = [];
  let list: string[] = [];

  const flushQuote = (k: string) => {
    if (quote.length) {
      out.push(
        <blockquote key={k} className="blockquoteContainer__75297">
          <span className="blockquoteDivider__75297" />
          <div className="min-w-0 flex-1">
            {quote.map((l, i) => (
              <div key={i} className={cn(large && "text-3xl leading-snug")}>
                {inline(l, ctx, `${k}-q${i}`, large)}
              </div>
            ))}
          </div>
        </blockquote>
      );
      quote = [];
    }
  };
  const flushList = (k: string) => {
    if (list.length) {
      out.push(
        <ul key={k} className="list__75297">
          {list.map((l, i) => (
            <li key={i}>{inline(l, ctx, `${k}-l${i}`, large)}</li>
          ))}
        </ul>
      );
      list = [];
    }
  };

  lines.forEach((line, li) => {
    const key = `l${li}`;
    if (line.startsWith("> ") || line === ">") {
      flushList(key);
      quote.push(line.replace(/^> ?/, ""));
      return;
    }
    flushQuote(key);
    if (line.startsWith("- ") || line.startsWith("* ")) {
      list.push(line.slice(2));
      return;
    }
    flushList(key);
    if (line.startsWith("### ")) {
      out.push(
        <div key={key} className="header__43313">
          {inline(line.slice(4), ctx, key, large)}
        </div>
      );
    } else if (line.startsWith("## ")) {
      out.push(
        <div key={key} className="header__43313">
          {inline(line.slice(3), ctx, key, large)}
        </div>
      );
    } else if (line.startsWith("# ")) {
      out.push(
        <div key={key} className="header__43313">
          {inline(line.slice(2), ctx, key, large)}
        </div>
      );
    } else if (line.startsWith("-# ")) {
      out.push(
        <div key={key} className="eyebrow__5126c">
          {inline(line.slice(3), ctx, key, large)}
        </div>
      );
    } else if (line.trim() === "" && out.length > 0 && li !== lines.length - 1) {
      out.push(<div key={key} className="h-2" />);
    } else {
      const cbMatch = /^.*\u0000CB(\d+)\u0000.*$/.exec(line);
      if (cbMatch) {
        // line contains a code block (possibly with surrounding text)
        const parts = line.split(/\u0000CB(\d+)\u0000/);
        parts.forEach((part, pi) => {
          if (pi % 2 === 1) {
            const b = blocks[Number(part)];
            out.push(
              <pre key={`${key}-cb${pi}`} className="codeContainer__75297">
                {b.lang && <div className="eyebrow__5126c">{b.lang}</div>}
                <code className="codeLine__75297">{b.code}</code>
              </pre>
            );
          } else if (part) {
            out.push(
              <div key={`${key}-t${pi}`} className={cn(large && "text-3xl leading-snug")}>
                {inline(part, ctx, `${key}-t${pi}`, large)}
              </div>
            );
          }
        });
      } else {
        out.push(
          <div key={key} className={cn(large && "text-4xl leading-normal")}>
            {inline(line, ctx, key, large)}
          </div>
        );
      }
    }
  });
  flushQuote("end-q");
  flushList("end-l");

  return (
    <div className={cn("markup__75297", className)} style={large ? { fontSize: "inherit" } : undefined}>
      {out}
    </div>
  );
}

export function renderEmojiOnlyLarge(content: string) {
  return isEmojiOnly(content);
}
