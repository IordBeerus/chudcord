//! Layer rendering: overlays, dialogs, pickers, context menus and modals.

use serde_json::{json, Value};

use super::data::{self, esc};
use super::pages;
use super::render::avatar_html;
use super::{App, Menu, Modal, Overlay, Picker};

pub fn render_layers(app: &App) {
    let mut html = String::new();
    if let Some(overlay) = &app.overlay {
        html.push_str(&overlay_html(app, overlay));
    }
    if let Some(modal) = &app.modal {
        html.push_str(&modal_html(app, modal));
    }
    if let Some(picker) = &app.picker {
        html.push_str(&picker_html(app, picker));
    }
    if let Some(menu) = &app.menu {
        html.push_str(&menu_html(app, menu));
    }
    data::set_html("layers", &html);
    if let Some(pk) = &app.picker {
        if pk.tab != "gif" || !pk.query.is_empty() {
            data::focus("pkSearch");
        }
    }
}

fn overlay_html(app: &App, overlay: &Overlay) -> String {
    match overlay {
        Overlay::Settings => pages::settings_html(app),
        Overlay::Shop => pages::shop_html(app),
        Overlay::Studio => format!("{}{}", pages::studio_html(app), pages::studio_picker_html(app)),
        Overlay::Discover => pages::discover_html(app),
        Overlay::News => pages::news_html(app),
        Overlay::Quests => pages::quests_html(app),
        Overlay::Nitro => pages::nitro_html(app),
        Overlay::Events => pages::events_html(app),
        Overlay::Boost => pages::boost_html(app),
        Overlay::ServerSettings => pages::server_settings_html(app),
        Overlay::Profile(id) => pages::rich_profile_html(app, id),
        Overlay::Invite(sid) => invite_html(app, sid),
        Overlay::Pins => pins_html(app),
        Overlay::Threads => threads_html(app),
        Overlay::Inbox => inbox_html(app),
        Overlay::Search | Overlay::MenuModal(_) | Overlay::About | Overlay::Switch => String::new(),
        Overlay::PickerModal(title) => format!(
            "<div class=\"ccx-backdrop\" data-act=\"close-layer\"><div class=\"ccx-modal\" data-act=\"noop\"><div class=\"ccx-modal-h\"><h2>{}</h2><button class=\"ico-btn\" type=\"button\" data-act=\"close-layer\">{}</button></div><div class=\"ccx-modal-b\"><p class=\"ccx-muted\">Nothing else to show here.</p></div></div></div>",
            esc(title), data::icon_w("x", 20)
        ),
    }
}

fn invite_html(app: &App, sid: &str) -> String {
    let Some(s) = app.state.server(sid) else {
        return String::new();
    };
    let name = s.get("name").and_then(|v| v.as_str()).unwrap_or("Server");
    let code = s
        .get("invite")
        .and_then(|v| v.as_str())
        .filter(|c| !c.is_empty())
        .map(String::from)
        .unwrap_or_else(|| sid.to_string());
    let origin = web_sys::window()
        .and_then(|w| w.location().origin().ok())
        .unwrap_or_default();
    let path = web_sys::window()
        .and_then(|w| w.location().pathname().ok())
        .unwrap_or_else(|| "/classic.html".into());
    let url = format!("{origin}{path}#invite/{code}");
    let members = s
        .get("members")
        .and_then(|m| m.as_array())
        .cloned()
        .unwrap_or_default();
    let mut mh = String::new();
    for m in members.iter().take(6) {
        if let Some(uid) = m.as_str() {
            mh.push_str(&format!(
                "<span class=\"ccx-pill\">{}{}</span>",
                avatar_html(app, uid, 18, false, false),
                esc(&app.user_name(uid))
            ));
        }
    }
    format!(
        "<div class=\"ccx-backdrop\" data-act=\"close-layer\"><div class=\"ccx-modal\" data-act=\"noop\"><div class=\"ccx-modal-h\"><h2>Invite people to {}</h2><button class=\"ico-btn\" type=\"button\" data-act=\"close-layer\">{}</button></div><div class=\"ccx-modal-b\"><div class=\"ccx-field\"><label>Send this link to a friend</label><div class=\"ccx-invite-box\"><input class=\"ccx-input\" id=\"inviteUrl\" readonly value=\"{}\" style=\"border:0;background:transparent;padding:0\"><button class=\"btn brand sm\" type=\"button\" data-act=\"copy-invite\">Copy</button></div></div><div class=\"ccx-label\" style=\"margin:12px 0 6px\">Invite code</div><div class=\"ccx-row\"><code class=\"ccx-code\">{}</code><span class=\"ccx-grow\"></span><button class=\"btn grey sm\" type=\"button\" data-act=\"invite-reset\" data-id=\"{}\">Reset Code</button></div><div class=\"ccx-label\" style=\"margin:12px 0 6px\">Members ({} pre-filled)</div><div class=\"ccx-row\">{}</div></div><div class=\"ccx-modal-f\"><button class=\"btn grey\" type=\"button\" data-act=\"close-layer\">Close</button></div></div></div>",
        esc(name), data::icon_w("x", 20), esc(&url), esc(&code), esc(sid), members.len(), mh
    )
}

fn pins_html(app: &App) -> String {
    let key = app.active_channel.clone().unwrap_or_default();
    let list: Vec<Value> = app
        .state
        .msgs(&key)
        .into_iter()
        .filter(|m| {
            m.get("pinned").and_then(|v| v.as_bool()).unwrap_or(false)
                && !m.get("deleted").and_then(|v| v.as_bool()).unwrap_or(false)
        })
        .rev()
        .collect();
    let mut h = format!("<div class=\"ccx-backdrop\" data-act=\"close-layer\"><div class=\"ccx-modal\" data-act=\"noop\"><div class=\"ccx-modal-h\"><span style=\"display:inline-flex;color:var(--muted)\">{}</span><h2>Pinned Messages</h2><button class=\"ico-btn\" type=\"button\" data-act=\"close-layer\">{}</button></div><div class=\"ccx-modal-b\">", data::icon_w("pin", 20), data::icon_w("x", 20));
    if list.is_empty() {
        h.push_str("<div class=\"ccx-empty\"><span class=\"emoji\">📌</span><b>This channel doesn't have any pinned messages… yet.</b><span class=\"ccx-muted\">Right-click a message and choose Pin Message to keep it here.</span></div>");
    }
    for m in &list {
        let mid = m.get("id").and_then(|v| v.as_str()).unwrap_or("");
        let author = m
            .get("authorId")
            .or_else(|| m.get("author_id"))
            .and_then(|v| v.as_str())
            .unwrap_or("you");
        h.push_str(&format!(
            "<div class=\"ccx-card\" style=\"margin-bottom:8px\"><div class=\"ccx-row\">{}{}<span class=\"ccx-grow\"></span><button class=\"btn grey sm\" type=\"button\" data-act=\"jump-msg\" data-id=\"{}\">Jump</button><button class=\"ico-btn\" type=\"button\" data-act=\"pin-toggle\" data-id=\"{}\" data-tip=\"Unpin\">{}</button></div><div class=\"md\" style=\"font-size:14px\">{}</div></div>",
            avatar_html(app, author, 32, false, true), esc(&app.user_name(author)), esc(mid), esc(mid), data::icon_w("x", 14),
            data::markdown(m.get("text").and_then(|v| v.as_str()).unwrap_or(""), &[], app.state.cfg_bool(&["chat", "emoticons"]))
        ));
    }
    h.push_str("</div></div></div>");
    h
}

fn threads_html(app: &App) -> String {
    let key = app.active_channel.clone().unwrap_or_default();
    let sid = app.active_server.clone().unwrap_or_default();
    let mut list: Vec<(String, Value)> = app
        .state
        .threads
        .iter()
        .filter(|(_, t)| {
            let parent = t.get("parent").and_then(|v| v.as_str()).unwrap_or("");
            parent == key
                || (app.overlay == Some(Overlay::Threads)
                    && !sid.is_empty()
                    && app
                        .state
                        .channel_server(parent)
                        .and_then(|s| s.get("id"))
                        .and_then(|v| v.as_str())
                        == Some(sid.as_str()))
        })
        .map(|(k, v)| (k.clone(), v.clone()))
        .collect();
    list.sort_by_key(|(_, t)| -(t.get("createdAt").and_then(|v| v.as_f64()).unwrap_or(0.0) as i64));
    let mut h = format!("<div class=\"ccx-backdrop\" data-act=\"close-layer\"><div class=\"ccx-modal\" data-act=\"noop\"><div class=\"ccx-modal-h\"><span style=\"display:inline-flex;color:var(--muted)\">{}</span><h2>Threads</h2><button class=\"btn brand sm\" type=\"button\" data-act=\"new-thread\" data-id=\"{}\">Create</button><button class=\"ico-btn\" type=\"button\" data-act=\"close-layer\">{}</button></div><div class=\"ccx-modal-b\">", data::icon_w("thread", 20), esc(&key), data::icon_w("x", 20));
    if list.is_empty() {
        h.push_str("<div class=\"ccx-empty\"><span class=\"emoji\">🧵</span><b>There are no threads.</b><span class=\"ccx-muted\">Stay focused on a conversation with a thread — a temporary text channel.</span></div>");
    }
    for (th_key, t) in &list {
        let parent = t.get("parent").and_then(|v| v.as_str()).unwrap_or("");
        let name = t.get("name").and_then(|v| v.as_str()).unwrap_or("Thread");
        let count = app
            .state
            .messages
            .get(th_key)
            .and_then(|v| v.as_array())
            .map(|a| a.len())
            .unwrap_or(0);
        let root_id = th_key.trim_start_matches("th:");
        let pname = app
            .state
            .channel(parent)
            .and_then(|c| c.get("name"))
            .and_then(|v| v.as_str())
            .unwrap_or("channel");
        h.push_str(&format!(
            "<div class=\"ccx-list-row\"><span style=\"color:var(--muted)\">{}</span><button class=\"ccx-grow\" type=\"button\" data-act=\"open-thread\" data-id=\"{}\" data-ch=\"{}\" style=\"text-align:left;background:none\"><b style=\"color:var(--header)\">{}</b><div class=\"ccx-muted\">#{} · {} repl{}</div></button><button class=\"btn danger sm\" type=\"button\" data-act=\"thread-delete\" data-id=\"{}\">Delete</button></div>",
            data::icon_w("thread", 16), esc(root_id), esc(parent), esc(name), esc(pname), count, if count == 1 { "y" } else { "ies" }, esc(th_key)
        ));
    }
    h.push_str("<p class=\"ccx-muted\" style=\"font-size:12px;margin-top:8px\">Tip: right-click a message and choose <b>Create Thread</b> to start one from it.</p></div></div></div>");
    h
}

