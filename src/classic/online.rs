//! Online mode: accounts, real-time chat, presence, friends and DMs through
//! the bundled ChudCord Node server (server/server.js). Offline mode keeps
//! working with no server at all.

use serde_json::{json, Map, Value};
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use wasm_bindgen_futures::{spawn_local, JsFuture};

use super::data;
use super::App;

const SESSION_KEY: &str = "chudcord-session";
const ONLINE_STORE: &str = "chudcord-online-v1";

fn clean_url(u: &str) -> String {
    u.trim().trim_end_matches('/').to_string()
}

fn default_base(app: &App) -> String {
    if !app.online.url.is_empty() {
        return clean_url(&app.online.url);
    }
    let origin = web_sys::window()
        .and_then(|w| w.location().origin().ok())
        .unwrap_or_default();
    if origin.starts_with("http") {
        origin
    } else {
        "http://localhost:3000".into()
    }
}

fn ws_url(base: &str) -> String {
    let mut u = if base.is_empty() {
        web_sys::window()
            .and_then(|w| w.location().origin().ok())
            .unwrap_or_else(|| "http://localhost:3000".into())
    } else {
        base.to_string()
    };
    if u.starts_with("https://") {
        u = u.replacen("https://", "wss://", 1);
    } else if u.starts_with("http://") {
        u = u.replacen("http://", "ws://", 1);
    }
    format!("{}/ws", u.trim_end_matches('/'))
}

async fn sleep_ms(ms: u32) {
    let promise = js_sys::Promise::new(&mut |resolve, _reject| {
        if let Some(w) = web_sys::window() {
            let _ = w.set_timeout_with_callback_and_timeout_and_arguments_0(&resolve, ms as i32);
        }
    });
    let _ = JsFuture::from(promise).await;
}

async fn post_json(url: &str, body: &Value) -> Result<Value, String> {
    let win = web_sys::window().ok_or_else(|| "No browser window.".to_string())?;
    let opts = web_sys::RequestInit::new();
    opts.set_method("POST");
    opts.set_body(&JsValue::from_str(&body.to_string()));
    let headers = web_sys::Headers::new().map_err(|_| "Could not build request.".to_string())?;
    let _ = headers.set("Content-Type", "application/json");
    opts.set_headers(&headers);
    let req = web_sys::Request::new_with_str_and_init(url, &opts)
        .map_err(|_| "Invalid server URL.".to_string())?;
    let resp_val = JsFuture::from(win.fetch_with_request(&req))
        .await
        .map_err(|_| {
            "Could not reach the server. Is it running and allowing this origin?".to_string()
        })?;
    let resp: web_sys::Response = resp_val
        .dyn_into()
        .map_err(|_| "Bad server response.".to_string())?;
    let text_val = JsFuture::from(
        resp.text()
            .map_err(|_| "Bad server response.".to_string())?,
    )
    .await
    .map_err(|_| "Bad server response.".to_string())?;
    let text = text_val.as_string().unwrap_or_default();
    let val: Value = serde_json::from_str(&text).unwrap_or_else(|_| json!({}));
    if !resp.ok() {
        return Err(val
            .get("error")
            .and_then(|v| v.as_str())
            .unwrap_or("The server refused the request.")
            .to_string());
    }
    Ok(val)
}

// ---------------------------------------------------------------------------
// ID remapping between the server's user id and the local `you`
// ---------------------------------------------------------------------------

const NO_MAP_KEYS: &[&str] = &[
    "words",
    "tags",
    "wave",
    "perms",
    "everyonePerms",
    "url",
    "links",
    "exempt",
];

fn map_ids(v: &Value, from: &str, to: &str) -> Value {
    match v {
        Value::Array(a) => Value::Array(a.iter().map(|x| map_ids(x, from, to)).collect()),
        Value::Object(o) => {
            let mut out = Map::new();
            for (k, x) in o {
                if NO_MAP_KEYS.contains(&k.as_str()) {
                    out.insert(k.clone(), x.clone());
                } else if matches!(k.as_str(), "authorId" | "owner" | "uid" | "userId" | "by")
                    && x.as_str() == Some(from)
                {
                    out.insert(k.clone(), Value::String(to.to_string()));
                } else if k == "text" {
                    if let Some(t) = x.as_str() {
                        out.insert(
                            k.clone(),
                            Value::String(t.replace(&format!("<@{from}>"), &format!("<@{to}>"))),
                        );
                    } else {
                        out.insert(k.clone(), x.clone());
                    }
                } else if k == "timeouts" {
                    if let Some(t) = x.as_object() {
                        let mut n = Map::new();
                        for (a, b) in t {
                            n.insert(
                                if a == from { to.to_string() } else { a.clone() },
                                b.clone(),
                            );
                        }
                        out.insert(k.clone(), Value::Object(n));
                    } else {
                        out.insert(k.clone(), x.clone());
                    }
                } else if x.as_str() == Some(from)
                    && (k == "id" || k == "members" || k.ends_with("Id"))
                {
                    out.insert(k.clone(), Value::String(to.to_string()));
                } else {
                    out.insert(k.clone(), map_ids(x, from, to));
                }
            }
            Value::Object(out)
        }
        Value::String(s) if s == from => Value::String(to.to_string()),
        other => other.clone(),
    }
}

