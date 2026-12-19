# Repo rules

- **Add finished work to the repo.** After each finished change (and after its checks pass): rebuild `Single File ChudCord.html`, commit all changed files with a clear 1–2 sentence message, and push to `origin main`. Do not leave finished work uncommitted.
- Rebuild `Single File ChudCord.html` after any edit to `index.html`, `css/style.css` or `js/*.js`. The single file loads `js/config.js` first, then the other scripts in the order shown in `index.html`, all as inline code.
- Keep the single file fully offline: CSS, scripts, icons and the emoji font must stay data URIs. Live GIF search is the only optional network feature.
- Emoji use the bundled Apple Color Emoji web font (`assets/fonts/apple-emoji/AppleColorEmoji.woff2`, `@font-face` in `css/style.css`, inlined in the single file). Keep `"Apple Color Emoji"` in the font stacks and `.emoji` rule.
- Never print API keys or secrets in commit messages, chat replies or docs.
