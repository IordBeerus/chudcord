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
- **Rebuild the single file:** after editing `index.html`, `css/style.css` or `js/*.js`, run `npm run build:single`. `npm run check:single` reports if the single file is out of date.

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
| `TENOR_KEY` | Optional old Tenor API key for GIF search (`GET /api/gif`). Tenor closed its public API on June 30, 2026. Tried first only if set. |
| `GIPHY_KEY` | Giphy API key for GIF search (`GET /api/gif`). This is the live GIF provider. Used when Tenor is missing or fails. |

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

## Badges
Profile badges use icons from two open-source MIT collections. They are stored as data URIs, so they work offline. The Nitro Starter badge (`nitro-starter`) uses an icon supplied by the ChudCord author instead of the collection icon (see Nitro below).



The second collection adds Gifting, Account Age, Streaming, Game Time and Game Variety tiers, Nitro Basic and the old Nitro badge designs, the Hall of Fame bots, limited event badges (Snowsgiving gold HypeSquad Balance, King of the Hat), extra Discord flags (old Bot and Verified Bot tags, dark AI tag), the Internal Employee server badge and 41 server tag icons.

Pick up to 8 badges in **Settings → Profiles**.

The **My Badges** modal in the Edit Profile studio shows all 10 Account Age tiers with their full-size 156×100 SVG art: Seed (1 year), Sprout (2), Bud (3), Sapling (4), Blossom (5), Redwood (6), Sequoia (7), Bristlecone (8), Stromatolite (9) and Primordial (10+ years). The art is embedded as data URIs in `js/00c-account-age-badges.js`. Each tier shows its unlock date, tenure, rarity pill and clickable tier cards. The "All tiers" cards use the small 24x24 Account Age icons (from the `age-*` entries in `js/00-badges-extra.js`, such as 1 to 9 and a star for Primordial); the big art, category icons and left tile grid keep the full-size art. Rarity pills follow Discord's Common / Rare / Epic / Mythic system: Redwood is Rare, as shown in Discord's badge detail, and the other tiers use a sample ramp (Seed–Blossom Common, Sequoia Rare, Bristlecone and Stromatolite Epic, Primordial Mythic) that can be changed in `js/00c-account-age-badges.js`. Common badges show no pill.

The **Streaming** category uses the 10 full-size SVG badges from `js/00d-streaming-badges.js`: Newcomer (1 hour), Fledgling (5), Breakout (20), Standout (75), Trendsetter (150), Headliner (300), Star (500), Sensation (1,000), Visionary (2,000) and Phenomenon (5,000+ hours). The detail shows the big art, "Streaming", the tier name, a line with hours streamed, unlock state and rarity pill, then the Progress card with the description and all 10 tiers in a 4-column grid. Each tier in the Progress card uses the small 24x24 Streaming screen icon (from the `stream-*` entries in `js/00-badges-extra.js`), locked tiers show a lock icon before the hours and a muted name, and the last row of two tiers is centered, like Discord. Trendsetter is Rare, as shown in Discord's badge detail, and the other tiers use a sample ramp (Newcomer–Standout Common, Headliner and Star Rare, Sensation and Visionary Epic, Phenomenon Mythic). The demo profile starts with 217 streamed hours, so Trendsetter is current; set `streamingHours` in `chudcord-profile-studio-v1` to try other tiers.

The **Game Variety** category uses the 10 full-size SVG badges from `js/00e-game-variety-badges.js`: Sampler (2 games), Dabbler (5), Enthusiast (10), Ranger (15), Explorer (20), Adventurer (30), Voyager (40), Maverick (60), Polymath (80) and Universalist (100+ games). The detail shows the big art, "Game Variety", the tier name, a line with games played, unlock state and rarity pill, then the Progress card with the description and all 10 tiers in a 4-column grid. Each tier in the Progress card uses the small 24x24 Game Variety controller icon (from the `variety-*` entries in `js/00-badges-extra.js`), locked tiers show a lock icon before the games count and a muted name, and the last row of two tiers is centered, like Discord. Dabbler is Common, as shown in Discord's badge detail, and the other tiers use a sample ramp (Explorer, Adventurer and Voyager Rare, Maverick and Polymath Epic, Universalist Mythic; Sampler, Dabbler, Enthusiast and Ranger are Common). The demo profile starts with 8 games played, so Dabbler is current with 2 more games to Enthusiast; set `gamesPlayed` in `chudcord-profile-studio-v1` to try other tiers.