fn to_local(app: &App, v: &Value) -> Value {
    if app.online.me_id.is_empty() {
        v.clone()
    } else {
        map_ids(v, &app.online.me_id, "you")
    }
}

pub fn to_remote(app: &App, v: &Value) -> Value {
    if app.online.me_id.is_empty() {
        v.clone()
    } else {
        map_ids(v, "you", &app.online.me_id)
    }
}

pub fn local_key(app: &App, key: &str) -> String {
    if let Some(rest) = key.strip_prefix("dm:") {
        let pair: Vec<&str> = rest.split('|').collect();
        let me = app.online.me_id.as_str();
        let other = pair
            .iter()
            .find(|x| **x != me)
            .or_else(|| pair.first())
            .copied()
            .unwrap_or("");
        return format!("dm:{other}");
    }
    key.to_string()
}

pub fn remote_key(app: &App, key: &str) -> String {
    if let Some(other) = key.strip_prefix("dm:") {
        let mut pair = [app.online.me_id.clone(), other.to_string()];
        pair.sort();
        return format!("dm:{}", pair.join("|"));
    }
    key.to_string()
}

// ---------------------------------------------------------------------------
// WebSocket connection
// ---------------------------------------------------------------------------

fn ws_send(app: &App, val: &Value) {
    if let Some(ws) = &app.online.ws {
        if ws.ready_state() == web_sys::WebSocket::OPEN {
            let _ = ws.send_with_str(&val.to_string());
        }
    }
}

pub fn send(app: &App, val: Value) {
    if app.online.connected {
        ws_send(app, &val);
    }
}

pub fn send_msg_op(app: &App, ch_key: &str, val: Value) -> bool {
    if !app.is_online_channel(ch_key) {
        return false;
    }
    let mut v = val;
    let rk = remote_key(app, ch_key);
    if let Some(o) = v.as_object_mut() {
        o.insert("ch".into(), Value::String(rk));
    }
    ws_send(app, &v);
    true
}

pub fn connect(app: &mut App) {
    if !app.online.is_online() {
        return;
    }
    let base = default_base(app);
    app.online.url = base.clone();
    app.online.connecting = true;
    app.online.error.clear();
    if let Some(old) = app.online.ws.take() {
        old.set_onopen(None);
        old.set_onmessage(None);
        old.set_onclose(None);
        old.set_onerror(None);
        let _ = old.close();
    }
    app.online.closures.clear();
    let url = ws_url(&base);
    let ws = match web_sys::WebSocket::new(&url) {
        Ok(w) => w,
        Err(_) => {
            app.online.connecting = false;
            app.online.error =
                format!("Could not open a WebSocket to {url}. Check the server URL.");
            super::render::toast("Could not open the connection. Check the server URL.", "⚠️");
            app.render_all();
            return;
        }
    };
    let token = app.online.token.clone();
    let ws_open = ws.clone();
    let onopen = Closure::<dyn FnMut(JsValue)>::new(move |_ev: JsValue| {
        let _ = ws_open.send_with_str(&json!({"t":"auth","token": token}).to_string());
    });
    let onmessage = Closure::<dyn FnMut(JsValue)>::new(move |ev: JsValue| {
        let ev: web_sys::MessageEvent = ev.unchecked_into();
        let Some(text) = ev.data().as_string() else {
            return;
        };
        let Ok(val) = serde_json::from_str::<Value>(&text) else {
            return;
        };
        super::with_app(|a| handle_ws(a, val));
    });
    let onclose = Closure::<dyn FnMut(JsValue)>::new(move |_ev: JsValue| {
        let keep_token = super::with_app(|a| {
            a.online.connected = false;
            a.online.connecting = false;
            a.online.ws = None;
            // Mark remote users offline while disconnected.
            for (id, _) in a.users.clone() {
                if a.online.users.contains(&id) {
                    if let Some(u) = a.users.get_mut(&id) {
                        if let Some(o) = u.as_object_mut() {
                            o.insert("status".into(), json!("offline"));
                        }
                    }
                }
            }
            a.render_all();
            a.online.token.clone()
        });
        if let Some(tok) = keep_token {
            if !tok.is_empty() {
                spawn_local(async move {
                    sleep_ms(4000).await;
                    super::with_app(|a| {
                        if a.online.token == tok && !a.online.connected && a.online.ws.is_none() {
                            connect(a);
                        }
                    });
                });
            }
        }
    });
    let onerror = Closure::<dyn FnMut(JsValue)>::new(move |_ev: JsValue| {
        super::with_app(|a| {
            a.online.error = "Connection error. Retrying…".into();
            a.render_all();
        });
    });
    ws.set_onopen(Some(onopen.as_ref().unchecked_ref()));
    ws.set_onmessage(Some(onmessage.as_ref().unchecked_ref()));
    ws.set_onclose(Some(onclose.as_ref().unchecked_ref()));
    ws.set_onerror(Some(onerror.as_ref().unchecked_ref()));
    app.online.closures = vec![onopen, onmessage, onclose, onerror];
    app.online.ws = Some(ws);
    app.online.connecting = true;
    app.render_all();
}

