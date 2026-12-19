# Repo rules

- **Add finished work to the repo.** After each finished change (and after its checks pass): run `npm run build:single`, commit all changed files with a clear 1–2 sentence message, and push to `origin main`. Do not leave finished work uncommitted.
- `npm run build:single` (`tools/build-single.mjs`) rebuilds `Single File ChudCord.html` from `index.html`, `css/style.css`, `js/config.js` and the other scripts in `index.html` order, with the favicon, CSS and Apple Color Emoji font (WOFF2) inlined as data URIs. Run it after any edit to those files; `npm run check:single` verifies the single file is up to date.
- Keep the single file fully offline: CSS, scripts, icons and the emoji font must stay data URIs. Live GIF search is the only optional network feature.
- Emoji use the bundled Apple Color Emoji web font (`assets/fonts/apple-emoji/AppleColorEmoji.woff2`, `@font-face` in `css/style.css`, inlined in the single file). Keep `"Apple Color Emoji"` in the font stacks (including name styles and sticker text) and the `.emoji` rule.
- Never print API keys or secrets in commit messages, chat replies or docs.