The **Nitro** category uses the 9 full-size badges supplied by the ChudCord author in `js/00f-nitro-badges.js` (Starter SVG with its 156×100 canvas cropped to the 100×100 ring, plus 8 WebP badges): Starter (any Nitro subscription), Bronze (1 month), Silver (3), Gold (6), Platinum (1 year), Diamond (2 years), Emerald (3 years), Ruby (5 years) and Opal (6+ years). The art is embedded as data URIs. The detail shows the big art, "Nitro", the tier title (NITRO SILVER), a line with Subscriber since, Unlocked or Unlocks date and rarity pill, then the Progress card with the description, a Get Nitro button and all 9 tiers in a 4-column grid. The small 24×24 Starter icon supplied by the ChudCord author (`Starter_Nitro_Icon.svg`) is stored as `NITRO_STARTER_ICON` in `js/00f-nitro-badges.js` and replaces the collection's placeholder `nitro-starter` icon in `BADGES`, so the Nitro Badges group in Profile Badges, profile badge rows, Customize your badges and the My Badges Progress card all show it; the Progress card uses the small `nitro-*` badge icons from `js/00-badges.js` for Bronze to Opal, locked tiers show a lock icon before the months and a muted name, the last single tier is centered, and Starter has no requirement line. Silver is Rare, as shown in Discord's badge detail, and the other tiers use a sample ramp (Starter and Bronze Common, Gold and Platinum Rare, Diamond, Emerald and Ruby Epic, Opal Mythic) that can be changed in `js/00f-nitro-badges.js`. The demo profile is subscribed since 8/7/26, so Silver is current with 2 more months to Gold; set `nitroSince` in `chudcord-profile-studio-v1` to another date, or to `""` for a non-subscriber (all tiers locked), to try other states.

Avatar decorations, nameplates, profile borders and profile effects in the Shop use assets from the packs shared by the ChudCord author (Google Drive) and a curated selection from extra collectible packs: 735 avatar decorations (WebP images), 342 nameplates (WebM videos with alpha plus 3 static images), 70 profile frame choices (None, 5 CSS designs and 64 image borders) and 24 animated profile effects (WebM with alpha). The extra packs include standalone collectible folders plus multi-item bundle folders; each bundle folder contributes one distinct item. Each image profile border is split into top, bottom and optional side pieces, so the top and bottom ornaments wrap around the profile card and can extend outside its edges like Discord. They are stored as data URIs in `js/00-cosmetics.js` and `js/00b-cosmetics-library.js`, so they work offline. The original CSS/emoji versions are still in the list.

## Emoji font

Emoji use the Apple Color Emoji font

- Built from the repo's `AppleColorEmoji.ttf` release asset (tag `v26.2.1`): each 160 px glyph bitmap is scaled to a 112 px canvas for a 96 ppem strike, saved as a 128-color PNG, packed into CBDT/CBLC tables with the upstream helpers and saved as WOFF2 (about 14 MB). Details and the upstream MIT licence text are in `assets/fonts/apple-emoji/`.
- The upstream code is MIT. The Apple Color Emoji artwork belongs to Apple Inc. and is not covered by that licence. The upstream project says it is for educational purposes, so check the licensing rules for your use.

## Profile banners
You can set a banner image for your profile in **Settings → Profiles → Banner Image → Upload Banner**. You can also keep a Banner Color; it sits behind the image and shows when no image is set or the image has transparent parts.

- Accepted still pictures: PNG, JPG, WebP, BMP or AVIF, up to 20 MB, and at least 680 × 210. SVG files and smaller still pictures are refused with a message, so a banner is never stretched and blurry. GIFs are accepted at any size up to 1.5 MB (2,000,000-character data URI) and keep their animation. Animated WebP files still use the first frame only.
- For still pictures, ChudCord keeps the middle of the image, crops the rest to the banner shape and resizes it to **680 × 210**. That is 2× the 340 × 105 banner in the profile popout, so it stays sharp on high-density screens. A wide image at least 680 × 210 looks best. GIFs are not redrawn: the original bytes are stored and CSS `background-size: cover` sizes and centers them on every banner, so the animation keeps playing and small GIFs stretch to fill the banner.
- Large still uploads (wider than 1360 px) are scaled down in two high-quality steps, so fine detail does not turn jagged. The result is saved as WebP (or JPEG when WebP is not available) at the smallest good quality that stays under 290,000 characters; very noisy pictures fall back to a half-size JPEG, and if that still does not fit, the old banner is kept.
- The image is stored as a data URI in `state.config.profile.bannerImg`. Only whole PNG, JPEG, WebP or GIF base64 data is accepted (PNG/JPEG/WebP limit 290,000 characters on the client and 300,000 in `cleanProfile`; GIF limit 2,000,000 in both), so a profile or backup cannot inject CSS. It works offline, goes into backups and is sent to the server in online mode.
- **Remove Banner Image** puts the plain Banner Color back.

