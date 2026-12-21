//! Event handling and feature actions for ChudCord Classic.

use serde_json::{json, Value};
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;

use super::data;
use super::online;
use super::overlays;
use super::pages;
use super::render;
use super::{App, MenuItem, Modal, Overlay, Picker};
use wasm_bindgen_futures::spawn_local;

// ---------------------------------------------------------------------------
// DOM helpers
// ---------------------------------------------------------------------------

fn attr(el: &web_sys::Element, name: &str) -> String {
    el.get_attribute(name).unwrap_or_default()
}

fn doc() -> Option<web_sys::Document> {
    web_sys::window()?.document()
}

fn input_el_value(el: &web_sys::Element) -> String {
    if let Some(i) = el.dyn_ref::<web_sys::HtmlInputElement>() {
        return i.value();
    }
    if let Some(t) = el.dyn_ref::<web_sys::HtmlTextAreaElement>() {
        return t.value();
    }
    if let Some(sel) = el.dyn_ref::<web_sys::HtmlSelectElement>() {
        return sel.value();
    }
    String::new()
}

fn qs_value(selector: &str) -> String {
    doc()
        .and_then(|d| d.query_selector(selector).ok().flatten())
        .map(|el| input_el_value(&el))
        .unwrap_or_default()
}

fn set_input_value(id: &str, value: &str) {
    if let Some(el) = data::by_id(id) {
        if let Some(t) = el.dyn_ref::<web_sys::HtmlTextAreaElement>() {
            t.set_value(value);
        } else if let Some(i) = el.dyn_ref::<web_sys::HtmlInputElement>() {
            i.set_value(value);
        }
    }
}

fn refresh(app: &mut App) {
    app.render_all();
}

fn refresh_layers(app: &mut App) {
    overlays::render_layers(app);
}

fn hub_scroll_top() -> Option<i32> {
    doc()?
        .get_element_by_id("hubScroll")
        .map(|e| e.scroll_top())
}

fn set_hub_scroll(top: Option<i32>) {
    if let (Some(top), Some(el)) = (top, doc().and_then(|d| d.get_element_by_id("hubScroll"))) {
        el.set_scroll_top(top);
    }
}

fn open_modal(app: &mut App, kind: &str, data: Value) {
    app.menu = None;
    app.picker = None;
    let top = hub_scroll_top();
    app.modal = Some(Modal {
        kind: kind.to_string(),
        data,
    });
    refresh_layers(app);
    set_hub_scroll(top);
}

fn close_overlay(app: &mut App) {
    stop_mic(app);
    if app.overlay == Some(Overlay::Studio) {
        if app.studio_nitro {
            if let Some(snap) = app.studio_nitro_snap.take() {
                if snap.is_object() {
                    app.state.set_cfg(&["profile"], snap);
                    online::push_profile(app);
                    app.save();
                }
            }
        }
        app.studio_pick = None;
        app.studio_pick_snap = None;
        app.studio_nitro = false;
        app.studio_nitro_snap = None;
    }
    app.overlay = None;
    app.modal = None;
    app.menu = None;
    app.picker = None;
    app.editing = None;
    refresh(app);
}

fn mi(label: &str, icon: &str, act: &str, attrs: &[(&str, &str)]) -> MenuItem {
    MenuItem {
        label: label.to_string(),
        icon: data::icon_w(icon, 16),
        act: act.to_string(),
        attrs: attrs
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect(),
        danger: false,
        sub: String::new(),
    }
}

fn danger(mut item: MenuItem) -> MenuItem {
    item.danger = true;
    item
}

fn slug(s: &str, max: usize) -> String {
    let mut out = String::new();
    let mut last_dash = false;
    for c in s.trim().to_lowercase().chars() {
        if c.is_ascii_alphanumeric() {
            out.push(c);
            last_dash = false;
        } else if !last_dash && !out.is_empty() {
            out.push('-');
            last_dash = true;
        }
    }
    out.trim_matches('-').chars().take(max).collect()
}

fn short(s: &str, max: usize) -> String {
    s.chars().take(max).collect()
}

fn is_hex(s: &str) -> bool {
    s.len() == 7 && s.starts_with('#') && s[1..].chars().all(|c| c.is_ascii_hexdigit())
}

// ---------------------------------------------------------------------------
// Event entry points
// ---------------------------------------------------------------------------

pub fn on_click(
    app: &mut App,
    raw_target: web_sys::Element,
    shift: bool,
    mouse: Option<&web_sys::MouseEvent>,
) {
    let el = raw_target.closest("[data-act]").ok().flatten();
    let Some(el) = el else {
        if app.menu.is_some() {
            app.menu = None;
            refresh_layers(app);
        }
        return;
    };
    let action = attr(&el, "data-act");
    if action == "noop" || action.is_empty() {
        return;
    }
    if action == "menu-item" {
        let idx: usize = attr(&el, "data-i").parse().unwrap_or(9999);
        let Some(menu) = app.menu.take() else { return };
        let Some(item) = menu.items.get(idx).cloned() else {
            return;
        };
        if let Some(d) = doc() {
            if let Ok(dummy) = d.create_element("button") {
                for (k, v) in &item.attrs {
                    let _ = dummy.set_attribute(k, v);
                }
                let _ = dummy.set_attribute("data-act", &item.act);
                act(app, &item.act, Some(&dummy), shift);
            }
        }
        return;
    }
    if action != "react-open" && action != "burst-open" && action != "msg-menu" {
        app.menu = None;
    }
    if action == "vm-seek" {
        if let Some(ev) = mouse {
            let r = el.get_bounding_client_rect();
            if r.width() > 0.0 {
                let frac = ((ev.client_x() as f64 - r.left()) / r.width()).clamp(0.0, 1.0);
                let _ = el.set_attribute("data-frac", &format!("{frac:.4}"));
            }
        }
    }
    act(app, &action, Some(&el), shift);
}

fn find_msg_value(app: &App, key: &str, mid: &str) -> Option<Value> {
    app.state
        .msgs(key)
        .into_iter()
        .find(|m| m.get("id").and_then(|v| v.as_str()) == Some(mid))
}

fn is_msg_mine(m: &Value) -> bool {
    m.get("authorId")
        .or_else(|| m.get("author_id"))
        .and_then(|v| v.as_str())
        == Some("you")
}

fn jump_to_msg(app: &mut App, id: &str) {
    app.menu = None;
    let Some(doc) = doc() else { return };
    let safe = id.replace('\\', "\\\\").replace('"', "\\\"");
    if let Ok(Some(e)) = doc.query_selector(&format!("[data-msg=\"{safe}\"]")) {
        e.scroll_into_view();
        e.set_class_name(&format!("{} ccx-flash", e.class_name()));
    }
    refresh_layers(app);
}

fn server_owner(app: &App, sid: &str) -> bool {
    app.state
        .server(sid)
        .and_then(|s| s.get("owner"))
        .and_then(|v| v.as_str())
        == Some("you")
}

// ---------------------------------------------------------------------------
// Main action dispatcher
// ---------------------------------------------------------------------------

