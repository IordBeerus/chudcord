//! ChudCord Classic: all the old JavaScript app's features, rebuilt in Rust
//! and compiled to WebAssembly. `boot_classic` mounts the app into
//! `web/classic.html`; the static catalog data comes from `web/classic/data/`.

pub mod actions;
pub mod data;
pub mod online;
pub mod overlays;
pub mod pages;
pub mod render;
pub mod state;

use std::cell::RefCell;
use std::collections::{HashMap, HashSet};

use serde_json::{json, Value};
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;

use state::State;

#[derive(Clone, Default)]
pub struct MenuItem {
    pub label: String,
    pub icon: String,
    pub act: String,
    pub attrs: Vec<(String, String)>,
    pub danger: bool,
    pub sub: String,
}

#[derive(Clone)]
pub struct Menu {
    pub x: f64,
    pub y: f64,
    pub items: Vec<MenuItem>,
}

#[derive(Clone, Default)]
pub struct Picker {
    pub mode: String, // composer | react | burst
    pub target: String,
    pub tab: String, // emoji | gif | sticker
    pub query: String,
    pub gif_cat: Option<String>,
    pub gif_list: Vec<Value>,
    pub gif_loading: bool,
    pub gif_error: String,
    pub gif_source: String,
    pub x: f64,
    pub y: f64,
    pub collapsed: HashSet<String>,
}

#[derive(Clone, Default)]
pub struct Voice {
    pub channel: Option<String>,
    pub muted: bool,
    pub deaf: bool,
    pub video: bool,
    pub screen: bool,
    pub joined_at: f64,
    pub speaking: bool,
    pub live: bool,
    pub hand: bool,
    /// "screen" or "live" while a screen capture request is open.
    pub pending: String,
    /// True while an unmute is waiting for the microphone callback.
    pub announce_mic: bool,
}

#[derive(Default)]
pub struct Online {
    pub token: String,
    pub me_id: String,
    pub username: String,
    pub url: String,
    pub connected: bool,
    pub connecting: bool,
    pub error: String,
    pub ws: Option<web_sys::WebSocket>,
    pub users: HashSet<String>,
    pub remote_servers: HashSet<String>,
    pub login_tab: String,
    pub login_name: String,
    pub login_user: String,
    pub login_pass: String,
    pub auth_mode: bool, // online account vs. local profile
    pub ever_ready: bool,
    pub sync_timer: i32,
    closures: Vec<Closure<dyn FnMut(JsValue)>>,
}

impl Online {
    pub fn is_online(&self) -> bool {
        !self.token.is_empty()
    }
}

#[derive(Clone, Default)]
pub struct Modal {
    pub kind: String,
    pub data: Value,
}

#[derive(Clone, PartialEq, Debug)]
pub enum Overlay {
    Settings,
    Shop,
    Studio,
    Discover,
    News,
    Profile(String),
    Invite(String),
    ServerSettings,
    Pins,
    Threads,
    Inbox,
    Search,
    Events,
    Boost,
    Quests,
    Nitro,
    PickerModal(String),
    MenuModal(String),
    About,
    Switch,
}

pub struct App {
    pub state: State,
    pub users: HashMap<String, Value>,
    pub active_server: Option<String>,
    pub active_channel: Option<String>,
    pub friends_tab: String,
    pub overlay: Option<Overlay>,
    pub modal: Option<Modal>,
    pub menu: Option<Menu>,
    pub picker: Option<Picker>,
    pub reply_to: Option<String>,
    pub reply_ping: bool,
    pub silent_next: bool,
    pub editing: Option<String>,
    pub drafts: HashMap<String, String>,
    pub uploads: Vec<Value>,
    pub settings_section: String,
    pub shop_tab: String,
    pub shop_query: String,
    pub shop_type: String,
    pub studio_tab: String,
    pub studio_badge: String,
    pub studio_wtab: String,
    pub studio_pick: Option<String>,
    pub studio_nitro: bool,
    pub studio_pick_snap: Option<Value>,
    pub studio_nitro_snap: Option<Value>,
    pub discover_tab: String,
    pub discover_query: String,
    pub discover_page: usize,
    pub shop_page: usize,
    pub nitro_tab: String,
    pub nitro_yearly: bool,
    pub quests_tab: String,
    pub events_tab: String,
    pub badges_cat: String,
    pub badges_query: String,
    pub inbox_tab: String,
    pub search_query: String,
    pub event_day: i64,
    pub event_month: i64,
    pub event_year: i64,
    pub selected_event: String,
    pub server_settings_tab: String,
    pub side_open: bool,
    pub voice: Voice,
    pub online: Online,
    pub audio: bool,
    pub last_render_ms: f64,
    pub typing: HashMap<String, (String, f64)>,
    pub gif_timer: i32,
    pub members_open: bool,
    pub thread_open: Option<String>,
    pub reminder_at: f64,
    pub new_thread_parent: Option<String>,
    pub pending_confirm: Option<Value>,
    // Voice messages
    pub rec_key: String,
    pub vm_speed: f64,
    pub voice_playing: Option<String>,
    pub voice_paused: bool,
    pub mic_test: bool,
    // Rich profile, spoilers, forwarding and the app launcher
    pub profile_tab: String,
    pub new_bar: HashMap<String, (u64, f64, String)>,
    pub revealed: HashSet<String>,
    pub forward_picks: Vec<String>,
    pub apps_query: String,
    // Navigation history (back / forward)
    pub history: Vec<(Option<String>, Option<String>)>,
    pub hist_idx: usize,
    pub hist_lock: bool,
}