// ---------------------------------------------------------------------------
// Account actions (called from actions.rs)
// ---------------------------------------------------------------------------

pub fn submit_account(app: &mut App) {
    let url = clean_url(&data::input_value("onlineUrl"));
    let url = if url.is_empty() {
        let origin = web_sys::window()
            .and_then(|w| w.location().origin().ok())
            .unwrap_or_default();
        if origin.starts_with("https://") || origin.ends_with(":3000") {
            origin
        } else {
            "http://localhost:3000".into()
        }
    } else {
        url
    };
    if !url.starts_with("http://") && !url.starts_with("https://") {
        app.online.error = "Server URL must start with http:// or https://".into();
        app.render_all();
        return;
    }
    let tab = app.online.login_tab.clone();
    let username = data::input_value("onlineUser").trim().to_string();
    let password = data::input_value("onlinePass");
    let display = if data::by_id("onlineName").is_some() {
        data::input_value("onlineName").trim().to_string()
    } else {
        String::new()
    };
    let invite = if data::by_id("onlineInvite").is_some() {
        data::input_value("onlineInvite").trim().to_string()
    } else {
        String::new()
    };
    app.online.login_user = username.clone();
    app.online.login_name = display.clone();
    app.online.error.clear();
    if tab != "guest" && (username.is_empty() || password.is_empty()) {
        app.online.error = "Enter a username and password.".into();
        app.render_all();
        return;
    }
    if tab == "guest" && display.is_empty() {
        app.online.error = "Pick a display name.".into();
        app.render_all();
        return;
    }
    app.online.connecting = true;
    let profile = profile_payload(app);
    let body = match tab.as_str() {
        "guest" => json!({"name": display, "profile": profile}),
        "register" => {
            let mut b = json!({"username": username, "password": password, "name": display, "profile": profile});
            if !invite.is_empty() {
                b["invite"] = json!(invite);
            }
            b
        }
        _ => json!({"username": username, "password": password}),
    };
    let endpoint = format!(
        "{url}/api/{}",
        match tab.as_str() {
            "guest" => "guest",
            "register" => "register",
            _ => "login",
        }
    );
    spawn_local(async move {
        match post_json(&endpoint, &body).await {
            Ok(j) => {
                let token = j
                    .get("token")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                if token.is_empty() {
                    super::with_app(|a| {
                        a.online.connecting = false;
                        a.online.error = "The server did not return a session token.".into();
                        a.render_all();
                    });
                    return;
                }
                super::with_app(|a| {
                    a.online.url = url.clone();
                    a.online.token = token.clone();
                    a.online.connecting = false;
                    a.online.connected = false;
                    a.online.error.clear();
                    a.online.login_pass.clear();
                    a.online.auth_mode = tab != "guest";
                    data::storage_set(SESSION_KEY, &token);
                    data::storage_set(ONLINE_STORE, &json!({"url": url}).to_string());
                    if !display.is_empty() {
                        a.state.set_cfg(&["profile", "name"], json!(display));
                    }
                });
                super::with_app(connect);
            }
            Err(err) => {
                super::with_app(|a| {
                    a.online.connecting = false;
                    a.online.error = err;
                    a.render_all();
                });
            }
        }
    });
}

pub fn logout(app: &mut App) {
    let tok = app.online.token.clone();
    app.online.token.clear();
    app.online.connected = false;
    app.online.connecting = false;
    app.online.error.clear();
    app.online.me_id.clear();
    app.online.username.clear();
    app.online.remote_servers.clear();
    app.online.users.clear();
    if let Some(ws) = app.online.ws.take() {
        ws.set_onopen(None);
        ws.set_onmessage(None);
        ws.set_onclose(None);
        ws.set_onerror(None);
        let _ = ws.close();
    }
    app.online.closures.clear();
    if !tok.is_empty() {
        let url = if app.online.url.is_empty() {
            default_base(app)
        } else {
            app.online.url.clone()
        };
        spawn_local(async move {
            let _ = post_json(&format!("{url}/api/logout"), &json!({"token": tok})).await;
        });
    }
    data::storage_remove(SESSION_KEY);
    data::storage_remove("chudcord-online-v1");
    super::render::toast("Logged out. Offline mode is active.", "📴");
    app.render_all();
}

pub fn profile_payload(app: &App) -> Value {
    let p = &app.state.config["profile"];
    let mut out = Map::new();
    for k in [
        "name",
        "pronouns",
        "color",
        "banner",
        "bio",
        "customEmoji",
        "customText",
        "clan",
        "nameFont",
        "nameEffect",
        "nameC1",
        "nameC2",
        "decoration",
        "nameplate",
        "frame",
        "profileEffect",
        "themeOn",
        "themeP",
        "themeS",
        "status",
    ] {
        if let Some(v) = p.get(k) {
            out.insert(k.to_string(), v.clone());
        }
    }
    if let Some(img) = p.get("avatarImg").and_then(|v| v.as_str()) {
        if img.len() < 290000 {
            out.insert("avatarImg".into(), json!(img));
        }
    }
    if let Some(img) = p.get("bannerImg").and_then(|v| v.as_str()) {
        if img.len() < 300000 && img.starts_with("data:image/") {
            out.insert("bannerImg".into(), json!(img));
        }
    }
    Value::Object(out)
}