## Server settings and Boosts
Server Settings (server dropdown → Server Settings) has the grouped sidebar from Discord: **Boost** (Server Profile, Server Tag, Engagement, Boost Perks), **Expression** (Emoji, Stickers, Soundboard), **People** (Members, Roles, Invites, Access), **Apps** (Integrations, App Directory), **Moderation** (Safety Setup, Audit Log, Bans) and **Community** (Community Overview, Onboarding, Server Insights, Server Web Page, Server Template).

- **Server Profile**: name, icon letters and colour, up to 5 traits, a description up to 300 characters, and a game picker with search. The preview card on the right updates as you type. The 10 banner presets unlock at **Level 2** (Server Banner); at Level 1 the preview shows an animated icon glow, and at Level 3 the banner animates (both respect the system reduce-motion setting).
- **Server Tag** (3 Boosts): pick 1 to 4 letters or numbers and one of 41 badge pack icons. The tag shows in the server preview. Server Tag Badge Packs is listed as 2+ Boosts, but the icons need the tag itself, so both unlock at 3 Boosts.
- **Expression**: custom emoji, stickers and soundboard sounds (each sound plays with the built-in tones). Level 1 gives 100 emoji slots and 24 soundboard slots; without boosts you get 50 emoji slots, 5 stickers and 8 sounds.
- **Server Boosts** (pink row in the server sidebar, server dropdown, or Boost Perks): Level 1 at 2 Boosts, Level 2 at 7, Level 3 at 14. Additional Perks: Server Tag (3), Server Tag Badge Packs (2+) and Enhanced Role Styles (3). The right side shows Available, Spent and Total Boosts, the next-level notice, a How do Boosts work card and Recent Activity.
- **Free demo Boosts**: every profile starts with 2 Available Boosts. **Boost This Server** uses one; when none are left it gives one free Boost. Boost counts sync in online mode for the server owner; other members get a message that only the owner can use demo Boosts there.
- **Roles** shows when Enhanced Role Styles (Level 3) are active: role colour dots glow in the role list.
- **Invites** shows the server invite link and a demo custom link at Level 3. **Onboarding**, **Server Insights**, **Server Web Page** and **Server Template** live under Community; the Onboarding row shows ON or OFF in the sidebar.
- New server fields (boosts, banner, traits, games, tag, tagIcon, emoji, stickers, sounds, apps, safety, access, onboarding, webPage, template, createdAt) are saved with the server and cleaned by `cleanStructure` / `serverView` in online mode. Access and Server Safety switches are saved as settings only.

## Edit Profile studio, Nitro, Quests and Discover
The **Edit Profile** button (own profile card, user menu, or Settings → Profiles) opens a 3-column studio:
- **Left rail**: Main Profile, Display Name & Bio (fold out to edit), Nameplate, Avatar & Decoration, Banner Color, Profile Effect & Frame, Nitro preview box (Preview Nitro), Display Name Style and Theme & Banner.
- **Center**: live profile preview with Message, Add Friend, Call and More buttons, Member Since, Roles, Connections, Note, and an optional Nitro skin.
- **Right**: Board, Activity and Wishlist tabs. Widgets include Favorite Game, Games I Like, Games in Rotation, Want to Play and Game Stats, plus Suggested for you, Wishlist suggestions, the Add Profile Widget modal, and the My Badges and Customize Your Badges modals. My Badges opens on Account Age and shows the full-size badge art, tier name, tenure, unlock date, rarity pill, all-ten-tier cards and progress toward the next tier. The Streaming category shows its 10 full-size badges, the hours streamed, rarity pill and the Progress card with the small Newcomer to Phenomenon screen icons in a 4-column grid, lock icons on locked tiers and a centered last row; the profile's own streamed hours are saved as `streamingHours` in the studio data. The Game Variety category shows its 10 full-size badges, the games played, rarity pill and a Progress card with the small Sampler to Universalist controller icons in a 4-column grid, lock icons on locked tiers and a centered last row; the demo profile saves `gamesPlayed` (8, Dabbler) in the studio data. Account Age's "All tiers" cards use the small Seed to Primordial number icons. The Nitro category shows its 9 full-size badges (Starter to Opal), the Subscriber since and Unlocked or Unlocks dates, rarity pill and a Progress card with the description, a Get Nitro button and the small supplied Starter icon (also the `nitro-starter` profile badge icon) plus the Bronze to Opal icons in a 4-column grid; the demo profile saves `nitroSince` (2026-08-07, Silver) in the studio data. A future or invalid `nitroSince` date is treated as not subscribed.

