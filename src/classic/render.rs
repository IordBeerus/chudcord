//! HTML rendering for the Classic shell, sidebar, friends home, channels,
//! messages, voice/stage views, forums and threads.

use serde_json::{json, Value};
use wasm_bindgen::JsCast;
use wasm_bindgen_futures::spawn_local;

use super::data;
use super::pages;
use super::{App, Overlay};
use crate::classic::data::esc;

pub fn toast(msg: &str, icon: &str) {
    let Some(doc) = web_sys::window().and_then(|w| w.document()) else {
        return;
    };
    let Some(host) = doc.get_element_by_id("toasts") else {
        return;
    };
    while host.child_element_count() > 2 {
        if let Some(first) = host.first_element_child() {
            let _ = host.remove_child(&first);
        } else {
            break;
        }
    }
    let Ok(el) = doc.create_element("div") else {
        return;
    };
    let id = format!("t{}", data::uid());
    let _ = el.set_attribute("id", &id);
    el.set_class_name("toast");
    el.set_inner_html(&format!(
        "<span class=\"emoji\">{}</span><span>{}</span>",
        esc(icon),
        esc(msg)
    ));
    let _ = host.append_child(&el);
    spawn_local(async move {
        gloo_sleep(2800).await;
        if let Some(el) = data::by_id(&id) {
            el.set_class_name("toast out");
            gloo_sleep(240).await;
            if let Some(el) = data::by_id(&id) {
                el.remove();
            }
        }
    });
}

async fn gloo_sleep(ms: u32) {
    let promise = js_sys::Promise::new(&mut |resolve, _reject| {
        if let Some(w) = web_sys::window() {
            let _ = w.set_timeout_with_callback_and_timeout_and_arguments_0(&resolve, ms as i32);
        }
    });
    let _ = wasm_bindgen_futures::JsFuture::from(promise).await;
}

