'use strict';
/* ============================================================================
   Changelog for Settings -> What's New.
   To log a new update: add a new entry at the TOP of CHANGELOG (the first
   entry is the current version). You can use any of these lists:
   added, changed, removed, fixed. Empty or missing lists are skipped.
   After the next page load, the app opens What's New by itself and shows a
   green NEW dot on the settings gear until the page has been seen.
   ========================================================================== */
const CHANGELOG = [
  {
    version: '2.8',
    title: 'ChudCord Web 2.8 — Edit Profile studio, Nitro, Quests and Discover',
    added: [
      'New Edit Profile studio: Main Profile rail, Basics (display name, username, pronouns, bio), Nameplate, Avatar & Decoration, Banner Color swatches, Profile Effect & Frame, Display Name Style, Theme & Banner, Server Tag and My Badges, with a live profile preview and Board / Activity / Wishlist widget panel',
      'Profile customization pickers from the recording: Change Avatar Decoration, Change Profile Frame, Change Profile Effect, Change Display Name Style (fonts, Solid/Gradient/Neon/Toon/Pop/Gummy/Prism effects, color swatches, Surprise Me) and Change Nameplate, each with live preview and Cancel / Apply',
      'Preview Nitro mode with Surprise Me, Display Name Style, Profile Theme, Profile Banner and Animated Avatar tiles plus a Get Nitro bar',
      'My Badges browser with full-size Account Age badges (Seed to Primordial), Streaming badges (Newcomer to Phenomenon), Game Variety badges (Sampler to Universalist), Nitro badges (Starter to Opal) and Server Booster badges (1 month to 24 months) using real badge art, with rarity labels, unlock info, tier cards, progress cards (Streaming, Game Variety and Nitro use their small tier icons, lock markers on locked tiers and a centered last row; Server Booster uses the small booster icons and lock markers, and the Account Age tier cards use the small Account Age icons), Get Nitro and Manage Boosts buttons and category icons, plus badge details (DABBLER, NITRO SILVER, SERVER BOOSTING) and Customize your badges',
      'Klipy GIF search added as a second live provider after Giphy: results, trending, categories, Favorites and chat messages work with Klipy, the picker shows "Fetched from Klipy" with a link to klipy.com, and the key is klipyKey in js/config.js (browser only, because Klipy asks for client-side requests)',
      'Profile widgets: Add Profile Widget (Interests and Game Stats), Games I Like, Games in Rotation, Want to Play, Game Stats, Favorite Game, Recent activity and a Wishlist tab with suggested items',
      'Full profile popout with Board / Activity / Wishlist tabs, mutual friends and mutual servers, plus a DM profile sidebar with Game Collection, Listening to Spotify, Wishlist and View Full Profile',
      'Nitro Home screen with Home / What\'s New / Best of Nitro / Plans / Compare tabs, monthly/yearly plans, compare table and the Gift Nitro flow',
      'Quests screen with All Quests / Claimed Quests tabs, quest cards, Accept Quest, empty state and the Orbs balance drawer',
      'Discover screen with Servers and Apps tabs: Gaming, Music, Entertainment, Science & Tech, Education and Student Hubs categories with joinable server cards, plus the App Directory with app categories',
      'Composer App Launcher popover with Search Apps & Commands, Recents, Promoted and Puzzle Games, and the Discover More Apps link',
      'New User Settings pages from the recording: Account Info / Password & Security / Account Status (age group confirm) / Family Center, Notifications Overview / Sounds / Badges / Email / Advanced, Server Boost, Subscriptions, Gift Inventory, Billing, Nitro, Registered Games, Activity Privacy, Game Overlay, Connected Apps / Authorized Apps, Experiments, Build Overrides, Developer Options, System and Messaging Permissions',
      'Sidebar now lists Nitro and Quests with NEW tags; Shop sidebar opens Nitro Home and Quests; Shop Browse has a category menu and the Orbs Shop shows the Orbs landing hero, Orbs-exclusive picks and orb packs'
    ],
    changed: [
      'Edit Profile buttons open the new studio instead of the old Profiles settings page; the classic Profiles page stays available in User Settings',
      'Composer gift button opens the Gift Nitro dialog and the Apps button opens the App Launcher instead of typing a slash'
    ],
    fixed: [
      'Profile theme, banner image and cosmetics update live in the studio preview after uploads and picker changes',
      'Avatar, banner and profile background rules keep image borders wrapped correctly inside the studio preview, picker previews and the full profile popout'
    ]
  },
  {
    version: '2.7',
    title: 'ChudCord Web 2.7 — Apple emoji and live Giphy GIFs',
    added: [
      'All emoji now use the Apple Color Emoji font from samuelngs/apple-emoji-ttf: picker, messages, reactions, profiles, status icons and plain text',
      'The Apple emoji font is bundled in assets/fonts/apple-emoji and inside the single file, so it works offline without installing anything',
      'GIF search and Trending return live Giphy GIFs with the Giphy key in js/config.js; an online server can keep the key in the GIPHY_KEY environment variable instead',
      'New Shop collectibles curated from extra packs: 651 more avatar decorations (735 total), 293 more nameplates (342 total, with three static ones), 64 profile border frames and 24 animated profile effects (bundle folders add one distinct item each)',
      'Profile Effects in the Shop is now its own item type with real animated profile overlays; name fonts moved to Name Styles'
    ],
    changed: [
      'GIF picker text and README now list Giphy as the live provider (the public Tenor API closed on June 30, 2026); an old TENOR_KEY still works as a fallback'
    ],
    fixed: [
      'Display names with dark colors are lightened so they stay readable on dark backgrounds, and names with bright colors are darkened on the light theme',
      'Names over nameplates in the user area and member list now show in white with a dark shadow, and the Prism and Gummy effects use readable colors on the light theme',
      'Image profile borders now wrap the whole profile popout: top and bottom ornaments sit outside the card edges, side pieces stretch to the card height and do not hang below the bottom ornament',
      'Fixed odd image borders: restored the missing Meow Meow Cat (Gray) tail and Dimensional Divide top rocks, made Dragon frames wrap the bottom of the card instead of covering the banner, and put soft glow layers behind characters, branches and flowers in every border',
      'My Account avatar decorations now use the same smaller fit size as the profile popout, so they no longer get cut off at the left edge',
      'Avatar decorations on rail DM icons, voice channel rows, DM welcome avatars and member lists in pop-up dialogs now hug the avatar',
      'GIF banners keep their animation, are sized to fit the banner by the app, and work at any size up to 1.5 MB; still pictures still need to be at least 680 × 210'
    ]
  },
  {
    version: '2.6',
    title: 'ChudCord Web 2.6 — Server settings and Boosts',
    added: [
      'Server Boosts screen: Level 1, 2 and 3 perk cards with progress lines and View Perks, Additional Perks (Server Tag, Server Tag Badge Packs, Enhanced Role Styles), Available / Spent / Total stats, level notice, How do Boosts work card and Recent Activity',
      'Boost This Server uses free demo Boosts: each profile starts with 2 Available Boosts, and you can get a free Boost when none are left',
      'Server Profile: 10 banner presets, up to 5 traits, description, game picker with search, icon colour and a live preview card',
      'Server Settings sections: Server Profile, Server Tag, Engagement, Boost Perks, Emoji, Stickers, Soundboard, Invites, Access, Integrations, App Directory, Safety Setup, Community Overview, Onboarding, Server Insights, Server Web Page and Server Template',
      'Server Tag unlocks at 3 Boosts: pick 1 to 4 letters or numbers and one of 41 badge pack icons, shown in the server preview',
      'Boost perks in action: Level 1 gives 100 emoji slots, 24 soundboard slots and an animated icon glow, Level 2 unlocks Server Banners, Level 3 adds an animated banner, glowing role styles and the Custom Server Invite Link'
    ],
    changed: [
      'Server Settings sidebar now uses the grouped layout: Boost, Expression, People, Apps, Moderation and Community',
      'System messages channel, welcome flags and default notifications moved from Overview to Engagement',
      'AutoMod now sits under Safety Setup with extra Server Safety switches',
      'Boosts, banner, traits, games, tag, emoji, stickers, sounds, apps and web page settings sync in online mode and survive reloads'
    ]
  },
  {
    version: '2.5',
    title: 'ChudCord Web 2.5 — Custom profile banners',
    added: [
      'Upload your own profile banner in Settings → Profiles → Upload Banner (PNG, JPG, WebP, GIF, BMP or AVIF up to 20 MB)',
      'Uploaded banners are center-cropped and resized to 680 × 210 with a high-quality downscale, so they look sharp in the 340 × 105 profile banner',
      'Banner images sync to other people in online mode and are saved in backups, like avatars'
    ],
    changed: [
      'Banner Color now sits behind the image and shows when no image is set or the image has transparent parts',
      'Profile banners in the profile popout, the Profiles preview and My Account show the image with cover cropping',
      'Images under 680 × 210 are refused with a message, so banners are never stretched and blurry'
    ]
  },
  {
    version: '2.4',
    title: 'ChudCord Web 2.4 — Rich link previews',
    added: [
      'Paste a link and ChudCord builds a Discord-style preview card: site name, clickable blue title, description, the page\'s big preview image and a coloured left bar',
      'New server route GET /api/preview?url=... reads a page\'s Open Graph and Twitter card tags (30 previews a minute per IP, local and private addresses blocked)',
      'Resolved previews are cached in the browser for 7 days, so they show at once after a reload; messages from other people in online mode get previews too'
    ],
    changed: [
      'Links to pages without preview tags, or when no server is running, still get a simple card with the site name, blue title and the link path',
      'The built-in previews for rust-lang.org, doc.rust-lang.org and example.com still work offline',
      'Messages with a GIF, sticker or poll do not get a link preview; code blocks and inline code are ignored'
    ]
  },
  {
    version: '2.3',
    title: 'ChudCord Web 2.3 — Live GIFs and favorites',
    added: [
      'GIF search now fetches real GIFs: Tenor first, Giphy as the fallback, and the offline library when Tenor and Giphy are not set up or not reachable',
      'The GIF picker shows where results come from: "Fetched from Tenor" or "Fetched from Giphy" (with a note when Giphy had to step in for Tenor)',
      'Favorite GIFs: click the star on any GIF to save it, then open Favorites in the GIF picker and click it to send it again',
      'GIF keys: set TENOR_KEY and GIPHY_KEY on the ChudCord server (new /api/gif proxy), or set tenorKey and giphyKey in js/config.js'
    ],
    changed: [
      'Tenor and Giphy results show the real animated image in the picker and in chat messages, not a text tile',
      'Trending GIFs and the category tiles now search live through Tenor and Giphy when available',
      'Favorites are saved as full GIF entries (image links for live GIFs), and old label-only favorites are converted on load'
    ],
    removed: [
      'The "right-click to favorite" hint in the GIF picker (right-click never saved favorites); favorites now use the star button'
    ]
  },
  {
    version: '2.2',
    title: 'ChudCord Web 2.2 — Badges, nameplates and decoration fixes',
    added: [
      '170 profile badges from two open-source MIT collections (JackMa and mezotv)',
      'Hall of Fame bots: HypeBot, DBug, Bug-Bot, Sapphire, GearBot, Spongetext and Wumpus',
      'Event badges: HypeSquad Balance (Gold) and HypeSquad Balance (King of the Hat)',
      'Nitro Basic, plus the old Nitro designs for Bronze, Silver, Gold, Platinum, Diamond, Emerald, Ruby and Fire',
      'Extra Discord tags: old Bot tag, old Verified Bot tag, AI Dark, and the Internal Employee (Staff) server badge',
      '41 server tag icons: 20 Badge Pack icons, 10 free icons and 11 legacy icons',
      'Nameplate behind your name in the bottom-left user panel'
    ],
    changed: [
      'Gifting, Account Age, Streaming, Game Time and Game Variety badges now use the real badge art',
      'Avatar decorations keep their own fit size on big avatars; the profile popout, chat messages and compact rows cap them at 1.3× the avatar so they hug it',
      'Halo, Crab, Hearts, Gears, Sparkle and Flames decorations now sit at the avatar edge',
      'Profile frames wrap the whole profile card with corner art',
      'Profile popout avatar decorations are now smaller (up to 1.3× the avatar) and sit behind the avatar picture',
      "What's New is now a changelog with Added, Changed, Removed and Fixed lists for each version"
    ],
    removed: [
      '46 hand-drawn badge icons, replaced by the real badge art',
      'The dark gap ring around the profile avatar, so decorations touch the avatar',
      'Nameplate pill and background from the profile popout (nameplates stay in the bottom user panel and member list rows)'
    ],
    fixed: [
      'Avatar decorations were cut off at the left edge of the profile popout',
      'Decorations were too big in the bottom user panel and member list rows',
      'Avatar decorations were too big on chat message avatars; they now stay close to the 40px avatar',
      'The status bubble was hidden behind the avatar decoration',
      'A big avatar decoration covered part of the profile picture in the profile popout',
      'Sparkle Ring and Flames decorations did not show on avatars because their ring fell outside the box',
      'The mute, deafen and settings buttons were hard to see on bright nameplates; they are now bold white icons with a dark shadow'
    ]
  },
  {
    version: '2.1',
    title: 'ChudCord Web 2.1 — Shop screen and cosmetics',
    added: [
      'Shop is now its own full-screen view, not part of User Settings',
      'Shop tabs: Featured, Browse, Orbs Shop and Game Shops',
      'Browse tab with search, sorting and filters for item type, colour and theme',
      'Shop bundles: Crab Rave, Blossom, Neon Nights and Bonsai Arcade',
      '84 avatar decorations (WebP images) and 49 animated nameplates (WebM with alpha) from the shared cosmetic packs'
    ],
    changed: [
      'Shop opens from the Shop row in the Direct Messages sidebar or the gift icon in the title bar',
      'Clicking a Shop item equips it straight away; equipped items show an Equipped tag'
    ],
    removed: [
      'Shop entry from the User Settings menu',
      'Green FREE badge on the sidebar Shop row'
    ]
  },
  {
    version: '2.0',
    title: 'ChudCord Web 2.0',
    added: [
      'A Discord-style layout with a title bar, server folders and a floating user panel',
      'Right-click menus everywhere, hover toolbars and inline editing',
      'Emoji, GIF and sticker pickers, plus :emoji: autocomplete',
      'Voice channels with camera and screen sharing tiles',
      'Friends, DMs, inbox, pins, search filters and a quick switcher (Ctrl K)',
      '13 Rencord plugins and live QuickCSS',
      'Threads, forum channels (#ideas), Super Reactions and the text formatting toolbar',
      'Pin channels and DMs, Move to… for channels and servers, Markdown file previews',
      'A Shop with display name styles, avatar decorations, nameplates and profile frames (all free in this demo)'
    ]
  }
];
const APP_VERSION = CHANGELOG[0].version;
const NEWS_SEEN_KEY = 'chudcord-news-seen-v1';
function newsSeenVersion() { try { return localStorage.getItem(NEWS_SEEN_KEY) || ''; } catch { return ''; } }
function newsIsNew() { return newsSeenVersion() !== APP_VERSION; }
function markNewsSeen() { try { localStorage.setItem(NEWS_SEEN_KEY, APP_VERSION); } catch { /* ignore */ } }

