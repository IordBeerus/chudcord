# DiscordBotClient — the full Discord web client, repackaged for WASM-verified static hosting

This repository serves the **real Discord web client** — Discord's own web
bundle, patched and repackaged — directly from GitHub Pages. No server, no
proxy: the browser talks straight to `discord.com/api`,
`wss://gateway.discord.gg` and Discord's CDNs (all CORS-enabled), while the
app shell, every JS chunk, stylesheet, font and asset is served from this
repository.

**Live: <https://iordbeerus.github.io/chudcord/>**

## What ships here

| Piece | What it is |
| --- | --- |
| `index.html` / `404.html` | The baked client shell: the crawled Discord snapshot with the boot shim inlined, stock Discord endpoints, boot splash and PWA tags. `404.html` is a copy so `/chudcord/*` deep links boot the client. |
| `assets/` | The pinned Discord web build (~900 files): JS chunks, stylesheets, fonts, images, `libdiscore` wasm. The main bundle carries four patches (`scripts/patch-discord-bundle.mjs`): bot READY payloads are not logged out, the gateway runs plaintext JSON frames, and the READY metrics stubs are neutralized. |
| `dbc-web.js` | The boot shim: token login (bot + human), gateway metadata stamping, the Client/WASM mode toggle, the offline package installer and the WASM client-core loader. |
| `wasm/discord-core.wasm` | The client's protocol core written from scratch in Rust (`discordbotclient/engine/discord-core`, zero crates, 12 unit tests) and compiled to `wasm32-unknown-unknown`: gateway frame decoding, zlib transport inflation, session state machine, heartbeat/identify builders, snowflake math, the full permission solver. In WASM mode it observes every live gateway frame. |
| `dbc-package.json` | Manifest of the offline package: 896 files, per-file SHA-256, WASM-verified at install time (`vendor/hash-wasm-sha256.umd.min.js`), content-addressed by digest. |
| `sw.js` | App-shell service worker: package-first serving in WASM mode, stale-while-revalidate runtime cache, offline shell — and a fallback that serves any chunk the vendored crawl missed straight from `discord.com/assets`. |

## Signing in

- **Bot token** — paste it into the Password field (email can stay blank).
  The shim validates it client-side against Discord's REST API
  (`/users/@me`, then `/applications/@me` for the intents/shard math) and
  bootstraps the session.
- **Human account** — email + password (+ native 2FA/captcha flows), proxied
  by the client straight to Discord's real auth endpoint.
- The **Client / WASM** toggle (top right) switches between plain network
  loading and the WASM-verified offline package (default).

## Repository layout

- **Repository root** — the baked static deployment. This is exactly what
  GitHub Pages serves (`main` / root, "Deploy from a branch").
- **`discordbotclient/`** — the full application source that produces it:
  - `src/` — the Next.js app (server-backed deployment mode: REST proxy,
    HTML renderer, CDN proxies);
  - `mini-services/` — the ported `aiko-chan-ai/DiscordBotClient` API server,
    the gateway relay and a mock Discord server for local E2E;
  - `engine/discord-core/` — the Rust WASM client core (`cargo test` has
    12 passing tests; the built artifact ships in `public/wasm/`);
  - `public/` — the source assets (the crawled client build, the shim, the
    service worker, the WASM core, the vendored hasher);
  - `scripts/` — asset + build tooling.

## Rebuilding the deployment

After changing anything under `discordbotclient/` (shim, service worker, Rust
core, patches), rebake the static site and commit it to the repository root:

```bash
cd discordbotclient
node scripts/build-pages-dist.mjs --base /chudcord --out dist-pages
# then copy dist-pages/* to the repository root, commit, push
```

The bake copies `public/` (minus server-only leftovers), rewrites every local
absolute path to the `/chudcord` base (webpack `STATIC_ENDPOINT` +
`PUBLIC_PATH`, CSS `url()`, the offline-package manifest), bakes `index.html`
and `404.html` from the snapshot, and regenerates `dbc-package.json` with
fresh per-file hashes.

## Limitations (honest notes)

- The client router uses root-absolute paths, so the address bar leaves
  `/chudcord` after login (the same trick the server-backed deploy uses).
  Reloading at those root-level paths hits GitHub's 404 — reopen
  `/chudcord/` to return.
- The offline package covers boot and the main flows; chunks the vendored
  crawl never captured are fetched from `discord.com` at runtime by the
  service worker (and are therefore not available offline).
- Human logins that trigger Discord's anti-abuse checks may present
  hCaptcha challenges tied to discord.com's sitekey; bot-token logins never
  do.

## Provenance

- Discord web client snapshot: `discordbotclient/reference/DiscordBotClient`
  (upstream `aiko-chan-ai/DiscordBotClient`) and `reference/VencordDBCPlugin`
  (the patch source this port mirrors).
- `discordbotclient/engine/discord-core` — original Rust implementation.
- MIT license, same as the upstream projects.