The Change Avatar Decoration, Change Profile Frame, Change Profile Effect, Change Display Name Style and Change Nameplate pickers have a live preview and Apply and Cancel buttons. Cancel puts the profile back as it was. Preview Nitro adds Surprise Me and a Nitro look. Studio widgets, owned picker items, badges and wishlist are saved in `chudcord-profile-studio-v1`.

The Direct Messages sidebar has **Nitro** and **Quests** rows marked NEW. **Nitro** has Home, What's New, Best of Nitro, Plans and Compare tabs, a monthly or yearly billing switch and Gift Nitro. **Quests** has All Quests and Claimed Quests tabs, Accept Quest and Play buttons, and the Orbs balance drawer; accepted quests are saved in `chudcord-quests-v1`. **Discover** (compass button in the server rail) has Servers and Apps tabs with category chips, search, sample server cards with Join buttons, and the App Directory (Featured, Games, Entertainment, Moderation and Tools, Social, Utilities). The composer app button opens the App Launcher with Recents, Promoted and Puzzle Games.

In a Direct Message, the profile side panel shows Game Collection, Listening to Spotify, Wishlist and View Full Profile below the card. View Full Profile opens a wide profile with Board, Activity and Wishlist tabs, mutual friends and mutual servers.

New User Settings pages: Account (Account Info, Password & Security, Account Status, Age Group, Family Center), Notifications (Overview, Sounds, Badges, Email, Advanced), Server Boost, Subscriptions, Gift Inventory, Billing, Nitro, Registered Games, Activity Privacy, Game Overlay, Connected Apps (Connections, Authorized Apps), Experiments, Build Overrides and Developer Options.

## Shop
The Shop is its own screen, not part of User Settings. Open it with the **Shop** row in the Direct Messages sidebar. It has four tabs: **Featured** (with three collab promos), **Browse** (search, sort and filters for item type, colour and theme; the caret next to Browse opens a jump menu for Avatar Decorations, Nameplates, Profile Effects, Name Styles, Profile Frames, Bundles, Collabs and Shop All), **Orbs Shop** and **Game Shops**. The Orbs Shop shows the Introducing Discord Orbs banner, Orbs-exclusive picks with Orb prices and demo Orb packs. The Browse tab lists every avatar decoration, nameplate, profile effect, name style (Name Styles), profile frame and bundle. Click an item to equip it; profile frames and profile effects draw over your profile card. Everything is free in this demo.

