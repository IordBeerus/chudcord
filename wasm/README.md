# chudcord — WebAssembly port (`wasm/`)

Discord, recompiled. This directory holds a full client port written in Rust
and compiled to WebAssembly: the Discord client protocol (REST + gateway),
the client-side state store and the whole UI are built from source and run
natively in the browser.

It is **not** the existing JS app wrapped in an iframe, and it does not load
Discord's remote app shell at runtime — there is no client JavaScript to
fetch beyond the committed build artifacts in `web/`.

## Architecture

```
wasm/
├── crates/
│   ├── chudcord-core/   # platform-agnostic client core
│   │   ├── models/      #   serde models: users, guilds, channels, messages
│   │   ├── rest.rs      #   typed REST layer (transport-agnostic)
│   │   ├── gateway.rs   #   gateway opcode state machine (pure logic)
│   │   └── store.rs     #   event store: READY/dispatch reduction
│   └── chudcord-wasm/   # browser shell (web-sys / wasm-bindgen)
│       ├── config.rs    #   endpoint mapping (?rest= ?gateway= ?port= ?intents=)
│       ├── bridge.rs    #   fetch transport implementing core::rest::Transport
│       ├── gateway_io.rs#   WebSocket pump, heartbeat + reconnect timers
│       ├── app.rs       #   login flow, dispatch wiring, render scheduling
│       └── ui.rs        #   DOM renderer (Discord-styled, no frameworks)
├── web/                 # static shell + committed build artifacts
└── scripts/build.sh     # cargo build + wasm-bindgen glue generation
```

The core crate has zero web dependencies — the same code can drive a native
client — while the shell crate contains only I/O and rendering.

## What is implemented

- Token login (`GET /users/@me`) with a Discord-styled login screen.
- Full gateway protocol: HELLO / IDENTIFY / RESUME, heartbeats with ack
  surveillance, reconnect with exponential backoff, INVALID_SESSION and
  RECONNECT handling, close-code 4004 logout.
- Store reduction of READY, GUILD_CREATE/UPDATE/DELETE,
  CHANNEL_CREATE/UPDATE/DELETE, MESSAGE_CREATE/UPDATE/DELETE.
- UI: guild rail, channel/DM sidebar, message list with per-user accent
  colors and timestamps, composer (Enter or button to send), optimistic
  send with WS-echo deduplication, toast errors, auto scroll.
- REST fills: channel history (50 messages) on open, message send.

## Build

```
cd wasm
rustup target add wasm32-unknown-unknown   # once
./scripts/build.sh                         # cargo build + wasm-bindgen
```

The generated glue (`web/chudcord.js`, `web/chudcord_bg.wasm`) is committed,
so the client runs from any static file server without a Rust toolchain:

```
cd wasm/web && python3 -m http.server 8080
# open http://localhost:8080
```

## Endpoints

Defaults mirror the DiscordBotClient web shim:

| What    | Default                                        |
| ------- | ---------------------------------------------- |
| REST    | same-origin `/api/v9` + `?XTransformPort=3033` |
| Gateway | same-origin `/?XTransformPort=3032` (the pipe) |

Query-string overrides point it anywhere else:

| Param     | Meaning                                          |
| --------- | ------------------------------------------------ |
| `?rest=`  | REST base, e.g. `https://discord.com/api/v9`     |
| `?port=`  | XTransformPort value for relative REST bases     |
| `?gateway=` | Explicit gateway URL, e.g. `wss://gateway.discord.gg/?v=9&encoding=json` |
| `?intents=` | Identify intent mask (default: guilds + guild messages + DMs, non-privileged) |

Example against real Discord:

```
http://localhost:8080/?rest=https://discord.com/api/v9&gateway=wss://gateway.discord.gg/%3Fv%3D9%26encoding%3Djson
```

## Notes

- Timestamps render in UTC (Discord API timestamps are UTC).
- Message content renders as plain text with newline preservation; mentions
  appear as raw `<@id>` tokens. Attachments/embeds render as compact
  placeholder lines.
- `MESSAGE_CONTENT` (privileged) is not requested by default; DM contents are
  always available, guild message contents depend on the account's enabled
  intents — pass `?intents=` to include 1<<15 if the account supports it.