impl App {
    fn new() -> App {
        let state = State::load();
        let mut users = HashMap::new();
        if let Some(obj) = data::value("USERS").as_object() {
            for (k, v) in obj {
                // Skip accounts that are no longer part of the app.
                let skip = v.get("bot").and_then(|b| b.as_bool()).unwrap_or(false)
                    || state::is_removed_user(k);
                if !skip {
                    users.insert(k.clone(), v.clone());
                }
            }
        }
        // Local demo people made with Add Friend are saved in the state and loaded here.
        if let Some(obj) = state.extra.get("localUsers").and_then(|v| v.as_object()) {
            for (k, v) in obj {
                if k != "you" && !state::is_removed_user(k) {
                    users.entry(k.clone()).or_insert_with(|| v.clone());
                }
            }
        }
        let mut app = App {
            state,
            users,
            active_server: None,
            active_channel: None,
            friends_tab: "online".into(),
            overlay: None,
            modal: None,
            menu: None,
            picker: None,
            reply_to: None,
            reply_ping: true,
            silent_next: false,
            editing: None,
            drafts: HashMap::new(),
            uploads: Vec::new(),
            settings_section: "appearance".into(),
            shop_tab: "featured".into(),
            shop_query: String::new(),
            shop_type: String::new(),
            studio_tab: "profile".into(),
            studio_badge: "account-age".into(),
            studio_wtab: "board".into(),
            studio_pick: None,
            studio_nitro: false,
            studio_pick_snap: None,
            studio_nitro_snap: None,
            discover_tab: "servers".into(),
            discover_query: String::new(),
            discover_page: 0,
            shop_page: 0,
            nitro_tab: "home".into(),
            nitro_yearly: false,
            quests_tab: "all".into(),
            events_tab: "all".into(),
            badges_cat: "all".into(),
            badges_query: String::new(),
            inbox_tab: "mentions".into(),
            search_query: String::new(),
            event_day: 0,
            event_month: 0,
            event_year: 0,
            selected_event: String::new(),
            server_settings_tab: "overview".into(),
            side_open: false,
            voice: Voice::default(),
            online: Online::default(),
            audio: false,
            last_render_ms: 0.0,
            typing: HashMap::new(),
            gif_timer: 0,
            members_open: true,
            thread_open: None,
            reminder_at: 0.0,
            new_thread_parent: None,
            pending_confirm: None,
            rec_key: String::new(),
            vm_speed: 1.0,
            voice_playing: None,
            voice_paused: false,
            mic_test: false,
            profile_tab: "board".into(),
            new_bar: HashMap::new(),
            revealed: HashSet::new(),
            forward_picks: Vec::new(),
            apps_query: String::new(),
            history: Vec::new(),
            hist_idx: 0,
            hist_lock: false,
        };
        app.init_route();
        app.history
            .push((app.active_server.clone(), app.active_channel.clone()));
        app.hist_idx = 0;
        app.online.url = data::storage_get("chudcord-online-v1")
            .and_then(|s| serde_json::from_str::<Value>(&s).ok())
            .and_then(|v| v.get("url").and_then(|u| u.as_str()).map(String::from))
            .unwrap_or_else(|| {
                let cfg = data::value("CFG");
                cfg.get("server")
                    .and_then(|s| s.as_str())
                    .unwrap_or("")
                    .to_string()
            });
        if let Some(tok) = data::storage_get("chudcord-session") {
            if !tok.is_empty() {
                app.online.token = tok;
            }
        }
        app
    }

    pub fn init_route(&mut self) {
        let saved_route = self.state.route.clone();
        if saved_route.get("kind").and_then(|v| v.as_str()) == Some("server") {
            if let Some(sid) = saved_route.get("serverId").and_then(|v| v.as_str()) {
                if self.state.server(sid).is_some() {
                    self.active_server = Some(sid.to_string());
                    let ch = saved_route
                        .get("channelId")
                        .and_then(|v| v.as_str())
                        .map(String::from)
                        .or_else(|| self.state.active_channel_for(sid));
                    self.active_channel = ch;
                }
            }
        } else if let Some(d) = saved_route.get("dm").and_then(|v| v.as_str()) {
            if !state::is_removed_user(d) {
                self.active_channel = Some(format!("dm:{d}"));
            }
        }
        self.sync_route();
    }

