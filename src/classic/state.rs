//! Persistent app state for ChudCord Classic. Uses the same localStorage key
//! and JSON shape as the old JavaScript app, so old saves keep working.

use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};

use super::data;

pub const STORE_KEY: &str = "rustcord-web-v2";

/// Accounts that earlier versions came with: the old bot accounts and the Alex, Maya and Sam demo users.
/// They are removed from saved data on load.
pub const REMOVED_USERS: &[&str] = &["rencord", "bors", "rustfmt", "alex", "maya", "sam"];
/// Badge ids that belong to bot accounts. They are removed from saved profiles on load.
pub const REMOVED_BOT_BADGES: &[&str] = &["bot-automod", "bot-slash", "bot-premium"];

/// True when `id` is one of the removed accounts.
pub fn is_removed_user(id: &str) -> bool {
    REMOVED_USERS.contains(&id)
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(default)]
pub struct State {
    pub v: u32,
    pub config: Value,
    pub servers: Vec<Value>,
    pub folders: Vec<Value>,
    pub order: Vec<Value>,
    pub dms: Vec<String>,
    pub messages: Map<String, Value>,
    pub friends: Vec<String>,
    pub pending: Vec<Value>,
    pub blocked: Vec<String>,
    pub unread: Map<String, Value>,
    pub notes: Map<String, Value>,
    pub emoji_freq: Vec<String>,
    pub skin_tone: u8,
    pub last_channel: Map<String, Value>,
    pub collapsed: Map<String, Value>,
    pub muted: Map<String, Value>,
    pub gif_favs: Vec<Value>,
    pub pinned_ch: Vec<String>,
    pub threads: Map<String, Value>,
    pub side_w: f64,
    pub route: Value,
    pub saved: Vec<String>,
    pub reminders: Vec<Value>,
    pub events: Vec<Value>,
    pub users_meta: Map<String, Value>,
    #[serde(flatten)]
    pub extra: Map<String, Value>,
}

impl Default for State {
    fn default() -> Self {
        State {
            v: 2,
            config: Value::Null,
            servers: Vec::new(),
            folders: Vec::new(),
            order: Vec::new(),
            dms: Vec::new(),
            messages: Map::new(),
            friends: Vec::new(),
            pending: Vec::new(),
            blocked: Vec::new(),
            unread: Map::new(),
            notes: Map::new(),
            emoji_freq: Vec::new(),
            skin_tone: 0,
            last_channel: Map::new(),
            collapsed: Map::new(),
            muted: Map::new(),
            gif_favs: Vec::new(),
            pinned_ch: Vec::new(),
            threads: Map::new(),
            side_w: 240.0,
            route: json!({"kind":"home"}),
            saved: Vec::new(),
            reminders: Vec::new(),
            events: Vec::new(),
            users_meta: Map::new(),
            extra: Map::new(),
        }
    }
}

fn channel(id: &str, name: &str, ctype: &str, topic: &str) -> Value {
    let mut ch = json!({"id": id, "name": name, "type": ctype, "topic": topic});
    if ctype == "forum" {
        ch["tags"] = json!(["showcase", "help", "feedback"]);
    }
    if ctype == "voice" && name == "Community Stage" {
        ch["stage"] = json!(true);
    }
    ch
}

