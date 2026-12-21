# ChudCord

A fan-made Discord-style desktop chat client rebuilt in **Rust** and compiled
to **WebAssembly**. The whole app - rendering, actions, state, settings,
overlays, profile cosmetics, voice controls and optional online sync - lives in
`src/classic/` and runs from one `wasm32-unknown-unknown` binary. `web/` holds
the static shell: HTML, a small JS bridge, the stylesheet, the catalog data and
the bundled assets.

Not affiliated with Discord.

## Features

- Server rail, channel sidebar, categories, DMs, forums and threads; create
  and join servers, channels and categories
- Composer with markdown, replies, edits, deletes, reactions, polls, pins,
  search, attachments and message forwarding
- Friends, notes, message requests and inbox
- Edit Profile studio: avatar, decoration, nameplate, frame, profile effect,
  display-name style, theme and banner, with a live preview; My Badges browser
- Overlays styled after the Discord desktop app: User Settings, Shop (Nitro,
  Orbs, collectibles), Quests, Discover, Events, Server Boost, Invite, profile
  popouts and Server Settings
- Emoji, GIF and sticker pickers; live Giphy and Klipy GIF search when keys
  are set in `web/classic/data/config.js`
- Voice channel and DM call controls: mute, deafen, screen share and Go Live
  use the browser's own microphone and screen capture (local only)
- Everything is saved in the browser (`localStorage`) and can be exported and
  imported as a backup
- Optional online mode: register or log in on a compatible ChudCord chat
  server and sync chat, profiles and servers in real time

## Run it on GitHub Pages

Pages is configured for the classic **Deploy from a branch** deployment
(`main` / root), so the built client is committed at the root of `main`:
`index.html` and `classic.html` (the Classic shell), `client.html` (the
Discord API token client), `classic.css`, `classic-bridge.js`,
`classic-main.js`, `classic/` (catalog data), `assets/` (emoji font, badge
licences, favicon), `main.js`, `styles.css`, `favicon.svg`, `pkg/` (the
wasm-bindgen output) and `.nojekyll`. Every push to `main` republishes the
client.

To rebuild the committed artifacts after changing Rust or web code:

```bash
cargo build --release --target wasm32-unknown-unknown
./scripts/install-wasm-bindgen.sh   # first time only: CLI matching Cargo.lock
./scripts/build-dist.sh             # assembles dist/ from web/ and pkg/
./scripts/publish-root.sh           # copies dist/ to the repo root and stages it
git commit -m "rebuild wasm client"
```

The same `dist/` output is mirrored on the `gh-pages` branch.

### Optional: Actions-based deploys

Ready-made workflows ship in [`ops/`](ops/) because the access token used
to publish this repository cannot create files under
`.github/workflows/` (missing `workflow` scope). To switch to automated
deploys:

1. Move `ops/ci.yml` and `ops/deploy.yml` to `.github/workflows/`.
2. Settings -> Pages -> Source: **GitHub Actions**.
3. Push to `main` - the workflow builds the wasm binary in CI and
   publishes the site.

## Local development

```bash
rustup target add wasm32-unknown-unknown   # if not already present
cargo build --release --target wasm32-unknown-unknown
./scripts/install-wasm-bindgen.sh          # CLI matching Cargo.lock
./scripts/build-dist.sh                    # assemble dist/
python3 -m http.server -d dist 8080        # any static server works
```

Then open `http://localhost:8080` (`/classic.html` for the Classic app,
`/client.html` for the Discord token client).

### Online mode (optional)

Without a server the app runs offline and keeps its demo workspace in the
browser. To chat with other people, open Settings -> My Account -> **Set Up
Online Account** and enter the Server URL of a compatible ChudCord chat server
(REST plus `/ws`). The default is the page origin, so a server that also hosts
`dist/` works with no extra setup.

### Legacy token client

The earlier Discord API client (`src/gateway.rs`, `src/rest.rs`,
`src/state.rs`, `src/format.rs`, `src/ui/`) is still compiled into the same
module. It boots from `web/main.js` (`boot()`), which `client.html` loads: a
token login screen that talks to Discord's REST API and gateway directly from
the browser (`index.html` and `classic.html` serve the Classic shell). Its
endpoints can be overridden with `?api=` (REST, default
`https://discord.com/api/v10`) and `?gw=` (gateway WebSocket, default
`wss://gateway.discord.gg/?v=10&encoding=json`). For bot tokens, enable the
**Message Content Intent** in the Discord developer portal so message bodies
arrive.

## Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the module map and the
build and deploy pipeline. In short:

| Module                    | Responsibility                                             |
| ------------------------- | ---------------------------------------------------------- |
| `src/classic/mod.rs`      | `boot_classic` entry, `App` state, routing, `render_all`    |
| `src/classic/render.rs`   | Server rail, sidebar, chat view, members, calls, threads    |
| `src/classic/actions.rs`  | Event handling and feature actions                          |
| `src/classic/pages.rs`    | Settings, Edit Profile studio, Shop, Nitro, Quests, Server Settings |
| `src/classic/overlays.rs` | Overlays, modals, context menus, pickers, toasts            |
| `src/classic/online.rs`   | Online accounts, REST calls and WebSocket sync              |
| `src/classic/state.rs`    | Local state store saved in `localStorage`                   |
| `src/classic/data.rs`     | Reads the static catalog exposed by `web/classic-bridge.js` |
| `web/classic-main.js`     | Module bootstrap: loads the wasm module and calls `boot_classic()` |
| `web/classic-bridge.js`   | Browser helpers: files, GIF search, mic and screen capture  |
| `web/classic.css`         | Classic stylesheet                                          |
| `web/classic/data/`       | Catalog data: cosmetics, badges, changelog, install data    |
| `scripts/`                | wasm-bindgen CLI install and `dist/` assembly               |
| `src/ui/`, `src/gateway.rs`, `src/rest.rs`, `src/state.rs`, `src/format.rs` | Legacy token client |

## Security notes

- Game data and settings stay in this browser's `localStorage`. Nothing is
  sent anywhere unless you set up an online account or search for GIFs.
- The Giphy and Klipy keys in `web/classic/data/config.js` are public client
  keys, visible to anyone who opens the page.
- Text is inserted into the page through DOM text nodes or HTML-escaped
  strings, never as raw user HTML.

## Credits and licenses

- Apple Color Emoji web font built from
  [samuelngs/apple-emoji-ttf](https://github.com/samuelngs/apple-emoji-ttf);
  see `web/assets/fonts/apple-emoji/NOTICE.md`. The emoji artwork belongs to
  Apple Inc.
- Badge art from the Discord Badges Collection by JackMa (MIT) and Discord
  Badges by Dominik K. / mezotv (MIT); see `web/assets/badges/`.
- All other badge, decoration, nameplate, frame and profile effect art is
  embedded in the catalog data in `web/classic/data/`.

## License

MIT - see [LICENSE](LICENSE).