fn inbox_html(app: &App) -> String {
    let mut h = format!(
        "<div class=\"ccx-backdrop\" data-act=\"close-layer\"><div class=\"ccx-modal wide\" data-act=\"noop\" style=\"width:min(680px,100%);height:min(640px,calc(100vh - 32px));max-height:none\"><div class=\"ccx-modal-h\"><span style=\"display:inline-flex;color:var(--muted)\">{}</span><h2>Inbox</h2><button class=\"ico-btn\" type=\"button\" data-act=\"close-layer\">{}</button></div><div class=\"ccx-tabs\"><button class=\"ccx-tab{}\" type=\"button\" data-act=\"inbox-tab\" data-id=\"mentions\">Mentions</button><button class=\"ccx-tab{}\" type=\"button\" data-act=\"inbox-tab\" data-id=\"unread\">Unread Channels</button><button class=\"ccx-tab{}\" type=\"button\" data-act=\"inbox-tab\" data-id=\"requests\">Friend Requests</button><button class=\"ccx-tab{}\" type=\"button\" data-act=\"inbox-tab\" data-id=\"reminders\">Reminders{}</button></div><div class=\"ccx-modal-b\" style=\"flex:1\">",
        data::icon_w("inbox", 20), data::icon_w("x", 20),
        if app.inbox_tab == "mentions" { " on" } else { "" },
        if app.inbox_tab == "unread" { " on" } else { "" },
        if app.inbox_tab == "requests" { " on" } else { "" },
        if app.inbox_tab == "reminders" { " on" } else { "" },
        { let n = app.state.reminders.iter().filter(|r| !r.get("done").and_then(|v| v.as_bool()).unwrap_or(false) && !r.get("notified").and_then(|v| v.as_bool()).unwrap_or(false)).count(); if n > 0 { format!(" ({n})") } else { String::new() } },
    );
    match app.inbox_tab.as_str() {
        "unread" => {
            let mut rows: Vec<(String, String, u64, bool)> = Vec::new();
            for (ch, n) in &app.state.unread {
                let count = n.as_u64().unwrap_or(0);
                if count == 0 || ch.starts_with("th:") {
                    continue;
                }
                let name = if let Some(other) = ch.strip_prefix("dm:") {
                    app.user_name(other)
                } else {
                    app.state
                        .channel(ch)
                        .and_then(|c| c.get("name"))
                        .and_then(|v| v.as_str())
                        .unwrap_or(ch)
                        .to_string()
                };
                rows.push((ch.clone(), name, count, ch.starts_with("dm:")));
            }
            if rows.is_empty() {
                h.push_str("<div class=\"ccx-empty\"><span class=\"emoji\">✅</span><b>You're all caught up!</b><span class=\"ccx-muted\">Unread channels will show up here.</span></div>");
            } else {
                h.push_str("<div class=\"ccx-row\" style=\"margin-bottom:8px\"><span class=\"ccx-grow ccx-muted\" style=\"font-size:13px\">Unread channels and DMs</span><button class=\"btn brand sm\" type=\"button\" data-act=\"read-all\">Mark All as Read</button></div>");
            }
            for (ch, name, count, is_dm) in rows {
                h.push_str(&format!("<div class=\"ccx-list-row\"><button type=\"button\" class=\"ccx-grow\" style=\"display:flex;align-items:center;gap:8px;background:none;text-align:left;color:inherit;min-width:0\" data-act=\"jump-channel\" data-ch=\"{}\"><span style=\"color:var(--muted)\">{}</span><span class=\"ccx-grow\"><b style=\"color:var(--header)\">{}</b></span><span class=\"badge\">{}</span></button><button class=\"btn grey sm\" type=\"button\" data-act=\"inbox-read\" data-id=\"{}\">Mark read</button></div>", esc(&ch), if is_dm { data::icon_w("chat", 16) } else { data::icon_w("hash", 16) }, esc(&name), count.min(99), esc(&ch)));
            }
        }
        "reminders" => {
            let mut list: Vec<Value> = app
                .state
                .reminders
                .iter()
                .filter(|r| !r.get("done").and_then(|v| v.as_bool()).unwrap_or(false))
                .cloned()
                .collect();
            list.sort_by(|a, b| {
                a.get("due")
                    .and_then(|v| v.as_f64())
                    .unwrap_or(0.0)
                    .partial_cmp(&b.get("due").and_then(|v| v.as_f64()).unwrap_or(0.0))
                    .unwrap_or(std::cmp::Ordering::Equal)
            });
            let now = data::now_ms();
            if list.is_empty() {
                h.push_str("<div class=\"ccx-empty\"><span class=\"emoji\">⏰</span><b>No reminders</b><span class=\"ccx-muted\">Right-click a message and choose Remind Me to get a reminder later.</span></div>");
            }
            for r in list {
                let rid = r.get("id").and_then(|v| v.as_str()).unwrap_or("");
                let mid = r.get("mid").and_then(|v| v.as_str()).unwrap_or("");
                let ch = r.get("ch").and_then(|v| v.as_str()).unwrap_or("");
                let due = r.get("due").and_then(|v| v.as_f64()).unwrap_or(0.0);
                let notified = r.get("notified").and_then(|v| v.as_bool()).unwrap_or(false);
                let msg = app
                    .state
                    .messages
                    .get(ch)
                    .and_then(|v| v.as_array())
                    .and_then(|a| {
                        a.iter()
                            .find(|m| m.get("id").and_then(|v| v.as_str()) == Some(mid))
                    })
                    .cloned();
                let (who, text) = if let Some(m) = msg {
                    let author = m
                        .get("authorId")
                        .or_else(|| m.get("author_id"))
                        .and_then(|v| v.as_str())
                        .unwrap_or("you")
                        .to_string();
                    (
                        app.user_name(&author),
                        m.get("text")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .chars()
                            .take(90)
                            .collect::<String>(),
                    )
                } else {
                    (
                        "Message".to_string(),
                        "That message was deleted.".to_string(),
                    )
                };
                let left = due - now;
                let when = if notified || left <= 0.0 {
                    "Due now".to_string()
                } else {
                    format!("in {}", data::fmt_relative(due))
                };
                let jump_btn = if !ch.is_empty() {
                    format!(
                        "<button class=\"btn brand sm\" type=\"button\" data-act=\"jump-channel\" data-ch=\"{}\" data-mid=\"{}\">Jump</button>",
                        esc(ch),
                        esc(mid)
                    )
                } else {
                    String::new()
                };
                let row_btns = format!(
                    "<button class=\"btn grey sm\" type=\"button\" data-act=\"remind-done\" data-id=\"{}\">Done</button><button class=\"btn grey sm\" type=\"button\" data-act=\"remind-del\" data-id=\"{}\">Delete</button>",
                    esc(rid),
                    esc(rid)
                );
                h.push_str(&format!(
                    "<div class=\"ccx-list-row\"><span style=\"color:var(--muted)\">{}</span><span class=\"ccx-grow\"><b style=\"color:var(--header)\">{}</b><div class=\"ccx-muted\" style=\"white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:300px\">{}</div><div class=\"ccx-muted\" style=\"font-size:12px\">⏰ {}</div></span>{}{}</div>",
                    data::icon_w("clock", 16),
                    esc(&who),
                    esc(&text),
                    esc(&when),
                    jump_btn,
                    row_btns
                ));
            }
        }
        "requests" => {
            let pending = app.state.pending.clone();
            if pending.is_empty() {
                h.push_str("<div class=\"ccx-empty\"><span class=\"emoji\">📮</span><b>No pending friend requests</b></div>");
            }
            for p in pending {
                let uid = p.get("id").and_then(|v| v.as_str()).unwrap_or("");
                let incoming = p.get("dir").and_then(|v| v.as_str()) == Some("in");
                h.push_str(&format!(
                    "<div class=\"ccx-list-row\">{}{}<span class=\"ccx-grow\"><b style=\"color:var(--header)\">{}</b><div class=\"ccx-muted\">{}</div></span>{}</div>",
                    avatar_html(app, uid, 36, true, true), "",
                    esc(&app.user_name(uid)),
                    if incoming { "Incoming friend request" } else { "Outgoing friend request" },
                    if incoming { format!("<button class=\"btn brand sm\" type=\"button\" data-act=\"friend-accept\" data-id=\"{}\">Accept</button><button class=\"btn grey sm\" type=\"button\" data-act=\"friend-ignore\" data-id=\"{}\">Ignore</button>", esc(uid), esc(uid)) } else { format!("<button class=\"btn grey sm\" type=\"button\" data-act=\"friend-cancel\" data-id=\"{}\">Cancel</button>", esc(uid)) }
                ));
            }
        }
        _ => {
            let my_id = app.online.me_id.clone();
            let mut found: Vec<(String, String, String, String, f64)> = Vec::new();
            for (ch, list) in &app.state.messages {
                if let Some(arr) = list.as_array() {
                    for m in arr {
                        if m.get("sys").and_then(|v| v.as_bool()).unwrap_or(false)
                            || m.get("ephemeral")
                                .and_then(|v| v.as_bool())
                                .unwrap_or(false)
                        {
                            continue;
                        }
                        let author = m
                            .get("authorId")
                            .or_else(|| m.get("author_id"))
                            .and_then(|v| v.as_str())
                            .unwrap_or("");
                        let text = m.get("text").and_then(|v| v.as_str()).unwrap_or("");
                        let mut mention = author != "you"
                            && (text.contains("<@you>")
                                || text.contains("@you")
                                || text.contains(&format!("<@{my_id}>")));
                        if !mention {
                            if let Some(rid) = m
                                .get("replyTo")
                                .or_else(|| m.get("reply_to"))
                                .and_then(|v| v.as_str())
                            {
                                if let Some(arr) = list.as_array() {
                                    if arr.iter().any(|x| {
                                        x.get("id").and_then(|v| v.as_str()) == Some(rid)
                                            && x.get("authorId")
                                                .or_else(|| x.get("author_id"))
                                                .and_then(|v| v.as_str())
                                                == Some("you")
                                    }) {
                                        mention = m
                                            .get("replyPing")
                                            .and_then(|v| v.as_bool())
                                            .unwrap_or(true);
                                    }
                                }
                            }
                        }
                        if mention {
                            found.push((
                                ch.clone(),
                                m.get("id")
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("")
                                    .to_string(),
                                author.to_string(),
                                text.to_string(),
                                m.get("ts").and_then(|v| v.as_f64()).unwrap_or(0.0),
                            ));
                        }
                    }
                }
            }
            found.sort_by(|a, b| b.4.partial_cmp(&a.4).unwrap_or(std::cmp::Ordering::Equal));
            if found.is_empty() {
                h.push_str("<div class=\"ccx-empty\"><span class=\"emoji\">📬</span><b>No mentions yet</b><span class=\"ccx-muted\">When someone @mentions you, or replies to you, it appears here.</span></div>");
            }
            for (ch, mid, author, text, ts) in found.iter().take(40) {
                let cname = if let Some(other) = ch.strip_prefix("dm:") {
                    format!("@{}", app.user_name(other))
                } else {
                    format!(
                        "#{}",
                        app.state
                            .channel(ch)
                            .and_then(|c| c.get("name"))
                            .and_then(|v| v.as_str())
                            .unwrap_or(ch)
                    )
                };
                h.push_str(&format!(
                    "<button type=\"button\" class=\"ccx-mention\" style=\"width:100%;text-align:left\" data-act=\"jump-channel\" data-ch=\"{}\" data-mid=\"{}\"><div class=\"ccx-row\">{}{}<span class=\"ccx-muted\">{} · {}</span></div><div class=\"ccx-grow\" style=\"margin-top:4px;color:var(--text)\">{}</div></button>",
                    esc(ch), esc(mid), avatar_html(app, author, 24, false, false), esc(&app.user_name(author)), esc(&cname), esc(&data::fmt_relative(*ts)),
                    data::markdown(text, &[], app.state.cfg_bool(&["chat", "emoticons"]))
                ));
            }
        }
    }
    h.push_str("</div></div></div>");
    h
}