fn demo_seed() -> State {
    let mut st = State {
        config: data::value("DEFAULT_CONFIG"),
        servers: vec![json!({
            "id": "hq",
            "name": "ChudCord HQ",
            "icon": "🦀",
            "color": "#5865f2",
            "description": "The Classic demo server. Try every feature offline, or make an account to chat online.",
            "owner": "you",
            "members": ["you"],
            "boosts": 2,
            "boostAvail": 2,
            "defNotif": "all",
            "automod": {"enabled": true, "words": ["slur"], "mentionSpam": false, "links": false, "caps": false},
            "everyonePerms": {"send": true, "react": true, "attach": true, "embed": true, "pin": true},
            "sysChannel": "welcome",
            "createdAt": 1735689600000i64,
            "categories": [
                {"id": "cat-info", "name": "Information", "channels": [
                    channel("welcome", "welcome", "text", "Start here. Read the rules and say hi."),
                    channel("announcements", "announcements", "announcement", "News and updates about ChudCord Classic."),
                ]},
                {"id": "cat-chat", "name": "Text Channels", "channels": [
                    channel("general", "general", "text", "Talk about anything."),
                    channel("gifs", "gifs", "text", "Drop your best GIFs and stickers."),
                    channel("showcase", "showcase", "forum", "Share builds, art and screenshots. Use tags."),
                    channel("polls", "polls", "text", "Ask the server a question."),
                ]},
                {"id": "cat-voice", "name": "Voice Channels", "channels": [
                    channel("lounge", "Voice Lounge", "voice", "Hang out and talk."),
                    channel("stage", "Community Stage", "voice", "Stage channel for talks and events."),
                ]},
            ],
            "categoriesMeta": [],
            "roles": [
                {"id": "r-mod", "name": "Moderator", "color": "#5aa9ff", "hoist": true, "pos": 3},
                {"id": "r-member", "name": "Member", "color": "#23a55a", "hoist": false, "pos": 1},
            ],
            "memberRoles": {"you": ["r-mod"]},
            "emojis": [{"name": "crabparty", "emoji": "🦀"}, {"name": "rust", "emoji": "⚙️"}],
            "stickers": [{"name": "ferris", "emoji": "🦀"}],
            "sounds": [{"name": "crab", "emoji": "🦀", "kind": "crab"}],
            "invite": "hq-classic",
            "createdAt": 1735689600000i64,
            "rules": ["Be kind to each other.", "Keep spoilers behind spoiler tags.", "No spam or self-promotion without permission."]
        })],
        order: vec![json!("hq")],
        emoji_freq: data::value("DEFAULT_FREQ")
            .as_array()
            .cloned()
            .unwrap_or_default()
            .into_iter()
            .filter_map(|v| v.as_str().map(String::from))
            .collect(),
        route: json!({"kind":"server","serverId":"hq","channelId":"general"}),
        ..State::default()
    };
    st.messages.insert(
        "welcome".into(),
        json!([
            {"id":"seed-w1","authorId":"you","ts":1766100000000i64,"text":"Welcome to **ChudCord HQ**! 🦀 This server shows the Classic feature set: reactions, threads, polls, pins, events and more.","pinned":true},
            {"id":"seed-w2","authorId":"you","ts":1766100600000i64,"text":"Try the **#gifs** channel with the GIF picker, or start a thread from a forum post."},
            {"id":"seed-w3","authorId":"you","ts":1766101200000i64,"text":"You can edit your profile in **Settings → Profile Studio**, pick badges, decorations, nameplates and frames.","pinned":true}
        ]),
    );
    st.messages.insert(
        "general".into(),
        json!([
            {"id":"seed-g1","authorId":"you","ts":1766102400000i64,"text":"Right-click a message for the full menu, and use `/` commands in the composer.","reactions":{"🦀":["you"]}},
            {"id":"seed-g2","authorId":"you","ts":1766102700000i64,"text":"Which theme is best? Vote in the poll below!","poll":{"question":"Best Classic theme?","answers":[{"text":"Dark","v":["you"]},{"text":"Midnight","v":[]},{"text":"AMOLED","v":[]}],"expires":null},"pinned":true},
            {"id":"seed-g3","authorId":"you","ts":1766103000000i64,"text":"This is an offline demo server. Make a new server with the **+** button, or open **Discovery** to join a community."},
            {"id":"seed-g4","authorId":"you","ts":1766103300000i64,"text":"Add a friend to make a local demo person, then send a DM."}
        ]),
    );
    st.messages.insert(
        "showcase".into(),
        json!([
            {"id":"seed-f1","authorId":"you","ts":1766103600000i64,"text":"**Share builds, art and screenshots.** Use tags to sort posts and start a thread from any post.","tags":["showcase"],"title":"Welcome to the forum"},
            {"id":"seed-f2","authorId":"you","ts":1766103900000i64,"text":"**Help: my WASM build is 2 MB** — how do I shrink it? I already set `opt-level = \"s\"`.","tags":["help"],"title":"WASM bundle size tips"}
        ]),
    );
    st.messages.insert(
        "gifs".into(),
        json!([
            {"id":"seed-gif1","authorId":"you","ts":1766104200000i64,"text":"","gif":{"id":"off:CRAB RAVE","source":"offline","label":"CRAB RAVE","emo":"🦀","h":12}}
        ]),
    );
    st.last_channel.insert("hq".into(), json!("general"));
    st
}