pub fn push_profile(app: &App) {
    if app.online.connected {
        ws_send(
            app,
            &json!({"t": "profile", "profile": profile_payload(app)}),
        );
    }
}

pub fn push_server(app: &mut App, sid: &str) {
    if !app.online.connected || !app.online.remote_servers.contains(sid) {
        return;
    }
    let Some(srv) = app.state.server(sid).cloned() else {
        return;
    };
    let remote = to_remote(app, &server_payload(app, &srv));
    ws_send(app, &json!({"t": "server.update", "server": remote}));
}

pub fn create_remote_server(app: &mut App, sid: &str) {
    if !app.online.connected {
        return;
    }
    let Some(srv) = app.state.server(sid).cloned() else {
        return;
    };
    let remote = to_remote(app, &server_payload(app, &srv));
    app.online.remote_servers.insert(sid.to_string());
    ws_send(app, &json!({"t": "server.create", "server": remote}));
}

fn server_payload(app: &App, s: &Value) -> Value {
    let sid = s.get("id").and_then(|v| v.as_str()).unwrap_or("");
    let bans = app
        .state
        .extra
        .get("bans")
        .and_then(|b| b.get(sid))
        .cloned()
        .unwrap_or(json!([]));
    let timeouts = app
        .state
        .extra
        .get("timeouts")
        .and_then(|b| b.get(sid))
        .cloned()
        .unwrap_or(json!({}));
    let mut o = s.clone();
    if let Some(m) = o.as_object_mut() {
        m.insert("bans".into(), bans);
        m.insert("timeouts".into(), timeouts);
        // Server ids for messages must not be remapped; this only maps user ids.
        m.remove("categoriesMeta");
        m.remove("memberRoles");
        m.remove("rules");
    }
    o
}

pub fn delete_remote_server(app: &mut App, sid: &str) {
    if app.online.connected && app.online.remote_servers.contains(sid) {
        ws_send(app, &json!({"t": "server.delete", "sid": sid}));
    }
    app.online.remote_servers.remove(sid);
}

pub fn leave_remote_server(app: &mut App, sid: &str) {
    if app.online.connected && app.online.remote_servers.contains(sid) {
        ws_send(app, &json!({"t": "server.leave", "sid": sid}));
    }
    app.online.remote_servers.remove(sid);
}

pub fn toast_result(msg: &str, ok: bool) {
    super::with_app(|a| a.toast(msg, if ok { "✅" } else { "⚠️" }));
}

// ---------------------------------------------------------------------------
// Incoming events
// ---------------------------------------------------------------------------

fn add_user(app: &mut App, pub_user: &Value) {
    let raw = to_local(app, pub_user);
    let id = raw.get("id").and_then(|v| v.as_str()).unwrap_or("");
    if id.is_empty() || id == "you" {
        return;
    }
    let p = raw.get("profile").cloned().unwrap_or(json!({}));
    let prev = app.users.get(id).cloned().unwrap_or(json!({}));
    let getp = |k: &str| p.get(k).and_then(|v| v.as_str()).map(String::from);
    let name = getp("name")
        .or_else(|| {
            raw.get("username")
                .and_then(|v| v.as_str())
                .map(String::from)
        })
        .unwrap_or_else(|| id.to_string());
    let username = raw
        .get("username")
        .and_then(|v| v.as_str())
        .unwrap_or(id)
        .to_string();
    let avatar_img = getp("avatarImg")
        .filter(|s| s.starts_with("data:image/"))
        .unwrap_or_default();
    let custom_emoji = getp("customEmoji").unwrap_or_default();
    let custom_text = getp("customText").unwrap_or_default();
    let activity = if !custom_emoji.is_empty() || !custom_text.is_empty() {
        json!({"type": "custom", "emoji": custom_emoji, "text": custom_text})
    } else {
        prev.get("activity").cloned().unwrap_or(Value::Null)
    };
    let mut prof = p.clone();
    if let Some(o) = prof.as_object_mut() {
        if let Some(deco) = o.remove("decoration") {
            o.insert("deco".into(), deco);
        }
    }
    let mut user = json!({
        "name": name,
        "username": username,
        "avatar": if avatar_img.is_empty() { prev.get("avatar").cloned().unwrap_or(json!("")) } else { json!("") },
        "avatarImg": avatar_img,
        "color": getp("color").unwrap_or_else(|| "#5865f2".into()),
        "banner": getp("banner").unwrap_or_else(|| "#5865f2".into()),
        "bannerImg": getp("bannerImg").unwrap_or_default(),
        "bio": getp("bio").unwrap_or_default(),
        "pronouns": getp("pronouns").unwrap_or_default(),
        "roles": prev.get("roles").cloned().unwrap_or(json!([])),
        "status": raw.get("status").and_then(|v| v.as_str()).unwrap_or_else(|| prev.get("status").and_then(|v| v.as_str()).unwrap_or("offline")),
        "device": "desktop",
        "since": raw.get("since").cloned().unwrap_or(json!("2025-01-01")),
        "guest": raw.get("guest").cloned().unwrap_or(json!(false)),
        "online": true,
        "activity": activity,
        "clan": getp("clan").unwrap_or_default(),
        "badges": if raw.get("guest").and_then(|v| v.as_bool()).unwrap_or(false) { json!([]) } else { json!(["✅"]) },
        "profile": prof
    });
    if !custom_emoji.is_empty() || !custom_text.is_empty() {
        if let Some(o) = user.as_object_mut() {
            o.insert("customEmoji".into(), json!(custom_emoji));
            o.insert("customText".into(), json!(custom_text));
        }
    }
    app.users.insert(id.to_string(), user);
    app.online.users.insert(id.to_string());
}