    pub fn sync_route(&mut self) {
        let route = if let Some(ch) = &self.active_channel {
            if let Some(other) = ch.strip_prefix("dm:") {
                json!({"kind": "home", "dm": other})
            } else {
                json!({"kind": "server", "serverId": self.active_server, "channelId": ch})
            }
        } else {
            json!({"kind": "home"})
        };
        self.state.route = route;
    }

    pub fn save(&self) {
        // Nitro preview changes are temporary: persist the pre-preview profile instead.
        if self.studio_nitro {
            if let Some(snap) = self.studio_nitro_snap.as_ref().filter(|v| v.is_object()) {
                let mut st = self.state.clone();
                if let Some(obj) = st.config.as_object_mut() {
                    obj.insert("profile".into(), snap.clone());
                }
                st.save();
                return;
            }
        }
        self.state.save();
    }

    pub fn toast(&mut self, msg: &str, icon: &str) {
        render::toast(msg, icon);
    }

    pub fn settings_open(&self) -> bool {
        self.overlay == Some(Overlay::Settings)
    }

    pub fn current_key(&self) -> Option<String> {
        self.active_channel.clone()
    }

    pub fn is_dm(&self) -> bool {
        self.active_channel
            .as_deref()
            .map(|c| c.starts_with("dm:"))
            .unwrap_or(false)
    }

    pub fn current_channel(&self) -> Option<Value> {
        self.active_channel.as_deref().and_then(|id| {
            if id.starts_with("dm:") {
                let other = id.trim_start_matches("dm:");
                let u = self.get_user(other);
                Some(json!({"id": id, "name": u.get("name").and_then(|v| v.as_str()).unwrap_or(other), "type": "dm", "topic": format!("Direct message with {}", u.get("name").and_then(|v| v.as_str()).unwrap_or(other))}))
            } else {
                self.state.channel(id).cloned()
            }
        })
    }

    pub fn current_server(&self) -> Option<Value> {
        let sid = self.active_server.as_deref()?;
        self.state.server(sid).cloned()
    }