impl State {
    pub fn load() -> State {
        if let Some(raw) = data::storage_get(STORE_KEY) {
            if let Ok(mut saved) = serde_json::from_str::<Value>(&raw) {
                if saved.get("v").and_then(|v| v.as_u64()) == Some(2) {
                    fix_keys(&mut saved);
                    if let Ok(mut st) = serde_json::from_value::<State>(saved) {
                        st.normalize();
                        if st.strip_removed_users() {
                            st.save();
                        }
                        return st;
                    }
                }
            }
        }
        demo_seed()
    }

    /// Fill missing config sections and keys from DEFAULT_CONFIG, like the old app did on load.
    pub fn normalize(&mut self) {
        let def = data::value("DEFAULT_CONFIG");
        self.config = if def.is_object() {
            merge_typed(&def, &self.config)
        } else {
            self.config.clone()
        };
    }

    /// Remove accounts that are no longer in the app from data saved by earlier versions. Returns true when data changed.
    pub fn strip_removed_users(&mut self) -> bool {
        let removed = |id: &str| is_removed_user(id);
        let removed: &dyn Fn(&str) -> bool = &removed;
        let is_removed_dm = |k: &str| k.strip_prefix("dm:").map(removed).unwrap_or(false);
        let mut changed = false;
        for list in [&mut self.dms, &mut self.friends, &mut self.blocked] {
            changed |= retain_changed(list, |x| !removed(x.as_str()));
        }
        changed |= retain_changed(&mut self.pending, |p| {
            p.get("id")
                .and_then(|v| v.as_str())
                .map(|s| !removed(s))
                .unwrap_or(true)
        });
        for map in [&mut self.notes, &mut self.muted] {
            changed |= retain_map_changed(map, |k, _| !removed(k.strip_prefix("dm:").unwrap_or(k)));
        }
        changed |= retain_map_changed(&mut self.unread, |k, _| !is_removed_dm(k));
        changed |= retain_map_changed(&mut self.messages, |k, _| !is_removed_dm(k));
        for list in self.messages.values_mut() {
            let Some(arr) = list.as_array_mut() else {
                continue;
            };
            changed |= retain_changed(arr, |m| {
                m.get("authorId")
                    .or_else(|| m.get("author_id"))
                    .and_then(|v| v.as_str())
                    .map(|a| !removed(a))
                    .unwrap_or(true)
            });
            for m in arr.iter_mut() {
                changed |= scrub_message_ids(m, removed);
            }
        }
        changed |= retain_changed(&mut self.pinned_ch, |x| {
            !removed(x.as_str()) && !is_removed_dm(x)
        });
        changed |= retain_changed(&mut self.reminders, |r| {
            !r.get("ch")
                .and_then(|v| v.as_str())
                .map(is_removed_dm)
                .unwrap_or(false)
        });
        for ev in self.events.iter_mut() {
            if let Some(a) = ev.get_mut("attendees").and_then(|v| v.as_array_mut()) {
                changed |= drop_ids(a, removed);
            }
        }
        changed |= retain_map_changed(&mut self.users_meta, |k, _| !removed(k));
        for srv in self.servers.iter_mut() {
            let Some(o) = srv.as_object_mut() else {
                continue;
            };
            if let Some(m) = o.get_mut("members").and_then(|v| v.as_array_mut()) {
                changed |= drop_ids(m, removed);
            }
            if let Some(mr) = o.get_mut("memberRoles").and_then(|v| v.as_object_mut()) {
                changed |= drop_keys(mr, removed);
            }
            if let Some(bans) = o.get_mut("bans").and_then(|v| v.as_array_mut()) {
                changed |= retain_changed(bans, |b| {
                    b.get("uid")
                        .and_then(|v| v.as_str())
                        .map(|u| !removed(u))
                        .unwrap_or(true)
                });
            }
        }
        if let Some(t) = self
            .extra
            .get_mut("timeouts")
            .and_then(|v| v.as_object_mut())
        {
            for srv in t.values_mut() {
                if let Some(m) = srv.as_object_mut() {
                    changed |= drop_keys(m, removed);
                }
            }
        }
        if let Some(b) = self.extra.get_mut("bans").and_then(|v| v.as_object_mut()) {
            for srv in b.values_mut() {
                if let Some(a) = srv.as_array_mut() {
                    changed |= retain_changed(a, |x| {
                        x.get("uid")
                            .and_then(|v| v.as_str())
                            .map(|u| !removed(u))
                            .or_else(|| x.as_str().map(|u| !removed(u)))
                            .unwrap_or(true)
                    });
                }
            }
        }
        if let Some(templates) = self
            .extra
            .get_mut("templates")
            .and_then(|v| v.as_object_mut())
        {
            for snap in templates.values_mut() {
                let Some(o) = snap.as_object_mut() else {
                    continue;
                };
                if let Some(mr) = o.get_mut("memberRoles").and_then(|v| v.as_object_mut()) {
                    changed |= drop_keys(mr, removed);
                }
                if let Some(bans) = o.get_mut("bans").and_then(|v| v.as_array_mut()) {
                    changed |= retain_changed(bans, |b| {
                        b.get("uid")
                            .and_then(|v| v.as_str())
                            .map(|u| !removed(u))
                            .unwrap_or(true)
                    });
                }
            }
        }
        if let Some(locals) = self
            .extra
            .get_mut("localUsers")
            .and_then(|v| v.as_object_mut())
        {
            changed |= drop_keys(locals, removed);
        }
        if let Some(nicks) = self
            .extra
            .get_mut("nicknames")
            .and_then(|v| v.as_object_mut())
        {
            changed |= retain_map_changed(nicks, |k, _| {
                !k.rsplit_once(':').map(|(_, u)| removed(u)).unwrap_or(false)
            });
        }
        if let Some(info) = self
            .extra
            .get_mut("unreadInfo")
            .and_then(|v| v.as_object_mut())
        {
            changed |= retain_map_changed(info, |k, _| !is_removed_dm(k));
        }
        if let Some(badges) = self
            .config
            .get_mut("profile")
            .and_then(|p| p.get_mut("badges"))
            .and_then(|b| b.as_array_mut())
        {
            let n = badges.len();
            badges.retain(|b| {
                b.as_str()
                    .map(|s| !REMOVED_BOT_BADGES.contains(&s))
                    .unwrap_or(true)
            });
            changed |= n != badges.len();
        }
        if self
            .route
            .get("dm")
            .and_then(|v| v.as_str())
            .map(removed)
            .unwrap_or(false)
        {
            self.route = json!({"kind": "home"});
            changed = true;
        }
        changed
    }