fn apply_server(app: &mut App, raw: &Value) -> Option<String> {
    let local = to_local(app, raw);
    let sid = local
        .get("id")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    if sid.is_empty() {
        return None;
    }
    // Make sure every channel has the basic fields our renderer expects.
    let mut local = local;
    if let Some(cats) = local.get_mut("categories").and_then(|c| c.as_array_mut()) {
        for cat in cats {
            if let Some(chs) = cat.get_mut("channels").and_then(|c| c.as_array_mut()) {
                for ch in chs {
                    if let Some(o) = ch.as_object_mut() {
                        o.entry("type".to_string()).or_insert(json!("text"));
                        o.entry("topic".to_string()).or_insert(json!(""));
                    }
                }
            }
        }
    }
    let is_owner = local.get("owner").and_then(|v| v.as_str()) == Some("you");
    if let Some(o) = local.as_object_mut() {
        o.entry("members".to_string()).or_insert(json!(["you"]));
        o.entry("categories".to_string()).or_insert(json!([]));
        o.entry("roles".to_string()).or_insert(json!([]));
        if let Some(members) = o.get_mut("members").and_then(|m| m.as_array_mut()) {
            if !members.iter().any(|x| x.as_str() == Some("you")) && is_owner {
                members.push(json!("you"));
            }
        }
    }
    let exists = app
        .state
        .servers
        .iter()
        .any(|s| s.get("id").and_then(|v| v.as_str()) == Some(sid.as_str()));
    if exists {
        if let Some(slot) = app
            .state
            .servers
            .iter_mut()
            .find(|s| s.get("id").and_then(|v| v.as_str()) == Some(sid.as_str()))
        {
            *slot = local;
        }
    } else {
        app.state.servers.push(local);
        if !app
            .state
            .order
            .iter()
            .any(|x| x.as_str() == Some(sid.as_str()))
        {
            app.state.order.push(json!(sid));
        }
        app.active_server.get_or_insert_with(|| sid.clone());
    }
    app.online.remote_servers.insert(sid.clone());
    Some(sid)
}

