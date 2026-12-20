'use strict';
/* ============================================================================
   ChudCord Web — EDIT ME section.
   Users, servers, channels and seed messages live below. Everything else
   (theme, profile, plugins, QuickCSS) can be changed in User Settings.
   ========================================================================== */
const STORE_KEY = 'rustcord-web-v2';

/* ---------- Icons (inline SVG, 24×24) ---------- */
const sv = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
const fsv = (d) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${d}</svg>`;
const I = {
  hash: sv('<path d="M5 9h15M4 15h15M10 3 8 21M16 3l-2 18"/>'),
  speaker: sv('<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
  megaphone: sv('<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Z"/><path d="M15 8a5 5 0 0 1 0 8M7 14l1.5 6h2.5l-1-5"/>'),
  rules: sv('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="m8 8 1.5 1.5L12 7M8 14l1.5 1.5L12 13M14.5 8.5H17M14.5 14.5H17"/>'),
  lock: sv('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  plus: sv('<path d="M12 5v14M5 12h14"/>'),
  chevDown: sv('<path d="m6 9 6 6 6-6"/>'),
  chevRight: sv('<path d="m9 6 6 6-6 6"/>'),
  chevLeft: sv('<path d="m15 6-6 6 6 6"/>'),
  x: sv('<path d="M6 6l12 12M18 6 6 18"/>'),
  gear: sv('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>'),
  invite: sv('<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M19 8v6M16 11h6"/>'),
  smile: sv('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="2.8"/>'),
  smilePlus: sv('<path d="M21 12a9 9 0 1 1-9-9"/><path d="M8.5 14.5c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2M9 9.5h.01M15 9.5h.01M19 2v6M16 5h6"/>'),
  reply: sv('<path d="M10 9 5 14l5 5"/><path d="M5 14h9a5 5 0 0 0 5-5V5"/>'),
  forward: sv('<path d="m14 9 5 5-5 5"/><path d="M19 14h-9a5 5 0 0 1-5-5V5"/>'),
  copy: sv('<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>'),
  pin: sv('<path d="M9 3h6l-1 6 4 4v2H6v-2l4-4-1-6Z"/><path d="M12 15v6"/>'),
  mail: sv('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
  link: sv('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  trash: sv('<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 11v6M14 11v6"/>'),
  id: sv('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9v6M11 9v6h2a3 3 0 0 0 0-6h-2Z"/>'),
  edit: sv('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
  more: fsv('<circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>'),
  thread: sv('<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H8l-4 3v-5.2A7.5 7.5 0 0 1 12.5 4 7.5 7.5 0 0 1 20 11.5Z"/><path d="M9 10h7M9 13h4"/>'),
  bell: sv('<path d="M18 9a6 6 0 1 0-12 0c0 5-2 6.5-2 6.5h16S18 14 18 9"/><path d="M10 19.5a2.2 2.2 0 0 0 4 0"/>'),
  bellOff: sv('<path d="M18 9a6 6 0 0 0-9.4-5M6.3 6.4A6 6 0 0 0 6 9c0 5-2 6.5-2 6.5h11.5M10 19.5a2.2 2.2 0 0 0 4 0M3 3l18 18"/>'),
  users: sv('<circle cx="9" cy="8" r="3.4"/><path d="M2.5 20c.6-3.4 3.2-5.3 6.5-5.3s5.9 1.9 6.5 5.3"/><path d="M16 4.8a3.4 3.4 0 0 1 0 6.4M17.6 14.8c2.2.6 3.6 2.1 3.9 5.2"/>'),
  search: sv('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  inbox: sv('<path d="M3 13h5l1.5 3h5l1.5-3h5"/><path d="M5.5 5h13L21 13v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6Z"/>'),
  help: sv('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 0 1 5 1c0 1.8-2.5 2.2-2.5 3.8M12 17h.01"/>'),
  arrowL: sv('<path d="M19 12H5M11 18l-6-6 6-6"/>'),
  arrowR: sv('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  arrowDown: sv('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  mic: sv('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  micOff: sv('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M3 3l18 18"/>'),
  head: sv('<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.5" height="7" rx="2"/><rect x="16.5" y="14" width="4.5" height="7" rx="2"/>'),
  headOff: sv('<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.5" height="7" rx="2"/><rect x="16.5" y="14" width="4.5" height="7" rx="2"/><path d="M3 3l18 18"/>'),
  hang: sv('<path d="M3 13.5c5-5 13-5 18 0l-2.2 2.6a1.2 1.2 0 0 1-1.6.2L15 14.8V12a12 12 0 0 0-6 0v2.8l-2.2 1.5a1.2 1.2 0 0 1-1.6-.2Z"/>'),
  video: sv('<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>'),
  screen: sv('<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4M12 13V8M9.5 10.5 12 8l2.5 2.5"/>'),
  rocket: sv('<path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M14 4c3-1.5 6-1 6-1s.5 3-1 6l-6 6-5-5Z"/><path d="M9 10H5l3-4h5M14 15v4l4-3v-5"/>'),
  sparkle: sv('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>'),
  signal: sv('<path d="M5 20v-4M10 20v-8M15 20V8M20 20V4"/>'),
  calendar: sv('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  boost: sv('<path d="M12 2 20 7v10l-8 5-8-5V7Z"/><path d="m12 7 4 2.5v5L12 17l-4-2.5v-5Z"/>'),
  compass: sv('<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5Z"/>'),
  folder: fsv('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>'),
  download: sv('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
  upload: sv('<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>'),
  file: sv('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6"/>'),
  gift: sv('<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M12 8v13M12 8H8.5A2.5 2.5 0 1 1 11 5.5L12 8Zm0 0h3.5A2.5 2.5 0 1 0 13 5.5L12 8Z"/>'),
  gif: sv('<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M10 10H8a1.5 1.5 0 0 0-1.5 1.5v1A1.5 1.5 0 0 0 8 14h1.5v-1.5H8.5M12.5 10v4M15.5 14v-4h3M15.5 12h2"/>'),
  sticker: sv('<path d="M20 12a8 8 0 1 0-8 8h3l5-5Z"/><path d="M15 20v-3a2 2 0 0 1 2-2h3M9.2 10h.01M14.8 10h.01M9 14c.8.8 1.8 1.2 3 1.2"/>'),
  apps: sv('<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="3.7"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><path d="M17.2 14v6.5M14 17.2h6.5"/>'),
  check: sv('<path d="m5 12 5 5 9-10"/>'),
  checkAll: sv('<path d="m2 12 5 5 9-10M12 16l1 1 9-10"/>'),
  at: sv('<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>'),
  moon: sv('<path d="M20 13A8 8 0 1 1 11 4a6.5 6.5 0 0 0 9 9Z"/>'),
  pad: sv('<path d="M6 8h12a4 4 0 0 1 4 4v1a4 4 0 0 1-7 2.7L14 15h-4l-1 .7A4 4 0 0 1 2 13v-1a4 4 0 0 1 4-4Z"/><path d="M7 10.5v3M5.5 12h3M16 11h.01M18 13h.01"/>'),
  music: sv('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'),
  play: fsv('<path d="M7 4.5v15l12-7.5Z"/>'),
  pause: fsv('<rect x="6" y="4.5" width="4" height="15" rx="1.3"/><rect x="14" y="4.5" width="4" height="15" rx="1.3"/>'),
  prev: fsv('<rect x="5" y="5" width="2.5" height="14" rx="1"/><path d="M19 5.5v13L9 12Z"/>'),
  next: fsv('<rect x="16.5" y="5" width="2.5" height="14" rx="1"/><path d="M5 5.5v13L15 12Z"/>'),
  shuffle: sv('<path d="M3 7h3c4 0 6 10 10 10h5M3 17h3c1.6 0 2.8-.9 3.8-2.2M14.2 9.2C15.2 7.9 16.4 7 18 7h3M18 4l3 3-3 3M18 14l3 3-3 3"/>'),
  repeat: sv('<path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>'),
  queue: sv('<path d="M3 6h13M3 12h13M3 18h8M17 15v6l4-3Z"/>'),
  volume: sv('<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>'),
  eye: sv('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: sv('<path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.9 3.8M6.6 6.6A16 16 0 0 0 2 12s3.5 7 10 7a9.5 9.5 0 0 0 5.4-1.6M3 3l18 18M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  star: sv('<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9Z"/>'),
  desktop: sv('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
  mobile: sv('<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>'),
  web: sv('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3Z"/>'),
  console: sv('<path d="M6 8h12a4 4 0 0 1 4 4v1a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4v-1a4 4 0 0 1 4-4Z"/><path d="M8 11v4M6 13h4M15.5 12h.01M18 14.5h.01"/>'),
  logout: sv('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/>'),
  friends: sv('<circle cx="9" cy="8" r="3.4"/><path d="M2.5 20c.6-3.4 3.2-5.3 6.5-5.3s5.9 1.9 6.5 5.3"/><path d="M16 4.8a3.4 3.4 0 0 1 0 6.4M17.6 14.8c2.2.6 3.6 2.1 3.9 5.2"/>'),
  chat: sv('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"/>'),
  phone: sv('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z"/>'),
  menu: sv('<path d="M4 6h16M4 12h16M4 18h16"/>'),
  verified: fsv('<path d="m10.2 15.6-3.4-3.4 1.4-1.4 2 2 5.6-5.6 1.4 1.4Z"/>'),
  palette: sv('<path d="M12 21a9 9 0 1 1 9-9c0 2.5-2 3.5-3.5 3.5H15a2 2 0 0 0-1.5 3.3c.6.8.1 2.2-1.5 2.2Z"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15.5" cy="8" r="1"/>'),
  emojiSm: sv('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2M9 9.5h.01M15 9.5h.01"/>'),
  clock: sv('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  leaf: sv('<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="M5 19 14 10"/>'),
  joinArrow: sv('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  pinFill: fsv('<path d="M9 3h6l-1 6 4 4v2h-5v6l-1 1-1-1v-6H6v-2l4-4Z"/>'),
  key: sv('<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M14 9l2 2"/>'),
  shield: sv('<path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6Z"/>'),
  keyboard: sv('<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>'),
  globe: sv('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3Z"/>'),
  code: sv('<path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>'),
  puzzle: sv('<path d="M10 4a2 2 0 1 1 4 0v2h4v4h-2a2 2 0 1 0 0 4h2v4h-4v-2a2 2 0 1 0-4 0v2H6v-4H4a2 2 0 1 1 0-4h2V6h4Z"/>'),
  user: sv('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  card: sv('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/>'),
  access: sv('<circle cx="12" cy="4.5" r="1.5"/><path d="M5 8l7 1.5L19 8M12 9.5V15l-3 6M12 15l3 6"/>'),
  spoiler: sv('<path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.9 3.8M6.6 6.6A16 16 0 0 0 2 12s3.5 7 10 7a9.5 9.5 0 0 0 5.4-1.6M3 3l18 18"/>'),
  image: sv('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>'),
  forum: sv('<path d="M3 5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H8l-4 3v-3.2A2 2 0 0 1 3 11Z"/><path d="M19 8h.5A1.5 1.5 0 0 1 21 9.5V17v3l-3-2h-6a2 2 0 0 1-2-2v-1"/>'),
  stage: sv('<circle cx="12" cy="10" r="3"/><path d="M7.8 14.2a6 6 0 1 1 8.4 0M4.9 17.1a10 10 0 1 1 14.2 0M12 13v8"/>'),
  book: sv('<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5Z"/><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H20v-3M8 7h8M8 11h6"/>'),
  bookmark: sv('<path d="M6 3h12v18l-6-4-6 4Z"/>'),
  poll: sv('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  sound: sv('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>')
};
const LOGO_SVG = '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M5.5 8.5a4 4 0 0 1 4-4h13a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4h-7.3l-5.1 4.2c-.7.6-1.8.1-1.8-.9v-3.3h-.3a3.5 3.5 0 0 1-3.5-3.5v-10Z" fill="currentColor"/><circle cx="12.2" cy="13.3" r="1.7" fill="var(--rail)"/><circle cx="19.8" cy="13.3" r="1.7" fill="var(--rail)"/><path d="M12.6 17.6c1 1.2 5.8 1.2 6.8 0" stroke="var(--rail)" stroke-width="1.8" stroke-linecap="round"/></svg>';

/* ---------- Themes ----------
   Discord's own design tokens for Light, Ash, Dark and Onyx, and its Nitro
   gradient presets with the same mixing maths (values as documented in the
   RustCord project's style.rs). */
const DTOK = {
  light: { lowest: '#f3f3f4', lower: '#fbfbfb', low: '#fbfbfb', high: '#ffffff', higher: '#ffffff', input: '#f7f7f8', text: '#2e2e34', muted: '#6d6f78', strong: '#28282d', channels: '#666872', inter: '#595a63', link: '#006dd4', modN: 0.16, modS: 0.24 },
  ash: { lowest: '#2c2d32', lower: '#323339', low: '#36373e', high: '#393a41', higher: '#3c3d45', input: '#393a41', text: '#f3f3f4', muted: '#abacb2', strong: '#ffffff', channels: '#999aa1', inter: '#c5c6ca', link: '#76aff6', modN: 0.16, modS: 0.2 },
  dark: { lowest: '#121214', lower: '#1a1a1e', low: '#202024', high: '#242429', higher: '#28282d', input: '#222327', text: '#efeff1', muted: '#96979e', strong: '#fbfbfb', channels: '#81828a', inter: '#abacb2', link: '#4d96ee', modN: 0.16, modS: 0.2 },
  onyx: { lowest: '#000000', lower: '#000000', low: '#000000', high: '#0a0a0c', higher: '#121214', input: '#101013', text: '#d4d5d8', muted: '#81828a', strong: '#dcdcdf', channels: '#7a7b83', inter: '#96979e', link: '#2781e7', modN: 0.2, modS: 0.24 }
};
/* Code block colours per base theme: code, keyword, type, title, attribute, number, string, builtin, comment. */
const SYNTAX = {
  dark: ['#e8e8ec', '#ffadaa', '#ffa5e9', '#b1c0ff', '#9dc6fa', '#f2b696', '#93d0a6', '#f6b463', '#aeaeb6'],
  ash: ['#fdfdff', '#fecac9', '#fec5f1', '#c9d4ff', '#bcd8ff', '#fbcdb7', '#ade3bd', '#fecf83', '#c2c2c9'],
  onyx: ['#d3d4d9', '#fa9694', '#ff84df', '#9aacfe', '#82b4f6', '#e8a17c', '#7fc094', '#e4a65d', '#a0a1a9'],
  light: ['#282630', '#7b1926', '#711a5e', '#303783', '#0d3e7f', '#6d2a10', '#0b4a2a', '#63330f', '#4d4c57']
};
const modc = (a) => `rgba(151,151,159,${a})`;
function discordVars(name) {
  const t = DTOK[name];
  return {
    '--rail': t.lowest, '--side': t.lowest, '--side-over': 'transparent', '--chat': t.lower, '--input': t.input, '--panel': t.high,
    '--hover': modc(0.12), '--active': modc(t.modN), '--msghover': modc(0.06),
    '--float': t.higher, '--float-text': t.text, '--popout': t.higher, '--popbg': t.higher, '--modalbg': name === 'light' ? '#ffffff' : t.high, '--solid-chat': t.lower,
    '--embed': name === 'light' ? '#ffffff' : t.high, '--border': modc(name === 'light' ? 0.24 : 0.12),
    '--text': t.text, '--header': t.strong, '--header2': t.inter, '--muted': t.muted, '--channel': t.channels, '--icon': t.inter, '--icon-hover': t.strong,
    '--link': t.link, '--spine': modc(0.5), '--code': name === 'light' ? t.lowest : t.low, '--scroll': '#66676f', '--app-bg': t.lowest
  };
}
const THEMES = {
  light: { name: 'Light', accent: '#5865f2', light: true, base: 'light', vars: discordVars('light') },
  ash: { name: 'Ash', accent: '#5865f2', base: 'ash', vars: discordVars('ash') },
  dark: { name: 'Dark', accent: '#5865f2', base: 'dark', vars: discordVars('dark') },
  onyx: { name: 'Onyx', accent: '#5865f2', base: 'onyx', vars: discordVars('onyx') },
  navy: { name: 'RustCord Navy', accent: '#5865f2', base: 'dark', vars: {
    '--rail': '#141526', '--side': '#1b1c31', '--side-over': '#1b1c31', '--chat': '#1f2037', '--input': '#282a44', '--panel': '#181930',
    '--hover': 'rgba(120,125,190,.12)', '--active': 'rgba(120,125,190,.24)', '--msghover': 'rgba(0,0,0,.12)',
    '--float': '#0f1020', '--float-text': '#f4f5ff', '--popout': '#191a2e', '--popbg': '#1b1c31', '--modalbg': '#1f2037', '--solid-chat': '#1f2037',
    '--embed': '#1a1b30', '--border': 'rgba(140,150,230,.12)',
    '--text': '#dfe1f0', '--header': '#f4f5ff', '--header2': '#b7bad6', '--muted': '#8e92b3', '--channel': '#8e92b3', '--icon': '#b5b8d4', '--icon-hover': '#e4e6f7',
    '--link': '#00a8fc', '--spine': '#4e5175', '--code': '#14152a', '--scroll': '#2c2e4d', '--app-bg': '#141526' } }
};
/* Nitro "Color" themes: [id, name, light, angle, [[hex, stop%], ...]] in Discord's picker order. */
const GRADIENTS = [
  [0, 'Mint Apple', true, 180, [['#56b69f', 6.15], ['#63bc61', 48.7], ['#9eca67', 93.07]]],
  [1, 'Citrus Sherbert', true, 180, [['#f3b336', 31.1], ['#ee8558', 67.09]]],
  [2, 'Retro Raincloud', true, 148, [['#3a7ca1', 5.64], ['#7f7eb9', 26.38], ['#7f7eb9', 49.92], ['#3a7ca1', 73.12]]],
  [3, 'Hanami', true, 38, [['#efaab3', 3.56], ['#efd696', 35.49], ['#a6daa2', 68.78]]],
  [4, 'Sunrise', true, 154, [['#9f4175', 8.62], ['#c49064', 48.07], ['#a6953d', 76.04]]],
  [5, 'Cotton Candy', true, 180, [['#f4abb8', 8.5], ['#b1c2fc', 94.28]]],
  [6, 'LoFi Vibes', true, 179, [['#a4c0f7', 7.08], ['#a9e4e8', 34.94], ['#b0e2b8', 65.12], ['#cfdfa2', 96.23]]],
  [7, 'Desert Khaki', true, 38, [['#e7dbd0', 12.92], ['#dfd0b2', 32.92], ['#e0d6a3', 52.11]]],
  [8, 'Sunset', false, 141, [['#48288c', 27.57], ['#db7f4b', 71.25]]],
  [9, 'Chroma Glow', false, 128, [['#0eb5bf', 3.94], ['#4c0ce0', 26.1], ['#a308a7', 39.82], ['#9a53ff', 56.89], ['#218be0', 76.45]]],
  [10, 'Forest', false, 162, [['#142215', 11.2], ['#2d4d39', 29.93], ['#454c32', 48.64], ['#5a7c58', 67.85], ['#a98e4b', 83.54]]],
  [11, 'Crimson Moon', false, 64, [['#950909', 16.17], ['#000000', 72]]],
  [12, 'Midnight Blurple', false, 48, [['#5348ca', 11.21], ['#140730', 61.92]]],
  [13, 'Mars', false, 170, [['#895240', 14.61], ['#8f4343', 74.62]]],
  [14, 'Dusk', false, 180, [['#665069', 12.84], ['#91a3d1', 85.99]]],
  [15, 'Under the Sea', false, 179, [['#647962', 1.91], ['#588575', 48.99], ['#6a8482', 96.35]]],
  [17, 'Retro Storm', false, 148, [['#3a7ca1', 5.64], ['#58579a', 26.38], ['#58579a', 49.92], ['#3a7ca1', 73.12]]],
  [18, 'Neon Nights', false, 180, [['#01a89e', 0], ['#7d60ba', 50], ['#b43898', 100]]],
  [20, 'Strawberry Lemonade', false, 161, [['#af1a6c', 18.79], ['#c26b20', 49.76], ['#e7a525', 80.72]]],
  [21, 'Aurora', false, 239, [['#062053', 10.39], ['#191fbb', 26.87], ['#13929a', 48.31], ['#218573', 64.98], ['#051a81', 92.5]]],
  [19, 'Sepia', false, 69, [['#857664', 14.14], ['#5b4421', 60.35]]],
  [22, 'Blurple Twilight', false, 47, [['#2c3fe7', 11.18], ['#261d83', 64.54]]],
  [16, 'Memory Lane', true, 180, [['#7289da', 4], ['#4e5d94', 96]]],
  [23, 'Hexagon', false, 135, [['#4645ff', 0], ['#af01f3', 33.33], ['#ff6698', 66.67], ['#f89a03', 100]]]
].map(([id, name, light, angle, stops]) => ({ id, key: 'g' + id, name, light, angle, stops }));
const gradientCss = (g) => `linear-gradient(${g.angle}deg, ${g.stops.map(([c, p]) => `${c} ${p}%`).join(', ')})`;
function hexToRgbArr(h) { return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); }
function rgbToHex(a) { return '#' + a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
function mixHex(a, b, k) { const x = hexToRgbArr(a), y = hexToRgbArr(b); return rgbToHex(x.map((v, i) => v + (y[i] - v) * k)); }
function lum(h) { const [r, g, b] = hexToRgbArr(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
function hueOf(h) {
  const [r, g, b] = hexToRgbArr(h).map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 0;
  let hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hh *= 60; return hh < 0 ? hh + 360 : hh;
}
function hslHex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return rgbToHex([r, g, b].map((v) => (v + m) * 255));
}
function gradientTheme(g) {
  const light = g.light, base = light ? 'light' : 'dark', t = DTOK[base];
  const first = g.stops[0][0], last = g.stops[g.stops.length - 1][0];
  let [lighter, darker] = lum(first) > lum(last) ? [first, last] : [last, first];
  if (hueOf(darker) === 0) darker = lighter;
  const th = hueOf(light ? darker : lighter);
  const blue = th >= 200 && th <= 300;
  const textC = hslHex(th, 1, light ? (blue ? 0.25 : 0.15) : (blue ? 0.8 : 0.95));
  const baseC = light ? hslHex(hueOf(lighter), 1, 0.9) : hslHex(hueOf(darker), 1, 0.05);
  const surf = (c) => mixHex(c, baseC, 50 / 150), txt = (c) => mixHex(c, textC, 38 / 138);
  const ov = light ? '255,255,255' : '0,0,0';
  return {
    name: g.name, accent: '#5865f2', light, base, gradient: true,
    vars: {
      '--rail': `rgba(${ov},${light ? 0.65 : 0.7})`, '--side': `rgba(${ov},${light ? 0.65 : 0.7})`, '--side-over': 'transparent', '--chat': `rgba(${ov},${light ? 0.85 : 0.8})`,
      '--input': light ? 'rgba(255,255,255,.6)' : 'rgba(255,255,255,.07)', '--panel': light ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.35)',
      '--hover': modc(0.12), '--active': modc(t.modN), '--msghover': modc(0.06),
      '--float': surf(t.higher), '--float-text': txt(t.text), '--popout': surf(t.higher), '--popbg': surf(t.higher), '--modalbg': surf(light ? '#ffffff' : t.high), '--solid-chat': surf(t.lower),
      '--embed': light ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.28)', '--border': modc(light ? 0.28 : 0.16),
      '--text': txt(t.text), '--header': txt(t.strong), '--header2': txt(t.inter), '--muted': txt(t.muted), '--channel': txt(t.channels), '--icon': txt(t.inter), '--icon-hover': txt(t.strong),
      '--link': t.link, '--spine': modc(0.5), '--code': light ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.32)', '--scroll': mixHex('#66676f', surf(t.lowest), 0.4), '--app-bg': gradientCss(g)
    }
  };
}
for (const g of GRADIENTS) THEMES[g.key] = gradientTheme(g);
const BASE_THEMES = ['light', 'ash', 'dark', 'onyx', 'navy'];
function themeKeyFromName(raw) {
  const n = String(raw || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!n) return null;
  for (const [k, t] of Object.entries(THEMES)) if (k === n || t.name.toLowerCase().replace(/[^a-z0-9]/g, '') === n) return k;
  return null;
}
const ACCENTS = ['#5865f2', '#eb459e', '#23a55a', '#f0b232', '#f74c00', '#ed4245', '#00a8fc', '#9b59b6', '#1abc9c'];

/* ---------- Rencord demo plugins ---------- */
const PLUGINS = [
  { id: 'clearUrls', name: 'ClearURLs', icon: '🧹', def: true, desc: 'Removes tracking parameters (utm_*, fbclid, gclid, si…) from links you send and links you see.' },
  { id: 'textReplace', name: 'TextReplace', icon: '🔁', def: true, desc: 'Replaces words in your outgoing messages with your own find => replace rules.' },
  { id: 'messageLogger', name: 'MessageLogger', icon: '🗂️', def: true, desc: 'Deleted messages stay in red instead of vanishing, and edits keep their history.' },
  { id: 'noReplyMention', name: 'NoReplyMention', icon: '🔕', def: false, desc: 'Replies start with the @mention toggle off, so nobody gets pinged.' },
  { id: 'sendTimestamps', name: 'SendTimestamps', icon: '🕒', def: true, desc: 'Turns a time like 14:30 in your message into a timestamp that shows in everyone\'s own time zone.' },
  { id: 'silentMessageToggle', name: 'SilentMessageToggle', icon: '🌙', def: true, desc: 'Adds a moon button to the message box. Silent messages do not send notifications.' },
  { id: 'memberCount', name: 'MemberCount', icon: '👥', def: true, desc: 'Shows how many people are in the server and how many are online.' },
  { id: 'platformIndicators', name: 'PlatformIndicators', icon: '📱', def: true, desc: 'Shows which device someone is on next to their name.' },
  { id: 'readAllNotifications', name: 'ReadAllNotifications', icon: '✅', def: true, desc: 'Adds a Read All button to the server list that clears every unread badge.' },
  { id: 'callTimer', name: 'CallTimer', icon: '⏱️', def: true, desc: 'Shows how long you have been in a voice call.' },
  { id: 'showMeYourName', name: 'ShowMeYourName', icon: '🏷️', def: false, desc: 'Shows usernames next to display names in chat.' },
  { id: 'betterFolders', name: 'BetterFolders', icon: '📁', def: true, desc: 'Lets server folders open and close with a click and remembers their state.' },
  { id: 'fakeMuteSounds', name: 'NotificationSounds', icon: '🔔', def: true, desc: 'Plays a short synthesized ping when you are mentioned somewhere else.' }
];

/* ---------- People ---------- */
const ROLES = {
  crab: { name: 'Crab', color: '#f0743e', icon: '🦀', hoist: true, pos: 1 },
  paperclip: { name: 'Paperclip', color: '#f5c84b', icon: '📎', hoist: true, pos: 2 },
  unsafe: { name: 'Unsafe', color: '#f25fae', icon: '', hoist: true, pos: 3 },
  bots: { name: 'Bots', color: '#3fd17a', icon: '', hoist: true, pos: 4 },
  mod: { name: 'Moderator', color: '#5aa9ff', icon: '🛡️', hoist: false, pos: 5 },
  tester: { name: 'Plugin Tester', color: '#9b84ee', icon: '', hoist: false, pos: 6 }
};
const USERS = {
  rencord: { name: 'Rencord Bot', username: 'rencord', avatar: '🧩', color: '#1f9d55', roles: ['bots'], status: 'online', device: 'desktop', bot: true, verified: true,
    activity: { type: 'playing', text: 'with crabs' }, banner: '#23a55a', bio: 'Demo helper bot. Try `/help` in any channel.', badges: ['bot-automod', 'bot-slash'], since: '2024-01-01' },
  bors: { name: 'bors', username: 'bors', avatar: '🤖', color: '#6b7280', roles: ['bots'], status: 'offline', device: 'desktop', bot: true, bio: 'Merge queue robot. Beep.', since: '2014-01-01' },
  rustfmt: { name: 'rustfmt', username: 'rustfmt', avatar: '✨', color: '#7c5cd6', roles: [], status: 'offline', device: 'console', bio: 'Spaces, not tabs. Four of them.', since: '2015-09-09' }
};

const JOIN_LINES = ['Yay you made it, {u}!', 'Welcome, {u}. We hope you brought pizza.', '{u} just landed.', '{u} joined the party.', 'Glad you\'re here, {u}.', 'Good to see you, {u}.'];

/* ---------- Emoji (char name keywords) ---------- */
const EMOJI_SRC = {
  people: ['😀', 'People', '😀 grinning happy smile|😃 smiley happy|😄 smile happy|😁 grin|😆 laughing lol|😅 sweat_smile|🤣 rofl lol|😂 joy laugh tears lol|🙂 slight_smile|🙃 upside_down|🫠 melting|😉 wink|😊 blush|😇 innocent angel halo|🥰 smiling_face_with_hearts love|😍 heart_eyes love|🤩 star_struck|😘 kissing_heart|😗 kissing|😚 kissing_closed_eyes|🥲 smiling_face_with_tear|😋 yum|😛 stuck_out_tongue|😜 stuck_out_tongue_winking_eye|🤪 zany_face crazy|😝 stuck_out_tongue_closed_eyes|🤑 money_mouth|🤗 hugging hug|🤭 hand_over_mouth|🫣 peeking|🤫 shushing quiet|🤔 thinking hmm|🫡 saluting_face salute|🤐 zipper_mouth|🤨 raised_eyebrow|😐 neutral_face|😑 expressionless|😶 no_mouth|😏 smirk|😒 unamused|🙄 rolling_eyes|😬 grimacing|🤥 lying_face|😌 relieved|😔 pensive|😪 sleepy|🤤 drooling_face|😴 sleeping zzz|😷 mask|🤒 thermometer_face sick|🤕 head_bandage|🤢 nauseated_face|🤮 vomiting|🤧 sneezing_face|🥵 hot_face|🥶 cold_face|🥴 woozy_face|😵 dizzy_face|🤯 exploding_head mind_blown|🤠 cowboy|🥳 partying_face party|🥸 disguised_face|😎 sunglasses cool|🤓 nerd|🧐 monocle|😕 confused|😟 worried|🙁 slight_frown|😮 open_mouth|😯 hushed|😲 astonished|😳 flushed|🥺 pleading_face please|🥹 face_holding_back_tears|😦 frowning|😧 anguished|😨 fearful|😰 cold_sweat|😥 disappointed_relieved|😢 cry|😭 sob cry|😱 scream|😖 confounded|😣 persevere|😞 disappointed|😓 sweat|😩 weary|😫 tired_face|🥱 yawning_face|😤 triumph huff|😡 rage angry|😠 angry|🤬 cursing|😈 smiling_imp devil|👿 imp|💀 skull dead|☠️ skull_and_crossbones|💩 poop|🤡 clown|👻 ghost|👽 alien|🤖 robot bot|😺 smiley_cat|😹 joy_cat|😻 heart_eyes_cat|🙈 see_no_evil monkey|🙉 hear_no_evil|🙊 speak_no_evil|👋 wave hi hello|🤚 raised_back_of_hand|✋ raised_hand|🖖 vulcan|👌 ok_hand|🤌 pinched_fingers|✌️ v peace|🤞 crossed_fingers|🤟 love_you_gesture|🤘 metal rock|🤙 call_me|👈 point_left|👉 point_right|👆 point_up_2|👇 point_down|☝️ point_up|👍 thumbsup +1 yes like|👎 thumbsdown -1 no|✊ fist|👊 punch|👏 clap applause|🙌 raised_hands yay|🫶 heart_hands|👐 open_hands|🤝 handshake deal|🙏 pray please thanks|✍️ writing_hand|💪 muscle strong flex|🤦 facepalm|🤷 shrug|🙅 no_good|🙆 ok_woman|💁 information_desk_person|🙋 raising_hand|🧠 brain|👀 eyes look|👁️ eye|👅 tongue|👄 lips'],
  nature: ['🐵', 'Nature', '🐵 monkey_face|🐒 monkey|🐶 dog|🐱 cat|🐭 mouse|🐹 hamster|🐰 rabbit|🦊 fox|🐻 bear|🐼 panda|🐨 koala|🐯 tiger|🦁 lion|🐮 cow|🐷 pig|🐸 frog|🐔 chicken|🐧 penguin|🐦 bird|🐤 baby_chick|🦆 duck|🦅 eagle|🦉 owl|🦇 bat|🐺 wolf|🐴 horse|🦄 unicorn|🐝 bee|🐛 bug|🦋 butterfly|🐌 snail|🐞 lady_beetle ladybug|🐜 ant|🕷️ spider|🦂 scorpion|🐢 turtle|🐍 snake|🦎 lizard|🦖 t_rex|🦕 sauropod|🐙 octopus|🦑 squid|🦐 shrimp|🦞 lobster|🦀 crab rust ferris|🐡 blowfish|🐠 tropical_fish|🐟 fish|🐬 dolphin|🐳 whale|🦈 shark|🦭 seal|🐊 crocodile|🦔 hedgehog corro|🌵 cactus|🎄 christmas_tree|🌲 evergreen_tree|🌳 deciduous_tree|🌴 palm_tree|🌱 seedling|🌿 herb|☘️ shamrock|🍀 four_leaf_clover|🍁 maple_leaf|🍄 mushroom|🌸 cherry_blossom|🌹 rose|🌺 hibiscus|🌻 sunflower|🌼 blossom|🌷 tulip|🌞 sun_with_face|🌝 full_moon_with_face|🌙 crescent_moon moon|⭐ star|🌟 star2 glowing|✨ sparkles|⚡ zap lightning|🔥 fire lit|🌈 rainbow|☀️ sunny sun|⛅ partly_sunny|☁️ cloud|🌧️ cloud_with_rain|⛈️ thunder_cloud_and_rain|❄️ snowflake|☃️ snowman2|⛄ snowman|🌊 ocean wave|💧 droplet|🪐 ringed_planet'],
  food: ['🍇', 'Food & Drink', '🍏 green_apple|🍎 apple|🍐 pear|🍊 tangerine|🍋 lemon|🍌 banana|🍉 watermelon|🍇 grapes|🍓 strawberry|🫐 blueberries|🍒 cherries|🍑 peach|🥭 mango|🍍 pineapple|🥥 coconut|🥝 kiwi|🍅 tomato|🥑 avocado|🥦 broccoli|🌶️ hot_pepper|🌽 corn|🥕 carrot|🥐 croissant|🍞 bread|🥨 pretzel|🧀 cheese|🥚 egg|🍳 cooking|🥞 pancakes|🧇 waffle|🥓 bacon|🍗 poultry_leg|🍖 meat_on_bone|🌭 hotdog|🍔 hamburger burger|🍟 fries|🍕 pizza|🥪 sandwich|🌮 taco|🌯 burrito|🥗 salad|🍝 spaghetti|🍜 ramen noodles|🍲 stew|🍣 sushi|🍱 bento|🥟 dumpling|🍤 fried_shrimp|🍙 rice_ball|🍚 rice|🍦 icecream|🍩 doughnut donut|🍪 cookie|🎂 birthday cake|🍰 cake|🧁 cupcake|🍫 chocolate_bar|🍬 candy|🍭 lollipop|🍿 popcorn|🥛 milk|☕ coffee|🍵 tea|🧋 bubble_tea boba|🥤 cup_with_straw soda|🧃 beverage_box|🍺 beer|🍻 beers|🥂 champagne_glass cheers|🍷 wine_glass|🍹 tropical_drink|🧊 ice_cube'],
  activities: ['🎃', 'Activities', '🎃 jack_o_lantern|🎆 fireworks|🎇 sparkler|🎈 balloon|🎉 tada party|🎊 confetti_ball|🎁 gift present|🎀 ribbon|🎟️ tickets|🏆 trophy|🥇 first_place|🥈 second_place|🥉 third_place|🏅 medal|⚽ soccer|🏀 basketball|🏈 football|⚾ baseball|🎾 tennis|🏐 volleyball|🏉 rugby_football|🎱 8ball|🏓 ping_pong|🏸 badminton|🥊 boxing_glove|🎯 dart bullseye|🎳 bowling|⛳ golf|🎣 fishing|🎿 ski|🛹 skateboard|🎮 video_game controller|🕹️ joystick|🎲 game_die dice|🧩 jigsaw puzzle plugin rencord|♟️ chess_pawn|🎭 performing_arts|🎨 art palette theme|🎬 clapper|🎤 microphone|🎧 headphones music|🎼 musical_score|🎹 musical_keyboard|🥁 drum|🎷 saxophone|🎺 trumpet|🎸 guitar|🎻 violin|🪕 banjo|🪙 coin'],
  travel: ['🌍', 'Travel & Places', '🌍 earth_africa globe world|🌎 earth_americas|🌏 earth_asia|🚗 red_car car|🚕 taxi|🚙 blue_car|🚌 bus|🏎️ race_car|🚓 police_car|🚑 ambulance|🚒 fire_engine|🚚 truck|🚲 bike|🛴 scooter|🏍️ motorcycle|🚂 steam_locomotive train|🚄 bullettrain_side|✈️ airplane plane|🚀 rocket launch ship|🛸 flying_saucer ufo|🚁 helicopter|⛵ sailboat|🚤 speedboat|🛳️ cruise_ship|⚓ anchor|🗺️ world_map|🗿 moyai|🗽 statue_of_liberty|🗼 tokyo_tower|🏰 european_castle|🏯 japanese_castle|🎡 ferris_wheel|🎢 roller_coaster|🏖️ beach|🏝️ island|🏜️ desert|🌋 volcano|⛰️ mountain|🏕️ camping|🏠 house|🏡 house_with_garden|🏢 office|🏥 hospital|🏫 school|🌃 night_with_stars|🌆 city_sunset|🌇 city_sunrise|🌉 bridge_at_night|🌌 milky_way'],
  objects: ['👓', 'Objects', '⌚ watch|📱 iphone mobile phone|💻 computer laptop|⌨️ keyboard|🖥️ desktop|🖱️ mouse_three_button|💾 floppy_disk|💿 cd|📷 camera|🎥 movie_camera|📺 tv|📻 radio|🔋 battery|🔌 electric_plug|💡 bulb idea|🔦 flashlight|🕯️ candle|📚 books|📖 book|📝 memo note|✏️ pencil2|🖊️ pen|🖍️ crayon|📎 paperclip clippy|📌 pushpin pin|📍 round_pushpin|✂️ scissors|🗑️ wastebasket trash|🔒 lock|🔓 unlock|🔑 key|🔨 hammer|🪓 axe|🛠️ tools|🔧 wrench|🔩 nut_and_bolt|⚙️ gear settings|🧲 magnet|🧪 test_tube|🔬 microscope|🔭 telescope|📡 satellite|💊 pill|🛏️ bed|🛋️ couch|🚪 door|🧹 broom clear|🧺 basket|🧼 soap|📦 package cargo|📫 mailbox|✉️ envelope|📨 incoming_envelope|📁 file_folder folder|📂 open_file_folder|📄 page_facing_up|📊 bar_chart|📈 chart_with_upwards_trend|📉 chart_with_downwards_trend|🗓️ calendar|⏰ alarm_clock|⏳ hourglass|🕒 clock3 time|💎 gem|💰 moneybag|💸 money_with_wings|🪄 magic_wand|🔮 crystal_ball|👓 eyeglasses|🕶️ dark_sunglasses|🎒 backpack|👑 crown|🎩 tophat|🧢 billed_cap|🔍 mag search'],
  symbols: ['🏧', 'Symbols', '❤️ heart love red_heart|🧡 orange_heart|💛 yellow_heart|💚 green_heart|💙 blue_heart|💜 purple_heart|🖤 black_heart|🤍 white_heart|🤎 brown_heart|💔 broken_heart|❣️ heart_exclamation|💕 two_hearts|💞 revolving_hearts|💓 heartbeat|💗 heartpulse|💖 sparkling_heart|💘 cupid|💝 gift_heart|💯 100 hundred|💢 anger|💥 boom|💫 dizzy|💦 sweat_drops|💨 dash|💬 speech_balloon chat|💭 thought_balloon|💤 zzz sleep|✅ white_check_mark check done|☑️ ballot_box_with_check|✔️ heavy_check_mark|❌ x cross no|❎ negative_squared_cross_mark|➕ heavy_plus_sign plus|➖ heavy_minus_sign minus|❓ question|❔ grey_question|❗ exclamation|❕ grey_exclamation|‼️ bangbang|⁉️ interrobang|⚠️ warning|🚫 no_entry_sign|⛔ no_entry|♻️ recycle|🔱 trident|⚜️ fleur_de_lis|🔰 beginner|⭕ o|🆗 ok|🆕 new|🆒 cool|🆓 free|🆙 up|🆘 sos|🔴 red_circle|🟠 orange_circle|🟡 yellow_circle|🟢 green_circle|🔵 blue_circle|🟣 purple_circle|⚫ black_circle|⚪ white_circle|🟥 red_square|🟩 green_square|🟦 blue_square|🔺 small_red_triangle|🔻 small_red_triangle_down|🔷 large_blue_diamond|🔶 large_orange_diamond|▶️ arrow_forward play|⏸️ pause_button|⏭️ track_next|⏮️ track_previous|🔁 repeat|🔀 twisted_rightwards_arrows shuffle|🔊 loud_sound volume|🔇 mute|🔔 bell|🔕 no_bell muted|🎵 musical_note|🎶 notes|➡️ arrow_right|⬅️ arrow_left|⬆️ arrow_up|⬇️ arrow_down|↩️ leftwards_arrow_with_hook|↪️ arrow_right_hook|🔃 arrows_clockwise|™️ tm|©️ copyright|®️ registered|🏧 atm|♾️ infinity|#️⃣ hash|🔟 keycap_ten'],
  flags: ['🏁', 'Flags', '🏁 checkered_flag|🚩 triangular_flag_on_post red_flag|🎌 crossed_flags|🏴 black_flag|🏳️ white_flag|🏳️‍🌈 rainbow_flag pride|🏳️‍⚧️ transgender_flag|🏴‍☠️ pirate_flag|🇺🇸 flag_us usa|🇬🇧 flag_gb uk|🇨🇦 flag_ca canada|🇩🇪 flag_de germany|🇫🇷 flag_fr france|🇯🇵 flag_jp japan|🇧🇷 flag_br brazil|🇮🇳 flag_in india|🇦🇺 flag_au australia|🇪🇸 flag_es spain|🇮🇹 flag_it italy|🇰🇷 flag_kr korea|🇲🇽 flag_mx mexico|🇳🇱 flag_nl netherlands|🇸🇪 flag_se sweden|🇺🇦 flag_ua ukraine|🇺🇳 united_nations']
};
const EMOJI_CATS = Object.entries(EMOJI_SRC).map(([id, [icon, name, src]]) => ({
  id, icon, name,
  list: src.split('|').map((entry) => {
    const parts = entry.trim().split(' ');
    return { e: parts[0], n: parts[1], k: parts.slice(1).join(' ') };
  })
}));
const EMOJIS = EMOJI_CATS.flatMap((c) => c.list);
const EMOJI_BY_NAME = new Map();
const EMOJI_BY_CHAR = new Map();
for (const em of EMOJIS) {
  if (!EMOJI_BY_NAME.has(em.n)) EMOJI_BY_NAME.set(em.n, em.e);
  if (!EMOJI_BY_CHAR.has(em.e)) EMOJI_BY_CHAR.set(em.e, em.n);
  for (const alias of em.k.split(' ').slice(1)) if (/^[a-z0-9_+-]+$/.test(alias) && !EMOJI_BY_NAME.has(alias)) EMOJI_BY_NAME.set(alias, em.e);
}
const TONES = ['', '🏻', '🏼', '🏽', '🏾', '🏿'];
const TONE_NAMES = ['Default', 'Light', 'Medium-Light', 'Medium', 'Medium-Dark', 'Dark'];
const TONEABLE = new Set('👋 🤚 ✋ 🖖 👌 🤌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 👏 🙌 🫶 👐 🙏 ✍️ 💪 🤦 🤷 🙅 🙆 💁 🙋'.split(' '));
const DEFAULT_FREQ = ['😂', '❤️', '😭', '👀', '👍', '🦀', '🔥', '🎉', '😎'];
const EMOTICONS = { ':)': '🙂', ':-)': '🙂', ':(': '🙁', ':-(': '🙁', ':D': '😄', ';)': '😉', ':P': '😛', ':p': '😛', ':O': '😮', ':o': '😮', '<3': '❤️', '</3': '💔', ':|': '😐', 'xD': '😆', 'XD': '😆', ":'(": '😢', 'B)': '😎' };

/* ---------- Offline "GIFs" and stickers (all original, generated in CSS/SVG) ---------- */
const GIF_CATS = [
  { q: 'crab rave', emo: '🦀', h: 12 }, { q: 'it compiles', emo: '✅', h: 130 }, { q: 'borrow checker', emo: '⚖️', h: 250 },
  { q: 'ship it', emo: '🚀', h: 205 }, { q: 'facepalm', emo: '🤦', h: 40 }, { q: 'hype', emo: '🎉', h: 300 },
  { q: 'thinking', emo: '🤔', h: 180 }, { q: 'segfault', emo: '💥', h: 0 }, { q: 'coffee', emo: '☕', h: 28 },
  { q: 'dance', emo: '🕺', h: 320 }, { q: 'yes', emo: '👍', h: 110 }, { q: 'nope', emo: '🙅', h: 350 }
];
const GIF_VARIANTS = ['', '!!', ' energy', ' mood', ' (again)', ' 🔁'];
function gifResults(query) {
  const q = String(query || '').trim().toLowerCase();
  const pool = [];
  GIF_CATS.forEach((c, ci) => GIF_VARIANTS.forEach((v, vi) => { const label = (c.q + v).toUpperCase(); pool.push({ id: 'off:' + label, source: 'offline', label, emo: c.emo, h: (c.h + vi * 23 + ci) % 360, q: c.q }); }));
  return q ? pool.filter((g) => g.q.includes(q) || g.label.toLowerCase().includes(q)) : pool;
}
/* Only GIF image links from Tenor, Giphy or Klipy are allowed in favorites and messages */
function safeGifUrl(u) {
  return typeof u === 'string' && /^https:\/\/([a-z0-9-]+\.)*(tenor\.com|giphy\.com|klipy\.com)\//i.test(u) ? u : '';
}
const STICKERS = {
  ferris: { name: 'Crab Wave', svg: '<svg viewBox="0 0 120 120"><path d="M30 62 14 44M90 62l16-18" stroke="#c13d00" stroke-width="6" stroke-linecap="round"/><circle cx="14" cy="38" r="11" fill="#f74c00"/><circle cx="106" cy="38" r="11" fill="#f74c00"/><path d="M8 33l8 7M100 33l8 7" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M28 86 12 98M92 86l16 12M38 92l-6 14M82 92l6 14" stroke="#c13d00" stroke-width="6" stroke-linecap="round"/><ellipse cx="60" cy="74" rx="38" ry="24" fill="#f74c00"/><path d="M50 52v-12M70 52v-12" stroke="#c13d00" stroke-width="4"/><circle cx="50" cy="38" r="8" fill="#fff"/><circle cx="70" cy="38" r="8" fill="#fff"/><circle cx="51" cy="39" r="4" fill="#1b1b1b"/><circle cx="71" cy="39" r="4" fill="#1b1b1b"/><path d="M48 78q12 10 24 0" stroke="#6e1a00" stroke-width="4" fill="none" stroke-linecap="round"/></svg>' },
  lgtm: { name: 'LGTM', svg: '<svg viewBox="0 0 120 120"><g transform="rotate(-12 60 60)"><rect x="12" y="34" width="96" height="52" rx="10" fill="none" stroke="#23a55a" stroke-width="7"/><text x="60" y="73" font-family="Arial Black,Arial" font-weight="900" font-size="30" fill="#23a55a" text-anchor="middle">LGTM</text></g></svg>' },
  ship: { name: 'Ship It', svg: '<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" fill="#5865f2"/><path d="M60 22c14 10 20 26 18 44l-8 10H50l-8-10c-2-18 4-34 18-44Z" fill="#fff"/><circle cx="60" cy="50" r="7" fill="#5865f2"/><path d="M50 76l-6 16 10-6M70 76l6 16-10-6" fill="#f0b232"/><path d="M56 80h8l-4 16Z" fill="#f74c00"/><text x="60" y="112" font-family="Arial" font-weight="900" font-size="13" fill="#fff" text-anchor="middle">SHIP IT</text></svg>' },
  compiles: { name: 'It Compiles', svg: '<svg viewBox="0 0 120 120"><circle cx="60" cy="52" r="34" fill="#23a55a"/><path d="m44 52 11 11 22-24" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="10" y="94" width="100" height="22" rx="11" fill="#1e1f22"/><text x="60" y="110" font-family="Arial" font-weight="800" font-size="13" fill="#fff" text-anchor="middle">IT COMPILES!</text></svg>' },
  heart: { name: 'Crab Love', svg: '<svg viewBox="0 0 120 120"><path d="M60 104C20 78 10 58 10 40a24 24 0 0 1 50-12 24 24 0 0 1 50 12c0 18-10 38-50 64Z" fill="#eb459e"/><text x="60" y="66" font-family="Apple Color Emoji,Segoe UI Emoji,Noto Color Emoji,sans-serif" font-size="34" text-anchor="middle">🦀</text></svg>' },
  coffee: { name: 'Cargo Build Coffee', svg: '<svg viewBox="0 0 120 120"><path d="M46 18c-6 8 6 10 0 18M62 14c-6 8 6 10 0 18M78 18c-6 8 6 10 0 18" stroke="#b5bac1" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M22 44h70l-8 56a8 8 0 0 1-8 7H38a8 8 0 0 1-8-7Z" fill="#f2f3f5"/><path d="M90 54h6a12 12 0 0 1 0 24h-9" stroke="#f2f3f5" stroke-width="7" fill="none"/><text x="57" y="82" font-family="Arial" font-weight="900" font-size="13" fill="#6b3f1f" text-anchor="middle">cargo</text></svg>' },
  unsafe: { name: 'Unsafe!', svg: '<svg viewBox="0 0 120 120"><path d="M60 10 112 102H8Z" fill="#f0b232" stroke="#1e1f22" stroke-width="6" stroke-linejoin="round"/><text x="60" y="88" font-family="Arial Black,Arial" font-weight="900" font-size="54" fill="#1e1f22" text-anchor="middle">!</text><rect x="16" y="104" width="88" height="14" rx="7" fill="#1e1f22"/><text x="60" y="115" font-family="Arial" font-weight="800" font-size="10" fill="#f0b232" text-anchor="middle">UNSAFE { }</text></svg>' },
  sleepy: { name: 'Compiling… zzz', svg: '<svg viewBox="0 0 120 120"><path d="M82 70A34 34 0 1 1 52 28a26 26 0 0 0 30 42Z" fill="#9b84ee"/><text x="82" y="40" font-family="Arial" font-weight="900" font-size="22" fill="#f2f3f5">z</text><text x="96" y="26" font-family="Arial" font-weight="900" font-size="16" fill="#f2f3f5">z</text><text x="106" y="14" font-family="Arial" font-weight="900" font-size="11" fill="#f2f3f5">z</text></svg>' }
};

/* ---------- Servers, channels, DMs ---------- */
function seedServers() { return []; }
/* IDs of the servers earlier versions came with; removed from saved data on load. */
const OLD_SEED_SERVERS = ['rl', 'tl', 'cc'];
/* IDs of the channels earlier versions came with; removed from saved data on load. */
const OLD_SEED_CHANNELS = ['general', 'rencord-dev', 'ideas', 'links', 'gifs', 'stickers', 'hangout', 'lofi', 'theme-chat', 'css-corner', 'showcase', 'paint', 'rules', 'announcements', 'lounge-chat', 'memes', 'mods-only', 'cafe-corner'];
function seedThreads() { return {}; }
const SEED_VOICE = {};
const SEED_LIVE = {};

function seedMessages() { return {}; }

const DEFAULT_CONFIG = {
  meta: { appName: 'ChudCord Web', cfgv: 3 },
  profile: { name: 'You', username: 'you', pronouns: 'he/they', color: '#5865f2', banner: '#3b4bd8', bannerImg: '', bio: 'Trying every plugin. Probably breaking something.', status: 'online', customEmoji: '🦀', customText: 'rewriting it in Rust', clan: 'RUST', avatarImg: '', nameFont: 'default', nameEffect: 'solid', nameC1: '#ffffff', nameC2: '#5865f2', decoration: 'none', nameplate: 'none', frame: 'none', profileEffect: 'none', themeOn: false, themeP: '#1e3a8a', themeS: '#be185d', badges: ['hypesquad-bravery', 'active-developer'] },
  appearance: { theme: 'dark', accent: '#5865f2', fontSize: 16, density: 'cozy', groupGap: 16, saturation: 100, reduceMotion: false, underlineLinks: false, roleColors: true },
  chat: { embeds: true, reactions: true, spoilers: 'click', emoticons: true, hour24: false, locale: '', jumbo: true },
  notif: { sounds: true, desktop: false, titleBadge: true },
  advanced: { devMode: false },
  plugins: Object.assign(Object.fromEntries(PLUGINS.map((p) => [p.id, p.def])), { textReplaceRules: 'brb => be right back\nimo => in my opinion\nlgtm => looks good to me' }),
  quickCss: ''
};

/* ---------- Cosmetics (all free in this demo, original CSS designs) ---------- */
const NAME_FONTS = [['default', 'Default'], ['serif', 'Storybook'], ['mono', 'Terminal'], ['hand', 'Handwritten'], ['round', 'Bubbly'], ['pixel', 'Arcade']];
const NAME_EFFECTS = [['solid', 'Solid'], ['gradient', 'Gradient'], ['neon', 'Neon'], ['toon', 'Toon'], ['pop', 'Pop'], ['prism', 'Prism'], ['gummy', 'Gummy']];
const DECORATIONS = [['none', 'None', ''], ['sparkle', 'Sparkle Ring', '✨'], ['crab', 'Crab Pal', '🦀'], ['halo', 'Halo', '😇'], ['flames', 'Flames', '🔥'], ['hearts', 'Hearts', '💖'], ['gears', 'Gearwork', '⚙️']];
const NAMEPLATES = [['none', 'None'], ['aurora', 'Aurora'], ['sunset', 'Sunset Drive'], ['ocean', 'Deep Sea'], ['crab', 'Crab Beach'], ['circuit', 'Circuit'], ['sakura', 'Sakura']];
/* Image decorations and video nameplates from js/00-cosmetics.js. */
for (const [k, v] of Object.entries(DECO_ASSETS)) DECORATIONS.push([k, v.name, '']);
for (const [k, v] of Object.entries(NAMEPLATE_ASSETS)) NAMEPLATES.push([k, v.name]);
const FRAMES = [['none', 'None'], ['gold', 'Gilded'], ['neon', 'Neon Glow'], ['vines', 'Overgrown'], ['pixel', 'Pixel Art'], ['crab', 'Crab Rave']];
for (const [k, v] of Object.entries(FRAME_ASSETS)) FRAMES.push([k, v.name]);
const PROFILE_EFFECTS = [['none', 'None']];
for (const [k, v] of Object.entries(PROFILE_EFFECT_ASSETS)) PROFILE_EFFECTS.push([k, v.name]);