pub fn badge_img(id: &str, size: u32) -> String {
    let Some(b) = data::map_entry("BADGES", id) else {
        return String::new();
    };
    let src = b
        .get("src")
        .or_else(|| b.get("art"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let name = b.get("name").and_then(|v| v.as_str()).unwrap_or(id);
    let desc = b.get("desc").and_then(|v| v.as_str()).unwrap_or("");
    let tip = if desc.is_empty() {
        name.to_string()
    } else {
        format!("{name}: {desc}")
    };
    if src.is_empty() {
        return String::new();
    }
    format!(
        "<img src=\"{}\" width=\"{size}\" height=\"{size}\" alt=\"{}\" title=\"{}\" loading=\"lazy\" style=\"object-fit:contain\">",
        esc(src), esc(name), esc(&tip)
    )
}

pub fn status_dot_html(status: &str, size: u32) -> String {
    if size < 24 {
        return String::new();
    }
    let label = match status {
        "online" => "Online",
        "idle" => "Idle",
        "dnd" => "Do Not Disturb",
        _ => "Offline",
    };
    format!(
        "<span class=\"st {}\" data-tip=\"{}\"><i></i></span>",
        esc(status),
        label
    )
}

pub fn name_style(app: &App, id: &str) -> (String, String) {
    let u = app.get_user(id);
    let font = u
        .get("nameFont")
        .and_then(|v| v.as_str())
        .unwrap_or("default");
    let effect = u
        .get("nameEffect")
        .and_then(|v| v.as_str())
        .unwrap_or("solid");
    let c1 = u
        .get("nameC1")
        .and_then(|v| v.as_str())
        .unwrap_or("#ffffff");
    let c2 = u
        .get("nameC2")
        .and_then(|v| v.as_str())
        .unwrap_or("#5865f2");
    if font == "default" && effect == "solid" && c1.eq_ignore_ascii_case("#ffffff") {
        return (String::new(), String::new());
    }
    let cls = format!(" ns ns-f-{} ns-x-{}", esc(font), esc(effect));
    let style = format!("--n1:{};--n2:{};", esc(c1), esc(c2));
    (cls, style)
}

pub fn deco_html(app: &App, id: &str, size: u32) -> String {
    if size < 24 {
        return String::new();
    }
    let u = app.get_user(id);
    let d = u.get("deco").and_then(|v| v.as_str()).unwrap_or("none");
    if d.is_empty() || d == "none" {
        return String::new();
    }
    if let Some(asset) = data::map_entry("DECO_ASSETS", d) {
        let src = asset.get("src").and_then(|v| v.as_str()).unwrap_or("");
        let fit = asset.get("fit").and_then(|v| v.as_f64()).unwrap_or(1.7);
        if !src.is_empty() {
            return format!("<img class=\"deco-img\" style=\"--ds:{fit}\" src=\"{}\" alt=\"\" draggable=\"false\">", esc(src));
        }
    }
    let emoji = data::arr("DECORATIONS")
        .into_iter()
        .find(|x| x.get(0).and_then(|v| v.as_str()) == Some(d))
        .and_then(|x| x.get(2).and_then(|v| v.as_str()).map(String::from))
        .unwrap_or_default();
    if emoji.is_empty() {
        return String::new();
    }
    format!(
        "<span class=\"deco deco-{}\" aria-hidden=\"true\"><i class=\"emoji\">{}</i></span>",
        esc(d),
        emoji
    )
}

pub fn nameplate(app: &App, id: &str) -> (String, String) {
    let u = app.get_user(id);
    let n = u
        .get("nameplate")
        .and_then(|v| v.as_str())
        .unwrap_or("none");
    if n.is_empty() || n == "none" {
        return (String::new(), String::new());
    }
    if let Some(asset) = data::map_entry("NAMEPLATE_ASSETS", n) {
        if let Some(img) = asset.get("img").and_then(|v| v.as_str()) {
            return (
                format!(" np np-anim np-{}", esc(n)),
                format!(
                    "<img class=\"np-img\" src=\"{}\" alt=\"\" aria-hidden=\"true\">",
                    esc(img)
                ),
            );
        }
        let src = asset.get("src").and_then(|v| v.as_str()).unwrap_or("");
        return (format!(" np np-anim np-{}", esc(n)), format!("<video class=\"np-video\" src=\"{}\" autoplay loop muted playsinline aria-hidden=\"true\"></video>", esc(src)));
    }
    (format!(" np np-{}", esc(n)), String::new())
}

pub fn valid_cosmetic(list: &str, id: &str) -> bool {
    data::arr(list)
        .into_iter()
        .any(|x| x.get(0).and_then(|v| v.as_str()) == Some(id))
}

pub fn frame_pb_of(frame: &str) -> Option<f64> {
    data::map_entry("FRAME_ASSETS", frame)
        .map(|a| a.get("pb").and_then(|v| v.as_f64()).unwrap_or(90.0))
}

pub fn frame_pb(app: &App, id: &str) -> Option<f64> {
    let u = app.get_user(id);
    let f = u.get("frame").and_then(|v| v.as_str()).unwrap_or("");
    if f.is_empty() || f == "none" || !valid_cosmetic("FRAMES", f) {
        return None;
    }
    frame_pb_of(f)
}

pub fn frame_layer(app: &App, id: &str) -> String {
    let u = app.get_user(id);
    let f = u.get("frame").and_then(|v| v.as_str()).unwrap_or("none");
    if f.is_empty() || f == "none" || !valid_cosmetic("FRAMES", f) {
        return String::new();
    }
    let Some(a) = data::map_entry("FRAME_ASSETS", f) else {
        return String::new();
    };
    let part = |cls: &str, key: &str| -> String {
        a.get(key)
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .map(|s| {
                format!(
                    "<img class=\"frame-{cls}\" src=\"{}\" alt=\"\" draggable=\"false\">",
                    esc(s)
                )
            })
            .unwrap_or_default()
    };
    format!(
        "<div class=\"frame-layer\" aria-hidden=\"true\">{}{}{}</div>",
        part("mid", "mid"),
        part("top", "top"),
        part("bottom", "bottom")
    )
}

pub fn profile_effect(app: &App, id: &str) -> String {
    let u = app.get_user(id);
    let e = u
        .get("profileEffect")
        .and_then(|v| v.as_str())
        .unwrap_or("none");
    if e.is_empty() || e == "none" || !valid_cosmetic("PROFILE_EFFECTS", e) {
        return String::new();
    }
    let Some(a) = data::map_entry("PROFILE_EFFECT_ASSETS", e) else {
        return String::new();
    };
    let src = a.get("src").and_then(|v| v.as_str()).unwrap_or("");
    let poster = a.get("poster").and_then(|v| v.as_str()).unwrap_or("");
    if src.is_empty() {
        return String::new();
    }
    format!(
        "<div class=\"pfx-layer\" aria-hidden=\"true\"><video class=\"pfx-video\" src=\"{}\"{} autoplay loop muted playsinline></video></div>",
        esc(src),
        if poster.is_empty() { String::new() } else { format!(" poster=\"{}\"", esc(poster)) }
    )
}

pub fn avatar_html(app: &App, id: &str, size: u32, show_status: bool, show_deco: bool) -> String {
    let u = app.get_user(id);
    let name = u.get("name").and_then(|v| v.as_str()).unwrap_or(id);
    let img = u.get("avatarImg").and_then(|v| v.as_str()).unwrap_or("");
    let em = u.get("avatar").and_then(|v| v.as_str()).unwrap_or("");
    let face = if !img.is_empty() {
        format!("<img src=\"{}\" alt=\"\">", esc(img))
    } else if !em.is_empty() {
        format!("<span class=\"emoji\">{}</span>", em)
    } else {
        esc(&initials(name))
    };
    let face_cls = if !img.is_empty() {
        "face"
    } else if !em.is_empty() {
        "face emo"
    } else {
        "face"
    };
    let color = u.get("color").and_then(|v| v.as_str()).unwrap_or("#5865f2");
    let status = u
        .get("status")
        .and_then(|v| v.as_str())
        .unwrap_or("offline");
    format!(
        "<span class=\"avatar\" style=\"--s:{size}px;--av:{}\"><span class=\"{face_cls}\">{face}</span>{}{}</span>",
        esc(color),
        if show_deco { deco_html(app, id, size) } else { String::new() },
        if show_status { status_dot_html(status, size) } else { String::new() }
    )
}

pub fn initials(name: &str) -> String {
    let mut parts = name.split_whitespace();
    let a = parts.next().and_then(|p| p.chars().next()).unwrap_or('?');
    let b = parts.next().and_then(|p| p.chars().next());
    match b {
        Some(b) => format!("{}{}", a.to_uppercase(), b.to_uppercase()),
        None => a.to_uppercase().to_string(),
    }
}

pub fn activity_text(app: &App, id: &str) -> String {
    let u = app.get_user(id);
    if u.get("status").and_then(|v| v.as_str()) == Some("offline") {
        return String::new();
    }
    let a = u.get("activity");
    let Some(a) = a else { return String::new() };
    if a.is_null() {
        let ce = u.get("customEmoji").and_then(|v| v.as_str()).unwrap_or("");
        let ct = u.get("customText").and_then(|v| v.as_str()).unwrap_or("");
        if ce.is_empty() && ct.is_empty() {
            return String::new();
        }
        return format!("{ce} {ct}").trim().to_string();
    }
    match a.get("type").and_then(|v| v.as_str()).unwrap_or("") {
        "custom" => format!(
            "{} {}",
            a.get("emoji").and_then(|v| v.as_str()).unwrap_or(""),
            a.get("text").and_then(|v| v.as_str()).unwrap_or("")
        )
        .trim()
        .to_string(),
        "playing" => format!(
            "Playing {}",
            a.get("text").and_then(|v| v.as_str()).unwrap_or("")
        ),
        "listening" => format!(
            "Listening to {}",
            a.get("text").and_then(|v| v.as_str()).unwrap_or("")
        ),
        _ => String::new(),
    }
}

fn server_role_color(app: &App, sid: &str, uid: &str) -> Option<String> {
    let s = app.state.server(sid)?;
    let roles = s.get("roles").and_then(|v| v.as_array())?;
    let mine = s
        .get("memberRoles")
        .and_then(|v| v.get(uid))
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let mut best: Option<(f64, String)> = None;
    for rid in mine.iter().filter_map(|v| v.as_str()) {
        if let Some(r) = roles
            .iter()
            .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(rid))
        {
            let pos = r.get("pos").and_then(|v| v.as_f64()).unwrap_or(0.0);
            let color = r.get("color").and_then(|v| v.as_str()).unwrap_or("#ffffff");
            if best.as_ref().map(|(p, _)| pos > *p).unwrap_or(true) {
                best = Some((pos, color.to_string()));
            }
        }
    }
    best.map(|(_, c)| c)
}

fn display_name(app: &App, uid: &str) -> String {
    app.user_name(uid)
}

fn logo_svg(size: u32) -> String {
    let raw = data::value("LOGO_SVG").as_str().unwrap_or("").to_string();
    if raw.is_empty() {
        return data::icon_w("chat", size);
    }
    raw.replacen(
        "<svg",
        &format!("<svg width=\"{size}\" height=\"{size}\""),
        1,
    )
}

pub fn render_shell(app: &mut App) {
    let Some(doc) = web_sys::window().and_then(|w| w.document()) else {
        return;
    };
    if let Some(root) = doc
        .document_element()
        .and_then(|e| e.dyn_into::<web_sys::HtmlElement>().ok())
    {
        let _ = root
            .style()
            .set_property("--side-w", &format!("{}px", app.state.side_w));
    }
    let narrow = web_sys::window()
        .and_then(|w| w.inner_width().ok())
        .and_then(|v| v.as_f64())
        .unwrap_or(1200.0)
        <= 1240.0;
    let mut drawer = false;
    if let Some(body) = doc.body() {
        let _ = body
            .class_list()
            .toggle_with_force("nav-open", app.side_open);
        if !narrow {
            let _ = body.class_list().remove_1("members-drawer");
        }
        drawer = body.class_list().contains("members-drawer");
    }
    // Page title (with unread badge when the setting is on)
    {
        let unread_total: u64 = app
            .state
            .unread
            .iter()
            .filter(|(k, _)| !k.starts_with("th:"))
            .filter_map(|(_, v)| v.as_u64())
            .sum();
        let base = if let Some(ch) = app.active_channel.as_deref() {
            if let Some(other) = ch.strip_prefix("dm:") {
                format!("{} — ChudCord", app.user_name(other))
            } else {
                let cname = app
                    .state
                    .channel(ch)
                    .and_then(|c| c.get("name"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("channel")
                    .to_string();
                let sname = app
                    .cur_server_ref()
                    .and_then(|s| s.get("name"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("ChudCord")
                    .to_string();
                format!("#{cname} | {sname} — ChudCord")
            }
        } else {
            "Friends — ChudCord".to_string()
        };
        let title = if app.state.cfg_bool(&["notif", "titleBadge"]) && unread_total > 0 {
            format!("({}) {base}", unread_total.min(99))
        } else {
            base
        };
        doc.set_title(&title);
    }
    // Titlebar (old app layout: history left, context center, shop/inbox/help right)
    let can_back = app.hist_idx > 0;
    let can_fwd = app.hist_idx + 1 < app.history.len();
    let (tb_ico, tb_name) = if let Some(s) = app.cur_server_ref() {
        (
            format!(
                r#"<span class="tb-ico">{}</span>"#,
                super::state::State::server_icon(s)
            ),
            s.get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("Server")
                .to_string(),
        )
    } else if let Some(other) = app
        .active_channel
        .as_deref()
        .and_then(|c| c.strip_prefix("dm:"))
    {
        (
            avatar_html(app, other, 18, false, false),
            display_name(app, other),
        )
    } else {
        (
            format!(
                r#"<span class="tb-ico" style="background:var(--accent)">{}</span>"#,
                logo_svg(14)
            ),
            "Friends".to_string(),
        )
    };
    let unread_total: u64 = app.state.unread.values().filter_map(|v| v.as_u64()).sum();
    let pending_in = app
        .state
        .pending
        .iter()
        .filter(|p| p.get("dir").and_then(|v| v.as_str()) == Some("in"))
        .count();
    let dot = if unread_total + pending_in as u64 > 0 {
        "<b></b>"
    } else {
        ""
    };
    data::set_html(
        "titlebar",
        &format!(
            r#"<div class="tb-side l"><button class="tb-btn" type="button" data-act="nav-back" aria-label="Back" data-tip="Back" data-tip-pos="bottom"{back_dis}>{back}</button><button class="tb-btn" type="button" data-act="nav-forward" aria-label="Forward" data-tip="Forward" data-tip-pos="bottom"{fwd_dis}>{fwd}</button></div><div class="tb-title">{ico}<span class="ellip">{name}</span></div><div class="tb-side r"><button class="tb-btn" type="button" data-act="shop" aria-label="Shop" data-tip="Shop" data-tip-pos="bottom">{gift}</button><button class="tb-btn tb-badge" type="button" data-act="inbox" aria-label="Inbox" data-tip="Inbox" data-tip-pos="bottom">{inbox}{dot}</button><button class="tb-btn" type="button" data-act="help" aria-label="Help" data-tip="Help" data-tip-pos="bottom">{help}</button></div>"#,
            back = data::icon_w("arrowL", 18),
            fwd = data::icon_w("arrowR", 18),
            back_dis = if can_back { "" } else { " disabled" },
            fwd_dis = if can_fwd { "" } else { " disabled" },
            ico = tb_ico,
            name = esc(&tb_name),
            gift = data::icon_w("gift", 18),
            inbox = data::icon_w("inbox", 18),
            dot = dot,
            help = data::icon_w("help", 18),
        ),
    );
    render_rail(app);
    render_sidebar(app);
    render_user_area(app);
    render_main(app);
    if let Some(scrim) = data::by_id("scrim") {
        if app.side_open || drawer {
            let _ = scrim.remove_attribute("hidden");
        } else {
            let _ = scrim.set_attribute("hidden", "");
        }
    }
}

fn render_rail(app: &mut App) {
    let unread_total: u64 = app.state.unread.values().filter_map(|v| v.as_u64()).sum();
    let pending_in = app
        .state
        .pending
        .iter()
        .filter(|p| p.get("dir").and_then(|v| v.as_str()) == Some("in"))
        .count();
    let total_badge = unread_total + pending_in as u64;
    let active_dm = app
        .active_channel
        .as_deref()
        .and_then(|c| c.strip_prefix("dm:"))
        .map(String::from);
    let on_home = app.active_server.is_none() && active_dm.is_none();
    let home_badge = if total_badge > 0 {
        format!(r#"<span class="badge">{}</span>"#, total_badge.min(99))
    } else {
        String::new()
    };
    let mut html = format!(
        r#"<div class="rail-item{act}"><span class="rail-pill"></span><button class="rail-btn home{act}" type="button" data-act="home" data-tip="Direct Messages" data-tip-pos="right" aria-label="Direct Messages">{logo}{badge}</button></div>"#,
        act = if on_home { " active" } else { "" },
        logo = logo_svg(28),
        badge = home_badge,
    );
    // Unread DM avatars, like the old rail
    for id in app.state.dms.clone() {
        let key = format!("dm:{id}");
        let unread = app.state.unread_count(&key);
        if unread == 0 || active_dm.as_deref() == Some(id.as_str()) {
            continue;
        }
        let name = app.user_name(&id);
        html.push_str(&format!(
            r#"<div class="rail-item unread"><span class="rail-pill"></span><button class="rail-btn" type="button" data-act="open-dm" data-id="{id}" data-tip="{name}" data-tip-pos="right" aria-label="{name}" style="background:transparent">{av}<span class="rail-badge">{n}</span></button></div>"#,
            id = esc(&id),
            name = esc(&name),
            av = avatar_html(app, &id, 48, false, false),
            n = unread.min(99),
        ));
    }
    html.push_str(r#"<div class="rail-sep"></div>"#);
    if total_badge > 0 {
        html.push_str(r#"<div class="rail-item"><button class="rail-readall" type="button" data-act="read-all" data-tip="Mark Everything as Read" data-tip-pos="right" aria-label="Mark Everything as Read">Read All</button></div>"#);
    }
    let folders = app.state.folders.clone();
    let mut rendered: Vec<String> = Vec::new();
    for f in &folders {
        let fid = f.get("id").and_then(|v| v.as_str()).unwrap_or("");
        let servers = f
            .get("servers")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();
        let open = f.get("open").and_then(|v| v.as_bool()).unwrap_or(true);
        let mut inner = format!(
            r#"<div class="rail-item"><button class="rail-btn" type="button" data-act="folder-toggle" data-id="{}" data-tip="{}" data-tip-pos="right" style="border-radius:14px;background:var(--active)">{}</button></div>"#,
            esc(fid),
            esc(f.get("name").and_then(|v| v.as_str()).unwrap_or("Folder")),
            data::icon_w("folder", 22)
        );
        if open {
            for sv in &servers {
                if let Some(sid) = sv.as_str() {
                    if app.state.server(sid).is_some() && !rendered.contains(&sid.to_string()) {
                        rendered.push(sid.to_string());
                        inner.push_str(&server_rail_item(app, sid));
                    }
                }
            }
        }
        html.push_str(&format!(r#"<div class="rail-folder">{inner}</div>"#));
    }
    for sv in &app.state.servers {
        let sid = sv
            .get("id")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        if rendered.contains(&sid) {
            continue;
        }
        html.push_str(&server_rail_item(app, &sid));
    }
    html.push_str(&format!(
        r#"<div class="rail-item"><button class="rail-btn green" type="button" data-act="new-server" data-tip="Add a Server" data-tip-pos="right" aria-label="Add a Server">{plus}</button></div><div class="rail-item"><button class="rail-btn green" type="button" data-act="discover" data-tip="Explore Discoverable Servers" data-tip-pos="right" aria-label="Discover">{compass}</button></div>"#,
        plus = data::icon_w("plus", 22),
        compass = data::icon_w("compass", 22),
    ));
    data::set_html("rail", &html);
}

fn server_rail_item(app: &App, sid: &str) -> String {
    let Some(s) = app.state.server(sid) else {
        return String::new();
    };
    let name = s.get("name").and_then(|v| v.as_str()).unwrap_or(sid);
    let active = app.active_server.as_deref() == Some(sid);
    let mentions: u64 = s
        .get("categories")
        .and_then(|c| c.as_array())
        .map(|cats| {
            cats.iter()
                .flat_map(|cat| {
                    cat.get("channels")
                        .and_then(|c| c.as_array())
                        .into_iter()
                        .flatten()
                })
                .filter_map(|ch| ch.get("id").and_then(|v| v.as_str()))
                .map(|ch| app.state.unread_count(ch))
                .sum()
        })
        .unwrap_or(0);
    let icon = super::state::State::server_icon(s);
    let mut cls = String::from("rail-btn");
    if active {
        cls.push_str(" active");
    }
    format!(
        "<div class=\"rail-item{} {}\"><span class=\"rail-pill\"></span><button class=\"{cls}\" type=\"button\" data-act=\"open-server\" data-id=\"{}\" data-ctx=\"server\" data-tip=\"{}\" data-tip-pos=\"right\" aria-label=\"{}\">{}{}</button></div>",
        if active { "active" } else { "" },
        if mentions > 0 { "unread" } else { "" },
        esc(sid),
        esc(name),
        esc(name),
        icon,
        if mentions > 0 { format!("<span class=\"rail-badge\">{}</span>", mentions.min(99)) } else { String::new() },
    )
}

fn render_sidebar(app: &mut App) {
    let Some(doc) = web_sys::window().and_then(|w| w.document()) else {
        return;
    };
    let sb = doc.get_element_by_id("sidebar");
    let Some(sb) = sb else { return };
    let html = if app.active_server.is_none() {
        home_sidebar_html(app)
    } else {
        server_sidebar_html(app)
    };
    let prev = data::by_id("sideScroll").map(|e| e.scroll_top());
    sb.set_inner_html(&html);
    if let (Some(prev), Some(el)) = (prev, data::by_id("sideScroll")) {
        el.set_scroll_top(prev);
    }
}

fn home_sidebar_html(app: &App) -> String {
    let pending_in = app
        .state
        .pending
        .iter()
        .filter(|p| p.get("dir").and_then(|v| v.as_str()) == Some("in"))
        .count();
    let on_home = app.active_channel.is_none();
    let mut dms = app.state.dms.clone();
    dms.sort_by_key(|id| {
        if app.state.pinned_ch.contains(&format!("dm:{id}")) {
            0
        } else {
            1
        }
    });
    let dm_rows: String = dms.iter().map(|id| {
        let u = app.get_user(id);
        let name = u.get("name").and_then(|v| v.as_str()).unwrap_or(id);
        let key = format!("dm:{id}");
        let unread = app.state.unread_count(&key);
        let active = app.active_channel.as_deref() == Some(key.as_str());
        let pinned = app.state.pinned_ch.contains(&key);
        let act = activity_text(app, id);
        let sub = if !act.is_empty() { act } else { status_label(&app.user_status(id)).to_string() };
        format!(
            r#"<button class="dm-row{active}{unread}{pinned}" type="button" data-act="open-dm" data-id="{id}" data-ctx="dm">{av}<span class="dm-txt"><span class="dm-name ellip" style="display:block">{name}</span><span class="dm-sub ellip" style="display:block">{sub}</span></span>{badge}<span class="ico-btn x" data-act="close-dm" data-id="{id}" role="button" aria-label="Close DM">{x}</span></button>"#,
            active = if active { " active" } else { "" },
            unread = if unread > 0 { " unread" } else { "" },
            pinned = if pinned { " pinned" } else { "" },
            id = esc(id),
            av = avatar_html(app, id, 32, true, true),
            name = esc(name),
            sub = esc(&sub),
            badge = if unread > 0 && !active { format!(r#"<span class="badge">{}</span>"#, unread.min(99)) } else { String::new() },
            x = data::icon_w("x", 14),
        )
    }).collect();
    let hint = if dms.is_empty() {
        r#"<p class="hint" style="padding:8px 18px;font-size:13px">No DMs yet. Use Find or start a conversation above.</p>"#.to_string()
    } else {
        String::new()
    };
    format!(
        r#"<div class="side-head" style="padding:0"><button class="find-btn" type="button" data-act="quick-switch">Find or start a conversation</button></div>
         <div class="side-scroll" id="sideScroll">
           <button class="side-row{home_on}" type="button" data-act="friends">{friends}<span style="flex:1">Friends</span>{pending}</button>
           <button class="side-row" type="button" data-act="inbox">{mail}<span style="flex:1">Message Requests</span></button>
           <button class="side-row" type="button" data-act="nitro">{rocket}<span style="flex:1">Nitro</span><span class="hub-new">NEW</span></button>
           <button class="side-row" type="button" data-act="shop">{gift}<span style="flex:1">Shop</span></button>
           <button class="side-row" type="button" data-act="quests">{star}<span style="flex:1">Quests</span><span class="hub-new">NEW</span></button>
           <div class="dm-head"><span>Direct Messages</span><button class="ico-btn" type="button" data-act="new-dm" data-tip="Create DM" aria-label="Create DM">{plus}</button></div>
           {dm_rows}{hint}
         </div>"#,
        home_on = if on_home { " active" } else { "" },
        friends = data::icon_w("friends", 20),
        pending = if pending_in > 0 {
            format!(r#"<span class="badge">{}</span>"#, pending_in)
        } else {
            String::new()
        },
        mail = data::icon_w("mail", 20),
        rocket = data::icon_w("rocket", 20),
        gift = data::icon_w("gift", 20),
        star = data::icon_w("star", 20),
        plus = data::icon_w("plus", 16),
        dm_rows = dm_rows,
        hint = hint,
    )
}

pub fn status_label(st: &str) -> &'static str {
    match st {
        "online" => "Online",
        "idle" => "Idle",
        "dnd" => "Do Not Disturb",
        _ => "Offline",
    }
}

fn server_sidebar_html(app: &App) -> String {
    let Some(s) = app.cur_server_ref() else {
        return String::new();
    };
    let sid = app.active_server.as_deref().unwrap_or("");
    let name = s.get("name").and_then(|v| v.as_str()).unwrap_or("Server");
    let boosts = s.get("boosts").and_then(|v| v.as_u64()).unwrap_or(0);
    let boost_badge = badge_img(
        &format!("server-boost-level-{}", boost_level_badge(boosts)),
        20,
    );
    let mut html = format!(
        r#"<button class="side-head hbtn" type="button" data-act="server-menu" id="serverHead" aria-label="Server menu"><span class="t ellip">{}</span><span class="chev">{}</span></button>
         <div class="side-scroll" id="sideScroll">"#,
        esc(name),
        data::icon_w("chevDown", 16)
    );
    let events = server_events(app, sid);
    if let Some(ev) = events
        .iter()
        .find(|e| e.get("live").and_then(|v| v.as_bool()).unwrap_or(false))
    {
        html.push_str(&format!(
            r#"<button class="ccx-card" style="width:100%;padding:8px;margin-bottom:6px;text-align:left" type="button" data-act="events"><span class="ccx-row"><span class="ccx-good-pill">LIVE</span><b class="ellip" style="color:var(--header)">{}</b></span><span class="ccx-muted">{} — {} listening</span></button>"#,
            esc(ev.get("title").and_then(|v| v.as_str()).unwrap_or("Event")),
            esc(ev.get("loc").and_then(|v| v.as_str()).unwrap_or("Voice")),
            ev.get("attendees").and_then(|v| v.as_array()).map(|a| a.len()).unwrap_or(0)
        ));
    }
    html.push_str(&format!(
        r#"<button class="side-row" type="button" data-act="guide">{book}<span>Server Guide</span></button>
         <button class="side-row" type="button" data-act="events">{cal}<span>Events</span>{evc}</button>
         <button class="side-row" type="button" data-act="boost">{boost}<span>Server Boosts</span>{bc}</button>
         <div class="side-sep"></div>"#,
        boost = boost_badge,
        book = data::icon_w("book", 20),
        cal = data::icon_w("calendar", 20),
        evc = if events.is_empty() { String::new() } else { format!(r#"<span style="margin-left:auto;font-size:12px;font-weight:600;color:var(--header2)">{}</span>"#, events.len()) },
        bc = if boosts > 0 { format!(r#"<span style="margin-left:auto;font-size:12px;color:#ff73fa">{} Boost{}</span>"#, boosts, if boosts == 1 { "" } else { "s" }) } else { String::new() },
    ));
    let pinned: Vec<&Value> = app
        .state
        .pinned_ch
        .iter()
        .filter(|id| !id.starts_with("dm:"))
        .filter_map(|id| app.state.channel(id))
        .collect();
    if !pinned.is_empty() {
        html.push_str(&format!(r#"<div class="cat" style="cursor:default"><span class="cat-name">{pin}<span>Pinned</span></span></div>"#, pin = data::icon_w("pin", 12)));
        for ch in pinned {
            html.push_str(&channel_row(app, sid, ch));
        }
    }
    if let Some(cats) = s.get("categories").and_then(|c| c.as_array()) {
        for cat in cats {
            let cid = cat.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let cname = cat
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("Category");
            let collapsed = app
                .state
                .collapsed
                .get(cid)
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            html.push_str(&format!(
                r#"<div class="cat{collapsed}" data-act="toggle-cat" data-id="{cid}" data-ctx="category"><span class="cat-name">{chev}<span class="ellip">{cname}</span></span><button class="ico-btn" type="button" data-act="new-channel" data-id="{cid}" data-tip="Create Channel" aria-label="Create Channel">{plus}</button></div>"#,
                collapsed = if collapsed { " collapsed" } else { "" },
                cid = esc(cid),
                cname = esc(cname),
                chev = data::icon_w("chevDown", 12),
                plus = data::icon_w("plus", 14),
            ));
            let channels = cat
                .get("channels")
                .and_then(|c| c.as_array())
                .cloned()
                .unwrap_or_default();
            for ch in &channels {
                let chid = ch.get("id").and_then(|v| v.as_str()).unwrap_or("");
                let visible = !collapsed
                    || app.active_channel.as_deref() == Some(chid)
                    || app.state.unread_count(chid) > 0
                    || app.voice.channel.as_deref() == Some(chid);
                if !visible || app.state.pinned_ch.contains(&chid.to_string()) {
                    continue;
                }
                html.push_str(&channel_row(app, sid, ch));
            }
        }
    }
    html.push_str("</div>");
    html
}

fn channel_icon(ch: &Value) -> String {
    let ctype = ch.get("type").and_then(|v| v.as_str()).unwrap_or("text");
    let stage = ch.get("stage").and_then(|v| v.as_bool()).unwrap_or(false);
    match ctype {
        "voice" => {
            if stage {
                data::icon_w("stage", 20)
            } else {
                data::icon_w("speaker", 20)
            }
        }
        "forum" => data::icon_w("forum", 20),
        "announcement" => data::icon_w("megaphone", 20),
        "rules" => data::icon_w("rules", 20),
        _ => data::icon_w("hash", 20),
    }
}

fn channel_row(app: &App, _sid: &str, ch: &Value) -> String {
    let chid = ch.get("id").and_then(|v| v.as_str()).unwrap_or("");
    let cname = ch.get("name").and_then(|v| v.as_str()).unwrap_or("channel");
    let ctype = ch.get("type").and_then(|v| v.as_str()).unwrap_or("text");
    let active = app.active_channel.as_deref() == Some(chid);
    let unread = app.state.unread_count(chid);
    let muted = app
        .state
        .muted
        .get(chid)
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let nsfw = ch.get("nsfw").and_then(|v| v.as_bool()).unwrap_or(false);
    let mut html = String::new();
    let is_voice = ctype == "voice";
    html.push_str(&format!(
        "<button class=\"ch{} {}{}\" type=\"button\" data-act=\"{}\" data-id=\"{}\" data-ctx=\"channel\" aria-current=\"{}\"><span class=\"gly\">{}{}</span><span class=\"nm\">{}</span><span class=\"acts\"><span class=\"ico-btn\" role=\"button\" tabindex=\"-1\" data-act=\"invite\" data-id=\"{}\" data-tip=\"Create Invite\" aria-label=\"Create Invite\">{}</span><span class=\"ico-btn\" role=\"button\" tabindex=\"-1\" data-act=\"edit-channel\" data-id=\"{}\" data-tip=\"Edit Channel\" aria-label=\"Edit Channel\">{}</span></span>{}</button>",
        if active { " active" } else { "" },
        if unread > 0 && !active { " unread" } else { "" },
        if muted { " muted" } else { "" },
        if is_voice { "voice-join" } else { "open-channel" },
        esc(chid),
        if active { "page" } else { "false" },
        channel_icon(ch),
        if nsfw { format!("<span class=\"lock\">{}</span>", data::icon_w("lock", 8)) } else { String::new() },
        esc(cname),
        esc(chid),
        data::icon_w("invite", 14),
        esc(chid),
        data::icon_w("gear", 14),
        if unread > 0 && !active { format!("<span class=\"badge\">{}</span>", unread.min(99)) } else { String::new() }
    ));
    // typing indicator
    if let Some((uid, until)) = app.typing.get(chid) {
        if *until > data::now_ms() {
            html.push_str(&format!("<div class=\"ch-typing ccx-typing-inline\"><span style=\"font-size:11px;color:var(--muted);padding-left:34px\">{} is typing<i></i><i></i><i></i></span></div>", esc(&display_name(app, uid))));
        }
    }
    if is_voice {
        let connected_here = app.voice.channel.as_deref() == Some(chid);
        if connected_here {
            html.push_str("<div class=\"vc-users\">");
            let speaking = app.voice.speaking && !(app.voice.muted || app.voice.deaf);
            let mut icons = String::new();
            if app.voice.live {
                icons.push_str("<span class=\"live\">LIVE</span>");
            }
            if app.voice.muted || app.voice.deaf {
                icons.push_str(&format!(
                    "<span class=\"vc-ic\">{}</span>",
                    data::icon_w("micOff", 14)
                ));
            }
            html.push_str(&format!(
                "<button class=\"vc-user{}\" type=\"button\" data-act=\"profile\" data-id=\"you\" data-ctx=\"voice-user\" data-tip=\"{}\">{}<span class=\"ellip\">{}</span>{}</button>",
                if speaking { " speaking" } else { "" },
                if app.voice.muted || app.voice.deaf { "Muted" } else { "Connected" },
                avatar_html(app, "you", 24, false, false),
                esc(&display_name(app, "you")),
                icons
            ));
            html.push_str("</div>");
        }
    }
    html
}

fn boost_level_badge(boosts: u64) -> u32 {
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

pub fn render_user_area(app: &mut App) {
    let me = app.get_user("you");
    let name = me.get("name").and_then(|v| v.as_str()).unwrap_or("You");
    let status = me
        .get("status")
        .and_then(|v| v.as_str())
        .unwrap_or("online");
    let mut html = String::new();
    if let Some(vc) = app.voice.channel.clone() {
        let ch = app.state.channel(&vc);
        let ch_name = ch
            .and_then(|c| c.get("name"))
            .and_then(|v| v.as_str())
            .unwrap_or("Voice");
        let srv_name = ch
            .and_then(|_| app.state.channel_server(&vc))
            .and_then(|s| s.get("name"))
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let elapsed = ((data::now_ms() - app.voice.joined_at) / 1000.0).max(0.0) as u64;
        let timer = format!("{}:{:02}", elapsed / 60, elapsed % 60);
        html.push_str(&format!(
            "<div class=\"ua-sec\"><div class=\"voice-top\"><div class=\"vt\"><strong>{signal}Voice Connected</strong><small><button data-act=\"voice-view\" style=\"color:inherit;font:inherit;text-align:left\">{ch_name} / {srv_name}</button></small></div><div class=\"voice-timer\">{timer}</div><button class=\"ico-btn\" type=\"button\" data-act=\"disconnect\" data-tip=\"Disconnect\" aria-label=\"Disconnect\">{hang}</button></div>\
             <div class=\"voice-btns\">\
               <button type=\"button\" class=\"{}\" data-act=\"toggle-video\" data-tip=\"Camera\" aria-label=\"Camera\">{video}</button>\
               <button type=\"button\" class=\"{}\" data-act=\"toggle-screen\" data-tip=\"Share Screen\" aria-label=\"Share Screen\">{screen}</button>\
               <button type=\"button\" class=\"{}\" data-act=\"toggle-live\" data-tip=\"Go Live\" aria-label=\"Go Live\">{rocket}</button>\
               <button type=\"button\" data-act=\"soundboard\" data-tip=\"Soundboard\" aria-label=\"Soundboard\">{sound}</button>\
             </div></div>",
            if app.voice.video { "on" } else { "" },
            if app.voice.screen { "on" } else { "" },
            if app.voice.live { "on" } else { "" },
            signal = data::icon_w("signal", 16),
            hang = data::icon_w("hang", 18),
            video = data::icon_w("video", 18),
            screen = data::icon_w("screen", 18),
            rocket = data::icon_w("rocket", 18),
            sound = data::icon_w("sound", 18),
            ch_name = esc(ch_name),
            srv_name = esc(srv_name),
            timer = timer,
        ));
    }
    let sub = activity_text(app, "you");
    let sub = if sub.is_empty() {
        status_label(status).to_string()
    } else {
        sub
    };
    let (np_cls, np_video) = nameplate(app, "you");
    let (ns_cls, ns_style) = name_style(app, "you");
    html.push_str(&format!(
        "<div class=\"user-row {np_cls}\">{np_video}<button class=\"me-btn\" type=\"button\" data-act=\"me-popout\" id=\"meBtn\">{av}<span class=\"me-txt\"><span class=\"me-name\" style=\"display:block\"><span class=\"{ns_cls}\" style=\"{ns_style}\">{name}</span></span><span class=\"me-sub\" style=\"display:block\"><span class=\"a\">{sub}</span><span class=\"b\">{username}</span></span></span></button>\
         <div class=\"ua-ctl\">\
           <span class=\"split\"><button class=\"ico-btn{}\" type=\"button\" data-act=\"mute\" data-tip=\"{}\" aria-label=\"Mute\">{mic}</button></span>\
           <span class=\"split\"><button class=\"ico-btn{}\" type=\"button\" data-act=\"deafen\" data-tip=\"{}\" aria-label=\"Deafen\">{head}</button></span>\
           <button class=\"ico-btn\" type=\"button\" data-act=\"settings\" data-tip=\"User Settings\" aria-label=\"User Settings\">{gear}</button>\
         </div></div>",
        if app.voice.muted { " off" } else { "" },
        if app.voice.muted { "Unmute" } else { "Mute" },
        if app.voice.deaf { " off" } else { "" },
        if app.voice.deaf { "Undeafen" } else { "Deafen" },
        av = avatar_html(app, "you", 32, true, true),
        np_cls = np_cls,
        np_video = np_video,
        ns_cls = ns_cls,
        ns_style = ns_style,
        name = esc(name),
        sub = esc(&sub),
        username = esc(me.get("username").and_then(|v| v.as_str()).unwrap_or("you")),
        mic = if app.voice.muted { data::icon_w("micOff", 18) } else { data::icon_w("mic", 18) },
        head = if app.voice.deaf { data::icon_w("headOff", 18) } else { data::icon_w("head", 18) },
        gear = data::icon_w("gear", 18),
    ));
    data::set_html("userArea", &html);
}

pub fn render_main(app: &mut App) {
    let html = if let Some(ch) = app.active_channel.clone() {
        if let Some(other) = ch.clone().strip_prefix("dm:").map(String::from) {
            render_dm(app, &other)
        } else if let Some(chv) = app.state.channel(&ch).cloned() {
            let ctype = chv
                .get("type")
                .and_then(|v| v.as_str())
                .unwrap_or("text")
                .to_string();
            match ctype.as_str() {
                "voice" | "stage" => render_voice(app, &ch, &chv),
                "forum" => render_forum(app, &ch, &chv),
                "announcement" | "rules" | "text" => {
                    if app.thread_open.is_some() {
                        render_thread_view(app, &ch)
                    } else {
                        render_text_channel(app, &ch, &chv, false)
                    }
                }
                _ => render_text_channel(app, &ch, &chv, false),
            }
        } else {
            app.active_channel = None;
            render_friends(app)
        }
    } else {
        render_friends(app)
    };
    data::set_html("main", &html);
    doc_scroll_to_bottom();
    data::call_js("ccCallSync", &[]);
}

fn doc_scroll_to_bottom() {
    if let Some(el) = data::by_id("msgs") {
        el.set_scroll_top(el.scroll_height());
    }
}

// ============================================================================
// Home / Friends
// ============================================================================

fn render_friends(app: &App) -> String {
    let pending_in = app
        .state
        .pending
        .iter()
        .filter(|p| p.get("dir").and_then(|v| v.as_str()) == Some("in"))
        .count();
    let pending_out = app
        .state
        .pending
        .iter()
        .filter(|p| p.get("dir").and_then(|v| v.as_str()) == Some("out"))
        .count();
    let tab = app.friends_tab.as_str();
    let tabs: String = [("online", "Online"), ("all", "All"), ("pending", "Pending"), ("blocked", "Blocked")]
        .iter()
        .map(|(k, label)| {
            let badge = if *k == "pending" && pending_in > 0 { format!(r#"<span class="badge">{}</span>"#, pending_in) } else { String::new() };
            format!(r#"<button class="fr-tab{on}" type="button" data-act="friends-tab" data-id="{k}">{label}{badge}</button>"#, on = if tab == *k { " on" } else { "" }, k = k, label = label, badge = badge)
        })
        .collect::<String>()
        + &format!(r#"<button class="fr-tab add{on}" type="button" data-act="friends-tab" data-id="add">Add Friend</button>"#, on = if tab == "add" { " on" } else { "" });
    let mut list = String::new();
    match tab {
        "add" => {
            list.push_str(&format!(
                r#"<div class="add-friend"><h2>Add Friend</h2><p>You can add friends with their username. In offline mode, any new name makes a local demo friend.</p>
                 <div class="add-box"><input id="addFriendInput" placeholder="You can add friends with their username." autocomplete="off" aria-label="Username"><button class="btn sm brand" type="button" data-act="add-friend-submit">Send Friend Request</button></div>
                 <div class="add-msg ccx-muted" id="addFriendMsg"></div></div>
                 <div class="side-sep" style="margin:28px 0"></div>
                 <h2 style="font-size:16px;color:var(--header);margin-bottom:12px">Other places to make friends</h2>
                 <button class="radio-card" type="button" data-act="discover" style="max-width:360px">{compass}<span class="rc-t"><b>Explore Discoverable Servers</b><small>Find a community to join</small></span>{chev}</button>"#,
                compass = data::icon_w("compass", 22),
                chev = data::icon_w("chevRight", 18),
            ));
        }
        "pending" => {
            let incoming: Vec<Value> = app
                .state
                .pending
                .iter()
                .filter(|p| p.get("dir").and_then(|v| v.as_str()) == Some("in"))
                .cloned()
                .collect();
            let outgoing: Vec<Value> = app
                .state
                .pending
                .iter()
                .filter(|p| p.get("dir").and_then(|v| v.as_str()) == Some("out"))
                .cloned()
                .collect();
            list.push_str(&format!(
                r#"<div class="fr-count">Pending — {}</div>"#,
                pending_in + pending_out
            ));
            if incoming.is_empty() && outgoing.is_empty() {
                list.push_str(r#"<div class="empty-state"><span class="emoji">📮</span>There are no pending friend requests.</div>"#);
            }
            for p in incoming {
                let id = p.get("id").and_then(|v| v.as_str()).unwrap_or("");
                list.push_str(&friend_row_friend(app, id, "in"));
            }
            for p in outgoing {
                let id = p.get("id").and_then(|v| v.as_str()).unwrap_or("");
                list.push_str(&friend_row_friend(app, id, "out"));
            }
        }
        "blocked" => {
            if app.state.blocked.is_empty() {
                list.push_str(r#"<div class="empty-state"><span class="emoji">🦔</span>You haven't blocked anyone.</div>"#);
            } else {
                list.push_str(&format!(
                    r#"<div class="fr-count">Blocked — {}</div>"#,
                    app.state.blocked.len()
                ));
                for id in app.state.blocked.clone() {
                    list.push_str(&friend_row_friend(app, &id, "blocked"));
                }
            }
        }
        _ => {
            let mut ids = app.state.friends.clone();
            if tab == "online" {
                ids.retain(|id| {
                    app.user_status(id) != "offline" && !app.state.blocked.contains(id)
                });
            } else {
                ids.retain(|id| !app.state.blocked.contains(id));
            }
            ids.retain(|id| id != "you");
            if ids.is_empty() {
                list.push_str(if tab == "online" {
                    r#"<div class="empty-state"><span class="emoji">🦀</span>No one's around to play with the crab.</div>"#
                } else {
                    r#"<div class="empty-state"><span class="emoji">🦀</span>The crab is waiting on friends. Add some with the Add Friend button.</div>"#
                });
            } else {
                list.push_str(&format!(
                    r#"<div class="fr-count">{} — {}</div>"#,
                    if tab == "online" {
                        "Online"
                    } else {
                        "All friends"
                    },
                    ids.len()
                ));
                for id in ids {
                    list.push_str(&friend_row_friend(app, &id, "friend"));
                }
            }
        }
    }
    format!(
        r#"<div class="chat-head"><button class="ico-btn menu-btn" type="button" data-act="toggle-nav" aria-label="Open navigation">{menu}</button><span class="h-ico">{friends_ico}</span><h1>Friends</h1><span style="width:1px;height:24px;background:var(--border);margin:0 8px"></span><div class="fr-tabs">{tabs}</div><span class="grow"></span><div class="h-acts"><button class="ico-btn" type="button" data-act="new-dm" data-tip="New Group DM" aria-label="New Group DM">{chat}</button></div></div>
        <div class="friends"><div class="friends-main"><div class="fr-list" id="frList">{list}</div></div><aside class="active-now" id="activeNow">{active}</aside></div>"#,
        menu = data::icon_w("menu", 22),
        friends_ico = data::icon_w("friends", 22),
        tabs = tabs,
        chat = data::icon_w("chat", 22),
        list = list,
        active = active_now_html(app),
    )
}

fn friend_row_friend(app: &App, id: &str, kind: &str) -> String {
    let u = app.get_user(id);
    let name = u.get("name").and_then(|v| v.as_str()).unwrap_or(id);
    let username = u.get("username").and_then(|v| v.as_str()).unwrap_or(id);
    let act = activity_text(app, id);
    let status = app.user_status(id);
    let mut sub = if act.is_empty() {
        if status == "offline" {
            format!("Offline — {username}")
        } else {
            format!("{} — {username}", status_label(&status))
        }
    } else {
        format!("{} · {}", status_label(&status), act)
    };
    let (acts, row_act) = match kind {
        "in" => {
            sub = "Incoming Friend Request".to_string();
            (
                format!(
                    r#"<button class="round ok" type="button" data-act="friend-accept" data-id="{id}" data-tip="Accept" aria-label="Accept">{check}</button><button class="round no" type="button" data-act="friend-ignore" data-id="{id}" data-tip="Ignore" aria-label="Ignore">{x}</button>"#,
                    id = esc(id),
                    check = data::icon_w("check", 18),
                    x = data::icon_w("x", 18)
                ),
                "profile",
            )
        }
        "out" => {
            sub = "Outgoing Friend Request".to_string();
            (
                format!(
                    r#"<button class="round no" type="button" data-act="friend-cancel" data-id="{id}" data-tip="Cancel" aria-label="Cancel">{x}</button>"#,
                    id = esc(id),
                    x = data::icon_w("x", 18)
                ),
                "profile",
            )
        }
        "blocked" => {
            sub = "Blocked".to_string();
            (
                format!(
                    r#"<button class="round no" type="button" data-act="unblock" data-id="{id}" data-tip="Unblock" aria-label="Unblock">{x}</button>"#,
                    id = esc(id),
                    x = data::icon_w("x", 18)
                ),
                "profile",
            )
        }
        _ => {
            let is_friend = app.state.friends.contains(&id.to_string());
            let mut a = format!(
                r#"<button class="round" type="button" data-act="open-dm" data-id="{id}" data-tip="Message" aria-label="Message">{chat}</button><button class="round" type="button" data-act="profile" data-id="{id}" data-tip="More" aria-label="More">{more}</button>"#,
                id = esc(id),
                chat = data::icon_w("chat", 18),
                more = data::icon_w("more", 18)
            );
            if !is_friend {
                a.push_str(&format!(r#"<button class="round ok" type="button" data-act="friend-add" data-id="{id}" data-tip="Add Friend" aria-label="Add Friend">{plus}</button>"#, id = esc(id), plus = data::icon_w("plus", 18)));
            }
            (a, "open-dm")
        }
    };
    format!(
        r#"<div class="fr-row" data-act="{row_act}" data-id="{id}" data-ctx="user">{av}<div class="fr-txt"><div class="fr-name">{name}<small>{username}</small></div><div class="fr-sub ellip">{sub}</div></div>{acts}</div>"#,
        row_act = row_act,
        id = esc(id),
        av = avatar_html(app, id, 32, true, true),
        name = esc(name),
        username = esc(username),
        sub = esc(&sub),
        acts = acts,
    )
}

fn active_now_html(app: &App) -> String {
    let mut cards = String::new();
    for (id, u) in app.all_known_users() {
        if id == "you"
            || !app.state.friends.contains(&id)
            || app.user_status(&id) == "offline"
            || app.state.blocked.contains(&id)
        {
            continue;
        }
        let act = activity_text(app, &id);
        if act.is_empty() || act == "Online" || act == "Idle" {
            continue;
        }
        let name = u.get("name").and_then(|v| v.as_str()).unwrap_or(&id);
        let ico = if act.contains("Listening") || act.contains("Spotify") {
            "🎵"
        } else {
            "🎮"
        };
        cards.push_str(&format!(
            r#"<div class="an-card" data-act="profile" data-id="{id}"><div class="an-top">{av}<div><b>{name}</b><small>{status}</small></div></div><div class="an-act"><span class="an-ico emoji">{ico}</span><div><b>{act}</b><small>Activity</small></div></div></div>"#,
            id = esc(&id),
            av = avatar_html(app, &id, 40, true, true),
            name = esc(name),
            act = esc(&act),
            ico = ico,
            status = esc(status_label(&app.user_status(&id))),
        ));
    }
    if cards.is_empty() {
        r#"<h2>Active Now</h2><div class="pop-empty"><b>It's quiet for now…</b>When a friend starts an activity, like playing a game or hanging out on voice, it will show here.</div>"#.to_string()
    } else {
        format!(r#"<h2>Active Now</h2>{cards}"#)
    }
}

// ============================================================================
// Chat
// ============================================================================

struct ChatOpts<'a> {
    channel_id: &'a str,
    icon_html: String,
    title: String,
    topic: String,
    head_buttons: String,
    is_dm_other: Option<&'a str>,
    thread_root: Option<&'a str>,
}

fn chat_header_html(app: &App, o: &ChatOpts) -> String {
    let mut acts = String::new();
    if let Some(other) = o.is_dm_other {
        acts.push_str(&format!(
            r#"<button class="ico-btn" type="button" data-act="dm-call" data-id="{o}" data-tip="Start Voice Call" aria-label="Start Voice Call">{phone}</button><button class="ico-btn" type="button" data-act="dm-video" data-id="{o}" data-tip="Start Video Call" aria-label="Start Video Call">{video}</button><button class="ico-btn" type="button" data-act="profile" data-id="{o}" data-tip="Profile" aria-label="Profile">{user}</button><button class="ico-btn{on}" type="button" data-act="toggle-members" data-tip="Show Profile Panel" aria-label="Profile Panel">{users}</button>"#,
            o = esc(other),
            phone = data::icon_w("phone", 22),
            video = data::icon_w("video", 22),
            user = data::icon_w("user", 22),
            on = if app.members_open { " on" } else { "" },
            users = data::icon_w("users", 22),
        ));
    } else if o.thread_root.is_some() {
        acts.push_str(&format!(r#"<button class="ico-btn" type="button" data-act="close-thread" data-tip="Close Thread" aria-label="Close Thread">{}</button>"#, data::icon_w("x", 22)));
    } else {
        let key = o.channel_id;
        let muted = app
            .state
            .muted
            .get(key)
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        acts.push_str(&format!(
            r#"<button class="ico-btn" type="button" data-act="threads" data-tip="Threads" aria-label="Threads">{thread}</button><button class="ico-btn{mon}" type="button" data-act="toggle-mute" data-id="{key}" data-tip="{mtip}" aria-label="Mute Channel">{mico}</button><button class="ico-btn" type="button" data-act="pins" data-tip="Pinned Messages" aria-label="Pinned Messages">{pin}</button><button class="ico-btn{on}" type="button" data-act="toggle-members" data-tip="Show Member List" aria-label="Member List">{users}</button><button class="ico-btn" type="button" data-act="channel-menu" data-id="{key}" data-tip="More" aria-label="More">{more}</button>"#,
            thread = data::icon_w("thread", 22),
            mon = if muted { " on" } else { "" },
            key = esc(key),
            mtip = if muted { "Unmute Channel" } else { "Mute Channel" },
            mico = if muted { data::icon_w("bellOff", 22) } else { data::icon_w("bell", 22) },
            pin = data::icon_w("pin", 22),
            on = if app.members_open { " on" } else { "" },
            users = data::icon_w("users", 22),
            more = data::icon_w("more", 22),
        ));
    }
    let search = if o.thread_root.is_some() {
        String::new()
    } else {
        let target = match o.is_dm_other {
            Some(other) => display_name(app, other),
            None => app
                .cur_server_ref()
                .and_then(|s| s.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string(),
        };
        let ph = format!("Search {target}");
        format!(
            r#"<div class="search" id="searchBox" data-act="search-toggle" role="button" aria-label="Search"><input id="searchInput" type="text" placeholder="{ph}" readonly aria-label="Search"><span class="clr">{ico}</span></div>"#,
            ph = esc(&ph),
            ico = data::icon_w("search", 18),
        )
    };
    format!(
        r#"<div class="chat-head"><button class="ico-btn menu-btn" type="button" data-act="toggle-nav" aria-label="Open navigation">{menu}</button><span class="h-ico">{icon}</span><h1>{title}</h1>{topic}<span class="grow"></span><div class="h-acts">{acts}{head_buttons}{search}</div></div>"#,
        menu = data::icon_w("menu", 22),
        icon = o.icon_html,
        title = esc(&o.title),
        topic = if o.topic.is_empty() {
            String::new()
        } else {
            format!(
                r#"<span class="topic" title="{0}">{0}</span>"#,
                esc(&o.topic)
            )
        },
        acts = acts,
        head_buttons = o.head_buttons,
        search = search,
    )
}

fn member_list_html(app: &App) -> String {
    let Some(s) = app.cur_server_ref() else {
        return String::new();
    };
    let sid = app.active_server.as_deref().unwrap_or("");
    let members = s
        .get("members")
        .and_then(|m| m.as_array())
        .cloned()
        .unwrap_or_default();
    let total = members.len();
    let mut online: Vec<String> = Vec::new();
    let mut offline: Vec<String> = Vec::new();
    for m in members {
        if let Some(id) = m.as_str() {
            if id == "you" || app.user_status(id) != "offline" {
                online.push(id.to_string());
            } else {
                offline.push(id.to_string());
            }
        }
    }
    let mut html = format!(
        r#"<aside class="members" id="membersPanel" aria-label="Members"><div class="mem-count"><span style="color:var(--green)">●</span> {} Online &nbsp; <span>●</span> {} Members</div>"#,
        online.len(),
        total
    );
    if !online.is_empty() {
        html.push_str(&format!(
            r#"<h3 class="mem-group">Online — {}</h3>"#,
            online.len()
        ));
        for id in &online {
            html.push_str(&member_row(app, sid, id));
        }
    }
    if !offline.is_empty() {
        html.push_str(&format!(
            r#"<h3 class="mem-group">Offline — {}</h3>"#,
            offline.len()
        ));
        for id in &offline {
            html.push_str(&member_row(app, sid, id));
        }
    }
    html.push_str("</aside>");
    html
}

fn member_row(app: &App, sid: &str, id: &str) -> String {
    let name = display_name(app, id);
    let color = server_role_color(app, sid, id);
    let (ns_cls, ns_style) = name_style(app, id);
    let (np_cls, np_video) = nameplate(app, id);
    let act = activity_text(app, id);
    let status = app.user_status(id);
    let dev = app
        .get_user(id)
        .get("device")
        .and_then(|v| v.as_str())
        .unwrap_or("desktop")
        .to_string();
    let dev_ic = if app.state.cfg_bool(&["plugins", "platformIndicators"])
        && status != "offline"
        && dev != "desktop"
    {
        let ic = match dev.as_str() {
            "mobile" => "mobile",
            "web" => "web",
            _ => "desktop",
        };
        format!(
            r#"<span class="dev-ic" data-tip="{dev}">{ico}</span>"#,
            dev = dev,
            ico = data::icon_w(ic, 14)
        )
    } else {
        String::new()
    };
    let nc = if let Some(c) = color {
        format!("color:{c};")
    } else {
        "color:var(--header2);".to_string()
    };
    let mut act_html = String::new();
    if !act.is_empty() {
        let ico = if act.contains("Listening") || act.contains("Spotify") {
            "🎵"
        } else if act.contains("Playing") || act.contains("Mission") || act.contains("Game") {
            "🎮"
        } else {
            ""
        };
        act_html = format!(
            r#"<span class="mem-act">{ico}<span>{act}</span></span>"#,
            ico = if ico.is_empty() {
                String::new()
            } else {
                format!(r#"<span class="emoji">{ico}</span>"#)
            },
            act = esc(&act)
        );
    }
    format!(
        r#"<button class="mem{off}{np}" type="button" data-act="profile" data-id="{id}" data-ctx="user">{np_video}{av}<span class="mem-txt"><span class="mem-line"><span class="mem-name {ns_cls}" style="{nc}{ns_style}">{name}</span>{dev}</span>{act_html}</span></button>"#,
        off = if status == "offline" { " offline" } else { "" },
        np = if np_cls.is_empty() {
            String::new()
        } else {
            format!(" {np_cls}")
        },
        id = esc(id),
        np_video = np_video,
        av = avatar_html(app, id, 32, true, true),
        ns_cls = ns_cls,
        nc = nc,
        ns_style = ns_style,
        name = esc(&name),
        dev = dev_ic,
        act_html = act_html,
    )
}

fn render_dm(app: &App, other: &str) -> String {
    let u = app.get_user(other);
    let name = u.get("name").and_then(|v| v.as_str()).unwrap_or(other);
    let status = app.user_status(other);
    let topic = if app.online.users.contains(other) {
        format!("{} · online server user", status_label(&status))
    } else {
        status_label(&status).to_string()
    };
    let key = format!("dm:{other}");
    let o = ChatOpts {
        channel_id: &key,
        icon_html: avatar_html(app, other, 24, false, false),
        title: name.to_string(),
        topic,
        head_buttons: String::new(),
        is_dm_other: Some(other),
        thread_root: None,
    };
    let mut html = chat_header_html(app, &o);
    html.push_str("<div class=\"chat-body\"><div class=\"chat-col\">");
    if app.voice.channel.as_deref() == Some(key.as_str()) {
        html.push_str(&format!(
            "<div style=\"flex:0 0 auto\">{}</div>",
            dm_call_html(app, other)
        ));
    }
    html.push_str("<div class=\"scroller\" id=\"msgs\"><div class=\"msgs\">");
    html.push_str(&messages_html(app, &key, Some(other)));
    html.push_str("</div></div>");
    html.push_str(&composer_html(app, &key, "Message @".to_string() + name));
    html.push_str("</div>");
    if app.members_open {
        let card = pages::profile_card(app, other, false);
        html.push_str(&format!("<aside class=\"members dm-prof-panel\" style=\"padding:12px;overflow-y:auto\">{}</aside>", pages::pf_host(app, other, &card)));
    }
    html.push_str("</div>");
    html
}

fn dm_call_html(app: &App, other: &str) -> String {
    let elapsed = ((data::now_ms() - app.voice.joined_at) / 1000.0).max(0.0) as u64;
    let cap = app.voice.screen || app.voice.live;
    let mut html = format!(
        "<div class=\"ccx-voice-box\" style=\"padding:18px;text-align:center;border-bottom:1px solid var(--border);background:var(--panel)\"><div style=\"display:flex;justify-content:center;gap:16px;margin-bottom:12px\">{}{}</div><b style=\"color:var(--header)\">{} call</b><div class=\"ccx-muted\">{} — {}:{:02}{}</div>",
        avatar_html(app, "you", 56, true, true),
        avatar_html(app, other, 56, true, true),
        esc(&display_name(app, other)),
        if app.voice.video || app.voice.screen { "Video" } else { "Voice" },
        elapsed / 60,
        elapsed % 60,
        if app.voice.live { " <span class=\"ccx-badge-dot\">LIVE</span>" } else { "" },
    );
    if cap {
        html.push_str(&format!(
            "<div style=\"max-width:420px;margin:10px auto 0\"><video id=\"callVideo\" class=\"call-video\" autoplay muted playsinline style=\"width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:8px;background:#000;display:block\"></video><div class=\"ccx-muted\" style=\"color:#cbd5e1;margin-top:4px\">You · {}</div></div>",
            if app.voice.live { "Live" } else { "Screen share" }
        ));
    }
    html.push_str(&format!(
        "<div class=\"ccx-call-controls\"><button type=\"button\" data-act=\"mute\" class=\"{}\" data-tip=\"{}\">{}</button><button type=\"button\" data-act=\"toggle-video\" class=\"{}\" data-tip=\"Camera\">{}</button><button type=\"button\" data-act=\"toggle-screen\" class=\"{}\" data-tip=\"{}\">{}</button><button type=\"button\" data-act=\"toggle-live\" class=\"{}\" data-tip=\"{}\">{}</button><button type=\"button\" class=\"danger\" data-act=\"disconnect\" data-tip=\"Hang Up\">{}</button></div></div>",
        if app.voice.muted || app.voice.deaf { "on" } else { "" }, if app.voice.muted || app.voice.deaf { "Unmute" } else { "Mute" },
        if app.voice.muted || app.voice.deaf { data::icon_w("micOff", 20) } else { data::icon_w("mic", 20) },
        if app.voice.video { "on" } else { "" }, data::icon_w("video", 20),
        if app.voice.screen { "on" } else { "" }, if app.voice.screen { "Stop Screen Share" } else { "Share Screen" }, data::icon_w("screen", 20),
        if app.voice.live { "on" } else { "" }, if app.voice.live { "Stop Live" } else { "Go Live" }, data::icon_w("rocket", 20),
        data::icon_w("hang", 20),
    ));
    html
}

fn render_text_channel(app: &App, ch_id: &str, ch: &Value, voice_text: bool) -> String {
    let name = ch.get("name").and_then(|v| v.as_str()).unwrap_or("channel");
    let topic = ch.get("topic").and_then(|v| v.as_str()).unwrap_or("");
    let ctype = ch.get("type").and_then(|v| v.as_str()).unwrap_or("text");
    let icon = match ctype {
        "announcement" => data::icon_w("megaphone", 22),
        "rules" => data::icon_w("rules", 22),
        _ => data::icon_w("hash", 22),
    };
    let o = ChatOpts {
        channel_id: ch_id,
        icon_html: icon,
        title: name.to_string(),
        topic: topic.to_string(),
        head_buttons: String::new(),
        is_dm_other: None,
        thread_root: None,
    };
    let mut html = chat_header_html(app, &o);
    html.push_str("<div class=\"chat-body\"><div class=\"chat-col\">");
    if voice_text {
        html.push_str(&format!(
            "<div style=\"flex:0 0 auto\">{}</div>",
            render_voice_stage(app, ch_id, ch, true)
        ));
    }
    if app.overlay == Some(Overlay::Search) {
        html.push_str(&search_bar_html(app));
    }
    html.push_str("<div class=\"scroller\" id=\"msgs\"><div class=\"msgs\">");
    html.push_str(&messages_html(app, ch_id, None));
    html.push_str("</div></div>");
    if ctype == "announcement" || ctype == "rules" {
        let can_post = ctype == "rules"
            || app
                .cur_server_ref()
                .map(|s| s.get("owner").and_then(|v| v.as_str()) == Some("you"))
                .unwrap_or(false);
        if !can_post {
            html.push_str("<div class=\"ccx-muted\" style=\"padding:12px 16px;margin:0 16px 16px;border:1px solid var(--border);border-radius:8px\">Only server owners and moderators can post in this channel.</div>");
        } else {
            html.push_str(&composer_html(app, ch_id, format!("Message #{name}")));
        }
    } else {
        html.push_str(&composer_html(app, ch_id, format!("Message #{name}")));
    }
    html.push_str("</div>");
    if app.members_open && app.active_server.is_some() && !voice_text {
        html.push_str(&member_list_html(app));
    }
    html.push_str("</div>");
    html
}

fn search_bar_html(_app: &App) -> String {
    "<div class=\"ccx-search\" style=\"padding:8px 16px;border-bottom:1px solid var(--border);margin:0\"><input class=\"ccx-input\" id=\"channelSearchInput\" placeholder=\"Search messages\" value=\"\"><button class=\"btn brand sm\" type=\"button\" data-act=\"search-run\">Search</button><button class=\"btn grey sm\" type=\"button\" data-act=\"search-toggle\">Close</button></div>".to_string()
}

fn messages_html(app: &App, key: &str, dm_other: Option<&str>) -> String {
    let list = app.state.msgs(key);
    if list.is_empty() {
        let (icon, title, sub) = if let Some(other) = dm_other {
            avatar_html(app, other, 64, true, true)
                .to_string()
                .pipe(|av| {
                    (
                        av,
                        format!(
                            "This is the start of your direct message history with {}.",
                            display_name(app, other)
                        ),
                        "Say hi!".to_string(),
                    )
                })
        } else {
            (
                data::icon_w("hash", 48),
                format!(
                    "Welcome to #{}!",
                    app.current_channel()
                        .and_then(|c| c.get("name").cloned())
                        .and_then(|v| v.as_str().map(String::from))
                        .unwrap_or_else(|| "channel".into())
                ),
                "This is the start of the channel. Send the first message.".to_string(),
            )
        };
        return format!("<div class=\"ccx-empty\" style=\"margin:auto\"><span style=\"opacity:.9\">{}</span><b style=\"font-size:20px;color:var(--header)\">{}</b><span class=\"ccx-muted\">{}</span></div>", icon, esc(&title), esc(&sub));
    }
    let q = if app.overlay == Some(Overlay::Search) {
        app.search_query.to_lowercase()
    } else {
        String::new()
    };
    let hour24 = app.state.cfg_bool(&["chat", "hour24"]);
    let mut html = String::new();
    let mut last_author = String::new();
    let mut last_ts = 0.0;
    let mut last_day = String::new();
    let mut bar_shown = false;
    let custom_emojis = current_custom_emojis(app);
    let compact = app.state.cfg_str(&["appearance", "density"]) == "compact";
    for m in &list {
        if m.get("deleted").and_then(|v| v.as_bool()).unwrap_or(false)
            && !app.state.plugin_on("messageLogger")
        {
            continue;
        }
        let text = m.get("text").and_then(|v| v.as_str()).unwrap_or("");
        if !q.is_empty() && !text.to_lowercase().contains(&q) {
            continue;
        }
        let ts = m.get("ts").and_then(|v| v.as_f64()).unwrap_or(0.0);
        let day = data::fmt_day(ts);
        if day != last_day {
            html.push_str(&format!("<div class=\"divider\" style=\"display:flex;align-items:center;gap:8px;margin:14px 0 6px;font-size:12px;color:var(--muted);font-weight:600\"><span style=\"flex:1;height:1px;background:var(--border)\"></span><span>{}</span><span style=\"flex:1;height:1px;background:var(--border)\"></span></div>", esc(&day)));
            last_day = day;
            last_author.clear();
        }
        let author = m
            .get("author_id")
            .or_else(|| m.get("authorId"))
            .and_then(|v| v.as_str())
            .unwrap_or("you");
        let mid = m.get("id").and_then(|v| v.as_str()).unwrap_or("");
        // "N new messages since ..." bar for channels that were marked unread.
        let mut bar_here = false;
        if !bar_shown {
            if let Some((n, since, first_mid)) = app.new_bar.get(key) {
                if (!first_mid.is_empty() && first_mid == mid)
                    || (first_mid.is_empty() && ts >= *since)
                {
                    bar_here = true;
                    bar_shown = true;
                    let count_txt = format!(
                        "{} new message{} since {}",
                        n,
                        if *n == 1 { "" } else { "s" },
                        data::fmt_clock(*since, hour24)
                    );
                    html.push_str(&format!("<div class=\"ccx-newbar\"><span>{}</span><button class=\"btn grey sm\" type=\"button\" data-act=\"jump-present\">Jump To Present</button><button class=\"btn brand sm\" type=\"button\" data-act=\"mark-read-bar\" data-ch=\"{}\">Mark As Read</button></div>", esc(&count_txt), esc(key)));
                    last_author.clear();
                }
            }
        }
        let grouped = !bar_here
            && author == last_author
            && (ts - last_ts) < 7.0 * 60.0 * 1000.0
            && m.get("replyTo").is_none()
            && m.get("poll").is_none();
        let edited = m.get("edited").and_then(|v| v.as_bool()).unwrap_or(false);
        let deleted = m.get("deleted").and_then(|v| v.as_bool()).unwrap_or(false);
        let is_sys = m.get("sys").and_then(|v| v.as_bool()).unwrap_or(false);
        let is_ephemeral = m
            .get("ephemeral")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let (ns_cls, ns_style) = name_style(app, author);
        let role_color = app
            .active_server
            .as_deref()
            .and_then(|sid| server_role_color(app, sid, author));
        let name_col = role_color
            .map(|c| format!("color:{c};"))
            .unwrap_or_default();
        let (np_cls, _np_video) = nameplate(app, author);
        if is_sys {
            html.push_str(&format!("<div class=\"sys-msg ccx-sys\" style=\"padding:6px 0;color:var(--muted);font-size:13px;display:flex;gap:8px;align-items:center\"><span>{}</span><span>{}</span></div>", data::icon_w("arrowRight", 14), data::markdown(text, &custom_emojis, app.state.cfg_bool(&["chat", "emoticons"]))));
            last_author.clear();
            continue;
        }
        html.push_str(&format!(
            "<div class=\"msg{} {}{}{}\" data-msg=\"{}\" data-ch=\"{}\" data-act=\"msg-blank\"{}>",
            if grouped { " grouped" } else { " head" },
            if deleted { " deleted" } else { "" },
            if is_ephemeral { " ephemeral" } else { "" },
            if compact { " compact-m" } else { "" },
            esc(mid),
            esc(key),
            if is_ephemeral { " style=\"background:rgba(88,101,242,.12);border-left:3px solid var(--accent);padding-left:8px;border-radius:4px\"" } else { "" }
        ));
        // Reply reference
        if let Some(rid) = m
            .get("reply_to")
            .or_else(|| m.get("replyTo"))
            .and_then(|v| v.as_str())
        {
            if let Some(parent) = list
                .iter()
                .find(|x| x.get("id").and_then(|v| v.as_str()) == Some(rid))
            {
                let pa = parent
                    .get("author_id")
                    .or_else(|| parent.get("authorId"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("you");
                let ptxt = parent
                    .get("text")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .chars()
                    .take(90)
                    .collect::<String>();
                html.push_str(&format!(
                    "<div class=\"reply ccx-reply\" data-act=\"jump\" data-id=\"{}\">{}{}<span class=\"ccx-muted\">@{}</span><span>{}</span></div>",
                    esc(rid),
                    avatar_html(app, pa, 16, false, false),
                    "",
                    esc(&display_name(app, pa)),
                    esc(&ptxt)
                ));
            }
        }
        html.push_str("<div class=\"msg-row\" style=\"display:flex;gap:12px;position:relative;padding:2px 0\">");
        if grouped {
            html.push_str(&format!(
                "<span class=\"msg-gutter\" style=\"width:40px;flex:0 0 40px;font-size:10px;color:var(--muted);text-align:right;padding-top:5px;visibility:hidden\">{}</span>",
                data::fmt_clock(ts, hour24)
            ));
        } else {
            html.push_str(&format!(
                "<button class=\"msg-av\" type=\"button\" data-act=\"profile\" data-id=\"{}\" style=\"background:none;padding:0;flex:0 0 40px;height:40px\">{}</button>",
                esc(author),
                avatar_html(app, author, 40, true, true)
            ));
        }
        html.push_str("<div class=\"msg-main\" style=\"flex:1;min-width:0\">");
        if !grouped {
            let mut head = format!(
                "<div class=\"m-head\" style=\"display:flex;align-items:baseline;gap:8px;flex-wrap:wrap\"><button class=\"m-name\" type=\"button\" data-act=\"profile\" data-id=\"{}\" style=\"background:none;padding:0;font-weight:600;font-size:15px;{}\"><span class=\"{}{}\" style=\"{}\">{}</span></button>",
                esc(author),
                name_col,
                esc(&np_cls),
                esc(&ns_cls),
                esc(&ns_style),
                esc(&display_name(app, author))
            );
            if let Some(clan) = app
                .get_user(author)
                .get("clan")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
            {
                head.push_str(&format!("<span class=\"ccx-tag\">{}</span>", esc(clan)));
            }
            if app.state.cfg_bool(&["plugins", "platformIndicators"]) {
                let dev_user = app.get_user(author);
                let dev = dev_user
                    .get("device")
                    .and_then(|v| v.as_str())
                    .unwrap_or("desktop");
                let ic = match dev {
                    "mobile" => "mobile",
                    "web" => "web",
                    _ => "desktop",
                };
                head.push_str(&format!(
                    "<span style=\"color:var(--muted);display:inline-flex\" title=\"{}\">{}</span>",
                    dev,
                    data::icon_w(ic, 12)
                ));
            }
            if app.state.plugin_on("showMeYourName")
                && author != "you"
                && app.user_username(author) != display_name(app, author)
            {
                head.push_str(&format!(
                    "<span class=\"ccx-muted\" style=\"font-size:12px\">@{}</span>",
                    esc(&app.user_username(author))
                ));
            }
            if m.get("ephemeral")
                .and_then(|v| v.as_bool())
                .unwrap_or(false)
            {
                head.push_str("<span class=\"ccx-pill\">Only you can see this</span>");
            }
            head.push_str(&format!(
                "<span class=\"m-time\" style=\"font-size:11px;color:var(--muted)\" title=\"{}\">{}</span>{}</div>",
                esc(&data::fmt_stamp(ts, hour24)),
                esc(&data::fmt_clock(ts, hour24)),
                if edited { "<span class=\"edited ccx-muted\" style=\"font-size:11px\">(edited)</span>" } else { "" }
            ));
            html.push_str(&head);
        }
        // Poll / attachments / reply ping
        if let Some(ping) = m.get("replyPing").and_then(|v| v.as_bool()) {
            if ping {
                html.push_str(&format!("<div class=\"ccx-muted\" style=\"font-size:12px\">@{} replied to your message</div>", "you"));
            }
        }
        if m.get("reply_to")
            .or_else(|| m.get("replyTo"))
            .and_then(|v| v.as_str())
            .is_some()
        {
            // subtle mention indicator if replying to you
            if let Some(rid) = m
                .get("reply_to")
                .or_else(|| m.get("replyTo"))
                .and_then(|v| v.as_str())
            {
                if list.iter().any(|x| {
                    x.get("id").and_then(|v| v.as_str()) == Some(rid)
                        && x.get("author_id")
                            .or_else(|| x.get("authorId"))
                            .and_then(|v| v.as_str())
                            == Some("you")
                }) {
                    html.push_str("<span class=\"mention ccx-pill\" style=\"background:rgba(88,101,242,.25);color:#c9cdfb;padding:0 4px;border-radius:3px;font-size:13px\">@you</span> ");
                }
            }
        }
        if deleted {
            html.push_str(&format!("<div class=\"m-content ccx-deleted md\" style=\"font-size:15px;line-height:1.38;word-break:break-word\">{}</div>", data::markdown(text, &custom_emojis, app.state.cfg_bool(&["chat", "emoticons"]))));
        } else {
            let content_text = text.to_string();
            if app.state.cfg_bool(&["chat", "jumbo"]) && is_jumbo(&content_text) {
                html.push_str(&format!("<div class=\"m-content md ccx-jumbo\" style=\"font-size:40px;line-height:1.15;word-break:break-word\">{}</div>", data::markdown(&content_text, &custom_emojis, app.state.cfg_bool(&["chat", "emoticons"]))));
            } else {
                html.push_str(&format!("<div class=\"m-content md\" style=\"font-size:15px;line-height:1.38;word-break:break-word\">{}</div>", data::markdown(&content_text, &custom_emojis, app.state.cfg_bool(&["chat", "emoticons"]))));
            }
        }
        // Voice message
        if let Some(v) = m.get("voice").filter(|v| v.is_object()) {
            html.push_str(&voice_html(app, mid, v));
        }
        // Forwarded message
        if let Some(f) = m.get("forward").filter(|f| f.is_object()) {
            html.push_str(&forward_html(app, f, &custom_emojis));
        }
        // GIF
        if let Some(g) = m.get("gif").filter(|g| g.is_object()) {
            let label = g.get("label").and_then(|v| v.as_str()).unwrap_or("GIF");
            let emo = g.get("emo").and_then(|v| v.as_str()).unwrap_or("🎞️");
            let url = g.get("url").and_then(|v| v.as_str()).unwrap_or("");
            let h = g.get("h").and_then(|v| v.as_f64()).unwrap_or(12.0) as u32;
            if !url.is_empty() {
                html.push_str(&format!("<div class=\"ccx-gif-msg\" style=\"margin-top:6px\"><img src=\"{}\" alt=\"{}\" style=\"max-width:min(360px,100%);max-height:320px;border-radius:8px;display:block\" data-act=\"toast\" data-msg=\"GIF from {}\" data-icon=\"gif\"></div>", esc(url), esc(label), esc(g.get("source").and_then(|v| v.as_str()).unwrap_or("GIF"))));
            } else {
                let hue = (h * 31 + label.len() as u32 * 47) % 360;
                html.push_str(&format!(
                    "<div class=\"gif g-mock ccx-gif-msg\" data-act=\"gif-open\" data-id=\"{}\" data-tip=\"{}\" style=\"--h:{};margin-top:6px;max-width:300px;height:150px;border-radius:10px;background:linear-gradient(135deg,hsl({hue} 70% 45%),hsl({} 70% 30%));display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-weight:700;cursor:pointer\"><span class=\"g-emo emoji\" style=\"font-size:44px\">{}</span><span>{}</span><small style=\"opacity:.8;font-weight:500\">Offline GIF · click to send</small></div>",
                    esc(g.get("id").and_then(|v| v.as_str()).unwrap_or("")),
                    esc(label),
                    h,
                    (hue + 40) % 360,
                    esc(emo),
                    esc(label)
                ));
            }
        }
        // Sticker
        if let Some(stk) = m.get("sticker").and_then(|v| v.as_str()) {
            if let Some(s) = data::map_entry("STICKERS", stk) {
                let svg = s.get("svg").and_then(|v| v.as_str()).unwrap_or("");
                html.push_str(&format!("<div class=\"ccx-sticker\" style=\"width:130px;height:130px;margin-top:6px\">{}</div>", svg));
            }
        }
        // Attachments
        if let Some(atts) = m.get("attachments").and_then(|v| v.as_array()) {
            for (ai, a) in atts.iter().enumerate() {
                let url = a.get("url").and_then(|v| v.as_str()).unwrap_or("");
                let name = a.get("name").and_then(|v| v.as_str()).unwrap_or("file");
                let size = a.get("size").and_then(|v| v.as_f64()).unwrap_or(0.0);
                let atype = a.get("type").and_then(|v| v.as_str()).unwrap_or("");
                if url.is_empty() {
                    continue;
                }
                if atype.starts_with("image/") {
                    let sp_flag = a.get("spoiler").and_then(|v| v.as_bool()).unwrap_or(false);
                    let sp = sp_flag && !app.revealed.contains(&format!("{mid}:{ai}"));
                    if sp {
                        html.push_str(&format!("<div class=\"att-wrap\" style=\"margin-top:6px;width:fit-content\"><img class=\"att-img sp\" src=\"{}\" alt=\"{}\" data-act=\"reveal-att\" data-mid=\"{}\" data-idx=\"{}\" loading=\"lazy\"><span class=\"sp-lab\"><span>SPOILER</span></span></div>", esc(url), esc(name), esc(mid), ai));
                    } else {
                        html.push_str(&format!("<div class=\"att-wrap\" style=\"margin-top:6px;width:fit-content\"><img class=\"att-img\" src=\"{}\" alt=\"{}\" data-act=\"lightbox\" data-mid=\"{}\" loading=\"lazy\"></div>", esc(url), esc(name), esc(mid)));
                    }
                    if sp_flag && !sp {
                        html.push_str(&format!("<button class=\"btn link sm\" type=\"button\" data-act=\"hide-att\" data-mid=\"{}\" data-idx=\"{}\" style=\"font-size:12px\">Hide spoiler</button>", esc(mid), ai));
                    }
                } else {
                    html.push_str(&format!("<a class=\"attach ccx-card\" href=\"{}\" download=\"{}\" style=\"margin-top:6px;max-width:340px;padding:10px;display:flex;gap:8px;align-items:center;color:var(--text)\">{}<span><b>{}</b><span class=\"ccx-muted\" style=\"display:block\">{}</span></span></a>", esc(url), esc(name), data::icon_w("file", 22), esc(name), fmt_bytes(size)));
                }
            }
        }
        // Poll
        if let Some(poll) = m.get("poll").filter(|p| p.is_object()) {
            html.push_str(&poll_html(app, key, mid, poll));
        }
        // Embed / link preview (generated fake for known links)
        if app.state.cfg_bool(&["chat", "embeds"]) && !text.is_empty() {
            if let Some(embed) = link_preview(app, text) {
                html.push_str(&embed);
            }
        }
        // Reactions
        if app.state.cfg_bool(&["chat", "reactions"]) {
            if let Some(reactions) = m.get("reactions").and_then(|r| r.as_object()) {
                if !reactions.is_empty() {
                    html.push_str("<div class=\"reactions ccx-reactions\" style=\"display:flex;flex-wrap:wrap;gap:4px;margin-top:5px\">");
                    let mut keys: Vec<&String> = reactions.keys().collect();
                    keys.sort();
                    for emo in keys {
                        let users: Vec<&str> = reactions
                            .get(emo)
                            .and_then(|v| v.as_array())
                            .map(|a| a.iter().filter_map(|u| u.as_str()).collect())
                            .unwrap_or_default();
                        let count = users.len();
                        if count == 0 {
                            continue;
                        }
                        let mine = users.contains(&"you");
                        let names: Vec<String> =
                            users.iter().map(|u| display_name(app, u)).collect();
                        html.push_str(&format!(
                            "<button class=\"react{} {}\" type=\"button\" data-act=\"react-toggle\" data-id=\"{}\" data-ch=\"{}\" data-emoji=\"{}\" title=\"{}\" style=\"display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:7px;background:{};border:1px solid {};font-size:13px;color:var(--text)\">{}<span>{}</span></button>",
                            if mine { " mine on" } else { "" },
                            if mine { "mine" } else { "" },
                            esc(mid),
                            esc(key),
                            esc(emo),
                            esc(&names.join(", ")),
                            if mine { "rgba(88,101,242,.3)" } else { "var(--active)" },
                            if mine { "var(--accent)" } else { "transparent" },
                            esc(emo),
                            count
                        ));
                    }
                    if app.state.cfg_bool(&["chat", "reactions"]) {
                        html.push_str(&format!("<button class=\"react add\" type=\"button\" data-act=\"react-open\" data-id=\"{}\" data-ch=\"{}\" data-tip=\"Add Reaction\" aria-label=\"Add Reaction\" style=\"display:inline-flex;align-items:center;padding:3px 6px;border-radius:7px;background:var(--active);font-size:12px\">{}</button>", esc(mid), esc(key), data::icon_w("smilePlus", 15)));
                    }
                    if let Some(burst) = m.get("burst").and_then(|b| b.as_object()) {
                        for (emo, users) in burst {
                            if let Some(arr) = users.as_array() {
                                if !arr.is_empty() {
                                    html.push_str(&format!("<span class=\"ccx-pill\" title=\"Super Reaction\">{} Super ×{}</span>", esc(emo), arr.len()));
                                }
                            }
                        }
                    }
                    html.push_str("</div>");
                }
            }
            if let Some(burst) = m.get("burst").and_then(|b| b.as_object()) {
                let total: usize = burst
                    .values()
                    .filter_map(|v| v.as_array().map(|a| a.len()))
                    .sum();
                if total > 0
                    && m.get("reactions")
                        .and_then(|r| r.as_object())
                        .map(|r| r.is_empty())
                        .unwrap_or(true)
                {
                    html.push_str("<div class=\"ccx-reactions\" style=\"margin-top:5px\"><span class=\"ccx-pill\">Super Reactions: ");
                    for (emo, users) in burst {
                        if let Some(arr) = users.as_array() {
                            if !arr.is_empty() {
                                html.push_str(&format!("{} ×{} ", esc(emo), arr.len()));
                            }
                        }
                    }
                    html.push_str("</span></div>");
                }
            }
        }
        html.push_str("</div></div>");
        // Hover actions (quick reactions first, like the old app)
        let mut quick = String::new();
        for e in app.state.emoji_freq.iter().take(3) {
            quick.push_str(&format!("<button type=\"button\" class=\"q emoji\" data-act=\"react-toggle\" data-id=\"{}\" data-ch=\"{}\" data-emoji=\"{}\" data-tip=\"React with {}\" aria-label=\"React with {}\">{}</button>", esc(mid), esc(key), esc(e), esc(e), esc(e), esc(e)));
        }
        html.push_str(&format!(
            "<div class=\"ccx-msg-actions\">{}<button type=\"button\" data-act=\"react-open\" data-id=\"{}\" data-ch=\"{}\" data-tip=\"Add Reaction\" aria-label=\"Add Reaction\">{}</button><button type=\"button\" data-act=\"burst-open\" data-id=\"{}\" data-ch=\"{}\" data-tip=\"Add Super Reaction\" aria-label=\"Add Super Reaction\">{}</button><button type=\"button\" data-act=\"reply\" data-id=\"{}\" data-ch=\"{}\" data-tip=\"Reply\" aria-label=\"Reply\">{}</button><button type=\"button\" data-act=\"edit-msg\" data-id=\"{}\" data-ch=\"{}\" data-tip=\"Edit\" aria-label=\"Edit\">{}</button><button type=\"button\" data-act=\"forward\" data-id=\"{}\" data-ch=\"{}\" data-tip=\"Forward\" aria-label=\"Forward\">{}</button><button type=\"button\" data-act=\"msg-menu\" data-id=\"{}\" data-ch=\"{}\" data-tip=\"More\" aria-label=\"More\">{}</button></div>",
            quick,
            esc(mid), esc(key), data::icon_w("smilePlus", 18),
            esc(mid), esc(key), data::icon_w("sparkle", 18),
            esc(mid), esc(key), data::icon_w("reply", 18),
            esc(mid), esc(key), data::icon_w("edit", 18),
            esc(mid), esc(key), data::icon_w("forward", 18),
            esc(mid), esc(key), data::icon_w("more", 18)
        ));
        html.push_str("</div>");
        last_author = author.to_string();
        last_ts = ts;
    }
    if html.is_empty() {
        html = "<div class=\"ccx-empty\"><span class=\"emoji\">🔍</span><b>No messages found</b></div>".to_string();
    }
    let _ = dm_other;
    html
}

trait Pipe: Sized {
    fn pipe<R>(self, f: impl FnOnce(Self) -> R) -> R {
        f(self)
    }
}
impl<T> Pipe for T {}

fn current_custom_emojis(app: &App) -> Vec<(String, String)> {
    let mut out = Vec::new();
    if let Some(s) = app.cur_server_ref() {
        if let Some(emojis) = s.get("emojis").and_then(|e| e.as_array()) {
            for e in emojis {
                let name = e.get("name").and_then(|v| v.as_str()).unwrap_or("");
                let emoji = e.get("emoji").and_then(|v| v.as_str()).unwrap_or("");
                if !name.is_empty() && !emoji.is_empty() {
                    out.push((name.to_string(), emoji.to_string()));
                }
            }
        }
    }
    out
}

fn is_jumbo(text: &str) -> bool {
    let t = text.trim();
    if t.is_empty() || t.len() > 64 {
        return false;
    }
    if let Some(sticker) = data::value("EMOJI_BY_CHAR").get(t) {
        return sticker.is_string();
    }
    false
}

fn poll_html(app: &App, ch: &str, mid: &str, poll: &Value) -> String {
    let question = poll
        .get("q")
        .or_else(|| poll.get("question"))
        .and_then(|v| v.as_str())
        .unwrap_or("Poll");
    let answers = poll
        .get("answers")
        .and_then(|a| a.as_array())
        .cloned()
        .unwrap_or_default();
    let total: usize = answers
        .iter()
        .map(|a| {
            a.get("v")
                .and_then(|v| v.as_array())
                .map(|x| x.len())
                .unwrap_or(0)
        })
        .sum();
    let mut html = format!(
        "<div class=\"ccx-msg-poll\" data-poll=\"{}\"><div class=\"ccx-poll-q\">{}</div>",
        esc(mid),
        esc(question)
    );
    for (i, a) in answers.iter().enumerate() {
        let text = a
            .get("t")
            .or_else(|| a.get("text"))
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let votes: Vec<&str> = a
            .get("v")
            .and_then(|v| v.as_array())
            .map(|x| x.iter().filter_map(|u| u.as_str()).collect())
            .unwrap_or_default();
        let pct = (votes.len() * 100).checked_div(total).unwrap_or(0);
        let voted = votes.contains(&"you");
        let names: Vec<String> = votes.iter().map(|u| display_name(app, u)).collect();
        html.push_str(&format!(
            "<button type=\"button\" class=\"{}\" data-act=\"poll-vote\" data-id=\"{}\" data-ch=\"{}\" data-idx=\"{}\" title=\"{}\"><span class=\"bar\" style=\"width:{pct}%\"></span><span style=\"position:relative;display:flex;justify-content:space-between;gap:8px\"><span>{} {}</span><span class=\"ccx-muted\">{}%</span></span></button>",
            if voted { "voted" } else { "" },
            esc(mid), esc(ch), i, esc(&names.join(", ")), if voted { "✓" } else { "" }, esc(text), pct
        ));
    }
    html.push_str(&format!("<div class=\"ccx-muted\" style=\"font-size:12px\">{} vote{}. Click an answer to vote. Click your choice again to remove your vote.</div></div>", total, if total == 1 { "" } else { "s" }));
    html
}

fn fmt_dur(secs: f64) -> String {
    let s = secs.max(0.0).floor() as u64;
    format!("{}:{:02}", s / 60, s % 60)
}

fn fmt_speed(x: f64) -> String {
    if (x - x.round()).abs() < 0.001 {
        format!("{}x", x.round() as i64)
    } else {
        format!("{}x", x)
    }
}

fn voice_html(app: &App, mid: &str, v: &Value) -> String {
    let dur = v.get("dur").and_then(|x| x.as_f64()).unwrap_or(0.0);
    let wave: Vec<f64> = v
        .get("wave")
        .and_then(|w| w.as_array())
        .map(|a| {
            a.iter()
                .map(|x| x.as_f64().unwrap_or(0.0).clamp(0.0, 1.0))
                .collect()
        })
        .unwrap_or_default();
    let n = wave.len().max(1);
    let playing = app.voice_playing.as_deref() == Some(mid) && !app.voice_paused;
    let bars: String = wave
        .iter()
        .enumerate()
        .map(|(i, x)| {
            let h = (2.0 + x * 22.0).round() as i32;
            format!(
                "<i style=\"height:{}px\" data-i=\"{:.4}\"></i>",
                h,
                i as f64 / n as f64
            )
        })
        .collect();
    format!(
        "<div class=\"vm{}\" data-vm=\"{}\" data-dur=\"{}\" style=\"--p:0\"><button class=\"vm-play\" type=\"button\" data-act=\"vm-play\" data-mid=\"{}\" aria-label=\"{}\"><span class=\"vm-ico-play\">{}</span><span class=\"vm-ico-pause\">{}</span></button><span class=\"vm-bars\" data-act=\"vm-seek\" data-mid=\"{}\">{}</span><span class=\"vm-dur\">{}</span><button class=\"vm-speed\" type=\"button\" data-act=\"vm-speed\" data-mid=\"{}\" data-tip=\"Playback speed\">{}</button></div>",
        if playing { " playing" } else { "" },
        esc(mid),
        dur,
        esc(mid),
        if playing { "Pause" } else { "Play" },
        data::icon_w("play", 16),
        data::icon_w("pause", 16),
        esc(mid),
        bars,
        esc(&fmt_dur(dur)),
        esc(mid),
        esc(&fmt_speed(app.vm_speed)),
    )
}

fn channel_label_for(app: &App, key: &str) -> String {
    if let Some(other) = key.strip_prefix("dm:") {
        format!("@{}", app.user_name(other))
    } else if let Some(ch) = app.state.channel(key) {
        format!(
            "#{}",
            ch.get("name").and_then(|v| v.as_str()).unwrap_or(key)
        )
    } else {
        "#channel".to_string()
    }
}

fn forward_html(app: &App, f: &Value, custom_emojis: &[(String, String)]) -> String {
    let ftext = f.get("text").and_then(|v| v.as_str()).unwrap_or("");
    let fch = f.get("chId").and_then(|v| v.as_str()).unwrap_or("");
    let fid = f.get("id").and_then(|v| v.as_str()).unwrap_or("");
    let mut inner = String::new();
    if !ftext.is_empty() {
        inner.push_str(&format!("<div class=\"m-content md\" style=\"font-size:15px;line-height:1.38;word-break:break-word\">{}</div>", data::markdown(ftext, custom_emojis, false)));
    }
    if let Some(atts) = f.get("attachments").and_then(|v| v.as_array()) {
        for a in atts {
            let url = a.get("url").and_then(|v| v.as_str()).unwrap_or("");
            let name = a.get("name").and_then(|v| v.as_str()).unwrap_or("file");
            let atype = a.get("type").and_then(|v| v.as_str()).unwrap_or("");
            if url.is_empty() {
                continue;
            }
            if atype.starts_with("image/") {
                inner.push_str(&format!("<img class=\"att-img\" src=\"{}\" alt=\"{}\" data-act=\"lightbox\" loading=\"lazy\" style=\"max-width:min(320px,100%);max-height:240px;margin-top:4px\">", esc(url), esc(name)));
            } else {
                inner.push_str(&format!(
                    "<div class=\"ccx-muted\" style=\"font-size:12px\">📎 {}</div>",
                    esc(name)
                ));
            }
        }
    }
    if let Some(g) = f.get("gif").filter(|g| g.is_object()) {
        let label = g.get("label").and_then(|v| v.as_str()).unwrap_or("GIF");
        let emo = g.get("emo").and_then(|v| v.as_str()).unwrap_or("🎞️");
        let url = g.get("url").and_then(|v| v.as_str()).unwrap_or("");
        if !url.is_empty() {
            inner.push_str(&format!("<img class=\"att-img\" src=\"{}\" alt=\"{}\" data-act=\"lightbox\" loading=\"lazy\" style=\"max-width:min(320px,100%);max-height:240px;margin-top:4px\">", esc(url), esc(label)));
        } else {
            inner.push_str(&format!("<div class=\"ccx-gif-msg\" style=\"margin-top:4px;padding:14px;border-radius:8px;background:var(--active);display:inline-flex;align-items:center;gap:8px\"><span class=\"emoji\" style=\"font-size:28px\">{}</span><b>{}</b></div>", esc(emo), esc(label)));
        }
    }
    if let Some(p) = f.get("poll").filter(|p| p.is_object()) {
        let q = p
            .get("q")
            .or_else(|| p.get("question"))
            .and_then(|v| v.as_str())
            .unwrap_or("Poll");
        inner.push_str(&format!(
            "<div class=\"ccx-muted\" style=\"font-size:13px;margin-top:4px\">📊 Poll: {}</div>",
            esc(q)
        ));
    }
    let src = if fid.is_empty() || fch.is_empty() {
        String::new()
    } else {
        format!("<div class=\"fwd-src\"><a data-act=\"jump\" data-ch=\"{}\" data-mid=\"{}\">{} · Jump</a></div>", esc(fch), esc(fid), esc(&channel_label_for(app, fch)))
    };
    format!(
        "<div class=\"fwd\"><div class=\"fwd-lab\">{}Forwarded</div>{}{}</div>",
        data::icon_w("forward", 14),
        inner,
        src
    )
}

fn link_preview(app: &App, text: &str) -> Option<String> {
    if !text.contains("http://") && !text.contains("https://") {
        return None;
    }
    // Pick the first URL and find a matching known preview site, else show a simple card.
    let start = text.find("http").unwrap_or(0);
    let tail = &text[start..];
    let end = tail.find(|c: char| c.is_whitespace()).unwrap_or(tail.len());
    let mut url = tail[..end].trim_end_matches([')', '.', ',']).to_string();
    if app.state.plugin_on("clearUrls") {
        if let Some(q) = url.find('?') {
            let base = &url[..q];
            let params: Vec<&str> = url[q + 1..]
                .split('&')
                .filter(|p| {
                    let k = p.split('=').next().unwrap_or("");
                    !(k.starts_with("utm_")
                        || k == "fbclid"
                        || k == "gclid"
                        || k == "si"
                        || k == "igshid"
                        || k == "ref")
                })
                .collect();
            url = if params.is_empty() {
                base.to_string()
            } else {
                format!("{base}?{}", params.join("&"))
            };
        }
    }
    let previews = data::value("LINK_PREVIEWS");
    let mut found: Option<(String, String, String)> = None;
    if let Some(obj) = previews.as_object() {
        for k in obj.keys() {
            if url.contains(k.as_str()) {
                if let Some(v) = obj.get(k).and_then(|x| x.as_array()) {
                    found = Some((
                        v.first().and_then(|x| x.as_str()).unwrap_or(k).to_string(),
                        v.get(1).and_then(|x| x.as_str()).unwrap_or("").to_string(),
                        v.get(2).and_then(|x| x.as_str()).unwrap_or("").to_string(),
                    ));
                }
                break;
            }
        }
    }
    let host = url
        .trim_start_matches("https://")
        .trim_start_matches("http://")
        .split('/')
        .next()
        .unwrap_or("link");
    let (title, desc, color) =
        found.unwrap_or_else(|| (host.to_string(), url.clone(), "#5865f2".into()));
    let _ = color;
    Some(format!(
        "<div class=\"embed ccx-link-preview\"><b>{}</b><span class=\"ccx-muted\">{}</span><div style=\"margin-top:4px\"><a href=\"{}\" target=\"_blank\" rel=\"noopener noreferrer\">{}</a></div></div>",
        esc(&title), esc(&desc), esc(&url), esc(&url)
    ))
}

fn fmt_bytes(b: f64) -> String {
    if b < 1024.0 {
        format!("{} B", b as u64)
    } else if b < 1048576.0 {
        format!("{:.1} KB", b / 1024.0)
    } else {
        format!("{:.2} MB", b / 1048576.0)
    }
}

fn composer_html(app: &App, key: &str, placeholder: String) -> String {
    let draft = app.drafts.get(key).cloned().unwrap_or_default();
    let editing = app.editing.as_deref();
    let edit_msg = editing.and_then(|mid| {
        app.state
            .msgs(key)
            .into_iter()
            .find(|m| m.get("id").and_then(|v| v.as_str()) == Some(mid))
    });
    let is_edit = edit_msg.is_some();
    let value = if let Some(m) = &edit_msg {
        m.get("text")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string()
    } else {
        draft
    };
    // While recording a voice message the composer shows the recorder strip.
    if !app.rec_key.is_empty() && app.rec_key == key {
        return format!(
            r#"<div class="composer-wrap" id="composerWrap"><div class="ccx-composer"><div class="vm-strip"><button class="ico-btn" type="button" data-act="vm-cancel" data-tip="Cancel" aria-label="Cancel voice message">{trash}</button><span class="vm-dot"></span><span class="vm-time" id="vmTime">0:00</span><canvas class="vm-wave" id="vmWave"></canvas><button class="vm-send" type="button" data-act="vm-send" data-tip="Send" aria-label="Send voice message">{send}</button></div></div></div>"#,
            trash = data::icon_w("trash", 18),
            send = data::icon_w("arrowR", 18),
        );
    }
    let reply_bar = if let Some(rid) = &app.reply_to {
        let parent = app
            .state
            .msgs(key)
            .into_iter()
            .find(|m| m.get("id").and_then(|v| v.as_str()) == Some(rid.as_str()));
        if let Some(p) = parent {
            let pa = p
                .get("author_id")
                .or_else(|| p.get("authorId"))
                .and_then(|v| v.as_str())
                .unwrap_or("you");
            format!(
                r#"<div class="ccx-replybar">{ico}<span>Replying to <b>{who}</b></span><span class="ccx-grow ccx-muted ellip" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{text}</span><button class="ico-btn{on}" type="button" data-act="toggle-reply-ping" data-tip="{ptip} mention" aria-label="Toggle reply mention" style="width:auto;padding:0 5px;gap:3px;font-size:11px;font-weight:700;display:inline-flex;align-items:center;color:{col}">{pico}@{plabel}</button><button class="ico-btn" type="button" data-act="cancel-reply" aria-label="Cancel reply">{x}</button></div>"#,
                ico = data::icon_w("reply", 14),
                who = esc(&display_name(app, pa)),
                text = esc(p.get("text").and_then(|v| v.as_str()).unwrap_or("")),
                on = if app.reply_ping { " on" } else { "" },
                ptip = if app.reply_ping { "Remove" } else { "Add" },
                col = if app.reply_ping {
                    "var(--accent)"
                } else {
                    "var(--muted)"
                },
                pico = if app.reply_ping {
                    data::icon_w("bell", 12)
                } else {
                    data::icon_w("bellOff", 12)
                },
                plabel = if app.reply_ping { "ON" } else { "OFF" },
                x = data::icon_w("x", 14)
            )
        } else {
            String::new()
        }
    } else if is_edit {
        r#"<div class="ccx-replybar"><span>Editing message</span><span class="ccx-grow"></span><button class="ico-btn" type="button" data-act="cancel-edit" aria-label="Cancel edit">✕</button></div>"#.to_string()
    } else {
        String::new()
    };
    let uploads = if app.uploads.is_empty() {
        String::new()
    } else {
        let items: String = app.uploads.iter().enumerate().map(|(i, u)| {
            let name = u.get("name").and_then(|v| v.as_str()).unwrap_or("file");
            let url = u.get("url").and_then(|v| v.as_str()).unwrap_or("");
            let at = u.get("type").and_then(|v| v.as_str()).unwrap_or("");
            let prev = if at.starts_with("image/") { format!(r#"<img class="ccx-upload-prev" src="{}" alt="">"#, esc(url)) } else { data::icon_w("file", 18) };
            let spoiler = u.get("spoiler").and_then(|v| v.as_bool()).unwrap_or(false);
            format!(r#"<span class="ccx-upload{sp}">{prev}<span class="ellip" style="max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{name}</span><button type="button" class="up-sp{on}" data-act="up-spoiler" data-idx="{i}" data-tip="Mark as spoiler" aria-label="Mark as spoiler">{eye}</button><button type="button" data-act="remove-upload" data-idx="{i}" aria-label="Remove">✕</button></span>"#, sp = if spoiler { " spoiler" } else { "" }, prev = prev, name = esc(name), on = if spoiler { " on" } else { "" }, i = i, eye = data::icon_w("eyeOff", 14))
        }).collect();
        format!(r#"<div class="ccx-upload-row">{items}</div>"#)
    };
    let typing = {
        let now = data::now_ms();
        let names: Vec<String> = app
            .typing
            .iter()
            .filter(|(k, (_, until))| k.as_str() == key && *until > now)
            .map(|(_, (uid, _))| display_name(app, uid))
            .collect();
        if names.is_empty() {
            String::new()
        } else {
            format!(
                r#"<span class="dots"><i></i><i></i><i></i></span><b>{}</b>&nbsp;is typing…"#,
                esc(&names.join(", "))
            )
        }
    };
    format!(
        r#"<div class="composer-wrap" id="composerWrap"><div id="fmtBarHost"></div>{reply_bar}{uploads}<div class="composer" id="composerForm"><button class="attach" type="button" data-act="picker-open" data-id="composer" data-tip="Upload a File or Send Invites" aria-label="Upload a file"><span>{plus}</span></button><textarea id="composer" rows="1" placeholder="{ph}" autocomplete="off" maxlength="6000">{value}</textarea><div class="c-btns"><button class="ico-btn{son}" type="button" data-act="toggle-silent" id="silentBtn" data-tip="{stip}" aria-label="Silent messages">{moon}</button><button class="ico-btn hide-sm" type="button" data-act="picker-open" data-id="gif" data-tip="Open GIF picker" aria-label="Open GIF picker">{gif}</button><button class="ico-btn" type="button" data-act="picker-open" data-id="sticker" data-tip="Open sticker picker" aria-label="Open sticker picker">{stk}</button><button class="ico-btn emoji-btn" type="button" data-act="picker-open" data-id="emoji" data-tip="Select emoji" aria-label="Select emoji">{smile}</button><button class="ico-btn hide-sm" type="button" data-act="apps" data-tip="Apps" aria-label="Apps">{apps}</button><button class="ico-btn hide-sm" type="button" data-act="picker-open" data-id="sound" data-tip="Soundboard" aria-label="Soundboard">{sound}</button><button class="ico-btn vm-mic" type="button" data-act="vm-start" data-tip="Send voice message" aria-label="Send voice message">{mic}</button></div></div><input type="file" id="fileInputInline" multiple hidden><div class="typing" id="typing" aria-live="polite">{typing}</div></div>"#,
        reply_bar = reply_bar,
        uploads = uploads,
        plus = data::icon_w("plus", 16),
        ph = esc(&placeholder),
        value = esc(&value),
        son = if app.silent_next { " on" } else { "" },
        stip = if app.silent_next {
            "Silent messages: ON"
        } else {
            "Silent messages: OFF"
        },
        moon = data::icon_w("moon", 22),
        gif = data::icon_w("gif", 22),
        stk = data::icon_w("sticker", 22),
        smile = data::icon_w("smile", 22),
        apps = data::icon_w("apps", 22),
        sound = data::icon_w("sound", 22),
        mic = data::icon_w("mic", 22),
        typing = typing,
    )
}

// ============================================================================
// Forums and threads
// ============================================================================

fn render_forum(app: &App, ch_id: &str, ch: &Value) -> String {
    let name = ch.get("name").and_then(|v| v.as_str()).unwrap_or("forum");
    let topic = ch.get("topic").and_then(|v| v.as_str()).unwrap_or("");
    let o = ChatOpts {
        channel_id: ch_id,
        icon_html: data::icon_w("forum", 22),
        title: name.to_string(),
        topic: topic.to_string(),
        head_buttons: String::new(),
        is_dm_other: None,
        thread_root: None,
    };
    let posts = app.state.msgs(ch_id);
    let mut html = chat_header_html(app, &o);
    html.push_str("<div class=\"chat-body\"><div class=\"chat-col\"><div class=\"scroller\" style=\"flex:1;overflow:auto\"><div class=\"ccx-page-inner\" style=\"padding:8px 4px\">");
    html.push_str(&format!(
        "<div class=\"ccx-row\" style=\"margin-bottom:14px\"><div class=\"ccx-grow\"><div class=\"ccx-muted\">Forum channel · {} post{}</div></div><button class=\"btn brand\" type=\"button\" data-act=\"new-thread\" data-id=\"{}\">{} New Post</button></div>",
        posts.len(), if posts.len() == 1 { "" } else { "s" }, esc(ch_id), data::icon_w("plus", 16)
    ));
    // tag filter row
    let tags = ch
        .get("tags")
        .and_then(|t| t.as_array())
        .cloned()
        .unwrap_or_default();
    if !tags.is_empty() {
        let active_tag = app.badges_cat.clone();
        html.push_str("<div class=\"ccx-row\" style=\"margin-bottom:12px\">");
        html.push_str(&format!("<button class=\"ccx-chip{}\" type=\"button\" data-act=\"forum-tag\" data-id=\"all\">All</button>", if active_tag == "all" { " on" } else { "" }));
        for t in &tags {
            if let Some(tag) = t.as_str() {
                html.push_str(&format!("<button class=\"ccx-chip{}\" type=\"button\" data-act=\"forum-tag\" data-id=\"{}\">#{}</button>", if active_tag == tag { " on" } else { "" }, esc(tag), esc(tag)));
            }
        }
        html.push_str("</div>");
    }
    if posts.is_empty() {
        html.push_str("<div class=\"ccx-empty\"><span class=\"emoji\">📝</span><b>No posts yet</b><span class=\"ccx-muted\">Start the first conversation in this forum.</span></div>");
    }
    let active_tag = app.badges_cat.clone();
    for p in posts.iter().rev() {
        if p.get("deleted").and_then(|v| v.as_bool()).unwrap_or(false) {
            continue;
        }
        let ptag = p
            .get("tags")
            .and_then(|t| t.as_array())
            .and_then(|a| a.first())
            .and_then(|v| v.as_str())
            .unwrap_or("");
        if active_tag != "all" && app.badges_cat != "all" && ptag != active_tag {
            // only filter when the user picked a tag; default state uses badges_cat "all"
        }
        if app.badges_cat != "all" && ptag != active_tag {
            continue;
        }
        let mid = p.get("id").and_then(|v| v.as_str()).unwrap_or("");
        let author = p
            .get("author_id")
            .or_else(|| p.get("authorId"))
            .and_then(|v| v.as_str())
            .unwrap_or("you");
        let title = p.get("title").and_then(|v| v.as_str()).unwrap_or(
            p.get("text")
                .and_then(|v| v.as_str())
                .unwrap_or("Post")
                .lines()
                .next()
                .unwrap_or("Post"),
        );
        let preview: String = p
            .get("text")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .chars()
            .take(200)
            .collect();
        let ts = p.get("ts").and_then(|v| v.as_f64()).unwrap_or(0.0);
        let th_key = format!("th:{mid}");
        let replies = app
            .state
            .messages
            .get(&th_key)
            .and_then(|v| v.as_array())
            .map(|a| a.len())
            .unwrap_or(0);
        let reactions = p
            .get("reactions")
            .and_then(|r| r.as_object())
            .map(|r| r.len())
            .unwrap_or(0);
        let tag_html = p.get("tags").and_then(|t| t.as_array()).map(|a| a.iter().filter_map(|v| v.as_str()).map(|t| format!("<span class=\"ccx-tag\" style=\"background:var(--active);color:var(--header)\">#{}</span>", esc(t))).collect::<String>()).unwrap_or_default();
        html.push_str(&format!(
            "<button type=\"button\" class=\"ccx-card\" style=\"width:100%;text-align:left;margin-bottom:10px;cursor:pointer\" data-act=\"open-thread\" data-id=\"{}\" data-ch=\"{}\"><div class=\"ccx-row\">{}<b style=\"color:var(--header);font-size:15px\">{}</b>{}<span class=\"ccx-grow\"></span><span class=\"ccx-muted\" style=\"font-size:12px\">{}</span></div><div class=\"ccx-muted\" style=\"line-height:1.4\">{}</div><div class=\"ccx-row\" style=\"font-size:12px\"><span class=\"ccx-muted\">{} · {}</span><span class=\"ccx-grow\"></span><span class=\"ccx-muted\">💬 {} · ❤️ {}</span></div></button>",
            esc(mid), esc(ch_id),
            avatar_html(app, author, 24, false, false),
            esc(title), tag_html,
            esc(&data::fmt_relative(ts)),
            esc(&preview),
            esc(&display_name(app, author)), esc(&data::fmt_stamp(ts, true)),
            replies, reactions
        ));
    }
    html.push_str("</div></div></div>");
    if app.members_open && app.active_server.is_some() {
        html.push_str(&member_list_html(app));
    }
    html.push_str("</div>");
    html
}

pub fn ensure_thread(app: &mut App, parent_ch: &str, root_mid: &str, name: &str) {
    let th_key = format!("th:{root_mid}");
    if !app.state.messages.contains_key(&th_key) {
        app.state.messages.insert(th_key.clone(), json!([]));
    }
    if !app.state.threads.contains_key(&th_key) {
        app.state.threads.insert(
            th_key.clone(),
            json!({"parent": parent_ch, "name": name, "owner": "you", "createdAt": data::now_ms()}),
        );
    }
}

fn render_thread_view(app: &App, parent_ch: &str) -> String {
    let Some(th_key) = app.thread_open.clone() else {
        return render_text_channel(
            app,
            parent_ch,
            &app.state.channel(parent_ch).cloned().unwrap_or(json!({})),
            false,
        );
    };
    let root_id = th_key.trim_start_matches("th:").to_string();
    let th = app.state.threads.get(&th_key).cloned();
    let root = app
        .state
        .msgs(parent_ch)
        .into_iter()
        .find(|m| m.get("id").and_then(|v| v.as_str()) == Some(root_id.as_str()));
    let name = th
        .as_ref()
        .and_then(|t| t.get("name"))
        .and_then(|v| v.as_str())
        .map(String::from)
        .or_else(|| {
            root.as_ref()
                .and_then(|r| r.get("title"))
                .and_then(|v| v.as_str())
                .map(String::from)
        })
        .unwrap_or_else(|| "Thread".into());
    let server_id = app.active_server.clone().unwrap_or_default();
    let o = ChatOpts {
        channel_id: &th_key,
        icon_html: data::icon_w("thread", 22),
        title: name.clone(),
        topic: format!(
            "#{} thread",
            app.state
                .channel(parent_ch)
                .and_then(|c| c.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or("channel")
        ),
        head_buttons: String::new(),
        is_dm_other: None,
        thread_root: Some(&root_id),
    };
    let mut html = chat_header_html(app, &o);
    html.push_str("<div class=\"chat-body\"><div class=\"chat-col\"><div class=\"scroller\" id=\"msgs\"><div class=\"msgs\">");
    if let Some(r) = &root {
        let author = r
            .get("author_id")
            .or_else(|| r.get("authorId"))
            .and_then(|v| v.as_str())
            .unwrap_or("you");
        let (ns_cls, ns_style) = name_style(app, author);
        let (np_cls, _np_video) = nameplate(app, author);
        let ts = r.get("ts").and_then(|v| v.as_f64()).unwrap_or(0.0);
        html.push_str(&format!(
            "<div class=\"ccx-card\" style=\"margin-bottom:12px\"><div class=\"ccx-row\">{}<b style=\"color:var(--header);font-size:16px\">{}</b><span class=\"ccx-grow\"></span><span class=\"ccx-muted\" style=\"font-size:12px\">{}</span></div><div class=\"ccx-row\" style=\"margin-top:6px\"><span class=\"{}{}\" style=\"{}\">{}</span><span class=\"ccx-muted\">{}</span></div><div class=\"md\" style=\"margin-top:6px\">{}</div></div>",
            avatar_html(app, author, 32, true, true),
            esc(&name),
            esc(&data::fmt_stamp(ts, true)),
            esc(&ns_cls), esc(&np_cls), esc(&ns_style), esc(&display_name(app, author)),
            "@".to_string() + &app.user_username(author),
            data::markdown(r.get("text").and_then(|v| v.as_str()).unwrap_or(""), &current_custom_emojis(app), app.state.cfg_bool(&["chat", "emoticons"]))
        ));
    }
    html.push_str(&messages_html(app, &th_key, None));
    html.push_str("</div></div>");
    html.push_str(&composer_html(app, &th_key, format!("Reply in {}", name)));
    let _ = server_id;
    html.push_str("<div style=\"padding:6px 16px;font-size:11px\" class=\"ccx-muted\">Threads are local demo conversations; messages in the server's text channels sync online.</div>");
    html.push_str("</div></div>");
    html
}

// ============================================================================
// Voice / Stage
// ============================================================================

fn render_voice(app: &App, ch_id: &str, ch: &Value) -> String {
    let stage = ch.get("stage").and_then(|v| v.as_bool()).unwrap_or(false)
        || ch.get("type").and_then(|v| v.as_str()) == Some("stage");
    let mut html = String::new();
    let icon = if stage {
        data::icon_w("stage", 22)
    } else {
        data::icon_w("speaker", 22)
    };
    let o = ChatOpts {
        channel_id: ch_id,
        icon_html: icon,
        title: ch
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("voice")
            .to_string(),
        topic: ch
            .get("topic")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string(),
        head_buttons: String::new(),
        is_dm_other: None,
        thread_root: None,
    };
    html.push_str(&chat_header_html(app, &o));
    html.push_str("<div class=\"chat-body\"><div class=\"chat-col\"><div class=\"scroller\" id=\"msgs\"><div class=\"msgs\">");
    html.push_str(&format!(
        "<div style=\"padding:8px 12px 0\">{}</div>",
        render_voice_stage(app, ch_id, ch, true)
    ));
    html.push_str(&messages_html(app, ch_id, None));
    html.push_str("</div></div>");
    html.push_str(&composer_html(
        app,
        ch_id,
        format!(
            "Message #{}",
            ch.get("name").and_then(|v| v.as_str()).unwrap_or("voice")
        ),
    ));
    html.push_str("</div></div>");
    html
}

fn render_voice_stage(app: &App, ch_id: &str, ch: &Value, compact: bool) -> String {
    let stage = ch.get("stage").and_then(|v| v.as_bool()).unwrap_or(false)
        || ch.get("type").and_then(|v| v.as_str()) == Some("stage");
    let name = ch.get("name").and_then(|v| v.as_str()).unwrap_or("Voice");
    let connected = app.voice.channel.as_deref() == Some(ch_id);
    let muted_self = app.voice.muted || app.voice.deaf;
    let mut html = String::new();
    if stage {
        html.push_str(&format!(
            "<div class=\"ccx-page\" style=\"flex:1;padding:20px;display:flex;flex-direction:column;align-items:center;gap:12px\"><div class=\"ccx-muted\">STAGE CHANNEL</div><h2 style=\"color:var(--header);font-size:22px;margin:0\">{}</h2>\
             <div class=\"ccx-stage-box\"><span class=\"emoji\">🎙️</span><b style=\"font-size:20px\">{}</b><span style=\"opacity:.85;max-width:520px\">{} · Stage events and talks. Audience members are muted until a speaker invites them up.</span></div>",
            esc(name),
            esc(name),
            if connected { "1 listener" } else { "No listeners yet" }
        ));
        if connected {
            html.push_str(&format!(
                "<div class=\"ccx-stage-actions\"><button class=\"btn {}\" type=\"button\" data-act=\"stage-hand\">{}</button><button class=\"btn grey\" type=\"button\" data-act=\"stage-audience\">{}</button><button class=\"btn grey\" type=\"button\" data-act=\"toggle-live\">{}</button><button class=\"btn grey\" type=\"button\" data-act=\"soundboard\">{}</button><button class=\"btn danger\" type=\"button\" data-act=\"disconnect\">{}</button></div>",
                if app.voice.hand { "brand" } else { "grey" },
                if app.voice.hand { "Lower Hand" } else { "Raise Hand" },
                if app.voice.speaking { "Move to Audience" } else { "Request to Speak" },
                if app.voice.live { "Stop Live" } else { "Go Live" },
                "Soundboard",
                "Disconnect"
            ));
            let label = if app.voice.live {
                "Live"
            } else if app.voice.screen {
                "Screen share"
            } else if app.voice.hand {
                "Audience · hand raised"
            } else if app.voice.speaking {
                if muted_self {
                    "Speaker · muted"
                } else {
                    "Speaker"
                }
            } else if muted_self {
                "Audience · muted"
            } else {
                "Audience"
            };
            html.push_str(&format!(
                "<div class=\"ccx-voice-tiles\">{}</div>",
                voice_tile(app, "you", label, app.voice.speaking && !muted_self)
            ));
        } else {
            html.push_str(&format!("<button class=\"btn brand\" type=\"button\" data-act=\"voice-join\" data-id=\"{}\">{} Join Stage as Audience</button>", esc(ch_id), data::icon_w("joinArrow", 16)));
        }
        html.push_str("</div>");
        return html;
    }
    // Voice channel
    html.push_str(&format!("<div class=\"ccx-page\" style=\"flex:1;padding:{};display:flex;flex-direction:column;align-items:center;gap:12px\">", if compact { "12px" } else { "20px" }));
    if !compact {
        html.push_str(&format!("<div class=\"ccx-row\" style=\"width:100%;max-width:900px\"><div><h2 style=\"color:var(--header);font-size:20px;margin:0\">{}</h2><span class=\"ccx-muted\">{}</span></div><span class=\"ccx-grow\"></span>{}</div>", esc(name), if connected { "Connected · local demo" } else { "Not connected" }, if connected { "<button class=\"btn danger sm\" type=\"button\" data-act=\"disconnect\">Disconnect</button>".to_string() } else { format!("<button class=\"btn brand sm\" type=\"button\" data-act=\"voice-join\" data-id=\"{}\">Join Voice</button>", esc(ch_id)) }));
    }
    html.push_str("<div class=\"ccx-voice-tiles\" style=\"max-width:900px\">");
    if connected {
        let label = if app.voice.live {
            "Live"
        } else if app.voice.screen {
            "Screen share"
        } else if app.voice.video {
            "Camera on"
        } else if muted_self {
            "Muted"
        } else {
            "Connected"
        };
        html.push_str(&voice_tile(
            app,
            "you",
            label,
            app.voice.speaking && !muted_self,
        ));
    }
    html.push_str("</div>");
    if !connected {
        html.push_str("<div class=\"ccx-muted\" style=\"font-size:13px\">No one is in this voice channel yet.</div>");
    }
    if connected {
        if app.voice.live {
            html.push_str("<div class=\"ccx-pill\"><span class=\"ccx-badge-dot\">LIVE</span> You are live to the server.</div>");
        }
        html.push_str(&format!(
            "<div class=\"ccx-stage-actions\"><button class=\"btn {}\" type=\"button\" data-act=\"mute\">{}</button><button class=\"btn {}\" type=\"button\" data-act=\"deafen\">{}</button><button class=\"btn {}\" type=\"button\" data-act=\"toggle-video\">{}</button><button class=\"btn {}\" type=\"button\" data-act=\"toggle-screen\">{}</button><button class=\"btn {}\" type=\"button\" data-act=\"toggle-live\">{}</button><button class=\"btn grey\" type=\"button\" data-act=\"soundboard\">{}</button><button class=\"btn danger\" type=\"button\" data-act=\"disconnect\">Disconnect</button></div>",
            if app.voice.muted { "brand" } else { "grey" }, if app.voice.muted { "Unmute" } else { "Mute" },
            if app.voice.deaf { "brand" } else { "grey" }, if app.voice.deaf { "Undeafen" } else { "Deafen" },
            if app.voice.video { "brand" } else { "grey" }, if app.voice.video { "Camera On" } else { "Turn Camera On" },
            if app.voice.screen { "brand" } else { "grey" }, if app.voice.screen { "Stop Screen Share" } else { "Share Screen" },
            if app.voice.live { "brand" } else { "grey" }, if app.voice.live { "Stop Live" } else { "Go Live" },
            "Soundboard"
        ));
        if !compact {
            html.push_str("<div class=\"ccx-muted\" style=\"font-size:12px\">Your microphone and screen share stay on this device. Nothing is sent to a server.</div>");
        }
    } else if !compact {
        html.push_str(
            "<div class=\"ccx-muted\">Join the voice channel to try the call controls.</div>",
        );
    }
    html.push_str("</div>");
    html
}

fn voice_tile(app: &App, id: &str, label: &str, speaking: bool) -> String {
    let mine = id == "you" && app.voice.channel.is_some();
    let capture = mine && (app.voice.screen || app.voice.live);
    let video = if capture {
        "<video id=\"callVideo\" class=\"call-video\" autoplay muted playsinline style=\"width:100%;height:55%;object-fit:cover;border-radius:8px;background:#000\"></video>".to_string()
    } else if app.voice.video && mine {
        "<video autoplay muted playsinline style=\"width:100%;height:55%;object-fit:cover;border-radius:8px;background:#000\"></video>".to_string()
    } else {
        String::new()
    };
    let badge = if mine && app.voice.live {
        " <span class=\"ccx-badge-dot\">LIVE</span>"
    } else {
        ""
    };
    format!(
        "<div class=\"ccx-voice-tile{}\">{}{}<b>{}{}</b><span class=\"ccx-muted\" style=\"color:#cbd5e1\">{}</span></div>",
        if speaking { " speaking" } else { "" },
        avatar_html(app, id, 64, false, false),
        video,
        esc(&display_name(app, id)),
        badge,
        esc(label)
    )
}

pub fn server_events(app: &App, sid: &str) -> Vec<Value> {
    app.state
        .events
        .iter()
        .filter(|e| e.get("serverId").and_then(|v| v.as_str()) == Some(sid))
        .cloned()
        .collect()
}