    pub fn save(&self) {
        if let Ok(text) = serde_json::to_string(self) {
            data::storage_set(STORE_KEY, &text);
        }
    }

    pub fn cfg(&self, path: &[&str]) -> Value {
        let mut cur = &self.config;
        for p in path {
            match cur.get(*p) {
                Some(v) => cur = v,
                None => return Value::Null,
            }
        }
        cur.clone()
    }

    pub fn cfg_str(&self, path: &[&str]) -> String {
        self.cfg(path).as_str().unwrap_or("").to_string()
    }

    pub fn cfg_bool(&self, path: &[&str]) -> bool {
        self.cfg(path).as_bool().unwrap_or(false)
    }

    pub fn cfg_num(&self, path: &[&str], def: f64) -> f64 {
        self.cfg(path).as_f64().unwrap_or(def)
    }

    pub fn set_cfg(&mut self, path: &[&str], val: Value) {
        if path.is_empty() {
            return;
        }
        let mut cur = &mut self.config;
        for p in &path[..path.len() - 1] {
            if !cur.is_object() {
                *cur = json!({});
            }
            if cur.get(*p).is_none() || !cur[*p].is_object() {
                cur[*p] = json!({});
            }
            cur = cur.get_mut(*p).unwrap();
        }
        if !cur.is_object() {
            *cur = json!({});
        }
        cur[path[path.len() - 1]] = val;
    }

    pub fn server(&self, id: &str) -> Option<&Value> {
        self.servers
            .iter()
            .find(|s| s.get("id").and_then(|v| v.as_str()) == Some(id))
    }

    pub fn server_mut(&mut self, id: &str) -> Option<&mut Value> {
        self.servers
            .iter_mut()
            .find(|s| s.get("id").and_then(|v| v.as_str()) == Some(id))
    }

    pub fn channel(&self, id: &str) -> Option<&Value> {
        for s in &self.servers {
            if let Some(cats) = s.get("categories").and_then(|c| c.as_array()) {
                for cat in cats {
                    if let Some(chs) = cat.get("channels").and_then(|c| c.as_array()) {
                        for ch in chs {
                            if ch.get("id").and_then(|v| v.as_str()) == Some(id) {
                                return Some(ch);
                            }
                        }
                    }
                }
            }
        }
        None
    }