// ============================================================================
// Picker
// ============================================================================

fn picker_html(app: &App, pk: &Picker) -> String {
    let mut h = format!(
        "<div class=\"ccx-picker\" id=\"picker\" style=\"left:{}px;top:{}px\"><div class=\"ccx-picker-tabs\">\
           <button class=\"ccx-pk-tab{}\" type=\"button\" data-act=\"pk-tab\" data-id=\"emoji\">😀 Emoji</button>\
           <button class=\"ccx-pk-tab{}\" type=\"button\" data-act=\"pk-tab\" data-id=\"gif\">GIF</button>\
           <button class=\"ccx-pk-tab{}\" type=\"button\" data-act=\"pk-tab\" data-id=\"sticker\">Stickers</button>\
           <span class=\"ccx-grow\"></span><button class=\"ico-btn\" type=\"button\" data-act=\"pk-close\" aria-label=\"Close picker\">{}</button></div>",
        pk.x, pk.y,
        if pk.tab == "emoji" { " on" } else { "" },
        if pk.tab == "gif" { " on" } else { "" },
        if pk.tab == "sticker" { " on" } else { "" },
        data::icon_w("x", 16)
    );
    let q = pk.query.clone();
    if pk.tab == "gif" {
        h.push_str(&format!(
            "<div style=\"padding:8px 8px 0\"><input class=\"ccx-pk-search\" id=\"pkSearch\" placeholder=\"Search GIFs\" value=\"{}\"></div>",
            esc(&q)
        ));
        h.push_str("<div class=\"ccx-picker-body\">");
        if pk.gif_cat.is_none() && q.trim().is_empty() {
            h.push_str(
                "<div class=\"ccx-grid\" style=\"grid-template-columns:repeat(3,1fr);gap:8px\">",
            );
            let fav = app.state.gif_favs.len();
            h.push_str(&format!("<button type=\"button\" class=\"ccx-gif-cat\" data-act=\"pk-gifcat\" data-id=\"__fav\"><span class=\"emoji\">⭐</span><b>Favorites{fav_txt}</b></button>", fav_txt = if fav > 0 { format!(" ({fav})") } else { String::new() }));
            h.push_str("<button type=\"button\" class=\"ccx-gif-cat\" data-act=\"pk-gifcat\" data-id=\"__trend\"><span class=\"emoji\">📈</span><b>Trending GIFs</b></button>");
            for c in data::arr("GIF_CATS") {
                let cq = c.get("q").and_then(|v| v.as_str()).unwrap_or("");
                let emo = c.get("emo").and_then(|v| v.as_str()).unwrap_or("🎞️");
                h.push_str(&format!("<button type=\"button\" class=\"ccx-gif-cat\" data-act=\"pk-gifcat\" data-id=\"{}\"><span class=\"emoji\">{}</span><b>{}</b></button>", esc(cq), esc(emo), esc(&cq.to_uppercase())));
            }
            h.push_str("</div>");
        } else {
            let title = pk
                .gif_cat
                .as_deref()
                .map(|c| match c {
                    "__fav" => "Favorites".to_string(),
                    "__trend" => "Trending GIFs".to_string(),
                    other => other.to_string(),
                })
                .unwrap_or_else(|| format!("Search: {}", q.trim()));
            h.push_str(&format!("<div class=\"ccx-row\" style=\"margin-bottom:8px\"><button class=\"btn grey sm\" type=\"button\" data-act=\"pk-gifback\">← Back</button><span class=\"ccx-muted\" style=\"font-size:12px\">{}</span></div>", esc(&title)));
            if pk.gif_loading {
                h.push_str("<div class=\"ccx-empty\"><span class=\"ccx-spinner\"></span><span class=\"ccx-muted\">Searching GIFs…</span></div>");
            }
            let list: Vec<Value> = if pk.gif_cat.as_deref() == Some("__fav") {
                app.state.gif_favs.clone()
            } else {
                pk.gif_list.clone()
            };
            if !pk.gif_loading && list.is_empty() {
                h.push_str("<div class=\"ccx-empty\"><span class=\"emoji\">🔍</span><span class=\"ccx-muted\">No GIFs found. Try \"crab\", \"ship\" or \"dance\".</span></div>");
            }
            if !list.is_empty() {
                h.push_str("<div class=\"ccx-gif-grid\">");
                for (i, g) in list.iter().enumerate() {
                    let gid = g.get("id").and_then(|v| v.as_str()).unwrap_or("");
                    let label = g.get("label").and_then(|v| v.as_str()).unwrap_or("GIF");
                    let emo = g.get("emo").and_then(|v| v.as_str()).unwrap_or("🎞️");
                    let url = g.get("url").and_then(|v| v.as_str()).unwrap_or("");
                    let prev = g
                        .get("prev")
                        .and_then(|v| v.as_str())
                        .filter(|s| !s.is_empty())
                        .unwrap_or(url);
                    let fav = app
                        .state
                        .gif_favs
                        .iter()
                        .any(|f| f.get("id").and_then(|v| v.as_str()) == Some(gid));
                    let hue = (label.len() * 47 + 120) % 360;
                    let art = if !prev.is_empty() {
                        format!(
                            "<img src=\"{}\" alt=\"{}\" loading=\"lazy\">",
                            esc(prev),
                            esc(label)
                        )
                    } else {
                        format!("<span class=\"g-emo emoji\" style=\"font-size:36px\">{}</span><b style=\"text-shadow:0 1px 4px #000;position:relative\">{}</b>", esc(emo), esc(label))
                    };
                    h.push_str(&format!(
                        "<div class=\"ccx-gif-item\" style=\"background:linear-gradient(135deg,hsl({hue} 65% 42%),hsl({} 65% 25%))\"><button type=\"button\" data-act=\"pk-gif\" data-idx=\"{i}\" style=\"all:unset;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;height:100%;min-height:90px\">{art}</button><button type=\"button\" class=\"ccx-gif-star{}\" data-act=\"pk-giffav\" data-idx=\"{i}\" data-id=\"{}\" aria-label=\"Favorite\">{}</button></div>",
                        (hue + 50) % 360,
                        if fav { " on" } else { "" },
                        esc(gid), if fav { "★" } else { "☆" }
                    ));
                }
                h.push_str("</div>");
            }
        }
        h.push_str("</div>");
        let src = if pk.gif_cat.as_deref() == Some("__fav") {
            "Your favorite GIFs. Click ★ to remove.".to_string()
        } else if pk.gif_source.starts_with("giphy") {
            "Live GIFs from Giphy via the server proxy or direct API.".to_string()
        } else if !pk.gif_source.is_empty() && pk.gif_source != "offline" {
            format!("Live GIFs from {}.", pk.gif_source)
        } else {
            "Offline GIF library (no network needed). Click ☆ to save to Favorites.".to_string()
        };
        let foot = if pk.gif_loading {
            "Loading live GIFs…".to_string()
        } else {
            src
        };
        h.push_str(&format!(
            "<div class=\"ccx-picker-foot\"><span>{}</span></div>",
            esc(&foot)
        ));
        h.push_str("</div>");
        return h;
    }
    if pk.tab == "sticker" {
        h.push_str(&format!("<div style=\"padding:8px 8px 0\"><input class=\"ccx-pk-search\" id=\"pkSearch\" placeholder=\"Search stickers\" value=\"{}\"></div><div class=\"ccx-picker-body\">", esc(&q)));
        let stickers = data::value("STICKERS");
        let ql = q.to_lowercase();
        let mut count = 0;
        if let Some(obj) = stickers.as_object() {
            h.push_str("<div class=\"ccx-emoji-sec\"><h5>ChudCord Web stickers</h5><div class=\"ccx-grid\" style=\"grid-template-columns:repeat(4,1fr);gap:8px\">");
            for (k, s) in obj {
                let name = s.get("name").and_then(|v| v.as_str()).unwrap_or(k);
                if !ql.is_empty()
                    && !name.to_lowercase().contains(&ql)
                    && !k.to_lowercase().contains(&ql)
                {
                    continue;
                }
                count += 1;
                h.push_str(&format!("<button type=\"button\" class=\"ccx-card\" data-act=\"pk-sticker\" data-id=\"{}\" data-tip=\"{}\" style=\"padding:6px;align-items:center;gap:2px\"><span style=\"width:64px;height:64px\">{}</span><span class=\"ccx-item-sub\">{}</span></button>", esc(k), esc(name), s.get("svg").and_then(|v| v.as_str()).unwrap_or(""), esc(name)));
            }
            h.push_str("</div></div>");
        }
        if count == 0 {
            h.push_str("<div class=\"ccx-empty\"><span class=\"emoji\">🔍</span><span class=\"ccx-muted\">No stickers match.</span></div>");
        }
        h.push_str("</div></div>");
        return h;
    }
    // Emoji tab
    h.push_str(&format!("<div style=\"padding:8px 8px 0\"><input class=\"ccx-pk-search\" id=\"pkSearch\" placeholder=\"Search emoji\" value=\"{}\"></div><div class=\"ccx-picker-body\">", esc(&q)));
    let ql = q.trim().to_lowercase();
    if !ql.is_empty() {
        let found = data::search_emojis(&ql);
        if found.is_empty() {
            h.push_str("<div class=\"ccx-empty\"><span class=\"emoji\">🦀</span><span class=\"ccx-muted\">No emoji match that search.</span></div>");
        } else {
            h.push_str(&format!("<div class=\"ccx-emoji-sec\"><h5>Search results ({})</h5><div class=\"ccx-emoji-grid\">", found.len()));
            for (ch, name) in found.iter().take(120) {
                let toned = data::tone_emoji(ch, app.state.skin_tone);
                h.push_str(&format!("<button type=\"button\" class=\"emoji\" data-act=\"pk-emoji\" data-id=\"{}\" data-name=\"{}\" title=\":{}:\">{}</button>", esc(&toned), esc(name), esc(name), esc(&toned)));
            }
            h.push_str("</div></div>");
        }
    } else {
        // Frequently used
        let freq: Vec<String> = app.state.emoji_freq.iter().take(24).cloned().collect();
        if !freq.is_empty() {
            h.push_str("<div class=\"ccx-emoji-sec\"><h5>🕒 Frequently Used</h5><div class=\"ccx-emoji-grid\">");
            for e in freq {
                h.push_str(&format!("<button type=\"button\" class=\"emoji\" data-act=\"pk-emoji\" data-id=\"{}\" data-name=\"emoji\" title=\"emoji\">{}</button>", esc(&e), esc(&e)));
            }
            h.push_str("</div></div>");
        }
        for c in data::arr("EMOJI_CATS") {
            let cid = c.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let cname = c.get("name").and_then(|v| v.as_str()).unwrap_or("");
            let cicon = c.get("icon").and_then(|v| v.as_str()).unwrap_or("😀");
            let collapsed = pk.collapsed.contains(cid);
            h.push_str(&format!("<div class=\"ccx-emoji-sec\"><h5 style=\"cursor:pointer\" data-act=\"pk-collapse\" data-id=\"{}\">{} {} {}</h5>", esc(cid), esc(cicon), esc(cname), if collapsed { "▸" } else { "▾" }));
            if !collapsed {
                h.push_str("<div class=\"ccx-emoji-grid\">");
                if let Some(list) = c.get("list").and_then(|l| l.as_array()) {
                    for e in list {
                        let ch = e.get("e").and_then(|v| v.as_str()).unwrap_or("");
                        let name = e.get("n").and_then(|v| v.as_str()).unwrap_or("");
                        let toned = data::tone_emoji(ch, app.state.skin_tone);
                        h.push_str(&format!("<button type=\"button\" class=\"emoji\" data-act=\"pk-emoji\" data-id=\"{}\" data-name=\"{}\" title=\":{}:\">{}</button>", esc(&toned), esc(name), esc(name), esc(&toned)));
                    }
                }
                h.push_str("</div>");
            }
            h.push_str("</div>");
        }
    }
    h.push_str("</div>");
    h.push_str("<div class=\"ccx-picker-foot\"><span>Click to insert</span><span class=\"ccx-grow\"></span><span>Shift-click keeps picker open</span></div></div>");
    h
}