    pub fn get_user(&self, id: &str) -> Value {
        let mut base = if id == "you" {
            let p = &self.state.config["profile"];
            let mut u = json!({
                "name": p.get("name").cloned().unwrap_or(json!("You")),
                "username": p.get("username").cloned().unwrap_or(json!("you")),
                "avatar": p.get("avatarEmoji").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).unwrap_or("🦀"),
                "avatarImg": p.get("avatarImg").cloned().unwrap_or(json!("")),
                "color": p.get("color").cloned().unwrap_or(json!("#5865f2")),
                "banner": p.get("banner").cloned().unwrap_or(json!("#3b4bd8")),
                "bannerImg": p.get("bannerImg").cloned().unwrap_or(json!("")),
                "bio": p.get("bio").cloned().unwrap_or(json!("")),
                "pronouns": p.get("pronouns").cloned().unwrap_or(json!("")),
                "status": p.get("status").cloned().unwrap_or(json!("online")),
                "device": "desktop",
                "badges": p.get("badges").cloned().unwrap_or(json!([])),
                "roles": [],
                "clan": p.get("clan").cloned().unwrap_or(json!("")),
                "deco": p.get("decoration").cloned().unwrap_or(json!("none")),
                "nameplate": p.get("nameplate").cloned().unwrap_or(json!("none")),
                "frame": p.get("frame").cloned().unwrap_or(json!("none")),
                "profileEffect": p.get("profileEffect").cloned().unwrap_or(json!("none")),
                "nameFont": p.get("nameFont").cloned().unwrap_or(json!("default")),
                "nameEffect": p.get("nameEffect").cloned().unwrap_or(json!("solid")),
                "nameC1": p.get("nameC1").cloned().unwrap_or(json!("#ffffff")),
                "nameC2": p.get("nameC2").cloned().unwrap_or(json!("#5865f2")),
                "customEmoji": p.get("customEmoji").cloned().unwrap_or(json!("")),
                "customText": p.get("customText").cloned().unwrap_or(json!("")),
                "themeOn": p.get("themeOn").cloned().unwrap_or(json!(false)),
                "themeP": p.get("themeP").cloned().unwrap_or(json!("#1e3a8a")),
                "themeS": p.get("themeS").cloned().unwrap_or(json!("#be185d")),
                "since": "2025-01-01"
            });
            if let Some(extra) = self.users.get("you") {
                if let (Some(dst), Some(src)) = (u.as_object_mut(), extra.as_object()) {
                    for (k, v) in src {
                        dst.entry(k.clone()).or_insert(v.clone());
                    }
                }
            }
            u
        } else {
            self.users.get(id).cloned().unwrap_or_else(|| json!({"name": id, "username": id, "avatar": "", "color": "#5865f2", "status": "offline", "badges": []}))
        };
        if let Some(src) = base.get("profile").cloned() {
            if let (Some(dst), Some(p)) = (base.as_object_mut(), src.as_object()) {
                for (k, v) in p {
                    let map_key = match k.as_str() {
                        "decoration" => "deco",
                        other => other,
                    };
                    if !v.is_null() && v != &json!("") {
                        dst.insert(map_key.to_string(), v.clone());
                    }
                }
            }
        }
        base
    }

    pub fn user_name(&self, id: &str) -> String {
        if id == "you" {
            return self.state.cfg_str(&["profile", "name"]);
        }
        self.get_user(id)
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or(id)
            .to_string()
    }

    pub fn user_username(&self, id: &str) -> String {
        self.get_user(id)
            .get("username")
            .and_then(|v| v.as_str())
            .unwrap_or(id)
            .to_string()
    }

    pub fn user_status(&self, id: &str) -> String {
        self.get_user(id)
            .get("status")
            .and_then(|v| v.as_str())
            .unwrap_or("offline")
            .to_string()
    }

    pub fn user_color(&self, id: &str) -> String {
        self.get_user(id)
            .get("color")
            .and_then(|v| v.as_str())
            .unwrap_or("#5865f2")
            .to_string()
    }

    pub fn all_known_users(&self) -> Vec<(String, Value)> {
        let mut out: Vec<(String, Value)> = self
            .users
            .iter()
            .filter(|(k, _)| k.as_str() != "you")
            .map(|(k, v)| (k.clone(), v.clone()))
            .collect();
        out.sort_by(|a, b| {
            a.1.get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_lowercase()
                .cmp(
                    &b.1.get("name")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_lowercase(),
                )
        });
        out
    }

    pub fn open_overlay(&mut self, o: Overlay) {
        self.menu = None;
        self.picker = None;
        self.modal = None;
        self.overlay = Some(o);
        self.render_all();
    }

    pub fn close_overlay(&mut self) {
        self.overlay = None;
        self.modal = None;
        self.menu = None;
        self.editing = None;
        self.render_all();
    }

    pub fn render_all(&mut self) {
        let _ = self.check_reminders();
        render::render_shell(self);
        overlays::render_layers(self);
        self.last_render_ms = data::now_ms();
    }

    pub fn check_reminders(&mut self) -> bool {
        let now = data::now_ms();
        let mut changed = false;
        // (author id, text, message still exists)
        let mut due: Vec<(String, String, bool)> = Vec::new();
        for r in self.state.reminders.iter_mut() {
            if r.get("done").and_then(|v| v.as_bool()).unwrap_or(false)
                || r.get("notified").and_then(|v| v.as_bool()).unwrap_or(false)
            {
                continue;
            }
            let due_at = r.get("due").and_then(|v| v.as_f64()).unwrap_or(0.0);
            if due_at > now {
                continue;
            }
            r["notified"] = json!(true);
            changed = true;
            let ch = r
                .get("ch")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let mid = r
                .get("mid")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let msg = self
                .state
                .messages
                .get(&ch)
                .and_then(|v| v.as_array())
                .and_then(|a| {
                    a.iter()
                        .find(|m| m.get("id").and_then(|v| v.as_str()) == Some(mid.as_str()))
                })
                .cloned();
            if let Some(m) = msg {
                let author = m
                    .get("authorId")
                    .or_else(|| m.get("author_id"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("you")
                    .to_string();
                let text: String = m
                    .get("text")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .chars()
                    .take(60)
                    .collect();
                due.push((author, text, true));
            } else {
                due.push((String::new(), String::new(), false));
            }
        }
        if changed {
            self.state.save();
            for (author, text, found) in due {
                let line = if found {
                    format!(
                        "Reminder: {}: {}",
                        self.user_name(&author),
                        if text.is_empty() {
                            "Attachment".to_string()
                        } else {
                            text
                        }
                    )
                } else {
                    "Reminder: that message was deleted.".to_string()
                };
                render::toast(&line, "⏰");
            }
            if self.state.cfg_bool(&["notif", "sounds"]) {
                data::play_tone("ding");
            }
        }
        changed
    }

    fn save_after(&mut self) {
        self.sync_route();
        self.state.save();
    }

    /// Remember channel history for the titlebar back and forward buttons.
    pub fn push_history(&mut self) {
        if self.hist_lock {
            return;
        }
        let cur = (self.active_server.clone(), self.active_channel.clone());
        if self
            .history
            .get(self.hist_idx)
            .map(|x| x == &cur)
            .unwrap_or(false)
        {
            return;
        }
        self.history.truncate(self.hist_idx + 1);
        self.history.push(cur);
        if self.history.len() > 60 {
            self.history.remove(0);
        }
        self.hist_idx = self.history.len() - 1;
    }

    /// Stop audio playback of a voice message when the view changes.
    pub fn stop_voice_playback(&mut self) {
        if self.voice_playing.take().is_some() {
            self.voice_paused = false;
            data::call_js("ccVoiceStopPlayback", &[]);
        }
    }

    /// If a channel was marked unread, show the "new messages" bar when it opens.
    pub fn take_unread_bar(&mut self, ch_id: &str) {
        if self.state.unread_count(ch_id) > 0 {
            let info = self
                .state
                .extra
                .get("unreadInfo")
                .and_then(|m| m.get(ch_id))
                .cloned();
            if let Some(info) = info {
                let n = info
                    .get("n")
                    .and_then(|v| v.as_u64())
                    .unwrap_or_else(|| self.state.unread_count(ch_id));
                let ts = info.get("ts").and_then(|v| v.as_f64()).unwrap_or(0.0);
                let mid = info
                    .get("mid")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                if n > 0 {
                    self.new_bar.insert(ch_id.to_string(), (n, ts, mid));
                }
            }
        }
    }

    /// Clear every unread marker (the "Read All" action).
    pub fn read_all(&mut self) {
        self.state.unread.clear();
        self.new_bar.clear();
        if let Some(o) = self
            .state
            .extra
            .get_mut("unreadInfo")
            .and_then(|v| v.as_object_mut())
        {
            o.clear();
        }
    }

    pub fn open_channel(&mut self, ch_id: &str) {
        self.side_open = false;
        if let Some(body) = web_sys::window()
            .and_then(|w| w.document())
            .and_then(|d| d.body())
        {
            let _ = body.class_list().remove_1("members-drawer");
        }
        self.stop_voice_playback();
        if let Some(other) = ch_id.strip_prefix("dm:") {
            self.active_server = None;
            self.active_channel = Some(ch_id.to_string());
            if !self.state.dms.contains(&other.to_string()) {
                self.state.dms.push(other.to_string());
            }
            self.take_unread_bar(ch_id);
            self.state.clear_unread(ch_id);
            self.reply_to = None;
            self.editing = None;
            self.uploads.clear();
            self.push_history();
            self.save_after();
            self.render_all();
            data::focus("composer");
            return;
        }
        if let Some((sid, _)) = self.state.channel_location(ch_id) {
            self.active_server = Some(sid.clone());
            self.active_channel = Some(ch_id.to_string());
            self.state.last_channel.insert(sid.clone(), json!(ch_id));
            self.take_unread_bar(ch_id);
            self.state.clear_unread(ch_id);
            self.reply_to = None;
            self.editing = None;
            self.uploads.clear();
            if let Some(ch) = self.state.channel(ch_id) {
                let ctype = ch
                    .get("type")
                    .and_then(|v| v.as_str())
                    .unwrap_or("text")
                    .to_string();
                if (ctype == "voice" || ctype == "stage")
                    && self.voice.channel.as_deref() != Some(ch_id)
                {
                    if self.voice.channel.is_some() || !self.voice.pending.is_empty() {
                        // Moving to another call: stop any screen share or stream from the old one.
                        data::call_js("ccCallScreen", &[JsValue::from_bool(false)]);
                    }
                    self.voice.channel = Some(ch_id.to_string());
                    self.voice.joined_at = data::now_ms();
                    self.voice.muted = false;
                    self.voice.deaf = false;
                    self.voice.video = false;
                    self.voice.screen = false;
                    self.voice.hand = false;
                    self.voice.live = false;
                    self.voice.pending.clear();
                    self.voice.announce_mic = false;
                    // Turn on the microphone for the new call.
                    data::call_js(
                        "ccCallJoin",
                        &[JsValue::from_bool(false), JsValue::from_bool(false)],
                    );
                }
            }
            self.push_history();
            self.save_after();
            self.render_all();
            if let Some(ch) = self.state.channel(ch_id) {
                let ctype = ch.get("type").and_then(|v| v.as_str()).unwrap_or("text");
                if ctype == "text" || ctype == "announcement" {
                    data::focus("composer");
                }
            }
        }
    }

    pub fn open_server(&mut self, sid: &str) {
        if self.state.server(sid).is_none() {
            return;
        }
        self.side_open = false;
        if let Some(body) = web_sys::window()
            .and_then(|w| w.document())
            .and_then(|d| d.body())
        {
            let _ = body.class_list().remove_1("members-drawer");
        }
        self.stop_voice_playback();
        self.active_server = Some(sid.to_string());
        if let Some(ch) = self.state.active_channel_for(sid) {
            let ch_type = self
                .state
                .channel(&ch)
                .and_then(|c| c.get("type"))
                .and_then(|v| v.as_str())
                .unwrap_or("text")
                .to_string();
            if ch_type == "voice" || ch_type == "stage" {
                // Prefer the first text channel without leaving voice.
                let first_text = self.state.server(sid).and_then(|s| {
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
                                .find(|ch| {
                                    !matches!(
                                        ch.get("type").and_then(|v| v.as_str()),
                                        Some("voice") | Some("stage")
                                    )
                                })
                                .and_then(|ch| ch.get("id"))
                                .and_then(|v| v.as_str())
                                .map(String::from)
                        })
                });
                self.active_channel = first_text.or(Some(ch));
            } else {
                self.active_channel = Some(ch);
            }
        }
        self.reply_to = None;
        self.editing = None;
        self.uploads.clear();
        if let Some(ch) = self.active_channel.clone() {
            self.take_unread_bar(&ch);
            self.state.clear_unread(&ch);
        }
        self.push_history();
        self.save_after();
        self.render_all();
    }

    pub fn open_home(&mut self) {
        self.side_open = false;
        if let Some(body) = web_sys::window()
            .and_then(|w| w.document())
            .and_then(|d| d.body())
        {
            let _ = body.class_list().remove_1("members-drawer");
        }
        self.stop_voice_playback();
        self.active_server = None;
        self.active_channel = None;
        self.reply_to = None;
        self.editing = None;
        self.uploads.clear();
        self.push_history();
        self.save_after();
        self.render_all();
    }

    /// Go back or forward in the channel history.
    pub fn nav_history(&mut self, delta: i64) {
        let next = self.hist_idx as i64 + delta;
        if next < 0 || next >= self.history.len() as i64 {
            return;
        }
        self.hist_idx = next as usize;
        let (sid, ch) = self.history[self.hist_idx].clone();
        self.hist_lock = true;
        self.overlay = None;
        self.modal = None;
        self.thread_open = None;
        match ch {
            Some(c) if c.starts_with("dm:") => self.open_channel(&c),
            Some(c) => {
                if self.state.channel(&c).is_some() {
                    if let Some(s) = sid.clone() {
                        self.active_server = Some(s);
                    }
                    self.open_channel(&c);
                }
            }
            None => {
                if let Some(s) = sid {
                    if self.state.server(&s).is_some() {
                        self.open_server(&s);
                    }
                } else {
                    self.open_home();
                }
            }
        }
        self.hist_lock = false;
    }

    pub fn cur_server_ref(&self) -> Option<&Value> {
        self.active_server
            .as_deref()
            .and_then(|s| self.state.server(s))
    }

    pub fn is_online_key(&self, key: &str) -> bool {
        if key.starts_with("th:") {
            return false;
        }
        if let Some(other) = key.strip_prefix("dm:") {
            return self.online.users.contains(other);
        }
        self.online.remote_servers.contains(key)
            || self
                .state
                .channel_server(key)
                .map(|s| {
                    s.get("id")
                        .and_then(|v| v.as_str())
                        .map(|id| self.online.remote_servers.contains(id))
                        .unwrap_or(false)
                })
                .unwrap_or(false)
    }

    pub fn is_online_channel(&self, key: &str) -> bool {
        if !self.online.is_online() || !self.online.connected {
            return false;
        }
        if let Some(other) = key.strip_prefix("dm:") {
            return self.online.users.contains(other);
        }
        if key.starts_with("th:") {
            return false;
        }
        self.state
            .channel_server(key)
            .map(|s| {
                s.get("id")
                    .and_then(|v| v.as_str())
                    .map(|id| self.online.remote_servers.contains(id))
                    .unwrap_or(false)
            })
            .unwrap_or(false)
    }

    pub fn my_badges(&self) -> Vec<String> {
        self.state
            .cfg(&["profile", "badges"])
            .as_array()
            .map(|a| {
                a.iter()
                    .filter_map(|v| v.as_str().map(String::from))
                    .collect()
            })
            .unwrap_or_default()
    }
}

