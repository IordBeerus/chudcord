// Discord API type definitions (subset used by the client)

export interface APIUser {
  id: string;
  username: string;
  discriminator: string;
  global_name?: string | null;
  avatar: string | null;
  bot?: boolean;
  banner?: string | null;
  accent_color?: number | null;
  flags?: number;
  public_flags?: number;
  avatar_decoration_data?: { asset: string; sku_id: string } | null;
}

export interface APIRole {
  id: string;
  name: string;
  color: number;
  hoist: boolean;
  icon?: string | null;
  unicode_emoji?: string | null;
  position: number;
  permissions: string;
  managed: boolean;
  mentionable?: boolean;
  tags?: { bot_id?: string; integration_id?: string; premium_subscriber?: null };
}

export interface APIGuildMember {
  user?: APIUser;
  nick?: string | null;
  avatar?: string | null;
  banner?: string | null;
  roles: string[];
  joined_at?: string | null;
  deaf?: boolean;
  mute?: boolean;
  pending?: boolean;
  communication_disabled_until?: string | null;
}

export type PresenceStatus = "online" | "idle" | "dnd" | "invisible" | "offline";

export interface APIActivity {
  name: string;
  type: number;
  state?: string;
  url?: string | null;
  details?: string;
  application_id?: string;
  created_at?: number;
}

export interface APIPresence {
  user: { id: string };
  guild_id?: string;
  status: PresenceStatus;
  activities: APIActivity[];
  client_status?: Record<string, string>;
}

export interface APIVoiceState {
  guild_id?: string;
  channel_id: string | null;
  user_id: string;
  member?: APIGuildMember;
  session_id: string;
  deaf: boolean;
  mute: boolean;
  self_deaf: boolean;
  self_mute: boolean;
  self_stream?: boolean;
  self_video: boolean;
  suppress: boolean;
}

export type ChannelType =
  | 0 // GUILD_TEXT
  | 1 // DM
  | 2 // GUILD_VOICE
  | 3 // GROUP_DM
  | 4 // GUILD_CATEGORY
  | 5 // GUILD_ANNOUNCEMENT
  | 10 // GUILD_ANNOUNCEMENT_THREAD / GUILD_STORE
  | 11 // GUILD_PUBLIC_THREAD
  | 12 // GUILD_PRIVATE_THREAD
  | 13 // GUILD_STAGE_VOICE
  | 14 // GUILD_DIRECTORY
  | 15 // GUILD_FORUM
  | 16; // GUILD_MEDIA

export interface APIChannel {
  id: string;
  type: ChannelType;
  guild_id?: string;
  name?: string | null;
  topic?: string | null;
  position?: number;
  parent_id?: string | null;
  nsfw?: boolean;
  last_message_id?: string | null;
  rate_limit_per_user?: number;
  recipients?: APIUser[];
  owner_id?: string;
  icon?: string | null;
  applied_tags?: string[];
  available_tags?: unknown[];
  last_pin_timestamp?: string | null;
  permissions?: string;
  permission_overwrites?: { id: string; type: number; deny: string; allow: string }[];
}

export interface APIEmoji {
  id: string | null;
  name: string | null;
  animated?: boolean;
  managed?: boolean;
  roles?: string[];
  available?: boolean;
}

export interface APISticker {
  id: string;
  name: string;
  format_type: number;
  description?: string | null;
}

export interface APIAttachment {
  id: string;
  filename: string;
  title?: string | null;
  description?: string | null;
  content_type?: string | null;
  size: number;
  url: string;
  proxy_url?: string;
  height?: number | null;
  width?: number | null;
  ephemeral?: boolean;
  flags?: number;
}

export interface APIEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface APIEmbedThumbnail {
  url: string;
  proxy_url?: string;
  height?: number | null;
  width?: number | null;
}

export interface APIEmbedVideo {
  url?: string;
  proxy_url?: string;
  height?: number | null;
  width?: number | null;
}

export interface APIEmbedImage {
  url: string;
  proxy_url?: string;
  height?: number | null;
  width?: number | null;
}

export interface APIEmbedFooter {
  text: string;
  icon_url?: string;
  proxy_icon_url?: string;
}

export interface APIEmbedAuthor {
  name: string;
  url?: string;
  icon_url?: string;
  proxy_icon_url?: string;
}

export interface APIEmbed {
  title?: string;
  type?: string;
  description?: string;
  url?: string;
  timestamp?: string;
  color?: number;
  footer?: APIEmbedFooter;
  image?: APIEmbedImage;
  thumbnail?: APIEmbedThumbnail;
  video?: APIEmbedVideo;
  provider?: { name?: string; url?: string };
  author?: APIEmbedAuthor;
  fields?: APIEmbedField[];
}

export interface APIChannelMention {
  id: string;
  guild_id: string;
  type: ChannelType;
  name: string;
}

