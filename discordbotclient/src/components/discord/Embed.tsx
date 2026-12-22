"use client";

// Rich embed renderer — Discord's own embed modules (__299eb container + __623de grid).

import React from "react";
import type { APIEmbed } from "@/lib/discord/types";
import { MarkdownText, EMPTY_CTX, type MdResolverCtx } from "./MarkdownText";
import { colorIntToHex, fmtMessageHeader } from "@/lib/discord/utils";

function EmbedImage({ url, w, h }: { url: string; w?: number | null; h?: number | null }) {
  const maxW = Math.min(400, w ?? 400);
  const maxH = Math.min(300, h ?? 300);
  const scale = Math.min(1, maxW / (w ?? maxW), maxH / (h ?? maxH));
  const width = w && h ? w * scale : maxW;
  return (
    <div className="embedImage__623de" style={{ width, marginTop: 16 }}>
      <img
        src={url}
        alt=""
        loading="lazy"
        className="h-auto w-full cursor-pointer object-cover"
        style={{ borderRadius: 4 }}
        onClick={() => window.open(url, "_blank")}
      />
    </div>
  );
}

export function Embed({ embed, ctx = EMPTY_CTX }: { embed: APIEmbed; ctx?: MdResolverCtx }) {
  const color = colorIntToHex(embed.color);
  return (
    <div className="embedContainer__299eb" style={{ marginTop: 4 }}>
      <div
        className="embed__299eb embedFull__623de"
        style={{
          maxWidth: 520,
          borderRadius: 4,
          background: "var(--background-base-lower)",
          display: "flex",
          overflow: "hidden",
          ...(color ? { borderInlineStart: `4px solid ${color}` } : {}),
        }}
      >
        <div className="grid__623de" style={{ padding: "8px 16px 16px", gap: "8px 16px", flex: 1, minWidth: 0 }}>
          {/* author */}
          {embed.author && (
            <div className="embedAuthor__623de" style={{ display: "flex", alignItems: "center", gap: 8, gridColumn: "1 / span 2" }}>
              {embed.author.icon_url && (
                <img
                  src={embed.author.icon_url}
                  alt=""
                  className="embedAuthorIcon__623de"
                  style={{ width: 24, height: 24, borderRadius: "50%", objectFit: "cover" }}
                  loading="lazy"
                />
              )}
              {embed.author.url ? (
                <a href={embed.author.url} target="_blank" rel="noreferrer" className="embedAuthorName__623de embedAuthorNameLink__623de">
                  {embed.author.name}
                </a>
              ) : (
                <span className="embedAuthorName__623de">{embed.author.name}</span>
              )}
            </div>
          )}

          {/* title */}
          {embed.title &&
            (embed.url ? (
              <a
                href={embed.url}
                target="_blank"
                rel="noreferrer"
                className="embedTitle__623de embedTitleLink__623de embedMargin__623de"
                style={{ gridColumn: "1 / span 2" }}
              >
                {embed.title}
              </a>
            ) : (
              <div className="embedTitle__623de embedMargin__623de" style={{ gridColumn: "1 / span 2" }}>
                {embed.title}
              </div>
            ))}

          {/* description */}
          {embed.description && (
            <div className="embedDescription__623de embedMargin__623de" style={{ gridColumn: "1 / span 2" }}>
              <MarkdownText content={embed.description} ctx={ctx} compact />
            </div>
          )}

          {/* fields */}
          {embed.fields && embed.fields.length > 0 && (
            <div className="embedFields__623de" style={{ gridColumn: "1 / span 2" }}>
              {embed.fields.map((f, i) => (
                <div key={i} className="embedField__623de" style={f.inline === false ? { gridColumn: "1 / span 12" } : undefined}>
                  <div className="embedFieldName__623de">{f.name}</div>
                  <div className="embedFieldValue__623de">
                    <MarkdownText content={f.value} ctx={ctx} compact />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* image */}
          {embed.image && (
            <div style={{ gridColumn: "1 / span 2" }}>
              <EmbedImage url={embed.image.url} w={embed.image.width} h={embed.image.height} />
            </div>
          )}

          {/* footer */}
          {(embed.footer || embed.timestamp) && (
            <div className="embedFooter__623de embedMargin__623de" style={{ display: "flex", alignItems: "center", gap: 8, gridColumn: "1 / span 2" }}>
              {embed.footer?.icon_url && (
                <img
                  src={embed.footer.icon_url}
                  alt=""
                  className="embedFooterIcon__623de"
                  style={{ width: 20, height: 20, borderRadius: "50%", objectFit: "cover" }}
                  loading="lazy"
                />
              )}
              {embed.footer && <span className="embedFooterText__623de">{embed.footer.text}</span>}
              {embed.footer && embed.timestamp && <span className="embedFooterSeparator__623de">•</span>}
              {embed.timestamp && <span className="embedFooterText__623de">{fmtMessageHeader(new Date(embed.timestamp))}</span>}
            </div>
          )}
        </div>

        {/* thumbnail */}
        {embed.thumbnail && (
          <div className="embedThumbnail__623de" style={{ flexShrink: 0, alignSelf: "flex-start", padding: 16 }}>
            <img
              src={embed.thumbnail.url}
              alt=""
              loading="lazy"
              style={{ maxWidth: 80, maxHeight: 80, cursor: "pointer", borderRadius: 4, objectFit: "cover" }}
              onClick={() => window.open(embed.thumbnail!.url, "_blank")}
            />
          </div>
        )}
      </div>

      {/* video preview */}
      {embed.video?.url && !embed.image && (
        <div style={{ padding: "0 16px 16px" }}>
          <video src={embed.video.url} controls className="embedVideo__623de" style={{ maxHeight: 300, maxWidth: 400, borderRadius: 4 }} />
        </div>
      )}
    </div>
  );
}