## GIFs
The GIF tab of the composer picker (the GIF button next to the emoji button) searches live GIFs. **Giphy** is the live provider, with **Klipy** as a second provider. Google shut down the public Tenor API on June 30, 2026 (new keys stopped on January 13, 2026), so Tenor is only kept as an optional fallback for an old key. Order: **Tenor first** (if an old Tenor key is set), **Giphy next**, **Klipy next** (in the browser), the built-in offline GIF library when none answers. This copy has Giphy and Klipy keys in `js/config.js`, so live GIF search works in `index.html` and in `Single File ChudCord.html`. For an online server, set `GIPHY_KEY` in the server environment so the key stays off the browser. The picker shows where the results came from: "Fetched from Tenor", "Fetched from Giphy" or "Fetched from Klipy", with a note when a provider had to step in. The Tenor, Giphy and Klipy links open [tenor.com](https://tenor.com/), [giphy.com](https://giphy.com/) and [klipy.com](https://klipy.com/).

Live GIFs need an API key. There are two ways to give it:

1. **Server keys (best).** Set `GIPHY_KEY` on the ChudCord server (an old `TENOR_KEY` is optional). The page asks `GET /api/gif?q=…` (or `?trending=1`) on its own server and the keys never reach the browser. The server tries Tenor first only when a Tenor key is set, then Giphy, and caches answers for 10 minutes. Klipy is not part of the server proxy because Klipy's API terms ask that requests come from the end-user browser; it uses `klipyKey` in `js/config.js` instead.
   - Tenor key: no longer offered (the Tenor API closed on June 30, 2026). An existing Tenor key still works as a fallback if Tenor keeps it active.
   - Giphy key: create an app at https://developers.giphy.com/dashboard/.
2. **Browser keys (for static hosting or the single file).** Edit `js/config.js`:

```js
window.CHUDCORD = {
  server: '',
  tenorKey: 'YOUR_TENOR_KEY',
  giphyKey: 'YOUR_GIPHY_KEY',
  klipyKey: 'YOUR_KLIPY_KEY'
};
```

With browser keys the page calls `https://tenor.googleapis.com/v2/search` (or `featured`) when a Tenor key is set, then `https://api.giphy.com/v1/gifs/search` (or `trending`) when a Giphy key is set, then `https://api.klipy.com/api/v1/{key}/gifs/search` (or `trending`) when a Klipy key is set, all directly from the page. Create a Klipy key at https://partner.klipy.com/ and put it in `klipyKey` in `js/config.js` (browser only). When a Klipy key is set, the GIF search box says "Search KLIPY" as Klipy asks, and the picker footer links to Giphy and Klipy. When you edit `js/config.js`, rebuild `Single File ChudCord.html` to include the new config. The keys in `js/config.js` are visible to anyone who opens the page, the single file or the public repo, so rotate them in Giphy or Klipy and use the server `GIPHY_KEY` for a hosted server if you want to keep it private. Without any working key the picker uses the offline GIF library and says so.

**Favorites:** every GIF result has a star button. Click it to save the GIF to Favorites; open **Favorites** at the top of the GIF tab and click a saved GIF to send it again (click the filled star to remove it). Favorites hold up to 100 GIFs and are saved in the browser with the rest of the local state, so they survive reloads. Live GIF favorites keep their Tenor/Giphy/Klipy image links; if a link stops working, the browser shows the GIF name in place of the picture.

The `/gif` slash command still sends from the offline library only. Use the GIF button for Giphy, Klipy and Tenor search.

## Link previews
When a message has a link and no embed of its own, ChudCord turns the first link into a Discord-style preview card: site name in small grey text, a clickable blue title, the description, a large preview image below, and the site colour on the left bar. The chat setting **Show embeds and preview website links** (Settings → Chat) must be on; it is on by default.

How the page data is found, in order:

1. **Built-in previews.** Links to hosts in `LINK_PREVIEWS` (`js/04-views.js`) always show a card, even offline.
2. **ChudCord server.** The page asks `GET /api/preview?url=…` on its own server (or the `server` address in `js/config.js`). The server reads the page's Open Graph and Twitter tags (`og:title`, `og:description`, `og:image`, `og:site_name`, `theme-color`, with `<title>` and the description meta tag as fallbacks). Limits: 6 second timeout, 300 KB of HTML, 4 redirects, 30 previews a minute per IP, and answers are cached for 30 minutes. Local, private and link-local addresses are refused at every hop, so the route cannot be used to probe your network.
3. **Direct fetch (no server).** On static hosting or the single file, the page tries to fetch the link itself. This only works for sites that allow cross-origin requests.
4. **Simple card.** If nothing answers, the message still gets a small card: site name, blue title and the link path, with a colour picked from the host name.

Resolved previews are cached in the browser for 7 days (localStorage key `chudcord-link-previews-v1`, up to 150 links). In online mode every member's page builds the preview, so incoming messages get cards too. Only the first link in a message is previewed, and links inside code blocks or inline code are ignored. The single file cannot reach `/api/preview`: without a server it shows built-in previews and simple cards, plus full cards for sites that allow cross-origin requests.

## What's New (changelog)
Settings → **What's New** shows one entry per update. Each entry lists **Added**, **Changed**, **Removed** and **Fixed** items. The newest entry is shown first; older entries fold away under *Earlier updates*.

The list lives in `js/00-changelog.js` (`CHANGELOG`). To log an update, add a new entry at the top with a higher `version`:

```js
{
  version: '2.3',
  title: 'ChudCord Web 2.3 — My update',
  added: ['New thing'],
  changed: ['Changed thing'],
  removed: ['Old thing'],
  fixed: ['Bug fix']
}
```

All four lists are optional. The first entry is the current version. When the version in the file is newer than the last version you opened, the next page load opens What's New by itself. It also shows a green dot on the settings gear and a NEW tag on the What's New menu item until the page is read. The seen version is stored in the browser under `chudcord-news-seen-v1`, so clearing site data shows it again.

## Project layout

```
index.html                page markup; loads the stylesheet and scripts in order
Single File ChudCord.html the whole app in one file
css/style.css             all styles and theme variables
assets/favicon.svg        tab icon
assets/fonts/apple-emoji/ Apple Color Emoji web font (WOFF2), licence and source note
tools/build-single.mjs     rebuilds the single file from index.html, CSS, JS and the font (npm run build:single)
js/config.js              the chat server address and optional GIF keys (see above)
js/00-badges.js           first 57 badges from the JackMa Discord Badges collection (MIT, data URIs)
js/00-badges-extra.js     113 more badges from the mezotv Discord Badges collection (MIT, data URIs)
js/00-cosmetics.js        avatar decoration images and animated nameplates (data URIs)
js/00b-cosmetics-library.js  extra avatar decorations, nameplates, profile borders and profile effects (data URIs)
js/00c-account-age-badges.js  full-size Account Age badge art, 10 tiers from Seed to Primordial (SVG data URIs)
js/00d-streaming-badges.js  full-size Streaming badge art, 10 tiers from Newcomer to Phenomenon (SVG data URIs)
js/00e-game-variety-badges.js  full-size Game Variety badge art, 10 tiers from Sampler to Universalist (SVG data URIs)
js/00f-nitro-badges.js  full-size Nitro badge art, 9 tiers from Starter to Opal (SVG and WebP data URIs), and the small Starter icon that replaces the collection's nitro-starter icon
js/00-changelog.js        What's New changelog (versions, Added/Changed/Removed/Fixed lists)
js/01-data.js             icons, themes and gradients, plugins, emoji, defaults
js/02-state.js            helpers, saved state and migrations, lookups, markdown
js/03-ui-core.js          avatars, toasts, tooltips, menus, popouts, modals, server list, sidebar
js/04-views.js            chat, messages, member list, search, friends, voice view
js/05-composer.js         message box, slash commands, sending, editing, reactions, navigation
js/06-popouts.js          profiles, emoji/GIF/sticker picker, pins, inbox, context menus
js/06b-gifs.js            GIF search (Giphy, Klipy, old Tenor key fallback, then offline) and GIF favorites
js/06c-links.js          link previews: page metadata, cache and simple fallback cards
js/07-modals-settings.js  dialogs and the full-screen User Settings
js/08-threads-forum.js    threads, forums, Super Reactions, file previews, Shop cosmetics
js/08b-shop.js            the Shop screen: Featured, Browse with filters, Orbs Shop, Game Shops
js/09-events-stage.js     Scheduled Events, Stage channels, reminders, Server Guide
js/10-server-settings.js  Server Settings shell, nav, roles, moderation, audit, voice messages, profile themes
js/10b-boosts.js          Server Boosts page and the newer Server Settings sections (profile, tag, expression, people, apps, community)
js/11-online.js           online mode: sign-in, live sync with the server, invites, friends, typing
js/11b-profile-studio.js  Edit Profile studio, live preview, pickers, badges and profile widgets
js/11c-hubs.js            Nitro, Quests, Discover servers, App Directory and the composer App Launcher
js/11d-profile-rich-settings.js  full profile popout, DM profile extras and extra User Settings pages
js/12-main.js             click and keyboard handling, timers, start-up
server/server.js          the chat server: HTTP API, WebSocket relay, storage
server/package.json       server dependencies (ws), for running from server/
package.json              lets hosts run `npm install` and `npm start` from the top folder
render.yaml               Render deploy settings
```

The scripts are plain classic scripts that share one scope, so they must load in this order. `12-main.js` starts the app and must stay last. The app itself needs no build step.

## WebAssembly port (`wasm/`)

`wasm/` is a second, independent client: Discord recompiled. The whole client
core — API models, the REST layer, the gateway protocol state machine and the
event store — is written in Rust, compiled to WebAssembly and rendered in the
browser by a web-sys shell. It does not wrap the JS app in an iframe and it
loads no remote app shell: the committed artifacts in `wasm/web/` run from any
static file server.

- `wasm/crates/chudcord-core/` — platform-agnostic core (models, REST, gateway, store)
- `wasm/crates/chudcord-wasm/` — browser shell (fetch/WS bridges, gateway I/O, DOM renderer)
- `wasm/web/` — static shell + committed build output (`chudcord.js`, `chudcord_bg.wasm`)
- `wasm/scripts/build.sh` — rebuilds the artifacts (rustup + wasm-bindgen-cli)

Open `wasm/web/index.html` from any static server to use it; see
`wasm/README.md` for the build steps and endpoint overrides.