thread_local! {
    static CLASSIC: RefCell<Option<App>> = const { RefCell::new(None) };
}

pub fn with_app<R>(f: impl FnOnce(&mut App) -> R) -> Option<R> {
    CLASSIC.with(|slot| slot.borrow_mut().as_mut().map(f))
}

pub fn request_render() {
    with_app(|app| app.render_all());
}

#[wasm_bindgen]
pub fn boot_classic() {
    std::panic::set_hook(Box::new(console_error_panic_hook::hook));
    let app = App::new();
    CLASSIC.with(|slot| *slot.borrow_mut() = Some(app));
    install_listeners();
    with_app(|app| {
        app.apply_theme();
        let hash = web_sys::window()
            .and_then(|w| w.location().hash().ok())
            .unwrap_or_default();
        if let Some(rest) = hash.split("invite/").nth(1) {
            let code = rest
                .split(['?', '&', '/', '#'])
                .next()
                .unwrap_or("")
                .trim()
                .to_string();
            if !code.is_empty() {
                app.modal = Some(Modal {
                    kind: "join-server".into(),
                    data: json!({"code": code}),
                });
            }
        }
        app.render_all();
        if app.online.is_online() {
            online::connect(app);
        }
    });
    // Reminder timer: check due reminders even when nothing else re-renders.
    let tick = Closure::<dyn FnMut()>::new(move || {
        with_app(|app| {
            if app.check_reminders() {
                app.render_all();
            }
        });
    });
    if let Some(win) = web_sys::window() {
        let _ = win.set_interval_with_callback_and_timeout_and_arguments_0(
            tick.as_ref().unchecked_ref(),
            5_000,
        );
    }
    tick.forget();
}

