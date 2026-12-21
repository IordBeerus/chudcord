# Chudcord

A Discord client rebuilt in **Rust** and compiled to **WebAssembly**. The
entire client - gateway protocol, REST layer, state store, message
formatting and the interface - lives in one `wasm32-unknown-unknown` binary
that runs in the browser. No Discord web-client code is fetched or executed
at runtime: the JS in this repo is a ~20-line bootstrap, and the CSS is an
original theme.

Not affiliated with Discord. Speaks Discord's public REST and gateway APIs.

## Features

- Sign in with a **bot token** (`Authorization: Bot ...`) or a **user token**
- Guild rail with icons, channel sidebar, DM list
- Message history with pagination (scroll up for older messages)
- Live messages via the gateway: create / update / delete, typing indicators
- Send messages from the composer
- Markdown subset: `**bold**`, `*italic*`, `__underline__`, `~~strike~~`,
  `` `code` ``, fenced code blocks, user/channel mentions, custom emoji, links
- Rich embeds (title, description, fields, footer, images, accent color)
- Image and file attachments
- Guild member list
- Session resume on reconnect with exponential backoff
- Mobile-friendly layout (collapsible sidebar)
- Optional "remember me" keeps the token in `localStorage` on your device

## Run it on GitHub Pages

Pages is configured for the classic **Deploy from a branch** deployment
(`main` / root), so the built client is committed at the root of `main`:
`index.html`, `main.js`, `styles.css`, `favicon.svg`, `pkg/` (the
wasm-bindgen output) and `.nojekyll`. Committing the artifact keeps the
published site in lockstep with the source tree - every push to `main`
republishes the client, and any other static host pointed at the repo root
serves the same app.

To rebuild the committed artifacts after changing the Rust code:

```bash
cargo build --release --target wasm32-unknown-unknown
./scripts/install-wasm-bindgen.sh
./scripts/build-dist.sh
cp dist/index.html dist/main.js dist/styles.css dist/favicon.svg dist/.nojekyll .
cp -r dist/pkg .
git add index.html main.js styles.css favicon.svg pkg .nojekyll
git commit -m "rebuild wasm client"
```

The identical artifact also ships on the `gh-pages` branch as a mirror, so
either Pages source works.

### Optional: Actions-based deploys

Ready-made workflows ship in [`ops/`](ops/) because the access token used
to publish this repository cannot create files under
`.github/workflows/` (missing `workflow` scope). To switch to automated
deploys:

1. Move `ops/ci.yml` and `ops/deploy.yml` to `.github/workflows/`.
2. Settings -> Pages -> Source: **GitHub Actions**.
3. Push to `main` - the workflow builds the wasm binary in CI and
   publishes the site.

The client talks to Discord directly from the browser - `discord.com/api`
sends permissive CORS headers for REST and the gateway is plain WebSocket.

## Local development

```bash
rustup target add wasm32-unknown-unknown   # if not already present
cargo build --release --target wasm32-unknown-unknown
./scripts/install-wasm-bindgen.sh          # CLI matching Cargo.lock
./scripts/build-dist.sh                    # assemble dist/
python3 -m http.server -d dist 8080        # any static server works
```

Then open `http://localhost:8080`.

### Endpoint overrides

Both endpoints default to Discord's public API and can be pointed at any
compatible gateway, which is handy for development against a mock server:

```
http://localhost:8080/?api=http://localhost:3033/api&gw=ws://localhost:3032
```

- `?api=` - REST base URL (default `https://discord.com/api/v10`)
- `?gw=` - gateway WebSocket URL (default `wss://gateway.discord.gg/?v=10&encoding=json`)

### Bot token note

Enable the **Message Content Intent** in the Discord developer portal
(Bot -> Privileged Gateway Intents) for message bodies to appear; embeds and
attachments render regardless. User tokens receive all events without
intent gating.

## Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the module map, the
gateway dispatch table and the build/deploy pipeline. In short:

| Module          | Responsibility                                            |
| --------------- | --------------------------------------------------------- |
| `src/gateway.rs`| WebSocket protocol: identify, resume, heartbeat, dispatch |
| `src/rest.rs`   | `fetch`-backed REST client with typed JSON decoding        |
| `src/state.rs`  | Guild/channel/message/member store                        |
| `src/format.rs` | Message markdown -> DOM nodes (never innerHTML)           |
| `src/ui/`       | Login screen, app shell, chat view, dispatch glue         |
| `web/`          | Static shell: HTML, bootstrap JS, stylesheet, favicon     |
| `scripts/`      | wasm-bindgen CLI install + dist assembly                  |

## Security notes

- The token is kept in memory (and in `localStorage` only if you tick
  *Remember me*). It is sent exclusively to the configured REST/gateway
  endpoints - there is no other network destination in the code.
- Message content is rendered through `createTextNode`/elements only;
  `set_inner_html` is used solely for a handful of compile-time SVG icons.

## Limitations

Voice, reactions, threads, forum channels, slash-command UIs, file uploads
and moderation actions are not implemented (yet). The client is read/write
for text messaging, which is the core Discord surface.

## License

MIT - see [LICENSE](LICENSE).