fn menu_html(app: &App, menu: &Menu) -> String {
    let items: String = menu.items.iter().enumerate().map(|(i, it)| format!(
        "<button type=\"button\" class=\"mi{}\" data-act=\"menu-item\" data-i=\"{}\" role=\"menuitem\">{}<span class=\"mi-l\">{}{}</span></button>",
        if it.danger { " danger" } else { "" }, i, it.icon, esc(&it.label),
        if it.sub.is_empty() { String::new() } else { format!("<small>{}</small>", esc(&it.sub)) }
    )).collect();
    let _ = app;
    format!("<div class=\"menu\" role=\"menu\" style=\"left:{}px;top:{}px;min-width:232px\">{items}</div>", menu.x.min(900.0), menu.y.min(620.0))
}

// ============================================================================
// Modals
// ============================================================================

fn modal_shell(title: &str, body: String, footer: String, wide: bool) -> String {
    format!(
        "<div class=\"ccx-backdrop\" data-act=\"close-modal\" style=\"z-index:320\"><div class=\"ccx-modal{} {}\" data-act=\"noop\"><div class=\"ccx-modal-h\"><h2>{}</h2><button class=\"ico-btn\" type=\"button\" data-act=\"close-modal\" aria-label=\"Close\">{}</button></div><div class=\"ccx-modal-b\">{}</div>{}</div></div>",
        if wide { " wide" } else { "" }, "", esc(title), data::icon_w("x", 20), body, if footer.is_empty() { String::new() } else { format!("<div class=\"ccx-modal-f\">{footer}</div>") }
    )
}

fn field(label: &str, id: &str, value: &str, placeholder: &str) -> String {
    format!(
        "<div class=\"ccx-field\"><label>{}</label><input class=\"ccx-input\" id=\"{}\" value=\"{}\" placeholder=\"{}\" autocomplete=\"off\"></div>",
        esc(label), esc(id), esc(value), esc(placeholder)
    )
}

