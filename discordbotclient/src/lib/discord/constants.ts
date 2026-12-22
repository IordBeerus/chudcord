// Discord constants: intents, permissions, channel/message types, emoji data

// ─── Gateway Intents ─────────────────────────────────────────────
export const Intents = {
  GUILDS: 1 << 0,
  GUILD_MEMBERS: 1 << 1,
  GUILD_MODERATION: 1 << 2,
  GUILD_EMOJIS_AND_STICKERS: 1 << 3,
  GUILD_INTEGRATIONS: 1 << 4,
  GUILD_WEBHOOKS: 1 << 5,
  GUILD_INVITES: 1 << 6,
  GUILD_VOICE_STATES: 1 << 7,
  GUILD_PRESENCES: 1 << 8,
  GUILD_MESSAGES: 1 << 9,
  GUILD_MESSAGE_REACTIONS: 1 << 10,
  GUILD_MESSAGE_TYPING: 1 << 11,
  DIRECT_MESSAGES: 1 << 12,
  DIRECT_MESSAGE_REACTIONS: 1 << 13,
  DIRECT_MESSAGE_TYPING: 1 << 14,
  MESSAGE_CONTENT: 1 << 15,
} as const;

export const ALL_INTENTS = Object.values(Intents).reduce((a, b) => a | b, 0);

// Privileged intents — bots may only request these if the matching application
// flag is set (the original client reads /applications/@me flags to decide).
const PRIVILEGED = new Set([Intents.GUILD_MEMBERS, Intents.GUILD_PRESENCES, Intents.MESSAGE_CONTENT]);

export const NON_PRIVILEGED_INTENTS = Object.values(Intents)
  .filter((v) => !PRIVILEGED.has(v))
  .reduce((a, b) => a | b, 0);

// Application flags relevant to gateway intents
export const ApplicationFlags = {
  GATEWAY_PRESENCE: 1 << 12,
  GATEWAY_PRESENCE_LIMITED: 1 << 13,
  GATEWAY_GUILD_MEMBERS: 1 << 14,
  GATEWAY_GUILD_MEMBERS_LIMITED: 1 << 15,
  GATEWAY_MESSAGE_CONTENT: 1 << 18,
  GATEWAY_MESSAGE_CONTENT_LIMITED: 1 << 19,
} as const;

/**
 * Build the identify intent bitmap the same way the original DiscordBotClient
 * does: request everything, skipping privileged intents the application has
 * not been granted. When flags are unknown, stay conservative (non-privileged
 * only) so we can never be dropped with 4014.
 */
export function computeIntents(appFlags?: number): number {
  let intents = NON_PRIVILEGED_INTENTS;
  if (typeof appFlags !== "number" || appFlags <= 0) return intents;
  if (appFlags & (ApplicationFlags.GATEWAY_PRESENCE | ApplicationFlags.GATEWAY_PRESENCE_LIMITED)) {
    intents |= Intents.GUILD_PRESENCES;
  }
  if (appFlags & (ApplicationFlags.GATEWAY_GUILD_MEMBERS | ApplicationFlags.GATEWAY_GUILD_MEMBERS_LIMITED)) {
    intents |= Intents.GUILD_MEMBERS;
  }
  if (appFlags & (ApplicationFlags.GATEWAY_MESSAGE_CONTENT | ApplicationFlags.GATEWAY_MESSAGE_CONTENT_LIMITED)) {
    intents |= Intents.MESSAGE_CONTENT;
  }
  return intents;
}

// ─── Permissions ─────────────────────────────────────────────────
export const PermissionFlags = {
  ADMINISTRATOR: 1n << 3n,
  MANAGE_CHANNELS: 1n << 4n,
  MANAGE_GUILD: 1n << 5n,
  ADD_REACTIONS: 1n << 6n,
  VIEW_AUDIT_LOG: 1n << 7n,
  VIEW_CHANNEL: 1n << 10n,
  SEND_MESSAGES: 1n << 11n,
  SEND_TTS_MESSAGES: 1n << 12n,
  MANAGE_MESSAGES: 1n << 13n,
  EMBED_LINKS: 1n << 14n,
  ATTACH_FILES: 1n << 15n,
  READ_MESSAGE_HISTORY: 1n << 16n,
  MENTION_EVERYONE: 1n << 17n,
  USE_EXTERNAL_EMOJIS: 1n << 18n,
  CONNECT: 1n << 20n,
} as const;