impl App {
    pub fn apply_theme(&self) {
        let theme_name = self.state.cfg_str(&["appearance", "theme"]);
        let themes = data::value("THEMES");
        let theme = themes
            .get(&theme_name)
            .or_else(|| themes.get("dark"))
            .cloned()
            .unwrap_or(Value::Null);
        if let Some(vars) = theme.get("vars").and_then(|v| v.as_object()) {
            if let Some(doc) = web_sys::window().and_then(|w| w.document()) {
                if let Some(root) = doc.document_element() {
                    if let Ok(el) = wasm_bindgen::JsCast::dyn_into::<web_sys::HtmlElement>(root) {
                        let style = el.style();
                        let _ = style.remove_property("--accent");
                        for (k, val) in vars {
                            if let Some(s) = val.as_str() {
                                let _ = style.set_property(k, s);
                            }
                        }
                        let accent = self.state.cfg_str(&["appearance", "accent"]);
                        if !accent.is_empty() {
                            let _ = style.set_property("--accent", &accent);
                        }
                        let fs = self.state.cfg_num(&["appearance", "fontSize"], 16.0);
                        let _ = style.set_property("--fs", &format!("{fs}px"));
                        let sat = self.state.cfg_num(&["appearance", "saturation"], 100.0);
                        let _ = style.set_property(
                            "--sat",
                            &format!("{:.2}", (sat / 100.0).clamp(0.0, 1.0)),
                        );
                        if let Some(body) = doc.body() {
                            let _ = body
                                .class_list()
                                .toggle_with_force("desat", (sat - 100.0).abs() > 0.5);
                            let _ = body.class_list().toggle_with_force(
                                "underline-links",
                                self.state.cfg_bool(&["appearance", "underlineLinks"]),
                            );
                            let _ = body.class_list().toggle_with_force(
                                "spoilers-always",
                                self.state.cfg_str(&["chat", "spoilers"]) == "always",
                            );
                            let _ = body.class_list().toggle_with_force(
                                "reduce-motion",
                                self.state.cfg_bool(&["appearance", "reduceMotion"]),
                            );
                        }
                        let _ = style.set_property(
                            "--density-pad",
                            if self.state.cfg_str(&["appearance", "density"]) == "compact" {
                                "2px"
                            } else {
                                "8px"
                            },
                        );
                        let _ = style.set_property(
                            "--group-gap",
                            &format!(
                                "{}px",
                                self.state.cfg_num(&["appearance", "groupGap"], 17.0)
                            ),
                        );
                    }
                }
            }
        }
        let mut css = self.state.cfg_str(&["quickCss"]);
        // Restrict QuickCSS a little: no script-capable constructs.
        css = css
            .replace("@import", "/* @import blocked */")
            .replace("</style", "&lt;/style");
        if let Some(el) = data::by_id("quickCss") {
            el.set_text_content(Some(&css));
        }
    }
}