pub fn modal_html(app: &App, modal: &Modal) -> String {
    let d = &modal.data;
    let sid = app.active_server.clone().unwrap_or_default();
    match modal.kind.as_str() {
        "new-server" => {
            let join_block = if app.online.connected {
                "<div class=\"ccx-card\" style=\"margin-top:12px\"><b style=\"color:var(--header)\">Have an invite already?</b><div class=\"ccx-muted\" style=\"margin:2px 0 8px\">Join an existing online server with an invite link or code.</div><button class=\"btn grey\" type=\"button\" data-act=\"join-server\" style=\"width:100%\">Join a Server</button></div>"
            } else {
                ""
            };
            modal_shell(
                "Create a Server",
                format!(
                    "<p class=\"ccx-muted\" style=\"margin-bottom:12px\">Your server is where you and your friends hang out. Make yours and start talking.</p><div class=\"ccx-field\"><label>Server Icon (emoji)</label><input class=\"ccx-input\" id=\"m-icon\" value=\"🦀\" maxlength=\"8\" style=\"max-width:100px;font-size:22px\"></div><div class=\"ccx-field\"><label>Template</label><select class=\"ccx-input\" id=\"m-template\"><option value=\"blank\">Blank — just a text and voice channel</option><option value=\"community\">Community — rules, announcements, general, forum, events</option><option value=\"gaming\">Gaming — LFG, clips, voice lounges</option><option value=\"study\">Study Group — notes, resources, focus room</option><option value=\"art\">Art Corner — showcase, feedback, challenges</option></select></div>{}{}",
                    field("Server Name", "m-name", "", "My Server"),
                    join_block
                ),
                "<button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn brand\" type=\"button\" data-act=\"create-server\">Create Server</button>".into(),
                false,
            )
        }
        "join-server" => {
            let pre = d.get("code").and_then(|v| v.as_str()).unwrap_or("");
            let note = if app.online.connected {
                "Paste an invite link or code from the server you want to join."
            } else {
                "You are offline. Sign in under Settings → My Account → Online Account first, then join with an invite."
            };
            modal_shell(
                "Join a Server",
                format!(
                    "<p class=\"ccx-muted\" style=\"margin-bottom:12px\">{}</p><div class=\"ccx-field\"><label>Invite link or code</label><input class=\"ccx-input\" id=\"joinCode\" value=\"{}\" placeholder=\"hTKzmak or …#invite/hTKzmak\" autocomplete=\"off\"></div>",
                    esc(note), esc(pre)
                ),
                "<button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Back</button><button class=\"btn brand\" type=\"button\" data-act=\"join-server-submit\">Join Server</button>".into(),
                false,
            )
        }
        "new-channel" => {
            let srv = app.cur_server_ref().cloned().unwrap_or(Value::Null);
            let mut cat_opts = String::new();
            if let Some(cats) = srv.get("categories").and_then(|c| c.as_array()) {
                for c in cats {
                    let cid = c.get("id").and_then(|v| v.as_str()).unwrap_or("");
                    let cname = c.get("name").and_then(|v| v.as_str()).unwrap_or("");
                    let sel = d.get("cat").and_then(|v| v.as_str()) == Some(cid);
                    cat_opts.push_str(&format!("<option value=\"{}\"{}>{}</option>", esc(cid), if sel { " selected" } else { "" }, esc(cname)));
                }
            }
            modal_shell(
                "Create Channel",
                format!(
                    "{}<div class=\"ccx-field\"><label>Channel Type</label><select class=\"ccx-input\" id=\"m-type\"><option value=\"text\"># Text — send messages, images and GIFs</option><option value=\"voice\">🔊 Voice — hang out with voice and video</option><option value=\"stage\">🎙️ Stage — present to a live audience</option><option value=\"forum\">💬 Forum — organize posts by topic and tags</option><option value=\"announcement\">📣 Announcement — only moderators can post</option><option value=\"rules\">📜 Rules — server rules channel</option></select></div><div class=\"ccx-field\"><label>Category</label><select class=\"ccx-input\" id=\"m-cat\">{cat_opts}</select></div>",
                    field("Channel Name", "m-name", "", "new-channel")
                ),
                "<button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn brand\" type=\"button\" data-act=\"create-channel\">Create Channel</button>".into(),
                false,
            )
        }
        "new-category" => modal_shell("Create Category", field("Category Name", "m-name", "", "New Category"), "<button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn brand\" type=\"button\" data-act=\"create-category\">Create Category</button>".into(), false),
        "new-role" => modal_shell(
            "Create Role",
            format!("{}<div class=\"ccx-field\"><label>Role Color</label><input type=\"color\" id=\"m-color\" value=\"#5865f2\" style=\"width:52px;height:36px;background:none;border:0\"></div><div class=\"ccx-field\"><label><input type=\"checkbox\" id=\"m-hoist\" checked> Display role members separately from online members</label></div>", field("Role Name", "m-name", "", "new role")),
            "<button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn brand\" type=\"button\" data-act=\"create-role\">Create Role</button>".into(),
            false,
        ),
        "edit-role" => {
            let rid = d.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let role = app.cur_server_ref().and_then(|s| s.get("roles")).and_then(|r| r.as_array()).and_then(|a| a.iter().find(|r| r.get("id").and_then(|v| v.as_str()) == Some(rid))).cloned().unwrap_or(json!({}));
            let name = role.get("name").and_then(|v| v.as_str()).unwrap_or("");
            let color = role.get("color").and_then(|v| v.as_str()).unwrap_or("#5865f2");
            let hoist = role.get("hoist").and_then(|v| v.as_bool()).unwrap_or(false);
            modal_shell(
                "Edit Role",
                format!("{}<div class=\"ccx-field\"><label>Role Color</label><input type=\"color\" id=\"m-color\" value=\"{}\" style=\"width:52px;height:36px;background:none;border:0\"></div><div class=\"ccx-field\"><label><input type=\"checkbox\" id=\"m-hoist\"{}> Display role members separately</label></div>", field("Role Name", "m-name", name, "role name"), esc(color), if hoist { " checked" } else { "" }),
                format!("<input type=\"hidden\" id=\"m-id\" value=\"{}\"><button class=\"btn danger\" type=\"button\" data-act=\"delete-role\" data-id=\"{}\">Delete</button><span class=\"ccx-grow\"></span><button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn brand\" type=\"button\" data-act=\"save-role\">Save Role</button>", esc(rid), esc(rid)),
                false,
            )
        }
        "nitro-gift" => {
            let sel = d.get("months").and_then(|v| v.as_str()).unwrap_or("1");
            let note = d.get("note").and_then(|v| v.as_str()).unwrap_or("");
            let mut opts = String::new();
            for (id, label, price, emoji) in pages::gift_tiers() {
                opts.push_str(&format!(
                    r#"<button type="button" class="gift-opt{on}" data-act="gift-pick" data-id="{id}"><span class="emoji">{emoji}</span><b>{label}</b><small>{price}</small></button>"#,
                    on = if sel == id { " on" } else { "" },
                    id = id,
                    emoji = emoji,
                    label = label,
                    price = price
                ));
            }
            let picked = d.get("to").and_then(|v| v.as_str()).unwrap_or("");
            let chosen = if picked.is_empty() { app.state.friends.first().cloned().unwrap_or_default() } else { picked.to_string() };
            let mut friend_opts = String::new();
            for fid in &app.state.friends {
                let name = app.user_name(fid);
                friend_opts.push_str(&format!(
                    r#"<option value="{id}"{sel}>{name}</option>"#,
                    id = esc(fid),
                    sel = if *fid == chosen { " selected" } else { "" },
                    name = esc(&name)
                ));
            }
            let has_friends = !friend_opts.is_empty();
            let to_field = if has_friends {
                format!(r#"<div class="ccx-field" style="margin-top:12px"><label for="giftTo">Send to</label><select class="ccx-input" id="giftTo">{}</select></div>"#, friend_opts)
            } else {
                r#"<div class="ccx-field" style="margin-top:12px"><label>Send to</label><div class="ccx-muted" style="font-size:13px">You have no friends yet. Add a friend in the Friends tab, then come back to send a gift.</div></div>"#.to_string()
            };
            modal_shell(
                "Gift Nitro",
                format!(
                    r#"<p class="ccx-muted" style="font-size:13px;margin:0 0 12px">Give the gift of Nitro to a friend. Pick a length, add a note and send it their way.</p><div class="gift-pick">{opts}</div>{to_field}<div class="ccx-field"><label for="giftMsg">Message (optional)</label><textarea class="ccx-input" id="giftMsg" rows="2" maxlength="120" placeholder="Enjoy Nitro! 🎁">{note}</textarea></div><p class="ccx-muted" style="font-size:12px;margin:0">This is a demo: nothing is charged and no real gift is sent.</p>"#,
                    opts = opts,
                    to_field = to_field,
                    note = esc(note)
                ),
                format!(
                    r#"<button class="btn grey" type="button" data-act="close-modal">Cancel</button><button class="btn brand" type="button" data-act="gift-send"{dis}>Send Gift</button>"#,
                    dis = if has_friends { "" } else { " disabled" }
                ),
                false,
            )
        }
        "new-event" => {
            let default_dt = {
                let d = js_sys::Date::new(&wasm_bindgen::JsValue::from_f64(data::now_ms() + 86_400_000.0));
                format!("{:04}-{:02}-{:02}T{:02}:{:02}", d.get_full_year(), d.get_month() + 1, d.get_date(), 18, 0)
            };
            let mut locs = String::from("<option value=\"\">No location (external)</option>");
            if let Some(srv) = app.cur_server_ref() {
                if let Some(cats) = srv.get("categories").and_then(|c| c.as_array()) {
                    for ch in cats.iter().flat_map(|c| c.get("channels").and_then(|x| x.as_array()).into_iter().flatten()) {
                        let ct = ch.get("type").and_then(|v| v.as_str()).unwrap_or("text");
                        if ct == "voice" {
                            let id = ch.get("id").and_then(|v| v.as_str()).unwrap_or("");
                            let n = ch.get("name").and_then(|v| v.as_str()).unwrap_or(id);
                            locs.push_str(&format!("<option value=\"{}\">🔊 {}</option>", esc(id), esc(n)));
                        }
                    }
                }
            }
            modal_shell(
                "Create Event",
                format!(
                    "{}<div class=\"ccx-row\" style=\"align-items:flex-start\"><div style=\"flex:1\">{}</div><div style=\"flex:1\">{}</div></div><div class=\"ccx-field\">{}</div><div class=\"ccx-field\"><label>Description</label><textarea class=\"ccx-input\" id=\"m-desc\" maxlength=\"400\" placeholder=\"What is the event about?\"></textarea></div><div class=\"ccx-field\"><label>Location</label><select class=\"ccx-input\" id=\"m-loc\">{locs}</select></div>",
                    field("Event Title", "m-name", "", "Game Night"),
                    field("Starts", "m-start", &default_dt, ""),
                    field("Ends", "m-end", &default_dt.replace("T18:00", "T20:00"), ""),
                    field("External Location (optional)", "m-extloc", "", "https://… or place"),
                ),
                "<button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn brand\" type=\"button\" data-act=\"create-event\">Create Event</button>".into(),
                false,
            )
        }
        "edit-channel" => {
            let cid = d.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let ch = app.state.channel(cid).cloned().unwrap_or(json!({}));
            let nsfw = ch.get("nsfw").and_then(|v| v.as_bool()).unwrap_or(false);
            modal_shell(
                &format!("Edit #{}", ch.get("name").and_then(|v| v.as_str()).unwrap_or("channel")),
                format!(
                    "{}<div class=\"ccx-field\"><label>Channel Topic</label><textarea class=\"ccx-input\" id=\"m-topic\" maxlength=\"1024\">{}</textarea></div><div class=\"ccx-row\"><div style=\"flex:1\">{}</div><div style=\"flex:1\">{}</div></div><div class=\"ccx-field\"><label><input type=\"checkbox\" id=\"m-nsfw\"{}> Age-restricted channel (NSFW)</label></div>",
                    field("Channel Name", "m-name", ch.get("name").and_then(|v| v.as_str()).unwrap_or(""), "channel-name"),
                    esc(ch.get("topic").and_then(|v| v.as_str()).unwrap_or("")),
                    field("Slowmode (seconds, 0 = off)", "m-slowmode", &ch.get("slowmode").and_then(|v| v.as_i64()).unwrap_or(0).to_string(), "0"),
                    field("User Limit (voice, 0 = unlimited)", "m-limit", &ch.get("limit").and_then(|v| v.as_i64()).unwrap_or(0).to_string(), "0"),
                    if nsfw { " checked" } else { "" }
                ),
                format!("<input type=\"hidden\" id=\"m-id\" value=\"{}\"><button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn brand\" type=\"button\" data-act=\"save-channel\">Save Changes</button>", esc(cid)),
                false,
            )
        }
        "move-channel" => {
            let cid = d.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let mut opts = String::new();
            if let Some(cats) = app.cur_server_ref().and_then(|s| s.get("categories")).and_then(|c| c.as_array()) {
                for c in cats {
                    let id = c.get("id").and_then(|v| v.as_str()).unwrap_or("");
                    let n = c.get("name").and_then(|v| v.as_str()).unwrap_or("");
                    opts.push_str(&format!("<option value=\"{}\">{}</option>", esc(id), esc(n)));
                }
            }
            modal_shell("Move Channel", format!("<input type=\"hidden\" id=\"m-id\" value=\"{}\"><div class=\"ccx-field\"><label>Move to Category</label><select class=\"ccx-input\" id=\"m-cat\">{opts}</select></div>", esc(cid)), "<button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn brand\" type=\"button\" data-act=\"save-move-channel\">Move</button>".into(), false)
        }
        "new-thread" => {
            let ch_id = d.get("ch").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).unwrap_or(&sid);
            let is_forum = app.state.channel(ch_id).and_then(|c| c.get("type")).and_then(|v| v.as_str()) == Some("forum");
            let ch_forum = if is_forum { ch_id.to_string() } else {
                // Find a forum channel in the server, or fall back to current channel.
                app.cur_server_ref().and_then(|s| s.get("categories")).and_then(|c| c.as_array()).and_then(|cats| cats.iter().flat_map(|c| c.get("channels").and_then(|x| x.as_array()).into_iter().flatten()).find(|ch| ch.get("type").and_then(|v| v.as_str()) == Some("forum")).and_then(|ch| ch.get("id")).and_then(|v| v.as_str()).map(String::from)).unwrap_or_else(|| ch_id.to_string())
            };
            let ch = app.state.channel(&ch_forum).cloned().unwrap_or(json!({}));
            let forum = ch.get("type").and_then(|v| v.as_str()) == Some("forum");
            let mut tag_opts = String::new();
            if let Some(tags) = ch.get("tags").and_then(|t| t.as_array()) {
                for t in tags {
                    if let Some(tag) = t.as_str() {
                        tag_opts.push_str(&format!("<option value=\"{}\">#{}</option>", esc(tag), esc(tag)));
                    }
                }
            }
            let tag_field = if forum && !tag_opts.is_empty() { format!("<div class=\"ccx-field\"><label>Tag</label><select class=\"ccx-input\" id=\"m-tag\">{tag_opts}</select></div>") } else { String::new() };
            modal_shell(
                if forum { "New Forum Post" } else { "Start a Thread" },
                format!("{}<input type=\"hidden\" id=\"m-ch\" value=\"{}\">{}{}", field("Title", "m-name", "", "Post title"), esc(&ch_forum), tag_field, "<div class=\"ccx-field\"><label>Message</label><textarea class=\"ccx-input\" id=\"m-body\" maxlength=\"4000\" placeholder=\"Write your post…\"></textarea></div>"),
                "<button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn brand\" type=\"button\" data-act=\"create-thread-post\">Post</button>".into(),
                false,
            )
        }
        "edit-msg" => {
            let ch = d.get("ch").and_then(|v| v.as_str()).unwrap_or("");
            let mid = d.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let text = app.state.msgs(ch).into_iter().find(|m| m.get("id").and_then(|v| v.as_str()) == Some(mid)).and_then(|m| m.get("text").and_then(|v| v.as_str()).map(String::from)).unwrap_or_default();
            modal_shell(
                "Edit Message",
                format!("<div class=\"ccx-field\"><label>Message</label><textarea class=\"ccx-input\" id=\"m-text\" maxlength=\"6000\" style=\"min-height:120px\">{}</textarea></div><input type=\"hidden\" id=\"m-ch\" value=\"{}\"><input type=\"hidden\" id=\"m-id\" value=\"{}\">", esc(&text), esc(ch), esc(mid)),
                "<button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn brand\" type=\"button\" data-act=\"save-edit-msg\">Save</button>".into(),
                false,
            )
        }
        "confirm" => {
            let title = d.get("title").and_then(|v| v.as_str()).unwrap_or("Are you sure?");
            let body = d.get("body").and_then(|v| v.as_str()).unwrap_or("");
            let id = d.get("id").and_then(|v| v.as_str()).unwrap_or("");
            modal_shell(title, format!("<p class=\"ccx-muted\">{}</p>", esc(body)), format!("<button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn danger\" type=\"button\" data-act=\"confirm-run\" data-id=\"{}\">Confirm</button>", esc(id)), false)
        }
        "ban" => {
            let uid = d.get("id").and_then(|v| v.as_str()).unwrap_or("");
            modal_shell(&format!("Ban {}", app.user_name(uid)), format!("<p class=\"ccx-muted\" style=\"margin-bottom:10px\">Ban <b>{}</b> from this server? They will be removed and cannot rejoin until unbanned.</p>{}", esc(&app.user_name(uid)), field("Reason", "m-reason", "", "Optional reason")), format!("<input type=\"hidden\" id=\"m-id\" value=\"{}\"><button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn danger\" type=\"button\" data-act=\"do-ban\">Ban Member</button>", esc(uid)), false)
        }
        "timeout" => {
            let uid = d.get("id").and_then(|v| v.as_str()).unwrap_or("");
            modal_shell(&format!("Timeout {}", app.user_name(uid)), format!("<p class=\"ccx-muted\" style=\"margin-bottom:10px\">Prevent this member from sending messages for a period of time.</p>{}<div class=\"ccx-field\"><label>Duration</label><select class=\"ccx-input\" id=\"m-minutes\"><option value=\"60\">1 minute</option><option value=\"300\">5 minutes</option><option value=\"600\">10 minutes</option><option value=\"3600\">1 hour</option><option value=\"86400\">1 day</option><option value=\"604800\">1 week</option></select></div>", field("Reason", "m-reason", "", "Optional reason")), format!("<input type=\"hidden\" id=\"m-id\" value=\"{}\"><button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn brand\" type=\"button\" data-act=\"do-timeout\">Timeout</button>", esc(uid)), false)
        }
        "nickname" => {
            let uid = d.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let key = format!("{sid}:{uid}");
            let cur = app.state.extra.get("nicknames").and_then(|n| n.get(&key)).and_then(|v| v.as_str()).unwrap_or("").to_string();
            modal_shell(&format!("Change Nickname — {}", app.user_name(uid)), field("Nickname", "m-nick", &cur, "Leave empty to reset"), format!("<input type=\"hidden\" id=\"m-id\" value=\"{}\"><button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn brand\" type=\"button\" data-act=\"do-nick\">Save</button>", esc(uid)), false)
        }
        "member-roles" => {
            let uid = d.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let srv = app.cur_server_ref().cloned().unwrap_or(json!({}));
            let mine: Vec<String> = srv.get("memberRoles").and_then(|mr| mr.get(uid)).and_then(|a| a.as_array()).map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect()).unwrap_or_default();
            let mut list = String::new();
            for r in srv.get("roles").and_then(|r| r.as_array()).cloned().unwrap_or_default() {
                let rid = r.get("id").and_then(|v| v.as_str()).unwrap_or("");
                let name = r.get("name").and_then(|v| v.as_str()).unwrap_or("");
                let color = r.get("color").and_then(|v| v.as_str()).unwrap_or("#99aab5");
                list.push_str(&format!("<label class=\"ccx-list-row\" style=\"cursor:pointer\"><input type=\"checkbox\" data-role=\"{}\"{}><span class=\"ccx-role-dot\" style=\"background:{}\"></span><span class=\"ccx-grow\">{}</span></label>", esc(rid), if mine.contains(&rid.to_string()) { " checked" } else { "" }, esc(color), esc(name)));
            }
            modal_shell(&format!("Roles — {}", app.user_name(uid)), format!("<input type=\"hidden\" id=\"m-id\" value=\"{}\"><div class=\"ccx-stack\" style=\"gap:4px\">{}</div>", esc(uid), list), "<button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn brand\" type=\"button\" data-act=\"do-member-roles\">Save Roles</button>".into(), false)
        }
        "edit-note" => {
            let uid = d.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let cur = app.state.notes.get(uid).and_then(|v| v.as_str()).unwrap_or("").to_string();
            modal_shell(&format!("Note — {}", app.user_name(uid)), format!("<input type=\"hidden\" id=\"m-id\" value=\"{}\"><div class=\"ccx-field\"><label>Only you can see this note</label><textarea class=\"ccx-input\" id=\"m-note\" maxlength=\"300\">{}</textarea></div>", esc(uid), esc(&cur)), "<button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn brand\" type=\"button\" data-act=\"save-note\">Save Note</button>".into(), false)
        }
        "online" => online_modal(app),
        "new-dm" => {
            let mut rows = String::new();
            for (id, u) in app.all_known_users() {
                let name = u.get("name").and_then(|v| v.as_str()).unwrap_or(&id);
                let status = u.get("status").and_then(|v| v.as_str()).unwrap_or("offline");
                rows.push_str(&format!("<button type=\"button\" class=\"ccx-list-row\" style=\"width:100%;text-align:left\" data-act=\"open-dm\" data-id=\"{}\">{}<span class=\"ccx-grow\"><b style=\"color:var(--header)\">{}</b><div class=\"ccx-muted\">@{}</div></span><span class=\"ccx-pill\">{}</span></button>", esc(&id), avatar_html(app, &id, 36, true, true), esc(name), esc(&app.user_username(&id)), status));
            }
            if rows.is_empty() {
                rows = "<div class=\"ccx-empty\"><span class=\"emoji\">👋</span><span class=\"ccx-muted\">No people yet. Add a friend first.</span></div>".into();
            }
            modal_shell("Create DM", format!("<p class=\"ccx-muted\" style=\"margin-bottom:10px\">Pick someone to start a direct message. Add a friend to see people here.</p><div class=\"ccx-inline-form\"><input class=\"ccx-input\" id=\"newDmSearch\" placeholder=\"Search people\" value=\"\"><button class=\"btn brand sm\" type=\"button\" data-act=\"new-dm-search\">Search</button></div><div class=\"ccx-stack\" style=\"gap:4px\">{}</div>", rows), String::new(), false)
        }
        "quick-switch" => {
            let mut rows = String::new();
            if let Some(other) = d.get("dm").and_then(|v| v.as_str()) {
                rows.push_str(&format!("<button type=\"button\" class=\"ccx-list-row\" style=\"width:100%;text-align:left\" data-act=\"open-dm\" data-id=\"{}\">{}<span class=\"ccx-grow\"><b style=\"color:var(--header)\">{}</b><div class=\"ccx-muted\">Direct Message</div></span></button>", esc(other), avatar_html(app, other, 32, true, true), esc(&app.user_name(other))));
            } else {
                for srv in &app.state.servers {
                    let sname = srv.get("name").and_then(|v| v.as_str()).unwrap_or("Server");
                    rows.push_str(&format!("<div class=\"ccx-label\" style=\"margin:8px 0 4px\">{}</div>", esc(sname)));
                    if let Some(cats) = srv.get("categories").and_then(|c| c.as_array()) {
                        for ch in cats.iter().flat_map(|c| c.get("channels").and_then(|x| x.as_array()).into_iter().flatten()) {
                            let id = ch.get("id").and_then(|v| v.as_str()).unwrap_or("");
                            let n = ch.get("name").and_then(|v| v.as_str()).unwrap_or(id);
                            rows.push_str(&format!("<button type=\"button\" class=\"ccx-list-row\" style=\"width:100%;text-align:left;margin-bottom:3px\" data-act=\"open-channel\" data-id=\"{}\"><span style=\"color:var(--muted)\">{}</span><span class=\"ccx-grow\">{}</span></button>", esc(id), if ch.get("type").and_then(|v| v.as_str()) == Some("voice") { data::icon_w("speaker", 16) } else { data::icon_w("hash", 16) }, esc(n)));
                        }
                    }
                }
                for dm in &app.state.dms {
                    rows.push_str(&format!("<button type=\"button\" class=\"ccx-list-row\" style=\"width:100%;text-align:left;margin-bottom:3px\" data-act=\"open-dm\" data-id=\"{}\">{}<span class=\"ccx-grow\">{}</span></button>", esc(dm), avatar_html(app, dm, 22, false, false), esc(&app.user_name(dm))));
                }
            }
            modal_shell("Find or start a conversation", format!("<p class=\"ccx-muted\" style=\"margin-bottom:8px\">Jump to a channel or direct message.</p><div class=\"ccx-stack\" style=\"gap:2px\">{}</div>", rows), String::new(), false)
        }
        "server-guide" => {
            let name = app.cur_server_ref().and_then(|s| s.get("name")).and_then(|v| v.as_str()).unwrap_or("Server").to_string();
            modal_shell(&format!("{} — Server Guide", name), pages::server_guide_body(app), String::new(), true)
        }
        "remind" => {
            let mid = d.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let ch = d.get("ch").and_then(|v| v.as_str()).unwrap_or("");
            let mut body = String::from("<p class=\"ccx-muted\" style=\"margin-bottom:10px\">When should ChudCord remind you about this message?</p><div class=\"ccx-stack\" style=\"gap:6px\">");
            for (label, ms) in [("In 1 minute", 60000), ("In 30 minutes", 1800000), ("In 1 hour", 3600000), ("In 3 hours", 10800000), ("Tomorrow", 86400000)] {
                body.push_str(&format!("<button class=\"btn grey\" type=\"button\" data-act=\"remind-set\" data-id=\"{}\" data-ch=\"{}\" data-ms=\"{}\">⏰ {}</button>", esc(mid), esc(ch), ms, label));
            }
            body.push_str("</div>");
            modal_shell("Remind Me", body, "<button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button>".into(), false)
        }
        "new-poll" => modal_shell(
            "Create Poll",
            format!("{}<div class=\"ccx-field\"><label>Option 1</label><input class=\"ccx-input\" id=\"m-o1\" placeholder=\"First choice\"></div><div class=\"ccx-field\"><label>Option 2</label><input class=\"ccx-input\" id=\"m-o2\" placeholder=\"Second choice\"></div><div class=\"ccx-field\"><label>Option 3 (optional)</label><input class=\"ccx-input\" id=\"m-o3\"></div><div class=\"ccx-field\"><label>Option 4 (optional)</label><input class=\"ccx-input\" id=\"m-o4\"></div>", field("Question", "m-name", "", "What should we do?")),
            "<button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn brand\" type=\"button\" data-act=\"create-poll\">Post Poll</button>".into(),
            false,
        ),
        "gif-open" => {
            let gif = d.get("gif").cloned().unwrap_or(json!({}));
            let label = gif.get("label").and_then(|v| v.as_str()).unwrap_or("GIF");
            let emo = gif.get("emo").and_then(|v| v.as_str()).unwrap_or("🎞️");
            let url = gif.get("url").and_then(|v| v.as_str()).unwrap_or("");
            let hue = (label.len() * 47 + 120) % 360;
            let art = if !url.is_empty() {
                format!("<img src=\"{}\" alt=\"{}\" style=\"max-width:100%;max-height:360px;border-radius:10px\">", esc(url), esc(label))
            } else {
                format!("<div style=\"height:260px;width:100%;border-radius:10px;background:linear-gradient(135deg,hsl({hue} 65% 42%),hsl({} 65% 25%));display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff\"><span style=\"font-size:80px\">{}</span><b style=\"font-size:22px\">{}</b></div>", (hue + 50) % 360, esc(emo), esc(label))
            };
            modal_shell(
                label,
                format!("<div style=\"display:flex;flex-direction:column;align-items:center;gap:10px\">{art}<span class=\"ccx-muted\">Send this GIF to the current channel as a message.</span></div>"),
                "<button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn brand\" type=\"button\" data-act=\"gif-send-open\">Send GIF</button>".into(),
                false,
            )
        }
        "lightbox" => {
            let src = d.get("src").and_then(|v| v.as_str()).unwrap_or("");
            let alt = d.get("alt").and_then(|v| v.as_str()).unwrap_or("Image");
            format!("<div class=\"ccx-backdrop\" data-act=\"close-modal\" style=\"z-index:320;background:rgba(0,0,0,.88)\"><div data-act=\"noop\" style=\"display:flex;flex-direction:column;align-items:center;gap:12px;max-width:94vw\"><img src=\"{}\" alt=\"{}\" style=\"max-width:90vw;max-height:78vh;border-radius:10px;box-shadow:0 12px 40px rgba(0,0,0,.6);object-fit:contain\"><div class=\"ccx-row\"><a class=\"btn brand sm\" href=\"{}\" download=\"{}\" target=\"_blank\" rel=\"noopener\" style=\"text-decoration:none\">Download original</a><button class=\"btn grey sm\" type=\"button\" data-act=\"close-modal\">Close</button></div></div></div>", esc(src), esc(alt), esc(src), esc(alt))
        }
        "forward" => {
            let mut rows = String::new();
            for dm in &app.state.dms {
                let pid = format!("dm:{dm}");
                let sel = app.forward_picks.iter().any(|p| p == &pid);
                rows.push_str(&format!("<button type=\"button\" class=\"ccx-list-row fw-row{}\" style=\"width:100%;text-align:left\" data-act=\"forward-pick\" data-id=\"{}\">{}<span class=\"ccx-grow\"><b style=\"color:var(--header)\">{}</b><div class=\"ccx-muted\">Direct Message</div></span><span class=\"fw-check\">{}</span></button>", if sel { " sel" } else { "" }, esc(&pid), avatar_html(app, dm, 30, false, false), esc(&app.user_name(dm)), if sel { "✓" } else { "" }));
            }
            for srv in &app.state.servers {
                let sname = srv.get("name").and_then(|v| v.as_str()).unwrap_or("Server");
                if let Some(cats) = srv.get("categories").and_then(|c| c.as_array()) {
                    for ch in cats.iter().flat_map(|c| c.get("channels").and_then(|x| x.as_array()).into_iter().flatten()) {
                        let ct = ch.get("type").and_then(|v| v.as_str()).unwrap_or("text");
                        if ct != "text" && ct != "announcement" && ct != "forum" {
                            continue;
                        }
                        let cid = ch.get("id").and_then(|v| v.as_str()).unwrap_or("");
                        let cname = ch.get("name").and_then(|v| v.as_str()).unwrap_or(cid);
                        let sel = app.forward_picks.iter().any(|p| p == cid);
                        rows.push_str(&format!("<button type=\"button\" class=\"ccx-list-row fw-row{}\" style=\"width:100%;text-align:left\" data-act=\"forward-pick\" data-id=\"{}\"><span style=\"color:var(--muted)\">{}</span><span class=\"ccx-grow\"><b style=\"color:var(--header)\">#{}</b><div class=\"ccx-muted\">{}</div></span><span class=\"fw-check\">{}</span></button>", if sel { " sel" } else { "" }, esc(cid), data::icon_w("hash", 16), esc(cname), esc(sname), if sel { "✓" } else { "" }));
                    }
                }
            }
            if rows.is_empty() {
                rows = "<div class=\"ccx-empty\"><span class=\"ccx-muted\">No channels to forward to.</span></div>".into();
            }
            let count = app.forward_picks.len();
            let draft = d.get("text").and_then(|v| v.as_str()).unwrap_or("");
            let src_id = d.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let src_ch = d.get("ch").and_then(|v| v.as_str()).unwrap_or("");
            let mut preview = String::new();
            if let Some(m) = app.state.msgs(src_ch).into_iter().find(|m| m.get("id").and_then(|v| v.as_str()) == Some(src_id)) {
                let author = m.get("authorId").or_else(|| m.get("author_id")).and_then(|v| v.as_str()).unwrap_or("you").to_string();
                let text = m.get("text").and_then(|v| v.as_str()).unwrap_or("");
                let shown: String = if text.is_empty() { "(attachment, GIF or voice message)".to_string() } else { text.chars().take(140).collect() };
                preview = format!("<div style=\"display:flex;gap:8px;align-items:flex-start;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--hover);margin-bottom:10px\">{}<div style=\"min-width:0\"><b style=\"color:var(--header);font-size:13px\">{}</b><div class=\"ccx-muted\" style=\"font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere\">{}</div></div></div>", avatar_html(app, &author, 28, false, false), esc(&app.user_name(&author)), esc(&shown));
            }
            let send_label = if count > 0 { format!("Send ({count})") } else { "Send".to_string() };
            modal_shell("Forward Message", format!("{}<p class=\"ccx-muted\" style=\"margin-bottom:8px\">Pick one or more places. The message is copied with its attachments, GIF and poll.</p><div class=\"ccx-stack fw-list\" style=\"gap:2px;max-height:260px;overflow:auto\">{}</div><div class=\"ccx-field\" style=\"margin-top:10px\"><label>Optional message</label><input class=\"ccx-input\" id=\"fwText\" maxlength=\"500\" value=\"{}\" placeholder=\"Add an optional message...\" autocomplete=\"off\"></div>", preview, rows, esc(draft)), format!("<span class=\"ccx-muted\" style=\"margin-right:auto;font-size:12px\">{} selected</span><button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Cancel</button><button class=\"btn brand\" type=\"button\" data-act=\"forward-send\"{}>{}</button>", count, if count == 0 { " disabled" } else { "" }, esc(&send_label)), false)
        }
        "app-launcher" => format!("<div class=\"ccx-backdrop\" data-act=\"close-modal\" style=\"z-index:320\"><div class=\"ccx-apps-launch\" data-act=\"noop\"><div class=\"al-search\">{}<input id=\"alSearch\" placeholder=\"Search apps and commands\" value=\"{}\" autocomplete=\"off\"><kbd class=\"al-esc\">ESC</kbd></div><div class=\"al-body\" id=\"alBody\">{}</div><button class=\"al-more\" id=\"alMore\" type=\"button\" data-act=\"al-more\">Discover More Apps {}</button></div></div>", data::icon_w("search", 18), esc(&app.apps_query), pages::app_launcher_body(app), data::icon_w("chevRight", 14)),
        other => modal_shell("Dialog", format!("<p class=\"ccx-muted\">Unknown dialog: {}</p>", esc(other)), "<button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Close</button>".into(), false),
    }
}