const NEWS_KINDS = [['added', 'Added'], ['changed', 'Changed'], ['removed', 'Removed'], ['fixed', 'Fixed']];
function newsEntryHtml(e) {
  const secs = NEWS_KINDS.filter(([k]) => Array.isArray(e[k]) && e[k].length).map(([k, label]) => `<div class="wn-sec wn-${k}"><span class="wn-tag">${label}</span><ul class="wn-list">${e[k].map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('');
  return `<div class="embed wn-card" style="--ec:var(--accent);max-width:none"><div class="e-main"><div class="e-title">${esc(e.title)}</div><div class="wn-meta">Version ${esc(e.version)}${e.date ? ' · ' + esc(e.date) : ''}</div>${secs}</div><span></span></div>`;
}
function whatsNewHtml() {
  const latest = CHANGELOG[0];
  const older = CHANGELOG.slice(1);
  return `<h2>What's New <span class="wn-ver">v${esc(APP_VERSION)}</span></h2>
    <p class="wn-lead">Every update lists what was added, changed, removed and fixed. Newest update is at the top.</p>
    ${newsEntryHtml(latest)}
    ${older.length ? `<div class="wn-old-h">Earlier updates</div>${older.map((e) => `<details class="wn-old"><summary><span>${esc(e.title)}</span><small>v${esc(e.version)}</small></summary>${newsEntryHtml(e)}</details>`).join('')}` : ''}`;
}