    pub fn channel_server(&self, ch_id: &str) -> Option<&Value> {
        for s in &self.servers {
            if let Some(cats) = s.get("categories").and_then(|c| c.as_array()) {
                for cat in cats {
                    if let Some(chs) = cat.get("channels").and_then(|c| c.as_array()) {
                        if chs
                            .iter()
                            .any(|ch| ch.get("id").and_then(|v| v.as_str()) == Some(ch_id))
                        {
                            return Some(s);
                        }
                    }
                }
            }
        }
        None
    }

    /// Returns (server, category, channel) ids for a channel.
    pub fn channel_location(&self, ch_id: &str) -> Option<(String, String)> {
        for s in &self.servers {
            let sid = s
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if let Some(cats) = s.get("categories").and_then(|c| c.as_array()) {
                for cat in cats {
                    if let Some(chs) = cat.get("channels").and_then(|c| c.as_array()) {
                        if chs
                            .iter()
                            .any(|ch| ch.get("id").and_then(|v| v.as_str()) == Some(ch_id))
                        {
                            return Some((
                                sid,
                                cat.get("id")
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("")
                                    .to_string(),
                            ));
                        }
                    }
                }
            }
        }
        None
    }

    pub fn msgs(&self, key: &str) -> Vec<Value> {
        self.messages
            .get(key)
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default()
    }

    pub fn push_msg(&mut self, key: &str, msg: Value) {
        let entry = self
            .messages
            .entry(key.to_string())
            .or_insert_with(|| json!([]));
        if let Some(arr) = entry.as_array_mut() {
            arr.push(msg);
        }
    }

    pub fn msg_mut(&mut self, key: &str, id: &str) -> Option<&mut Value> {
        self.messages
            .get_mut(key)?
            .as_array_mut()?
            .iter_mut()
            .find(|m| m.get("id").and_then(|v| v.as_str()) == Some(id))
    }

    pub fn active_channel_for(&self, server_id: &str) -> Option<String> {
        if let Some(Value::String(ch)) = self.last_channel.get(server_id) {
            if self.channel(ch).is_some()
                && self
                    .channel_server(ch)
                    .and_then(|s| s.get("id"))
                    .and_then(|v| v.as_str())
                    == Some(server_id)
            {
                return Some(ch.clone());
            }
        }
        self.server(server_id).and_then(|s| {
            s.get("categories")
                .and_then(|c| c.as_array())
                .and_then(|cats| {
                    cats.iter()
                        .flat_map(|cat| {
                            cat.get("channels")
                                .and_then(|c| c.as_array())
                                .into_iter()
                                .flatten()
                        })
                        .next()
                        .and_then(|ch| ch.get("id"))
                        .and_then(|v| v.as_str())
                        .map(String::from)
                })
        })
    }

    pub fn unread_count(&self, ch: &str) -> u64 {
        self.unread.get(ch).and_then(|v| v.as_u64()).unwrap_or(0)
    }

    pub fn clear_unread(&mut self, ch: &str) {
        self.unread.remove(ch);
    }

    pub fn bump_unread(&mut self, ch: &str, n: u64) {
        let cur = self.unread_count(ch);
        self.unread.insert(ch.to_string(), json!(cur + n));
    }

    pub fn plugin_on(&self, id: &str) -> bool {
        self.config
            .get("plugins")
            .and_then(|p| p.get(id))
            .and_then(|v| v.as_bool())
            .unwrap_or(false)
    }

    pub fn server_icon(s: &Value) -> String {
        let icon = s.get("icon").and_then(|v| v.as_str()).unwrap_or("");
        if icon.starts_with("data:") || icon.starts_with("http") || icon.starts_with("assets/") {
            format!(
                "<img src=\"{}\" alt=\"\" style=\"width:100%;height:100%;object-fit:cover\">",
                data::esc(icon)
            )
        } else if !icon.is_empty() {
            data::esc(icon)
        } else {
            data::esc(
                &s.get("name")
                    .and_then(|v| v.as_str())
                    .unwrap_or("?")
                    .chars()
                    .take(2)
                    .collect::<String>()
                    .to_uppercase(),
            )
        }
    }
}

/// Retain items that pass `keep`; true when at least one item was removed.
fn retain_changed<T>(list: &mut Vec<T>, keep: impl FnMut(&T) -> bool) -> bool {
    let before = list.len();
    list.retain(keep);
    before != list.len()
}

/// Retain map entries that pass `keep`; true when at least one entry was removed.
fn retain_map_changed(
    map: &mut Map<String, Value>,
    mut keep: impl FnMut(&str, &mut Value) -> bool,
) -> bool {
    let before = map.len();
    map.retain(|k, v| keep(k, v));
    before != map.len()
}

