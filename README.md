# chudcord

ChudCord Web is an unofficial, fan-made chat app styled after Discord. It is not affiliated with Discord.

It runs in two modes:

- **Online:** real people chat live through the ChudCord server in `server/`. Shared live: servers, channels, messages, reactions, pins, polls, voice messages, DMs, friends, profiles, moderation (kick, ban, timeout) and AutoMod.
- **Offline:** with no server, everything stays in your browser, as before.

## Use it

- **Website (GitHub Pages):** https://iordbeerus.github.io/chudcord/
  This opens offline until you point it at a server. See "Connect the website to your server" below.
- **On your computer:** run the server (next section) and open http://localhost:3000.
- **Single file:** `Single File ChudCord.html` is the whole app in one file. Opened straight from your computer it runs offline.

When a server is reachable, the app shows a sign-in screen with three options:

- **Quick Join:** pick a display name, with no account. The name is tied to that browser.
- **Log In** or **Register:** a username and password, stored on the server with scrypt hashing.
- **Use offline instead.**

You can switch modes at any time in Settings → Online.

## Run the server

You need Node.js 18 or newer.

```
cd server
npm install
npm start
```

The server hosts the app and the chat at http://localhost:3000. Data is saved to `server/data/db.json`.

Settings (environment variables):

| Variable | What it does |
| --- | --- |
| `PORT` | Port to listen on (default 3000). |
| `DATA_DIR` | Folder for `db.json`. Use a persistent disk in production. |
| `ORIGINS` | Optional comma-separated list of sites allowed to connect, for example `https://iordbeerus.github.io`. Empty allows any site. |

### Deploy it on Render (free)

1. Sign in at https://render.com, then choose **New → Blueprint** and pick this repository. `render.yaml` sets everything up.
   Or choose **New → Web Service**, pick this repository, and set:
   - Language: **Node**
   - Root Directory: leave **empty**
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Instance Type: **Free**
2. Wait for the deploy log to show `chudcord server on http://localhost:…` and **Your service is live**. Then open its address (for example `https://chudcord.onrender.com`). The full app runs there, online.
3. The first visit after a quiet spell can take about a minute while the free server wakes up.

On Render's free plan the server sleeps when idle and has no persistent disk, so the chat history resets when it restarts or redeploys. Add a disk (a paid plan) and set `DATA_DIR` to its mount path to keep it.

### Connect the website to your server

Edit `js/config.js` and set your server's address:

```js
window.CHUDCORD = { server: 'https://chudcord.onrender.com' };
```

After you commit, the GitHub Pages site shows the sign-in screen and uses that server. Invite links made on the website open the website.

## Invites

Right-click a server and choose **Invite People** to copy its link. Anyone who opens the link and signs in joins the server. You can also paste a link into **Add a Server → Join a Server**.

## What stays on each device for now

These are not shared yet: threads, forum posts, scheduled events, Stage and voice calls (no audio or video between people), role assignments, the Shop and plugins.

## Project layout

```
index.html                page markup; loads the stylesheet and scripts in order
Single File ChudCord.html the whole app in one file
css/style.css             all styles and theme variables
assets/favicon.svg        tab icon
js/config.js              the chat server address (see above)
js/01-data.js             icons, themes and gradients, plugins, emoji, defaults
js/02-state.js            helpers, saved state and migrations, lookups, markdown
js/03-ui-core.js          avatars, toasts, tooltips, menus, popouts, modals, server list, sidebar
js/04-views.js            chat, messages, member list, search, friends, voice view
js/05-composer.js         message box, slash commands, sending, editing, reactions, navigation
js/06-popouts.js          profiles, emoji/GIF/sticker picker, pins, inbox, context menus
js/07-modals-settings.js  dialogs and the full-screen User Settings
js/08-threads-forum.js    threads, forums, Super Reactions, file previews, Shop cosmetics
js/09-events-stage.js     Scheduled Events, Stage channels, reminders, Server Guide
js/10-server-settings.js  Server Settings, roles, moderation, AutoMod, voice messages, profile themes
js/11-online.js           online mode: sign-in, live sync with the server, invites, friends, typing
js/12-main.js             click and keyboard handling, timers, start-up
server/server.js          the chat server: HTTP API, WebSocket relay, storage
server/package.json       server dependencies (ws), for running from server/
package.json              lets hosts run `npm install` and `npm start` from the top folder
render.yaml               Render deploy settings
```

The scripts are plain classic scripts that share one scope, so they must load in this order. `12-main.js` starts the app and must stay last. The app itself needs no build step.