export interface APIMessageReference {
  type?: number;
  message_id: string;
  channel_id?: string;
  guild_id?: string;
}

export interface APIMessageInteraction {
  id: string;
  type: number;
  name: string;
  user: APIUser;
  member?: APIGuildMember;
}

export interface APIMessageActivity {
  type: number;
  party_id?: string;
}

export interface APIReactionCountDetails {
  burst: number;
  normal: number;
}

export interface APIReaction {
  count: number;
  count_details?: APIReactionCountDetails;
  me: boolean;
  me_burst?: boolean;
  emoji: APIEmoji;
}

export interface APIPoll {
  question: { text: string; emoji?: APIEmoji };
  answers: { answer_id: number; poll_media: { text: string; emoji?: APIEmoji } }[];
  expiry?: string;
  allow_multiselect: boolean;
  layout_type?: number;
  results?: {
    is_finalized?: boolean;
    answer_counts: { id: number; count: number; me_voted: boolean }[];
  };
}

export interface APIApplicationCommandOption {
  type: number;
  name: string;
  description: string;
  required?: boolean;
  choices?: { name: string; value: string | number }[];
  options?: APIApplicationCommandOption[];
  min_length?: number;
  max_length?: number;
  channel_types?: ChannelType[];
}

export interface APIApplicationCommand {
  id: string;
  type?: number;
  application_id: string;
  version: string;
  name: string;
  description: string;
  options?: APIApplicationCommandOption[];
  default_member_permissions?: string | null;
  dm_permission?: boolean;
  contexts?: number[];
}

export interface APIApplication {
  id: string;
  name: string;
  icon: string | null;
  description: string;
  bot?: APIUser;
  approximate_guild_count?: number;
  flags?: number;
}

export interface APIMessage {
  id: string;
  channel_id: string;
  author: APIUser;
  content: string;
  timestamp: string;
  edited_timestamp?: string | null;
  tts: boolean;
  mention_everyone: boolean;
  mentions: APIUser[];
  mention_roles: string[];
  mention_channels?: APIChannelMention[];
  attachments: APIAttachment[];
  embeds: APIEmbed[];
  reactions?: APIReaction[];
  nonce?: number | string;
  pinned?: boolean;
  webhook_id?: string;
  type: number;
  activity?: APIMessageActivity;
  message_reference?: APIMessageReference;
  referenced_message?: APIMessage | null;
  flags?: number;
  stickers?: APISticker[];
  poll?: APIPoll;
  interaction?: APIMessageInteraction;
  member?: APIGuildMember;
  position?: number;
}

export interface APIGuild {
  id: string;
  name: string;
  icon: string | null;
  icon_hash?: string | null;
  banner: string | null;
  splash: string | null;
  discovery_splash: string | null;
  description?: string | null;
  features: string[];
  owner_id?: string;
  premium_tier?: number;
  premium_subscription_count?: number;
  approximate_member_count?: number;
  approximate_presence_count?: number;
  verification_level?: number;
  default_message_notifications?: number;
  explicit_content_filter?: number;
  roles?: APIRole[];
  emojis?: APIEmoji[];
  stickers?: APISticker[];
  channels?: APIChannel[];
  threads?: APIChannel[];
  members?: APIGuildMember[];
  presences?: APIPresence[];
  voice_states?: Omit<APIVoiceState, "member">[];
  member_count?: number;
  unavailable?: boolean;
  nsfw_level?: number;
  system_channel_id?: string | null;
  afk_channel_id?: string | null;
  rules_channel_id?: string | null;
  public_updates_channel_id?: string | null;
  preferred_locale?: string;
  max_members?: number;
}

export interface ReadyGuild extends APIGuild {
  unavailable: true;
}

export interface ReadyPayload {
  v: number;
  user: APIUser;
  guilds: ReadyGuild[];
  session_id: string;
  resume_gateway_url?: string;
  private_channels: APIChannel[];
  application?: { id: string; flags: number };
  presences?: APIPresence[];
}

export interface GatewayDispatch {
  t: string | null;
  s: number | null;
  op: number;
  d: unknown;
}

export interface TypingStartEvent {
  channel_id: string;
  guild_id?: string;
  user_id: string;
  timestamp: number;
  member?: APIGuildMember;
}

export interface GuildState {
  raw: APIGuild;
  channels: Record<string, APIChannel>;
  roles: Record<string, APIRole>;
  members: Record<string, APIGuildMember>;
  presences: Record<string, APIPresence>;
  voiceStates: Record<string, APIVoiceState>;
  emojis: APIEmoji[];
}

export interface ChannelMessages {
  items: APIMessage[];
  hasMore: boolean;
  loading: boolean;
}

export interface TypingUser {
  name: string;
  ts: number;
}