fn install_listeners() {
    let win = web_sys::window().unwrap();
    let doc = win.document().unwrap();
    let root: web_sys::EventTarget = doc.document_element().unwrap().into();

    // click
    let click = Closure::<dyn FnMut(JsValue)>::new(move |ev: JsValue| {
        let ev: web_sys::Event = ev.unchecked_into();
        let target = ev
            .target()
            .and_then(|t| t.dyn_into::<web_sys::Element>().ok());
        let Some(target) = target else { return };
        let shift = ev
            .dyn_ref::<web_sys::MouseEvent>()
            .map(|m| m.shift_key())
            .unwrap_or(false);
        with_app(|app| actions::on_click(app, target, shift, ev.dyn_ref::<web_sys::MouseEvent>()));
    });
    let _ = root.add_event_listener_with_callback("click", click.as_ref().unchecked_ref());
    click.forget();

    // contextmenu
    let ctx = Closure::<dyn FnMut(JsValue)>::new(move |ev: JsValue| {
        let ev: web_sys::Event = ev.unchecked_into();
        let target = ev
            .target()
            .and_then(|t| t.dyn_into::<web_sys::Element>().ok());
        if let Some(target) = target {
            let mouse = ev.dyn_ref::<web_sys::MouseEvent>();
            let x = mouse.map(|m| m.client_x() as f64).unwrap_or(120.0);
            let y = mouse.map(|m| m.client_y() as f64).unwrap_or(120.0);
            let handled = with_app(|app| actions::on_context(app, target, x, y)).unwrap_or(false);
            if handled {
                ev.prevent_default();
            }
        }
    });
    let _ = root.add_event_listener_with_callback("contextmenu", ctx.as_ref().unchecked_ref());
    ctx.forget();

    // input
    let input = Closure::<dyn FnMut(JsValue)>::new(move |ev: JsValue| {
        let ev: web_sys::Event = ev.unchecked_into();
        let target = ev
            .target()
            .and_then(|t| t.dyn_into::<web_sys::Element>().ok());
        if let Some(target) = target {
            with_app(|app| actions::on_input(app, target));
        }
    });
    let _ = root.add_event_listener_with_callback("input", input.as_ref().unchecked_ref());
    input.forget();

    // change (selects, checkboxes, files fallback)
    let change = Closure::<dyn FnMut(JsValue)>::new(move |ev: JsValue| {
        let ev: web_sys::Event = ev.unchecked_into();
        let target = ev
            .target()
            .and_then(|t| t.dyn_into::<web_sys::Element>().ok());
        if let Some(target) = target {
            with_app(|app| actions::on_change(app, target));
        }
    });
    let _ = root.add_event_listener_with_callback("change", change.as_ref().unchecked_ref());
    change.forget();

    // keydown
    let key = Closure::<dyn FnMut(JsValue)>::new(move |ev: JsValue| {
        let ev: web_sys::KeyboardEvent = ev.unchecked_into();
        let handled = with_app(|app| actions::on_key(app, &ev)).unwrap_or(false);
        if handled {
            ev.prevent_default();
        }
    });
    let _ = root.add_event_listener_with_callback("keydown", key.as_ref().unchecked_ref());
    key.forget();

    // Formatting toolbar: show while text is selected in the composer.
    let sel = Closure::<dyn FnMut(JsValue)>::new(move |_ev: JsValue| {
        with_app(actions::update_format_bar);
    });
    let _ = root.add_event_listener_with_callback("mouseup", sel.as_ref().unchecked_ref());
    let _ = root.add_event_listener_with_callback("keyup", sel.as_ref().unchecked_ref());
    let _ = root.add_event_listener_with_callback("select", sel.as_ref().unchecked_ref());
    sel.forget();

    // Formatting toolbar buttons use mousedown so the text selection is kept.
    let fmt = Closure::<dyn FnMut(JsValue)>::new(move |ev: JsValue| {
        let ev: web_sys::Event = ev.unchecked_into();
        let target = ev
            .target()
            .and_then(|t| t.dyn_into::<web_sys::Element>().ok());
        if let Some(target) = target {
            if let Ok(Some(btn)) = target.closest("[data-fmt]") {
                ev.prevent_default();
                let mark = btn.get_attribute("data-fmt").unwrap_or_default();
                with_app(|app| actions::apply_format(app, &mark));
            }
        }
    });
    let _ = root.add_event_listener_with_callback("mousedown", fmt.as_ref().unchecked_ref());
    fmt.forget();

    // beforeunload save
    let unload = Closure::<dyn FnMut(JsValue)>::new(move |_ev: JsValue| {
        with_app(|app| app.save());
    });
    let _ = win.add_event_listener_with_callback("beforeunload", unload.as_ref().unchecked_ref());
    unload.forget();
}

