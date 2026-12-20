# Chudcord architecture

## Big picture

```
+--------------------------- browser ---------------------------+
|                                                                 |
|  web/index.html   web/main.js          web/styles.css           |
|  (static shell)   (wasm bootstrap)     (original theme)         |
|        |               |                                       |
|        +---------------+                                       |
|                | instantiate                                    |
|                v                                                |
|  +---------------------------------------------------------+   |
|  |                chudcord.wasm (Rust)                      |   |
|  |                                                          |   |
|  |  ui::login     token entry (bot / user)                  |   |
|  |  ui::shell     rail + sidebar + chat frame + members     |   |
|  |  ui::chat      message rows, composer, typing            |   |
|  |  ui::mod       dispatch glue: gateway events -> UI       |   |
|  |  format        markdown subset -> DOM nodes              |   |
|  |  state         guilds / channels / messages / members    |   |
|  |  gateway       wss: identify, resume, heartbeat, dispatch|   |
|  |  rest          fetch(): users, guilds, channels, messages |   |
|  +---------------------------------------------------------+   |
+-----------------------------------------------------------------+
        |                                   |
        | REST (https)                      | Gateway (wss)
        v                                   v
  discord.com/api/v10            gateway.discord.gg/?v=10
```

Both endpoints are configurable via `?api=` / `?gw=` so the same binary can
run against Discord or a compatible mock gateway during development.

## Module map

| Module          | Responsibility                                                       |
| --------------- | -------------------------------------------------------------------- |
| `src/lib.rs`    | `boot()` entry point, panic hook, `debug_state()` console helper      |
| `src/config.rs` | REST/gateway URLs from defaults or `?api=`/`?gw=` query params        |
| `src/model.rs`  | Tolerant serde models for the API subset                              |
| `src/rest.rs`   | `web_sys::fetch` client; `Bot `/bare token schemes; typed JSON decode |
| `src/gateway.rs`| WebSocket lifecycle: HELLO, identify/resume, heartbeats, backoff      |
| `src/state.rs`  | State store: guilds, channels, messages, members, typing, name cache  |
| `src/format.rs` | Content formatter -> DOM nodes (text-node based, XSS-safe by design)  |
| `src/ui/dom.rs` | Element helpers, CDN URL builders, trusted SVG icons                  |
| `src/ui/login.rs`  | Token form, storage-backed remember-me, auto-connect              |
| `src/ui/shell.rs`  | App layout, guild rail, sidebar, member list, user panel          |
| `src/ui/chat.rs`   | Message list, markdown rows, embeds, composer, pagination         |
| `src/ui/mod.rs`    | `dispatch()` event table, bootstrap REST snapshot, error handoff  |

## Data flow

1. `boot()` -> login screen. On submit, `GET /users/@me` validates the token
   (bot tokens are sent with the `Bot ` prefix, user tokens bare).
2. On success: shell renders, `bootstrap_after_login` opens the gateway and
   fetches `GET /users/@me/guilds`, `GET /users/@me/channels` (DMs) and
   `GET /guilds/:id/channels` per guild, then opens the first text channel.
3. Gateway events mutate `State`; `ui::dispatch` translates them into
   targeted DOM updates (append/replace/remove single nodes) instead of
   full re-renders.
4. Sending a message POSTs to `/channels/:id/messages`; the gateway echo is
   deduplicated by message id through `State::upsert_message`.

## Gateway protocol coverage

| Opcode         | Handling                                                     |
| -------------- | ------------------------------------------------------------ |
| HELLO (10)     | store heartbeat interval, start interval timer                |
| IDENTIFY (2)   | token + intents (guilds, guild messages, DMs, message content)|
| RESUME (6)     | replay after reconnect when session id + seq are known        |
| HEARTBEAT (1)  | sent on negotiated interval with last sequence number         |
| RECONNECT (7)  | close socket; `on_close` schedules resume with backoff        |
| INVALID_SESSION(9) | drop session when not resumable, reconnect                |
| DISPATCH (0)   | see table below                                               |

Dispatch events handled: `READY`, `RESUMED`, `MESSAGE_CREATE`,
`MESSAGE_UPDATE`, `MESSAGE_DELETE`, `GUILD_CREATE`, `GUILD_DELETE`,
`CHANNEL_CREATE`, `CHANNEL_UPDATE`, `CHANNEL_DELETE`, `TYPING_START`,
`USER_UPDATE`.

Close code 4004 (authentication failed) surfaces the login screen with an
error instead of retrying forever.

## REST endpoints used

- `GET /users/@me`
- `GET /users/@me/guilds`
- `GET /users/@me/channels`
- `GET /guilds/:id/channels`
- `GET /guilds/:id/members?limit=200` (member panel; degrades gracefully on 403)
- `GET /channels/:id/messages?limit=50[&before=...]`
- `POST /channels/:id/messages`

## Build and deploy pipeline

- `scripts/install-wasm-bindgen.sh` - resolves the `wasm-bindgen` version
  from `Cargo.lock` and installs the matching CLI release, eliminating the
  version-drift failure mode.
- `scripts/build-dist.sh` - copies the static shell and runs
  `wasm-bindgen --target web` to produce `dist/` (plus `.nojekyll`).
- `ops/ci.yml` - fmt + clippy (`-D warnings`) + release build. Ships under
  `ops/` (see the note in the file) because publishing requires a token
  with the `workflow` scope to create `.github/workflows/*`; move it there
  to activate.
- `ops/deploy.yml` - the Actions-based Pages pipeline, same story.
- Pages today: the `dist/` output is published to the `gh-pages` branch
  (branch-based Pages deployment).

## Concurrency model

Everything runs on the wasm main thread. Event handlers and async REST
flows run in `spawn_local` microtasks; shared state lives in
`Rc<RefCell<App>>`. The borrow discipline is simple and enforced by design:

- never hold a `RefCell` borrow across an `.await` (clone `Rest`/payloads
  out first),
- UI functions borrow once at the top and hand `&mut App` / `&App` down.

The gateway owns its websocket and heartbeat closures; dropping `Gateway`
(in `Drop`) clears listeners and timers, so replacing or resetting the
connection never leaks sockets.
