import type { NextConfig } from "next";

// Discord CDN path prefixes that get proxied through this origin (the
// sandboxed preview browser cannot reach cdn.discordapp.com directly).
const CDN_PREFIXES = [
  "attachments",
  "avatars",
  "avatars2",
  "banners",
  "icons",
  "emojis",
  "app-assets",
  "app-icons",
  "app-assets-blue",
  "channel-icons",
  "role-icons",
  "splashes",
  "discovery-splashes",
  "stickers",
  "storefront-assets",
  "team-icons",
  "guild-events",
  "event-guilds",
  "avatar-decoration-presets",
  "premium-assets",
  "discord-assets",
  "interactions",
];

const DISCORD_SERVER = "http://127.0.0.1:3033";

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  // instrumentation.ts (src/lib/dbc-keeper) adopts dead mini services at boot.
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  async headers() {
    return [
      {
        // The bot-enablement shim evolves with the app — never let the
        // browser (or an intermediate panel cache) hold a stale copy, or old
        // behavior (e.g. the removed cloak page) keeps haunting users.
        source: "/dbc-web.js",
        headers: [{ key: "Cache-Control", value: "no-store, must-revalidate" }],
      },
      {
        // Snapshot build assets are content-hashed → immutable forever.
        source: "/assets/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [
        // ── Real Discord web client, served by the ported DiscordBotClient
        //    APIServer (snapshot HTML + patched REST API for bot accounts).
        { source: "/app", destination: `${DISCORD_SERVER}/app` },
        { source: "/login", destination: `${DISCORD_SERVER}/login` },
        { source: "/register", destination: `${DISCORD_SERVER}/register` },
        { source: "/popout", destination: `${DISCORD_SERVER}/popout` },
        { source: "/channels/:path*", destination: `${DISCORD_SERVER}/channels/:path*` },
        { source: "/developers/:path*", destination: `${DISCORD_SERVER}/developers/:path*` },
        { source: "/api/:path*", destination: `${DISCORD_SERVER}/api/:path*` },

        // ── Discord client assets (the pinned snapshot build).
        { source: "/assets/:path*", destination: "https://discord.com/assets/:path*" },

        // ── Discord CDN / media proxies.
        ...CDN_PREFIXES.map(prefix => ({
          source: `/${prefix}/:path*`,
          destination: `https://cdn.discordapp.com/${prefix}/:path*`,
        })),
        { source: "/mediaproxy/:path*", destination: "https://media.discordapp.net/:path*" },
        { source: "/imgproxy1/:path*", destination: "https://images-ext-1.discordapp.net/:path*" },
        { source: "/imgproxy2/:path*", destination: "https://images-ext-2.discordapp.net/:path*" },
      ],
      fallback: [],
    };
  },
};

export default nextConfig;