pub fn act(app: &mut App, action: &str, el: Option<&web_sys::Element>, shift: bool) {
    let id = el.map(|e| attr(e, "data-id")).unwrap_or_default();
    let msg_id = el.map(|e| attr(e, "data-msg")).unwrap_or_default();
    let ch_attr = el.map(|e| attr(e, "data-ch")).unwrap_or_default();
    let typ = el.map(|e| attr(e, "data-type")).unwrap_or_default();
    let name_attr = el.map(|e| attr(e, "data-name")).unwrap_or_default();
    let emoji_attr = el.map(|e| attr(e, "data-emoji")).unwrap_or_default();
    let key = || -> Option<String> { app.current_key() };

    match action {
        "noop" | "msg-blank" => {}
        "toggle-nav" => {
            app.side_open = !app.side_open;
            refresh(app);
        }
        "set-nav-open" => {
            if let Some(el) = doc().and_then(|d| d.query_selector(".settings").ok().flatten()) {
                let _ = el.class_list().toggle("nav");
            }
        }
        "scrim-close" => {
            app.side_open = false;
            if let Some(body) = doc().and_then(|d| d.body()) {
                let _ = body.class_list().remove_1("members-drawer");
            }
            refresh(app);
        }
        "home" => {
            app.overlay = None;
            app.modal = None;
            app.menu = None;
            app.picker = None;
            app.thread_open = None;
            app.open_home();
        }
        "friends" => {
            app.overlay = None;
            app.modal = None;
            app.thread_open = None;
            app.open_home();
        }
        "friends-tab" => {
            app.friends_tab = id;
            refresh(app);
        }
        "open-server" => {
            app.overlay = None;
            app.modal = None;
            app.picker = None;
            app.thread_open = None;
            app.open_server(&id);
        }
        "folder-toggle" => {
            if let Some(f) = app
                .state
                .folders
                .iter_mut()
                .find(|f| f.get("id").and_then(|v| v.as_str()) == Some(id.as_str()))
            {
                let open = f.get("open").and_then(|v| v.as_bool()).unwrap_or(true);
                f["open"] = json!(!open);
            }
            app.save();
            refresh(app);
        }
        "toggle-cat" => {
            if app.active_server.is_some() {
                let cur = app
                    .state
                    .collapsed
                    .get(&id)
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                app.state.collapsed.insert(id, json!(!cur));
                app.save();
                refresh(app);
            }
        }
        "open-channel" => {
            if id.starts_with("dm:") {
                app.open_channel(&id);
            } else if app.state.channel(&id).is_some() {
                app.overlay = None;
                app.modal = None;
                app.picker = None;
                app.thread_open = None;
                app.open_channel(&id);
            }
        }
        "jump-channel" => {
            let ch = if !ch_attr.is_empty() {
                ch_attr.clone()
            } else {
                id.clone()
            };
            let mid = el.map(|e| attr(e, "data-mid")).unwrap_or_default();
            app.overlay = None;
            app.modal = None;
            app.thread_open = None;
            app.open_channel(&ch);
            if !mid.is_empty() {
                jump_to_msg(app, &mid);
            }
        }
        "jump" => {
            let mid = if !id.is_empty() {
                id.clone()
            } else {
                msg_id.clone()
            };
            if !ch_attr.is_empty() && app.current_key().as_deref() != Some(ch_attr.as_str()) {
                app.overlay = None;
                app.modal = None;
                app.thread_open = None;
                app.open_channel(&ch_attr);
            }
            if !mid.is_empty() {
                jump_to_msg(app, &mid);
            }
        }
        "msg-menu" => {
            let ch = if !ch_attr.is_empty() {
                ch_attr.clone()
            } else {
                key().unwrap_or_default()
            };
            if !id.is_empty() && !ch.is_empty() {
                if let Some(items) = message_menu_items(app, &ch, &id) {
                    let (mut x, mut y) = (120.0, 120.0);
                    if let Some(e) = el {
                        let r = e.get_bounding_client_rect();
                        x = (r.right() - 210.0).max(8.0);
                        y = r.bottom() + 4.0;
                    }
                    app.picker = None;
                    app.menu = Some(super::Menu { x, y, items });
                    refresh_layers(app);
                }
            }
        }
        "voice-join" => {
            let cid = if id.is_empty() {
                key().unwrap_or_default()
            } else {
                id.clone()
            };
            if app.state.channel(&cid).is_some() {
                app.overlay = None;
                app.modal = None;
                app.thread_open = None;
                app.open_channel(&cid);
                data::play_tone("join");
                data::call_js(
                    "ccCallJoin",
                    &[
                        JsValue::from_bool(app.voice.muted || app.voice.deaf),
                        JsValue::from_bool(app.voice.deaf),
                    ],
                );
                let cname = app
                    .state
                    .channel(&cid)
                    .and_then(|c| c.get("name"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("voice")
                    .to_string();
                app.toast(&format!("Joined voice: {cname}"), "🔊");
                refresh(app);
            }
        }
        "voice-view" => {
            if let Some(vc) = app.voice.channel.clone() {
                app.overlay = None;
                app.open_channel(&vc);
            }
        }
        "disconnect" => {
            app.voice.channel = None;
            app.voice.video = false;
            app.voice.screen = false;
            app.voice.live = false;
            app.voice.speaking = false;
            app.voice.hand = false;
            app.voice.pending.clear();
            app.voice.announce_mic = false;
            app.voice.joined_at = 0.0;
            data::call_js("ccCallLeave", &[]);
            data::play_tone("leave");
            app.toast("Disconnected from voice.", "📴");
            refresh(app);
        }
        "mute" => {
            app.voice.muted = !app.voice.muted;
            app.voice.announce_mic = false;
            if !app.voice.muted && app.voice.deaf {
                // Deafen keeps the microphone off until you undeafen.
                app.voice.deaf = false;
                data::call_js("ccCallDeaf", &[JsValue::from_bool(false)]);
            }
            data::call_js(
                "ccCallMute",
                &[JsValue::from_bool(app.voice.muted || app.voice.deaf)],
            );
            if app.voice.channel.is_none() || app.voice.muted {
                app.toast(
                    if app.voice.muted {
                        "Microphone muted."
                    } else {
                        "Microphone unmuted."
                    },
                    if app.voice.muted { "🔇" } else { "🎤" },
                );
            } else {
                // Turn the microphone on (or ask for it again). The result toast comes from the mic callback.
                app.voice.announce_mic = true;
                data::call_js(
                    "ccCallJoin",
                    &[JsValue::from_bool(false), JsValue::from_bool(false)],
                );
            }
            refresh(app);
        }
        "deafen" => {
            app.voice.deaf = !app.voice.deaf;
            app.voice.announce_mic = false;
            if app.voice.deaf {
                app.voice.muted = true;
                app.stop_voice_playback();
            } else {
                app.voice.muted = false;
            }
            data::call_js("ccCallDeaf", &[JsValue::from_bool(app.voice.deaf)]);
            data::call_js(
                "ccCallMute",
                &[JsValue::from_bool(app.voice.muted || app.voice.deaf)],
            );
            if !app.voice.muted && app.voice.channel.is_some() {
                data::call_js(
                    "ccCallJoin",
                    &[JsValue::from_bool(false), JsValue::from_bool(false)],
                );
            }
            app.toast(
                if app.voice.deaf {
                    "Deafened. You cannot hear or speak."
                } else {
                    "Undeafened."
                },
                if app.voice.deaf { "🔕" } else { "🔊" },
            );
            refresh(app);
        }
        "toggle-video" => {
            app.voice.video = !app.voice.video;
            app.toast(
                if app.voice.video {
                    "Camera on (demo)."
                } else {
                    "Camera off."
                },
                "📷",
            );
            refresh(app);
        }
        "toggle-screen" => {
            if app.voice.channel.is_none() {
                app.toast("Join a voice channel first.", "🖥️");
                return;
            }
            if app.voice.screen {
                app.voice.screen = false;
                if !app.voice.live {
                    data::call_js("ccCallScreen", &[JsValue::from_bool(false)]);
                }
                app.toast("Screen share stopped.", "🖥️");
                refresh(app);
            } else if app.voice.pending.is_empty() {
                app.voice.pending = "screen".into();
                data::call_js("ccCallScreen", &[JsValue::from_bool(true)]);
                refresh(app);
            }
        }
        "toggle-live" => {
            if app.voice.channel.is_none() {
                app.toast("Join a voice channel first.", "🔴");
                return;
            }
            if app.voice.live {
                app.voice.live = false;
                if !app.voice.screen {
                    data::call_js("ccCallScreen", &[JsValue::from_bool(false)]);
                }
                app.toast("Live stream ended.", "⏹️");
                refresh(app);
            } else if app.voice.pending.is_empty() {
                app.voice.pending = "live".into();
                data::call_js("ccCallScreen", &[JsValue::from_bool(true)]);
                refresh(app);
            }
        }
        "stage-hand" => {
            app.voice.hand = !app.voice.hand;
            if app.voice.hand {
                app.voice.speaking = false;
                app.toast("Hand raised. The host can invite you to speak.", "✋");
            } else {
                app.toast("Hand lowered.", "✋");
            }
            refresh(app);
        }
        "stage-audience" => {
            app.voice.speaking = !app.voice.speaking;
            app.voice.hand = false;
            if app.voice.speaking {
                app.toast("You are now a speaker on stage.", "🎙️");
            } else {
                app.toast("Moved back to the audience.", "👥");
            }
            refresh(app);
        }
        "soundboard" => {
            let snd = app
                .cur_server_ref()
                .and_then(|s| s.get("sounds"))
                .and_then(|v| v.as_array())
                .and_then(|a| a.first())
                .cloned();
            let kind = snd
                .as_ref()
                .and_then(|s| s.get("kind"))
                .and_then(|v| v.as_str())
                .unwrap_or("crab")
                .to_string();
            let name = snd
                .as_ref()
                .and_then(|s| s.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or("Crab")
                .to_string();
            data::play_tone(&kind);
            app.toast(&format!("Soundboard: {name}"), "🔊");
        }
        "play-sound" => {
            data::play_tone(if id.is_empty() { "crab" } else { &id });
        }
        "dm-call" | "dm-video" => {
            let other = id.trim_start_matches("dm:").to_string();
            if app.state.blocked.contains(&other) {
                app.toast("Unblock this user before calling.", "🚫");
                return;
            }
            let dkey = format!("dm:{other}");
            if app.voice.channel.as_deref() != Some(dkey.as_str()) {
                if app.voice.channel.is_some() || !app.voice.pending.is_empty() {
                    data::call_js("ccCallScreen", &[JsValue::from_bool(false)]);
                }
                app.voice.channel = Some(dkey);
                app.voice.joined_at = data::now_ms();
                app.voice.speaking = false;
                app.voice.muted = false;
                app.voice.deaf = false;
                app.voice.screen = false;
                app.voice.live = false;
                app.voice.pending.clear();
            }
            app.voice.video = action == "dm-video";
            app.overlay = None;
            data::play_tone("join");
            data::call_js(
                "ccCallJoin",
                &[
                    JsValue::from_bool(app.voice.muted || app.voice.deaf),
                    JsValue::from_bool(app.voice.deaf),
                ],
            );
            app.toast(
                if action == "dm-video" {
                    "Video call started."
                } else {
                    "Voice call started."
                },
                "📞",
            );
            refresh(app);
        }

        // ----- Profile & copy -----
        "profile" => {
            app.menu = None;
            app.picker = None;
            app.modal = None;
            app.profile_tab = "board".into();
            app.overlay = Some(Overlay::Profile(if id.is_empty() {
                "you".into()
            } else {
                id.clone()
            }));
            refresh_layers(app);
        }
        "me-popout" => {
            app.profile_tab = "board".into();
            app.overlay = Some(Overlay::Profile("you".into()));
            refresh_layers(app);
        }
        "copy-id" => {
            data::copy(if id == "you" { "you" } else { &id });
            app.toast("User ID copied.", "📋");
        }
        "copy-text" => {
            let txt = el.map(|e| attr(e, "data-text")).unwrap_or_default();
            data::copy(&txt);
            app.toast("Copied to clipboard.", "📋");
        }
        "copy-invite" => {
            let url = data::input_value("inviteUrl");
            data::copy(&url);
            app.toast("Invite link copied.", "📋");
        }
        "copy-msg-link" => {
            app.toast("Message link copied (demo).", "📋");
        }
        "open-dm" => {
            let other = id.trim_start_matches("dm:").to_string();
            if other.is_empty() || other == "you" {
                return;
            }
            if app.state.blocked.contains(&other) {
                app.toast("Unblock this user before messaging them.", "🚫");
                return;
            }
            app.overlay = None;
            app.modal = None;
            app.thread_open = None;
            app.open_channel(&format!("dm:{other}"));
        }
        "close-dm" => {
            let other = id.trim_start_matches("dm:").to_string();
            app.state.dms.retain(|d| d != &other);
            if app.active_channel.as_deref() == Some(format!("dm:{other}").as_str()) {
                app.open_home();
            } else {
                app.save();
                refresh(app);
            }
        }
        "new-dm" => {
            app.search_query.clear();
            open_modal(app, "new-dm", json!({}));
        }
        "new-dm-search" => {
            let q = data::input_value("newDmSearch").trim().to_lowercase();
            if q.is_empty() {
                return;
            }
            let hit = app.all_known_users().into_iter().find(|(id, u)| {
                u.get("username")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_lowercase() == q)
                    .unwrap_or(false)
                    || id.to_lowercase() == q
            });
            if let Some((uid, _)) = hit {
                app.modal = None;
                app.open_channel(&format!("dm:{uid}"));
            } else if app.online.connected {
                online::send(app, json!({"t":"user.find","username": q, "ref":"dm"}));
                app.toast("Looking for that username on the server…", "🔍");
            } else {
                app.toast("No user with that username.", "🔍");
            }
        }
        "quick-switch" => {
            open_modal(app, "quick-switch", json!({}));
        }

        // ----- Friends -----
        "friend-add" => {
            friend_add(app, &id);
        }
        "friend-remove" => {
            if app.online.connected && app.online.users.contains(&id) {
                online::send(app, json!({"t":"friend.remove","uid": id}));
            }
            app.state.friends.retain(|x| x != &id);
            app.state
                .pending
                .retain(|p| p.get("id").and_then(|v| v.as_str()) != Some(id.as_str()));
            app.save();
            app.toast(
                &format!("Removed {} from friends.", app.user_name(&id)),
                "👋",
            );
            refresh(app);
        }
        "friend-accept" => {
            if app.online.connected && app.online.users.contains(&id) {
                online::send(app, json!({"t":"friend.accept","uid": id}));
            } else {
                app.state
                    .pending
                    .retain(|p| p.get("id").and_then(|v| v.as_str()) != Some(id.as_str()));
                if !app.state.friends.contains(&id) {
                    app.state.friends.push(id.clone());
                }
                app.save();
                app.toast(
                    &format!("You are now friends with {}.", app.user_name(&id)),
                    "✅",
                );
                refresh(app);
            }
        }
        "friend-ignore" | "friend-cancel" => {
            if app.online.connected && app.online.users.contains(&id) {
                online::send(app, json!({"t":"friend.remove","uid": id}));
            } else {
                app.state
                    .pending
                    .retain(|p| p.get("id").and_then(|v| v.as_str()) != Some(id.as_str()));
                app.save();
                app.toast("Friend request removed.", "✅");
                refresh(app);
            }
        }
        "add-friend-submit" => {
            let q = data::input_value("addFriendInput").trim().to_string();
            if q.is_empty() {
                return;
            }
            let ql = q.to_lowercase();
            let existing = app.all_known_users().into_iter().find(|(id, u)| {
                id.to_lowercase() == ql
                    || u.get("username")
                        .and_then(|v| v.as_str())
                        .map(|s| s.to_lowercase() == ql)
                        .unwrap_or(false)
            });
            if let Some((uid, _)) = existing {
                friend_add(app, &uid);
                set_input_value("addFriendInput", "");
            } else if app.online.connected {
                online::send(app, json!({"t":"friend.request","username": q}));
                set_input_value("addFriendInput", "");
            } else {
                // Offline demo: create a friendly local user so the flow can be tried.
                let uname = ql
                    .chars()
                    .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '.')
                    .collect::<String>();
                if uname.len() < 2 {
                    app.toast("That username is too short.", "⚠️");
                    return;
                }
                // Block the old demo account names, also with trailing dots or underscores (for example "alex." or "sam_").
                if super::state::is_removed_user(uname.trim_end_matches(['.', '_'])) {
                    app.toast("That username is not available.", "🔍");
                    return;
                }
                let uid = uname.clone();
                if !app.users.contains_key(&uid) {
                    let display = format!(
                        "{}{}",
                        uname.chars().next().unwrap().to_uppercase(),
                        uname.chars().skip(1).collect::<String>()
                    );
                    let user = json!({"name": display, "username": uname, "avatar": "🙂", "color": "#8b5cf6", "status": "online", "device": "desktop", "bio": "New friend on ChudCord Classic.", "badges": [], "since": "2026-01-01"});
                    app.users.insert(uid.clone(), user.clone());
                    // Save the local person so the name, avatar and status survive a reload.
                    if !app
                        .state
                        .extra
                        .get("localUsers")
                        .map(|v| v.is_object())
                        .unwrap_or(false)
                    {
                        app.state.extra.insert("localUsers".into(), json!({}));
                    }
                    if let Some(map) = app
                        .state
                        .extra
                        .get_mut("localUsers")
                        .and_then(|v| v.as_object_mut())
                    {
                        map.insert(uid.clone(), user);
                    }
                }
                app.state.pending.push(json!({"id": uid, "dir": "out"}));
                app.save();
                app.toast(
                    &format!("Friend request sent to {}.", app.user_name(&uid)),
                    "📮",
                );
                refresh(app);
            }
        }
        "block" => {
            if id != "you" && !id.is_empty() {
                if !app.state.blocked.contains(&id) {
                    app.state.blocked.push(id.clone());
                }
                app.state.friends.retain(|x| x != &id);
                app.state
                    .pending
                    .retain(|p| p.get("id").and_then(|v| v.as_str()) != Some(id.as_str()));
                app.save();
                app.toast(&format!("Blocked {}.", app.user_name(&id)), "🚫");
                refresh(app);
            }
        }
        "unblock" => {
            app.state.blocked.retain(|x| x != &id);
            app.save();
            app.toast(&format!("Unblocked {}.", app.user_name(&id)), "✅");
            refresh(app);
        }
        "edit-note" => open_modal(app, "edit-note", json!({"id": id})),
        "save-note" => {
            let uid = data::input_value("m-id");
            let note = data::input_value("m-note").trim().to_string();
            if note.is_empty() {
                app.state.notes.remove(&uid);
            } else {
                app.state.notes.insert(uid, json!(note));
            }
            app.modal = None;
            app.save();
            refresh(app);
        }

        // ----- Overlays: main navigation -----
        "settings" => {
            app.settings_section = "account".into();
            app.modal = None;
            app.picker = None;
            app.overlay = Some(Overlay::Settings);
            refresh(app);
        }
        "shop" => {
            app.modal = None;
            app.overlay = Some(Overlay::Shop);
            refresh(app);
        }
        "discover" => {
            app.modal = None;
            app.overlay = Some(Overlay::Discover);
            refresh(app);
        }
        "quests" => {
            app.modal = None;
            app.quests_tab = "all".into();
            app.overlay = Some(Overlay::Quests);
            refresh(app);
        }
        "nitro" => {
            app.modal = None;
            app.nitro_tab = "home".into();
            app.overlay = Some(Overlay::Nitro);
            refresh(app);
        }
        "news" => {
            app.modal = None;
            app.overlay = Some(Overlay::News);
            data::storage_set(
                "chudcord-news-seen-v1",
                data::value("APP_VERSION").as_str().unwrap_or("2.8"),
            );
            refresh(app);
        }
        "studio" => {
            app.modal = None;
            app.studio_pick = None;
            app.studio_pick_snap = None;
            app.studio_nitro = false;
            app.studio_nitro_snap = None;
            app.studio_tab = "profile".into();
            if !matches!(
                app.studio_badge.as_str(),
                "account-age" | "streaming" | "game-variety" | "nitro" | "booster"
            ) {
                app.studio_badge = "account-age".into();
            }
            app.overlay = Some(Overlay::Studio);
            refresh(app);
        }
        "online" => {
            open_modal(app, "online", json!({}));
        }
        "online-tab" => {
            app.online.login_tab = id;
            app.online.error.clear();
            open_modal(app, "online", json!({}));
        }
        "online-submit" => {
            online::submit_account(app);
            refresh_layers(app);
        }
        "online-logout" => {
            app.overlay = None;
            app.modal = None;
            online::logout(app);
        }
        "online-reconnect" => {
            app.modal = None;
            online::connect(app);
        }
        "message-requests" => {
            app.toast(
                "Message requests are empty. Nobody new has messaged you.",
                "📨",
            );
        }
        "close-layer" => close_overlay(app),
        "close-modal" => {
            app.modal = None;
            refresh_layers(app);
        }
        "confirm-run" => {
            let act_name = app
                .modal
                .as_ref()
                .and_then(|m| m.data.get("act"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let cid = app
                .modal
                .as_ref()
                .and_then(|m| m.data.get("id"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            app.modal = None;
            run_confirmed(app, &act_name, &cid);
        }
        "close-thread" => {
            app.thread_open = None;
            refresh(app);
        }

        // ----- Settings -----
        "set-tab" => {
            if id != "voice" {
                stop_mic(app);
            }
            app.settings_section = id;
            refresh_layers(app);
        }
        "toggle-setting" => {
            let path = attr(el.unwrap(), "data-path");
            let parts: Vec<&str> = path.split('.').collect();
            let cur = app.state.cfg(&parts).as_bool().unwrap_or(false);
            app.state.set_cfg(&parts, json!(!cur));
            if parts.first() == Some(&"appearance") {
                app.apply_theme();
            }
            if parts.first() == Some(&"profile") {
                online::push_profile(app);
            }
            app.save();
            refresh(app);
        }
        "toggle-plugin" => {
            let cur = app.state.plugin_on(&id);
            let path = vec!["plugins", id.as_str()];
            app.state.set_cfg(&path, json!(!cur));
            app.save();
            refresh(app);
        }
        "set-theme" => {
            let themes = data::value("THEMES");
            if let Some(t) = themes.get(&id) {
                app.state.set_cfg(&["appearance", "theme"], json!(id));
                if let Some(acc) = t.get("accent").and_then(|v| v.as_str()) {
                    app.state.set_cfg(&["appearance", "accent"], json!(acc));
                }
                app.apply_theme();
                app.save();
                refresh(app);
            }
        }
        "set-accent" => {
            if is_hex(&id) {
                app.state.set_cfg(&["appearance", "accent"], json!(id));
                app.apply_theme();
                app.save();
                refresh(app);
            }
        }
        "set-density" => {
            app.state.set_cfg(&["appearance", "density"], json!(id));
            app.apply_theme();
            app.save();
            refresh(app);
        }
        "set-gap" => {
            if let Ok(v) = id.parse::<i64>() {
                app.state.set_cfg(&["appearance", "groupGap"], json!(v));
                app.apply_theme();
                app.save();
                refresh(app);
            }
        }
        "set-status" => {
            app.state.set_cfg(&["profile", "status"], json!(id));
            online::push_profile(app);
            app.save();
            refresh(app);
        }
        "set-spoilers" => {
            app.state.set_cfg(&["chat", "spoilers"], json!(id));
            app.apply_theme();
            app.save();
            refresh(app);
        }
        "apply-quickcss" => {
            let css = data::input_value("quickCssInput")
                .chars()
                .take(20000)
                .collect::<String>();
            app.state.set_cfg(&["quickCss"], json!(css));
            app.apply_theme();
            app.save();
            app.toast("QuickCSS applied.", "🎨");
            refresh_layers(app);
        }
        "clear-quickcss" => {
            app.state.set_cfg(&["quickCss"], json!(""));
            app.apply_theme();
            app.save();
            refresh(app);
        }
        "backup-export" => {
            // Same wrapper the old single-file app used, so its backups and ours are interchangeable.
            let exported = json!({
                "app": "rustcord-web",
                "version": 2,
                "exportedAt": String::from(js_sys::Date::new_0().to_iso_string()),
                "state": app.state,
            });
            if let Ok(text) = serde_json::to_string_pretty(&exported) {
                data::download("chudcord-classic-backup.json", &text);
                app.toast("Backup downloaded.", "💾");
            }
        }
        "backup-import" => {
            open_file_picker("backup", "backupInput", 5_000_000, "text");
        }
        "reset-settings" => {
            open_modal(
                app,
                "confirm",
                json!({"title":"Reset Settings","body":"Restore the default appearance, chat, plugin and notification settings? Servers, messages and your profile stay.","act":"reset-settings","id":""}),
            );
        }
        "test-sound" => data::play_tone("ding"),
        "pick-avatar" => open_file_picker("avatar", "avatarInput", 290_000, "data"),
        "pick-banner" => open_file_picker("banner", "bannerInput", 2_000_000, "data"),
        "remove-avatar" => {
            app.state.set_cfg(&["profile", "avatarImg"], json!(""));
            online::push_profile(app);
            app.save();
            app.toast("Avatar image removed.", "🖼️");
            refresh(app);
        }
        "remove-banner" => {
            app.state.set_cfg(&["profile", "bannerImg"], json!(""));
            online::push_profile(app);
            app.save();
            app.toast("Banner image removed.", "🖼️");
            refresh(app);
        }

        // ----- Profile Studio -----
        "studio-wtab" => {
            app.studio_wtab = id.clone();
            refresh_layers(app);
        }
        "studio-preview-nitro" => {
            if !app.studio_nitro {
                let snap = app.state.config["profile"].clone();
                if snap.is_object() {
                    app.studio_nitro_snap = Some(snap);
                }
                app.studio_nitro = true;
            }
            app.studio_pick = None;
            app.studio_pick_snap = None;
            refresh_layers(app);
        }
        "studio-exit-nitro" => stp_exit_nitro(app, false),
        "studio-get-nitro" => stp_exit_nitro(app, true),
        "studio-surprise" => {
            st_surprise(app);
            refresh(app);
        }
        "studio-pick" => {
            if app.studio_pick.is_none() {
                let snap = json!({"profile": app.state.config["profile"].clone(), "studio": pages::studio_data(app)});
                app.studio_pick_snap = Some(snap);
            }
            app.studio_pick = Some(id.clone());
            refresh_layers(app);
        }
        "studio-pick-cancel" => stp_cancel(app),
        "studio-pick-apply" => {
            let title = match app.studio_pick.as_deref().unwrap_or("") {
                "name" => "Display name style saved.",
                "theme" => "Profile theme saved.",
                "effect" => "Profile effect saved.",
                "frame" => "Profile frame saved.",
                "deco" => "Avatar decoration saved.",
                "nameplate" => "Nameplate saved.",
                "games" => "Game collection saved.",
                "badges" => "Badges saved.",
                "connections" => "Connections saved.",
                _ => "Profile saved.",
            };
            app.studio_pick = None;
            app.studio_pick_snap = None;
            online::push_profile(app);
            app.save();
            app.toast(title, "✨");
            refresh_layers(app);
        }
        "studio-pick-surprise" => stp_surprise(app),
        "stp-pick" => stp_pick(app, &id),
        "studio-tab" => {
            if el
                .map(|e| e.get_attribute("data-close").is_some())
                .unwrap_or(false)
            {
                app.overlay = Some(Overlay::Studio);
                app.studio_pick = None;
                app.studio_pick_snap = None;
                app.studio_nitro = false;
                app.studio_nitro_snap = None;
            }
            app.studio_tab = id.clone();
            if id == "cosmetics"
                && !matches!(
                    app.studio_badge.as_str(),
                    "deco" | "nameplate" | "frame" | "profileEffect" | "namestyle"
                )
            {
                app.studio_badge = "deco".into();
            }
            refresh_layers(app);
        }
        "studio-badge-family" => {
            app.studio_badge = id;
            refresh_layers(app);
        }
        "studio-cos-kind" => {
            app.studio_badge = id;
            refresh_layers(app);
        }
        "studio-done" => {
            if app.studio_nitro {
                if let Some(snap) = app.studio_nitro_snap.take() {
                    if snap.is_object() {
                        app.state.set_cfg(&["profile"], snap);
                    }
                }
                app.studio_nitro = false;
            }
            app.studio_pick = None;
            app.studio_pick_snap = None;
            online::push_profile(app);
            app.overlay = None;
            app.modal = None;
            app.save();
            app.toast("Profile saved.", "✨");
            refresh(app);
        }
        "toggle-badge" => {
            let mut badges = app.my_badges();
            if let Some(pos) = badges.iter().position(|b| b == &id) {
                badges.remove(pos);
            } else if badges.len() >= 8 {
                app.toast("You can show up to 8 badges.", "⚠️");
                return;
            } else if data::has_key("BADGES", &id) {
                badges.push(id.clone());
            }
            app.state.set_cfg(&["profile", "badges"], json!(badges));
            online::push_profile(app);
            app.save();
            refresh_layers(app);
        }
        "badge-cat" => {
            app.badges_cat = id;
            refresh_layers(app);
        }
        "badge-search" => {
            app.badges_query = data::input_value("badgeSearch").trim().to_string();
            refresh_layers(app);
        }
        "set-namefont" => {
            app.state.set_cfg(&["profile", "nameFont"], json!(id));
            online::push_profile(app);
            app.save();
            refresh(app);
        }
        "set-nameeffect" => {
            app.state.set_cfg(&["profile", "nameEffect"], json!(id));
            online::push_profile(app);
            app.save();
            refresh(app);
        }
        "equip-cosmetic" => {
            let cfg_key = match typ.as_str() {
                "deco" => "decoration",
                "nameplate" => "nameplate",
                "frame" => "frame",
                "profileEffect" => "profileEffect",
                _ => return,
            };
            app.state.set_cfg(&["profile", cfg_key], json!(id));
            online::push_profile(app);
            app.save();
            let pretty = if id == "none" {
                format!("Unequipped {}.", typ)
            } else {
                format!("Equipped {}: {}", typ, id)
            };
            app.toast(&pretty, "✨");
            refresh(app);
        }
        "shop-tab" => {
            app.shop_tab = id;
            app.shop_page = 0;
            if app.overlay != Some(Overlay::Shop) {
                app.overlay = Some(Overlay::Shop);
            }
            refresh(app);
        }
        "shop-type" => {
            app.shop_type = id;
            app.shop_tab = "browse".into();
            app.shop_page = 0;
            refresh_layers(app);
        }
        "shop-search" => {
            app.shop_query = data::input_value("shopSearch").trim().to_string();
            app.shop_page = 0;
            app.shop_tab = "browse".into();
            refresh_layers(app);
        }
        "shop-page" => {
            app.shop_page = id.parse().unwrap_or(0);
            refresh_layers(app);
        }
        "shop-wish" => {
            let keyw = format!("{typ}:{id}");
            let mut wish: Vec<String> = app
                .state
                .extra
                .get("wishlist")
                .and_then(|v| v.as_array())
                .map(|a| {
                    a.iter()
                        .filter_map(|x| x.as_str().map(String::from))
                        .collect()
                })
                .unwrap_or_default();
            if let Some(pos) = wish.iter().position(|w| w == &keyw) {
                wish.remove(pos);
                app.toast("Removed from wishlist.", "☆");
            } else {
                wish.push(keyw);
                app.toast("Saved to wishlist.", "★");
            }
            app.state.extra.insert("wishlist".into(), json!(wish));
            app.save();
            refresh_layers(app);
        }
        "shop-game" => {
            app.shop_tab = "browse".into();
            app.shop_type = String::new();
            app.shop_query.clear();
            app.shop_page = 0;
            app.toast(
                &format!("{id} shop promo is demo only. Browse and equip any item for free."),
                "🎮",
            );
            refresh_layers(app);
        }
        "studio-add-game" => {
            let v = data::input_value("studioGameInput")
                .trim()
                .chars()
                .take(40)
                .collect::<String>();
            if !v.is_empty() {
                let mut st = pages::studio_data(app);
                let mut games: Vec<String> = st
                    .get("games")
                    .and_then(|g| g.as_array())
                    .map(|a| {
                        a.iter()
                            .filter_map(|x| x.as_str().map(String::from))
                            .collect()
                    })
                    .unwrap_or_default();
                if !games.iter().any(|g| g.eq_ignore_ascii_case(&v)) {
                    games.push(v);
                }
                st["games"] = json!(games);
                save_studio(app, &st);
                refresh_layers(app);
            }
        }
        "studio-remove-game" => {
            let idx: usize = id.parse().unwrap_or(9999);
            let mut st = pages::studio_data(app);
            let mut games: Vec<String> = st
                .get("games")
                .and_then(|g| g.as_array())
                .map(|a| {
                    a.iter()
                        .filter_map(|x| x.as_str().map(String::from))
                        .collect()
                })
                .unwrap_or_default();
            if idx < games.len() {
                games.remove(idx);
                st["games"] = json!(games);
                save_studio(app, &st);
                refresh_layers(app);
            }
        }
        "studio-add-wish" => {
            let v = data::input_value("studioWishInput")
                .trim()
                .chars()
                .take(60)
                .collect::<String>();
            if !v.is_empty() {
                let mut st = pages::studio_data(app);
                let mut w: Vec<String> = st
                    .get("wishlist")
                    .and_then(|g| g.as_array())
                    .map(|a| {
                        a.iter()
                            .filter_map(|x| x.as_str().map(String::from))
                            .collect()
                    })
                    .unwrap_or_default();
                if !w.iter().any(|x| x.eq_ignore_ascii_case(&v)) {
                    w.push(v);
                }
                st["wishlist"] = json!(w);
                save_studio(app, &st);
                refresh_layers(app);
            }
        }
        "studio-remove-wish" => {
            let idx: usize = id.parse().unwrap_or(9999);
            let mut st = pages::studio_data(app);
            let mut w: Vec<String> = st
                .get("wishlist")
                .and_then(|g| g.as_array())
                .map(|a| {
                    a.iter()
                        .filter_map(|x| x.as_str().map(String::from))
                        .collect()
                })
                .unwrap_or_default();
            if idx < w.len() {
                w.remove(idx);
                st["wishlist"] = json!(w);
                save_studio(app, &st);
                refresh_layers(app);
            }
        }
        "studio-suggest-wish" => {
            let idx: usize = id.parse().unwrap_or(9999);
            let mut st = pages::studio_data(app);
            let sug: Vec<String> = st
                .get("wishlistSuggested")
                .and_then(|g| g.as_array())
                .map(|a| {
                    a.iter()
                        .filter_map(|x| x.as_str().map(String::from))
                        .collect()
                })
                .unwrap_or_default();
            if let Some(item) = sug.get(idx) {
                let mut w: Vec<String> = st
                    .get("wishlist")
                    .and_then(|g| g.as_array())
                    .map(|a| {
                        a.iter()
                            .filter_map(|x| x.as_str().map(String::from))
                            .collect()
                    })
                    .unwrap_or_default();
                if !w.contains(item) {
                    w.push(item.clone());
                }
                st["wishlist"] = json!(w);
                save_studio(app, &st);
                refresh_layers(app);
            }
        }
        "studio-add-conn" => {
            let service = data::input_value("studioConnService")
                .trim()
                .chars()
                .take(30)
                .collect::<String>();
            let handle = data::input_value("studioConnHandle")
                .trim()
                .chars()
                .take(80)
                .collect::<String>();
            if service.is_empty() || handle.is_empty() {
                app.toast("Enter a service and a handle.", "⚠️");
                return;
            }
            let mut st = pages::studio_data(app);
            let mut list: Vec<Value> = st
                .get("extraConns")
                .and_then(|g| g.as_array())
                .cloned()
                .unwrap_or_default();
            list.push(json!({"service": service, "handle": handle, "meta": ""}));
            st["extraConns"] = json!(list);
            save_studio(app, &st);
            refresh_layers(app);
        }
        "studio-remove-conn" => {
            let mut parts = id.splitn(2, '|');
            let which = parts.next().unwrap_or("connections").to_string();
            let handle = parts.next().unwrap_or("").to_string();
            let mut st = pages::studio_data(app);
            if let Some(list) = st.get(&which).and_then(|g| g.as_array()).cloned() {
                let filtered: Vec<Value> = list
                    .into_iter()
                    .filter(|c| c.get("handle").and_then(|v| v.as_str()) != Some(handle.as_str()))
                    .collect();
                st[which.as_str()] = json!(filtered);
                save_studio(app, &st);
                refresh_layers(app);
            }
        }

        // ----- Discover -----
        "discover-tab" => {
            app.discover_tab = id;
            refresh_layers(app);
        }
        "discover-search" => {
            app.discover_query = data::input_value("discoverSearch").trim().to_string();
            refresh_layers(app);
        }
        "discover-join" => {
            let cat = el.map(|e| attr(e, "data-cat")).unwrap_or_default();
            let emoji = emoji_attr.clone();
            let sid = id.clone();
            if app.state.server(&sid).is_some() {
                app.overlay = None;
                app.open_server(&sid);
                return;
            }
            let desc = pages::discover_description(&cat, &name_attr);
            create_discover_server(app, &sid, &name_attr, &emoji, &desc);
            app.overlay = None;
            app.open_server(&sid);
            data::play_tone("join");
            app.toast(&format!("Joined {}. Welcome!", name_attr), "🎉");
        }
        "launch-app" => {
            if app.voice.channel.is_none() {
                app.toast("Join a voice channel first, then launch an activity.", "🎮");
            } else {
                app.toast(
                    &format!("Launched {name_attr} in your voice channel (demo activity)."),
                    &emoji_attr,
                );
                app.voice.live = true;
            }
            refresh(app);
        }
        "guide" => {
            open_modal(app, "server-guide", json!({}));
        }

        // ----- Shop wins, Quests -----
        "quest-accept" => {
            let mut q = app
                .state
                .extra
                .get("quests")
                .cloned()
                .unwrap_or(json!({"orbs": 430, "accepted": [], "done": []}));
            if let Some(arr) = q.get_mut("accepted").and_then(|v| v.as_array_mut()) {
                if !arr.iter().any(|x| x.as_str() == Some(id.as_str())) {
                    arr.push(json!(id));
                }
            }
            app.state.extra.insert("quests".into(), q);
            app.save();
            app.toast("Quest accepted. Complete it to claim Orbs.", "⭐");
            refresh_layers(app);
        }
        "quest-complete" => {
            let mut q = app
                .state
                .extra
                .get("quests")
                .cloned()
                .unwrap_or(json!({"orbs": 430, "accepted": [], "done": []}));
            let accepted = q
                .get("accepted")
                .and_then(|v| v.as_array())
                .map(|a| a.iter().any(|x| x.as_str() == Some(id.as_str())))
                .unwrap_or(false);
            let done = q
                .get("done")
                .and_then(|v| v.as_array())
                .map(|a| a.iter().any(|x| x.as_str() == Some(id.as_str())))
                .unwrap_or(false);
            if !accepted || done {
                return;
            }
            let orbs = pages::quest_reward(&id);
            let cur = q.get("orbs").and_then(|v| v.as_i64()).unwrap_or(0);
            q["orbs"] = json!(cur + orbs);
            if let Some(arr) = q.get_mut("done").and_then(|v| v.as_array_mut()) {
                arr.push(json!(id));
            }
            app.state.extra.insert("quests".into(), q);
            app.save();
            data::play_tone("fanfare");
            app.toast(&format!("Quest complete! +{orbs} Orbs"), "🔮");
            refresh_layers(app);
        }
        "help" => {
            app.toast("ChudCord Classic is a fan-made demo. Nitro, Quests, Events and Boosts show real features here; nothing costs money.", "❓");
        }
        "nitro-tab" => {
            app.nitro_tab = match id.as_str() {
                "new" | "best" | "plans" | "compare" => id.clone(),
                _ => "home".into(),
            };
            refresh_layers(app);
        }
        "nitro-bill" => {
            app.nitro_yearly = id == "yearly";
            refresh_layers(app);
        }
        "nitro-gift" => {
            let months = pages::gift_tier(&id).0;
            open_modal(app, "nitro-gift", json!({"months": months}));
        }
        "gift-pick" => {
            if app
                .modal
                .as_ref()
                .map(|m| m.kind != "nitro-gift")
                .unwrap_or(true)
            {
                return;
            }
            let note = data::input_value("giftMsg");
            let to = data::select_value("giftTo");
            let top = hub_scroll_top();
            if let Some(m) = app.modal.as_mut() {
                m.data["months"] = json!(pages::gift_tier(&id).0);
                if !to.is_empty() {
                    m.data["to"] = json!(to);
                }
                m.data["note"] = json!(note);
            }
            refresh_layers(app);
            set_hub_scroll(top);
        }
        "gift-send" => {
            let months = app
                .modal
                .as_ref()
                .and_then(|m| m.data.get("months"))
                .and_then(|v| v.as_str())
                .unwrap_or("1")
                .to_string();
            let months = pages::gift_tier(&months).0;
            let to = data::select_value("giftTo");
            if to.is_empty() || !app.state.friends.contains(&to) {
                app.toast("Pick a friend to send your gift.", "🎁");
                return;
            }
            let to_name = app.user_name(&to);
            let note = data::input_value("giftMsg")
                .trim()
                .chars()
                .take(120)
                .collect::<String>();
            let mut st = pages::studio_data(app);
            let sent = st.get("giftingSent").and_then(|v| v.as_u64()).unwrap_or(0) + 1;
            st["giftingSent"] = json!(sent);
            if !st.get("gifts").map(|v| v.is_array()).unwrap_or(false) {
                st["gifts"] = json!([]);
            }
            if let Some(arr) = st.get_mut("gifts").and_then(|v| v.as_array_mut()) {
                arr.push(json!({"to": to, "toName": to_name, "months": months, "note": note, "at": data::now_ms()}));
                let len = arr.len();
                if len > 30 {
                    arr.drain(0..len - 30);
                }
            }
            let top = hub_scroll_top();
            app.modal = None;
            stp_save_games(app, st);
            app.toast(
                &format!(
                    "Nitro gift sent to {}! (Demo only — no payment was made.)",
                    to_name
                ),
                "🎁",
            );
            refresh_layers(app);
            set_hub_scroll(top);
        }
        "redeem-code" => {
            let code = data::input_value("giftCode").trim().to_string();
            if code.is_empty() {
                app.toast("Enter a gift code first.", "🎁");
            } else {
                app.toast("That gift code is not valid in this demo.", "🎁");
            }
        }
        "quest-tab" => {
            app.quests_tab = if id == "claimed" {
                "claimed".into()
            } else {
                "all".into()
            };
            refresh_layers(app);
        }
        "events-tab" => {
            app.events_tab = if id == "live" {
                "live".into()
            } else {
                "all".into()
            };
            refresh_layers(app);
        }
        "toast" => {
            let icon = el
                .map(|e| attr(e, "data-icon"))
                .unwrap_or_else(|| "✨".into());
            if !msg_id.is_empty() {
                app.toast(&msg_id, &icon);
            }
        }

        // ----- Events -----
        "events" => {
            app.modal = None;
            if app.active_server.is_none() {
                app.toast("Open a server to see its events.", "📅");
                return;
            }
            app.events_tab = "all".into();
            app.overlay = Some(Overlay::Events);
            refresh(app);
        }
        "new-event" => {
            open_modal(app, "new-event", json!({}));
        }
        "create-event" => {
            let sid = app.active_server.clone().unwrap_or_default();
            let title = data::input_value("m-name")
                .trim()
                .chars()
                .take(100)
                .collect::<String>();
            if title.is_empty() || sid.is_empty() {
                app.toast("Event title is required.", "⚠️");
                return;
            }
            let start = js_sys::Date::parse(&data::input_value("m-start")).max(0.0);
            let end_raw = js_sys::Date::parse(&data::input_value("m-end")).max(0.0);
            let start = if start == 0.0 {
                data::now_ms() + 86_400_000.0
            } else {
                start
            };
            let end = if end_raw > start {
                end_raw
            } else {
                start + 3_600_000.0
            };
            let desc = data::input_value("m-desc")
                .trim()
                .chars()
                .take(400)
                .collect::<String>();
            let loc_id = data::select_value("m-loc");
            let ext = data::input_value("m-extloc")
                .trim()
                .chars()
                .take(200)
                .collect::<String>();
            let loc = if !loc_id.is_empty() {
                app.state
                    .channel(&loc_id)
                    .and_then(|c| c.get("name"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("Voice")
                    .to_string()
            } else if !ext.is_empty() {
                ext
            } else {
                "External".into()
            };
            let ev = json!({"id": data::uid(), "serverId": sid, "title": title, "desc": desc, "start": start, "end": end, "loc": loc, "locId": loc_id, "attendees": ["you"], "live": false, "createdBy": "you"});
            app.state.events.push(ev);
            app.state.save();
            app.modal = None;
            app.toast("Event created.", "📅");
            refresh(app);
        }
        "event-rsvp" => {
            if let Some(ev) = app
                .state
                .events
                .iter_mut()
                .find(|e| e.get("id").and_then(|v| v.as_str()) == Some(id.as_str()))
            {
                let arr = ev.get_mut("attendees").and_then(|v| v.as_array_mut());
                if let Some(arr) = arr {
                    if let Some(pos) = arr.iter().position(|x| x.as_str() == Some("you")) {
                        arr.remove(pos);
                    } else {
                        arr.push(json!("you"));
                    }
                }
            }
            app.state.save();
            refresh_layers(app);
        }
        "event-live" => {
            let mut loc_id = String::new();
            let mut title = String::new();
            let mut go_live = false;
            if let Some(ev) = app
                .state
                .events
                .iter_mut()
                .find(|e| e.get("id").and_then(|v| v.as_str()) == Some(id.as_str()))
            {
                let cur = ev.get("live").and_then(|v| v.as_bool()).unwrap_or(false);
                ev["live"] = json!(!cur);
                go_live = !cur;
                loc_id = ev
                    .get("locId")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                title = ev
                    .get("title")
                    .and_then(|v| v.as_str())
                    .unwrap_or("Event")
                    .to_string();
            }
            app.state.save();
            if go_live {
                data::play_tone("fanfare");
                if !loc_id.is_empty() {
                    app.overlay = None;
                    app.open_channel(&loc_id);
                } else {
                    refresh(app);
                }
                app.toast(&format!("{title} is live now!"), "🔴");
            } else {
                app.toast("Event is no longer live.", "⏹️");
                refresh(app);
            }
        }
        "event-join" => {
            let loc_id = app
                .state
                .events
                .iter()
                .find(|e| e.get("id").and_then(|v| v.as_str()) == Some(id.as_str()))
                .and_then(|e| e.get("locId"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if !loc_id.is_empty() && app.state.channel(&loc_id).is_some() {
                app.overlay = None;
                app.open_channel(&loc_id);
                app.voice.live = true;
                data::play_tone("join");
                app.toast("Joined the event voice channel (demo).", "🔊");
                refresh(app);
            } else {
                app.toast("This event has no voice channel.", "📅");
            }
        }
        "event-delete" => {
            app.state
                .events
                .retain(|e| e.get("id").and_then(|v| v.as_str()) != Some(id.as_str()));
            app.state.save();
            app.toast("Event deleted.", "🗑️");
            refresh(app);
        }

        // ----- Boosts -----
        "boost" => {
            if app.active_server.is_none() {
                app.toast("Open a server to manage its boosts.", "💎");
                return;
            }
            app.modal = None;
            app.overlay = Some(Overlay::Boost);
            refresh(app);
        }
        "boost-use" => {
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            let avail = boost_avail(app, &sid);
            if avail == 0 {
                app.toast("No boosts available. Reset boosts to try again.", "💎");
                return;
            }
            let before = app
                .state
                .server(&sid)
                .and_then(|s| s.get("boosts"))
                .and_then(|v| v.as_u64())
                .unwrap_or(0);
            let after = before + 1;
            let before_lvl = boost_level(before);
            let after_lvl = boost_level(after);
            if let Some(srv) = app.state.server_mut(&sid) {
                srv["boosts"] = json!(after);
                if !srv.get("boostLog").map(|v| v.is_array()).unwrap_or(false) {
                    srv["boostLog"] = json!([]);
                }
                let text = if after_lvl > before_lvl {
                    format!("Boost applied — Level {after_lvl} reached!")
                } else {
                    format!("Boost applied ({} total).", after)
                };
                if let Some(log) = srv.get_mut("boostLog").and_then(|v| v.as_array_mut()) {
                    log.push(json!({"kind": if after_lvl > before_lvl { "level" } else { "boost" }, "level": after_lvl.max(1), "text": text, "at": data::now_ms()}));
                }
            }
            set_boost_avail(app, &sid, avail - 1);
            online::push_server(app, &sid);
            app.save();
            data::play_tone("fanfare");
            app.toast(
                &format!(
                    "Server boosted! Level {after_lvl} · {after} boost{}.",
                    if after == 1 { "" } else { "s" }
                ),
                "💎",
            );
            refresh(app);
        }
        "perk-open" => {
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            let Some((pid, name, need, _, _, _)) =
                pages::BOOST_PERKS.iter().find(|p| p.0 == id.as_str())
            else {
                return;
            };
            let (name, need) = (*name, *need);
            let tab = if *pid == "role-styles" {
                "roles"
            } else {
                "tag"
            };
            let boosts = app
                .state
                .server(&sid)
                .and_then(|s| s.get("boosts"))
                .and_then(|v| v.as_u64())
                .unwrap_or(0);
            if boosts < need {
                let left = need - boosts;
                app.toast(
                    &format!(
                        "{name} needs {need} Boosts. {left} more Boost{} to go.",
                        if left == 1 { "" } else { "s" }
                    ),
                    "💎",
                );
                return;
            }
            app.server_settings_tab = tab.into();
            app.overlay = Some(Overlay::ServerSettings);
            app.modal = None;
            refresh(app);
        }
        "boost-reset" => {
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if let Some(srv) = app.state.server_mut(&sid) {
                srv["boosts"] = json!(0);
                srv["boostLog"] = json!([]);
            }
            set_boost_avail(app, &sid, 2);
            online::push_server(app, &sid);
            app.save();
            app.toast("Boosts reset to 0. 2 boosts available.", "💎");
            refresh(app);
        }

        // ----- Invites & server menu -----
        "invite" => {
            let sid = if id.is_empty() {
                app.active_server.clone().unwrap_or_default()
            } else {
                id.clone()
            };
            if sid.is_empty() {
                return;
            }
            mark_guide_invited(app, &sid);
            app.overlay = Some(Overlay::Invite(sid));
            app.modal = None;
            refresh_layers(app);
        }
        "invite-reset" => {
            let sid = if id.is_empty() {
                app.active_server.clone().unwrap_or_default()
            } else {
                id.clone()
            };
            let code = format!(
                "{:x}",
                (data::now_ms() as u64) ^ ((js_sys::Math::random() * 1e9) as u64)
            )
            .chars()
            .take(8)
            .collect::<String>();
            if let Some(srv) = app.state.server_mut(&sid) {
                srv["invite"] = json!(code);
            }
            if app.online.connected && app.online.remote_servers.contains(&sid) {
                online::send(app, json!({"t":"invite.reset","sid": sid}));
            }
            app.save();
            app.toast("Invite code reset.", "🔗");
            refresh(app);
        }
        "server-menu" => {
            if let Some(sid) = app.active_server.clone() {
                let items = server_menu_items(&sid);
                app.menu = Some(super::Menu {
                    x: 84.0,
                    y: 80.0,
                    items,
                });
                refresh_layers(app);
            }
        }
        "channel-menu" => {
            if let Some(items) = channel_menu_items(app, &id) {
                app.menu = Some(super::Menu {
                    x: 250.0,
                    y: 180.0,
                    items,
                });
                refresh_layers(app);
            }
        }
        "pin-channel-toggle" => {
            if id.is_empty() {
                return;
            }
            if let Some(pos) = app.state.pinned_ch.iter().position(|x| x == &id) {
                app.state.pinned_ch.remove(pos);
                app.toast("Unpinned.", "📌");
            } else {
                app.state.pinned_ch.insert(0, id.clone());
                app.toast("Pinned to the top.", "📌");
            }
            app.save();
            refresh(app);
        }
        "toggle-mute" => {
            let ch = if id.is_empty() {
                key().unwrap_or_default()
            } else {
                id.clone()
            };
            let cur = app
                .state
                .muted
                .get(&ch)
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            app.state.muted.insert(ch, json!(!cur));
            app.save();
            app.toast(
                if cur {
                    "Channel unmuted."
                } else {
                    "Channel muted."
                },
                if cur { "🔔" } else { "🔕" },
            );
            refresh(app);
        }
        "server-settings" => {
            let sid = if id.is_empty() {
                app.active_server.clone().unwrap_or_default()
            } else {
                id.clone()
            };
            if app.state.server(&sid).is_some() {
                app.server_settings_tab = "overview".into();
                app.overlay = Some(Overlay::ServerSettings);
                app.modal = None;
                refresh(app);
            }
        }
        "server-set-tab" => {
            app.server_settings_tab = id;
            refresh_layers(app);
        }
        "ss-save-tag" => {
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            let boosts = app
                .state
                .server(&sid)
                .and_then(|s| s.get("boosts"))
                .and_then(|v| v.as_u64())
                .unwrap_or(0);
            if boosts < pages::TAG_BOOST_NEED {
                app.toast("Server Tag needs 3 Boosts to unlock.", "💎");
                return;
            }
            let raw: String = data::input_value("ssTag")
                .trim()
                .to_uppercase()
                .chars()
                .filter(|c| c.is_ascii_alphanumeric())
                .take(4)
                .collect();
            if let Some(srv) = app.state.server_mut(&sid) {
                srv["tag"] = json!(raw);
            }
            online::push_server(app, &sid);
            app.save();
            let msg = if raw.is_empty() {
                "Server tag cleared.".to_string()
            } else {
                format!("Server tag saved: {}", raw)
            };
            app.toast(&msg, "🏷️");
            refresh_layers(app);
        }
        "ss-tagicon" => {
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            let boosts = app
                .state
                .server(&sid)
                .and_then(|s| s.get("boosts"))
                .and_then(|v| v.as_u64())
                .unwrap_or(0);
            if boosts < pages::TAG_BOOST_NEED {
                app.toast("Server Tag needs 3 Boosts to unlock.", "💎");
                return;
            }
            let icon = if id.is_empty() || pages::is_tag_badge(&id) {
                id.clone()
            } else {
                String::new()
            };
            if let Some(srv) = app.state.server_mut(&sid) {
                srv["tagIcon"] = json!(icon);
            }
            online::push_server(app, &sid);
            app.save();
            refresh_layers(app);
        }

        // ----- Server settings -----
        "ss-save-overview" => {
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            let name = qs_value("input[data-path='ss.name']")
                .trim()
                .chars()
                .take(100)
                .collect::<String>();
            let icon = qs_value("input[data-path='ss.icon']")
                .trim()
                .chars()
                .take(300)
                .collect::<String>();
            let color = qs_value("input[data-path='ss.color']").trim().to_string();
            let desc = data::input_value("ssDesc")
                .trim()
                .chars()
                .take(400)
                .collect::<String>();
            let sys = data::select_value("ssSysChannel");
            let def = data::select_value("ssDefNotif");
            if name.is_empty() {
                app.toast("Server name is required.", "⚠️");
                return;
            }
            if let Some(srv) = app.state.server_mut(&sid) {
                srv["name"] = json!(name);
                srv["icon"] = json!(icon);
                srv["description"] = json!(desc);
                if is_hex(&color) {
                    srv["color"] = json!(color);
                }
                srv["sysChannel"] = json!(sys);
                srv["defNotif"] = json!(def);
            }
            online::push_server(app, &sid);
            app.save();
            app.toast("Server overview saved.", "✅");
            refresh(app);
        }
        "ss-leave" => {
            let sid = app.active_server.clone().unwrap_or_default();
            let name = app
                .state
                .server(&sid)
                .and_then(|s| s.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or("this server")
                .to_string();
            open_modal(
                app,
                "confirm",
                json!({"title":"Leave Server","body":format!("Leave {name}? You will need an invite to join again."),"act":"leave-server","id":sid}),
            );
        }
        "ss-delete" => {
            let sid = app.active_server.clone().unwrap_or_default();
            let name = app
                .state
                .server(&sid)
                .and_then(|s| s.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or("this server")
                .to_string();
            open_modal(
                app,
                "confirm",
                json!({"title":"Delete Server","body":format!("Delete {name}? This removes the server, its channels and messages for you. This cannot be undone."),"act":"delete-server","id":sid}),
            );
        }
        "new-role" => open_modal(app, "new-role", json!({})),
        "create-role" => {
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            let name = data::input_value("m-name")
                .trim()
                .chars()
                .take(60)
                .collect::<String>();
            if name.is_empty() {
                app.toast("Role name is required.", "⚠️");
                return;
            }
            let color = data::input_value("m-color");
            let hoist = data::checked("m-hoist");
            if let Some(srv) = app.state.server_mut(&sid) {
                let pos = srv
                    .get("roles")
                    .and_then(|r| r.as_array())
                    .map(|a| {
                        a.iter()
                            .filter_map(|r| r.get("pos").and_then(|v| v.as_i64()))
                            .max()
                            .unwrap_or(0)
                            + 1
                    })
                    .unwrap_or(1);
                let role = json!({"id": format!("r-{}", short(&data::uid(), 8)), "name": name, "color": if is_hex(&color) { color } else { "#5865f2".into() }, "hoist": hoist, "pos": pos});
                if !srv.get("roles").map(|v| v.is_array()).unwrap_or(false) {
                    srv["roles"] = json!([]);
                }
                if let Some(arr) = srv.get_mut("roles").and_then(|v| v.as_array_mut()) {
                    arr.push(role);
                }
            }
            online::push_server(app, &sid);
            app.save();
            app.modal = None;
            app.toast("Role created.", "🛡️");
            refresh(app);
        }
        "edit-role" => open_modal(app, "edit-role", json!({"id": id})),
        "save-role" => {
            let rid = data::input_value("m-id");
            let name = data::input_value("m-name")
                .trim()
                .chars()
                .take(60)
                .collect::<String>();
            let color = data::input_value("m-color");
            let hoist = data::checked("m-hoist");
            if name.is_empty() {
                app.toast("Role name is required.", "⚠️");
                return;
            }
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if let Some(srv) = app.state.server_mut(&sid) {
                if let Some(role) = srv
                    .get_mut("roles")
                    .and_then(|r| r.as_array_mut())
                    .and_then(|a| {
                        a.iter_mut()
                            .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(rid.as_str()))
                    })
                {
                    role["name"] = json!(name);
                    if is_hex(&color) {
                        role["color"] = json!(color);
                    }
                    role["hoist"] = json!(hoist);
                }
            }
            online::push_server(app, &sid);
            app.save();
            app.modal = None;
            app.toast("Role saved.", "✅");
            refresh(app);
        }
        "delete-role" => {
            let rid = id.clone();
            let name = app
                .cur_server_ref()
                .and_then(|s| s.get("roles"))
                .and_then(|r| r.as_array())
                .and_then(|a| {
                    a.iter()
                        .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(rid.as_str()))
                })
                .and_then(|r| r.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or("this role")
                .to_string();
            open_modal(
                app,
                "confirm",
                json!({"title":"Delete Role","body":format!("Delete the role {name}? Members who have it will lose it."),"act":"delete-role","id":rid}),
            );
        }
        "delete-category" => {
            let cid = id.clone();
            let name = app
                .cur_server_ref()
                .and_then(|s| s.get("categories"))
                .and_then(|c| c.as_array())
                .and_then(|a| {
                    a.iter()
                        .find(|c| c.get("id").and_then(|v| v.as_str()) == Some(cid.as_str()))
                })
                .and_then(|c| c.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or("this category")
                .to_string();
            open_modal(
                app,
                "confirm",
                json!({"title":"Delete Category","body":format!("Delete {name} and all channels inside it? Their messages are removed."),"act":"delete-category","id":cid}),
            );
        }
        "delete-channel" => {
            let cid = id.clone();
            let name = app
                .state
                .channel(&cid)
                .and_then(|c| c.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or("this channel")
                .to_string();
            open_modal(
                app,
                "confirm",
                json!({"title":"Delete Channel","body":format!("Delete #{name}? Its messages are removed for you."),"act":"delete-channel","id":cid}),
            );
        }
        "edit-channel" => open_modal(app, "edit-channel", json!({"id": id})),
        "save-channel" => {
            let cid = data::input_value("m-id");
            let name = data::input_value("m-name")
                .trim()
                .to_lowercase()
                .replace(' ', "-")
                .chars()
                .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
                .take(32)
                .collect::<String>();
            let topic = data::input_value("m-topic")
                .trim()
                .chars()
                .take(1024)
                .collect::<String>();
            if name.is_empty() {
                app.toast("Channel name is required.", "⚠️");
                return;
            }
            let slow: i64 = data::input_value("m-slowmode").trim().parse().unwrap_or(0);
            let limit: i64 = data::input_value("m-limit").trim().parse().unwrap_or(0);
            let nsfw = data::checked("m-nsfw");
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if let Some(srv) = app.state.server_mut(&sid) {
                if let Some(cats) = srv.get_mut("categories").and_then(|c| c.as_array_mut()) {
                    'outer: for cat in cats {
                        if let Some(chs) = cat.get_mut("channels").and_then(|c| c.as_array_mut()) {
                            for ch in chs {
                                if ch.get("id").and_then(|v| v.as_str()) == Some(cid.as_str()) {
                                    ch["name"] = json!(name);
                                    ch["topic"] = json!(topic);
                                    ch["slowmode"] = json!(slow.max(0));
                                    ch["limit"] = json!(limit.max(0));
                                    ch["nsfw"] = json!(nsfw);
                                    break 'outer;
                                }
                            }
                        }
                    }
                }
            }
            online::push_server(app, &sid);
            app.save();
            app.modal = None;
            app.toast("Channel updated.", "✅");
            refresh(app);
        }
        "move-channel" => open_modal(app, "move-channel", json!({"id": id})),
        "save-move-channel" => {
            let cid = data::input_value("m-id");
            let dest = data::select_value("m-cat");
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if let Some(srv) = app.state.server_mut(&sid) {
                let mut moved: Option<Value> = None;
                if let Some(cats) = srv.get_mut("categories").and_then(|c| c.as_array_mut()) {
                    for cat in cats.iter_mut() {
                        if let Some(chs) = cat.get_mut("channels").and_then(|c| c.as_array_mut()) {
                            if let Some(pos) = chs.iter().position(|ch| {
                                ch.get("id").and_then(|v| v.as_str()) == Some(cid.as_str())
                            }) {
                                moved = Some(chs.remove(pos));
                            }
                        }
                    }
                    if let Some(ch) = moved {
                        if let Some(cat) = cats
                            .iter_mut()
                            .find(|c| c.get("id").and_then(|v| v.as_str()) == Some(dest.as_str()))
                        {
                            if !cat.get("channels").map(|v| v.is_array()).unwrap_or(false) {
                                cat["channels"] = json!([]);
                            }
                            if let Some(arr) =
                                cat.get_mut("channels").and_then(|c| c.as_array_mut())
                            {
                                arr.push(ch);
                            }
                        }
                    }
                }
            }
            online::push_server(app, &sid);
            app.save();
            app.modal = None;
            app.toast("Channel moved.", "📦");
            refresh(app);
        }
        "new-category" => open_modal(app, "new-category", json!({})),
        "create-category" => {
            let name = data::input_value("m-name")
                .trim()
                .chars()
                .take(60)
                .collect::<String>();
            if name.is_empty() {
                app.toast("Category name is required.", "⚠️");
                return;
            }
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if let Some(srv) = app.state.server_mut(&sid) {
                if !srv.get("categories").map(|v| v.is_array()).unwrap_or(false) {
                    srv["categories"] = json!([]);
                }
                if let Some(cats) = srv.get_mut("categories").and_then(|c| c.as_array_mut()) {
                    cats.push(json!({"id": format!("cat-{}", short(&data::uid(), 8)), "name": name, "channels": []}));
                }
            }
            online::push_server(app, &sid);
            app.save();
            app.modal = None;
            app.toast("Category created.", "📁");
            refresh(app);
        }
        "member-roles" => open_modal(app, "member-roles", json!({"id": id})),
        "do-member-roles" => {
            let uid = data::input_value("m-id");
            let mut roles: Vec<String> = Vec::new();
            if let Some(d) = doc() {
                if let Ok(list) = d.query_selector_all("input[data-role]:checked") {
                    for i in 0..list.length() {
                        if let Some(node) = list.item(i) {
                            if let Some(el) = node.dyn_ref::<web_sys::Element>() {
                                roles.push(attr(el, "data-role"));
                            }
                        }
                    }
                }
            }
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if let Some(srv) = app.state.server_mut(&sid) {
                if !srv
                    .get("memberRoles")
                    .map(|v| v.is_object())
                    .unwrap_or(false)
                {
                    srv["memberRoles"] = json!({});
                }
                if let Some(mr) = srv.get_mut("memberRoles").and_then(|m| m.as_object_mut()) {
                    mr.insert(uid, json!(roles));
                }
            }
            online::push_server(app, &sid);
            app.save();
            app.modal = None;
            app.toast("Member roles saved.", "🛡️");
            refresh(app);
        }
        "member-nick" => open_modal(app, "nickname", json!({"id": id})),
        "do-nick" => {
            let uid = data::input_value("m-id");
            let nick = data::input_value("m-nick")
                .trim()
                .chars()
                .take(32)
                .collect::<String>();
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if !app
                .state
                .extra
                .get("nicknames")
                .map(|v| v.is_object())
                .unwrap_or(false)
            {
                app.state.extra.insert("nicknames".into(), json!({}));
            }
            let key = format!("{sid}:{uid}");
            if let Some(map) = app
                .state
                .extra
                .get_mut("nicknames")
                .and_then(|v| v.as_object_mut())
            {
                if nick.is_empty() {
                    map.remove(&key);
                } else {
                    map.insert(key, json!(nick));
                }
            }
            app.save();
            app.modal = None;
            app.toast("Nickname updated.", "✅");
            refresh(app);
        }
        "member-timeout" => open_modal(app, "timeout", json!({"id": id})),
        "do-timeout" => {
            let uid = data::input_value("m-id");
            let minutes: i64 = data::input_value("m-minutes").parse().unwrap_or(60);
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if !app
                .state
                .extra
                .get("timeouts")
                .map(|v| v.is_object())
                .unwrap_or(false)
            {
                app.state.extra.insert("timeouts".into(), json!({}));
            }
            if !app
                .state
                .extra
                .get("timeouts")
                .and_then(|v| v.get(&sid))
                .map(|v| v.is_object())
                .unwrap_or(false)
            {
                if let Some(t) = app
                    .state
                    .extra
                    .get_mut("timeouts")
                    .and_then(|v| v.as_object_mut())
                {
                    t.insert(sid.clone(), json!({}));
                }
            }
            if let Some(map) = app
                .state
                .extra
                .get_mut("timeouts")
                .and_then(|t| t.get_mut(&sid))
                .and_then(|v| v.as_object_mut())
            {
                map.insert(
                    uid.clone(),
                    json!(data::now_ms() + (minutes as f64) * 60_000.0),
                );
            }
            online::push_server(app, &sid);
            app.save();
            app.modal = None;
            app.toast(
                &format!(
                    "{} is timed out for {} minute{}.",
                    app.user_name(&uid),
                    minutes,
                    if minutes == 1 { "" } else { "s" }
                ),
                "⏱️",
            );
            refresh(app);
        }
        "member-kick" => {
            let uid = id.clone();
            open_modal(
                app,
                "confirm",
                json!({"title":"Kick Member","body":format!("Kick {} from this server? They can join again with an invite.", app.user_name(&uid)),"act":"member-kick","id":uid}),
            );
        }
        "member-ban" => open_modal(app, "ban", json!({"id": id})),
        "do-ban" => {
            let uid = data::input_value("m-id");
            let reason = data::input_value("m-reason")
                .trim()
                .chars()
                .take(200)
                .collect::<String>();
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if let Some(srv) = app.state.server_mut(&sid) {
                if !srv.get("bans").map(|v| v.is_array()).unwrap_or(false) {
                    srv["bans"] = json!([]);
                }
                if let Some(bans) = srv.get_mut("bans").and_then(|v| v.as_array_mut()) {
                    bans.retain(|b| b.get("uid").and_then(|v| v.as_str()) != Some(uid.as_str()));
                    bans.push(json!({"uid": uid, "reason": reason, "at": data::now_ms()}));
                }
                if let Some(members) = srv.get_mut("members").and_then(|v| v.as_array_mut()) {
                    members.retain(|m| m.as_str() != Some(uid.as_str()));
                }
            }
            online::push_server(app, &sid);
            app.save();
            app.modal = None;
            app.toast(&format!("Banned {}.", app.user_name(&uid)), "🔨");
            refresh(app);
        }
        "member-unban" => {
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if let Some(srv) = app.state.server_mut(&sid) {
                if let Some(bans) = srv.get_mut("bans").and_then(|v| v.as_array_mut()) {
                    bans.retain(|b| b.get("uid").and_then(|v| v.as_str()) != Some(id.as_str()));
                }
            }
            online::push_server(app, &sid);
            app.save();
            app.toast(&format!("Revoked ban for {}.", app.user_name(&id)), "✅");
            refresh(app);
        }
        "ss-automod-toggle" => {
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if let Some(srv) = app.state.server_mut(&sid) {
                if !srv.get("automod").map(|v| v.is_object()).unwrap_or(false) {
                    srv["automod"] = json!({"enabled": false});
                }
                let cur = srv
                    .get("automod")
                    .and_then(|a| a.get("enabled"))
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                srv["automod"]["enabled"] = json!(!cur);
            }
            online::push_server(app, &sid);
            app.save();
            refresh_layers(app);
        }
        "ss-save-automod" => {
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            let words: Vec<String> = data::input_value("ssAutoWords")
                .lines()
                .map(|l| l.trim().to_lowercase())
                .filter(|l| !l.is_empty())
                .take(200)
                .collect();
            let links = data::input_value("ssAutoLinks").trim().to_string();
            let exempt = data::input_value("ssAutoExempt").trim().to_string();
            let alert = data::select_value("ssAutoAlert");
            if let Some(srv) = app.state.server_mut(&sid) {
                if !srv.get("automod").map(|v| v.is_object()).unwrap_or(false) {
                    srv["automod"] = json!({});
                }
                srv["automod"]["words"] = json!(words);
                srv["automod"]["links"] = json!(links);
                srv["automod"]["exempt"] = json!(exempt);
                srv["automod"]["alert"] = json!(alert);
            }
            online::push_server(app, &sid);
            app.save();
            app.toast("AutoMod settings saved.", "🛡️");
            refresh(app);
        }
        "ss-flag-toggle" => {
            let k = el.map(|e| attr(e, "data-key")).unwrap_or_default();
            let n = el.map(|e| attr(e, "data-name")).unwrap_or_default();
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if let Some(srv) = app.state.server_mut(&sid) {
                if !srv.get(&k).map(|v| v.is_object()).unwrap_or(false) {
                    srv[&k] = json!({});
                }
                let cur = srv
                    .get(&k)
                    .and_then(|o| o.get(&n))
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                srv[&k][&n] = json!(!cur);
            }
            online::push_server(app, &sid);
            app.save();
            refresh_layers(app);
        }
        "ss-onboarding-toggle" | "ss-webpage-toggle" => {
            let keyn = if action == "ss-onboarding-toggle" {
                "onboarding"
            } else {
                "webPage"
            };
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if let Some(srv) = app.state.server_mut(&sid) {
                let cur = srv
                    .get(keyn)
                    .and_then(|v| v.as_bool())
                    .unwrap_or(keyn == "onboarding");
                srv[keyn] = json!(!cur);
            }
            online::push_server(app, &sid);
            app.save();
            refresh_layers(app);
        }
        "ss-add-emoji" => {
            let ename = slug(&data::input_value("ssEmojiName"), 20).replace('-', "_");
            let ch = data::input_value("ssEmojiChar")
                .trim()
                .chars()
                .take(8)
                .collect::<String>();
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if ename.len() < 2 || ch.is_empty() {
                app.toast("Enter an emoji name (2+ letters) and an emoji.", "⚠️");
                return;
            }
            if let Some(srv) = app.state.server_mut(&sid) {
                if !srv.get("emojis").map(|v| v.is_array()).unwrap_or(false) {
                    srv["emojis"] = json!([]);
                }
                if let Some(arr) = srv.get_mut("emojis").and_then(|v| v.as_array_mut()) {
                    arr.retain(|e| e.get("name").and_then(|v| v.as_str()) != Some(ename.as_str()));
                    arr.push(json!({"name": ename, "emoji": ch}));
                }
            }
            online::push_server(app, &sid);
            app.save();
            app.toast(&format!("Added :{ename}: emoji."), "😀");
            refresh(app);
        }
        "ss-remove-emoji" => {
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if let Some(srv) = app.state.server_mut(&sid) {
                if let Some(arr) = srv.get_mut("emojis").and_then(|v| v.as_array_mut()) {
                    arr.retain(|e| e.get("name").and_then(|v| v.as_str()) != Some(id.as_str()));
                }
            }
            online::push_server(app, &sid);
            app.save();
            refresh_layers(app);
        }
        "ss-add-sticker" => {
            let n = slug(&data::input_value("ssStickerName"), 24).replace('-', "_");
            let ch = data::input_value("ssStickerChar")
                .trim()
                .chars()
                .take(8)
                .collect::<String>();
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if n.len() < 2 || ch.is_empty() {
                app.toast("Enter a sticker name and emoji.", "⚠️");
                return;
            }
            if let Some(srv) = app.state.server_mut(&sid) {
                if !srv.get("stickers").map(|v| v.is_array()).unwrap_or(false) {
                    srv["stickers"] = json!([]);
                }
                if let Some(arr) = srv.get_mut("stickers").and_then(|v| v.as_array_mut()) {
                    arr.push(json!({"name": n, "emoji": ch}));
                }
            }
            online::push_server(app, &sid);
            app.save();
            refresh_layers(app);
        }
        "ss-remove-sticker" => {
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if let Some(srv) = app.state.server_mut(&sid) {
                if let Some(arr) = srv.get_mut("stickers").and_then(|v| v.as_array_mut()) {
                    arr.retain(|e| e.get("name").and_then(|v| v.as_str()) != Some(id.as_str()));
                }
            }
            online::push_server(app, &sid);
            app.save();
            refresh_layers(app);
        }
        "ss-add-sound" => {
            let n = data::input_value("ssSoundName")
                .trim()
                .chars()
                .take(30)
                .collect::<String>();
            let ch = data::input_value("ssSoundEmoji")
                .trim()
                .chars()
                .take(8)
                .collect::<String>();
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if n.is_empty() {
                app.toast("Enter a sound name.", "⚠️");
                return;
            }
            let kinds = [
                "ping", "ding", "join", "leave", "crab", "drum", "fanfare", "boom", "sad",
            ];
            let kind =
                kinds[(n.len() + n.bytes().map(|b| b as usize).sum::<usize>()) % kinds.len()];
            if let Some(srv) = app.state.server_mut(&sid) {
                if !srv.get("sounds").map(|v| v.is_array()).unwrap_or(false) {
                    srv["sounds"] = json!([]);
                }
                if let Some(arr) = srv.get_mut("sounds").and_then(|v| v.as_array_mut()) {
                    arr.push(json!({"name": n, "emoji": if ch.is_empty() { "🔊".into() } else { ch }, "kind": kind}));
                }
            }
            online::push_server(app, &sid);
            app.save();
            refresh_layers(app);
        }
        "ss-remove-sound" => {
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if let Some(srv) = app.state.server_mut(&sid) {
                if let Some(arr) = srv.get_mut("sounds").and_then(|v| v.as_array_mut()) {
                    arr.retain(|e| e.get("name").and_then(|v| v.as_str()) != Some(id.as_str()));
                }
            }
            online::push_server(app, &sid);
            app.save();
            refresh_layers(app);
        }
        "ss-toggle-app" => {
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if let Some(srv) = app.state.server_mut(&sid) {
                if !srv.get("apps").map(|v| v.is_array()).unwrap_or(false) {
                    srv["apps"] = json!([]);
                }
                if let Some(arr) = srv.get_mut("apps").and_then(|v| v.as_array_mut()) {
                    if let Some(pos) = arr.iter().position(|x| x.as_str() == Some(id.as_str())) {
                        arr.remove(pos);
                    } else {
                        arr.push(json!(id));
                    }
                }
            }
            online::push_server(app, &sid);
            app.save();
            refresh_layers(app);
        }
        "ss-add-webhook" => {
            let name = data::input_value("ssHookName")
                .trim()
                .chars()
                .take(60)
                .collect::<String>();
            let chn = data::select_value("ssHookChannel");
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if name.is_empty() {
                app.toast("Enter a webhook name.", "⚠️");
                return;
            }
            if !app
                .state
                .extra
                .get("webhooks")
                .map(|v| v.is_object())
                .unwrap_or(false)
            {
                app.state.extra.insert("webhooks".into(), json!({}));
            }
            if let Some(wh) = app
                .state
                .extra
                .get_mut("webhooks")
                .and_then(|w| w.as_object_mut())
            {
                let entry = wh.entry(sid.clone()).or_insert_with(|| json!([]));
                if let Some(arr) = entry.as_array_mut() {
                    arr.push(json!({"name": name, "channel": chn, "token": format!("wh-{}", short(&data::uid(), 12))}));
                }
            }
            app.save();
            app.toast("Webhook created (local demo label).", "🔗");
            refresh_layers(app);
        }
        "ss-remove-webhook" => {
            let idx: usize = id.parse().unwrap_or(9999);
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            if let Some(arr) = app
                .state
                .extra
                .get_mut("webhooks")
                .and_then(|w| w.get_mut(&sid))
                .and_then(|v| v.as_array_mut())
            {
                if idx < arr.len() {
                    arr.remove(idx);
                }
            }
            app.save();
            refresh_layers(app);
        }
        "ss-create-template" => {
            let Some(sid) = app.active_server.clone() else {
                return;
            };
            let Some(srv) = app.state.server(&sid).cloned() else {
                return;
            };
            let name = srv
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("server")
                .to_string();
            let mut snap = srv.clone();
            if let Some(o) = snap.as_object_mut() {
                o.remove("id");
                o.remove("members");
                o.remove("owner");
                o.remove("invite");
                o.insert("name".into(), json!(name));
            }
            let code = format!("{}-{}", slug(&name, 18), short(&data::uid(), 4));
            if !app
                .state
                .extra
                .get("templates")
                .map(|v| v.is_object())
                .unwrap_or(false)
            {
                app.state.extra.insert("templates".into(), json!({}));
            }
            if let Some(map) = app
                .state
                .extra
                .get_mut("templates")
                .and_then(|t| t.as_object_mut())
            {
                map.insert(code.clone(), snap);
            }
            app.save();
            app.toast(&format!("Template created: template:{code}"), "📋");
            refresh_layers(app);
        }
        "ss-use-template" => {
            let Some(t) = app
                .state
                .extra
                .get("templates")
                .and_then(|m| m.get(&id))
                .cloned()
            else {
                return;
            };
            let new_id = format!("s-{}", short(&data::uid(), 10));
            let mut srv = t.clone();
            let name = srv
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("Server")
                .to_string();
            if let Some(o) = srv.as_object_mut() {
                o.insert("id".into(), json!(new_id));
                o.insert("name".into(), json!(format!("{name} (Copy)")));
                o.insert("owner".into(), json!("you"));
                o.insert("members".into(), json!(["you"]));
                o.insert(
                    "invite".into(),
                    json!(format!("tpl-{}", short(&data::uid(), 6))),
                );
                o.insert("boosts".into(), json!(0));
                o.insert("createdAt".into(), json!(data::now_ms()));
                // Give channels fresh ids so messages do not collide.
                let mut ch_map: Vec<(String, String)> = Vec::new();
                if let Some(cats) = o.get_mut("categories").and_then(|c| c.as_array_mut()) {
                    for cat in cats.iter_mut() {
                        let new_cat = format!("cat-{}", short(&data::uid(), 6));
                        if let Some(co) = cat.as_object_mut() {
                            co.insert("id".into(), json!(new_cat));
                        }
                        if let Some(chs) = cat.get_mut("channels").and_then(|c| c.as_array_mut()) {
                            for ch in chs.iter_mut() {
                                let old = ch
                                    .get("id")
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("")
                                    .to_string();
                                let nid = format!("c-{}", short(&data::uid(), 8));
                                if let Some(cho) = ch.as_object_mut() {
                                    cho.insert("id".into(), json!(nid.clone()));
                                }
                                ch_map.push((old, nid));
                            }
                        }
                    }
                }
                if let Some(sc) = o
                    .get_mut("sysChannel")
                    .and_then(|v| v.as_str())
                    .map(String::from)
                {
                    if let Some((_, n)) = ch_map.iter().find(|(o, _)| o == &sc) {
                        o.insert("sysChannel".into(), json!(n));
                    }
                }
            }
            app.state.order.push(json!(new_id));
            app.state.servers.push(srv);
            online::create_remote_server(app, &new_id);
            app.save();
            app.overlay = None;
            app.open_server(&new_id);
            app.toast(&format!("Created {name} from template."), "📋");
        }
        "ss-delete-template" => {
            if let Some(map) = app
                .state
                .extra
                .get_mut("templates")
                .and_then(|t| t.as_object_mut())
            {
                map.remove(&id);
            }
            app.save();
            refresh_layers(app);
        }

        // ----- Messages -----
        "send" => send_current(app),
        "reply" => {
            let mid = if !id.is_empty() {
                id.clone()
            } else {
                msg_id.clone()
            };
            app.reply_to = Some(mid);
            app.reply_ping = !app.state.plugin_on("noReplyMention");
            app.editing = None;
            refresh(app);
            data::focus("composer");
        }
        "cancel-reply" => {
            app.reply_to = None;
            refresh(app);
            data::focus("composer");
        }
        "edit-msg" => {
            let mid = if !id.is_empty() {
                id.clone()
            } else {
                msg_id.clone()
            };
            app.editing = Some(mid);
            app.reply_to = None;
            refresh(app);
            data::focus("composer");
        }
        "cancel-edit" => {
            app.editing = None;
            refresh(app);
            data::focus("composer");
        }
        "save-edit-msg" => {
            let cid = data::input_value("m-ch");
            let mid = data::input_value("m-id");
            let text = data::input_value("m-text").trim().to_string();
            if text.is_empty() {
                app.toast("Message cannot be empty.", "⚠️");
                return;
            }
            save_edit(app, &cid, &mid, &text);
            app.modal = None;
            refresh(app);
        }
        "delete-msg" => {
            let mid = if !id.is_empty() {
                id.clone()
            } else {
                msg_id.clone()
            };
            let cid = if !ch_attr.is_empty() {
                ch_attr.clone()
            } else {
                key().unwrap_or_default()
            };
            delete_message(app, &cid, &mid);
        }
        "pin-toggle" => {
            let mid = if !id.is_empty() {
                id.clone()
            } else {
                msg_id.clone()
            };
            let cid = if !ch_attr.is_empty() {
                ch_attr.clone()
            } else {
                key().unwrap_or_default()
            };
            let cur = find_msg_value(app, &cid, &mid)
                .and_then(|m| m.get("pinned").and_then(|v| v.as_bool()))
                .unwrap_or(false);
            if online::send_msg_op(app, &cid, json!({"t":"msg.pin","id": mid,"pinned": !cur})) {
                app.menu = None;
                return;
            }
            if let Some(m) = app.state.msg_mut(&cid, &mid) {
                m["pinned"] = json!(!cur);
            }
            app.save();
            app.toast(
                if cur {
                    "Message unpinned."
                } else {
                    "Message pinned."
                },
                "📌",
            );
            app.menu = None;
            refresh(app);
        }
        "react-open" => {
            let mid = if !id.is_empty() {
                id.clone()
            } else {
                msg_id.clone()
            };
            open_picker_for(app, "react", &mid, "emoji", el);
        }
        "burst-open" => {
            let mid = if !id.is_empty() {
                id.clone()
            } else {
                msg_id.clone()
            };
            open_picker_for(app, "burst", &mid, "emoji", el);
        }
        "react-toggle" => {
            let cid = if !ch_attr.is_empty() {
                ch_attr.clone()
            } else {
                key().unwrap_or_default()
            };
            let mid = if !msg_id.is_empty() {
                msg_id.clone()
            } else {
                id.clone()
            };
            toggle_reaction(app, &cid, &mid, &emoji_attr, "reactions");
        }
        "poll-vote" => {
            let cid = if !ch_attr.is_empty() {
                ch_attr.clone()
            } else {
                key().unwrap_or_default()
            };
            let mid = if !msg_id.is_empty() {
                msg_id.clone()
            } else {
                id.clone()
            };
            let idx: usize = el
                .map(|e| attr(e, "data-idx"))
                .unwrap_or_default()
                .parse()
                .unwrap_or(0);
            if online::send_msg_op(app, &cid, json!({"t":"msg.vote","id": mid,"i": idx})) {
                return;
            }
            if let Some(m) = app.state.msg_mut(&cid, &mid) {
                let was = m
                    .get("poll")
                    .and_then(|p| p.get("answers"))
                    .and_then(|a| a.as_array())
                    .and_then(|a| a.get(idx))
                    .and_then(|x| x.get("v"))
                    .and_then(|v| v.as_array())
                    .map(|a| a.iter().any(|u| u.as_str() == Some("you")))
                    .unwrap_or(false);
                if let Some(answers) = m
                    .get_mut("poll")
                    .and_then(|p| p.get_mut("answers"))
                    .and_then(|a| a.as_array_mut())
                {
                    for a in answers.iter_mut() {
                        if let Some(v) = a.get_mut("v").and_then(|v| v.as_array_mut()) {
                            v.retain(|x| x.as_str() != Some("you"));
                        }
                    }
                    if !was {
                        if let Some(v) = answers
                            .get_mut(idx)
                            .and_then(|a| a.get_mut("v"))
                            .and_then(|v| v.as_array_mut())
                        {
                            v.push(json!("you"));
                        }
                    }
                }
            }
            app.save();
            refresh(app);
        }
        "spoiler" => {
            if let Some(e) = el {
                if let Some(sp) = e.closest(".spoiler").ok().flatten() {
                    let _ = sp.class_list().toggle("open");
                }
            }
        }
        "thread-from-msg" => {
            let mid = id.clone();
            let Some(cid) = key() else { return };
            let m = find_msg_value(app, &cid, &mid);
            let title = m
                .as_ref()
                .and_then(|m| m.get("text").and_then(|v| v.as_str()))
                .map(|t| short(t, 40))
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "Thread".into());
            render::ensure_thread(app, &cid, &mid, &title);
            app.thread_open = Some(format!("th:{mid}"));
            app.overlay = None;
            app.save();
            refresh(app);
        }
        "open-thread" => {
            let root = id.clone();
            let parent = if ch_attr.is_empty() {
                key().unwrap_or_default()
            } else {
                ch_attr.clone()
            };
            if root.is_empty() || parent.is_empty() {
                return;
            }
            let m = find_msg_value(app, &parent, &root);
            let title = m
                .as_ref()
                .and_then(|m| {
                    m.get("title")
                        .and_then(|v| v.as_str())
                        .or_else(|| m.get("text").and_then(|v| v.as_str()))
                })
                .map(|t| short(t, 40))
                .unwrap_or_else(|| "Thread".into());
            render::ensure_thread(app, &parent, &root, &title);
            app.thread_open = Some(format!("th:{root}"));
            app.overlay = None;
            app.modal = None;
            if app.active_channel.as_deref() != Some(parent.as_str()) {
                app.open_channel(&parent);
            }
            refresh(app);
        }
        "thread-delete" => {
            app.state.messages.remove(&id);
            app.state.threads.remove(&id);
            if app.thread_open.as_deref() == Some(id.as_str()) {
                app.thread_open = None;
            }
            app.overlay = None;
            app.save();
            app.toast("Thread deleted.", "🗑️");
            refresh(app);
        }
        "new-thread" => {
            let ch = if id.is_empty() {
                key().unwrap_or_default()
            } else {
                id.clone()
            };
            open_modal(app, "new-thread", json!({"ch": ch}));
        }
        "create-thread-post" => {
            let parent = data::input_value("m-ch");
            let title = data::input_value("m-name")
                .trim()
                .chars()
                .take(100)
                .collect::<String>();
            let body = data::input_value("m-body")
                .trim()
                .chars()
                .take(4000)
                .collect::<String>();
            let tag = data::select_value("m-tag");
            if title.is_empty() {
                app.toast("Title is required.", "⚠️");
                return;
            }
            let root_id = data::uid();
            let mut msg = json!({"id": root_id, "authorId": "you", "ts": data::now_ms(), "text": if body.is_empty() { title.clone() } else { body }, "title": title});
            if !tag.is_empty() {
                msg["tags"] = json!([tag]);
            }
            if app.is_online_channel(&parent) {
                let remote = online::to_remote(app, &msg);
                online::send_msg_op(app, &parent, json!({"t":"msg.create","msg": remote}));
            } else {
                app.state.push_msg(&parent, msg);
            }
            render::ensure_thread(app, &parent, &root_id, &title);
            app.thread_open = Some(format!("th:{root_id}"));
            app.active_channel = Some(parent.clone());
            if let Some((sid, _)) = app.state.channel_location(&parent) {
                app.active_server = Some(sid);
            }
            app.modal = None;
            app.save();
            refresh(app);
            app.toast("Post created.", "📝");
        }
        "toggle-members" => {
            let narrow = web_sys::window()
                .and_then(|w| w.inner_width().ok())
                .and_then(|v| v.as_f64())
                .unwrap_or(1200.0)
                <= 1240.0;
            if narrow {
                app.members_open = true;
                app.side_open = false;
                if let Some(body) = doc().and_then(|d| d.body()) {
                    let _ = body.class_list().toggle("members-drawer");
                }
            } else {
                app.members_open = !app.members_open;
            }
            refresh(app);
        }
        "search-toggle" => {
            if app.overlay == Some(Overlay::Search) {
                app.overlay = None;
            } else {
                app.overlay = Some(Overlay::Search);
            }
            refresh(app);
            data::focus("channelSearchInput");
        }
        "search-run" => {
            app.search_query = data::input_value("channelSearchInput").trim().to_string();
            app.overlay = Some(Overlay::Search);
            refresh(app);
        }
        "pins" => {
            app.overlay = if app.overlay == Some(Overlay::Pins) {
                None
            } else {
                Some(Overlay::Pins)
            };
            refresh_layers(app);
        }
        "threads" => {
            app.overlay = if app.overlay == Some(Overlay::Threads) {
                None
            } else {
                Some(Overlay::Threads)
            };
            refresh_layers(app);
        }
        "inbox" => {
            app.overlay = if app.overlay == Some(Overlay::Inbox) {
                None
            } else {
                Some(Overlay::Inbox)
            };
            refresh_layers(app);
        }
        "inbox-tab" => {
            app.inbox_tab = id;
            refresh_layers(app);
        }
        "jump-msg" => {
            app.overlay = None;
            refresh_layers(app);
            if !id.is_empty() {
                jump_to_msg(app, &id);
            }
        }
        "forum-tag" => {
            app.badges_cat = id;
            refresh(app);
        }

        // ----- Picker & attached files -----
        "add-attachment" => open_file_picker("uploads", "fileInput", 5_000_000, "uploads"),
        "remove-upload" => {
            let idx: usize = id.parse().unwrap_or(9999);
            if idx < app.uploads.len() {
                app.uploads.remove(idx);
                refresh_layers(app);
            }
        }
        "toggle-silent" => {
            app.silent_next = !app.silent_next;
            refresh(app);
        }
        "picker-open" => match id.as_str() {
            "composer" => open_file_picker("uploads", "fileInput", 5_000_000, "uploads"),
            "sound" => {
                data::play_tone("crab");
                app.toast("Soundboard: Crab", "🔊");
            }
            "gif" => open_picker_for(app, "composer", "", "gif", el),
            "sticker" => open_picker_for(app, "composer", "", "sticker", el),
            _ => open_picker_for(app, "composer", "", "emoji", el),
        },
        "pk-close" => {
            app.picker = None;
            refresh_layers(app);
        }
        "pk-tab" => {
            if let Some(pk) = app.picker.as_mut() {
                pk.tab = id;
                pk.query.clear();
                pk.gif_cat = None;
                pk.gif_list.clear();
                pk.gif_loading = false;
                pk.gif_source.clear();
            }
            refresh_layers(app);
            data::focus("pkSearch");
        }
        "pk-collapse" => {
            if let Some(pk) = app.picker.as_mut() {
                if !pk.collapsed.remove(&id) {
                    pk.collapsed.insert(id);
                }
            }
            refresh_layers(app);
        }
        "pk-emoji" => {
            let emoji = data::input_value("__none__");
            let _ = emoji;
            let e = id.clone();
            let name = name_attr.clone();
            // Record frequently used.
            if !app.state.emoji_freq.iter().any(|x| x == &e) {
                app.state.emoji_freq.insert(0, e.clone());
                app.state.emoji_freq.truncate(24);
            }
            let mode = app
                .picker
                .as_ref()
                .map(|p| p.mode.clone())
                .unwrap_or_else(|| "composer".into());
            let target = app
                .picker
                .as_ref()
                .map(|p| p.target.clone())
                .unwrap_or_default();
            let _ = (name, target.clone());
            if mode == "composer" {
                let key = app.current_key().unwrap_or_default();
                let mut draft = app.drafts.get(&key).cloned().unwrap_or_default();
                if let Some(elc) = data::by_id("composer")
                    .and_then(|e| e.dyn_into::<web_sys::HtmlTextAreaElement>().ok())
                {
                    draft = format!("{}{}", elc.value(), e);
                    elc.set_value(&draft);
                } else {
                    draft.push_str(&e);
                }
                app.drafts.insert(key, draft);
                app.save();
                if !shift {
                    app.picker = None;
                }
                refresh_layers(app);
                data::focus("composer");
            } else {
                let cid = app.current_key().unwrap_or_default();
                let kind = if mode == "burst" {
                    "burst"
                } else {
                    "reactions"
                };
                toggle_reaction(app, &cid, &target, &e, kind);
                if !shift {
                    app.picker = None;
                }
                refresh(app);
            }
        }
        "pk-gifcat" => {
            if let Some(pk) = app.picker.as_mut() {
                if id == "__fav" {
                    pk.gif_cat = Some("__fav".into());
                    pk.gf_clear();
                    pk.gif_loading = false;
                } else {
                    pk.query.clear();
                    pk.gif_cat = Some(id.clone());
                    start_gif_search(app, String::new(), Some(id));
                    return;
                }
            }
            refresh_layers(app);
        }
        "pk-gifback" => {
            if let Some(pk) = app.picker.as_mut() {
                pk.gif_cat = None;
                pk.query.clear();
                pk.gif_list.clear();
                pk.gif_loading = false;
                pk.gif_source.clear();
            }
            refresh_layers(app);
            data::focus("pkSearch");
        }
        "pk-gif-search" => {
            let q = app
                .picker
                .as_ref()
                .map(|p| p.query.clone())
                .unwrap_or_default();
            if let Some(pk) = app.picker.as_mut() {
                pk.gif_cat = None;
            }
            start_gif_search(app, q, None);
        }
        "pk-giffav" => {
            let idx: usize = id.parse().unwrap_or(9999);
            let in_fav_view =
                app.picker.as_ref().and_then(|p| p.gif_cat.as_deref()) == Some("__fav");
            let gif = if in_fav_view {
                app.state.gif_favs.get(idx).cloned()
            } else {
                app.picker
                    .as_ref()
                    .and_then(|p| p.gif_list.get(idx).cloned())
            };
            if let Some(g) = gif {
                let gid = g
                    .get("id")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                if let Some(pos) = app
                    .state
                    .gif_favs
                    .iter()
                    .position(|f| f.get("id").and_then(|v| v.as_str()) == Some(gid.as_str()))
                {
                    app.state.gif_favs.remove(pos);
                    app.toast("Removed from GIF favorites.", "☆");
                } else {
                    if app.state.gif_favs.len() >= 100 {
                        app.state.gif_favs.remove(0);
                    }
                    app.state.gif_favs.push(g);
                    app.toast("Saved to GIF favorites.", "⭐");
                }
                app.save();
                refresh_layers(app);
            }
        }
        "pk-gif" => {
            let idx: usize = id.parse().unwrap_or(9999);
            let in_fav_view =
                app.picker.as_ref().and_then(|p| p.gif_cat.as_deref()) == Some("__fav");
            let gif = if in_fav_view {
                app.state.gif_favs.get(idx).cloned()
            } else {
                app.picker
                    .as_ref()
                    .and_then(|p| p.gif_list.get(idx).cloned())
            };
            if let Some(g) = gif {
                let gif_obj = json!({
                    "id": g.get("id").cloned().unwrap_or(json!("")),
                    "source": g.get("source").cloned().unwrap_or(json!("offline")),
                    "label": g.get("label").cloned().unwrap_or(json!("GIF")),
                    "emo": g.get("emo").cloned().unwrap_or(json!("🎞️")),
                    "h": g.get("h").cloned().unwrap_or(json!(0)),
                    "url": g.get("url").cloned().unwrap_or(json!("")),
                    "prev": g.get("prev").cloned().unwrap_or(json!("")),
                    "w": g.get("w").cloned().unwrap_or(json!(0)),
                    "ht": g.get("ht").cloned().unwrap_or(json!(0))
                });
                app.picker = None;
                send_extra(app, json!({"gif": gif_obj}));
            }
        }
        "pk-sticker" => {
            app.picker = None;
            send_extra(app, json!({"sticker": id.clone()}));
        }
        "gif-open" => {
            // Find the offline GIF by id from the library.
            let gifs = offline_gifs(app, "", true);
            if let Some(g) = gifs
                .into_iter()
                .find(|g| g.get("id").and_then(|v| v.as_str()) == Some(id.as_str()))
            {
                open_modal(app, "gif-open", json!({"gif": g}));
            }
        }
        "gif-send-open" => {
            let gif = app.modal.as_ref().and_then(|m| m.data.get("gif")).cloned();
            app.modal = None;
            if let Some(g) = gif {
                send_extra(app, json!({"gif": g}));
            }
        }
        "open-inline-file" | "pick-file" => {
            open_file_picker("uploads", "fileInput", 5_000_000, "uploads")
        }

        // ----- Server operations -----
        "new-server" => open_modal(app, "new-server", json!({})),
        "create-server" => create_server(app),
        "create-poll" => create_poll(app),
        "remind" => {
            let mid = if !id.is_empty() {
                id.clone()
            } else {
                msg_id.clone()
            };
            let ch = if !ch_attr.is_empty() {
                ch_attr.clone()
            } else {
                key().unwrap_or_default()
            };
            open_modal(app, "remind", json!({"id": mid, "ch": ch}));
        }
        "remind-set" => {
            let mid = if !id.is_empty() {
                id.clone()
            } else {
                app.modal
                    .as_ref()
                    .and_then(|m| m.data.get("id"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string()
            };
            let ch = if !ch_attr.is_empty() {
                ch_attr.clone()
            } else {
                app.modal
                    .as_ref()
                    .and_then(|m| m.data.get("ch"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string()
            };
            let ms: f64 = el
                .map(|e| attr(e, "data-ms"))
                .unwrap_or_default()
                .parse()
                .unwrap_or(60000.0);
            if mid.is_empty() {
                app.modal = None;
                refresh_layers(app);
                return;
            }
            app.state.reminders.retain(|r| {
                let same = r.get("mid").and_then(|v| v.as_str()) == Some(mid.as_str());
                let open = !r.get("done").and_then(|v| v.as_bool()).unwrap_or(false)
                    && !r.get("notified").and_then(|v| v.as_bool()).unwrap_or(false);
                !(same && open)
            });
            app.state.reminders.push(json!({"id": format!("rm-{}", short(&data::uid(), 8)), "mid": mid, "ch": ch, "due": data::now_ms() + ms, "done": false, "notified": false}));
            app.modal = None;
            app.save();
            app.toast("Reminder set. Find it in Inbox → Reminders.", "⏰");
            refresh_layers(app);
        }
        "remind-del" => {
            app.state
                .reminders
                .retain(|r| r.get("id").and_then(|v| v.as_str()) != Some(id.as_str()));
            app.save();
            refresh_layers(app);
        }
        "remind-done" => {
            if let Some(r) = app
                .state
                .reminders
                .iter_mut()
                .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(id.as_str()))
            {
                r["done"] = json!(true);
            }
            app.save();
            refresh_layers(app);
        }
        "join-server" => {
            let pre = app
                .modal
                .as_ref()
                .and_then(|m| m.data.get("code"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let data = if pre.is_empty() {
                json!({})
            } else {
                json!({"code": pre})
            };
            open_modal(app, "join-server", data);
        }
        "join-server-submit" => {
            let mut code = data::input_value("joinCode").trim().to_string();
            if code.is_empty() {
                code = app
                    .modal
                    .as_ref()
                    .and_then(|m| m.data.get("code"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .trim()
                    .to_string();
            }
            if code.is_empty() {
                app.toast("Paste an invite link or code.", "🔗");
                return;
            }
            if !app.online.connected {
                app.toast("Not connected yet. Sign in to Online mode first.", "⏳");
                return;
            }
            online::send(app, json!({"t": "server.join", "code": code}));
            app.modal = None;
            refresh_layers(app);
        }
        "new-channel" => {
            let cat = id.clone();
            open_modal(app, "new-channel", json!({"cat": cat}));
        }
        "create-channel" => create_channel(app),
        "menu-item" => {}

        // ----- New features from the single-file app -----
        "vm-start" => {
            let Some(k) = key() else { return };
            if app.rec_key.is_empty() {
                app.rec_key = k;
                refresh(app);
                data::call_js("ccVoiceStart", &[]);
            }
        }
        "vm-cancel" => {
            app.rec_key.clear();
            data::call_js("ccVoiceCancel", &[]);
            refresh(app);
        }
        "vm-send" => {
            if app.rec_key.is_empty() {
                return;
            }
            data::call_js("ccVoiceStop", &[]);
        }
        "vm-play" => {
            let mid = if !id.is_empty() {
                id.clone()
            } else {
                el.map(|e| attr(e, "data-mid")).unwrap_or_default()
            };
            let Some(k) = key() else { return };
            let Some(v) = find_msg_value(app, &k, &mid).and_then(|m| m.get("voice").cloned())
            else {
                return;
            };
            let url = v
                .get("url")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string();
            if url.is_empty() {
                return;
            }
            if app.voice_playing.as_deref() == Some(mid.as_str()) {
                if app.voice_paused {
                    app.voice_paused = false;
                    data::call_js("ccVoiceResume", &[]);
                } else {
                    app.voice_paused = true;
                    data::call_js("ccVoicePause", &[]);
                }
                refresh(app);
            } else {
                app.stop_voice_playback();
                app.voice_playing = Some(mid.clone());
                app.voice_paused = false;
                data::call_js(
                    "ccVoicePlay",
                    &[
                        JsValue::from_str(&mid),
                        JsValue::from_str(&url),
                        JsValue::from_f64(app.vm_speed),
                    ],
                );
                refresh(app);
            }
        }
        "vm-speed" => {
            let rates = [1.0, 1.5, 2.0, 0.5];
            let idx = rates
                .iter()
                .position(|r| (r - app.vm_speed).abs() < 0.01)
                .unwrap_or(0);
            app.vm_speed = rates[(idx + 1) % rates.len()];
            data::call_js("ccVoiceSetRate", &[JsValue::from_f64(app.vm_speed)]);
            refresh(app);
        }
        "vm-seek" => {
            let mid = attr(el.unwrap(), "data-mid");
            let frac: f64 = attr(el.unwrap(), "data-frac").parse().unwrap_or(0.0);
            data::call_js(
                "ccVoiceSeek",
                &[JsValue::from_str(&mid), JsValue::from_f64(frac)],
            );
        }
        "mic-test" => {
            app.mic_test = !app.mic_test;
            data::call_js("ccMicTest", &[JsValue::from_bool(app.mic_test)]);
            refresh_layers(app);
        }
        "lightbox" => {
            let src = el.map(|e| attr(e, "src")).unwrap_or_default();
            let alt = el.map(|e| attr(e, "alt")).unwrap_or_default();
            if !src.is_empty() {
                open_modal(app, "lightbox", json!({"src": src, "alt": alt}));
            }
        }
        "reveal-att" => {
            let mid = el.map(|e| attr(e, "data-mid")).unwrap_or_default();
            let idx = el.map(|e| attr(e, "data-idx")).unwrap_or_default();
            app.revealed.insert(format!("{mid}:{idx}"));
            refresh(app);
        }
        "hide-att" => {
            let mid = el.map(|e| attr(e, "data-mid")).unwrap_or_default();
            let idx = el.map(|e| attr(e, "data-idx")).unwrap_or_default();
            app.revealed.remove(&format!("{mid}:{idx}"));
            refresh(app);
        }
        "up-spoiler" => {
            if let Ok(i) = attr(el.unwrap(), "data-idx").parse::<usize>() {
                if let Some(u) = app.uploads.get_mut(i) {
                    let cur = u.get("spoiler").and_then(|v| v.as_bool()).unwrap_or(false);
                    u["spoiler"] = json!(!cur);
                    refresh(app);
                }
            }
        }
        "forward" => {
            let mid = if !id.is_empty() {
                id.clone()
            } else {
                msg_id.clone()
            };
            let ch = if !ch_attr.is_empty() {
                ch_attr.clone()
            } else {
                key().unwrap_or_default()
            };
            if !mid.is_empty() && !ch.is_empty() {
                app.forward_picks.clear();
                open_modal(app, "forward", json!({"id": mid, "ch": ch}));
            }
        }
        "forward-pick" => {
            let draft: String = data::input_value("fwText").chars().take(500).collect();
            if let Some(m) = app.modal.as_mut() {
                if m.kind == "forward" {
                    m.data["text"] = json!(draft);
                }
            }
            if let Some(pos) = app.forward_picks.iter().position(|p| p == &id) {
                app.forward_picks.remove(pos);
            } else {
                app.forward_picks.push(id.clone());
            }
            refresh_layers(app);
        }
        "forward-send" => forward_send(app),
        "toggle-reply-ping" => {
            app.reply_ping = !app.reply_ping;
            refresh(app);
            data::focus("composer");
        }
        "mark-unread" => {
            let ch = if !ch_attr.is_empty() {
                ch_attr.clone()
            } else {
                key().unwrap_or_default()
            };
            let mid = if !id.is_empty() {
                id.clone()
            } else {
                msg_id.clone()
            };
            if ch.is_empty() {
                return;
            }
            let msgs = app.state.msgs(&ch);
            let pos = msgs
                .iter()
                .position(|m| m.get("id").and_then(|v| v.as_str()) == Some(mid.as_str()))
                .unwrap_or(0);
            if msgs.is_empty() {
                return;
            }
            let n = (msgs.len() - pos) as u64;
            let ts = msgs[pos]
                .get("ts")
                .and_then(|v| v.as_f64())
                .unwrap_or_else(data::now_ms);
            let first_mid = msgs[pos]
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            app.state.unread.insert(ch.clone(), json!(n));
            let info = json!({"mid": first_mid, "ts": ts, "n": n});
            let entry = app
                .state
                .extra
                .entry("unreadInfo".to_string())
                .or_insert_with(|| json!({}));
            if !entry.is_object() {
                *entry = json!({});
            }
            if let Some(o) = entry.as_object_mut() {
                o.insert(ch.clone(), info);
            }
            app.new_bar.insert(ch.clone(), (n, ts, first_mid));
            app.save();
            app.toast("Marked as unread.", "🔵");
            refresh(app);
        }
        "mark-read-bar" => {
            let ch = if !ch_attr.is_empty() {
                ch_attr.clone()
            } else {
                key().unwrap_or_default()
            };
            clear_unread_bar(app, &ch);
            app.save();
            refresh(app);
        }
        "jump-present" => {
            if let Some(ch) = key() {
                clear_unread_bar(app, &ch);
                app.save();
            }
            if let Some(d) = doc() {
                if let Some(m) = d.query_selector("#msgs").ok().flatten() {
                    m.set_scroll_top(m.scroll_height());
                }
            }
            refresh(app);
        }
        "read-all" => {
            app.read_all();
            app.save();
            app.toast("All channels marked as read.", "✅");
            refresh(app);
            refresh_layers(app);
        }
        "inbox-read" => {
            clear_unread_bar(app, &id);
            app.save();
            refresh(app);
            refresh_layers(app);
        }
        "rp-tab" => {
            app.profile_tab = id;
            refresh_layers(app);
        }
        "rp-go" => {
            app.overlay = None;
            app.open_server(&id);
        }
        "apps" => {
            app.apps_query.clear();
            open_modal(app, "app-launcher", json!({}));
        }
        "al-open" => {
            app.modal = None;
            app.toast(
                &format!("{} launched! (Demo preview — no app was opened.)", id),
                if emoji_attr.is_empty() {
                    "🚀"
                } else {
                    &emoji_attr
                },
            );
            refresh(app);
            refresh_layers(app);
        }
        "al-more" => {
            app.modal = None;
            app.overlay = Some(Overlay::Discover);
            app.discover_tab = "apps".into();
            app.discover_query.clear();
            refresh(app);
        }
        "nav-back" => app.nav_history(-1),
        "nav-forward" => app.nav_history(1),
        "guide-hello" => {
            let ch = app
                .cur_server_ref()
                .and_then(|s| s.get("categories"))
                .and_then(|c| c.as_array())
                .and_then(|cats| {
                    cats.iter()
                        .flat_map(|c| {
                            c.get("channels")
                                .and_then(|x| x.as_array())
                                .into_iter()
                                .flatten()
                        })
                        .find(|c| {
                            matches!(
                                c.get("type").and_then(|v| v.as_str()),
                                Some("text") | Some("announcement") | Some("forum")
                            )
                        })
                        .and_then(|c| c.get("id"))
                        .and_then(|v| v.as_str())
                        .map(String::from)
                });
            app.modal = None;
            app.overlay = None;
            if let Some(c) = ch {
                app.open_channel(&c);
                data::focus("composer");
            }
            refresh(app);
        }
        "guide-profile" => {
            app.modal = None;
            app.studio_pick = None;
            app.studio_pick_snap = None;
            app.studio_nitro = false;
            app.studio_nitro_snap = None;
            app.studio_tab = "profile".into();
            app.overlay = Some(Overlay::Studio);
            refresh(app);
        }
        other => {
            web_sys::console::warn_1(&JsValue::from_str(&format!(
                "ChudCord Classic: unhandled action {other}"
            )));
        }
    }
}

impl Picker {
    fn gf_clear(&mut self) {
        self.gif_list.clear();
        self.query.clear();
        self.gif_source.clear();
    }
}

// ---------------------------------------------------------------------------
// Sending, editing, reactions
// ---------------------------------------------------------------------------

fn apply_plugins(app: &App, raw: &str) -> String {
    let mut text = raw.to_string();
    if app.state.plugin_on("textReplace") {
        let rules = app.state.cfg_str(&["plugins", "textReplaceRules"]);
        for line in rules.lines() {
            if let Some((from, to)) = line.split_once("=>") {
                let from = from.trim();
                let to = to.trim();
                if !from.is_empty() {
                    text = text.replace(from, to);
                }
            }
        }
    }
    if app.state.plugin_on("clearUrls") {
        let mut out: Vec<String> = Vec::new();
        for word in text.split(' ') {
            if word.starts_with("http://") || word.starts_with("https://") {
                if let Some(q) = word.find('?') {
                    let base = &word[..q];
                    let params: Vec<&str> = word[q + 1..]
                        .split('&')
                        .filter(|p| {
                            let k = p.split('=').next().unwrap_or("");
                            !(k.starts_with("utm_")
                                || k == "fbclid"
                                || k == "gclid"
                                || k == "si"
                                || k == "igshid")
                        })
                        .collect();
                    out.push(if params.is_empty() {
                        base.to_string()
                    } else {
                        format!("{base}?{}", params.join("&"))
                    });
                } else {
                    out.push(word.to_string());
                }
            } else {
                out.push(word.to_string());
            }
        }
        text = out.join(" ");
    }
    text
}

fn send_outgoing(app: &mut App, key: &str, text: &str, extra: Option<Value>) {
    let mut msg = json!({"id": data::uid(), "authorId": "you", "ts": data::now_ms(), "text": text});
    if let Some(ext) = extra {
        if let (Some(dst), Some(src)) = (msg.as_object_mut(), ext.as_object()) {
            for (k, v) in src {
                dst.insert(k.clone(), v.clone());
            }
        }
    }
    if let Some(rid) = app.reply_to.clone() {
        msg["replyTo"] = json!(rid);
        msg["replyPing"] = json!(app.reply_ping);
    }
    if !app.uploads.is_empty() {
        msg["attachments"] = json!(app.uploads);
    }
    if app.silent_next {
        msg["silent"] = json!(true);
    }
    if app.is_online_channel(key) {
        let remote = online::to_remote(app, &msg);
        online::send_msg_op(app, key, json!({"t":"msg.create","msg": remote}));
    } else {
        // Local AutoMod for offline server channels.
        if let Some(srv) = app.state.channel_server(key).cloned() {
            let am = srv.get("automod").cloned().unwrap_or(json!({}));
            if am.get("enabled").and_then(|v| v.as_bool()).unwrap_or(false) {
                let lower = text.to_lowercase();
                let hit = am
                    .get("words")
                    .and_then(|v| v.as_array())
                    .map(|words| {
                        words
                            .iter()
                            .filter_map(|w| w.as_str())
                            .any(|w| !w.is_empty() && lower.contains(&w.to_lowercase()))
                    })
                    .unwrap_or(false);
                if hit {
                    let sname = srv
                        .get("name")
                        .and_then(|v| v.as_str())
                        .unwrap_or("this server");
                    let note = json!({"id": data::uid(), "authorId": "you", "ts": data::now_ms(), "text": format!("Your message was blocked by **AutoMod** in **{sname}** because it contains a word this server has blocked. Only you can see this."), "ephemeral": true});
                    app.state.push_msg(key, note);
                    app.drafts.remove(key);
                    set_input_value("composer", "");
                    app.toast("Your message was blocked by AutoMod.", "🛡️");
                    app.save();
                    return;
                }
            }
        }
        app.state.push_msg(key, msg);
    }
    app.drafts.remove(key);
    app.uploads.clear();
    app.reply_to = None;
    app.silent_next = false;
    clear_unread_bar(app, key);
    app.save();
}

fn send_current(app: &mut App) {
    let Some(key) = app.current_key() else { return };
    if let Some(mid) = app.editing.clone() {
        let text = {
            let v = data::input_value("composer");
            if v.trim().is_empty() {
                app.drafts.get(&key).cloned().unwrap_or_default()
            } else {
                v
            }
        };
        let text = apply_plugins(app, text.trim());
        if text.is_empty() {
            app.toast("Message cannot be empty.", "⚠️");
            return;
        }
        save_edit(app, &key, &mid, &text);
        set_input_value("composer", "");
        app.drafts.remove(&key);
        refresh(app);
        return;
    }
    let raw = {
        let v = data::input_value("composer");
        if v.is_empty() {
            app.drafts.get(&key).cloned().unwrap_or_default()
        } else {
            v
        }
    };
    let raw = raw.trim().to_string();
    if raw.is_empty() && app.uploads.is_empty() {
        return;
    }
    if raw.starts_with('/') && app.uploads.is_empty() && handle_command(app, &raw, &key) {
        return;
    }
    let text = apply_plugins(app, &raw);
    if text.chars().count() > 6000 {
        app.toast("Message is too long (6000 characters max).", "⚠️");
        return;
    }
    send_outgoing(app, &key, &text, None);
    set_input_value("composer", "");
    refresh(app);
}

fn handle_command(app: &mut App, raw: &str, key: &str) -> bool {
    let body = raw.trim_start_matches('/');
    let mut parts = body.splitn(2, char::is_whitespace);
    let cmd = parts.next().unwrap_or("").to_lowercase();
    let rest = parts.next().unwrap_or("").trim().to_string();
    match cmd.as_str() {
        "poll" => {
            open_modal(app, "new-poll", json!({}));
            true
        }
        "gif" => {
            app.drafts.remove(key);
            set_input_value("composer", "");
            open_picker_for(app, "composer", "", "gif", data::by_id("composer").as_ref());
            if let Some(pk) = app.picker.as_mut() {
                pk.query = rest.clone();
            }
            if !rest.is_empty() {
                start_gif_search(app, rest, None);
            } else {
                refresh_layers(app);
            }
            true
        }
        "shrug" | "tableflip" | "unflip" | "me" | "spoiler" => {
            let text = match cmd.as_str() {
                "shrug" => format!("{} ¯\\_(ツ)_/¯", rest).trim().to_string(),
                "tableflip" => format!("{} (╯°□°)╯︵ ┻━┻", rest).trim().to_string(),
                "unflip" => format!("{} ┬─┬ノ( º _ ºノ)", rest).trim().to_string(),
                "me" => format!("*{}*", rest),
                _ => format!("||{}||", rest),
            };
            send_outgoing(app, key, &text, None);
            set_input_value("composer", "");
            refresh(app);
            true
        }
        "help" | "" => {
            app.toast("Commands: /poll · /gif [query] · /me · /shrug · /spoiler · /tableflip · /unflip. Type @ to mention, :name: for custom emoji.", "💡");
            true
        }
        "status" => {
            app.overlay = Some(Overlay::Settings);
            app.settings_section = "account".into();
            refresh(app);
            true
        }
        "theme" => {
            if !rest.is_empty() && data::value("THEMES").get(&rest).is_some() {
                app.state.set_cfg(&["appearance", "theme"], json!(rest));
                app.apply_theme();
                app.save();
                app.toast(&format!("Theme set to {rest}."), "🎨");
                refresh(app);
            } else {
                app.toast(
                    "Usage: /theme <theme name>. Open Settings → Appearance to preview themes.",
                    "🎨",
                );
            }
            true
        }
        _ => {
            app.toast(&format!("Unknown command /{cmd}. Try /help."), "⚠️");
            true
        }
    }
}

fn save_edit(app: &mut App, cid: &str, mid: &str, text: &str) {
    if app.is_online_channel(cid) {
        online::send_msg_op(app, cid, json!({"t":"msg.edit","id": mid,"text": text}));
        app.editing = None;
        return;
    }
    if app.state.plugin_on("messageLogger") {
        let old = find_msg_value(app, cid, mid)
            .and_then(|m| m.get("text").and_then(|v| v.as_str()).map(String::from));
        if let Some(m) = app.state.msg_mut(cid, mid) {
            if !m.get("history").map(|v| v.is_array()).unwrap_or(false) {
                m["history"] = json!([]);
            }
            if let (Some(old), Some(h)) = (old, m.get_mut("history").and_then(|v| v.as_array_mut()))
            {
                h.push(json!({"text": old, "at": data::now_ms()}));
            }
        }
    }
    if let Some(m) = app.state.msg_mut(cid, mid) {
        m["text"] = json!(text);
        m["edited"] = json!(true);
    }
    app.editing = None;
    app.save();
}

fn delete_message(app: &mut App, cid: &str, mid: &str) {
    if app.is_online_channel(cid) {
        online::send_msg_op(app, cid, json!({"t":"msg.delete","id": mid}));
        app.menu = None;
        return;
    }
    let mine = find_msg_value(app, cid, mid)
        .map(|m| is_msg_mine(&m))
        .unwrap_or(false);
    let keep_logger = app.state.plugin_on("messageLogger") && !mine;
    let mut removed_text: Option<String> = None;
    if let Some(list) = app
        .state
        .messages
        .get_mut(cid)
        .and_then(|v| v.as_array_mut())
    {
        if keep_logger {
            if let Some(m) = list
                .iter_mut()
                .find(|m| m.get("id").and_then(|v| v.as_str()) == Some(mid))
            {
                m["deleted"] = json!(true);
            }
        } else if let Some(pos) = list
            .iter()
            .position(|m| m.get("id").and_then(|v| v.as_str()) == Some(mid))
        {
            removed_text = list[pos]
                .get("text")
                .and_then(|v| v.as_str())
                .map(|s| short(s, 60));
            list.remove(pos);
        }
    }
    let _ = removed_text;
    app.menu = None;
    app.save();
    app.toast(
        if keep_logger {
            "Message deleted (kept visible by MessageLogger)."
        } else {
            "Message deleted."
        },
        "🗑️",
    );
    refresh(app);
}

fn toggle_reaction(app: &mut App, cid: &str, mid: &str, emoji: &str, kind: &str) {
    if emoji.is_empty() || mid.is_empty() {
        return;
    }
    if online::send_msg_op(
        app,
        cid,
        json!({"t":"msg.react","id": mid,"kind": if kind == "burst" { "burst" } else { "reactions" },"emoji": emoji,"on": true}),
    ) {
        return;
    }
    let Some(m) = app.state.msg_mut(cid, mid) else {
        return;
    };
    if !m.get(kind).map(|v| v.is_object()).unwrap_or(false) {
        m[kind] = json!({});
    }
    if let Some(bag) = m.get_mut(kind).and_then(|v| v.as_object_mut()) {
        let mut list: Vec<Value> = bag
            .get(emoji)
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();
        if let Some(pos) = list.iter().position(|x| x.as_str() == Some("you")) {
            list.remove(pos);
            if list.is_empty() {
                bag.remove(emoji);
            } else {
                bag.insert(emoji.to_string(), Value::Array(list));
            }
        } else {
            if bag.len() >= 20 && !bag.contains_key(emoji) {
                app.toast("Reaction limit reached for this message.", "⚠️");
                return;
            }
            list.push(json!("you"));
            bag.insert(emoji.to_string(), Value::Array(list));
        }
    }
    app.save();
    refresh(app);
}

fn send_extra(app: &mut App, extra: Value) {
    let Some(key) = app.current_key() else { return };
    send_outgoing(app, &key, "", Some(extra));
    refresh(app);
}

// ---------------------------------------------------------------------------
// Picker + GIFs
// ---------------------------------------------------------------------------

fn open_picker_for(
    app: &mut App,
    mode: &str,
    target: &str,
    tab: &str,
    el: Option<&web_sys::Element>,
) {
    let mut x = 72.0;
    let mut y = 280.0;
    if let Some(e) = el {
        let r = e.get_bounding_client_rect();
        let win_w = web_sys::window()
            .and_then(|w| w.inner_width().ok())
            .and_then(|v| v.as_f64())
            .unwrap_or(1200.0);
        let win_h = web_sys::window()
            .and_then(|w| w.inner_height().ok())
            .and_then(|v| v.as_f64())
            .unwrap_or(800.0);
        let width = 430.0_f64.min(win_w - 16.0);
        let height = 430.0_f64.min(win_h - 16.0);
        x = (r.left() + r.width() / 2.0 - width / 2.0).clamp(8.0, (win_w - width - 8.0).max(8.0));
        y = if r.top() - height - 8.0 > 8.0 {
            r.top() - height - 8.0
        } else {
            (r.bottom() + 8.0).min(win_h - height - 8.0).max(8.0)
        };
    }
    app.picker = Some(Picker {
        mode: mode.to_string(),
        target: target.to_string(),
        tab: tab.to_string(),
        query: String::new(),
        gif_cat: None,
        gif_list: Vec::new(),
        gif_loading: false,
        gif_error: String::new(),
        gif_source: String::new(),
        x,
        y,
        collapsed: Default::default(),
    });
    app.menu = None;
    refresh_layers(app);
    data::focus("pkSearch");
}

fn offline_gifs(_app: &App, query: &str, trending: bool) -> Vec<Value> {
    let variants = ["", "!!", " energy", " mood", " (again)", " 🔁"];
    let q = query.trim().to_lowercase();
    let mut out = Vec::new();
    for c in data::arr("GIF_CATS") {
        let cq = c.get("q").and_then(|v| v.as_str()).unwrap_or("");
        let emo = c.get("emo").and_then(|v| v.as_str()).unwrap_or("🎞️");
        let base_h = c.get("h").and_then(|v| v.as_f64()).unwrap_or(0.0) as u32;
        for (i, v) in variants.iter().enumerate() {
            let label = format!("{}{}", cq.to_uppercase(), v.to_uppercase());
            if !q.is_empty()
                && !label.to_lowercase().contains(&q)
                && !cq.to_lowercase().contains(&q)
            {
                continue;
            }
            let h = (base_h + (i as u32) * 23) % 360;
            out.push(json!({"id": format!("off:{label}"), "source": "offline", "label": label, "emo": emo, "h": h, "q": cq}));
        }
    }
    if !trending && q.is_empty() {
        out.truncate(36);
    }
    out.truncate(60);
    out
}

fn start_gif_search(app: &mut App, query: String, cat: Option<String>) {
    let (q, trending) = match cat.as_deref() {
        Some("__trend") => (String::new(), true),
        Some(c) => (c.to_string(), false),
        None => (query.clone(), false),
    };
    let offline = offline_gifs(app, &q, trending);
    if let Some(pk) = app.picker.as_mut() {
        pk.tab = "gif".into();
        pk.query = query;
        pk.gif_list = offline;
        pk.gif_loading = true;
        pk.gif_source = "offline".into();
        pk.gif_cat = cat;
    } else {
        return;
    }
    refresh_layers(app);
    data::call_js(
        "ccFetchGifs",
        &[JsValue::from_str(&q), JsValue::from_bool(trending)],
    );
}

pub fn on_gif_result(app: &mut App, payload: &str) {
    let Ok(v) = serde_json::from_str::<Value>(payload) else {
        return;
    };
    let source = v
        .get("source")
        .and_then(|s| s.as_str())
        .unwrap_or("offline")
        .to_string();
    let list: Vec<Value> = v
        .get("list")
        .and_then(|l| l.as_array())
        .cloned()
        .unwrap_or_default();
    let Some(pk) = app.picker.as_mut() else {
        return;
    };
    if pk.tab != "gif" {
        return;
    }
    pk.gif_loading = false;
    if !list.is_empty() {
        let live: Vec<Value> = list
            .into_iter()
            .filter(|g| {
                g.get("url")
                    .and_then(|u| u.as_str())
                    .map(|u| !u.is_empty())
                    .unwrap_or(false)
            })
            .map(|mut g| {
                let label = g
                    .get("label")
                    .and_then(|v| v.as_str())
                    .unwrap_or("GIF")
                    .to_string();
                let hue = (label.len() * 47 + 120) % 360;
                if let Some(o) = g.as_object_mut() {
                    o.insert("emo".into(), json!("🎞️"));
                    o.insert("h".into(), json!(hue));
                    o.entry("url".to_string()).or_insert(json!(""));
                    o.entry("prev".to_string()).or_insert(json!(""));
                }
                g
            })
            .collect();
        if !live.is_empty() {
            pk.gif_list = live;
            pk.gif_source = source;
        }
    }
    refresh_layers(app);
}

// ---------------------------------------------------------------------------
// Context menus
// ---------------------------------------------------------------------------

pub fn on_context(app: &mut App, target: web_sys::Element, x: f64, y: f64) -> bool {
    // Message?
    if let Ok(Some(msg_el)) = target.closest(".msg[data-msg][data-ch]") {
        let mid = attr(&msg_el, "data-msg");
        let ch = attr(&msg_el, "data-ch");
        if !mid.is_empty() && !ch.is_empty() {
            if let Some(items) = message_menu_items(app, &ch, &mid) {
                app.picker = None;
                app.menu = Some(super::Menu { x, y, items });
                refresh_layers(app);
                return true;
            }
        }
    }
    // Channel?
    if let Ok(Some(ch_el)) = target.closest(".ch[data-id], .ccx-ch-wrap .ch[data-id]") {
        let cid = attr(&ch_el, "data-id");
        if let Some(items) = channel_menu_items(app, &cid) {
            app.menu = Some(super::Menu { x, y, items });
            refresh_layers(app);
            return true;
        }
    }
    // DM row?
    if let Ok(Some(dm_el)) = target.closest(".dm-row[data-id]") {
        let uid = attr(&dm_el, "data-id");
        let mut items = user_menu_items(app, &uid);
        let pinned = app.state.pinned_ch.contains(&format!("dm:{uid}"));
        items.push(mi(
            if pinned { "Unpin DM" } else { "Pin DM" },
            "pin",
            "pin-channel-toggle",
            &[("data-id", &format!("dm:{uid}"))],
        ));
        items.push(danger(mi(
            "Close DM",
            "x",
            "close-dm",
            &[("data-id", &uid)],
        )));
        app.menu = Some(super::Menu { x, y, items });
        refresh_layers(app);
        return true;
    }
    // Server header?
    if target.closest("#serverHead").ok().flatten().is_some()
        || target
            .closest("[data-ctx=\"server\"]")
            .ok()
            .flatten()
            .is_some()
    {
        if let Some(sid) = app.active_server.clone() {
            let items = server_menu_items(&sid);
            app.menu = Some(super::Menu { x, y, items });
            refresh_layers(app);
            return true;
        }
    }
    // Category?
    if let Ok(Some(cat_el)) = target.closest(".cat[data-id]") {
        let cid = attr(&cat_el, "data-id");
        let items = vec![
            mi(
                "Create Channel",
                "plus",
                "new-channel",
                &[("data-id", &cid)],
            ),
            mi(
                "Collapse/Expand",
                "chevDown",
                "toggle-cat",
                &[("data-id", &cid)],
            ),
        ];
        let mut items = items;
        items.push(danger(mi(
            "Delete Category",
            "trash",
            "delete-category",
            &[("data-id", &cid)],
        )));
        app.menu = Some(super::Menu { x, y, items });
        refresh_layers(app);
        return true;
    }
    // Member / friend / voice user?
    if let Ok(Some(user_el)) = target.closest(".mem[data-id], [data-ctx=\"friend\"][data-id], [data-ctx=\"voice-user\"][data-id], [data-act=\"profile\"][data-id]") {
        let uid = attr(&user_el, "data-id");
        if !uid.is_empty() && uid != "you" && app.users.contains_key(&uid) {
            let items = user_menu_items(app, &uid);
            app.menu = Some(super::Menu { x, y, items });
            refresh_layers(app);
            return true;
        }
    }
    false
}

fn message_menu_items(app: &App, ch: &str, mid: &str) -> Option<Vec<MenuItem>> {
    let m = find_msg_value(app, ch, mid)?;
    let mine = is_msg_mine(&m);
    let author = m
        .get("authorId")
        .or_else(|| m.get("author_id"))
        .and_then(|v| v.as_str())
        .unwrap_or("you")
        .to_string();
    let text = m
        .get("text")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let pinned = m.get("pinned").and_then(|v| v.as_bool()).unwrap_or(false);
    let attrs: Vec<(&str, &str)> = vec![("data-id", mid), ("data-ch", ch)];
    let mut items = vec![
        mi("Add Reaction", "smilePlus", "react-open", &attrs),
        mi("Add Super Reaction", "sparkle", "burst-open", &attrs),
        mi("Reply", "reply", "reply", &attrs),
        mi("Forward", "forward", "forward", &attrs),
    ];
    if mine {
        items.push(mi("Edit Message", "edit", "edit-msg", &attrs));
    }
    items.push(mi(
        if pinned {
            "Unpin Message"
        } else {
            "Pin Message"
        },
        "pin",
        "pin-toggle",
        &attrs,
    ));
    items.push(mi("Create Thread", "thread", "thread-from-msg", &attrs));
    items.push(mi("Remind Me", "clock", "remind", &attrs));
    if !text.is_empty() {
        items.push(mi(
            "Copy Text",
            "copy",
            "copy-text",
            &[("data-text", &text)],
        ));
    }
    items.push(mi(
        "Copy Message ID",
        "id",
        "copy-text",
        &[("data-text", mid)],
    ));
    items.push(mi("Mark Unread", "mail", "mark-unread", &attrs));
    items.push(mi(
        "View Profile",
        "user",
        "profile",
        &[("data-id", &author)],
    ));
    let owner = app
        .active_server
        .as_deref()
        .map(|s| server_owner(app, s))
        .unwrap_or(false);
    if mine || owner {
        items.push(danger(mi("Delete Message", "trash", "delete-msg", &attrs)));
    }
    Some(items)
}

fn channel_menu_items(app: &App, cid: &str) -> Option<Vec<MenuItem>> {
    if cid.is_empty() {
        return None;
    }
    let Some(ch) = app.state.channel(cid) else {
        // Could be a DM row.
        return None;
    };
    let cname = ch.get("name").and_then(|v| v.as_str()).unwrap_or("channel");
    let muted = app
        .state
        .muted
        .get(cid)
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let pinned = app.state.pinned_ch.iter().any(|x| x == cid);
    let mut items = vec![
        mi("Open Channel", "hash", "open-channel", &[("data-id", cid)]),
        mi("Edit Channel", "gear", "edit-channel", &[("data-id", cid)]),
        mi("Create Thread", "thread", "new-thread", &[("data-id", cid)]),
        mi(
            if pinned {
                "Unpin Channel"
            } else {
                "Pin Channel"
            },
            "pin",
            "pin-channel-toggle",
            &[("data-id", cid)],
        ),
        mi(
            if muted {
                "Unmute Channel"
            } else {
                "Mute Channel"
            },
            if muted { "bell" } else { "bellOff" },
            "toggle-mute",
            &[("data-id", cid)],
        ),
        mi(
            "Copy Channel Name",
            "copy",
            "copy-text",
            &[("data-text", cname)],
        ),
        mi("Mark as Unread", "mail", "mark-unread", &[("data-ch", cid)]),
    ];
    if server_owner(app, app.active_server.as_deref().unwrap_or("")) || app.active_server.is_some()
    {
        items.push(danger(mi(
            "Delete Channel",
            "trash",
            "delete-channel",
            &[("data-id", cid)],
        )));
    }
    Some(items)
}

fn server_menu_items(sid: &str) -> Vec<MenuItem> {
    vec![
        mi("Invite People", "invite", "invite", &[("data-id", sid)]),
        mi(
            "Server Settings",
            "gear",
            "server-settings",
            &[("data-id", sid)],
        ),
        mi("Create Channel", "plus", "new-channel", &[("data-id", "")]),
        mi("Create Category", "folder", "new-category", &[]),
        mi("Create Role", "shield", "new-role", &[]),
        mi("Server Boosts", "boost", "boost", &[]),
        mi("Events", "calendar", "events", &[]),
        mi("Server Guide", "book", "guide", &[]),
        mi("Copy Server ID", "copy", "copy-text", &[("data-text", sid)]),
        danger(mi("Leave Server", "logout", "ss-leave", &[])),
        danger(mi("Delete Server", "trash", "ss-delete", &[])),
    ]
}

fn user_menu_items(app: &App, uid: &str) -> Vec<MenuItem> {
    let mut items = vec![
        mi("Profile", "user", "profile", &[("data-id", uid)]),
        mi("Message", "chat", "open-dm", &[("data-id", uid)]),
    ];
    if app.state.friends.contains(&uid.to_string()) {
        items.push(mi(
            "Remove Friend",
            "x",
            "friend-remove",
            &[("data-id", uid)],
        ));
    } else {
        items.push(mi("Add Friend", "plus", "friend-add", &[("data-id", uid)]));
    }
    items.push(mi("Edit Note", "edit", "edit-note", &[("data-id", uid)]));
    items.push(mi(
        "Copy User ID",
        "copy",
        "copy-text",
        &[("data-text", uid)],
    ));
    if app.state.blocked.contains(&uid.to_string()) {
        items.push(mi("Unblock", "check", "unblock", &[("data-id", uid)]));
    } else {
        items.push(danger(mi("Block", "lock", "block", &[("data-id", uid)])));
    }
    items
}

fn friend_add(app: &mut App, uid: &str) {
    if uid.is_empty() || uid == "you" {
        return;
    }
    if app.state.blocked.contains(&uid.to_string()) {
        app.toast("Unblock this user first.", "🚫");
        return;
    }
    if app.state.friends.contains(&uid.to_string()) {
        app.toast("You're already friends with that user!", "✅");
        return;
    }
    if app
        .state
        .pending
        .iter()
        .any(|p| p.get("id").and_then(|v| v.as_str()) == Some(uid))
    {
        app.toast("You already have a pending request with this user.", "📮");
        return;
    }
    if app.online.connected && app.online.users.contains(uid) {
        online::send(app, json!({"t":"friend.request","uid": uid}));
        return;
    }
    if app.online.connected {
        let uname = app.user_username(uid);
        online::send(app, json!({"t":"friend.request","username": uname}));
        return;
    }
    if super::state::is_removed_user(uid) {
        app.toast("That username is not available.", "🔍");
        return;
    }
    app.state.pending.push(json!({"id": uid, "dir": "out"}));
    app.save();
    app.toast(
        &format!("Friend request sent to {}.", app.user_name(uid)),
        "📮",
    );
    refresh(app);
}

// ---------------------------------------------------------------------------
// Forms: servers, channels, modals
// ---------------------------------------------------------------------------

/// Give every category and channel a fresh id so two servers never share channel keys.
fn unique_cats(cats: Value, suf: &str) -> Value {
    let Some(arr) = cats.as_array() else {
        return cats;
    };
    Value::Array(
        arr.iter()
            .enumerate()
            .map(|(ci, c)| {
                let mut cat = c.clone();
                cat["id"] = json!(format!("cat-{}-{}", ci + 1, suf));
                if let Some(chs) = c.get("channels").and_then(|v| v.as_array()) {
                    let list: Vec<Value> = chs
                        .iter()
                        .enumerate()
                        .map(|(i, ch)| {
                            let mut chn = ch.clone();
                            let base = ch.get("id").and_then(|v| v.as_str()).unwrap_or("ch");
                            chn["id"] = json!(format!("{}-{}-{}", base, i + 1, suf));
                            chn
                        })
                        .collect();
                    cat["channels"] = Value::Array(list);
                }
                cat
            })
            .collect(),
    )
}

fn create_server(app: &mut App) {
    let name = data::input_value("m-name")
        .trim()
        .chars()
        .take(100)
        .collect::<String>();
    if name.is_empty() {
        app.toast("Server name is required.", "⚠️");
        return;
    }
    let icon = data::input_value("m-icon")
        .trim()
        .chars()
        .take(8)
        .collect::<String>();
    let template = data::select_value("m-template");
    let sid = format!("s-{}", short(&data::uid(), 10));
    let (cats, roles, emojis, desc) = server_template(&template);
    let tag = format!(
        "{}{}",
        sid.rsplit('-').next().unwrap_or("x"),
        short(&data::uid(), 2)
    );
    let cats = unique_cats(cats, &tag);
    let srv = json!({
        "id": sid, "name": name, "icon": if icon.is_empty() { "🦀".to_string() } else { icon }, "color": "#5865f2",
        "description": desc, "owner": "you", "members": ["you"], "boosts": 0, "boostAvail": 2, "defNotif": "all",
        "automod": {"enabled": false, "words": [], "links": ""}, "everyonePerms": {"send": true, "react": true, "attach": true, "embed": true, "pin": true},
        "sysChannel": "welcome", "createdAt": data::now_ms(), "categories": cats, "roles": roles,
        "memberRoles": {"you": []}, "emojis": emojis, "stickers": [], "sounds": [{"name": "ping", "emoji": "🔔", "kind": "ping"}],
        "invite": format!("inv-{}", short(&data::uid(), 6)), "rules": ["Be kind to each other.", "No spam."], "bans": [], "boostLog": []
    });
    // Fix sys channel to an actual channel id from the template.
    let sys_id = srv
        .get("categories")
        .and_then(|c| c.as_array())
        .and_then(|a| a.first())
        .and_then(|c| c.get("channels"))
        .and_then(|c| c.as_array())
        .and_then(|a| a.first())
        .and_then(|ch| ch.get("id"))
        .and_then(|v| v.as_str())
        .map(String::from)
        .unwrap_or_default();
    let mut srv = srv;
    srv["sysChannel"] = json!(sys_id);
    let welcome_id = sys_id.clone();
    app.state.servers.push(srv);
    app.state.order.push(json!(sid));
    app.state.push_msg(&welcome_id, json!({"id": data::uid(), "authorId": "you", "ts": data::now_ms(), "text": format!("Welcome to **{name}**! This server was created in ChudCord Classic."), "pinned": true}));
    online::create_remote_server(app, &sid);
    app.modal = None;
    app.save();
    app.open_server(&sid);
    data::play_tone("fanfare");
    app.toast(&format!("Created {name}."), "🎉");
}

fn server_template(template: &str) -> (Value, Value, Value, String) {
    let ch = |id: &str, name: &str, ctype: &str, topic: &str| -> Value {
        let mut c = json!({"id": id, "name": name, "type": ctype, "topic": topic});
        if ctype == "forum" {
            c["tags"] = json!(["general", "help", "showcase"]);
        }
        if ctype == "stage" {
            c["stage"] = json!(true);
        }
        c
    };
    let roles = json!([
        {"id": "r-mod", "name": "Moderator", "color": "#5aa9ff", "hoist": true, "pos": 3},
        {"id": "r-member", "name": "Member", "color": "#23a55a", "hoist": false, "pos": 1}
    ]);
    let emojis = json!([{"name": "crabparty", "emoji": "🦀"}]);
    match template {
        "community" => (
            json!([
                {"id": "welcome", "name": "Information", "channels": [ch("welcome", "welcome", "rules", "Read the rules and say hi."), ch("announcements", "announcements", "announcement", "News and updates.")]},
                {"id": "text", "name": "Community", "channels": [ch("general", "general", "text", "Talk about anything."), ch("introductions", "introductions", "text", "Introduce yourself!"), ch("forum", "community-forum", "forum", "Share posts and start discussions.")]},
                {"id": "voice", "name": "Voice", "channels": [ch("lounge", "Lounge", "voice", "Hang out and talk."), ch("stage", "Town Hall", "stage", "Community talks and events.")]}
            ]),
            roles,
            emojis,
            "A community server with rules, announcements, a forum and a stage.".into(),
        ),
        "gaming" => (
            json!([
                {"id": "welcome", "name": "Information", "channels": [ch("welcome", "welcome", "text", "Welcome to the squad!"), ch("announcements", "announcements", "announcement", "Game news and updates.")]},
                {"id": "text", "name": "Gaming", "channels": [ch("general", "general", "text", "Talk games and hang out."), ch("lfg", "looking-for-group", "text", "Find people to play with."), ch("clips", "clips-and-highlights", "text", "Post your best plays.")]},
                {"id": "voice", "name": "Voice", "channels": [ch("lounge", "Game Night", "voice", "Squad voice chat."), ch("duo", "Duo Queue", "voice", "Ranked duo.")]}
            ]),
            roles,
            emojis,
            "A gaming server with LFG, clips and voice channels.".into(),
        ),
        "study" => (
            json!([
                {"id": "welcome", "name": "Information", "channels": [ch("welcome", "welcome", "text", "Welcome! Grab a subject and start studying."), ch("announcements", "announcements", "announcement", "Session schedule.")]},
                {"id": "text", "name": "Study", "channels": [ch("general", "general", "text", "Say hi and share goals."), ch("notes", "notes-and-resources", "text", "Share notes and links."), ch("questions", "questions", "forum", "Ask for help with a subject.")]},
                {"id": "voice", "name": "Focus Rooms", "channels": [ch("focus", "Focus Room", "voice", "Silent Pomodoro focus room."), ch("group", "Group Study", "voice", "Study together.")]}
            ]),
            roles,
            emojis,
            "A study group with focus rooms and a questions forum.".into(),
        ),
        "art" => (
            json!([
                {"id": "welcome", "name": "Information", "channels": [ch("welcome", "welcome", "text", "Welcome to the art corner!"), ch("announcements", "announcements", "announcement", "Challenges and events.")]},
                {"id": "text", "name": "Art", "channels": [ch("general", "general", "text", "Chat about art."), ch("showcase", "showcase", "forum", "Post your art with a tag."), ch("feedback", "feedback", "text", "Ask for friendly feedback.")]},
                {"id": "voice", "name": "Voice", "channels": [ch("lounge", "Art Lounge", "voice", "Draw together.")]}
            ]),
            roles,
            emojis,
            "An art server with a forum showcase and challenges.".into(),
        ),
        _ => (
            json!([
                {"id": "text", "name": "Text Channels", "channels": [ch("general", "general", "text", "Talk about anything.")]},
                {"id": "voice", "name": "Voice Channels", "channels": [ch("lounge", "Voice Lounge", "voice", "Hang out and talk.")]}
            ]),
            roles,
            emojis,
            "A fresh server ready for your friends.".into(),
        ),
    }
}

fn create_channel(app: &mut App) {
    let Some(sid) = app.active_server.clone() else {
        return;
    };
    let name = slug(&data::input_value("m-name"), 32);
    if name.is_empty() {
        app.toast("Channel name is required.", "⚠️");
        return;
    }
    let ctype = data::select_value("m-type");
    let ctype = if ctype.is_empty() {
        "text".into()
    } else {
        ctype
    };
    let cat_id = data::select_value("m-cat");
    let new_id = format!("c-{}", short(&data::uid(), 10));
    let mut ch = json!({"id": new_id, "name": name, "type": ctype, "topic": ""});
    if ctype == "announcement" || ctype == "rules" {
        ch["topic"] = json!(if ctype == "rules" {
            "Server rules."
        } else {
            "Announcements."
        });
    }
    if ctype == "forum" {
        ch["tags"] = json!(["general", "help", "showcase"]);
    }
    if ctype == "stage" {
        ch["stage"] = json!(true);
    }
    if let Some(srv) = app.state.server_mut(&sid) {
        if !srv.get("categories").map(|v| v.is_array()).unwrap_or(false) {
            srv["categories"] = json!([]);
        }
        if let Some(cats) = srv.get_mut("categories").and_then(|c| c.as_array_mut()) {
            if cats.is_empty() {
                cats.push(json!({"id": "cat-text", "name": if ctype == "voice" || ctype == "stage" { "Voice Channels" } else { "Text Channels" }, "channels": []}));
            }
            let idx = cats
                .iter()
                .position(|c| c.get("id").and_then(|v| v.as_str()) == Some(cat_id.as_str()))
                .unwrap_or_else(|| {
                    if ctype == "voice" || ctype == "stage" {
                        cats.iter()
                            .position(|c| {
                                c.get("name")
                                    .and_then(|v| v.as_str())
                                    .map(|n| n.to_lowercase().contains("voice"))
                                    .unwrap_or(false)
                            })
                            .unwrap_or(0)
                    } else {
                        0
                    }
                });
            if let Some(cat) = cats.get_mut(idx) {
                if !cat.get("channels").map(|v| v.is_array()).unwrap_or(false) {
                    cat["channels"] = json!([]);
                }
                if let Some(arr) = cat.get_mut("channels").and_then(|c| c.as_array_mut()) {
                    arr.push(ch);
                }
            }
        }
    }
    online::push_server(app, &sid);
    app.save();
    app.modal = None;
    app.toast(&format!("Created channel #{name}."), "✨");
    if ctype == "voice" || ctype == "stage" {
        refresh(app);
    } else {
        let overlay_was_settings = app.overlay == Some(Overlay::ServerSettings);
        if overlay_was_settings {
            refresh(app);
        } else {
            app.overlay = None;
            app.open_channel(&new_id);
        }
    }
}

fn create_discover_server(app: &mut App, sid: &str, name: &str, emoji: &str, desc: &str) {
    let (cats, roles, emojis, _) = server_template("community");
    let tag = short(&data::uid(), 6);
    let cats = unique_cats(cats, &tag);
    let mut srv = json!({
        "id": sid, "name": name, "icon": if emoji.is_empty() { "🌐".to_string() } else { emoji.to_string() }, "color": "#5865f2",
        "description": desc, "owner": "you", "members": ["you"], "boosts": 1, "boostAvail": 2, "defNotif": "all",
        "automod": {"enabled": false, "words": [], "links": ""}, "everyonePerms": {"send": true, "react": true, "attach": true, "embed": true, "pin": true},
        "sysChannel": "welcome", "createdAt": data::now_ms(), "categories": cats, "roles": roles,
        "memberRoles": {"you": []}, "emojis": emojis, "stickers": [],
        "sounds": [{"name": "ding", "emoji": "🔔", "kind": "ding"}], "invite": format!("{}-{}", slug(name, 12), short(&data::uid(), 4)),
        "rules": ["Be kind.", "Follow the channel topic."], "bans": [], "boostLog": []
    });
    let first_ch = srv
        .get("categories")
        .and_then(|c| c.as_array())
        .and_then(|a| a.first())
        .and_then(|c| c.get("channels"))
        .and_then(|c| c.as_array())
        .and_then(|a| a.first())
        .and_then(|ch| ch.get("id"))
        .and_then(|v| v.as_str())
        .unwrap_or("general")
        .to_string();
    let gen_ch = srv
        .get("categories")
        .and_then(|c| c.as_array())
        .and_then(|a| a.get(1))
        .and_then(|c| c.get("channels"))
        .and_then(|c| c.as_array())
        .and_then(|a| a.first())
        .and_then(|ch| ch.get("id"))
        .and_then(|v| v.as_str())
        .unwrap_or("general")
        .to_string();
    srv["sysChannel"] = json!(first_ch);
    app.state.servers.push(srv);
    app.state.order.push(json!(sid));
    app.state.messages.insert(first_ch.clone(), json!([]));
    app.state.push_msg(&first_ch, json!({"id": data::uid(), "authorId": "you", "ts": data::now_ms(), "text": format!("**{name}** is now part of your server list. This community is a local demo with friendly faces to try every feature."), "pinned": true}));
    app.state.messages.insert(gen_ch.clone(), json!([
        {"id": data::uid(), "authorId": "you", "ts": data::now_ms() - 300000.0, "text": format!("Welcome to **{name}**! 🎉 This is your demo community.")},
        {"id": data::uid(), "authorId": "you", "ts": data::now_ms() - 120000.0, "text": "Say hi in chat, or start a thread in the forum!"}
    ]));
    app.state
        .last_channel
        .insert(sid.to_string(), json!(gen_ch));
    online::create_remote_server(app, sid);
    app.save();
}

// ---------------------------------------------------------------------------
// Confirm actions
// ---------------------------------------------------------------------------

fn run_confirmed(app: &mut App, act_name: &str, id: &str) {
    let Some(sid) = app.active_server.clone() else {
        if act_name == "reset-settings" {
            reset_settings(app);
        }
        refresh_layers(app);
        return;
    };
    match act_name {
        "reset-settings" => reset_settings(app),
        "leave-server" => {
            let name = app
                .state
                .server(id)
                .and_then(|s| s.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or("the server")
                .to_string();
            if app.online.connected && app.online.remote_servers.contains(id) {
                online::leave_remote_server(app, id);
            }
            remove_server_local(app, id);
            app.overlay = None;
            app.toast(&format!("Left {name}."), "👋");
            refresh(app);
        }
        "delete-server" => {
            let name = app
                .state
                .server(id)
                .and_then(|s| s.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or("the server")
                .to_string();
            if app.online.connected && app.online.remote_servers.contains(id) {
                online::delete_remote_server(app, id);
            }
            remove_server_local(app, id);
            app.overlay = None;
            app.toast(&format!("Deleted {name}."), "🗑️");
            refresh(app);
        }
        "delete-channel" => {
            let cname = app
                .state
                .channel(id)
                .and_then(|c| c.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or("channel")
                .to_string();
            if let Some(srv) = app.state.server_mut(sid.as_str()) {
                if let Some(cats) = srv.get_mut("categories").and_then(|c| c.as_array_mut()) {
                    for cat in cats.iter_mut() {
                        if let Some(chs) = cat.get_mut("channels").and_then(|c| c.as_array_mut()) {
                            chs.retain(|ch| ch.get("id").and_then(|v| v.as_str()) != Some(id));
                        }
                    }
                }
            }
            app.state.messages.remove(id);
            app.state.unread.remove(id);
            app.state.pinned_ch.retain(|x| x != id);
            if app.voice.channel.as_deref() == Some(id) {
                app.voice.channel = None;
            }
            if app.active_channel.as_deref() == Some(id) {
                app.active_channel = app.state.active_channel_for(&sid);
            }
            online::push_server(app, &sid);
            app.save();
            app.toast(&format!("Deleted #{cname}."), "🗑️");
            refresh(app);
        }
        "delete-role" => {
            if let Some(srv) = app.state.server_mut(sid.as_str()) {
                if let Some(roles) = srv.get_mut("roles").and_then(|r| r.as_array_mut()) {
                    roles.retain(|r| r.get("id").and_then(|v| v.as_str()) != Some(id));
                }
                if let Some(mr) = srv.get_mut("memberRoles").and_then(|m| m.as_object_mut()) {
                    for (_, v) in mr.iter_mut() {
                        if let Some(arr) = v.as_array_mut() {
                            arr.retain(|x| x.as_str() != Some(id));
                        }
                    }
                }
            }
            online::push_server(app, &sid);
            app.save();
            app.toast("Role deleted.", "🗑️");
            refresh(app);
        }
        "delete-category" => {
            let mut removed_ids: Vec<String> = Vec::new();
            if let Some(srv) = app.state.server_mut(sid.as_str()) {
                if let Some(cats) = srv.get_mut("categories").and_then(|c| c.as_array_mut()) {
                    if let Some(pos) = cats
                        .iter()
                        .position(|c| c.get("id").and_then(|v| v.as_str()) == Some(id))
                    {
                        let cat = cats.remove(pos);
                        if let Some(chs) = cat.get("channels").and_then(|c| c.as_array()) {
                            for ch in chs {
                                if let Some(cid) = ch.get("id").and_then(|v| v.as_str()) {
                                    removed_ids.push(cid.to_string());
                                }
                            }
                        }
                    }
                }
            }
            for cid in &removed_ids {
                app.state.messages.remove(cid);
                app.state.unread.remove(cid);
            }
            if app
                .active_channel
                .as_deref()
                .map(|c| removed_ids.iter().any(|r| r == c))
                .unwrap_or(false)
            {
                app.active_channel = app.state.active_channel_for(&sid);
            }
            online::push_server(app, &sid);
            app.save();
            app.toast("Category deleted.", "🗑️");
            refresh(app);
        }
        "member-kick" => {
            if let Some(srv) = app.state.server_mut(sid.as_str()) {
                if let Some(members) = srv.get_mut("members").and_then(|m| m.as_array_mut()) {
                    members.retain(|m| m.as_str() != Some(id));
                }
                if let Some(mr) = srv.get_mut("memberRoles").and_then(|m| m.as_object_mut()) {
                    mr.remove(id);
                }
            }
            online::push_server(app, &sid);
            app.save();
            app.toast(&format!("Kicked {}.", app.user_name(id)), "👢");
            refresh(app);
        }
        _ => refresh_layers(app),
    }
}

fn remove_server_local(app: &mut App, sid: &str) {
    if let Some(srv) = app.state.server(sid).cloned() {
        if let Some(cats) = srv.get("categories").and_then(|c| c.as_array()) {
            for ch in cats.iter().flat_map(|c| {
                c.get("channels")
                    .and_then(|x| x.as_array())
                    .into_iter()
                    .flatten()
            }) {
                if let Some(cid) = ch.get("id").and_then(|v| v.as_str()) {
                    app.state.messages.remove(cid);
                    app.state.unread.remove(cid);
                    if app.voice.channel.as_deref() == Some(cid) {
                        app.voice.channel = None;
                    }
                }
            }
        }
    }
    app.state
        .servers
        .retain(|s| s.get("id").and_then(|v| v.as_str()) != Some(sid));
    app.state.order.retain(|x| x.as_str() != Some(sid));
    for f in app.state.folders.iter_mut() {
        if let Some(arr) = f.get_mut("servers").and_then(|v| v.as_array_mut()) {
            arr.retain(|x| x.as_str() != Some(sid));
        }
    }
    app.online.remote_servers.remove(sid);
    if app.active_server.as_deref() == Some(sid) {
        app.active_server = None;
        app.active_channel = None;
        app.thread_open = None;
    }
    app.save();
}

fn reset_settings(app: &mut App) {
    let name = app.state.cfg_str(&["profile", "name"]);
    let username = app.state.cfg_str(&["profile", "username"]);
    let mut cfg = data::value("DEFAULT_CONFIG");
    cfg["profile"]["name"] = json!(name);
    cfg["profile"]["username"] = json!(username);
    app.state.config = cfg;
    app.apply_theme();
    app.save();
    app.toast("Settings reset to defaults.", "🔄");
    refresh(app);
}

// ---------------------------------------------------------------------------
// Studio data + boost helpers
// ---------------------------------------------------------------------------

// ---- Profile Studio pickers, Nitro preview and Surprise Me ----

fn stp_cancel(app: &mut App) {
    if app.studio_pick.is_none() {
        return;
    }
    if let Some(snap) = app.studio_pick_snap.take() {
        if let Some(p) = snap.get("profile") {
            if p.is_object() {
                app.state.set_cfg(&["profile"], p.clone());
            }
        }
        if let Some(st) = snap.get("studio") {
            app.state.extra.insert("studio".into(), st.clone());
            data::storage_set("chudcord-profile-studio-v1", &st.to_string());
        }
    }
    app.studio_pick = None;
    online::push_profile(app);
    app.save();
    refresh_layers(app);
}

fn stp_exit_nitro(app: &mut App, to_nitro: bool) {
    if let Some(snap) = app.studio_nitro_snap.take() {
        if snap.is_object() {
            app.state.set_cfg(&["profile"], snap);
        }
    }
    app.studio_nitro = false;
    app.studio_pick = None;
    app.studio_pick_snap = None;
    online::push_profile(app);
    app.save();
    if to_nitro {
        app.overlay = Some(Overlay::Nitro);
        refresh(app);
    } else {
        refresh_layers(app);
    }
}

fn rnd(n: usize) -> usize {
    if n == 0 {
        0
    } else {
        ((js_sys::Math::random() * n as f64) as usize) % n
    }
}

fn pick_idx(list: &str, start: usize) -> String {
    let a = data::arr(list);
    if a.len() <= start {
        return a
            .first()
            .and_then(|x| x.get(0))
            .and_then(|v| v.as_str())
            .unwrap_or("none")
            .to_string();
    }
    let i = start + rnd(a.len() - start);
    a[i].get(0)
        .and_then(|v| v.as_str())
        .unwrap_or("none")
        .to_string()
}

const NAME_COLORS: &[&str] = &[
    "#ffffff", "#3ba55d", "#3b82f6", "#8b5cf6", "#eb459e", "#ed4245", "#f0b232", "#f0743e",
];

fn random_name_colors() -> (String, String) {
    let i = rnd(NAME_COLORS.len());
    let c1 = NAME_COLORS[i];
    let c2 = pages::STUDIO_COLOR_PALETTE[(i + 4) % pages::STUDIO_COLOR_PALETTE.len()];
    (c1.to_string(), c2.to_string())
}

fn stp_save_games(app: &mut App, st: Value) {
    app.state.extra.insert("studio".into(), st.clone());
    data::storage_set("chudcord-profile-studio-v1", &st.to_string());
    app.save();
}

fn stp_pick(app: &mut App, id: &str) {
    let Some(kind) = app.studio_pick.clone() else {
        return;
    };
    match kind.as_str() {
        "name" => {
            if let Some(f) = id.strip_prefix("font:") {
                app.state.set_cfg(&["profile", "nameFont"], json!(f));
            } else if let Some(fx) = id.strip_prefix("fx:") {
                app.state.set_cfg(&["profile", "nameEffect"], json!(fx));
            } else if let Some(c) = id.strip_prefix("col:") {
                let i = NAME_COLORS
                    .iter()
                    .position(|x| x.eq_ignore_ascii_case(c))
                    .unwrap_or(0);
                let c2 = pages::STUDIO_COLOR_PALETTE[(i + 4) % pages::STUDIO_COLOR_PALETTE.len()];
                app.state.set_cfg(&["profile", "nameC1"], json!(c));
                app.state.set_cfg(&["profile", "nameC2"], json!(c2));
            }
        }
        "theme" => {
            if id == "none" {
                app.state.set_cfg(&["profile", "themeOn"], json!(false));
            } else if let Some(rest) = id.strip_prefix("pair:") {
                let mut it = rest.splitn(2, ':');
                let p = it.next().unwrap_or("#1e3a8a");
                let s = it.next().unwrap_or("#be185d");
                app.state.set_cfg(&["profile", "themeOn"], json!(true));
                app.state.set_cfg(&["profile", "themeP"], json!(p));
                app.state.set_cfg(&["profile", "themeS"], json!(s));
            }
        }
        "effect" => app.state.set_cfg(&["profile", "profileEffect"], json!(id)),
        "frame" => app.state.set_cfg(&["profile", "frame"], json!(id)),
        "deco" => app.state.set_cfg(&["profile", "decoration"], json!(id)),
        "nameplate" => app.state.set_cfg(&["profile", "nameplate"], json!(id)),
        "games" => {
            if let Some(g) = id.strip_prefix("game:") {
                let mut st = pages::studio_data(app);
                let mut games: Vec<String> = st
                    .get("games")
                    .and_then(|v| v.as_array())
                    .map(|a| {
                        a.iter()
                            .filter_map(|x| x.as_str().map(String::from))
                            .collect()
                    })
                    .unwrap_or_default();
                if let Some(pos) = games.iter().position(|x| x.eq_ignore_ascii_case(g)) {
                    games.remove(pos);
                } else {
                    games.push(g.to_string());
                }
                st["games"] = json!(games);
                stp_save_games(app, st);
            }
        }
        _ => {}
    }
    if kind != "games" {
        online::push_profile(app);
        app.save();
    }
    refresh_layers(app);
}

fn stp_surprise(app: &mut App) {
    let Some(kind) = app.studio_pick.clone() else {
        return;
    };
    match kind.as_str() {
        "name" => {
            let f = pick_idx("NAME_FONTS", 1);
            let fx = pick_idx("NAME_EFFECTS", 1);
            let (c1, c2) = random_name_colors();
            app.state.set_cfg(&["profile", "nameFont"], json!(f));
            app.state.set_cfg(&["profile", "nameEffect"], json!(fx));
            app.state.set_cfg(&["profile", "nameC1"], json!(c1));
            app.state.set_cfg(&["profile", "nameC2"], json!(c2));
        }
        "theme" => {
            let i = rnd(pages::STUDIO_THEME_PRESETS.len());
            let (_, p, s) = pages::STUDIO_THEME_PRESETS[i];
            app.state.set_cfg(&["profile", "themeOn"], json!(true));
            app.state.set_cfg(&["profile", "themeP"], json!(p));
            app.state.set_cfg(&["profile", "themeS"], json!(s));
        }
        "effect" => {
            let v = pick_idx("PROFILE_EFFECTS", 1);
            app.state.set_cfg(&["profile", "profileEffect"], json!(v));
        }
        "frame" => {
            let v = pick_idx("FRAMES", 1);
            app.state.set_cfg(&["profile", "frame"], json!(v));
        }
        "deco" => {
            let v = pick_idx("DECORATIONS", 1);
            app.state.set_cfg(&["profile", "decoration"], json!(v));
        }
        "nameplate" => {
            let v = pick_idx("NAMEPLATES", 1);
            app.state.set_cfg(&["profile", "nameplate"], json!(v));
        }
        "games" => {
            let catalog: Vec<&str> = pages::STUDIO_GAME_LIST.iter().map(|(n, _, _)| *n).collect();
            let mut chosen: Vec<String> = Vec::new();
            let mut guard = 0;
            while chosen.len() < 4 && guard < 200 {
                guard += 1;
                let n = catalog[rnd(catalog.len())];
                if !chosen.iter().any(|x| x == n) {
                    chosen.push(n.to_string());
                }
            }
            let mut st = pages::studio_data(app);
            st["games"] = json!(chosen);
            stp_save_games(app, st);
        }
        _ => return,
    }
    if kind != "games" {
        online::push_profile(app);
        app.save();
    }
    app.toast("Surprise! A new look was picked for you.", "🎲");
    refresh_layers(app);
}

fn st_surprise(app: &mut App) {
    let deco = pick_idx("DECORATIONS", 1);
    let frame = pick_idx("FRAMES", 1);
    let effect = pick_idx("PROFILE_EFFECTS", 1);
    let nf = pick_idx("NAME_FONTS", 1);
    let nx = pick_idx("NAME_EFFECTS", 1);
    let (c1, c2) = random_name_colors();
    let i = rnd(pages::STUDIO_THEME_PRESETS.len());
    let (_, tp, ts) = pages::STUDIO_THEME_PRESETS[i];
    app.state.set_cfg(&["profile", "decoration"], json!(deco));
    app.state.set_cfg(&["profile", "frame"], json!(frame));
    app.state
        .set_cfg(&["profile", "profileEffect"], json!(effect));
    app.state.set_cfg(&["profile", "nameFont"], json!(nf));
    app.state.set_cfg(&["profile", "nameEffect"], json!(nx));
    app.state.set_cfg(&["profile", "nameC1"], json!(c1));
    app.state.set_cfg(&["profile", "nameC2"], json!(c2));
    app.state.set_cfg(&["profile", "themeOn"], json!(true));
    app.state.set_cfg(&["profile", "themeP"], json!(tp));
    app.state.set_cfg(&["profile", "themeS"], json!(ts));
    app.toast("Surprise! A new look was picked for you.", "🎲");
}

fn save_studio(app: &mut App, st: &Value) {
    app.state.extra.insert("studio".into(), st.clone());
    data::storage_set("chudcord-profile-studio-v1", &st.to_string());
    app.save();
    app.toast("Studio saved.", "💾");
}

fn boost_level(boosts: u64) -> u64 {
    if boosts >= 14 {
        3
    } else if boosts >= 7 {
        2
    } else if boosts >= 2 {
        1
    } else {
        0
    }
}

fn boost_avail(app: &App, sid: &str) -> u64 {
    app.state
        .extra
        .get("boostAvail")
        .and_then(|v| v.get(sid))
        .and_then(|v| v.as_u64())
        .unwrap_or_else(|| {
            app.state
                .server(sid)
                .and_then(|s| s.get("boostAvail"))
                .and_then(|v| v.as_u64())
                .unwrap_or(2)
        })
}

fn set_boost_avail(app: &mut App, sid: &str, n: u64) {
    if !app
        .state
        .extra
        .get("boostAvail")
        .map(|v| v.is_object())
        .unwrap_or(false)
    {
        app.state.extra.insert("boostAvail".into(), json!({}));
    }
    if let Some(map) = app
        .state
        .extra
        .get_mut("boostAvail")
        .and_then(|v| v.as_object_mut())
    {
        map.insert(sid.to_string(), json!(n));
    }
}

// ---------------------------------------------------------------------------
// Modals: poll
// ---------------------------------------------------------------------------

pub fn create_poll(app: &mut App) {
    let question = data::input_value("m-name")
        .trim()
        .chars()
        .take(200)
        .collect::<String>();
    let mut answers: Vec<Value> = Vec::new();
    for oid in ["m-o1", "m-o2", "m-o3", "m-o4"] {
        let v = data::input_value(oid)
            .trim()
            .chars()
            .take(80)
            .collect::<String>();
        if !v.is_empty() {
            answers.push(json!({"t": v, "e": "", "v": []}));
        }
    }
    if question.is_empty() || answers.len() < 2 {
        app.toast("A poll needs a question and at least two options.", "⚠️");
        return;
    }
    let Some(key) = app.current_key() else { return };
    let extra = json!({"poll": {"q": question, "answers": answers, "ends": (data::now_ms() + 86_400_000.0) as i64}});
    send_outgoing(app, &key, "", Some(extra));
    app.modal = None;
    refresh(app);
}

// ---------------------------------------------------------------------------
// Inputs, changes, keys
// ---------------------------------------------------------------------------

pub fn on_input(app: &mut App, target: web_sys::Element) {
    let id = target.id();
    if id == "composer" {
        let val = input_el_value(&target);
        if let Some(key) = app.current_key() {
            app.drafts.insert(key.clone(), val.clone());
            if app.is_online_channel(&key) {
                let rk = online::remote_key(app, &key);
                if let Some(ws) = &app.online.ws {
                    if ws.ready_state() == web_sys::WebSocket::OPEN {
                        let _ = ws.send_with_str(&json!({"t":"typing","ch": rk}).to_string());
                    }
                }
            }
        }
        if let Some(t) = target.dyn_ref::<web_sys::HtmlTextAreaElement>() {
            let _ = t.style().set_property("height", "auto");
            let h = (t.scroll_height() as u32).clamp(44, 220);
            let _ = t.style().set_property("height", &format!("{h}px"));
        }
        return;
    }
    if id == "pkSearch" {
        let val = input_el_value(&target);
        let tab = app
            .picker
            .as_ref()
            .map(|p| p.tab.clone())
            .unwrap_or_default();
        if let Some(pk) = app.picker.as_mut() {
            pk.query = val;
        }
        if tab == "gif" {
            // GIF search runs on Enter or after a short pause.
            let q = app
                .picker
                .as_ref()
                .map(|p| p.query.clone())
                .unwrap_or_default();
            spawn_local(async move {
                sleep_ms(450).await;
                super::with_app(|a| {
                    let still = a
                        .picker
                        .as_ref()
                        .map(|p| p.tab == "gif" && p.query == q && p.gif_cat.is_none())
                        .unwrap_or(false);
                    if still && !q.trim().is_empty() {
                        start_gif_search(a, q.clone(), None);
                    }
                });
            });
        } else {
            // Emoji / sticker search: redraw the picker body and keep focus.
            refresh_layers(app);
            if let Some(el) = data::by_id("pkSearch") {
                if let Some(inp) = el.dyn_ref::<web_sys::HtmlInputElement>() {
                    let _ = inp.focus();
                    let len = inp.value().len() as u32;
                    let _ = inp.set_selection_range(len, len);
                }
            }
        }
        return;
    }
    if id == "ssTag" {
        let clean: String = input_el_value(&target)
            .to_uppercase()
            .chars()
            .filter(|c| c.is_ascii_alphanumeric())
            .take(4)
            .collect();
        if let Some(inp) = target.dyn_ref::<web_sys::HtmlInputElement>() {
            if inp.value() != clean {
                inp.set_value(&clean);
            }
        }
        if let Some(sid) = app.active_server.clone() {
            let boosts = app
                .state
                .server(&sid)
                .and_then(|s| s.get("boosts"))
                .and_then(|v| v.as_u64())
                .unwrap_or(0);
            if boosts < pages::TAG_BOOST_NEED {
                return;
            }
            let old = app
                .state
                .server(&sid)
                .and_then(|s| s.get("tag"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if old != clean {
                if let Some(srv) = app.state.server_mut(&sid) {
                    srv["tag"] = json!(clean);
                }
                app.save();
            }
            let icon = app
                .state
                .server(&sid)
                .and_then(|s| s.get("tagIcon"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let name = app
                .state
                .server(&sid)
                .and_then(|s| s.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or("Server")
                .to_string();
            if let Some(el) = doc().and_then(|d| {
                d.query_selector(".ss-tag-preview .srv-card-name")
                    .ok()
                    .flatten()
            }) {
                el.set_inner_html(&format!(
                    "<b>{}</b>{}",
                    data::esc(&name),
                    pages::tag_pill_html(&clean, &icon)
                ));
            }
        }
        return;
    }
    if id == "alSearch" {
        let val = input_el_value(&target);
        app.apps_query = val;
        if let Some(body) = data::by_id("alBody") {
            body.set_inner_html(&pages::app_launcher_body(app));
        }
        return;
    }
    if id == "channelSearchInput" {
        // Search runs when pressing Enter or the Search button.
        return;
    }
    if id == "discoverSearch" || id == "shopSearch" || id == "badgeSearch" {}
}

async fn sleep_ms(ms: u32) {
    let promise = js_sys::Promise::new(&mut |resolve, _reject| {
        if let Some(w) = web_sys::window() {
            let _ = w.set_timeout_with_callback_and_timeout_and_arguments_0(&resolve, ms as i32);
        }
    });
    let _ = wasm_bindgen_futures::JsFuture::from(promise).await;
}

pub fn on_change(app: &mut App, target: web_sys::Element) {
    let id = target.id();
    let change = attr(&target, "data-change");
    let path = attr(&target, "data-path");
    if change.is_empty() && path.is_empty() {
        let _ = id;
        return;
    }
    if change == "studio" {
        let mut st = pages::studio_data(app);
        if let Some(k) = path.strip_prefix("favoriteGame") {
            let _ = k;
            st["favoriteGame"] = json!(input_el_value(&target)
                .trim()
                .chars()
                .take(40)
                .collect::<String>());
            save_studio(app, &st);
            refresh_layers(app);
        }
        return;
    }
    if change == "ss-tag" {
        if let Some(sid) = app.active_server.clone() {
            let boosts = app
                .state
                .server(&sid)
                .and_then(|s| s.get("boosts"))
                .and_then(|v| v.as_u64())
                .unwrap_or(0);
            if boosts >= pages::TAG_BOOST_NEED {
                let clean: String = input_el_value(&target)
                    .to_uppercase()
                    .chars()
                    .filter(|c| c.is_ascii_alphanumeric())
                    .take(4)
                    .collect();
                if let Some(srv) = app.state.server_mut(&sid) {
                    srv["tag"] = json!(clean);
                }
                online::push_server(app, &sid);
                app.save();
            }
        }
        return;
    }
    if path.starts_with("ss.") {
        // Server overview fields are read on Save Changes.
        return;
    }
    let parts: Vec<&str> = path.split('.').collect();
    let val = match change.as_str() {
        "text" | "textarea" | "select" => {
            let mut v = input_el_value(&target).trim().to_string();
            if path == "profile.name" {
                v = short(&v, 32);
                if v.is_empty() {
                    v = "You".into();
                }
            } else if path == "profile.username" {
                v = v
                    .to_lowercase()
                    .chars()
                    .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '.')
                    .take(32)
                    .collect();
                if v.is_empty() {
                    v = "you".into();
                }
            } else if path == "profile.pronouns" {
                v = short(&v, 40);
            } else if path == "profile.clan" {
                v = v
                    .to_uppercase()
                    .chars()
                    .filter(|c| c.is_ascii_alphanumeric())
                    .take(4)
                    .collect();
            } else if path == "profile.customEmoji" {
                v = short(&v, 8);
            } else if path == "profile.customText" {
                v = short(&v, 80);
            } else if path == "profile.bio" {
                v = short(&v, 300);
            } else if path == "plugins.textReplaceRules" {
                v = short(&v, 4000);
            } else if path == "quickCss" {
                v = short(&v, 20000);
            }
            json!(v)
        }
        "color" => {
            let v = input_el_value(&target);
            if !is_hex(&v) {
                return;
            }
            json!(v)
        }
        "range" => {
            let n: f64 = input_el_value(&target).parse().unwrap_or(16.0);
            json!(n.round() as i64)
        }
        _ => return,
    };
    app.state.set_cfg(&parts, val);
    if parts.first() == Some(&"appearance") || path == "quickCss" {
        app.apply_theme();
    }
    if parts.first() == Some(&"profile") {
        online::push_profile(app);
    }
    app.save();
    refresh(app);
}

pub fn on_key(app: &mut App, ev: &web_sys::KeyboardEvent) -> bool {
    let key = ev.key();
    if key == "Escape" {
        if app.menu.is_some() {
            app.menu = None;
            refresh_layers(app);
            return true;
        }
        if app.picker.is_some() {
            app.picker = None;
            refresh_layers(app);
            return true;
        }
        if app.studio_pick.is_some() {
            stp_cancel(app);
            return true;
        }
        if app.overlay == Some(Overlay::Studio) && app.studio_nitro {
            stp_exit_nitro(app, false);
            return true;
        }
        if app.modal.is_some() {
            app.modal = None;
            if app.overlay.is_none() {
                refresh(app);
            } else {
                refresh_layers(app);
            }
            return true;
        }
        if app.overlay.is_some() {
            close_overlay(app);
            return true;
        }
        return false;
    }
    let target = ev
        .target()
        .and_then(|t| t.dyn_into::<web_sys::Element>().ok());
    let target_id = target.as_ref().map(|t| t.id()).unwrap_or_default();
    if (ev.ctrl_key() || ev.meta_key()) && key.eq_ignore_ascii_case("k") {
        open_modal(app, "quick-switch", json!({}));
        return true;
    }
    if key == "Enter" {
        if target_id == "composer" {
            if ev.shift_key() {
                return false;
            }
            send_current(app);
            return true;
        }
        if target_id == "pkSearch" {
            let tab = app
                .picker
                .as_ref()
                .map(|p| p.tab.clone())
                .unwrap_or_default();
            app.picker = app.picker.clone();
            if tab == "gif" {
                let q = target.as_ref().map(input_el_value).unwrap_or_default();
                start_gif_search(app, q, None);
                return true;
            }
            return true;
        }
        if target_id == "channelSearchInput" {
            app.search_query = target
                .as_ref()
                .map(input_el_value)
                .unwrap_or_default()
                .trim()
                .to_string();
            app.overlay = Some(Overlay::Search);
            refresh(app);
            return true;
        }
        if target_id == "discoverSearch" {
            app.discover_query = target
                .as_ref()
                .map(input_el_value)
                .unwrap_or_default()
                .trim()
                .to_string();
            refresh_layers(app);
            return true;
        }
        if target_id == "shopSearch" {
            app.shop_query = target
                .as_ref()
                .map(input_el_value)
                .unwrap_or_default()
                .trim()
                .to_string();
            app.shop_tab = "browse".into();
            app.shop_page = 0;
            refresh_layers(app);
            return true;
        }
        if target_id == "badgeSearch" {
            app.badges_query = target
                .as_ref()
                .map(input_el_value)
                .unwrap_or_default()
                .trim()
                .to_string();
            refresh_layers(app);
            return true;
        }
        if target_id == "addFriendInput" {
            act(app, "add-friend-submit", None, false);
            return true;
        }
        if target_id == "newDmSearch" {
            act(app, "new-dm-search", None, false);
            return true;
        }
    }
    if key == "/" && target_id == "composer" {
        // Let the slash typed in the composer stay; hint commands.
        let cur = data::input_value("composer");
        if cur.is_empty() {
            app.toast(
                "Type /poll, /gif [query], /me, /shrug, /spoiler or /help.",
                "💡",
            );
        }
    }
    false
}

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------

fn open_file_picker(scope: &str, input_id: &str, max_bytes: u32, mode: &str) {
    let scope = scope.to_string();
    let input_id = input_id.to_string();
    let cb = Closure::once_into_js(move |res: JsValue| {
        let payload = if let Some(s) = res.as_string() {
            s
        } else {
            serde_wasm_bindgen::from_value::<Value>(res)
                .map(|v| v.to_string())
                .unwrap_or_else(|_| "{}".into())
        };
        super::cc_file_cb(scope.clone(), payload);
    });
    let func = if mode == "text" {
        "ccReadText"
    } else if mode == "uploads" {
        "ccReadUploads"
    } else {
        "ccReadFile"
    };
    let args: Vec<JsValue> = if mode == "text" {
        vec![
            JsValue::from_str(&input_id),
            JsValue::from_f64(max_bytes as f64),
            cb,
        ]
    } else if mode == "uploads" {
        vec![cb, JsValue::from_f64(max_bytes as f64)]
    } else {
        vec![
            JsValue::from_str(&input_id),
            JsValue::from_f64(max_bytes as f64),
            cb,
        ]
    };
    let global = js_sys::global();
    if let Ok(f) = js_sys::Reflect::get(&global, &JsValue::from_str(func)) {
        if let Ok(f) = f.dyn_into::<js_sys::Function>() {
            let _ = f.apply(&JsValue::NULL, &js_sys::Array::from_iter(args));
        }
    }
}

pub fn on_file_result(app: &mut App, scope: &str, payload: &str) {
    let scope_base = scope.split(':').next().unwrap_or(scope);
    let Ok(obj) = serde_json::from_str::<Value>(payload) else {
        app.toast("Could not read that file.", "⚠️");
        return;
    };
    if let Some(err) = obj.get("error").and_then(|v| v.as_str()) {
        app.toast(err, "⚠️");
        return;
    }
    if scope_base == "uploads" {
        let list = obj.as_array().cloned().unwrap_or_default();
        let mut added = 0;
        for item in list {
            if let Some(err) = item.get("error").and_then(|v| v.as_str()) {
                app.toast(err, "⚠️");
                continue;
            }
            let url = item.get("url").and_then(|v| v.as_str()).unwrap_or("");
            if url.is_empty() {
                continue;
            }
            if app.uploads.len() >= 10 {
                app.toast("You can attach up to 10 files at once.", "⚠️");
                break;
            }
            let name = item
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("file")
                .chars()
                .take(80)
                .collect::<String>();
            let atype = item
                .get("type")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let size = item.get("size").and_then(|v| v.as_f64()).unwrap_or(0.0);
            app.uploads.push(
                json!({"name": name, "type": atype, "size": size, "url": url, "spoiler": false}),
            );
            added += 1;
        }
        if added > 0 {
            app.toast(
                &format!(
                    "Attached {added} file{}.",
                    if added == 1 { "" } else { "s" }
                ),
                "📎",
            );
            refresh(app);
            data::focus("composer");
        }
        return;
    }
    match scope_base {
        "avatar" => {
            let url = obj.get("url").and_then(|v| v.as_str()).unwrap_or("");
            if url.starts_with("data:image/") && url.len() <= 300_000 {
                app.state.set_cfg(&["profile", "avatarImg"], json!(url));
                online::push_profile(app);
                app.save();
                app.toast("Avatar updated.", "🖼️");
                refresh(app);
            } else {
                app.toast("Use a small image file (under ~290 KB).", "⚠️");
            }
        }
        "banner" => {
            let url = obj.get("url").and_then(|v| v.as_str()).unwrap_or("");
            let size = obj.get("size").and_then(|v| v.as_f64()).unwrap_or(0.0);
            if url.starts_with("data:image/") && size <= 2_000_000.0 {
                app.state.set_cfg(&["profile", "bannerImg"], json!(url));
                online::push_profile(app);
                app.save();
                app.toast("Banner updated.", "🖼️");
                refresh(app);
            } else {
                app.toast("Use an image under 2 MB for the banner.", "⚠️");
            }
        }
        "backup" => {
            let text = obj.get("text").and_then(|v| v.as_str()).unwrap_or("");
            match serde_json::from_str::<Value>(text) {
                Err(e) => app.toast(&format!("That backup is not valid JSON: {e}"), "⚠️"),
                Ok(parsed) => {
                    // Accept the old single-file export ({app, state}) and a plain saved state.
                    let wrapped = parsed.get("app").and_then(|x| x.as_str())
                        == Some("rustcord-web")
                        && parsed.get("state").map(|x| x.is_object()).unwrap_or(false);
                    let mut s = if wrapped {
                        parsed.get("state").cloned().unwrap_or(Value::Null)
                    } else {
                        parsed
                    };
                    if wrapped {
                        if let Some(o) = s.as_object_mut() {
                            o.insert("v".into(), json!(2));
                        }
                    }
                    if s.get("v").and_then(|x| x.as_u64()) != Some(2) {
                        app.toast("That file is not a ChudCord Classic backup.", "⚠️");
                    } else {
                        super::state::fix_keys(&mut s);
                        match serde_json::from_value::<super::state::State>(s) {
                            Ok(mut st) => {
                                st.normalize();
                                app.state = st;
                                app.online.remote_servers.clear();
                                app.thread_open = None;
                                app.voice.channel = None;
                                app.init_route();
                                app.overlay = None;
                                app.modal = None;
                                app.apply_theme();
                                app.save();
                                refresh(app);
                                app.toast("Backup imported.", "💾");
                            }
                            Err(_) => app.toast("That backup file could not be loaded.", "⚠️"),
                        }
                    }
                }
            }
        }
        _ => {}
    }
}
// ---------------------------------------------------------------------------
// Helpers for the features from the single-file app
// ---------------------------------------------------------------------------

fn stop_mic(app: &mut App) {
    if app.mic_test {
        app.mic_test = false;
        data::call_js("ccMicTest", &[JsValue::from_bool(false)]);
    }
}

fn mark_guide_invited(app: &mut App, sid: &str) {
    if let Some(srv) = app.state.server_mut(sid) {
        if let Some(o) = srv.as_object_mut() {
            let g = o.entry("guide".to_string()).or_insert_with(|| json!({}));
            if !g.is_object() {
                *g = json!({});
            }
            if let Some(go) = g.as_object_mut() {
                go.insert("invited".to_string(), json!(true));
            }
        }
    }
    app.save();
}

fn clear_unread_bar(app: &mut App, ch: &str) {
    if ch.is_empty() {
        return;
    }
    app.new_bar.remove(ch);
    app.state.clear_unread(ch);
    if let Some(o) = app
        .state
        .extra
        .get_mut("unreadInfo")
        .and_then(|v| v.as_object_mut())
    {
        o.remove(ch);
    }
}

fn forward_send(app: &mut App) {
    let picks = app.forward_picks.clone();
    if picks.is_empty() {
        return;
    }
    let extra_text = data::input_value("fwText")
        .trim()
        .chars()
        .take(500)
        .collect::<String>();
    let (mid, ch) = app
        .modal
        .as_ref()
        .map(|m| {
            (
                m.data
                    .get("id")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string(),
                m.data
                    .get("ch")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string(),
            )
        })
        .unwrap_or_default();
    let Some(m) = find_msg_value(app, &ch, &mid) else {
        app.modal = None;
        app.forward_picks.clear();
        app.toast("That message is no longer available.", "⚠️");
        refresh(app);
        return;
    };
    let author = m
        .get("authorId")
        .or_else(|| m.get("author_id"))
        .and_then(|v| v.as_str())
        .unwrap_or("you")
        .to_string();
    let mut fwd = json!({
        "id": mid,
        "chId": ch,
        "authorId": author,
        "ts": m.get("ts").cloned().unwrap_or(json!(data::now_ms())),
        "text": m.get("text").cloned().unwrap_or(json!("")),
    });
    for k in ["attachments", "gif", "sticker", "poll"] {
        if let Some(v) = m.get(k) {
            if !v.is_null() {
                fwd[k] = v.clone();
            }
        }
    }
    let mut sent = 0usize;
    for target in &picks {
        let msg = json!({"id": data::uid(), "authorId": "you", "ts": data::now_ms(), "text": extra_text.clone(), "forward": fwd.clone()});
        if app.is_online_channel(target) {
            let remote = online::to_remote(app, &msg);
            online::send_msg_op(app, target, json!({"t": "msg.create", "msg": remote}));
        } else {
            app.state.push_msg(target, msg);
        }
        sent += 1;
    }
    app.forward_picks.clear();
    app.modal = None;
    app.save();
    app.toast(
        &format!(
            "Message forwarded to {sent} place{}.",
            if sent == 1 { "" } else { "s" }
        ),
        "↪️",
    );
    refresh(app);
}

/// Callback from the JS voice helpers (`ccVoiceStart`, `ccVoicePlay`, `ccMicTest`).
pub fn on_voice_result(app: &mut App, payload: &str) {
    let Ok(v) = serde_json::from_str::<Value>(payload) else {
        return;
    };
    match v.get("type").and_then(|x| x.as_str()).unwrap_or("") {
        "error" => {
            let msg = v
                .get("msg")
                .and_then(|x| x.as_str())
                .unwrap_or("Voice message failed.")
                .to_string();
            app.rec_key.clear();
            app.toast(&msg, "⚠️");
            refresh(app);
        }
        "recorded" => {
            let url = v
                .get("url")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string();
            let dur = v.get("dur").and_then(|x| x.as_f64()).unwrap_or(0.0);
            let wave = v.get("wave").cloned().unwrap_or(json!([]));
            let key = std::mem::take(&mut app.rec_key);
            if key.is_empty() {
                refresh(app);
                return;
            }
            if url.is_empty() {
                app.toast("Could not save that voice message.", "⚠️");
                refresh(app);
                return;
            }
            send_outgoing(
                app,
                &key,
                "",
                Some(json!({"voice": {"url": url, "dur": dur, "wave": wave}})),
            );
            app.toast("Voice message sent.", "🎤");
            refresh(app);
        }
        "ended" => {
            app.voice_playing = None;
            app.voice_paused = false;
            refresh(app);
        }
        "mic-error" => {
            let msg = v
                .get("msg")
                .and_then(|x| x.as_str())
                .unwrap_or("Microphone error.")
                .to_string();
            app.mic_test = false;
            app.toast(&msg, "⚠️");
            refresh_layers(app);
        }
        "call-mic-ok" => {
            if app.voice.announce_mic {
                app.voice.announce_mic = false;
                if app.voice.channel.is_some() && !app.voice.muted {
                    app.toast("Microphone unmuted.", "🎤");
                    refresh(app);
                }
            }
        }
        "call-mic-error" => {
            app.voice.announce_mic = false;
            if app.voice.channel.is_some() {
                let msg = v
                    .get("msg")
                    .and_then(|x| x.as_str())
                    .unwrap_or("The microphone could not be started. You are muted.")
                    .to_string();
                app.voice.muted = true;
                app.toast(&msg, "⚠️");
                refresh(app);
            }
        }
        "screen-started" => {
            let pending = app.voice.pending.clone();
            app.voice.pending.clear();
            if pending == "live" {
                app.voice.live = true;
                app.toast("You are live! Your screen streams in this call.", "🔴");
                data::play_tone("fanfare");
            } else if pending == "screen" {
                app.voice.screen = true;
                app.toast("Screen sharing started.", "🖥️");
            }
            refresh(app);
        }
        "screen-error" => {
            app.voice.pending.clear();
            let msg = v
                .get("msg")
                .and_then(|x| x.as_str())
                .unwrap_or("Screen share could not start.")
                .to_string();
            app.toast(&msg, "⚠️");
            refresh(app);
        }
        "screen-ended" => {
            app.voice.pending.clear();
            let was = app.voice.screen || app.voice.live;
            app.voice.screen = false;
            app.voice.live = false;
            if was {
                app.toast("Screen share stopped.", "🖥️");
            }
            refresh(app);
        }
        _ => {}
    }
}

// ---------------------------------------------------------------------------
// Composer formatting toolbar
// ---------------------------------------------------------------------------

fn utf16_to_byte(s: &str, idx: usize) -> usize {
    let mut u = 0usize;
    for (bi, ch) in s.char_indices() {
        if u >= idx {
            return bi;
        }
        u += ch.len_utf16();
    }
    s.len()
}

fn byte_to_utf16(s: &str, bi: usize) -> usize {
    s[..bi.min(s.len())].encode_utf16().count()
}

/// Show the markdown toolbar above the composer while text is selected.
pub fn update_format_bar(_app: &mut App) {
    let Some(host) = data::by_id("fmtBarHost") else {
        return;
    };
    let Some(d) = doc() else { return };
    let ta = d
        .get_element_by_id("composer")
        .and_then(|e| e.dyn_into::<web_sys::HtmlTextAreaElement>().ok());
    let Some(ta) = ta else {
        if !host.inner_html().is_empty() {
            host.set_inner_html("");
        }
        return;
    };
    let active = d.active_element().map(|e| e.id()).unwrap_or_default();
    let s = ta.selection_start().ok().flatten().unwrap_or(0);
    let e = ta.selection_end().ok().flatten().unwrap_or(0);
    if active != "composer" || s == e {
        if !host.inner_html().is_empty() {
            host.set_inner_html("");
        }
        return;
    }
    if host.inner_html().contains("fmt-bar") {
        return;
    }
    let btn = |mark: &str, label: &str, tip: &str| {
        format!(
            r#"<button type="button" data-fmt="{}" data-tip="{}" aria-label="{}">{}</button>"#,
            mark, tip, tip, label
        )
    };
    let html = format!(
        r#"<div class="fmt-bar">{}{}{}{}{}{}{}<span style="width:1px;height:16px;background:var(--border);margin:0 2px"></span></div>"#,
        btn("**", "<b>B</b>", "Bold"),
        btn("*", "<i>I</i>", "Italic"),
        btn("~~", "<s>S</s>", "Strikethrough"),
        btn("`", "<code>&lt;/&gt;</code>", "Inline code"),
        btn("||", "Spoiler", "Spoiler"),
        btn("> ", "Quote", "Quote"),
        btn("[](url)", "Link", "Link"),
    );
    host.set_inner_html(&html);
}

/// Apply a markdown mark to the selected text in the composer.
pub fn apply_format(app: &mut App, mark: &str) {
    let Some(d) = doc() else { return };
    let Some(ta) = d
        .get_element_by_id("composer")
        .and_then(|e| e.dyn_into::<web_sys::HtmlTextAreaElement>().ok())
    else {
        return;
    };
    let v = ta.value();
    let s16 = ta.selection_start().ok().flatten().unwrap_or(0) as usize;
    let e16 = ta.selection_end().ok().flatten().unwrap_or(0) as usize;
    if s16 == e16 {
        return;
    }
    let s = utf16_to_byte(&v, s16);
    let e = utf16_to_byte(&v, e16);
    let before = &v[..s];
    let sel = &v[s..e];
    let after = &v[e..];
    let (nbefore, nsel, nafter, ns, ne) = if mark == "> " {
        let quoted: Vec<String> = sel.split('\n').map(|l| format!("> {l}")).collect();
        let q = quoted.join("\n");
        let qlen = q.len();
        (before.to_string(), q, after.to_string(), s, s + qlen)
    } else if mark == "[](url)" {
        (
            before.to_string(),
            format!("[{sel}](url)"),
            after.to_string(),
            s + 1,
            s + 1 + sel.len(),
        )
    } else {
        let ml = mark.len();
        if sel.len() >= ml * 2 && sel.starts_with(mark) && sel.ends_with(mark) {
            // Unwrap the selection itself.
            (
                before.to_string(),
                sel[ml..sel.len() - ml].to_string(),
                after.to_string(),
                s,
                e - ml * 2,
            )
        } else if before.ends_with(mark) && after.starts_with(mark) {
            // Unwrap the mark around the selection.
            let nb = &before[..before.len() - ml];
            let na = &after[ml..];
            (
                nb.to_string(),
                sel.to_string(),
                na.to_string(),
                s - ml,
                e - ml,
            )
        } else {
            (
                format!("{before}{mark}"),
                sel.to_string(),
                format!("{mark}{after}"),
                s + ml,
                e + ml,
            )
        }
    };
    let new_v = format!("{nbefore}{nsel}{nafter}");
    ta.set_value(&new_v);
    let _ = ta.set_selection_range(
        byte_to_utf16(&new_v, ns) as u32,
        byte_to_utf16(&new_v, ne) as u32,
    );
    let _ = ta.focus();
    let _ = ta.style().set_property("height", "auto");
    let h = (ta.scroll_height() as u32).clamp(44, 220);
    let _ = ta.style().set_property("height", &format!("{h}px"));
    if let Some(key) = app.current_key() {
        app.drafts.insert(key, new_v);
    }
    let _ = mark;
    if let Some(host) = data::by_id("fmtBarHost") {
        host.set_inner_html("");
    }
}