/// Returns the migration key used by older versions (kept for tests/docs).
pub fn store_key() -> &'static str {
    state::STORE_KEY
}

/// JSON callback used by the JS file helpers (`ccReadFile`, `ccReadUploads`).
#[wasm_bindgen]
pub fn cc_file_cb(scope: String, payload: String) {
    with_app(|app| actions::on_file_result(app, &scope, &payload));
}

/// Callback from the JS GIF fetch helper.
#[wasm_bindgen]
pub fn cc_gif_cb(payload: String) {
    with_app(|app| actions::on_gif_result(app, &payload));
}

/// Callback from the JS voice message and microphone helpers.
#[wasm_bindgen]
pub fn cc_voice_cb(payload: String) {
    with_app(|app| actions::on_voice_result(app, &payload));
}

/// Called by the JS sidebar drag helper while the channel list is resized.
#[wasm_bindgen]
pub fn cc_side_resize(width: f64, done: bool) {
    with_app(|app| {
        app.state.side_w = width.clamp(180.0, 440.0);
        if let Some(root) = web_sys::window()
            .and_then(|w| w.document())
            .and_then(|d| d.document_element())
            .and_then(|e| e.dyn_into::<web_sys::HtmlElement>().ok())
        {
            let _ = root
                .style()
                .set_property("--side-w", &format!("{}px", app.state.side_w));
        }
        if done {
            app.save();
        }
    });
}

/// Optional debug summary for the console.
#[wasm_bindgen]
pub fn classic_summary() -> String {
    with_app(|app| {
        format!(
            "servers={} channels={} users={} overlay={:?}",
            app.state.servers.len(),
            app.state
                .servers
                .iter()
                .map(|s| s
                    .get("categories")
                    .and_then(|c| c.as_array())
                    .map(|c| c
                        .iter()
                        .map(|x| x
                            .get("channels")
                            .and_then(|ch| ch.as_array())
                            .map(|a| a.len())
                            .unwrap_or(0))
                        .sum::<usize>())
                    .unwrap_or(0))
                .sum::<usize>(),
            app.users.len(),
            app.overlay
        )
    })
    .unwrap_or_else(|| "not booted".into())
}
