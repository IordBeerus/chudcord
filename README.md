# chudcord

RustCord Web: an unofficial, fan-made chat client demo styled after Discord. It is not affiliated with Discord. It works offline, and everything you do is saved in your browser's local storage.

## Running it

Open `index.html` in a browser. Double-clicking it works, and so does serving the folder from any static web server (for example `python3 -m http.server`).

Voice messages, the mic test, camera and screen sharing need a page served over `https://` or from `localhost`. Some browsers also allow them on a file you open directly.

## Layout

```
index.html              page markup; loads the stylesheet and scripts in order
css/style.css           all styles and theme variables
assets/favicon.svg      tab icon
js/01-data.js           icons, themes and gradients, plugins, users, emoji, defaults
js/02-state.js          helpers, saved state and migrations, lookups, markdown
js/03-ui-core.js        avatars, toasts, tooltips, menus, popouts, modals, title bar, server list, sidebar
js/04-views.js          chat, messages, member list, search, friends, voice view
js/05-composer.js       message box, slash commands, sending, editing, reactions, navigation, voice
js/06-popouts.js        profiles, emoji/GIF/sticker picker, pins, inbox, context menus
js/07-modals-settings.js  dialogs and the full-screen User Settings
js/08-threads-forum.js  threads, forum channels, Super Reactions, file previews, Shop cosmetics
js/09-events-stage.js   Scheduled Events, Stage channels, reminders, Server Guide
js/10-server-settings.js  Server Settings, roles, moderation, AutoMod, voice messages, profile themes
js/11-main.js           click and keyboard handling, timers, start-up
```

The scripts are plain classic scripts that share one scope, so they must load in the numbered order. `11-main.js` starts the app and must stay last. No build step or install is needed.