export type PermissionKey = keyof typeof PermissionFlags;

export function permissionsOf(
  guildRoles: Record<string, { permissions: string }>,
  guildId: string,
  ownerId: string | undefined,
  userId: string,
  roleIds: string[]
): bigint {
  if (ownerId === userId) return (1n << 40n) - 1n;
  let perms = BigInt(guildRoles[guildId]?.permissions ?? 0n);
  for (const rid of roleIds) {
    const r = guildRoles[rid];
    if (r) perms |= BigInt(r.permissions);
  }
  if (perms & PermissionFlags.ADMINISTRATOR) return (1n << 40n) - 1n;
  return perms;
}

export interface Overwrite {
  id: string;
  type: number;
  deny: string;
  allow: string;
}

export function withOverwrites(
  base: bigint,
  guildId: string,
  userId: string,
  roleIds: string[],
  overwrites: Overwrite[] | undefined
): bigint {
  if (!overwrites?.length) return base;
  let perms = base;
  const apply = (w: Overwrite) => {
    perms = (perms & ~BigInt(w.deny)) | BigInt(w.allow);
  };
  // 1) @everyone overwrite
  const everyone = overwrites.find((o) => o.type === 0 && o.id === guildId);
  if (everyone) apply(everyone);
  // 2) role overwrites
  let roleDeny = 0n;
  let roleAllow = 0n;
  for (const o of overwrites) {
    if (o.type === 0 && roleIds.includes(o.id)) {
      roleDeny |= BigInt(o.deny);
      roleAllow |= BigInt(o.allow);
    }
  }
  perms = (perms & ~roleDeny) | roleAllow;
  // 3) member-specific overwrite
  const member = overwrites.find((o) => o.type === 1 && o.id === userId);
  if (member) apply(member);
  if (base & PermissionFlags.ADMINISTRATOR) return (1n << 40n) - 1n;
  return perms;
}

// ─── Channel types ───────────────────────────────────────────────
export const ChannelType = {
  GUILD_TEXT: 0,
  DM: 1,
  GUILD_VOICE: 2,
  GROUP_DM: 3,
  GUILD_CATEGORY: 4,
  GUILD_ANNOUNCEMENT: 5,
  GUILD_STORE: 10,
  THREAD_ANNOUNCEMENT: 10,
  THREAD_PUBLIC: 11,
  THREAD_PRIVATE: 12,
  GUILD_STAGE: 13,
  GUILD_DIRECTORY: 14,
  GUILD_FORUM: 15,
  GUILD_MEDIA: 16,
} as const;

export const MessageType = {
  DEFAULT: 0,
  RECIPIENT_ADD: 1,
  RECIPIENT_REMOVE: 2,
  CALL: 3,
  CHANNEL_NAME_CHANGE: 4,
  CHANNEL_ICON_CHANGE: 5,
  CHANNEL_PINNED_MESSAGE: 6,
  GUILD_MEMBER_JOIN: 7,
  USER_PREMIUM_GUILD_SUBSCRIPTION: 8,
  USER_PREMIUM_GUILD_TIER_1: 9,
  USER_PREMIUM_GUILD_TIER_2: 10,
  USER_PREMIUM_GUILD_TIER_3: 11,
  CHANNEL_FOLLOW_ADD: 12,
  GUILD_DISCOVERY_DISQUALIFIED: 14,
  GUILD_DISCOVERY_REQUALIFIED: 15,
  GUILD_DISCOVERY_GRACE_PERIOD_INITIAL_WARNING: 16,
  GUILD_DISCOVERY_GRACE_PERIOD_FINAL_WARNING: 17,
  THREAD_CREATED: 18,
  REPLY: 19,
  CHAT_INPUT_COMMAND: 20,
  THREAD_STARTER_MESSAGE: 21,
  GUILD_INVITE_REMINDER: 22,
  CONTEXT_MENU_COMMAND: 23,
  AUTO_MODERATION_ACTION: 24,
} as const;

