"use client";

// Chat header bar with pins, search, member list toggle
// DOM mirrors the real Discord client shell exactly:
//   section.title_f75fb0
//     > .container__9293f.themed__9293f (49px header bar, themed background, bottom border)
//       > .upperContainer__9293f
//         > .children__9293f  — icon wrapper + channel name + .topic__6ec1a
//         > .toolbar__9293f   — .iconWrapper__9293f.clickable__9293f buttons, .divider__9293f,
//                               .search__49676 > .searchBar__6ae25 > .container__0e476 input box

import React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Bell, Pin, Users, Search, Inbox, HelpCircle, AtSign, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";
import type { APIChannel, GuildState } from "@/lib/discord/types";
import { ChannelType } from "@/lib/discord/constants";
import { useStore } from "@/lib/discord/store";
import { rest } from "@/lib/discord/rest";
import { displayNameOf, fmtDayDivider } from "@/lib/discord/utils";
import { ChannelIcon, Tooltip, Spinner } from "./common";

export function ChatHeader({ channel, guild }: { channel: APIChannel; guild?: GuildState }) {
  const memberListOpen = useStore((s) => s.memberListOpen);
  const toggleMemberList = useStore((s) => s.toggleMemberList);
  const pushToast = useStore((s) => s.pushToast);
  const isDM = channel.type === ChannelType.DM || channel.type === ChannelType.GROUP_DM;
  const [pinsOpen, setPinsOpen] = React.useState(false);
  const [pins, setPins] = React.useState<{ message: import("@/lib/discord/types").APIMessage; pinned_at?: string }[] | null>(null);
  const [pinsLoading, setPinsLoading] = React.useState(false);

  const fetchPins = async () => {
    setPinsLoading(true);
    try {
      const res = await rest.getPins(channel.id);
      if (Array.isArray(res)) setPins(res.map((m) => ({ message: m })));
      else setPins(res.items ?? []);
    } catch {
      setPins([]);
    } finally {
      setPinsLoading(false);
    }
  };

  const name = isDM
    ? channel.recipients?.[0]
      ? displayNameOf(channel.recipients[0])
      : "Direct Message"
    : channel.name ?? "";

  return (
    <section className="title_f75fb0">
      <div className="container__9293f themed__9293f">
        <div className="upperContainer__9293f">
          <div className="children__9293f">
            <h3 className="titleWrapper__9293f">
              <div className="title__9293f">
                <div className="iconWrapper__9293f channelIcon__9293f" aria-hidden="true">
                  {isDM ? (
                    channel.type === ChannelType.GROUP_DM ? (
                      <UsersRound className="icon__9293f" />
                    ) : (
                      <AtSign className="icon__9293f" />
                    )
                  ) : (
                    <ChannelIcon channel={channel} className="icon__9293f" />
                  )}
                </div>
                <h1 className="channelName_f75fb0 text-md/semibold__6ec1a defaultColor__5345c">{name}</h1>
              </div>
            </h3>
            {channel.topic && (
              <div className="topic__6ec1a text-sm/normal__6ec1a" title={channel.topic ?? ""}>
                {channel.topic}
              </div>
            )}
          </div>

          <div className="toolbar__9293f">
            <Tooltip label="Notification Settings">
              <div
                className="iconWrapper__9293f clickable__9293f"
                role="button"
                tabIndex={0}
                aria-label="Notification settings"
                onClick={() => pushToast("Notification settings aren't available for bots.")}
              >
                <Bell className="icon__9293f" />
              </div>
            </Tooltip>

            <PopoverPrimitive.Root
              open={pinsOpen}
              onOpenChange={(o) => {
                setPinsOpen(o);
                if (o) {
                  setPins(null);
                  fetchPins();
                }
              }}
            >
              <Tooltip label="Pinned Messages">
                <PopoverPrimitive.Trigger asChild>
                  <div
                    className="iconWrapper__9293f clickable__9293f"
                    role="button"
                    tabIndex={0}
                    aria-label="Pinned messages"
                  >
                    <Pin className="icon__9293f" />
                  </div>
                </PopoverPrimitive.Trigger>
              </Tooltip>
              <PopoverPrimitive.Portal>
                <PopoverPrimitive.Content
                  side="bottom"
                  align="end"
                  sideOffset={8}
                  className="z-[250] max-h-[420px] w-[420px] overflow-y-auto rounded-md bg-dc-menu p-2.5 shadow-2xl dc-scroll dc-fade-up"
                  style={{ border: "1px solid rgba(255,255,255,0.06)" }}
                >
                  <div className="mb-2 text-xs font-bold uppercase tracking-wide text-dc-muted">Pinned Messages</div>
                  {pinsLoading ? (
                    <div className="flex justify-center py-6">
                      <Spinner size={24} />
                    </div>
                  ) : !pins || pins.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 py-8 text-center">
                      <Pin className="h-8 w-8 text-dc-muted" />
                      <p className="text-sm font-semibold text-dc-header">No pinned messages in this channel… yet.</p>
                      <p className="text-xs text-dc-muted">Every important conversation deserves a pin.</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {pins.map(({ message }) => (
                        <button
                          key={message.id}
                          onClick={() => {
                            setPinsOpen(false);
                            if (guild?.channels[message.channel_id] && message.channel_id !== channel.id) {
                              useStore.getState().selectChannel(message.channel_id);
                            }
                            useStore.getState().fetchAround(message.channel_id, message.id);
                            useStore.getState().setJumpTarget({
                              channelId: message.channel_id,
                              messageId: message.id,
                              n: Date.now(),
                            });
                          }}
                          className="flex w-full flex-col rounded-lg bg-dc-chat p-3 text-left transition hover:bg-dc-hover"
                        >
                          <span className="text-sm font-semibold text-dc-header">
                            {displayNameOf(message.author)}
                            <span className="ml-2 text-xs font-normal text-dc-muted">
                              {fmtDayDivider(new Date(message.timestamp))}
                            </span>
                          </span>
                          <span className="mt-0.5 line-clamp-2 text-sm text-dc-text">
                            {message.content || (message.attachments?.length ? "📎 Attachment" : "Embed")}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </PopoverPrimitive.Content>
              </PopoverPrimitive.Portal>
            </PopoverPrimitive.Root>

            {!isDM && (
              <Tooltip label={memberListOpen ? "Hide Member List" : "Show Member List"}>
                <div
                  className={cn("iconWrapper__9293f clickable__9293f", memberListOpen && "selected__9293f")}
                  role="button"
                  tabIndex={0}
                  aria-label="Toggle member list"
                  onClick={toggleMemberList}
                >
                  <Users className="icon__9293f" />
                </div>
              </Tooltip>
            )}

            <div className="divider__9293f" />

            <Tooltip label="Search">
              <div
                className="search__49676"
                role="button"
                tabIndex={0}
                aria-label="Search (not available)"
                onClick={() => pushToast("Search isn't available in this client yet.")}
              >
                <div className="searchBar__6ae25">
                  <div className="searchContainer__6ae25">
                    <div className="container__0e476 small__0e476">
                      <div className="inner__0e476">
                        <input
                          placeholder="Search"
                          className="input__0e476"
                          readOnly
                          aria-label="Search (not available)"
                        />
                        <div className="iconLayout__0e476 small__0e476">
                          <div className="iconContainer__0e476">
                            <Search className="icon__0e476 visible__0e476" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </Tooltip>

            <div className="divider__9293f" />

            <Tooltip label="Inbox">
              <div
                className="iconWrapper__9293f clickable__9293f"
                role="button"
                tabIndex={0}
                aria-label="Inbox"
                onClick={() => pushToast("Your inbox is empty.")}
              >
                <Inbox className="icon__9293f" />
              </div>
            </Tooltip>
            <Tooltip label="Help">
              <div
                className="iconWrapper__9293f clickable__9293f"
                role="button"
                tabIndex={0}
                aria-label="Help"
                onClick={() => pushToast("Bots can't contact Discord support — but you knew that.")}
              >
                <HelpCircle className="icon__9293f" />
              </div>
            </Tooltip>
          </div>
        </div>
      </div>
    </section>
  );
}