fn set_friends(app: &mut App, d: &Value) {
    if let Some(users) = d.get("users").and_then(|v| v.as_array()) {
        for u in users {
            add_user(app, u);
        }
    }
    let friends: Vec<String> = d
        .get("friends")
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .map(|x| map_ids(x, &app.online.me_id, "you"))
                .filter_map(|x| x.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    app.state.friends = friends;
    let mut pending = Vec::new();
    if let Some(list) = d.get("pending").and_then(|v| v.as_array()) {
        for p in list {
            let id = p
                .get("id")
                .and_then(|v| v.as_str())
                .map(|s| {
                    if s == app.online.me_id {
                        "you".to_string()
                    } else {
                        s.to_string()
                    }
                })
                .unwrap_or_default();
            let dir = p.get("dir").and_then(|v| v.as_str()).unwrap_or("in");
            if !id.is_empty() {
                pending.push(json!({"id": id, "dir": if dir == "in" { "in" } else { "out" }}));
            }
        }
    }
    app.state.pending = pending;
}

pub fn handle_ws(app: &mut App, d: Value) {
    let t = d.get("t").and_then(|v| v.as_str()).unwrap_or("");
    match t {
        "ready" => {
            let me = d.get("me").cloned().unwrap_or(json!({}));
            let me_id = me
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let username = me
                .get("username")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if me_id.is_empty() {
                return;
            }
            let first = app.online.me_id != me_id;
            app.online.me_id = me_id.clone();
            app.online.username = username.clone();
            app.state.set_cfg(&["profile", "username"], json!(username));
            app.online.connected = true;
            app.online.connecting = false;
            app.online.error.clear();
            app.online.users.clear();
            // Users
            if let Some(users) = d.get("users").and_then(|v| v.as_array()) {
                for u in users {
                    add_user(app, u);
                }
            }
            // Servers: replace remote ones that are in the payload, remove stale remote ones.
            let new_ids: Vec<String> = d
                .get("servers")
                .and_then(|v| v.as_array())
                .map(|a| {
                    a.iter()
                        .filter_map(|s| s.get("id").and_then(|v| v.as_str()).map(String::from))
                        .collect()
                })
                .unwrap_or_default();
            let old_remote: Vec<String> = app.online.remote_servers.iter().cloned().collect();
            for old in old_remote {
                if !new_ids.contains(&old) {
                    app.state
                        .servers
                        .retain(|s| s.get("id").and_then(|v| v.as_str()) != Some(old.as_str()));
                    app.state.order.retain(|x| x.as_str() != Some(old.as_str()));
                    app.online.remote_servers.remove(&old);
                }
            }
            if let Some(servers) = d.get("servers").and_then(|v| v.as_array()) {
                for s in servers {
                    apply_server(app, s);
                }
            }
            // Messages
            if let Some(msgs) = d.get("messages").and_then(|v| v.as_object()) {
                let mut dm_ids: Vec<String> = Vec::new();
                for (rk, list) in msgs {
                    let lk = local_key(app, rk);
                    let local_list: Vec<Value> = list
                        .as_array()
                        .map(|a| a.iter().map(|m| to_local(app, m)).collect())
                        .unwrap_or_default();
                    app.state.messages.insert(lk.clone(), json!(local_list));
                    if let Some(other) = lk.strip_prefix("dm:") {
                        if !app.state.dms.contains(&other.to_string()) {
                            app.state.dms.push(other.to_string());
                        }
                        dm_ids.push(other.to_string());
                        // Also ensure the DM partner is known.
                        if !app.users.contains_key(other) {
                            if let Some(u) =
                                d.get("users").and_then(|v| v.as_array()).and_then(|a| {
                                    a.iter().find(|u| {
                                        u.get("id")
                                            .and_then(|v| v.as_str())
                                            .map(|s| s == other || s == app.online.me_id)
                                            .unwrap_or(false)
                                            && u.get("id").and_then(|v| v.as_str())
                                                != Some(app.online.me_id.as_str())
                                    })
                                })
                            {
                                let u = u.clone();
                                add_user(app, &u);
                            }
                        }
                    }
                }
                let _ = dm_ids;
            }
            set_friends(app, &d);
            // Make sure an active remote channel exists in the current route; otherwise keep local route.
            if app.active_channel.is_none()
                && app
                    .active_server
                    .as_deref()
                    .map(|s| app.online.remote_servers.contains(s))
                    .unwrap_or(false)
            {
                if let Some(sid) = app.active_server.clone() {
                    if app.state.active_channel_for(&sid).is_none() {
                        let first = app
                            .state
                            .servers
                            .iter()
                            .find(|s| s.get("id").and_then(|v| v.as_str()) == Some(sid.as_str()))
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
                                    .next()
                                    .and_then(|ch| ch.get("id"))
                                    .and_then(|v| v.as_str())
                                    .map(String::from)
                            });
                        app.active_channel = first;
                    }
                }
            }
            ws_send(
                app,
                &json!({"t": "profile", "profile": profile_payload(app)}),
            );
            app.online.ever_ready = true;
            app.sync_route();
            app.state.save();
            if first {
                super::render::toast(&format!("Connected as @{username}"), "🌐");
            }
            app.render_all();
        }
        "msg.create" => {
            let lk = local_key(app, d.get("ch").and_then(|v| v.as_str()).unwrap_or(""));
            let Some(m) = d.get("msg") else { return };
            let m = to_local(app, m);
            let mid = m
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let list = app
                .state
                .messages
                .entry(lk.clone())
                .or_insert_with(|| json!([]));
            let mut added = false;
            if let Some(arr) = list.as_array_mut() {
                if !arr
                    .iter()
                    .any(|x| x.get("id").and_then(|v| v.as_str()) == Some(mid.as_str()))
                {
                    arr.push(m.clone());
                    added = true;
                }
            }
            let author = m.get("authorId").and_then(|v| v.as_str()).unwrap_or("");
            if let Some(other) = lk.strip_prefix("dm:") {
                if !app.state.dms.contains(&other.to_string()) {
                    app.state.dms.push(other.to_string());
                }
                if !app.users.contains_key(other) {
                    // Request-free fallback: show username as the name until user.update arrives.
                    app.users.insert(other.to_string(), json!({"name": other, "username": other, "avatar": "", "color": "#5865f2", "status": "online", "badges": []}));
                }
            }
            if added && author != "you" {
                let active = app.active_channel.as_deref() == Some(lk.as_str());
                if !active {
                    app.state.bump_unread(&lk, 1);
                }
                let text = m.get("text").and_then(|v| v.as_str()).unwrap_or("");
                let me_id = app.online.me_id.clone();
                let mentioned = text.contains("<@you>")
                    || text.contains("@you")
                    || (!me_id.is_empty() && text.contains(&format!("<@{me_id}>")));
                let muted = app
                    .state
                    .muted
                    .get(&lk)
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                if (mentioned || lk.starts_with("dm:"))
                    && !muted
                    && app.active_channel.as_deref() != Some(lk.as_str())
                {
                    if app.state.cfg_bool(&["notif", "sounds"]) {
                        data::play_tone("ping");
                    }
                    if app.state.cfg_bool(&["notif", "desktop"]) {
                        notify_desktop(
                            &format!(
                                "{} in {}",
                                app.user_name(author),
                                if let Some(o) = lk.strip_prefix("dm:") {
                                    format!("DM with {}", app.user_name(o))
                                } else {
                                    format!(
                                        "#{}",
                                        app.state
                                            .channel(&lk)
                                            .and_then(|c| c.get("name"))
                                            .and_then(|v| v.as_str())
                                            .unwrap_or("channel")
                                    )
                                }
                            ),
                            text,
                        );
                    }
                }
            }
            app.sync_route();
            app.state.save();
            app.render_all();
        }
        "msg.update" => {
            let lk = local_key(app, d.get("ch").and_then(|v| v.as_str()).unwrap_or(""));
            let Some(m) = d.get("msg") else { return };
            let m = to_local(app, m);
            let mid = m
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if let Some(list) = app
                .state
                .messages
                .get_mut(&lk)
                .and_then(|v| v.as_array_mut())
            {
                if let Some(slot) = list
                    .iter_mut()
                    .find(|x| x.get("id").and_then(|v| v.as_str()) == Some(mid.as_str()))
                {
                    let history = slot.get("history").cloned();
                    let mut new_m = m;
                    if let Some(h) = history {
                        new_m["history"] = h;
                    }
                    *slot = new_m;
                }
            }
            app.state.save();
            app.render_all();
        }
        "msg.delete" => {
            let lk = local_key(app, d.get("ch").and_then(|v| v.as_str()).unwrap_or(""));
            let id = d
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let keep_for_logger = app.state.plugin_on("messageLogger");
            let mut deleted_text = String::new();
            if let Some(list) = app
                .state
                .messages
                .get_mut(&lk)
                .and_then(|v| v.as_array_mut())
            {
                if let Some(idx) = list
                    .iter()
                    .position(|x| x.get("id").and_then(|v| v.as_str()) == Some(id.as_str()))
                {
                    let is_mine = list[idx].get("authorId").and_then(|v| v.as_str()) == Some("you");
                    deleted_text = list[idx]
                        .get("text")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string();
                    if keep_for_logger && !is_mine {
                        list[idx]["deleted"] = json!(true);
                    } else {
                        list.remove(idx);
                    }
                }
            }
            let _ = deleted_text;
            app.state.save();
            app.render_all();
        }
        "msg.blocked" => {
            let lk = local_key(app, d.get("ch").and_then(|v| v.as_str()).unwrap_or(""));
            let id = d
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if let Some(list) = app
                .state
                .messages
                .get_mut(&lk)
                .and_then(|v| v.as_array_mut())
            {
                list.retain(|x| x.get("id").and_then(|v| v.as_str()) != Some(id.as_str()));
            }
            let server = d
                .get("server")
                .and_then(|v| v.as_str())
                .unwrap_or("this server");
            let note = json!({"id": data::uid(), "authorId": "you", "ts": data::now_ms(), "text": format!("Your message was blocked by **AutoMod** in **{server}** because it contains a word this server has blocked. Only you can see this."), "ephemeral": true});
            app.state.push_msg(&lk, note);
            app.toast("Your message was blocked by AutoMod.", "🛡️");
            app.state.save();
            app.render_all();
        }
        "error" => {
            if let (Some(r), Some(ch)) = (
                d.get("ref").and_then(|v| v.as_str()),
                d.get("ch").and_then(|v| v.as_str()),
            ) {
                let lk = local_key(app, ch);
                if let Some(list) = app
                    .state
                    .messages
                    .get_mut(&lk)
                    .and_then(|v| v.as_array_mut())
                {
                    list.retain(|x| x.get("id").and_then(|v| v.as_str()) != Some(r));
                }
            }
            let msg = d
                .get("error")
                .and_then(|v| v.as_str())
                .unwrap_or("Something went wrong.")
                .to_string();
            app.toast(&msg, "⚠️");
            app.render_all();
        }
        "server.update" => {
            if let Some(s) = d.get("server") {
                apply_server(app, s);
            }
            if d.get("rejected").and_then(|v| v.as_bool()).unwrap_or(false) {
                app.toast("Only the server owner can change that.", "🔒");
            }
            app.state.save();
            app.render_all();
        }
        "server.remove" => {
            let sid = d
                .get("sid")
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
            let mut ch_ids: Vec<String> = Vec::new();
            if let Some(srv) = app.state.server(&sid) {
                if let Some(cats) = srv.get("categories").and_then(|c| c.as_array()) {
                    for ch in cats.iter().flat_map(|c| {
                        c.get("channels")
                            .and_then(|x| x.as_array())
                            .into_iter()
                            .flatten()
                    }) {
                        if let Some(cid) = ch.get("id").and_then(|v| v.as_str()) {
                            ch_ids.push(cid.to_string());
                        }
                    }
                }
            }
            for cid in &ch_ids {
                app.state.messages.remove(cid);
                app.state.unread.remove(cid);
            }
            app.state
                .servers
                .retain(|s| s.get("id").and_then(|v| v.as_str()) != Some(sid.as_str()));
            app.state.order.retain(|x| x.as_str() != Some(sid.as_str()));
            app.online.remote_servers.remove(&sid);
            if app.active_server.as_deref() == Some(sid.as_str()) {
                app.active_server = None;
                app.active_channel = None;
            }
            let reason = d.get("reason").and_then(|v| v.as_str()).unwrap_or("");
            let msg = match reason {
                "kicked" => format!("You were kicked from {name}."),
                "banned" => format!("You were banned from {name}."),
                "deleted" => format!("{name} was deleted by its owner."),
                "left" => format!("You left {name}."),
                _ => format!("{name} was removed."),
            };
            app.toast(&msg, "🗑️");
            app.state.save();
            app.render_all();
        }
        "joined" => {
            let sid = d
                .get("sid")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if app.state.server(&sid).is_some() {
                app.open_server(&sid);
                app.toast("Welcome to the server!", "🎉");
            }
        }
        "user.update" => {
            if let Some(u) = d.get("user") {
                add_user(app, u);
                app.state.save();
                app.render_all();
            }
        }
        "presence" => {
            let id = d
                .get("id")
                .and_then(|v| v.as_str())
                .map(|s| {
                    if s == app.online.me_id {
                        "you".to_string()
                    } else {
                        s.to_string()
                    }
                })
                .unwrap_or_default();
            let status = d
                .get("status")
                .and_then(|v| v.as_str())
                .unwrap_or("offline")
                .to_string();
            if id != "you" && id != app.online.me_id {
                if let Some(u) = app.users.get_mut(&id) {
                    if let Some(o) = u.as_object_mut() {
                        o.insert("status".into(), json!(status));
                    }
                    app.render_all();
                }
            }
        }
        "typing" => {
            let lk = local_key(app, d.get("ch").and_then(|v| v.as_str()).unwrap_or(""));
            let uid = d
                .get("uid")
                .and_then(|v| v.as_str())
                .map(|s| {
                    if s == app.online.me_id {
                        "you".to_string()
                    } else {
                        s.to_string()
                    }
                })
                .unwrap_or_default();
            if !uid.is_empty() {
                app.typing.insert(lk, (uid, data::now_ms() + 6000.0));
                app.render_all();
            }
        }
        "friends" => {
            let before: Vec<String> = app
                .state
                .pending
                .iter()
                .filter(|p| p.get("dir").and_then(|v| v.as_str()) == Some("in"))
                .filter_map(|p| p.get("id").and_then(|v| v.as_str()).map(String::from))
                .collect();
            set_friends(app, &d);
            for p in app.state.pending.clone() {
                if p.get("dir").and_then(|v| v.as_str()) == Some("in") {
                    if let Some(id) = p.get("id").and_then(|v| v.as_str()) {
                        if !before.contains(&id.to_string()) {
                            app.toast(
                                &format!("{} sent you a friend request.", app.user_name(id)),
                                "📮",
                            );
                            data::play_tone("ding");
                        }
                    }
                }
            }
            app.state.save();
            app.render_all();
        }
        "friend.result" => {
            let ok = d.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
            if ok {
                let name = d.get("name").and_then(|v| v.as_str()).unwrap_or("Friend");
                app.toast(
                    &if d.get("accepted").and_then(|v| v.as_bool()).unwrap_or(false) {
                        format!("You are now friends with {name}.")
                    } else {
                        format!("Friend request sent to {name}.")
                    },
                    "✅",
                );
            } else {
                let err = d
                    .get("error")
                    .and_then(|v| v.as_str())
                    .unwrap_or("Friend request failed.")
                    .to_string();
                app.toast(&err, "⚠️");
            }
        }
        "user.found" => {
            let name = d
                .get("user")
                .and_then(|u| u.get("username"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let msg =
                format!("Found @{name}. Use Add Friend with this username to send a request.");
            app.toast(&msg, "🔍");
        }
        "auth.failed" => {
            app.online.connected = false;
            app.online.connecting = false;
            app.online.error = "Your session expired. Please sign in again.".into();
            app.online.token.clear();
            app.online.ws = None;
            data::storage_remove(SESSION_KEY);
            app.toast("Your session expired. Please sign in again.", "🔑");
            app.render_all();
        }
        _ => {}
    }
}

fn notify_desktop(title: &str, body: &str) {
    let Some(win) = web_sys::window() else { return };
    if let Ok(notif) = js_sys::Reflect::get(&win, &JsValue::from_str("Notification")) {
        if notif.is_function() {
            let ctor: js_sys::Function = notif.unchecked_into();
            let _ = ctor.call2(
                &JsValue::NULL,
                &JsValue::from_str(title),
                &JsValue::from_str(body),
            );
        }
    }
}