// ─── Message flags ───────────────────────────────────────────────
export const MessageFlags = {
  SUPPRESS_EMBEDS: 1 << 2,
  IS_COMPONENTS_V2: 1 << 15,
} as const;

// ─── Default avatar colors (Discord palette) ─────────────────────
export const DEFAULT_AVATAR_COLORS = ["#5865f2", "#23a55a", "#f0b232", "#f23f43", "#eb459e", "#23a55a"];

// ─── Unicode emoji dataset for the picker ────────────────────────
// Format: name:emoji pairs separated by |, categories separated by newlines
const EMOJI_RAW: { label: string; icon: string; data: string }[] = [
  {
    label: "Frequently Used",
    icon: "🕐",
    data:
      "heart:❤️|thumbsup:👍|joy:😂|sob:😭|fire:🔥|skull:💀|eyes:👀|pray:🙏|100:💯|clap:👏|thinking:🤔|pleading:🥺|blush:😊|smile:😄|rofl:🤣|wink:😉|tada:🎉|sparkles:✨|star:⭐|check:✅",
  },
  {
    label: "Smileys & Emotion",
    icon: "😀",
    data:
      "grinning:😀|smiley:😃|smile:😄|grin:😁|laughing:😆|sweat_smile:😅|rofl:🤣|joy:😂|slight_smile:🙂|upside_down:🙃|wink:😉|blush:😊|innocent:😇|smiling_face_with_3_hearts:🥰|heart_eyes:😍|star_struck:🤩|kissing_heart:😘|yum:😋|tongue:😛|zany:🤪|raised_eyebrow:🤨|monocle:🧐|unamused:😑|pensive:😔|pleading:🥺|cry:😢|sob:😭|yawn:🥱|angry:😠|cursing:🤬|rage:😡|smiling_imp:😈|skull:💀|skull_crossbones:☠️|poop:💩|clown:🤡|ghost:👻|alien:👽|robot:🤖|smiley_cat:😺|heart_eyes_cat:😻|scream_cat:🙀|joy_cat:😹|see_no_evil:🙈|hear_no_evil:🙉|speak_no_evil:🙊|kiss:💋|love_letter:💌|broken_heart:💔|heart:❤️|orange_heart:🧡|yellow_heart:💛|green_heart:💚|blue_heart:💙|purple_heart:💜|black_heart:🖤|white_heart:🤍|brown_heart:🤎|two_hearts:💕|revolving_hearts:💞|sparkling_heart:💖|heartpulse:💗|cupid:💘|gift_heart:💝|heartbeat:💓|blue:🔵|100:💯|anger:💢|boom:💥|dizzy:💫|sweat_drops:💦|dash:💨|speech_balloon:💬|thought_balloon:💭|zzz:💤|question:❓|exclamation:❗|interrobang:⁉️",
  },
  {
    label: "People & Body",
    icon: "👋",
    data:
      "wave:👋|raised_hand:✋|ok_hand:👌|victory:✌️|crossed_fingers:🤞|love_you_gesture:🤟|metal:🤘|call_me_hand:🤙|point_left:👈|point_right:👉|point_up:👆|point_down:👇|middle_finger:🖕|thumbsup:👍|thumbsdown:👎|fist:✊|punch:👊|clap:👏|raised_hands:🙌|open_hands:👐|handshake:🤝|pray:🙏|nail_care:💅|selfie:🤳|muscle:💪|brain:🧠|eyes:👀|eye:👁️|mouth:👄|speaking_head:🗣️|baby:👶|boy:👦|girl:👧|man:👨|woman:👩|older_man:👴|older_woman:👵|raising_hand:🙋|bowing:🙇|face_palm:🤦|shrug:🤷|cop:👮|detective:🕵️|guard:💂|construction_worker:👷|prince:🤴|princess:👸|santa:🎅|superhero:🦸|supervillain:🦹|mage:🧙|fairy:🧚|vampire:🧛|merperson:🧜|elf:🧝|zombie:🧟|angel:👼|dancer:💃|dancing_man:🕺|people_hugging:🫂|bust_in_silhouette:👤|busts_in_silhouette:👥|walking:🚶|runner:🏃|bath:🛀|sleeping_bed:🛌",
  },
  {
    label: "Animals & Nature",
    icon: "🐻",
    data:
      "dog:🐶|cat:🐱|mouse:🐭|hamster:🐹|rabbit:🐰|fox_face:🦊|bear:🐻|panda_face:🐼|koala:🐨|tiger:🐯|lion:🦁|cow:🐮|pig:🐷|pig_nose:🐽|frog:🐸|monkey_face:🐵|chicken:🐔|penguin:🐧|bird:🐦|baby_chick:🐤|duck:🦆|eagle:🦅|owl:🦉|bat:🦇|wolf:🐺|boar:🐗|horse:🐴|unicorn:🦄|honeybee:🐝|bug:🐛|butterfly:🦋|snail:🐌|lady_beetle:🐞|ant:🐜|spider:🕷️|scorpion:🦂|turtle:🐢|snake:🐍|lizard:🦎|t_rex:🦖|octopus:🐙|squid:🦑|shrimp:🦐|crab:🦀|blowfish:🐡|tropical_fish:🐠|fish:🐟|dolphin:🐬|whale:🐳|shark:🦈|crocodile:🐊|leopard:🐆|zebra:🦓|gorilla:🦍|elephant:🐘|rhinoceros:🦏|camel:🐪|giraffe:🦒|goat:🐐|sheep:🐑|llama:🦙|sloth:🦥|hedgehog:🦔|paw_prints:🐾|turkey:🦃|dove:🕊️|rabbit2:🐇|rat:🐀|mouse2:🐁|rooster:🐓|swan:🦢|flamingo:🦩|peacock:🦚|parrot:🦜|dragon_face:🐲|dragon:🐉|cactus:🌵|christmas_tree:🎄|evergreen_tree:🌲|deciduous_tree:🌳|palm_tree:🌴|seedling:🌱|herb:🌿|four_leaf_clover:🍀|maple_leaf:🍁|fallen_leaf:🍂|leaves:🍃|mushroom:🍄|chestnut:🌰|blossom:🌼|sunflower:🌻|rose:🌹|tulip:🌷|hibiscus:🌺|cherry_blossom:🌸|bouquet:💐|earth_americas:🌍|crescent_moon:🌙|sun_with_face:🌞|full_moon:🌕|star:⭐|glowing_star:🌟|sparkles:✨|zap:⚡|fire:🔥|rainbow:🌈|snowflake:❄️|snowman:⛄|ocean:🌊|cloud:☁️|partly_sunny:⛅|sunny:☀️|tornado:🌪️|volcano:🌋|comet:☄️",
  },
  {
    label: "Food & Drink",
    icon: "🍔",
    data:
      "green_apple:🍏|apple:🍎|pear:🍐|tangerine:🍊|lemon:🍋|banana:🍌|watermelon:🍉|grapes:🍇|strawberry:🍓|blueberries:🫐|melon:🍈|cherries:🍒|peach:🍑|mango:🥭|pineapple:🍍|coconut:🥥|kiwi_fruit:🥝|tomato:🍅|eggplant:🍆|avocado:🥑|broccoli:🥦|cucumber:🥒|corn:🌽|carrot:🥕|garlic:🧄|onion:🧅|potato:🥔|bread:🍞|croissant:🥐|baguette_bread:🥖|pretzel:🥨|bagel:🥯|waffle:🧇|cheese:🧀|meat_on_bone:🍖|poultry_leg:🍗|cut_of_meat:🥩|bacon:🥓|hamburger:🍔|fries:🍟|pizza:🍕|hotdog:🌭|sandwich:🥪|taco:🌮|burrito:🌯|salad:🥗|stew:🍲|popcorn:🍿|butter:🧈|salt:🧂|bento:🍱|rice_cracker:🍘|onigiri:🍙|rice:🍚|curry:🍛|ramen:🍜|oden:🍢|sushi:🍣|fried_shrimp:🍤|fish_cake:🍥|moon_cake:🥮|dango:🍡|dumpling:🥟|fortune_cookie:🥠|takeout_box:🥡|ice_cream:🍦|shaved_ice:🍧|icecream:🍨|doughnut:🍩|cookie:🍪|birthday:🎂|cake:🍰|cupcake:🧁|pie:🥧|chocolate_bar:🍫|candy:🍬|lollipop:🍭|custard:🍮|honey_pot:🍯|baby_bottle:🍼|milk_glass:🥛|coffee:☕|tea:🍵|sake:🍶|champagne:🍾|wine_glass:🍷|cocktail:🍸|tropical_drink:🍹|beer:🍺|beers:🍻|tumbler_glass:🥃|cup_with_straw:🥤|bubble_tea:🧋|juice_box:🧃|mate:🧉",
  },
  {
    label: "Activities",
    icon: "🎉",
    data:
      "soccer:⚽|basketball:🏀|football:🏈|baseball:⚾|softball:🥎|tennis:🎾|volleyball:🏐|rugby_football:🏉|flying_disc:🥏|8ball:🎱|ping_pong:🏓|badminton:🏸|boxing_glove:🥊|martial_arts_uniform:🥋|golf:⛳|ice_skate:⛸️|fishing_pole_and_fish:🎣|running_shirt_with_sash:🎽|ski:🎿|curling_stone:🥌|dart:🎯|yo_yo:🪀|kite:🪁|water_pistol:🔫|video_game:🎮|joystick:🕹️|game_die:🎲|chess_pawn:♟️|jigsaw:🧩|teddy_bear:🧸|spades:♠️|hearts:♥️|diamonds:♦️|clubs:♣️|black_joker:🃏|mahjong:🀄|flower_playing_cards:🎴|performing_arts:🎭|framed_picture:🖼️|art:🎨|thread:🧵|yarn:🧶|tada:🎉|confetti_ball:🎊|balloon:🎈|crossed_flags:🎌|ribbon:🎀|gift:🎁|ticket:🎫|tickets:🎟️|circus_tent:🎪|trophy:🏆|medal:🎖️|1st_place_medal:🥇|2nd_place_medal:🥈|3rd_place_medal:🥉|crown:👑|microphone:🎤|headphones:🎧|musical_note:🎵|notes:🎶|drum:🥁|trumpet:🎺|guitar:🎸|violin:🎻|piano:🎹|saxophone:🎷|boombox:📻|amplifier:📺",
  },
  {
    label: "Travel & Places",
    icon: "🚗",
    data:
      "car:🚗|taxi:🚕|blue_car:🚙|bus:🚌|racing_car:🏎️|police_car:🚓|ambulance:🚑|fire_engine:🚒|minibus:🚐|truck:🚚|articulated_lorry:🚛|tractor:🚜|kick_scooter:🛴|bike:🚲|motor_scooter:🛵|motorcycle:🏍️|rotating_light:🚨|train2:🚆|metro:🚇|light_rail:🚈|bullettrain_front:🚅|bullettrain_side:🚄|airplane_departure:🛫|airplane_arriving:🛬|airplane:✈️|seat:💺|rocket:🚀|flying_saucer:🛸|helicopter:🚁|sailboat:⛵|speedboat:🚤|ship:🚢|anchor:⚓|fuelpump:⛽|construction:🚧|map:🗺️|moai:🗿|statue_of_liberty:🗽|tokyo_tower:🗼|castle:🏰|ferris_wheel:🎡|roller_coaster:🎢|carousel_horse:🎠|fountain:⛲|beach_umbrella:⛱️|desert_island:🏝️|desert:🏜️|mountain:⛰️|snow_capped_mountain:🏔️|mount_fuji:🗻|camping:🏕️|factory:🏭|office:🏢|hospital:🏥|bank:🏦|hotel:🏨|convenience_store:🏪|school:🏫|house:🏠|house_with_garden:🏡|classical_building:🏛️|church:⛪|mosque:🕌|synagogue:🕍|shinto_shrine:⛩️|night_with_stars:🌃|cityscape:🏙️|sunset:🌆|city_sunset:🌇|bridge_at_night:🌉|milky_way:🌌|shooting_star:🌠|fireworks:🎆|sparkler:🎇|sunrise_over_mountains:🌄|sunrise:🌅|foggy:🌫️",
  },
  {
    label: "Objects",
    icon: "💡",
    data:
      "watch:⌚|iphone:📱|computer:💻|keyboard:⌨️|desktop_computer:🖥️|printer:🖨️|computer_mouse:🖱️|floppy_disk:💾|cd:💿|camera:📷|camera_with_flash:📸|video_camera:📹|movie_camera:🎥|telephone_receiver:📞|telephone:☎️|pager:📟|fax:📠|tv:📺|radio:📻|studio_microphone:🎙️|vhs:📼|mag_right:🔍|mag:🔎|bulb:💡|flashlight:🔦|candle:🕯️|money_with_wings:💸|dollar:💵|yen:💴|euro:💶|pound:💷|coin:🪙|moneybag:💰|credit_card:💳|gem:💎|balance_scale:⚖️|toolbox:🧰|wrench:🔧|hammer:🔨|hammer_and_pick:⚒️|hammer_and_wrench:🛠️|pick:⛏️|axe:🪓|nut_and_bolt:🔩|gear:⚙️|magnet:🧲|bomb:💣|dynamite:🧨|bow_and_arrow:🏹|shield:🛡️|knife:🔪|dagger:🗡️|crossed_swords:⚔️|cigarette:🚬|coffin:⚰️|urn:⚱️|amphora:🏺|crystal_ball:🔮|test_tube:🧪|telescope:🔭|microscope:🔬|pill:💊|syringe:💉|dna:🧬|microbe:🦠|thermometer:🌡️|broom:🧹|toilet_paper:🧻|toilet:🚽|shower:🚿|bathtub:🛁|soap:🧼|plug:🔌|battery:🔋|satellite_antenna:📡|open_book:📖|closed_book:📕|green_book:📗|blue_book:📘|orange_book:📙|books:📚|notebook:📓|ledger:📒|scroll:📜|page_facing_up:📄|newspaper:📰|bookmark_tabs:📑|bookmark:🔖|label:🏷️|briefcase:💼|file_folder:📁|open_file_folder:📂|calendar:📆|chart_with_upwards_trend:📈|chart_with_downwards_trend:📉|bar_chart:📊|clipboard:📋|pushpin:📌|round_pushpin:📍|paperclip:📎|straight_ruler:📏|triangular_ruler:📐|scissors:✂️|wastebasket:🗑️|lock:🔒|unlock:🔓|locked_with_key:🔐|key:🔑|old_key:🗝️|bell:🔔|no_bell:🔕|loudspeaker:📢|mega:📣|postal_horn:📯|envelope_with_arrow:📩|email:📧|envelope:✉️|postbox:📮|ballot_box:🗳️|pencil2:✏️|pen:🖊️|memo:📝",
  },
  {
    label: "Symbols",
    icon: "🔣",
    data:
      "recycle:♻️|white_check_mark:✅|x:❌|negative_squared_cross_mark:❎|heavy_plus_sign:➕|heavy_minus_sign:➖|heavy_division_sign:➗|heavy_multiplication_x:✖️|heavy_dollar_sign:💲|tm:™️|copyright:©️|registered:®️|wavy_dash:〰️|curly_loop:➰|end:🔚|back:🔙|on:🔛|top:🔝|soon:🔜|arrows_clockwise:🔄|arrows_counterclockwise:🔃|arrow_up_small:🔼|arrow_down_small:🔽|small_red_triangle:🔺|small_red_triangle_down:🔻|red_circle:🔴|orange_circle:🟠|yellow_circle:🟡|green_circle:🟢|large_blue_circle:🔵|purple_circle:🟣|black_circle:⚫|white_circle:⚪|red_square:🟥|orange_square:🟧|yellow_square:🟨|green_square:🟩|blue_square:🟦|purple_square:🟪|black_large_square:⬛|white_large_square:⬜|large_orange_diamond:🔶|large_blue_diamond:🔷|small_orange_diamond:🔸|small_blue_diamond:🔹|diamond_shape_with_a_dot_inside:💠|radio_button:🔘|white_square_button:🔳|black_square_button:🔲|star:⭐|zap:⚡|sparkles:✨|checkered_flag:🏁|triangular_flag_on_post:🚩|white_flag:🏳️|black_flag:🏴|rainbow_flag:🏳️‍🌈|stop_sign:🛑|no_entry_sign:🚫|no_entry:⛔|six_pointed_star:✳️|trident:🔱|fleur_de_lis:⚜️|information_source:ℹ️|abc:🔤|symbols:🔣|new:🆕|free:🆓|cool:🆒|ok:🆗|sos:🆘|up:🆙|vs:🆚|signal_strength:📶|vibration_mode:📳|mobile_phone_off:📴|a:🅰️|b:🅱️|o2:🅾️|cl:🆑|ab:🆎|id:🆔|parking:🅿️|wheelchair:♿",
  },
  {
    label: "Flags",
    icon: "🏁",
    data:
      "us:🇺🇸|gb:🇬🇧|ca:🇨🇦|au:🇦🇺|de:🇩🇪|fr:🇫🇷|es:🇪🇸|it:🇮🇹|jp:🇯🇵|kr:🇰🇷|cn:🇨🇳|in:🇮🇳|br:🇧🇷|mx:🇲🇽|ru:🇷🇺|nl:🇳🇱|se:🇸🇪|no:🇳🇴|dk:🇩🇰|fi:🇫🇮|pl:🇵🇱|ua:🇺🇦|tr:🇹🇷|ar:🇦🇷|za:🇿🇦|id:🇮🇩|ph:🇵🇭|th:🇹🇭|vn:🇻🇳|sg:🇸🇬|my:🇲🇾|nz:🇳🇿|ie:🇮🇪|ch:🇨🇭|at:🇦🇹|be:🇧🇪|pt:🇵🇹|gr:🇬🇷|il:🇮🇱|sa:🇸🇦|ae:🇦🇪|eg:🇪🇬|ng:🇳🇬|ke:🇰🇪|co:🇨🇴|cl:🇨🇱|pe:🇵🇪|ve:🇻🇪|pt_flag:🇵🇹|hk:🇭🇰|tw:🇹🇼|ro:🇷🇴|hu:🇭🇺|cz:🇨🇿|bg:🇧🇬|hr:🇭🇷|rs:🇷🇸|lt:🇱🇹|lv:🇱🇻|ee:🇪🇪|sk:🇸🇰|si:🇸🇮|is:🇮🇸|ltu:🇱🇹",
  },
];

export interface EmojiItem {
  name: string;
  emoji: string;
}

export interface EmojiCategory {
  label: string;
  icon: string;
  emojis: EmojiItem[];
}

export const EMOJI_CATEGORIES: EmojiCategory[] = EMOJI_RAW.map((c) => ({
  label: c.label,
  icon: c.icon,
  emojis: c.data.split("|").map((pair) => {
    const [name, emoji] = pair.split(":");
    return { name, emoji };
  }),
}));