fn online_modal(app: &App) -> String {
    let tab = match app.online.login_tab.as_str() {
        "register" => "register",
        "guest" => "guest",
        _ => "login",
    };
    let default_url = if app.online.url.is_empty() {
        let origin = web_sys::window()
            .and_then(|w| w.location().origin().ok())
            .unwrap_or_default();
        if origin.starts_with("https://") || origin.ends_with(":3000") {
            origin
        } else {
            "http://localhost:3000".into()
        }
    } else {
        app.online.url.clone()
    };
    let tabs = format!(
        "<div class=\"ccx-tabs\" style=\"padding:0 0 12px\"><button class=\"ccx-tab{}\" type=\"button\" data-act=\"online-tab\" data-id=\"login\">Log In</button><button class=\"ccx-tab{}\" type=\"button\" data-act=\"online-tab\" data-id=\"register\">Register</button><button class=\"ccx-tab{}\" type=\"button\" data-act=\"online-tab\" data-id=\"guest\">Quick Join</button></div>",
        if tab == "login" { " on" } else { "" }, if tab == "register" { " on" } else { "" }, if tab == "guest" { " on" } else { "" }
    );
    let status = if app.online.is_online() {
        format!(
            "<div class=\"ccx-card\" style=\"margin-bottom:12px\"><b style=\"color:var(--header)\">{} as {}</b><span class=\"ccx-muted\">{}{}</span><div class=\"ccx-row\" style=\"margin-top:6px\"><button class=\"btn grey sm\" type=\"button\" data-act=\"online-reconnect\">Reconnect</button><button class=\"btn danger sm\" type=\"button\" data-act=\"online-logout\">Log Out</button></div></div>",
            if app.online.connected { "Connected" } else if app.online.connecting { "Connecting…" } else { "Signed in (not connected)" },
            esc(&app.online.username),
            esc(&if app.online.url.is_empty() { "same origin".to_string() } else { app.online.url.clone() }),
            ""
        )
    } else {
        String::new()
    };
    let error = if app.online.error.is_empty() {
        String::new()
    } else {
        format!(
            "<div class=\"ccx-error\" style=\"margin-bottom:8px\">⚠️ {}</div>",
            esc(&app.online.error)
        )
    };
    let form = if app.online.is_online() {
        "<p class=\"ccx-muted\" style=\"font-size:13px\">Log out to sign in with a different account. Online mode syncs servers, channels, messages, DMs, friends and presence with the ChudCord chat server.</p>".to_string()
    } else {
        let url_field = format!("<div class=\"ccx-field\"><label>Server URL</label><input class=\"ccx-input\" id=\"onlineUrl\" value=\"{}\" placeholder=\"http://localhost:3000\"></div>", esc(&default_url));
        let creds = if tab == "guest" {
            format!("<div class=\"ccx-field\"><label>Display Name</label><input class=\"ccx-input\" id=\"onlineName\" value=\"{}\" placeholder=\"How others see you\" maxlength=\"32\"></div>", esc(&app.online.login_name))
        } else {
            format!(
                "<div class=\"ccx-field\"><label>Username</label><input class=\"ccx-input\" id=\"onlineUser\" value=\"{}\" placeholder=\"3-20 letters or numbers\" autocomplete=\"username\"></div>{}<div class=\"ccx-field\"><label>Password</label><input class=\"ccx-input\" type=\"password\" id=\"onlinePass\" value=\"\" placeholder=\"At least 4 characters\" autocomplete=\"current-password\"></div>{}<button class=\"btn brand\" type=\"button\" data-act=\"online-submit\">{}</button>",
                esc(&app.online.login_user),
                if tab == "register" { format!("<div class=\"ccx-field\"><label>Display Name (optional)</label><input class=\"ccx-input\" id=\"onlineName\" value=\"{}\" placeholder=\"How others see you\"></div>", esc(&app.online.login_name)) } else { String::new() },
                if tab == "register" { "<p class=\"ccx-muted\" style=\"font-size:12px;margin-bottom:8px\">Registration may need an invite code depending on the server settings. Leave the invite field empty if the server does not ask for one.</p><div class=\"ccx-field\"><label>Invite Code (optional)</label><input class=\"ccx-input\" id=\"onlineInvite\" placeholder=\"Server invite code\"></div>".to_string() } else { String::new() },
                if tab == "register" { "Create Account" } else { "Log In" }
            )
        };
        let guest_btn = if tab == "guest" {
            "<button class=\"btn brand\" type=\"button\" data-act=\"online-submit\">Join as Guest</button>"
        } else {
            ""
        };
        format!(
            "{}{}{}{}<p class=\"ccx-muted\" style=\"font-size:12px;margin-top:10px\">Start the server with <code>node server/server.js</code> (PORT 3000 by default). Accounts and data stay on that server. Offline data works without any account.</p>",
            tabs, url_field, creds, guest_btn
        )
    };
    let body = format!("{status}{error}{form}");
    modal_shell(
        "Online Account",
        body,
        "<button class=\"btn grey\" type=\"button\" data-act=\"close-modal\">Close</button>".into(),
        false,
    )
}