/// Drop removed user ids from a JSON array of user id strings.
fn drop_ids(list: &mut Vec<Value>, removed: &dyn Fn(&str) -> bool) -> bool {
    let n = list.len();
    list.retain(|x| x.as_str().map(|s| !removed(s)).unwrap_or(true));
    n != list.len()
}

/// Drop removed user ids from a JSON object keyed by user id.
fn drop_keys(obj: &mut Map<String, Value>, removed: &dyn Fn(&str) -> bool) -> bool {
    let n = obj.len();
    obj.retain(|k, _| !removed(k));
    n != obj.len()
}

/// Drop removed user ids from a JSON map of emoji to user id lists; empty emoji entries go too.
fn drop_id_map(obj: &mut Map<String, Value>, removed: &dyn Fn(&str) -> bool) -> bool {
    let mut changed = false;
    for users in obj.values_mut() {
        if let Some(arr) = users.as_array_mut() {
            changed |= drop_ids(arr, removed);
        }
    }
    let n = obj.len();
    obj.retain(|_, v| v.as_array().map(|a| !a.is_empty()).unwrap_or(true));
    changed || n != obj.len()
}

/// Remove accounts that are no longer in the app from a message's reactions, super reactions, mentions and poll votes.
fn scrub_message_ids(m: &mut Value, removed: &dyn Fn(&str) -> bool) -> bool {
    let Some(o) = m.as_object_mut() else {
        return false;
    };
    let mut changed = false;
    for key in ["reactions", "burst"] {
        if let Some(map) = o.get_mut(key).and_then(|v| v.as_object_mut()) {
            changed |= drop_id_map(map, removed);
        }
    }
    if let Some(ids) = o.get_mut("mentions").and_then(|v| v.as_array_mut()) {
        changed |= drop_ids(ids, removed);
    }
    if let Some(answers) = o
        .get_mut("poll")
        .and_then(|p| p.get_mut("answers"))
        .and_then(|a| a.as_array_mut())
    {
        for a in answers.iter_mut() {
            if let Some(v) = a.get_mut("v").and_then(|v| v.as_array_mut()) {
                changed |= drop_ids(v, removed);
            }
        }
    }
    changed
}

fn same_type(def: &Value, raw: &Value) -> bool {
    matches!(
        (def, raw),
        (Value::String(_), Value::String(_))
            | (Value::Number(_), Value::Number(_))
            | (Value::Bool(_), Value::Bool(_))
            | (Value::Array(_), Value::Array(_))
            | (Value::Object(_), Value::Object(_))
    )
}

/// Port of the old app's mergeTyped: keep raw values of the right type, fill the rest from defaults.
fn merge_typed(def: &Value, raw: &Value) -> Value {
    if let Value::Object(d) = def {
        let mut out = Map::new();
        let r = raw.as_object();
        for (k, v) in d {
            let rv = r.and_then(|m| m.get(k));
            if let Value::Object(_) = v {
                let child = rv.cloned().unwrap_or(Value::Null);
                out.insert(k.clone(), merge_typed(v, &child));
            } else {
                let val = match rv {
                    Some(x) if same_type(v, x) => x.clone(),
                    _ => v.clone(),
                };
                out.insert(k.clone(), val);
            }
        }
        Value::Object(out)
    } else {
        def.clone()
    }
}

/// Old saves use snake_case keys for some values inside server/message objects.
/// Normalise the few keys our typed state expects.
pub(crate) fn fix_keys(saved: &mut Value) {
    if let Some(obj) = saved.as_object_mut() {
        let renames = [
            ("emojiFreq", "emoji_freq"),
            ("skinTone", "skin_tone"),
            ("lastChannel", "last_channel"),
            ("gifFavs", "gif_favs"),
            ("pinnedCh", "pinned_ch"),
            ("sideW", "side_w"),
        ];
        for (from, to) in renames {
            if let Some(v) = obj.remove(from) {
                obj.entry(to.to_string()).or_insert(v);
            }
        }
    }
}

pub fn find_in_cats<'a>(s: &'a Value, ch_id: &str) -> Option<&'a Value> {
    let cats = s.get("categories")?.as_array()?;
    for c in cats {
        let chs = match c.get("channels").and_then(|x| x.as_array()) {
            Some(chs) => chs,
            None => continue,
        };
        for ch in chs {
            if ch.get("id").and_then(|v| v.as_str()) == Some(ch_id) {
                return Some(ch);
            }
        }
    }
    None
}
