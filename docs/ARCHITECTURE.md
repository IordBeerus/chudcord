# ChudCord architecture

## Big picture

```
+---------------------------- browser ----------------------------+
|                                                                 |
|  web/index.html, web/classic.html   (Classic shell)             |
|  web/classic-main.js  -> loads pkg/chudcord.js, calls boot_classic()
|  web/classic-bridge.js -> files, GIF search, mic/screen capture |
|  web/classic/data/*.js -> static catalog (cosmetics, badges)    |
|        |                                                        |
|        v  instantiate                                           |
|  +----------------------------------------------------------+   |
|  |              chudcord.wasm (Rust, src/classic)           |   |
|  |                                                          |   |
|  |  mod         App state, routing, render_all              |   |
|  |  render      rail, sidebar, chat, members, voice, calls  |   |
|  |  actions     event table and feature logic               |   |
|  |  pages       Settings, Profile studio, Shop, Nitro, ...  |   |
|  |  overlays    overlays, modals, menus, pickers, toasts    |   |
|  |  state       localStorage store (rustcord-web-v2)        |   |
|  |  online      optional accounts, REST, WebSocket sync     |   |
|  |  data        reads the static catalog via CC_DATA        |   |
|  +----------------------------------------------------------+   |
+-----------------------------------------------------------------+
        |
        | optional: REST + /ws to a ChudCord chat server
        v
  offline demo workspace by default
```

## Classic module map

| Module                    | Responsibility                                                       |
| ------------------------- | -------------------------------------------------------------------- |
| `src/classic/mod.rs`      | `boot_classic()`, `App` and `Online` structs, overlays, routing, `render_all()` |
| `src/classic/render.rs`   | HTML for the server rail, channel sidebar, friends home, chat view, members, voice/stage tiles, DM calls, forums and threads |
| `src/classic/actions.rs`  | Click/input action table: messages, threads, friends, voice controls, server settings, studio, shop, backups |
| `src/classic/pages.rs`    | Large pages: Settings, Edit Profile studio, Shop, Discover, What's New, Events, Boost, Quests, Nitro, Server Settings |
| `src/classic/overlays.rs` | Overlay, modal, context menu and picker rendering, online account dialog |
| `src/classic/online.rs`   | Optional online mode: register/login, REST calls, `/ws` socket, sync |
| `src/classic/state.rs`    | Persistent local state (`rustcord-web-v2`), demo seed data, migrations |
| `src/classic/data.rs`     | Reads the catalog globals exposed by `web/classic-bridge.js`         |
| `web/classic-main.js`     | Module bootstrap; exposes bridge callbacks and calls `boot_classic()` |
| `web/classic-bridge.js`   | Browser helpers: file read, GIF search, mic/screen capture, sidebar resize, and the `CC_DATA` catalog object |
| `web/classic.css`         | Classic stylesheet                                                   |
| `web/classic/data/`       | Catalog data: badges, cosmetics, changelog, install data, live keys  |
| `web/assets/`             | Apple Color Emoji font, badge licences, favicon                      |

The root page (`web/index.html`) and `web/classic.html` both load the Classic
shell.

### Data flow

1. `classic-main.js` initializes the wasm module and calls `boot_classic()`.
2. `boot_classic()` creates `App`, loads the saved workspace from
   `localStorage` (or seeds the demo server "ChudCord HQ" on first run), and
   renders the shell into `#app`.
3. User input reaches `actions::handle` through one delegated click/input
   listener on the document. Actions change `App` state, save when needed and
   re-render the affected regions (`render_all`, `refresh`, `render_layers`).
4. The optional online mode adds REST calls (`online.rs`) and a WebSocket at
   `/ws`; remote events are merged into the local state.

## Legacy token client

The repository also keeps the earlier Discord API client, compiled into the
same wasm module and booted by `web/main.js` (`boot()`; no page loads it at the
moment):

| Module             | Responsibility                                                       |
| ------------------ | -------------------------------------------------------------------- |
| `src/lib.rs`       | `boot()` entry point, panic hook, `debug_state()` console helper      |
| `src/config.rs`    | REST/gateway URLs from defaults or `?api=`/`?gw=` query params        |
| `src/model.rs`     | Tolerant serde models for the API subset                              |
| `src/rest.rs`      | `web_sys::fetch` client; `Bot `/bare token schemes; typed JSON decode |
| `src/gateway.rs`   | WebSocket lifecycle: HELLO, identify/resume, heartbeats, backoff      |
| `src/state.rs`     | State store: guilds, channels, messages, members, typing, name cache  |
| `src/format.rs`    | Content formatter -> DOM nodes (text-node based, XSS-safe by design)  |
| `src/ui/login.rs`  | Token form, storage-backed remember-me, auto-connect, Classic link    |
| `src/ui/shell.rs`  | App layout, guild rail, sidebar, member list, user panel              |
| `src/ui/chat.rs`   | Message list, markdown rows, embeds, composer, pagination             |
| `src/ui/mod.rs`    | `dispatch()` event table, bootstrap REST snapshot, error handoff      |

Gateway opcodes handled: HELLO, IDENTIFY, RESUME, HEARTBEAT, RECONNECT,
INVALID_SESSION and DISPATCH for `READY`, `RESUMED`, `MESSAGE_CREATE`,
`MESSAGE_UPDATE`, `MESSAGE_DELETE`, `GUILD_CREATE`, `GUILD_DELETE`,
`CHANNEL_CREATE`, `CHANNEL_UPDATE`, `CHANNEL_DELETE`, `TYPING_START`,
`USER_UPDATE`. Close code 4004 (authentication failed) goes back to the login
screen instead of retrying forever.

REST endpoints used: `GET /users/@me`, `GET /users/@me/guilds`,
`GET /users/@me/channels`, `GET /guilds/:id/channels`,
`GET /guilds/:id/members?limit=200`, `GET /channels/:id/messages?limit=50[&before=...]`,
`POST /channels/:id/messages`.

## Build and deploy pipeline

- `scripts/install-wasm-bindgen.sh` - resolves the `wasm-bindgen` version
  from `Cargo.lock` and installs the matching CLI release.
- `scripts/build-dist.sh` - copies the whole `web/` tree (Classic shell,
  catalog data, fonts, badge assets) and runs `wasm-bindgen --target web` to
  produce `dist/` (plus `.nojekyll`).
- `scripts/publish-root.sh` - copies `dist/` to the repository root and stages
  every deployed file, so the committed root cannot drift from the build.
- Pages today: **Deploy from a branch**, `main` / root. The built `dist/`
  files are copied to the repository root and committed, so every push to
  `main` republishes the site. The same artifact is mirrored on the
  `gh-pages` branch.
- `ops/ci.yml` - fmt + clippy (`-D warnings`) + release build. Ships under
  `ops/` (see the note in the file) because publishing requires a token
  with the `workflow` scope to create `.github/workflows/*`; move it there
  to activate.
- `ops/deploy.yml` - the Actions-based Pages pipeline, same story.

## Concurrency model

Everything runs on the wasm main thread. Event handlers and async flows run
in `spawn_local` microtasks; shared state lives in `Rc<RefCell<App>>`.
Never hold a `RefCell` borrow across an `.await`; clone what you need first
and borrow once inside UI functions. Browser callbacks (`ccFileCb`,
`ccGifCb`, `ccVoiceCb`, `callCb`) are deferred with `setTimeout` before they
re-enter Rust, so a pending borrow cannot panic.
