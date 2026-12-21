//! Large overlay pages: Settings, Shop, Profile Studio, Discover, What's New,
//! Events, Server Boosts, Quests, Nitro and Server Settings.

use serde_json::{json, Value};

use super::data::{self, esc};
use super::render::{self, avatar_html, badge_img, name_style};
use super::App;

pub fn switcher(on: bool, act: &str, extra: &str) -> String {
    format!(
        "<button type=\"button\" class=\"ccx-switchbtn{}\" role=\"switch\" aria-checked=\"{}\" data-act=\"{}\" {extra}><i></i></button>",
        if on { " on" } else { "" }, on, act
    )
}

fn setting_row(title: &str, desc: &str, control: String) -> String {
    format!(
        "<div class=\"ccx-switch-row\"><div><b style=\"color:var(--header);font-size:14px\">{}</b><div class=\"ccx-muted\">{}</div></div>{}</div>",
        esc(title), esc(desc), control
    )
}

fn toggle_row(app: &App, title: &str, desc: &str, path: &str) -> String {
    let on = app
        .state
        .cfg(&path.split('.').collect::<Vec<_>>())
        .as_bool()
        .unwrap_or(false);
    setting_row(
        title,
        desc,
        switcher(
            on,
            "toggle-setting",
            &format!("data-path=\"{}\"", esc(path)),
        ),
    )
}

fn text_field(label: &str, path: &str, value: &str, maxlen: usize) -> String {
    format!(
        "<div class=\"ccx-field\"><label>{}</label><input class=\"ccx-input\" type=\"text\" maxlength=\"{maxlen}\" value=\"{}\" data-change=\"text\" data-path=\"{}\"></div>",
        esc(label), esc(value), esc(path)
    )
}

pub fn color_field(label: &str, path: &str, value: &str) -> String {
    format!(
        "<div class=\"ccx-field\"><label>{}</label><div class=\"ccx-row\"><input type=\"color\" value=\"{}\" data-change=\"color\" data-path=\"{}\" style=\"width:44px;height:34px;background:none;border:0;padding:0\"><span class=\"ccx-muted\">{}</span></div></div>",
        esc(label), esc(value), esc(path), esc(value)
    )
}

// ============================================================================
// Profile card
// ============================================================================

pub fn studio_data(app: &App) -> Value {
    let mut base = json!({
        "games": ["Rainbow Six Siege", "Garry's Mod", "RetroArch", "Roblox"],
        "favoriteGame": "Rainbow Six Siege",
        "wishlist": [],
        "wishlistSuggested": ["Nitro Gift | 1 Month", "Midnight Bloom Frame", "Starlight Lantern", "Pixel Arcade Nameplate", "Crystal Wings Effect", "Sakura Spring Frame", "Solar Orb Bundle", "Cozy Ember Glow"],
        "owned": [],
        "streamingHours": 217,
        "gamesPlayed": 8,
        "nitroSince": "2026-08-07",
        "boostSince": "2026-08-07",
        "giftingSent": 0,
        "gifts": [],
        "connections": [{"service": "Twitch", "handle": "ikutsik134", "meta": ""}, {"service": "X", "handle": "PeterGriffin", "meta": "Member since Oct 22, 2026"}],
        "extraConns": [{"service": "Spotify", "handle": "pix", "meta": "Member since May 20, 2026"}],
        "note": "",
        "showNote": true
    });
    let saved = app.state.extra.get("studio").cloned().or_else(|| {
        data::storage_get("chudcord-profile-studio-v1")
            .and_then(|s| serde_json::from_str::<Value>(&s).ok())
    });
    if let (Some(dst), Some(src)) = (
        base.as_object_mut(),
        saved.as_ref().and_then(|v| v.as_object()),
    ) {
        for (k, v) in src {
            dst.insert(k.clone(), v.clone());
        }
    }
    base
}

/// Picks a theme button colour that keeps white text readable (contrast >= 4.5),
/// darkening a light primary colour step by step.
fn theme_button(hex: &str) -> String {
    let h = hex.trim().trim_start_matches('#');
    if h.len() < 6 || !h.chars().all(|c| c.is_ascii_hexdigit()) {
        return "#5865f2".to_string();
    }
    let mut r = u8::from_str_radix(&h[0..2], 16).unwrap_or(88) as f64;
    let mut g = u8::from_str_radix(&h[2..4], 16).unwrap_or(101) as f64;
    let mut b = u8::from_str_radix(&h[4..6], 16).unwrap_or(242) as f64;
    let chan = |c: f64| -> f64 {
        let c = c / 255.0;
        if c <= 0.03928 {
            c / 12.92
        } else {
            ((c + 0.055) / 1.055).powf(2.4)
        }
    };
    for _ in 0..16 {
        let lum = 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
        if 1.05 / (lum + 0.05) >= 4.5 {
            break;
        }
        r *= 0.82;
        g *= 0.82;
        b *= 0.82;
    }
    format!(
        "#{:02x}{:02x}{:02x}",
        r.round() as u8,
        g.round() as u8,
        b.round() as u8
    )
}

fn hex_is_dark(hex: &str) -> bool {
    let h = hex.trim().trim_start_matches('#');
    if h.len() < 6 || !h.chars().all(|c| c.is_ascii_hexdigit()) {
        return true;
    }
    let r = u8::from_str_radix(&h[0..2], 16).unwrap_or(0) as f64;
    let g = u8::from_str_radix(&h[2..4], 16).unwrap_or(0) as f64;
    let b = u8::from_str_radix(&h[4..6], 16).unwrap_or(0) as f64;
    1.0 - (0.299 * r + 0.587 * g + 0.114 * b) / 255.0 > 0.5
}

fn fmt_since(s: &str) -> String {
    let p: Vec<&str> = s.split('-').collect();
    if p.len() != 3 {
        return s.to_string();
    }
    let months = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    let m: usize = p[1].parse().unwrap_or(0);
    let d: u32 = p[2].parse().unwrap_or(0);
    if (1..=12).contains(&m) {
        format!("{} {}, {}", months[m - 1], d, p[0])
    } else {
        s.to_string()
    }
}

/// Wraps a profile card in a host box. When the card has an art frame, the host
/// gets the same padding as the old popout so the frame art is not clipped.
pub fn pf_host(app: &App, id: &str, inner: &str) -> String {
    match render::frame_pb(app, id) {
        Some(pb) => format!(
            "<div class=\"pf-host frame-host\" style=\"padding-bottom:{}px\">{}</div>",
            pb + 14.0,
            inner
        ),
        None => format!("<div class=\"pf-host\">{}</div>", inner),
    }
}

pub fn profile_card(app: &App, id: &str, full: bool) -> String {
    profile_card_ex(app, id, full, true)
}

fn profile_card_ex(app: &App, id: &str, full: bool, show_foot: bool) -> String {
    let u = app.get_user(id);
    let name = u.get("name").and_then(|v| v.as_str()).unwrap_or(id);
    let uname = u.get("username").and_then(|v| v.as_str()).unwrap_or(id);
    let bio = u.get("bio").and_then(|v| v.as_str()).unwrap_or("");
    let pronouns = u.get("pronouns").and_then(|v| v.as_str()).unwrap_or("");
    let status = u
        .get("status")
        .and_then(|v| v.as_str())
        .unwrap_or("offline");
    let banner = u
        .get("banner")
        .and_then(|v| v.as_str())
        .unwrap_or("#3b4bd8");
    let banner_img = u.get("bannerImg").and_then(|v| v.as_str()).unwrap_or("");
    let clan = u.get("clan").and_then(|v| v.as_str()).unwrap_or("");
    let (ns_cls, ns_style) = name_style(app, id);
    let badges = u
        .get("badges")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let badge_html: String = badges
        .iter()
        .filter_map(|b| b.as_str())
        .map(|b| badge_img(b, 22))
        .filter(|s| !s.is_empty())
        .collect();
    let since = fmt_since(
        u.get("since")
            .and_then(|v| v.as_str())
            .unwrap_or("2025-01-01"),
    );
    let mut banner_style = format!("--bn:{};", esc(banner));
    if banner_img.starts_with("data:image/") {
        banner_style.push_str(&format!("--bni:url({});", esc(banner_img)));
    }
    let (theme_cls, theme_style) = if u.get("themeOn").and_then(|v| v.as_bool()).unwrap_or(false) {
        let p = esc(u
            .get("themeP")
            .and_then(|v| v.as_str())
            .unwrap_or("#1e3a8a"));
        let s = esc(u
            .get("themeS")
            .and_then(|v| v.as_str())
            .unwrap_or("#be185d"));
        let btn = theme_button(&p);
        if hex_is_dark(&p) {
            (
                " themed pt-dark".to_string(),
                format!(
                    "--pt1:{p};--pt2:{s};--ptbg:#111214;--ptbtn:{btn};--ptov:rgba(17,18,20,.28);"
                ),
            )
        } else {
            (" themed pt-light".to_string(), format!("--pt1:{p};--pt2:{s};--ptbg:#f2f3f5;--ptbtn:{btn};--ptov:rgba(255,255,255,.35);"))
        }
    } else {
        (String::new(), String::new())
    };
    let frame_id = u.get("frame").and_then(|v| v.as_str()).unwrap_or("none");
    let frame_ok =
        !frame_id.is_empty() && frame_id != "none" && render::valid_cosmetic("FRAMES", frame_id);
    let frame_cls = if frame_ok {
        format!(" frame frame-{}", esc(frame_id))
    } else {
        String::new()
    };
    let frame_pb = if frame_ok {
        render::frame_pb_of(frame_id)
    } else {
        None
    };
    let frame_art = if frame_pb.is_some() { " frame-art" } else { "" };
    let mut root_style = match frame_pb {
        Some(pb) => format!("--fpb:{pb}px;"),
        None => String::new(),
    };
    root_style.push_str(&theme_style);
    let top_btns = if id == "you" {
        format!("<button type=\"button\" data-act=\"studio\" data-tip=\"Edit Profile\" aria-label=\"Edit Profile\">{}</button>", data::icon_w("edit", 16))
    } else {
        let mut b = String::new();
        let is_friend = app.state.friends.iter().any(|x| x == id);
        if !is_friend {
            b.push_str(&format!("<button type=\"button\" data-act=\"friend-add\" data-id=\"{}\" data-tip=\"Add Friend\" aria-label=\"Add Friend\">{}</button>", esc(id), data::icon_w("invite", 16)));
        }
        b.push_str(&format!("<button type=\"button\" data-act=\"profile\" data-id=\"{}\" data-tip=\"More\" aria-label=\"More\">{}</button>", esc(id), data::icon_w("more", 16)));
        b
    };
    let bubble = if status != "offline" {
        let (em, tx) = match u.get("activity") {
            Some(a) if a.get("type").and_then(|v| v.as_str()) == Some("custom") => (
                a.get("emoji")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string(),
                a.get("text")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string(),
            ),
            Some(_) => (String::new(), String::new()),
            None => (
                u.get("customEmoji")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string(),
                u.get("customText")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string(),
            ),
        };
        if em.is_empty() && tx.is_empty() {
            String::new()
        } else {
            format!(
                "<div class=\"pf-bubble\">{}{}</div>",
                if em.is_empty() {
                    String::new()
                } else {
                    format!("<span class=\"emoji\">{}</span>", esc(&em))
                },
                if tx.is_empty() {
                    String::new()
                } else {
                    format!("<span>{}</span>", esc(&tx))
                }
            )
        }
    } else {
        String::new()
    };
    let name_html = if ns_cls.trim().is_empty() {
        format!("<span>{}</span>", esc(name))
    } else {
        format!(
            "<span class=\"{}\" style=\"{}\">{}</span>",
            esc(ns_cls.trim()),
            esc(&ns_style),
            esc(name)
        )
    };
    let sub_html = format!(
        "<div class=\"pf-sub\"><span>{}</span>{}{}</div>",
        esc(uname),
        if pronouns.is_empty() {
            String::new()
        } else {
            format!("<span class=\"dot\"></span><span>{}</span>", esc(pronouns))
        },
        if badge_html.is_empty() {
            String::new()
        } else {
            format!("<span class=\"pf-badges\">{}</span>", badge_html)
        }
    );
    let bio_html = if bio.trim().is_empty() {
        String::new()
    } else {
        format!(
            "<div class=\"pf-sec\"><h4>About Me</h4><div class=\"pf-bio md\">{}</div></div>",
            data::markdown(bio.trim(), &[], false)
        )
    };
    let act_html = if status != "offline" {
        match u.get("activity") {
            Some(a)
                if matches!(
                    a.get("type").and_then(|v| v.as_str()),
                    Some("playing") | Some("listening")
                ) =>
            {
                let kind = a.get("type").and_then(|v| v.as_str()).unwrap_or("");
                let text = a.get("text").and_then(|v| v.as_str()).unwrap_or("");
                let detail = a.get("detail").and_then(|v| v.as_str()).unwrap_or("");
                if text.is_empty() {
                    String::new()
                } else {
                    format!(
                        "<div class=\"pf-sec\"><h4>{}</h4><div class=\"pf-act\"><span class=\"an-ico emoji\">{}</span><div><b>{}</b>{}</div></div></div>",
                        if kind == "listening" { "Listening to Music" } else { "Playing" },
                        if kind == "listening" { "🎵" } else { "🎮" },
                        esc(text),
                        if detail.is_empty() { String::new() } else { format!("<small>{}</small>", esc(detail)) }
                    )
                }
            }
            _ => String::new(),
        }
    } else {
        String::new()
    };
    let since_html = format!(
        "<div class=\"pf-sec\"><h4>Member Since</h4><div class=\"pf-bio\">{}</div></div>",
        esc(&since)
    );
    let roles_html = profile_role_chips(app, id);
    let note_html = note_html(app, id);
    let foot_html: String = if !show_foot {
        String::new()
    } else if full {
        profile_actions_html(app, id)
    } else {
        format!("<div class=\"pf-foot\"><button class=\"btn brand sm\" type=\"button\" data-act=\"profile\" data-id=\"{}\">View Full Profile</button></div>", esc(id))
    };
    format!(
        "<div class=\"profile{frame_cls}{frame_art}{theme_cls}\" role=\"dialog\" aria-label=\"{name} profile\" style=\"{root_style}\">\
         <div class=\"pf-banner\" style=\"{banner_style}\"><div class=\"pf-tbtns\">{top_btns}</div><div class=\"pf-av\">{av}</div>{bubble}</div>\
         <div class=\"pf-body\">\
         <div class=\"pf-name\">{name_html}{clan_tag}</div>\
         {sub_html}{bio_html}{act_html}{since_html}{roles_html}{note_html}{foot_html}\
         </div>{pfx}{frame}</div>",
        frame_cls = frame_cls,
        frame_art = frame_art,
        theme_cls = esc(&theme_cls),
        name = esc(name),
        root_style = esc(&root_style),
        banner_style = banner_style,
        top_btns = top_btns,
        av = avatar_html(app, id, 80, true, true),
        bubble = bubble,
        name_html = name_html,
        clan_tag = if clan.is_empty() { String::new() } else { format!("<span class=\"tag clan\">{}</span>", esc(clan)) },
        sub_html = sub_html,
        bio_html = bio_html,
        act_html = act_html,
        since_html = since_html,
        roles_html = roles_html,
        note_html = note_html,
        foot_html = foot_html,
        pfx = render::profile_effect(app, id),
        frame = render::frame_layer(app, id),
    )
}

fn profile_role_chips(app: &App, id: &str) -> String {
    let Some(sid) = app.active_server.as_deref() else {
        return String::new();
    };
    let Some(srv) = app.state.server(sid) else {
        return String::new();
    };
    let mine = srv
        .get("memberRoles")
        .and_then(|v| v.get(id))
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let roles = srv
        .get("roles")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let mut out = String::new();
    for rid in mine.iter().filter_map(|v| v.as_str()) {
        if let Some(r) = roles
            .iter()
            .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(rid))
        {
            let c = r.get("color").and_then(|v| v.as_str()).unwrap_or("#99aab5");
            let n = r.get("name").and_then(|v| v.as_str()).unwrap_or(rid);
            out.push_str(&format!(
                "<span class=\"role-chip\" style=\"--rc:{}\"><i></i>{}</span>",
                esc(c),
                esc(n)
            ));
        }
    }
    if out.is_empty() {
        String::new()
    } else {
        format!("<div class=\"pf-roles\">{}</div>", out)
    }
}

fn note_html(app: &App, id: &str) -> String {
    if id == "you" {
        return String::new();
    }
    let note = app
        .state
        .notes
        .get(id)
        .and_then(|v| v.as_str())
        .unwrap_or("");
    if note.is_empty() {
        return String::new();
    }
    format!(
        "<div class=\"pf-sec\"><h4>Note</h4><div class=\"pf-bio\">{}</div></div>",
        esc(note)
    )
}

fn profile_roles_html(app: &App, id: &str) -> String {
    let Some(sid) = app.active_server.as_deref() else {
        return String::new();
    };
    let Some(srv) = app.state.server(sid) else {
        return String::new();
    };
    let mine = srv
        .get("memberRoles")
        .and_then(|v| v.get(id))
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    if mine.is_empty() {
        return String::new();
    }
    let roles = srv
        .get("roles")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let mut out = String::new();
    for rid in mine.iter().filter_map(|v| v.as_str()) {
        if let Some(r) = roles
            .iter()
            .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(rid))
        {
            let c = r.get("color").and_then(|v| v.as_str()).unwrap_or("#99aab5");
            let n = r.get("name").and_then(|v| v.as_str()).unwrap_or(rid);
            out.push_str(&format!(
                "<span class=\"ccx-pill\" style=\"background:{c};color:#fff\">{}</span>",
                esc(n)
            ));
        }
    }
    if out.is_empty() {
        String::new()
    } else {
        format!("<div class=\"ccx-section\"><h4>Roles in {}</h4><div class=\"ccx-row\">{out}</div></div>", esc(srv.get("name").and_then(|v| v.as_str()).unwrap_or("server")))
    }
}

fn profile_connections_html(app: &App, id: &str) -> String {
    if id != "you" {
        return String::new();
    }
    let st = studio_data(app);
    let mut rows = String::new();
    for key in ["connections", "extraConns"] {
        if let Some(list) = st.get(key).and_then(|v| v.as_array()) {
            for c in list {
                let service = c.get("service").and_then(|v| v.as_str()).unwrap_or("");
                let handle = c.get("handle").and_then(|v| v.as_str()).unwrap_or("");
                let meta = c.get("meta").and_then(|v| v.as_str()).unwrap_or("");
                if service.is_empty() && handle.is_empty() {
                    continue;
                }
                rows.push_str(&format!("<div class=\"ccx-list-row\"><span class=\"ccx-grow\"><b style=\"color:var(--header)\">{}</b><div class=\"ccx-muted\">{}{}</div></span></div>", esc(service), esc(handle), if meta.is_empty() { String::new() } else { format!(" · {meta}") }));
            }
        }
    }
    if rows.is_empty() {
        String::new()
    } else {
        format!("<div class=\"ccx-section\"><h4>Connections</h4><div class=\"ccx-stack\" style=\"gap:4px\">{rows}</div></div>")
    }
}

fn profile_actions_html(app: &App, id: &str) -> String {
    if id == "you" {
        return format!(
            "<div class=\"ccx-section\"><div class=\"ccx-row\"><button class=\"btn brand\" type=\"button\" data-act=\"studio\">{} Edit Profile</button><button class=\"btn grey\" type=\"button\" data-act=\"copy-id\" data-id=\"you\">Copy User ID</button></div></div>",
            data::icon_w("edit", 16)
        );
    }
    let is_friend = app.state.friends.contains(&id.to_string());
    let blocked = app.state.blocked.contains(&id.to_string());
    let mut acts = format!(
        "<button class=\"btn brand\" type=\"button\" data-act=\"open-dm\" data-id=\"{id_}\">{} Message</button>",
        data::icon_w("chat", 16), id_ = esc(id)
    );
    if is_friend {
        acts.push_str(&format!("<button class=\"btn grey\" type=\"button\" data-act=\"friend-remove\" data-id=\"{}\">Remove Friend</button>", esc(id)));
    } else {
        let pending = app
            .state
            .pending
            .iter()
            .any(|p| p.get("id").and_then(|v| v.as_str()) == Some(id));
        if pending {
            acts.push_str(
                "<button class=\"btn grey\" type=\"button\" disabled>Request Pending</button>",
            );
        } else {
            acts.push_str(&format!("<button class=\"btn grey\" type=\"button\" data-act=\"friend-add\" data-id=\"{}\">Add Friend</button>", esc(id)));
        }
    }
    acts.push_str(&format!("<button class=\"btn grey\" type=\"button\" data-act=\"edit-note\" data-id=\"{}\">Edit Note</button>", esc(id)));
    if blocked {
        acts.push_str(&format!("<button class=\"btn grey\" type=\"button\" data-act=\"unblock\" data-id=\"{}\">Unblock</button>", esc(id)));
    } else {
        acts.push_str(&format!("<button class=\"btn danger\" type=\"button\" data-act=\"block\" data-id=\"{}\">Block</button>", esc(id)));
    }
    acts.push_str(&format!("<button class=\"btn grey\" type=\"button\" data-act=\"copy-id\" data-id=\"{}\">Copy ID</button>", esc(id)));
    format!("<div class=\"ccx-section\"><div class=\"ccx-row\">{acts}</div></div>")
}

// ============================================================================
// Settings
// ============================================================================

pub fn settings_html(app: &App) -> String {
    let sections = [
        ("account", "My Account", "user"),
        ("profiles", "Profiles", "card"),
        ("appearance", "Appearance", "palette"),
        ("accessibility", "Accessibility", "access"),
        ("chat", "Chat", "chat"),
        ("notif", "Notifications", "bell"),
        ("voice", "Voice & Video", "mic"),
        ("gifts", "Gift Inventory", "gift"),
        ("keybinds", "Keybinds", "keyboard"),
        ("plugins", "Plugins", "puzzle"),
        ("quickcss", "QuickCSS", "code"),
        ("backup", "Backup & Restore", "download"),
        ("about", "About", "leaf"),
    ];
    let nav: String = sections.iter().map(|(k, label, icon)| format!(
        r#"<button class="set-item{on}" type="button" data-act="set-tab" data-id="{k}">{ico}<span>{label}</span></button>"#,
        on = if app.settings_section == *k { " on" } else { "" },
        k = k,
        ico = data::icon_w(icon, 18),
        label = label
    )).collect();
    let body = match app.settings_section.as_str() {
        "account" => settings_account(app),
        "profiles" => settings_profiles(app),
        "appearance" => settings_appearance(app),
        "accessibility" => settings_accessibility(app),
        "chat" => settings_chat(app),
        "notif" => settings_notif(app),
        "voice" => settings_voice(app),
        "gifts" => settings_gifts(app),
        "keybinds" => settings_keybinds(app),
        "plugins" => settings_plugins(app),
        "quickcss" => settings_quickcss(app),
        "backup" => settings_backup(app),
        _ => settings_about(app),
    };
    format!(
        r#"<div class="settings" data-act="noop">
           <div class="set-side"><div class="set-nav">
             <div class="set-search">{search}<input id="setSearch" type="text" placeholder="Search" aria-label="Search settings" autocomplete="off"></div>
             <div class="set-h">User Settings</div>{nav}
             <div class="set-sep"></div>
             <div class="set-h">ChudCord</div>
             <button class="set-item" type="button" data-act="studio">{user}<span>Edit Profile</span></button>
             <button class="set-item" type="button" data-act="quests">{star}<span>Quests</span></button>
             <button class="set-item" type="button" data-act="nitro">{rocket}<span>Nitro</span></button>
           </div></div>
           <div class="set-main">
             <div class="set-content"><button class="ico-btn set-menu-btn" type="button" data-act="set-nav-open" aria-label="Settings menu">{menu}</button>{body}</div>
             <div class="set-close"><button type="button" data-act="close-layer" aria-label="Close Settings"><span>{x}</span>ESC</button></div>
           </div>
         </div>"#,
        search = data::icon_w("search", 16),
        nav = nav,
        user = data::icon_w("user", 18),
        star = data::icon_w("star", 18),
        rocket = data::icon_w("rocket", 18),
        menu = data::icon_w("menu", 20),
        body = body,
        x = data::icon_w("x", 18),
    )
}

fn section_title(title: &str, sub: &str) -> String {
    format!("<h2 style=\"font-size:21px;font-weight:700;color:var(--header);margin-bottom:4px\">{}</h2><p class=\"ccx-muted\" style=\"margin-bottom:16px\">{}</p>", esc(title), esc(sub))
}

fn settings_account(app: &App) -> String {
    let p = &app.state.config["profile"];
    let mut h = section_title(
        "My Account",
        "Change how you appear in ChudCord Classic. Everything is stored in this browser.",
    );
    h.push_str(&format!(
        "<div class=\"ccx-row\" style=\"margin-bottom:16px;gap:16px\">{}{}<div class=\"ccx-grow\"><b style=\"color:var(--header)\">{}</b><div class=\"ccx-muted\">@{}</div></div><button class=\"btn brand\" type=\"button\" data-act=\"studio\">Open Profile Studio</button></div>",
        avatar_html(app, "you", 64, true, true),
        "",
        esc(p.get("name").and_then(|v| v.as_str()).unwrap_or("You")),
        esc(p.get("username").and_then(|v| v.as_str()).unwrap_or("you"))
    ));
    h.push_str("<div class=\"ccx-row\" style=\"margin-bottom:14px\"><button class=\"btn grey sm\" type=\"button\" data-act=\"pick-avatar\">Upload Avatar</button><button class=\"btn grey sm\" type=\"button\" data-act=\"pick-banner\">Upload Banner</button><button class=\"btn grey sm\" type=\"button\" data-act=\"remove-avatar\">Remove Avatar Image</button><button class=\"btn grey sm\" type=\"button\" data-act=\"remove-banner\">Remove Banner Image</button></div>");
    h.push_str(&format!("<div class=\"ccx-row\" style=\"align-items:flex-start;gap:16px\"><div style=\"flex:1;min-width:220px\">{}{}{}{}{}</div><div style=\"flex:1;min-width:220px\">{}{}{}{}</div></div>",
        text_field("Display Name", "profile.name", p.get("name").and_then(|v| v.as_str()).unwrap_or("You"), 32),
        text_field("Username", "profile.username", p.get("username").and_then(|v| v.as_str()).unwrap_or("you"), 32),
        text_field("Pronouns", "profile.pronouns", p.get("pronouns").and_then(|v| v.as_str()).unwrap_or(""), 40),
        text_field("Clan Tag", "profile.clan", p.get("clan").and_then(|v| v.as_str()).unwrap_or(""), 4),
        text_field("Custom Status Emoji", "profile.customEmoji", p.get("customEmoji").and_then(|v| v.as_str()).unwrap_or(""), 8),
        text_field("Custom Status Text", "profile.customText", p.get("customText").and_then(|v| v.as_str()).unwrap_or(""), 80),
        color_field("Name Color", "profile.color", p.get("color").and_then(|v| v.as_str()).unwrap_or("#5865f2")),
        color_field("Banner Color", "profile.banner", p.get("banner").and_then(|v| v.as_str()).unwrap_or("#3b4bd8")),
        text_field("Avatar Emoji Fallback", "profile.avatarEmoji", "🦀", 8),
    ));
    h.push_str(&format!("<div class=\"ccx-field\"><label>About Me</label><textarea class=\"ccx-input\" maxlength=\"300\" data-change=\"textarea\" data-path=\"profile.bio\">{}</textarea></div>", esc(p.get("bio").and_then(|v| v.as_str()).unwrap_or(""))));
    h.push_str("<div class=\"ccx-field\"><label>Status</label><div class=\"ccx-row\">");
    for (k, label) in [
        ("online", "Online"),
        ("idle", "Idle"),
        ("dnd", "Do Not Disturb"),
        ("offline", "Invisible"),
    ] {
        let cur = p.get("status").and_then(|v| v.as_str()).unwrap_or("online");
        h.push_str(&format!("<button class=\"ccx-chip{}\" type=\"button\" data-act=\"set-status\" data-id=\"{}\">{}</button>", if cur == k { " on" } else { "" }, k, label));
    }
    h.push_str("</div></div>");
    h.push_str("<div class=\"ccx-divider\"></div><h2 style=\"font-size:17px;color:var(--header);margin-bottom:6px\">Online Account</h2>");
    if app.online.is_online() {
        h.push_str(&format!("<p class=\"ccx-muted\">Signed in as <b>{}</b>{}.</p><div class=\"ccx-row\" style=\"margin-top:8px\"><button class=\"btn brand\" type=\"button\" data-act=\"online\">Connection details</button><button class=\"btn danger\" type=\"button\" data-act=\"online-logout\">Log Out</button></div>", esc(&app.online.username), if app.online.connected { " · connected" } else { " · connecting" }));
    } else {
        h.push_str("<p class=\"ccx-muted\">You are in offline mode. Create an account on the ChudCord server to chat with other people in real time.</p><button class=\"btn brand\" type=\"button\" data-act=\"online\" style=\"margin-top:8px\">Set Up Online Account</button>");
    }
    h
}

fn settings_profiles(app: &App) -> String {
    let p = &app.state.config["profile"];
    let name = p.get("name").and_then(|v| v.as_str()).unwrap_or("You");
    let username = p.get("username").and_then(|v| v.as_str()).unwrap_or("you");
    let mut h = section_title(
        "Profiles",
        "Your profile card, avatar, banner, badges and decorations.",
    );
    h.push_str(&pf_host(app, "you", &profile_card(app, "you", false)));
    h.push_str("<div class=\"ccx-row\" style=\"margin-top:12px\"><button class=\"btn brand\" type=\"button\" data-act=\"studio\">Open Profile Studio</button><button class=\"btn grey\" type=\"button\" data-act=\"set-tab\" data-id=\"account\">Edit Account Fields</button></div>");
    h.push_str(&format!("<p class=\"ccx-muted\" style=\"margin-top:10px\">Signed in locally as <b>{}</b> (@{}). In the Profile Studio you can upload an avatar and banner, pick badges, decorations, nameplates, name styles, frames and profile effects.</p>", esc(name), esc(username)));
    h
}

fn settings_accessibility(app: &App) -> String {
    let mut h = section_title("Accessibility", "Saturation, motion and link options.");
    let sat = app.state.cfg_num(&["appearance", "saturation"], 100.0) as i64;
    h.push_str(&format!("<div class=\"ccx-field\"><label>Saturation: {sat}%</label><input type=\"range\" min=\"0\" max=\"100\" step=\"5\" value=\"{sat}\" data-change=\"range\" data-path=\"appearance.saturation\" style=\"width:100%\"></div>"));
    h.push_str(&toggle_row(
        app,
        "Reduce Motion",
        "Turns off most animations and transitions.",
        "appearance.reduceMotion",
    ));
    h.push_str(&toggle_row(
        app,
        "Always underline links",
        "Make links stand out more in chat.",
        "appearance.underlineLinks",
    ));
    h.push_str("<p class=\"ccx-muted\" style=\"margin-top:10px;font-size:12px\">Saturation and Reduce Motion also apply to the whole app right away and are saved with your settings.</p>");
    h
}

fn settings_voice(app: &App) -> String {
    let mut h = section_title(
        "Voice & Video",
        "Check your microphone and choose how voice messages work.",
    );
    h.push_str("<div class=\"ccx-row\" style=\"align-items:flex-start;gap:12px\"><div style=\"flex:1\"><div class=\"ccx-field\"><label>Input Device</label><select class=\"ccx-input\"><option>Default</option><option>Microphone (Demo)</option></select></div></div><div style=\"flex:1\"><div class=\"ccx-field\"><label>Output Device</label><select class=\"ccx-input\"><option>Default</option><option>Speakers (Demo)</option></select></div></div></div>");
    h.push_str("<h3 style=\"color:var(--header);font-size:15px;margin:10px 0 4px\">Mic Test</h3><p class=\"ccx-muted\">Check your microphone. This uses your real mic and nothing is recorded or sent anywhere.</p>");
    h.push_str(&format!(
        "<div class=\"ccx-row\" style=\"margin-top:8px\"><button class=\"btn{}\" type=\"button\" data-act=\"mic-test\">{}</button></div><div class=\"mic-meter\"><span id=\"micBar\"></span></div>",
        if app.mic_test { " danger" } else { " brand" },
        if app.mic_test { "Stop Testing" } else { "Let's Check" }
    ));
    h.push_str(&toggle_row(
        app,
        "Echo Cancellation",
        "Demo setting.",
        "voice.echo",
    ));
    h.push_str(&toggle_row(
        app,
        "Noise Suppression",
        "Demo setting.",
        "voice.noise",
    ));
    h.push_str("<p class=\"ccx-muted\" style=\"margin-top:10px\">Voice messages: click the microphone button in the message box to record, then click the blue send arrow. Play, seek and speed controls appear on each voice message.</p>");
    h
}

fn settings_keybinds(app: &App) -> String {
    let _ = app;
    let rows = [
        ("Ctrl + K", "Open the quick switcher"),
        ("Enter", "Send the message"),
        ("Shift + Enter", "New line in the message box"),
        ("Esc", "Close menus, pickers and dialogs"),
        (
            "Right-click",
            "Open context menus for messages, channels and users",
        ),
        (
            "Drag the sidebar edge",
            "Resize the channel list (double-click to reset)",
        ),
        (
            "Select text in the message box",
            "Show the formatting toolbar",
        ),
    ];
    let mut h = section_title(
        "Keybinds",
        "Keyboard shortcuts and mouse actions in ChudCord Classic.",
    );
    h.push_str("<div class=\"ccx-card\" style=\"padding:6px 14px\">");
    for (k, d) in rows {
        h.push_str(&format!("<div class=\"ccx-list-row\" style=\"border-bottom:1px solid var(--border)\"><span class=\"ccx-code\">{}</span><span class=\"ccx-grow ccx-muted\">{}</span></div>", esc(k), esc(d)));
    }
    h.push_str("</div>");
    h
}

fn settings_appearance(app: &App) -> String {
    let mut h = section_title(
        "Appearance",
        "Themes, accent color, font size and message density.",
    );
    let themes = data::value("THEMES");
    let cur = app.state.cfg_str(&["appearance", "theme"]);
    h.push_str("<label class=\"ccx-label\">Theme</label><div class=\"ccx-grid\" style=\"grid-template-columns:repeat(auto-fill,minmax(142px,1fr));margin:8px 0 16px\">");
    if let Some(obj) = themes.as_object() {
        for (k, t) in obj {
            let name = t.get("name").and_then(|v| v.as_str()).unwrap_or(k);
            let accent = t
                .get("accent")
                .and_then(|v| v.as_str())
                .unwrap_or("#5865f2");
            let vars = t.get("vars");
            let chat = vars
                .and_then(|v| v.get("--chat"))
                .and_then(|v| v.as_str())
                .unwrap_or("#313338");
            let side = vars
                .and_then(|v| v.get("--side"))
                .and_then(|v| v.as_str())
                .unwrap_or("#2b2d31");
            let rail = vars
                .and_then(|v| v.get("--rail"))
                .and_then(|v| v.as_str())
                .unwrap_or("#1e1f22");
            let text = vars
                .and_then(|v| v.get("--header"))
                .and_then(|v| v.as_str())
                .unwrap_or("#f2f3f5");
            h.push_str(&format!(
                "<button type=\"button\" class=\"ccx-item-card{}\" data-act=\"set-theme\" data-id=\"{}\" style=\"padding:6px\"><span style=\"display:flex;height:56px;border-radius:6px;overflow:hidden;background:{chat}\"><span style=\"width:22%;background:{rail}\"></span><span style=\"width:30%;background:{side}\"></span><span style=\"flex:1;padding:6px\"><i style=\"display:block;height:6px;width:70%;border-radius:3px;background:{text};margin-bottom:5px\"></i><i style=\"display:block;height:6px;width:50%;border-radius:3px;background:{accent}\"></i></span></span><span class=\"ccx-row\" style=\"padding:2px 4px\"><span class=\"ccx-item-name\" style=\"flex:1\">{}</span>{}</span></button>",
                if cur == *k { " on" } else { "" }, esc(k), esc(name), if cur == *k { "<span class=\"ccx-green\">✓</span>" } else { "" }
            ));
        }
    }
    h.push_str("</div><label class=\"ccx-label\">Accent Color</label><div class=\"ccx-colors\" style=\"margin:8px 0 16px\">");
    let cur_accent = app.state.cfg_str(&["appearance", "accent"]).to_lowercase();
    for a in data::arr("ACCENTS") {
        if let Some(hex) = a.as_str() {
            h.push_str(&format!("<button type=\"button\" class=\"ccx-color{}\" style=\"background:{}\" data-act=\"set-accent\" data-id=\"{}\" data-tip=\"{}\" aria-label=\"{}\"></button>", if cur_accent == hex.to_lowercase() { " on" } else { "" }, esc(hex), esc(hex), esc(hex), esc(hex)));
        }
    }
    h.push_str(&format!("<input type=\"color\" value=\"{}\" data-change=\"color\" data-path=\"appearance.accent\" style=\"width:32px;height:28px;background:none;border:0\"></div>", esc(&cur_accent)));
    h.push_str(&format!(
        "<div class=\"ccx-field\"><label>Font Size: {}px</label><input type=\"range\" min=\"12\" max=\"20\" step=\"1\" value=\"{}\" data-change=\"range\" data-path=\"appearance.fontSize\" style=\"width:100%\"></div>",
        app.state.cfg_num(&["appearance", "fontSize"], 16.0) as i64, app.state.cfg_num(&["appearance", "fontSize"], 16.0) as i64
    ));
    h.push_str(&format!(
        "<div class=\"ccx-field\"><label>Saturation: {}%</label><input type=\"range\" min=\"0\" max=\"100\" step=\"5\" value=\"{}\" data-change=\"range\" data-path=\"appearance.saturation\" style=\"width:100%\"></div>",
        app.state.cfg_num(&["appearance", "saturation"], 100.0) as i64, app.state.cfg_num(&["appearance", "saturation"], 100.0) as i64
    ));
    let density = app.state.cfg_str(&["appearance", "density"]);
    h.push_str(&format!(
        "<div class=\"ccx-field\"><label>Message Display</label><div class=\"ccx-row\"><button class=\"ccx-chip{}\" type=\"button\" data-act=\"set-density\" data-id=\"cozy\">Cozy</button><button class=\"ccx-chip{}\" type=\"button\" data-act=\"set-density\" data-id=\"compact\">Compact</button></div></div>",
        if density != "compact" { " on" } else { "" }, if density == "compact" { " on" } else { "" }
    ));
    let gap = app.state.cfg_num(&["appearance", "groupGap"], 16.0) as i64;
    h.push_str(&format!("<div class=\"ccx-field\"><label>Space Between Message Groups: {gap}px</label><div class=\"ccx-row\">"));
    for v in [0, 4, 8, 16, 24] {
        h.push_str(&format!("<button class=\"ccx-chip{}\" type=\"button\" data-act=\"set-gap\" data-id=\"{v}\">{v}px</button>", if gap == v { " on" } else { "" }));
    }
    h.push_str("</div></div>");
    h.push_str(&toggle_row(
        app,
        "Reduce Motion",
        "Use fewer transitions and animations.",
        "appearance.reduceMotion",
    ));
    h.push_str(&toggle_row(
        app,
        "Underline Links",
        "Always show an underline on links.",
        "appearance.underlineLinks",
    ));
    h.push_str(&toggle_row(
        app,
        "Role Colors",
        "Show role colors on names in the member list.",
        "appearance.roleColors",
    ));
    h
}

fn settings_chat(app: &App) -> String {
    let mut h = section_title("Chat", "Message rendering and display options.");
    h.push_str(&toggle_row(
        app,
        "Link Previews",
        "Show embed cards for links you send or see.",
        "chat.embeds",
    ));
    h.push_str(&toggle_row(
        app,
        "Reactions",
        "Show reactions and the add-reaction button under messages.",
        "chat.reactions",
    ));
    h.push_str(&toggle_row(
        app,
        "Emoticons",
        "Turn text faces like :) into emoji.",
        "chat.emoticons",
    ));
    h.push_str(&toggle_row(
        app,
        "Jumbo Emoji",
        "Show a message with only a few emoji in a bigger size.",
        "chat.jumbo",
    ));
    h.push_str(&toggle_row(
        app,
        "24-Hour Time",
        "Use a 24-hour clock for message timestamps.",
        "chat.hour24",
    ));
    let spoilers = app.state.cfg_str(&["chat", "spoilers"]);
    h.push_str(&format!(
        "<div class=\"ccx-field\"><label>Show spoiler content</label><div class=\"ccx-row\"><button class=\"ccx-chip{}\" type=\"button\" data-act=\"set-spoilers\" data-id=\"click\">On click</button><button class=\"ccx-chip{}\" type=\"button\" data-act=\"set-spoilers\" data-id=\"always\">Always</button></div></div>",
        if spoilers != "always" { " on" } else { "" }, if spoilers == "always" { " on" } else { "" }
    ));
    h.push_str(&toggle_row(
        app,
        "Developer Mode",
        "Show extra IDs in menus.",
        "advanced.devMode",
    ));
    h
}

fn settings_notif(app: &App) -> String {
    let mut h = section_title(
        "Notifications",
        "Control sounds, desktop alerts and the title badge.",
    );
    h.push_str(&toggle_row(
        app,
        "Notification Sounds",
        "Play a synthesized sound when a message arrives or you are mentioned.",
        "notif.sounds",
    ));
    h.push_str(&toggle_row(
        app,
        "Desktop Notifications",
        "Ask the browser to show a notification when a mention arrives.",
        "notif.desktop",
    ));
    h.push_str(&toggle_row(
        app,
        "Title Badge",
        "Show unread and pending counts in the page title.",
        "notif.titleBadge",
    ));
    h.push_str("<div class=\"ccx-divider\"></div><button class=\"btn grey\" type=\"button\" data-act=\"test-sound\">Play Test Sound</button>");
    h
}

fn settings_plugins(app: &App) -> String {
    let mut h = section_title(
        "Plugins",
        "Small client tweaks. Plugins run inside the Rust/WASM app.",
    );
    for p in data::arr("PLUGINS") {
        let id = p.get("id").and_then(|v| v.as_str()).unwrap_or("");
        let name = p.get("name").and_then(|v| v.as_str()).unwrap_or(id);
        let icon = p.get("icon").and_then(|v| v.as_str()).unwrap_or("🧩");
        let desc = p.get("desc").and_then(|v| v.as_str()).unwrap_or("");
        let on = app.state.plugin_on(id);
        h.push_str(&format!(
            "<div class=\"ccx-switch-row\"><div class=\"ccx-row\" style=\"align-items:flex-start;gap:10px\"><span style=\"font-size:20px\">{}</span><div><b style=\"color:var(--header);font-size:14px\">{}</b><div class=\"ccx-muted\">{}</div></div></div>{}</div>",
            icon, esc(name), esc(desc), switcher(on, "toggle-plugin", &format!("data-id=\"{}\"", esc(id)))
        ));
    }
    h.push_str("<div class=\"ccx-divider\"></div><div class=\"ccx-field\"><label>TextReplace Rules (one per line: find =&gt; replace)</label>");
    let rules = app.state.cfg_str(&["plugins", "textReplaceRules"]);
    h.push_str(&format!("<textarea class=\"ccx-input\" style=\"min-height:110px\" data-change=\"textarea\" data-path=\"plugins.textReplaceRules\">{}</textarea></div>", esc(&rules)));
    h.push_str("<p class=\"ccx-muted\">Example: <code>brb =&gt; be right back</code>. Applied to messages you send when TextReplace is on.</p>");
    h
}

fn settings_quickcss(app: &App) -> String {
    let css = app.state.cfg_str(&["quickCss"]);
    format!(
        "{}<div class=\"ccx-field\"><label>Custom CSS (max 20000 characters)</label><textarea class=\"ccx-input\" id=\"quickCssInput\" style=\"min-height:260px;font-family:ui-monospace,monospace;font-size:13px\" maxlength=\"20000\" spellcheck=\"false\">{}</textarea></div><div class=\"ccx-row\"><button class=\"btn brand\" type=\"button\" data-act=\"apply-quickcss\">Apply CSS</button><button class=\"btn grey\" type=\"button\" data-act=\"clear-quickcss\">Clear</button></div><p class=\"ccx-muted\" style=\"margin-top:10px\">Selectors target the Classic page. Example: <code>.ccx-composer {{ border-color: #eb459e; }}</code></p>",
        section_title("QuickCSS", "Add your own CSS to the Classic app. It is saved in your local settings."),
        esc(&css)
    )
}

fn settings_backup(app: &App) -> String {
    let size = serde_json::to_string(&app.state)
        .map(|s| s.len())
        .unwrap_or(0);
    format!(
        "{}<div class=\"ccx-stack\"><div class=\"ccx-card\"><b style=\"color:var(--header)\">Export your data</b><span class=\"ccx-muted\">Settings, servers, messages, friends, DMs and profile ({}) as a JSON file.</span><div><button class=\"btn brand\" type=\"button\" data-act=\"backup-export\">{} Export Backup</button></div></div>\
         <div class=\"ccx-card\"><b style=\"color:var(--header)\">Import a backup</b><span class=\"ccx-muted\">Load a previously exported ChudCord Classic backup. This replaces your current data.</span><div><button class=\"btn grey\" type=\"button\" data-act=\"backup-import\">{} Import Backup</button></div></div>\
         <div class=\"ccx-card\"><b style=\"color:var(--header)\">Reset settings</b><span class=\"ccx-muted\">Restore the default appearance, chat and plugin settings. Servers and messages stay.</span><div><button class=\"btn danger\" type=\"button\" data-act=\"reset-settings\">Reset Settings</button></div></div></div>",
        section_title("Backup & Restore", "Move your local Classic data between browsers."),
        fmt_kb(size),
        "📤",
        "📥"
    )
}

fn settings_gifts(app: &App) -> String {
    let st = studio_data(app);
    let sent = st.get("giftingSent").and_then(|v| v.as_u64()).unwrap_or(0);
    let tiers: [(&str, u64, &str, &str); 6] = [
        ("Patron", 1, "1x", "💜"),
        ("Champion", 2, "2x", "💗"),
        ("Luminary", 5, "5x", "🌟"),
        ("Icon", 10, "10x", "🏅"),
        ("Hero", 20, "20x", "🦸"),
        ("Legend", 50, "50x", "👑"),
    ];
    let tier_html: String = tiers
        .iter()
        .map(|(n, need, x, e)| {
            format!(
                r#"<div class="vs-gb-tier" style="{}"><span class="emoji">{e}</span><b>{n}</b><small>{x} Gifted</small></div>"#,
                if sent >= *need { "border-color:var(--accent)" } else { "" },
                e = e,
                n = n,
                x = x
            )
        })
        .collect();
    let gifts = st
        .get("gifts")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let list = if gifts.is_empty() {
        r#"<p class="hint">There are no gifts yet. Send one with the button above.</p>"#.to_string()
    } else {
        let rows: String = gifts.iter().rev().map(gift_row).collect();
        format!(
            r#"<div class="ccx-stack" style="max-width:680px">{}</div>"#,
            rows
        )
    };
    format!(
        r#"{}<div class="vs-redeem"><input class="ccx-input" id="giftCode" placeholder="Redeem Code" aria-label="Gift code" autocomplete="off"><button class="btn brand" type="button" data-act="redeem-code">Redeem</button></div><div class="vs-gift-badge"><div class="vs-gb-head"><span class="vs-gb-ic">🎁</span><div><b>The Gifting Badge</b><p>Gifting is a way to show your friends how much you care! Gift Nitro to a friend to level up your badge.</p></div></div><div class="vs-gb-tiers">{tier_html}</div><div class="vs-gb-foot"><span>You have sent <b>{sent}</b> gift{plural}.</span><button class="btn brand sm vs-gift-send" type="button" data-act="nitro-gift">Send a Gift</button></div></div><h3 class="vs-h2">Gifts I Purchased</h3>{list}"#,
        section_title(
            "Gift Inventory",
            "Gifts you sent to friends and your Gifting Badge."
        ),
        tier_html = tier_html,
        sent = sent,
        plural = if sent == 1 { "" } else { "s" },
        list = list,
    )
}

fn fmt_kb(n: usize) -> String {
    if n < 1024 {
        format!("{n} B")
    } else {
        format!("{:.1} KB", n as f64 / 1024.0)
    }
}

fn settings_about(_app: &App) -> String {
    let version = data::value("APP_VERSION")
        .as_str()
        .unwrap_or("2.8")
        .to_string();
    let news = data::storage_get("chudcord-news-seen-v1").unwrap_or_default();
    format!(
        "{}<div class=\"ccx-card\"><div class=\"ccx-row\"><b style=\"color:var(--header);font-size:18px\">ChudCord Classic {}</b><span class=\"ccx-pill\">Rust → WebAssembly</span></div><span class=\"ccx-muted\">The old ChudCord Web feature set, rebuilt in Rust and compiled to WebAssembly. Offline mode stores data in this browser. Online mode uses the bundled Node chat server.</span></div>\
         <div class=\"ccx-stack\" style=\"margin-top:12px\"><button class=\"btn brand\" type=\"button\" data-act=\"news\">Open What's New</button><a class=\"btn grey\" href=\"./\" style=\"text-align:center;text-decoration:none\">Open the New ChudCord Client (Discord token)</a><button class=\"btn grey\" type=\"button\" data-act=\"toast\" data-msg=\"Last seen version: {}\" data-icon=\"book\">News read marker</button></div>",
        section_title("About", "Version information and credits."),
        esc(&version),
        if news.is_empty() { "not set".to_string() } else { esc(&news) }
    )
}

// ============================================================================
// Shop
// ============================================================================

struct ShopItem {
    id: String,
    name: String,
    itype: &'static str,
}

fn collect_shop(kind: &str) -> Vec<ShopItem> {
    let (list_name, itype) = match kind {
        "deco" => ("DECORATIONS", "deco"),
        "nameplate" => ("NAMEPLATES", "nameplate"),
        "frame" => ("FRAMES", "frame"),
        _ => ("PROFILE_EFFECTS", "profileEffect"),
    };
    data::arr(list_name)
        .into_iter()
        .filter_map(|x| {
            let id = x.get(0)?.as_str()?.to_string();
            let name = x.get(1)?.as_str()?.to_string();
            if id == "none" {
                None
            } else {
                Some(ShopItem { id, name, itype })
            }
        })
        .collect()
}

fn equipped_id(app: &App, itype: &str) -> String {
    let key = match itype {
        "deco" => "decoration",
        other => other,
    };
    app.state.cfg_str(&["profile", key])
}

fn cosmetic_art(itype: &str, id: &str) -> String {
    match itype {
        "deco" => {
            if let Some(a) = data::map_entry("DECO_ASSETS", id) {
                let src = a.get("src").and_then(|v| v.as_str()).unwrap_or("");
                let fit = a.get("fit").and_then(|v| v.as_f64()).unwrap_or(1.7);
                return format!("<span class=\"ccx-art deco-art\" style=\"background:transparent\"><img class=\"deco-img\" style=\"--ds:{};width:78px;height:78px\" src=\"{}\" alt=\"\"></span>", fit, esc(src));
            }
            let emo = data::arr("DECORATIONS")
                .into_iter()
                .find(|x| x.get(0).and_then(|v| v.as_str()) == Some(id))
                .and_then(|x| x.get(2).and_then(|v| v.as_str()).map(String::from))
                .unwrap_or_default();
            format!("<span class=\"ccx-art\" style=\"background:transparent\"><span class=\"emoji\" style=\"font-size:44px\">{}</span></span>", emo)
        }
        "nameplate" => {
            if let Some(a) = data::map_entry("NAMEPLATE_ASSETS", id) {
                if let Some(img) = a
                    .get("poster")
                    .and_then(|v| v.as_str())
                    .or_else(|| a.get("img").and_then(|v| v.as_str()))
                {
                    return format!("<span class=\"ccx-art np-art\"><img src=\"{}\" alt=\"\" loading=\"lazy\"></span>", esc(img));
                }
            }
            format!("<span class=\"ccx-art np-art\" style=\"background:linear-gradient(135deg,#1e1b4b,#0f172a)\"><b>{}</b></span>", esc(&cosmetic_name(itype, id)))
        }
        "frame" => {
            if let Some(a) = data::map_entry("FRAME_ASSETS", id) {
                let part = |cls: &str, key: &str| -> String {
                    a.get(key).and_then(|v| v.as_str()).filter(|s| !s.is_empty()).map(|s| format!("<img class=\"fd-{cls}\" src=\"{}\" alt=\"\" draggable=\"false\" loading=\"lazy\">", esc(s))).unwrap_or_default()
                };
                let mid = part("mid", "mid");
                let top = part("top", "top");
                let bottom = part("bottom", "bottom");
                if !top.is_empty() || !mid.is_empty() || !bottom.is_empty() {
                    return format!("<span class=\"ccx-art frame-tile\"><span class=\"frame-demo frame frame-{}\"><span class=\"frame-demo-clip\">{}{}{}</span></span></span>", esc(id), mid, top, bottom);
                }
            }
            format!("<span class=\"ccx-art\" style=\"background:linear-gradient(135deg,#334155,#0f172a);color:#fff\"><b>{}</b></span>", esc(&cosmetic_name(itype, id)))
        }
        _ => {
            if let Some(a) = data::map_entry("PROFILE_EFFECT_ASSETS", id) {
                let poster = a.get("poster").and_then(|v| v.as_str()).unwrap_or("");
                if !poster.is_empty() {
                    return format!("<span class=\"ccx-art pfx-art\"><span class=\"pfx-demo\"><video class=\"pfx-video\" poster=\"{}\" data-pfx=\"{}\" muted loop playsinline preload=\"none\"></video></span></span>", esc(poster), esc(id));
                }
            }
            "<span class=\"ccx-art\" style=\"font-size:36px\">✨</span>".to_string()
        }
    }
}

fn cosmetic_name(itype: &str, id: &str) -> String {
    let list_name = match itype {
        "deco" => "DECORATIONS",
        "nameplate" => "NAMEPLATES",
        "frame" => "FRAMES",
        _ => "PROFILE_EFFECTS",
    };
    data::arr(list_name)
        .into_iter()
        .find(|x| x.get(0).and_then(|v| v.as_str()) == Some(id))
        .and_then(|x| x.get(1).and_then(|v| v.as_str()).map(String::from))
        .unwrap_or_else(|| id.to_string())
}

pub fn shop_html(app: &App) -> String {
    let tabs_def = [
        ("featured", "Featured"),
        ("browse", "Browse"),
        ("orbs", "Orbs Shop"),
        ("games", "Game Shops"),
    ];
    let tabs: String = tabs_def.iter().map(|(k, label)| format!(
        r#"<button class="shop-tab{on}" type="button" data-act="shop-tab" data-id="{k}">{label}</button>"#,
        on = if app.shop_tab == *k { " on" } else { "" },
        k = k,
        label = label
    )).collect();
    let wish = shop_wishlist(app).len();
    let pending_in = app
        .state
        .pending
        .iter()
        .filter(|p| p.get("dir").and_then(|v| v.as_str()) == Some("in"))
        .count();
    let body = match app.shop_tab.as_str() {
        "browse" => shop_browse(app),
        "orbs" => shop_orbs(app),
        "games" => shop_games(app),
        "wishlist" => shop_wishlist_html(app),
        _ => shop_featured(app),
    };
    format!(
        r#"<div class="shop-view" data-act="noop">
           <div class="shop-tb"><div class="stb-title">{gift}<span>Shop</span></div><div class="stb-right"><button class="shop-tb-btn" type="button" data-act="inbox" aria-label="Inbox" data-tip="Inbox">{inbox}</button><button class="shop-tb-btn" type="button" data-act="help" aria-label="Help" data-tip="Help">{help}</button><button class="shop-tb-btn" type="button" data-act="close-layer" aria-label="Close Shop" data-tip="Close">{x}</button></div></div>
           <div class="shop-shell">
             <aside class="shop-side" aria-label="Shop menu">
               <button class="shop-side-btn" type="button" data-act="home">{friends}<span style="flex:1">Friends</span></button>
               <button class="shop-side-btn" type="button" data-act="inbox">{mail}<span style="flex:1">Message Requests</span>{pend}</button>
               <button class="shop-side-btn" type="button" data-act="nitro">{rocket}<span style="flex:1">Nitro Home</span></button>
               <button class="shop-side-btn on" type="button" data-act="shop">{gift}<span style="flex:1">Shop</span></button>
               <button class="shop-side-btn" type="button" data-act="quests">{star}<span style="flex:1">Quests</span></button>
             </aside>
             <div class="shop-main">
               <header class="shop-tabs"><button class="shop-home" type="button" data-act="home" aria-label="Home" data-tip="Home">{home}</button>{tabs}<span class="grow"></span><label class="shop-search">{search}<input id="shopSearch" type="text" placeholder="Search the Shop" value="{q}" aria-label="Search the Shop" spellcheck="false" autocomplete="off"></label><button class="shop-heart{won}" type="button" data-act="shop-tab" data-id="wishlist" aria-label="Wishlist" data-tip="Wishlist">{heart}{wishn}</button><div class="shop-orbs" data-tip="Orbs" aria-label="Orbs: {orbs}">{orb}<span>{orbs}</span></div></header>
               <div class="shop-body"><div class="shop-scroll" id="shopScroll">{body}</div></div>
             </div>
           </div>
         </div>"#,
        gift = data::icon_w("gift", 16),
        inbox = data::icon_w("inbox", 18),
        help = data::icon_w("help", 18),
        x = data::icon_w("x", 18),
        friends = data::icon_w("friends", 20),
        mail = data::icon_w("mail", 20),
        rocket = data::icon_w("rocket", 20),
        star = data::icon_w("star", 20),
        pend = if pending_in > 0 {
            format!(r#"<span class="badge">{pending_in}</span>"#)
        } else {
            String::new()
        },
        tabs = tabs,
        won = if app.shop_tab == "wishlist" {
            " on"
        } else {
            ""
        },
        heart = data::icon_w("heart", 20),
        wishn = if wish > 0 {
            format!(r#"<span class="shop-heart-n">{wish}</span>"#)
        } else {
            String::new()
        },
        home = data::icon_w("friends", 18),
        search = data::icon_w("search", 18),
        q = esc(&app.shop_query),
        body = body,
        orb = orb_svg(),
        orbs = fmt_num(quest_orbs(app)),
    )
}

fn shop_wishlist(app: &App) -> Vec<String> {
    app.state
        .extra
        .get("wishlist")
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|x| x.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default()
}

fn shop_card(app: &App, itype: &str, id: &str, name: &str) -> String {
    let eq = equipped_id(app, itype) == id;
    let wish = shop_wishlist(app)
        .iter()
        .any(|w| w == &format!("{itype}:{id}"));
    format!(
        "<div class=\"ccx-card{} {}\" style=\"padding:8px\">{artist}<div class=\"ccx-row\"><b class=\"ccx-item-name\" style=\"flex:1\">{name}</b><button class=\"ico-btn\" type=\"button\" data-act=\"shop-wish\" data-type=\"{itype}\" data-id=\"{id}\" data-tip=\"Wishlist\" aria-label=\"Wishlist\" style=\"color:{wish_col}\">{star}</button></div><div class=\"ccx-row\"><button class=\"btn {btn} sm\" type=\"button\" data-act=\"equip-cosmetic\" data-type=\"{itype}\" data-id=\"{id}\">{label}</button><span class=\"ccx-muted\" style=\"font-size:11px\">Free in demo</span></div></div>",
        if eq { " on" } else { "" }, "",
        artist = cosmetic_art(itype, id),
        name = esc(name), itype = itype, id = esc(id),
        wish_col = if wish { "#f0b232" } else { "var(--muted)" },
        star = if wish { "★" } else { "☆" },
        btn = if eq { "grey" } else { "brand" },
        label = if eq { "Equipped" } else { "Equip" },
    )
}

fn shop_featured(app: &App) -> String {
    let mut h = "<div class=\"ccx-card\" style=\"background:linear-gradient(120deg,#5865f2,#eb459e);color:#fff;padding:24px;margin-bottom:18px\"><span class=\"ccx-pill\" style=\"background:rgba(255,255,255,.2);color:#fff;align-self:flex-start\">NEW IN THE SHOP</span><h1 style=\"font-size:26px;margin:6px 0\">Make your profile yours</h1><p style=\"opacity:.9;max-width:520px\">Decorations, nameplates, frames and profile effects from the full catalog. Everything is free in this demo.</p><div class=\"ccx-row\"><button class=\"btn\" style=\"background:#fff;color:#111\" type=\"button\" data-act=\"shop-tab\" data-id=\"browse\">Browse the collection</button><button class=\"btn\" style=\"background:rgba(0,0,0,.25);color:#fff\" type=\"button\" data-act=\"shop-tab\" data-id=\"orbs\">Orbs Shop</button></div></div>".to_string();
    let counts = [
        ("deco", collect_shop("deco").len()),
        ("nameplate", collect_shop("nameplate").len()),
        ("frame", collect_shop("frame").len()),
        ("profileEffect", collect_shop("profileEffect").len()),
    ];
    h.push_str("<div class=\"ccx-row\" style=\"margin-bottom:16px\">");
    for (t, n) in counts {
        h.push_str(&format!(
            "<span class=\"ccx-pill\">{}: {} items</span>",
            t, n
        ));
    }
    h.push_str(&format!("<span class=\"ccx-grow\"></span><span class=\"ccx-muted\">{} items in the full catalog</span></div>", counts.iter().map(|(_, n)| n).sum::<usize>()));
    for (label, itype, seed) in [
        ("Decorations", "deco", 3),
        ("Nameplates", "nameplate", 0),
        ("Frames", "frame", 0),
        ("Profile Effects", "profileEffect", 0),
    ] {
        let items = collect_shop(itype);
        let picked: Vec<&ShopItem> = if itype == "deco" {
            let prefs = [
                "img_angel",
                "img_aurora",
                "img_autumn_crown",
                "img_cherry_blossom",
                "img_crystal",
            ];
            let mut v: Vec<&ShopItem> = items
                .iter()
                .filter(|i| prefs.contains(&i.id.as_str()))
                .collect();
            if v.is_empty() {
                v = items.iter().take(6).collect();
            }
            v
        } else {
            items.iter().take(seed.max(6)).collect()
        };
        let cards: String = picked
            .iter()
            .map(|it| shop_card(app, it.itype, &it.id, &it.name))
            .collect();
        h.push_str(&format!("<div class=\"ccx-row\" style=\"margin:14px 0 8px\"><h2 style=\"font-size:17px;color:var(--header);margin:0;flex:1\">{label}</h2><button class=\"btn link sm\" type=\"button\" data-act=\"shop-type\" data-id=\"{itype}\">See all →</button></div><div class=\"ccx-grid\">{cards}</div>"));
    }
    h
}

fn shop_browse(app: &App) -> String {
    let types = [
        ("", "All"),
        ("deco", "Decorations"),
        ("nameplate", "Nameplates"),
        ("frame", "Frames"),
        ("profileEffect", "Profile Effects"),
    ];
    let mut h = String::from("<div class=\"ccx-row\" style=\"margin-bottom:10px\"><h1 style=\"font-size:22px;color:var(--header);flex:1\">Browse the Shop</h1></div><div class=\"ccx-row\" style=\"margin-bottom:12px\">");
    for (k, label) in types {
        h.push_str(&format!("<button class=\"ccx-chip{}\" type=\"button\" data-act=\"shop-type\" data-id=\"{}\">{}</button>", if app.shop_type == k { " on" } else { "" }, k, label));
    }
    h.push_str("</div>");
    let ql = app.shop_query.to_lowercase();
    let mut all: Vec<ShopItem> = Vec::new();
    for k in ["deco", "nameplate", "frame", "profileEffect"] {
        if app.shop_type.is_empty() || app.shop_type == k {
            for it in collect_shop(k) {
                if !ql.is_empty()
                    && !it.name.to_lowercase().contains(&ql)
                    && !it.id.to_lowercase().contains(&ql)
                {
                    continue;
                }
                all.push(it);
            }
        }
    }
    let per = 12usize;
    let pages = all.len().div_ceil(per);
    let page = app.shop_page.min(pages.saturating_sub(1));
    h.push_str(&format!(
        "<div class=\"ccx-muted\" style=\"margin-bottom:8px\">{} items{}</div>",
        all.len(),
        if pages > 1 {
            format!(" · page {}/{}", page + 1, pages)
        } else {
            String::new()
        }
    ));
    h.push_str("<div class=\"ccx-grid\">");
    for it in all.iter().skip(page * per).take(per) {
        h.push_str(&shop_card(app, it.itype, &it.id, &it.name));
    }
    h.push_str("</div>");
    if pages > 1 {
        h.push_str(&format!("<div class=\"ccx-pager\"><button class=\"btn grey sm\" type=\"button\" data-act=\"shop-page\" data-id=\"{}\" {}>← Previous</button><span class=\"ccx-muted\">{}/{}</span><button class=\"btn grey sm\" type=\"button\" data-act=\"shop-page\" data-id=\"{}\" {}>Next →</button></div>", page.saturating_sub(1), if page == 0 { "disabled" } else { "" }, page + 1, pages, page + 1, if page + 1 >= pages { "disabled" } else { "" }));
    }
    h
}

fn shop_orbs(app: &App) -> String {
    let orbs = quest_orbs(app);
    let packs = [
        ("Starter Pack", "150 Orbs", "🔮", 150),
        ("Cozy Pack", "500 Orbs", "🌙", 500),
        ("Galaxy Pack", "1,200 Orbs", "🌌", 1200),
        ("Crab Bundle", "2,500 Orbs", "🦀", 2500),
    ];
    let mut h = format!("<h1 style=\"font-size:22px;color:var(--header);margin-bottom:6px\">Orbs Shop</h1><p class=\"ccx-muted\" style=\"margin-bottom:14px\">You have <b class=\"ccx-pink\">{} Orbs</b>. Orbs are earned in Quests. Everything in the Shop is free in this demo.</p><div class=\"ccx-grid\">", orbs);
    for (name, amt, em, _n) in packs {
        h.push_str(&format!("<div class=\"ccx-card\" style=\"align-items:center;text-align:center;padding:18px\"><span style=\"font-size:44px\">{em}</span><b style=\"color:var(--header)\">{name}</b><span class=\"ccx-muted\">{amt} · Demo only</span><button class=\"btn grey sm\" type=\"button\" data-act=\"toast\" data-msg=\"Orbs packs are not for sale. Everything is free in this demo!\" data-icon=\"🔮\">View Pack</button></div>"));
    }
    h.push_str("</div><div class=\"ccx-row\" style=\"margin-top:16px\"><button class=\"btn brand\" type=\"button\" data-act=\"quests\">Earn Orbs in Quests</button></div>");
    h
}

fn shop_games(app: &App) -> String {
    let games = [
        ("⛏️", "Minecraft", "Blocks, builds and friends"),
        ("🎯", "Valorant", "Tactical shooter bundle"),
        ("🦖", "ARK", "Survival pack"),
        ("🏙️", "Zenless Zone Zero", "New Eridu style collab"),
        ("🧱", "Roblox", "Creator bundle"),
        ("🐸", "Celeste", "Strawberry pack"),
    ];
    let mut h = String::from("<h1 style=\"font-size:22px;color:var(--header);margin-bottom:6px\">Game Shops</h1><p class=\"ccx-muted\" style=\"margin-bottom:14px\">Promotions from games. Demo only — items equip for free in the Browse tab.</p><div class=\"ccx-grid\">");
    for (em, name, desc) in games {
        h.push_str(&format!("<div class=\"ccx-card\" style=\"align-items:center;text-align:center;padding:18px\"><span style=\"font-size:40px\">{em}</span><b style=\"color:var(--header)\">{name}</b><span class=\"ccx-muted\">{desc}</span><button class=\"btn brand sm\" type=\"button\" data-act=\"shop-game\" data-id=\"{}\">Open Shop</button></div>", esc(name)));
    }
    h.push_str("</div>");
    let _ = app;
    h
}

fn shop_wishlist_html(app: &App) -> String {
    let wish = shop_wishlist(app);
    let mut h = String::from("<h1 style=\"font-size:22px;color:var(--header);margin-bottom:6px\">Wishlist</h1><p class=\"ccx-muted\" style=\"margin-bottom:14px\">Items you saved with ☆. Click Equip to use one.</p>");
    if wish.is_empty() {
        h.push_str("<div class=\"ccx-empty\"><span class=\"emoji\">☆</span><b>Your wishlist is empty</b><span class=\"ccx-muted\">Tap the star on any Shop item to save it here.</span></div>");
        return h;
    }
    h.push_str("<div class=\"ccx-grid\">");
    for w in wish {
        if let Some((itype, id)) = w.split_once(':') {
            h.push_str(&shop_card(app, itype, id, &cosmetic_name(itype, id)));
        }
    }
    h.push_str("</div>");
    h
}

// ============================================================================
// Profile Studio
// ============================================================================

// ---- Profile Studio: helpers ----

const STUDIO_NAME_COLORS: &[&str] = &[
    "#ffffff", "#3ba55d", "#3b82f6", "#8b5cf6", "#eb459e", "#ed4245", "#f0b232", "#f0743e",
];
pub const STUDIO_COLOR_PALETTE: &[&str] = &[
    "#3b82f6", "#23a55a", "#f0b232", "#eb459e", "#ed4245", "#8b5cf6", "#f0743e", "#17a2b8",
    "#a3e635", "#6b7280",
];
pub const STUDIO_THEME_PRESETS: &[(&str, &str, &str)] = &[
    ("Indigo Bloom", "#1e3a8a", "#be185d"),
    ("Violet Dusk", "#312e81", "#7c3aed"),
    ("Ocean Tide", "#0f766e", "#0ea5e9"),
    ("Forest Lime", "#166534", "#84cc16"),
    ("Ember Sunset", "#7f1d1d", "#f59e0b"),
    ("Rose Quartz", "#831843", "#f472b6"),
    ("Midnight Slate", "#1e293b", "#475569"),
    ("Royal Fuchsia", "#4c1d95", "#db2777"),
    ("Emerald Mint", "#064e3b", "#10b981"),
];
pub const STUDIO_GAME_LIST: &[(&str, &str, &str)] = &[
    ("Rainbow Six Siege", "🎯", "#3a3f4a"),
    ("Garry's Mod", "🔧", "#2e4a6b"),
    ("RetroArch", "👾", "#3d2e5c"),
    ("Roblox", "🧱", "#b23a3a"),
    ("Valorant", "🔫", "#c0392b"),
    ("Minecraft", "⛏️", "#3a7d44"),
    ("Rust", "🛠️", "#8b3a1a"),
    ("Baldur's Gate 3", "🎲", "#5a3a1a"),
    ("Zenless Zone Zero", "🌀", "#2b2d42"),
    ("ARC Raiders", "🛰️", "#2c3e50"),
    ("Hollow Knight", "🪲", "#1f3b4d"),
    ("Celeste", "🍓", "#7a2e4a"),
    ("Fortnite", "🏆", "#2b4c8c"),
    ("Grand Theft Auto V", "🚗", "#2f5d3a"),
    ("VRChat", "🥽", "#3b3f7a"),
    ("Counter-Strike 2", "💣", "#8a6d3b"),
];
const STUDIO_WISH_ART: &[(&str, &str, &str)] = &[
    ("🎁", "#5b3a8e", "#2a163f"),
    ("🌙", "#3b2f6e", "#1c1838"),
    ("🏮", "#7a5a1a", "#3a2f1a"),
    ("👾", "#1d4b8a", "#10203a"),
    ("🪽", "#3a6a8a", "#1a2c3f"),
    ("🌸", "#a8467d", "#4a2439"),
    ("🔮", "#2a7a8a", "#12303a"),
    ("🔥", "#b4531a", "#4a2a1a"),
];

fn pfield(app: &App, key: &str, default: &str) -> String {
    app.state.config["profile"]
        .get(key)
        .and_then(|v| v.as_str())
        .unwrap_or(default)
        .to_string()
}

fn banner_bg(banner: &str, img: &str) -> String {
    if img.starts_with("data:image/") {
        format!(
            "background-image:url({});background-size:cover;background-position:center;",
            esc(img)
        )
    } else {
        format!("background:{};", esc(banner))
    }
}

fn game_meta(name: &str) -> (&'static str, &'static str) {
    for (n, e, c) in STUDIO_GAME_LIST {
        if n.eq_ignore_ascii_case(name) {
            return (e, c);
        }
    }
    ("🎮", "#3b4a6b")
}

fn st_gtile(name: &str) -> String {
    let (e, c) = game_meta(name);
    format!(
        r#"<span class="st-gtile" style="--gc:{}" title="{}"><span class="emoji">{}</span></span>"#,
        esc(c),
        esc(name),
        e
    )
}

fn st_dtile(id: &str, size: u32) -> String {
    if let Some(a) = data::map_entry("DECO_ASSETS", id) {
        let src = a.get("src").and_then(|v| v.as_str()).unwrap_or("");
        let fit = a.get("fit").and_then(|v| v.as_f64()).unwrap_or(1.7);
        if !src.is_empty() {
            return format!(
                r#"<span class="st-dtile"><img class="deco-img" style="--ds:{fit}" src="{}" alt="" draggable="false"><span class="avatar" style="--s:{size}px;--av:#5865f2"><span class="face">P</span></span></span>"#,
                esc(src)
            );
        }
    }
    let em = data::arr("DECORATIONS")
        .into_iter()
        .find(|x| x.get(0).and_then(|v| v.as_str()) == Some(id))
        .and_then(|x| x.get(2).and_then(|v| v.as_str()).map(String::from))
        .unwrap_or_default();
    format!(
        r#"<span class="st-dtile"><span class="avatar" style="--s:{size}px;--av:#5865f2"><span class="face">P</span></span>{}</span>"#,
        if em.is_empty() {
            String::new()
        } else {
            format!(
                r#"<span class="deco deco-{}"><i class="emoji">{}</i></span>"#,
                esc(id),
                em
            )
        }
    )
}

fn st_np_parts(id: &str) -> (String, String) {
    if let Some(a) = data::map_entry("NAMEPLATE_ASSETS", id) {
        if let Some(img) = a.get("img").and_then(|v| v.as_str()) {
            return (
                format!(" np np-anim np-{}", esc(id)),
                format!(
                    r#"<img class="np-img" src="{}" alt="" aria-hidden="true">"#,
                    esc(img)
                ),
            );
        }
        let src = a.get("src").and_then(|v| v.as_str()).unwrap_or("");
        if !src.is_empty() {
            return (
                format!(" np np-anim np-{}", esc(id)),
                format!(
                    r#"<video class="np-video" src="{}" autoplay loop muted playsinline aria-hidden="true"></video>"#,
                    esc(src)
                ),
            );
        }
    }
    (format!(" np np-{}", esc(id)), String::new())
}

fn st_np_demo(id: &str, label: &str) -> String {
    let (cls, video) = st_np_parts(id);
    if video.is_empty() {
        format!(
            r#"<span class="np-demo{}"><span>{}</span></span>"#,
            cls,
            esc(label)
        )
    } else {
        format!(
            r#"<span class="np-demo{}">{}<span>{}</span></span>"#,
            cls,
            video,
            esc(label)
        )
    }
}

fn st_ns_html(app: &App) -> String {
    let (cls, style) = name_style(app, "you");
    let name = app
        .get_user("you")
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("You")
        .to_string();
    format!(
        r#"<span class="{}" style="{}">{}</span>"#,
        cls.trim(),
        style,
        esc(&name)
    )
}

/// Profile card for the Studio center and picker previews: no live actions or tab stops.
fn static_card(app: &App) -> String {
    pf_host(app, "you", &profile_card(app, "you", false))
        .replace(" data-act=\"", " data-noact=\"")
        .replace("<button ", "<button tabindex=\"-1\" ")
}

// ============================================================================
// Profile Studio
// ============================================================================

pub fn studio_html(app: &App) -> String {
    let rail = if app.studio_nitro {
        st_rail_nitro(app)
    } else {
        st_rail_normal(app)
    };
    let nitro_bar = if app.studio_nitro {
        r#"<div class="st-nitro-bar"><span class="st-nitro-orb">🔮</span><span>You're previewing what your profile could look like with Nitro</span><span class="grow"></span><button class="btn grey sm" type="button" data-act="studio-exit-nitro">Exit Preview</button><button class="btn sm st-nitro-cta" type="button" data-act="studio-get-nitro">Get Nitro</button></div>"#.to_string()
    } else {
        String::new()
    };
    format!(
        r#"<div class="layer st-layer" data-act="noop"><div class="studio{prev}" role="document">
           <button class="st-close ico-btn" type="button" data-act="close-layer" aria-label="Close">{x}</button>
           <div class="st-cols">
             <aside class="st-rail" id="stRail" aria-label="Profile customization">{rail}</aside>
             <section class="st-center" aria-label="Profile preview"><div class="st-card-wrap">{preview}</div></section>
             <aside class="st-widgets" id="stWidgets" aria-label="Profile widgets">{widgets}</aside>
           </div>
           {nitro_bar}
         </div></div>"#,
        prev = if app.studio_nitro { " previewing" } else { "" },
        x = data::icon_w("x", 18),
        rail = rail,
        preview = static_card(app),
        widgets = st_widgets_html(app),
        nitro_bar = nitro_bar,
    )
}

fn st_rail_normal(app: &App) -> String {
    let p = &app.state.config["profile"];
    let name = p.get("name").and_then(|v| v.as_str()).unwrap_or("You");
    let uname = p.get("username").and_then(|v| v.as_str()).unwrap_or("you");
    let pronouns = p.get("pronouns").and_then(|v| v.as_str()).unwrap_or("");
    let bio = p.get("bio").and_then(|v| v.as_str()).unwrap_or("");
    let deco = pfield(app, "decoration", "none");
    let frame = pfield(app, "frame", "none");
    let effect = pfield(app, "profileEffect", "none");
    let np_id = pfield(app, "nameplate", "none");
    let banner = pfield(app, "banner", "#3b4bd8");
    let banner_img = pfield(app, "bannerImg", "");
    let bbg = banner_bg(&banner, &banner_img);
    let tp = pfield(app, "themeP", "#1e3a8a");
    let ts = pfield(app, "themeS", "#be185d");
    let plus = data::icon_w("plus", 12);
    let ns = st_ns_html(app);
    let av = avatar_html(app, "you", 44, false, true);
    let np_tile = if np_id != "none" && !np_id.is_empty() {
        st_np_demo(&np_id, name)
    } else {
        r#"<span class="st-np-empty"><span></span></span>"#.to_string()
    };
    let deco_tile = if deco == "none" || deco.is_empty() {
        r#"<span class="st-dtile"><span class="avatar" style="--s:40px;--av:#5865f2"><span class="face">+</span></span></span>"#.to_string()
    } else {
        st_dtile(&deco, 40)
    };
    let effect_name = cosmetic_name("profileEffect", &effect);
    let effect_art = if effect == "none" || effect.is_empty() {
        r#"<span class="st-etile" style="width:52px;height:64px"><span class="st-etile-empty">+</span></span>"#.to_string()
    } else {
        cosmetic_art("profileEffect", &effect)
    };
    let frame_name = cosmetic_name("frame", &frame);
    let frame_art = if frame == "none" || frame.is_empty() {
        r#"<span class="st-ftile st-ftile-css" style="width:52px;height:64px"><span class="st-ftile-face">+</span></span>"#.to_string()
    } else {
        cosmetic_art("frame", &frame)
    };
    let st = studio_data(app);
    let games: Vec<String> = st
        .get("games")
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|x| x.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    let game_tiles: String = games.iter().take(4).map(|g| st_gtile(g)).collect();
    let badges = app.my_badges();
    let badge_tiles: String = badges.iter().take(3).map(|b| badge_img(b, 26)).collect();
    let nconns = st
        .get("connections")
        .and_then(|v| v.as_array())
        .map(|a| a.len())
        .unwrap_or(0)
        + st.get("extraConns")
            .and_then(|v| v.as_array())
            .map(|a| a.len())
            .unwrap_or(0);
    format!(
        r#"<div class="st-rail-title"><span>Main Profile</span>{chev}</div>
        <div class="st-rail-scroll">
          <details class="st-basics"><summary>Display Name, Pronouns &amp; Bio</summary>
            <label class="st-f"><span>Display Name</span><input class="input" type="text" maxlength="32" value="{name}" data-change="text" data-path="profile.name"></label>
            <label class="st-f"><span>Username</span><input class="input" type="text" maxlength="32" value="{uname}" data-change="text" data-path="profile.username"></label>
            <label class="st-f"><span>Pronouns</span><input class="input" type="text" maxlength="40" value="{pronouns}" data-change="text" data-path="profile.pronouns"></label>
            <label class="st-f"><span>Bio</span><textarea class="input" maxlength="300" rows="3" data-change="textarea" data-path="profile.bio">{bio}</textarea></label>
          </details>
          <div class="st-item"><div class="st-label">Nameplate</div><button class="st-tile" type="button" data-act="studio-pick" data-id="nameplate">{np_tile}<span class="st-plus">{plus}</span></button></div>
          <div class="st-item"><div class="st-label">Avatar &amp; Decoration</div><div class="st-row2">
            <button class="st-tile st-avatar-tile" type="button" data-act="pick-avatar" aria-label="Change avatar">{av}<span class="st-edit-dot">{edit}</span></button>
            <button class="st-tile st-deco-tile" type="button" data-act="studio-pick" data-id="deco" aria-label="Change avatar decoration">{deco_tile}<span class="st-plus">{plus}</span></button>
          </div></div>
          <div class="st-item"><div class="st-label">Banner Color</div>
            <label class="st-tile st-color-tile"><input type="color" value="{banner}" data-change="color" data-path="profile.banner" aria-label="Banner color"><span class="st-color-chip" style="background:{banner}"></span><span class="st-none">{banner}</span>{chev}</label>
          </div>
          <div class="st-item"><div class="st-label">Profile Effect &amp; Frame</div><div class="st-row2">
            <button class="st-tile st-effect-tile" type="button" data-act="studio-pick" data-id="effect">{effect_art}<span class="st-tile-cap">{effect_name}</span><span class="st-plus">{plus}</span></button>
            <button class="st-tile st-frame-tile" type="button" data-act="studio-pick" data-id="frame">{frame_art}<span class="st-tile-cap">{frame_name}</span><span class="st-plus">{plus}</span></button>
          </div></div>
          <div class="st-nitro-box"><span class="st-nl">{lock}</span><div><b>Level up your look, only with Nitro</b><button class="btn sm st-nitro-btn" type="button" data-act="studio-preview-nitro">Preview Nitro</button></div></div>
          <div class="st-item"><div class="st-label">Display Name Style</div><button class="st-tile st-tile-ns" type="button" data-act="studio-pick" data-id="name">{ns}<span class="st-plus">{plus}</span></button></div>
          <div class="st-item"><div class="st-label">Theme &amp; Banner</div><button class="st-tile st-theme-tile" type="button" data-act="studio-pick" data-id="theme"><span class="st-theme-chip" style="background:linear-gradient(160deg,{tp},{ts})"></span><span class="st-theme-banner" style="{bbg}"></span><span class="st-plus">{plus}</span></button></div>
          <div class="st-item"><div class="st-label">Game Collection</div><button class="st-tile st-games-tile" type="button" data-act="studio-pick" data-id="games" aria-label="Edit game collection">{game_tiles}<span class="st-plus">{plus}</span></button></div>
          <div class="st-item"><div class="st-label">Badges</div><button class="st-tile st-badges-tile" type="button" data-act="studio-pick" data-id="badges">{badge_tiles}<small>{nbadges}/8 selected</small><span class="st-plus">{plus}</span></button></div>
          <div class="st-item"><div class="st-label">Connections</div><button class="st-tile st-links-tile" type="button" data-act="studio-pick" data-id="connections">{link_ic}<b>{nconns} connections</b><span class="st-plus">{plus}</span></button></div>
          <button class="btn brand" type="button" data-act="studio-done">Save &amp; Close</button>
        </div>"#,
        chev = data::icon_w("chevDown", 16),
        name = esc(name),
        uname = esc(uname),
        pronouns = esc(pronouns),
        bio = esc(bio),
        np_tile = np_tile,
        plus = plus,
        av = av,
        edit = data::icon_w("edit", 11),
        deco_tile = deco_tile,
        banner = esc(&banner),
        effect_art = effect_art,
        effect_name = esc(&effect_name),
        frame_art = frame_art,
        frame_name = esc(&frame_name),
        lock = data::icon_w("lock", 16),
        ns = ns,
        tp = esc(&tp),
        ts = esc(&ts),
        bbg = bbg,
        game_tiles = game_tiles,
        badge_tiles = badge_tiles,
        nbadges = badges.len(),
        link_ic = data::icon_w("link", 16),
        nconns = nconns,
    )
}

fn st_rail_nitro(app: &App) -> String {
    let plus = data::icon_w("plus", 12);
    let ns = st_ns_html(app);
    let tp = pfield(app, "themeP", "#1e3a8a");
    let ts = pfield(app, "themeS", "#be185d");
    let banner = pfield(app, "banner", "#3b4bd8");
    let banner_img = pfield(app, "bannerImg", "");
    let bbg = banner_bg(&banner, &banner_img);
    let av = avatar_html(app, "you", 42, false, true);
    format!(
        r#"<div class="st-np-head">
          <button class="st-np-back" type="button" data-act="studio-exit-nitro">{arrow} Preview Nitro</button>
          <p class="st-np-copy">You're previewing what your profile could look like with Nitro</p>
          <button class="st-surprise" type="button" data-act="studio-surprise"><span class="st-dice">🎲</span> Surprise Me</button>
        </div>
        <div class="st-rail-scroll">
          <div class="st-np-item"><div class="st-label">Display Name Style</div><button class="st-tile st-tile-ns" type="button" data-act="studio-pick" data-id="name">{ns}<span class="st-plus">{plus}</span></button></div>
          <div class="st-np-item"><div class="st-label">Profile Theme</div><button class="st-tile st-theme-tile" type="button" data-act="studio-pick" data-id="theme"><span class="st-theme-chip" style="background:linear-gradient(160deg,{tp},{ts})"></span><span class="st-theme-chip" style="background:linear-gradient(160deg,{ts},{tp})"></span><span class="st-plus">{plus}</span></button></div>
          <div class="st-np-item"><div class="st-label">Profile Banner</div><button class="st-tile st-banner-tile" type="button" data-act="pick-banner" aria-label="Change banner"><span class="st-banner-art" style="{bbg}"></span><span class="st-plus">{plus}</span></button></div>
          <div class="st-np-item"><div class="st-label">Animated Avatar</div><button class="st-tile st-anim-av" type="button" data-act="pick-avatar" aria-label="Change avatar">{av}<span class="st-plus">{plus}</span></button></div>
        </div>"#,
        arrow = data::icon_w("arrowL", 16),
        ns = ns,
        plus = plus,
        tp = esc(&tp),
        ts = esc(&ts),
        bbg = bbg,
        av = av,
    )
}

fn st_widgets_html(app: &App) -> String {
    let wtabs: String = [("board", "Board"), ("activity", "Activity"), ("wishlist", "Wishlist")].iter().map(|(k, l)| format!(
        r#"<button class="st-tab{on}" type="button" data-act="studio-wtab" data-id="{k}">{l}</button>"#,
        on = if app.studio_wtab == *k { " on" } else { "" }, k = k, l = l
    )).collect();
    let pname = app
        .get_user("you")
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("You")
        .to_string();
    let status = render::status_label(&app.user_status("you"));
    let act_txt = render::activity_text(app, "you");
    let st = studio_data(app);
    let games: Vec<String> = st
        .get("games")
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|x| x.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    let wish_items: Vec<String> = st
        .get("wishlist")
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|x| x.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    let suggested: Vec<String> = st
        .get("wishlistSuggested")
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|x| x.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    let plus = data::icon_w("plus", 12);
    let wbody = match app.studio_wtab.as_str() {
        "activity" => format!(
            r#"<div class="st-wsec"><div class="st-wh"><span>Current activity</span></div><div class="st-wcard"><div class="st-wcard-top">{av}<div><b>{pname}</b><small>{act}</small></div></div><div class="st-wcard-line"><span>Status</span><b>{status}</b></div></div></div>"#,
            av = avatar_html(app, "you", 44, true, false),
            pname = esc(&pname),
            act = esc(if act_txt.is_empty() {
                "No activity right now"
            } else {
                act_txt.as_str()
            }),
            status = esc(status)
        ),
        "wishlist" => {
            let mut h = String::from(
                r#"<div class="st-wsec"><div class="st-wh"><span>Wishlist</span></div><div class="stp-add-row"><input class="input" id="studioWishInput" placeholder="Add a wishlist item" maxlength="60"><button class="btn sm brand" type="button" data-act="studio-add-wish">Add</button></div>"#,
            );
            if wish_items.is_empty() {
                h.push_str(r#"<div class="st-empty-w">Your wishlist is empty. Add items from the Shop or pick a suggestion below.</div>"#);
            }
            for (i, it) in wish_items.iter().take(12).enumerate() {
                h.push_str(&format!(
                    r#"<div class="st-wcard"><div class="st-wcard-line" style="border:0;padding:0"><span>🎁 {}</span><button class="ico-btn" type="button" data-act="studio-remove-wish" data-id="{}" aria-label="Remove">{}</button></div></div>"#,
                    esc(it), i, data::icon_w("x", 14)
                ));
            }
            h.push_str(r#"</div><div class="st-wsec"><div class="st-wh"><span>Suggested items for you</span></div><div class="st-sugg-grid">"#);
            let mut shown = 0;
            for (i, s) in suggested.iter().enumerate() {
                if wish_items.iter().any(|x| x.eq_ignore_ascii_case(s)) {
                    continue;
                }
                let (em, c1, c2) = STUDIO_WISH_ART[i % STUDIO_WISH_ART.len()];
                h.push_str(&format!(
                    r#"<button class="st-sugg" type="button" data-act="studio-suggest-wish" data-id="{i}"><div class="st-sugg-art" style="background:linear-gradient(150deg,{c1},{c2})"><span class="emoji">{em}</span></div><span>{name}</span><i class="st-sugg-plus">{plus}</i></button>"#,
                    name = esc(s), plus = plus
                ));
                shown += 1;
            }
            if shown == 0 {
                h.push_str(r#"<div class="st-empty-w">You added every suggestion.</div>"#);
            }
            h.push_str("</div></div>");
            h
        }
        _ => format!(
            r#"<div class="st-wsec"><div class="st-wh"><span>Your Widgets</span></div><div class="st-wcard"><div class="st-wcard-top">{av}<div><b>{pname}</b><small>{status}</small></div></div><div class="st-wcard-line"><span>Wishlist</span><b>{wish} items</b></div><div class="st-wcard-line"><span>Game Collection</span><b>{ngames} games</b></div></div></div>
            <div class="st-wsec"><div class="st-wh"><span>Game Collection</span><button class="st-addw" type="button" data-act="studio-pick" data-id="games">{plus} Edit</button></div><div class="st-wcard"><div class="st-games-grid">{game_tiles}</div></div></div>
            <div class="st-wsec"><div class="st-wh"><span>Suggested for you</span></div><div class="st-sugg-grid">
              <button class="st-sugg" type="button" data-act="studio-pick" data-id="games"><div class="st-collage">{collage}</div><span>Games I Like</span><i class="st-sugg-plus">{plus}</i></button>
              <button class="st-sugg" type="button" data-act="studio-pick" data-id="games"><div class="st-sugg-art" style="background:linear-gradient(150deg,#c62828,#4a0d1a)"><span class="emoji">🦸</span></div><span>Marvel Rivals</span><i class="st-sugg-plus">{plus}</i></button>
            </div></div>"#,
            av = avatar_html(app, "you", 44, true, false),
            pname = esc(&pname),
            status = esc(status),
            wish = wish_items.len(),
            ngames = games.len(),
            plus = plus,
            game_tiles = games
                .iter()
                .take(8)
                .map(|g| st_gtile(g))
                .collect::<String>(),
            collage = ["Zenless Zone Zero", "Valorant", "Minecraft"]
                .iter()
                .map(|n| st_gtile(n))
                .collect::<String>(),
        ),
    };
    format!(
        r#"<div class="st-tabs" role="tablist">{wtabs}</div><div class="st-wscroll">{wbody}</div>"#,
        wtabs = wtabs,
        wbody = wbody
    )
}

// ---- Studio pickers (separate modal windows) ----

fn st_mini_preview(app: &App, kind: &str) -> String {
    let mut chat = String::new();
    if kind == "name" {
        let ns = st_ns_html(app);
        let av = avatar_html(app, "you", 36, false, true);
        chat = format!(
            r#"<div class="st-mini-chat">
              <div class="st-mc-msg">{av}<div><div class="st-mc-head">{ns}<small>6:28 PM</small></div><p>does anyone read this?</p></div></div>
              <div class="st-mc-msg">{av}<div><div class="st-mc-head">{ns}<small>6:29 PM</small></div><p>here's a link <span class="st-mc-link">discord.com/accessibility</span></p></div></div>
              <div class="st-mc-react"><span>🎖️ 3</span><span>📺 1</span></div>
            </div>"#,
            av = av,
            ns = ns
        );
    }
    format!(
        r#"<div class="st-mini-wrap"><div class="st-mini-profile">{}</div>{}</div>"#,
        static_card(app),
        chat
    )
}

pub fn studio_picker_html(app: &App) -> String {
    let Some(kind) = app.studio_pick.clone() else {
        return String::new();
    };
    let kind = kind.as_str();
    let title = match kind {
        "name" => "Change Display Name Style",
        "theme" => "Change Profile Theme",
        "effect" => "Change Profile Effect",
        "frame" => "Change Profile Frame",
        "deco" => "Change Avatar Decoration",
        "nameplate" => "Change Nameplate",
        "games" => "Game Collection",
        "badges" => "Badges",
        "connections" => "Connections",
        _ => "Customize Profile",
    };
    let body = match kind {
        "name" => stp_name_body(app),
        "theme" => stp_theme_body(app),
        "effect" => stp_cosmetic_body(app, "effect"),
        "frame" => stp_cosmetic_body(app, "frame"),
        "deco" => stp_deco_body(app),
        "nameplate" => stp_nameplate_body(app),
        "games" => stp_games_body(app),
        "badges" => studio_badges(app),
        "connections" => studio_connections(app),
        _ => String::new(),
    };
    let surprise = matches!(kind, "name" | "theme" | "games");
    let foot = format!(
        r#"{}<span class="grow"></span><button class="btn link" type="button" data-act="studio-pick-cancel">Cancel</button><button class="btn brand" type="button" data-act="studio-pick-apply">Apply</button>"#,
        if surprise {
            r#"<button class="btn grey stp-surprise" type="button" data-act="studio-pick-surprise">🎲 Surprise Me</button>"#
        } else {
            ""
        }
    );
    let note = if kind == "name" {
        r#"<p class="stp-note">Note: Display name colors and effects will not appear in servers that do not support them, or in messages from members who have not updated their Discord client.</p>"#
    } else {
        ""
    };
    format!(
        r#"<div class="layer st-modal-layer" data-act="studio-pick-cancel"><div class="st-picker st-picker-{kind}" data-act="noop" role="dialog" aria-modal="true" aria-label="{title}">
          <div class="stp-left">
            <button class="stp-back" type="button" data-act="studio-pick-cancel" aria-label="Back">{back}</button>
            <h2 class="stp-title">{title}</h2>
            <div class="stp-body">{body}</div>
            <div class="stp-foot">{foot}</div>
          </div>
          <div class="stp-right"><div class="stp-preview">{preview}</div>{note}</div>
        </div></div>"#,
        kind = esc(kind),
        title = esc(title),
        back = data::icon_w("arrowL", 18),
        body = body,
        foot = foot,
        preview = st_mini_preview(app, kind),
        note = note,
    )
}

fn stp_name_body(app: &App) -> String {
    let font = pfield(app, "nameFont", "default");
    let effect = pfield(app, "nameEffect", "solid");
    let c1 = pfield(app, "nameC1", "#ffffff");
    let c2 = pfield(app, "nameC2", "#5865f2");
    let pname = app
        .get_user("you")
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("You")
        .to_string();
    let mut h =
        String::from(r#"<div class="stp-sec-h">Choose Font</div><div class="stp-font-grid">"#);
    for f in data::arr("NAME_FONTS") {
        let id = f.get(0).and_then(|v| v.as_str()).unwrap_or("default");
        let label = f.get(1).and_then(|v| v.as_str()).unwrap_or(id);
        h.push_str(&format!(
            r#"<button class="stp-font{}" type="button" data-act="stp-pick" data-id="font:{}" data-tip="{}"><span class="stp-font-prev ns ns-f-{} ns-x-solid">Gg</span><small>{}</small></button>"#,
            if font == id { " on" } else { "" }, esc(id), esc(id), esc(id), esc(label)
        ));
    }
    h.push_str(r#"</div><div class="stp-hint">As I think, the selected font only supports Latin characters.</div>"#);
    let (ns_cls, ns_style) = name_style(app, "you");
    let (lim_cls, lim_style) = if ns_cls.trim().is_empty() {
        (
            "ns ns-f-default ns-x-gradient".to_string(),
            "--n1:#f0b232;--n2:#eb459e;".to_string(),
        )
    } else {
        (ns_cls.trim().to_string(), ns_style)
    };
    h.push_str(&format!(
        r#"<div class="stp-limited"><b>✨ Limited Time Font</b><span class="stp-limited-prev {}" style="{}">{}</span><small>Personalize your profile and chat with this limited-time font, available until Jan 31, 2027. <a>Learn More</a></small></div>"#,
        lim_cls, lim_style, esc(&pname)
    ));
    h.push_str(r#"<div class="stp-sec-h">Choose Effect ✨</div><div class="stp-fx-row">"#);
    for fx in data::arr("NAME_EFFECTS") {
        let id = fx.get(0).and_then(|v| v.as_str()).unwrap_or("solid");
        let label = fx.get(1).and_then(|v| v.as_str()).unwrap_or(id);
        h.push_str(&format!(
            r#"<button class="stp-fx{}" type="button" data-act="stp-pick" data-id="fx:{}"><span class="ns ns-f-{} ns-x-{}" style="--n1:{};--n2:{}">Abc</span>{}</button>"#,
            if effect == id { " on" } else { "" }, esc(id), esc(&font), esc(id), esc(&c1), esc(&c2), esc(label)
        ));
    }
    h.push_str(r#"</div><div class="stp-sec-h">Choose Color ●</div><div class="stp-colors">"#);
    for col in STUDIO_NAME_COLORS {
        h.push_str(&format!(
            r#"<button class="stp-color{}" type="button" style="background:{}" data-act="stp-pick" data-id="col:{}" aria-label="{}"></button>"#,
            if c1.eq_ignore_ascii_case(col) { " on" } else { "" }, col, col, col
        ));
    }
    h.push_str(&format!(r#"</div><label class="stp-color-custom">Custom color <input type="color" value="{}" data-change="color" data-path="profile.nameC1"></label>"#, esc(&c1)));
    h
}

fn stp_theme_body(app: &App) -> String {
    let theme_on = app.state.config["profile"]
        .get("themeOn")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let tp = pfield(app, "themeP", "#1e3a8a");
    let ts = pfield(app, "themeS", "#be185d");
    let banner = pfield(app, "banner", "#3b4bd8");
    let banner_img = pfield(app, "bannerImg", "");
    let bbg = banner_bg(&banner, &banner_img);
    let mut h = String::from(
        r#"<div class="stp-sec-h"><span>Choose a Theme</span></div><div class="stp-grid stp-grid-3">"#,
    );
    h.push_str(&format!(
        r#"<button class="stp-tile stp-theme-tile stp-none{}" type="button" data-act="stp-pick" data-id="none"><span class="stp-none-art">∅</span><span class="stp-tile-name">Default</span></button>"#,
        if !theme_on { " on" } else { "" }
    ));
    for (label, a, b) in STUDIO_THEME_PRESETS {
        let on = theme_on && tp.eq_ignore_ascii_case(a) && ts.eq_ignore_ascii_case(b);
        h.push_str(&format!(
            r#"<button class="stp-tile stp-theme-tile{}" type="button" data-act="stp-pick" data-id="pair:{}:{}" style="background:linear-gradient(160deg,{}, {})"><span class="stp-theme-chk">✓</span><span class="stp-theme-name">{}</span></button>"#,
            if on { " on" } else { "" }, a, b, a, b, esc(label)
        ));
    }
    h.push_str("</div>");
    h.push_str(&format!(
        r#"<div class="stp-sec-h"><span>Profile Theme</span>{}</div><div class="stp-theme-custom"><label class="st-mini-pick"><span>Color 1</span><input type="color" value="{tp}" data-change="color" data-path="profile.themeP"></label><label class="st-mini-pick"><span>Color 2</span><input type="color" value="{ts}" data-change="color" data-path="profile.themeS"></label><span class="stp-theme-prev" style="background:linear-gradient(135deg,{tp},{ts})">Your Profile</span></div><p class="stp-hint">Pick a preset above or set your own two colors, then turn the theme on.</p>"#,
        switcher(theme_on, "toggle-setting", r#"data-path="profile.themeOn""#), tp = esc(&tp), ts = esc(&ts)
    ));
    h.push_str(&format!(
        r#"<div class="stp-sec-h"><span>Banner</span></div><div class="stp-banner-row"><span class="stp-banner-art" style="{bbg}"></span><div class="ccx-row"><button class="btn grey sm" type="button" data-act="pick-banner">Change Banner Image</button><button class="btn grey sm" type="button" data-act="remove-banner">Remove Banner Image</button></div></div>"#,
        bbg = bbg
    ));
    h
}

fn stp_cosmetic_body(app: &App, kind: &str) -> String {
    let (itype, cfg_key, heading, card, none_art) = if kind == "effect" {
        (
            "profileEffect",
            "profileEffect",
            "Your Effects",
            "stp-effectcard",
            "✨",
        )
    } else {
        ("frame", "frame", "Your Frames", "stp-framecard", "🖼️")
    };
    let cur = pfield(app, cfg_key, "none");
    let mut h = format!(
        r#"<div class="stp-sec-h"><span>{}</span><button class="stp-link" type="button" data-act="shop">See What's in Shop</button></div><div class="stp-grid stp-grid-3">"#,
        heading
    );
    h.push_str(&format!(
        r#"<button class="stp-tile {} stp-none{}" type="button" data-act="stp-pick" data-id="none"><span class="stp-none-art">{}</span><span class="stp-tile-name">None</span></button>"#,
        card, if cur == "none" || cur.is_empty() { " on" } else { "" }, none_art
    ));
    for it in collect_shop(itype) {
        if it.id == "none" {
            continue;
        }
        let on = cur == it.id;
        h.push_str(&format!(
            r#"<button class="stp-tile {} {}" type="button" data-act="stp-pick" data-id="{}" title="{}">{}{}<span class="stp-tile-name">{}</span></button>"#,
            card,
            if on { "on" } else { "" },
            esc(&it.id),
            esc(&it.name),
            cosmetic_art(itype, &it.id),
            if on { "<span class=\"stp-lock\" style=\"background:var(--accent)\">✓</span>" } else { "" },
            esc(&it.name)
        ));
    }
    h.push_str(r#"</div><p class="stp-hint">Everything is free in this demo. Pick an item and press Apply.</p>"#);
    h
}

fn stp_deco_body(app: &App) -> String {
    let cur = pfield(app, "decoration", "none");
    let mut h = String::from(
        r#"<div class="stp-sec-h"><span>Your Decorations</span><button class="stp-link" type="button" data-act="shop">See What's in Shop</button></div><div class="stp-grid stp-grid-5">"#,
    );
    h.push_str(&format!(
        r#"<button class="stp-tile stp-deco stp-none{}" type="button" data-act="stp-pick" data-id="none"><span class="stp-deco-art"><span class="stp-none-art">∅</span></span><span class="stp-tile-name">None</span></button>"#,
        if cur == "none" || cur.is_empty() { " on" } else { "" }
    ));
    for d in data::arr("DECORATIONS") {
        let id = d.get(0).and_then(|v| v.as_str()).unwrap_or("");
        if id == "none" || id.is_empty() {
            continue;
        }
        let label = d.get(1).and_then(|v| v.as_str()).unwrap_or(id);
        h.push_str(&format!(
            r#"<button class="stp-tile stp-deco{}" type="button" data-act="stp-pick" data-id="{}" title="{}"><span class="stp-deco-art">{}</span><span class="stp-tile-name">{}</span></button>"#,
            if cur.eq_ignore_ascii_case(id) { " on" } else { "" }, esc(id), esc(label), st_dtile(id, 40), esc(label)
        ));
    }
    h.push_str(r#"</div><p class="stp-hint">Decorations show around your avatar in chat, the member list and on your profile.</p>"#);
    h
}

fn stp_nameplate_body(app: &App) -> String {
    let cur = pfield(app, "nameplate", "none");
    let pname = app
        .get_user("you")
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("You")
        .to_string();
    let mut h = String::from(
        r#"<div class="stp-sec-h"><span>Your Nameplates</span><button class="stp-link" type="button" data-act="shop">See What's in Shop</button></div><div class="stp-grid stp-grid-3">"#,
    );
    h.push_str(&format!(
        r#"<button class="stp-tile stp-npcard stp-none{}" type="button" data-act="stp-pick" data-id="none"><span class="np-demo"><span class="st-none">None</span></span></button>"#,
        if cur == "none" || cur.is_empty() { " on" } else { "" }
    ));
    for np in data::arr("NAMEPLATES") {
        let id = np.get(0).and_then(|v| v.as_str()).unwrap_or("");
        if id == "none" || id.is_empty() {
            continue;
        }
        h.push_str(&format!(
            r#"<button class="stp-tile stp-npcard{}" type="button" data-act="stp-pick" data-id="{}">{}</button>"#,
            if cur == id { " on" } else { "" }, esc(id), st_np_demo(id, &pname)
        ));
    }
    h.push_str("</div>");
    h
}

fn stp_games_body(app: &App) -> String {
    let st = studio_data(app);
    let games: Vec<String> = st
        .get("games")
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|x| x.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    let fav = st
        .get("favoriteGame")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let hours = st
        .get("streamingHours")
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0) as i64;
    let played = st
        .get("gamesPlayed")
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0) as i64
        + games.len() as i64;
    let mut list: Vec<String> = STUDIO_GAME_LIST
        .iter()
        .map(|(n, _, _)| n.to_string())
        .collect();
    for g in &games {
        if !list.iter().any(|n| n.eq_ignore_ascii_case(g)) {
            list.push(g.clone());
        }
    }
    let mut h = String::from(
        r#"<p class="stp-hint">Pick the games you play. They show in the Game Collection widget on your profile.</p><div class="stp-add-row"><input class="input" id="studioGameInput" placeholder="Add a game (e.g. Celeste)" maxlength="40"><button class="btn sm brand" type="button" data-act="studio-add-game">Add</button></div><div class="stp-grid stp-grid-5">"#,
    );
    for name in &list {
        let on = games.iter().any(|g| g.eq_ignore_ascii_case(name));
        h.push_str(&format!(
            r#"<button class="stp-tile stp-game-tile{}" type="button" data-act="stp-pick" data-id="game:{}">{}<span class="stp-tile-name">{}</span></button>"#,
            if on { " on" } else { "" }, esc(name), st_gtile(name), esc(name)
        ));
    }
    h.push_str(&format!(
        r#"</div><div class="stp-sec-h"><span>Profile Stats</span></div><label class="stp-field"><span>Favorite Game</span><input class="input" type="text" maxlength="40" value="{fav}" data-change="studio" data-path="favoriteGame"></label><div class="stp-stats"><span class="ccx-pill">{played} games played</span><span class="ccx-pill">{hours} streaming hours</span></div>"#,
        fav = esc(&fav), played = played, hours = hours
    ));
    h
}

fn badge_family_tiers(family: &str) -> Option<(&'static str, &'static str, Vec<Value>)> {
    match family {
        "account-age" => Some(("Account Age", "years", data::arr("ACCOUNT_AGE_TIERS"))),
        "streaming" => Some(("Streaming", "hours", data::arr("STREAMING_TIERS"))),
        "game-variety" => Some(("Game Variety", "games", data::arr("GAME_VARIETY_TIERS"))),
        "nitro" => Some(("Nitro", "months", data::arr("NITRO_TIERS"))),
        "booster" => Some(("Server Booster", "months", data::arr("BOOSTER_TIERS"))),
        _ => None,
    }
}

fn studio_badges(app: &App) -> String {
    let families = [
        ("account-age", "Account Age", "age"),
        ("streaming", "Streaming", "video"),
        ("game-variety", "Game Variety", "pad"),
        ("nitro", "Nitro", "rocket"),
        ("booster", "Server Booster", "boost"),
    ];
    let mut h = String::from("<h3 style=\"color:var(--header);font-size:16px;margin-bottom:8px\">Badge Collections</h3><div class=\"ccx-row\" style=\"margin-bottom:12px\">");
    for (k, label, icon) in families {
        h.push_str(&format!("<button class=\"ccx-chip{}\" type=\"button\" data-act=\"studio-badge-family\" data-id=\"{}\">{} {}</button>", if app.studio_badge == k { " on" } else { "" }, k, data::icon_w(icon, 13), label));
    }
    h.push_str("</div>");
    if let Some((title, req_key, tiers)) = badge_family_tiers(&app.studio_badge) {
        if tiers.is_empty() {
            h.push_str("<p class=\"ccx-muted\">No tiers in this collection.</p>");
        } else {
            let mut chosen_key: Option<String> = None;
            // Active showcase tier: first tier (or tier matching some playful requirement).
            let showcase_idx =
                (app.my_badges().len() + if title == "Nitro" { 1 } else { 0 }).min(tiers.len() - 1);
            let showcase = &tiers[showcase_idx];
            let sname = showcase.get("name").and_then(|v| v.as_str()).unwrap_or("");
            let sart = showcase.get("art").and_then(|v| v.as_str()).unwrap_or("");
            let sdesc = showcase.get("desc").and_then(|v| v.as_str()).unwrap_or("");
            let srar = showcase
                .get("rarity")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let req = showcase
                .get(req_key)
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0) as i64;
            h.push_str(&format!(
                "<div class=\"ccx-badge-hero\" style=\"flex-direction:column;text-align:center\"><img src=\"{}\" alt=\"{}\" style=\"width:190px;height:120px;object-fit:contain\"><div><span class=\"ccx-rarity\">{title}</span><h3 style=\"font-size:20px;color:var(--header);margin:4px 0\">{}</h3><div class=\"ccx-muted\">{} {}{} {}</div></div></div>",
                esc(sart), esc(sname), esc(&sname.to_uppercase()), req, req_key, if req == 1 { "" } else { "s" }, esc(&format!("· {srar}")),
            ));
            h.push_str(&format!("<div class=\"ccx-label\" style=\"margin-bottom:6px\">All tiers{}</div><div class=\"ccx-tier-grid\">", if sdesc.is_empty() { String::new() } else { format!(" — {sdesc}") }));
            for (i, t) in tiers.iter().enumerate() {
                let name = t.get("name").and_then(|v| v.as_str()).unwrap_or("");
                let art = t.get("art").and_then(|v| v.as_str()).unwrap_or("");
                let req = t.get(req_key).and_then(|v| v.as_f64()).unwrap_or(0.0) as i64;
                let pill = t.get("rarity").and_then(|v| v.as_str()).unwrap_or("");
                h.push_str(&format!(
                    "<button type=\"button\" class=\"ccx-tier-card{} {}\" data-act=\"toast\" data-msg=\"{} — {} {}({}) {}\" data-icon=\"badge\"><img src=\"{}\" alt=\"{}\" loading=\"lazy\"><b>{}</b><span class=\"ccx-muted\">{} {}{} · {}</span></button>",
                    if i == showcase_idx { " on" } else { "" }, if i > 1 && i > tiers.len() / 2 { " locked" } else { "" },
                    esc(name), title, req, req_key, pill,
                    esc(art), esc(name), esc(name), req, req_key, if req == 1 { "" } else { "s" }, esc(pill)
                ));
                if i == showcase_idx {
                    chosen_key = Some(name.to_string());
                }
            }
            let _ = chosen_key;
            h.push_str("</div>");
            h.push_str("<p class=\"ccx-muted\" style=\"font-size:11px;margin-top:8px\">Tiers come from the restored catalog. Progress is for display in this demo.</p>");
        }
    }
    h.push_str(&format!("<div class=\"ccx-divider\"></div><h3 style=\"color:var(--header);font-size:16px;margin-bottom:6px\">My Badges <span class=\"ccx-muted\" style=\"font-weight:400;font-size:12px\">({}/8 selected)</span></h3>", app.my_badges().len()));
    let my = app.my_badges();
    if !my.is_empty() {
        h.push_str("<div class=\"ccx-badges big\" style=\"margin-bottom:8px\">");
        for b in &my {
            h.push_str(&format!("<button type=\"button\" data-act=\"toggle-badge\" data-id=\"{}\" data-tip=\"Remove badge\" style=\"background:none;padding:0\">{}</button>", esc(b), badge_img(b, 32)));
        }
        h.push_str("</div>");
    }
    let cats = data::arr("BADGE_CATS");
    let all_count = data::value("BADGES")
        .as_object()
        .map(|o| o.len())
        .unwrap_or(0);
    h.push_str(&format!("<div class=\"ccx-row\" style=\"margin-bottom:8px\"><input class=\"ccx-input\" id=\"badgeSearch\" placeholder=\"Search {} badges\" value=\"\" style=\"flex:1\"><button class=\"btn grey sm\" type=\"button\" data-act=\"badge-search\">Search</button></div>", all_count));
    h.push_str("<div class=\"ccx-row\" style=\"margin-bottom:8px;max-height:78px;overflow:auto\">");
    h.push_str(&format!("<button class=\"ccx-chip{}\" type=\"button\" data-act=\"badge-cat\" data-id=\"all\">All {}</button>", if app.badges_cat == "all" { " on" } else { "" }, all_count));
    for c in &cats {
        let cid = c.get(0).and_then(|v| v.as_str()).unwrap_or("");
        let cname = c.get(1).and_then(|v| v.as_str()).unwrap_or(cid);
        h.push_str(&format!("<button class=\"ccx-chip{}\" type=\"button\" data-act=\"badge-cat\" data-id=\"{}\">{}</button>", if app.badges_cat == cid { " on" } else { "" }, esc(cid), esc(cname)));
    }
    h.push_str("</div>");
    let q = app.badges_query.to_lowercase();
    let badges = data::value("BADGES");
    if let Some(obj) = badges.as_object() {
        let mut items: Vec<(&String, &Value)> = obj
            .iter()
            .filter(|(_, v)| {
                let cat = v.get("cat").and_then(|c| c.as_str()).unwrap_or("profile");
                let name = v.get("name").and_then(|c| c.as_str()).unwrap_or("");
                (app.badges_cat == "all" || app.badges_cat == cat)
                    && (q.is_empty() || name.to_lowercase().contains(&q))
            })
            .collect();
        items.sort_by_key(|(_, v)| {
            v.get("name")
                .and_then(|c| c.as_str())
                .unwrap_or("")
                .to_string()
        });
        if items.is_empty() {
            h.push_str("<p class=\"ccx-muted\">No badges match.</p>");
        }
        h.push_str("<div class=\"ccx-grid\" style=\"grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px\">");
        for (id, b) in items.iter().take(120) {
            let name = b.get("name").and_then(|v| v.as_str()).unwrap_or(id);
            let desc = b.get("desc").and_then(|v| v.as_str()).unwrap_or("");
            let selected = my.contains(id);
            h.push_str(&format!(
                "<button type=\"button\" class=\"ccx-item-card{}\" data-act=\"toggle-badge\" data-id=\"{}\" title=\"{}\" style=\"align-items:center;text-align:center;padding:8px 4px\"><span style=\"height:42px;display:grid;place-items:center\">{}</span><span class=\"ccx-item-name\" style=\"font-size:12px;max-width:100%\">{}</span>{}</button>",
                if selected { " on" } else { "" }, esc(id), esc(desc), badge_img(id, 34), esc(name), if selected { "<span class=\"ccx-green\" style=\"font-size:11px\">Selected</span>" } else { "" }
            ));
        }
        h.push_str("</div>");
        if items.len() > 120 {
            h.push_str(&format!("<p class=\"ccx-muted\" style=\"margin-top:8px\">Showing 120 of {}. Use a category or search to narrow the list.</p>", items.len()));
        }
    }
    h
}

fn studio_connections(app: &App) -> String {
    let st = studio_data(app);
    let mut h = String::from("<h3 style=\"color:var(--header);font-size:16px;margin-bottom:8px\">Connections</h3><p class=\"ccx-muted\" style=\"font-size:12px;margin-bottom:10px\">Shown on your profile card. These are labels only; no accounts are linked.</p>");
    for key in ["connections", "extraConns"] {
        let list = st
            .get(key)
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();
        for c in &list {
            let service = c.get("service").and_then(|v| v.as_str()).unwrap_or("");
            let handle = c.get("handle").and_then(|v| v.as_str()).unwrap_or("");
            let meta = c.get("meta").and_then(|v| v.as_str()).unwrap_or("");
            h.push_str(&format!(
                "<div class=\"ccx-card\" style=\"margin-bottom:6px;padding:10px\"><div class=\"ccx-row\"><b style=\"color:var(--header)\">{}</b><span class=\"ccx-grow\"></span><button class=\"ico-btn\" type=\"button\" data-act=\"studio-remove-conn\" data-id=\"{}|{}\" data-tip=\"Remove\" aria-label=\"Remove\">{}</button></div><div class=\"ccx-muted\">{}{}{}</div></div>",
                esc(service), esc(key), esc(handle), data::icon_w("x", 14), esc(handle), if meta.is_empty() { String::new() } else { format!(" · {meta}") }, ""
            ));
        }
    }
    h.push_str("<div class=\"ccx-divider\"></div><div class=\"ccx-field\"><label>Service</label><input class=\"ccx-input\" id=\"studioConnService\" placeholder=\"GitHub, Steam, YouTube…\"></div>");
    h.push_str("<div class=\"ccx-field\"><label>Handle or URL</label><input class=\"ccx-input\" id=\"studioConnHandle\" placeholder=\"your-name\"></div>");
    h.push_str("<button class=\"btn brand\" type=\"button\" data-act=\"studio-add-conn\">Add Connection</button>");
    let _ = app;
    h
}

// ============================================================================
// Discover, News, Nitro, Quests, Events, Boost
// ============================================================================

const DISCOVER_SERVERS: &[(&str, &str, &str, &str, &str, &str)] = &[
    (
        "gaming",
        "Geometry Dash",
        "🟨",
        "Share levels, play challenges and talk with creators.",
        "gaming",
        "128k",
    ),
    (
        "gaming",
        "ARC Raiders",
        "🛰️",
        "Squad up, share strategies and follow game updates.",
        "gaming",
        "96k",
    ),
    (
        "gaming",
        "Lunar Client",
        "🌙",
        "The community server for Minecraft players.",
        "gaming",
        "210k",
    ),
    (
        "gaming",
        "Zenless Zone Zero",
        "🏙️",
        "News, team building and fan art.",
        "gaming",
        "340k",
    ),
    (
        "music",
        "Lofi Lounge",
        "☕",
        "Chill beats to study, work and relax to.",
        "music",
        "72k",
    ),
    (
        "music",
        "Synthwave Cafe",
        "🌆",
        "Retro synths, outrun and late night vibes.",
        "music",
        "45k",
    ),
    (
        "music",
        "K-Pop Central",
        "✨",
        "Chat about your favorite groups and releases.",
        "music",
        "88k",
    ),
    (
        "music",
        "osu!",
        "🥁",
        "Beatmaps, tournaments and chat.",
        "music",
        "150k",
    ),
    (
        "entertainment",
        "Movie Night",
        "🍿",
        "Watch parties every Friday and fan theories.",
        "entertainment",
        "61k",
    ),
    (
        "entertainment",
        "Anime Lounge",
        "🌸",
        "Seasonal anime discussion and recommendations.",
        "entertainment",
        "130k",
    ),
    (
        "scitech",
        "Rustaceans",
        "🦀",
        "Rust programming help, crates and show-and-tell.",
        "scitech",
        "92k",
    ),
    (
        "scitech",
        "WebAssembly Hub",
        "⚙️",
        "WASM news, tooling and demos.",
        "scitech",
        "38k",
    ),
    (
        "scitech",
        "Homelab",
        "🖥️",
        "Self-hosting, servers and networking.",
        "scitech",
        "77k",
    ),
    (
        "education",
        "Study Together",
        "📚",
        "Focus rooms, Pomodoro timers and notes.",
        "education",
        "54k",
    ),
    (
        "education",
        "Math & Physics",
        "📐",
        "Homework help and interesting problems.",
        "education",
        "31k",
    ),
    (
        "student",
        "Campus Life",
        "🏫",
        "Find classmates and study buddies.",
        "student",
        "26k",
    ),
];
const DISCOVER_APPS: &[(&str, &str, &str, &str)] = &[
    (
        "Watch Together",
        "📺",
        "Watch YouTube videos together, in sync.",
        "Activity",
    ),
    (
        "Poker Night",
        "🃏",
        "Friendly Texas Hold'em with your server.",
        "Game",
    ),
    ("Sketch Heads", "🎨", "Draw and guess with friends.", "Game"),
    (
        "Chess in the Park",
        "♟️",
        "Play chess with spectators.",
        "Game",
    ),
    (
        "Gartic Phone",
        "📞",
        "The telephone game with drawings.",
        "Game",
    ),
    (
        "Wordle Together",
        "🟩",
        "Guess the word with your server.",
        "Game",
    ),
    ("Fishing Frenzy", "🎣", "Cast, catch and compete.", "Game"),
    (
        "Rust Playground",
        "🦀",
        "Run Rust and WASM snippets in chat.",
        "Utility",
    ),
];

pub fn discover_description(cat: &str, name: &str) -> String {
    DISCOVER_SERVERS
        .iter()
        .find(|(_, n, _, _, _, _)| *n == name)
        .map(|(_, _, _, d, _, _)| d.to_string())
        .unwrap_or_else(|| format!("A community server for {}.", cat_label(cat)))
}

pub fn quest_reward(id: &str) -> i64 {
    match id {
        "aniimo" => 700,
        "ark" => 450,
        "royal" => 350,
        "exoplanet" => 500,
        "nintendo" => 600,
        "dune" => 550,
        "ironman" => 800,
        "zenless" => 400,
        "roblox" => 300,
        _ => 0,
    }
}

pub fn discover_html(app: &App) -> String {
    let tabs = [
        ("servers", "Servers", "compass"),
        ("apps", "Apps", "apps"),
        ("quests", "Quests", "star"),
    ];
    let side: String = tabs.iter().map(|(k, l, ic)| format!("<button class=\"ccx-nav-btn{}\" type=\"button\" data-act=\"discover-tab\" data-id=\"{}\">{}<span>{}</span></button>", if app.discover_tab == *k { " on" } else { "" }, k, data::icon_w(ic, 18), l)).collect();
    let body = match app.discover_tab.as_str() {
        "apps" => discover_apps(app),
        "quests" => quests_body(app),
        _ => discover_servers(app),
    };
    format!(
        "<div class=\"ccx-backdrop\" data-act=\"close-layer\" style=\"padding:0\"><div data-act=\"noop\" style=\"width:100%;height:100%;display:flex;background:var(--chat)\"><aside class=\"ccx-shop-side\"><div class=\"ccx-row\" style=\"padding:4px 8px 12px\"><b style=\"color:var(--header);flex:1;font-size:16px\">Discover</b><button class=\"ico-btn\" type=\"button\" data-act=\"close-layer\" aria-label=\"Close\">{}</button></div><button class=\"ccx-nav-btn\" type=\"button\" data-act=\"home\">{}<span>Home</span></button>{}</aside><div class=\"ccx-set-main\"><div style=\"padding:22px 28px;max-width:1080px;margin:0 auto\">{}</div></div></div></div>",
        data::icon_w("x", 20), data::icon_w("chat", 18), side, body
    )
}

fn discover_servers(app: &App) -> String {
    let ql = app.discover_query.to_lowercase();
    let mut h = format!("<div class=\"ccx-row\" style=\"margin-bottom:14px\"><div class=\"ccx-grow\"><h1 style=\"font-size:23px;color:var(--header);margin:0\">Find your community</h1><span class=\"ccx-muted\">From gaming to music, study groups and open source.</span></div><input class=\"ccx-input\" id=\"discoverSearch\" placeholder=\"Search servers\" value=\"{}\" style=\"max-width:220px\"><button class=\"btn brand sm\" type=\"button\" data-act=\"discover-search\">Search</button></div>", esc(&app.discover_query));
    let cats: Vec<(&str, &str)> = vec![("all", "All")];
    let _ = cats;
    let list: Vec<_> = DISCOVER_SERVERS
        .iter()
        .filter(|(_, name, _, desc, _, _)| {
            ql.is_empty() || name.to_lowercase().contains(&ql) || desc.to_lowercase().contains(&ql)
        })
        .collect();
    h.push_str("<div class=\"ccx-grid\" style=\"grid-template-columns:repeat(auto-fill,minmax(280px,1fr))\">");
    for (cat, name, emoji, desc, _, members) in &list {
        let sid = format!(
            "disc-{}",
            name.to_lowercase()
                .replace(|c: char| !c.is_ascii_alphanumeric(), "-")
        );
        let exists = app.state.server(&sid).is_some();
        h.push_str(&format!(
            "<div class=\"ccx-card\" style=\"padding:14px\"><div class=\"ccx-row\" style=\"align-items:flex-start\"><span style=\"width:44px;height:44px;border-radius:50%;background:var(--accent);display:grid;place-items:center;font-size:22px;flex:0 0 44px\">{emoji}</span><div class=\"ccx-grow\" style=\"min-width:0\"><b style=\"color:var(--header);font-size:15px;display:block\">{name}</b><span class=\"ccx-muted\" style=\"font-size:12px\">{} · {} members</span></div></div><p class=\"ccx-muted\" style=\"min-height:38px\">{desc}</p><div class=\"ccx-row\"><span class=\"ccx-pill\">{}</span><span class=\"ccx-grow\"></span><button class=\"btn {} sm\" type=\"button\" data-act=\"{}\" data-id=\"{}\" data-cat=\"{}\" data-name=\"{}\" data-emoji=\"{}\">{}</button></div></div>",
            cat_label(cat), members, cat_label(cat),
            if exists { "grey" } else { "brand" },
            if exists { "open-server" } else { "discover-join" },
            esc(&sid), esc(cat), esc(name), esc(emoji),
            if exists { "Open" } else { "Join Server" }
        ));
    }
    h.push_str("</div>");
    if list.is_empty() {
        h.push_str("<div class=\"ccx-empty\"><span class=\"emoji\">🔍</span><b>No servers match your search</b></div>");
    }
    h.push_str("<p class=\"ccx-muted\" style=\"font-size:12px;margin-top:14px\">Joining creates a local Classic server with starter channels. Online mode syncs servers you create while signed in.</p>");
    h
}

fn cat_label(cat: &str) -> &'static str {
    match cat {
        "gaming" => "Gaming",
        "music" => "Music",
        "entertainment" => "Entertainment",
        "scitech" => "Science & Tech",
        "education" => "Education",
        _ => "Student",
    }
}

fn discover_apps(_app: &App) -> String {
    let mut h = String::from("<h1 style=\"font-size:23px;color:var(--header);margin-bottom:4px\">App Directory</h1><p class=\"ccx-muted\" style=\"margin-bottom:14px\">Activities you can launch in voice channels. Demo launchers — no external game is loaded.</p><div class=\"ccx-grid\">");
    for (name, emoji, desc, kind) in DISCOVER_APPS {
        h.push_str(&format!(
            "<div class=\"ccx-card\" style=\"padding:14px\"><div class=\"ccx-row\"><span style=\"font-size:36px\">{emoji}</span><div><b style=\"color:var(--header);display:block\">{name}</b><span class=\"ccx-pill\">{kind}</span></div></div><p class=\"ccx-muted\" style=\"min-height:36px\">{desc}</p><button class=\"btn brand sm\" type=\"button\" data-act=\"launch-app\" data-id=\"{}\" data-emoji=\"{}\" data-desc=\"{}\">Launch</button></div>",
            esc(name), emoji, esc(desc)
        ));
    }
    h.push_str("</div>");
    h
}

// ---- Shared full-page helpers (Nitro, Quests, What's New, Events, Boosts) ----

fn fmt_num(n: i64) -> String {
    let neg = n < 0;
    let s = n.unsigned_abs().to_string();
    let mut out = String::new();
    for (i, ch) in s.chars().enumerate() {
        if i > 0 && (s.len() - i).is_multiple_of(3) {
            out.push(',');
        }
        out.push(ch);
    }
    if neg {
        format!("-{}", out)
    } else {
        out
    }
}

fn orb_svg() -> &'static str {
    r#"<svg class="orb-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 6.5 16.5 12 12 17.5 7.5 12Z" fill="currentColor"/></svg>"#
}

fn pending_in_count(app: &App) -> usize {
    app.state
        .pending
        .iter()
        .filter(|p| p.get("dir").and_then(|v| v.as_str()) == Some("in"))
        .count()
}

fn page_tb(icon: &str, title: &str, close_label: &str) -> String {
    format!(
        r#"<div class="shop-tb"><div class="stb-title">{ico}<span>{title}</span></div><div class="stb-right"><button class="shop-tb-btn" type="button" data-act="inbox" aria-label="Inbox" data-tip="Inbox">{inbox}</button><button class="shop-tb-btn" type="button" data-act="help" aria-label="Help" data-tip="Help">{help}</button><button class="shop-tb-btn" type="button" data-act="close-layer" aria-label="{cl}" data-tip="Close">{x}</button></div></div>"#,
        ico = data::icon_w(icon, 16),
        title = esc(title),
        inbox = data::icon_w("inbox", 18),
        help = data::icon_w("help", 18),
        cl = esc(close_label),
        x = data::icon_w("x", 18),
    )
}

fn page_side(active: &str, items: &[(&str, &str, &str, &str)]) -> String {
    let mut h = String::from(r#"<aside class="shop-side hub-side" aria-label="Menu">"#);
    for (key, label, icon, act) in items {
        h.push_str(&format!(
            r#"<button class="shop-side-btn{on}" type="button" data-act="{act}">{ico}<span style="flex:1">{label}</span></button>"#,
            on = if active == *key { " on" } else { "" },
            act = act,
            ico = data::icon_w(icon, 20),
            label = esc(label),
        ));
    }
    h.push_str("</aside>");
    h
}

fn hub_side(active: &str, pending_in: usize) -> String {
    let badge = if pending_in > 0 {
        format!(r#"<span class="badge">{pending_in}</span>"#)
    } else {
        String::new()
    };
    let new_tag = r#"<span class="hub-new">NEW</span>"#;
    let b = |k: &str, icon: &str, label: &str, act: &str, tail: &str| {
        format!(
            r#"<button class="shop-side-btn{on}" type="button" data-act="{act}">{ico}<span style="flex:1">{label}</span>{tail}</button>"#,
            on = if active == k { " on" } else { "" },
            act = act,
            ico = data::icon_w(icon, 20),
            label = esc(label),
            tail = tail,
        )
    };
    format!(
        r#"<aside class="shop-side hub-side" aria-label="Menu">{}{}{}{}{}</aside>"#,
        b("friends", "friends", "Friends", "home", ""),
        b("requests", "mail", "Message Requests", "inbox", &badge),
        b("nitro", "rocket", "Nitro", "nitro", new_tag),
        b("shop", "gift", "Shop", "shop", ""),
        b("quests", "star", "Quests", "quests", new_tag),
    )
}

fn hub_frame(tb: String, side: String, tabs: String, body: String, scroll_id: &str) -> String {
    format!(
        r#"<div class="shop-view hub-view" data-act="noop">{tb}<div class="shop-shell">{side}<div class="shop-main hub-main"><div class="hub-tabs">{tabs}</div><div class="hub-scroll" id="{sid}">{body}</div></div></div></div>"#,
        tb = tb,
        side = side,
        tabs = tabs,
        sid = scroll_id,
        body = body,
    )
}

// ---- What's New page ----

pub fn news_html(_app: &App) -> String {
    let version = data::value("APP_VERSION")
        .as_str()
        .unwrap_or("2.8")
        .to_string();
    let entries = data::arr("CHANGELOG");
    let latest = entries.first().cloned().unwrap_or(Value::Null);
    let older: Vec<Value> = entries.iter().skip(1).cloned().collect();
    let mut body = format!(
        r#"<h2 style="font-size:24px;font-weight:800;color:var(--header);margin:0">What's New <span class="wn-ver">v{}</span></h2><p class="wn-lead">Every update lists what was added, changed and fixed. Newest update is at the top.</p>"#,
        esc(&version)
    );
    if !latest.is_null() {
        body.push_str(&news_entry_html(&latest));
    }
    if !older.is_empty() {
        body.push_str(r#"<div class="wn-old-h">Earlier updates</div>"#);
        for e in &older {
            let v = e.get("version").and_then(|x| x.as_str()).unwrap_or("");
            let title = e.get("title").and_then(|x| x.as_str()).unwrap_or("");
            body.push_str(&format!(
                r#"<details class="wn-old"><summary><span>{}</span><small>v{}</small></summary>{}</details>"#,
                esc(title),
                esc(v),
                news_entry_html(e)
            ));
        }
    }
    let side = page_side(
        "news",
        &[
            ("news", "What's New", "megaphone", "news"),
            ("nitro", "Nitro Home", "rocket", "nitro"),
            ("shop", "Shop", "gift", "shop"),
            ("quests", "Quests", "star", "quests"),
        ],
    );
    let tabs = r#"<button class="hub-tab on" type="button">What's New</button><span class="grow"></span><button class="btn grey sm" type="button" data-act="close-layer">Close</button>"#.to_string();
    hub_frame(
        page_tb("megaphone", "What's New", "Close What's New"),
        side,
        tabs,
        body,
        "hubScroll",
    )
}

fn news_entry_html(e: &Value) -> String {
    let title = e.get("title").and_then(|x| x.as_str()).unwrap_or("");
    let v = e.get("version").and_then(|x| x.as_str()).unwrap_or("");
    let date = e.get("date").and_then(|x| x.as_str()).unwrap_or("");
    let mut secs = String::new();
    for (key, label) in [
        ("added", "Added"),
        ("changed", "Changed"),
        ("removed", "Removed"),
        ("fixed", "Fixed"),
    ] {
        if let Some(items) = e.get(key).and_then(|x| x.as_array()) {
            if items.is_empty() {
                continue;
            }
            let mut lis = String::new();
            for it in items {
                if let Some(s) = it.as_str() {
                    lis.push_str(&format!("<li>{}</li>", esc(s)));
                }
            }
            secs.push_str(&format!(
                r#"<div class="wn-sec wn-{key}"><span class="wn-tag">{label}</span><ul class="wn-list">{lis}</ul></div>"#
            ));
        }
    }
    let date_txt = if date.is_empty() {
        String::new()
    } else {
        format!(" · {}", esc(date))
    };
    format!(
        r#"<div class="embed wn-card" style="--ec:var(--accent);max-width:none"><div class="e-main"><div class="e-title">{}</div><div class="wn-meta">Version {}{}</div>{}</div><span></span></div>"#,
        esc(title),
        esc(v),
        date_txt,
        secs
    )
}

pub fn quest_orbs(app: &App) -> i64 {
    app.state
        .extra
        .get("quests")
        .and_then(|q| q.get("orbs"))
        .and_then(|v| v.as_i64())
        .unwrap_or(430)
}

fn quests_list(app: &App) -> Vec<Value> {
    let accepted: Vec<String> = app
        .state
        .extra
        .get("quests")
        .and_then(|q| q.get("accepted"))
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|x| x.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    let done: Vec<String> = app
        .state
        .extra
        .get("quests")
        .and_then(|q| q.get("done"))
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|x| x.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    let base = [
        (
            "aniimo",
            "ANIIMO",
            "🌀",
            "ANIIMO SEASON 2 QUEST",
            "Play ANIIMO for 30 minutes and claim 700 Orbs plus an exclusive avatar decoration.",
            "Play Now",
            "PC",
            700,
            "#7c3aed",
        ),
        (
            "ark",
            "ARK: Survival Ascended",
            "🦖",
            "ARK: SURVIVAL ASCENDED QUEST",
            "Tame a creature and survive a night in ARK to earn 450 Orbs.",
            "Play Now",
            "PC",
            450,
            "#d97706",
        ),
        (
            "royal",
            "Royal Kingdom",
            "👑",
            "ROYAL KINGDOM PUZZLE QUEST",
            "Clear 15 levels in Royal Kingdom to claim 350 Orbs.",
            "Install",
            "Mobile",
            350,
            "#ec4899",
        ),
        (
            "exoplanet",
            "Audible's Exoplanet",
            "🪐",
            "EXOPLANET VIDEO QUEST",
            "Watch a 3 minute preview of Exoplanet to earn 500 Orbs.",
            "Watch Video",
            "Web",
            500,
            "#f59e0b",
        ),
        (
            "nintendo",
            "Power Up Your Play",
            "🎮",
            "POWER UP YOUR PLAY QUEST",
            "Play any Nintendo Switch game for 45 minutes to claim 600 Orbs.",
            "Play Now",
            "Console",
            600,
            "#ef4444",
        ),
        (
            "dune",
            "Dune: Part Three",
            "🏜️",
            "DUNE: PART THREE VIDEO QUEST",
            "Watch two Dune: Part Three trailers to earn 550 Orbs.",
            "Watch Video",
            "Web",
            550,
            "#eab308",
        ),
        (
            "ironman",
            "Marvel's Iron Man",
            "🦾",
            "MARVEL'S IRON MAN VIDEO QUEST",
            "Watch the Iron Man gameplay reveal and claim 800 Orbs.",
            "Watch Video",
            "Web",
            800,
            "#f97316",
        ),
        (
            "zenless",
            "Zenless Zone Zero",
            "🏙️",
            "ZENLESS ZONE ZERO QUEST",
            "Complete a daily commission in Zenless Zone Zero for 400 Orbs.",
            "Play Now",
            "PC",
            400,
            "#84cc16",
        ),
        (
            "roblox",
            "Roblox",
            "🧱",
            "ROBLOX CREATOR QUEST",
            "Play any Roblox experience for 20 minutes to claim 300 Orbs.",
            "Play Now",
            "PC",
            300,
            "#b91c1c",
        ),
    ];
    base.iter().map(|(id, name, emoji, title, desc, action, platform, orbs, color)| json!({
        "id": id, "name": name, "emoji": emoji, "title": title, "desc": desc, "action": action, "platform": platform, "orbs": orbs, "color": color,
        "accepted": accepted.contains(&id.to_string()), "done": done.contains(&id.to_string())
    })).collect()
}

// ---- Quests page ----

fn quest_card(q: &Value) -> String {
    let id = q.get("id").and_then(|v| v.as_str()).unwrap_or("");
    let name = q.get("name").and_then(|v| v.as_str()).unwrap_or("");
    let emoji = q.get("emoji").and_then(|v| v.as_str()).unwrap_or("🎮");
    let title = q.get("title").and_then(|v| v.as_str()).unwrap_or("");
    let desc = q.get("desc").and_then(|v| v.as_str()).unwrap_or("");
    let action = q
        .get("action")
        .and_then(|v| v.as_str())
        .unwrap_or("Play Now");
    let platform = q.get("platform").and_then(|v| v.as_str()).unwrap_or("");
    let orbs = q.get("orbs").and_then(|v| v.as_i64()).unwrap_or(0);
    let color = q.get("color").and_then(|v| v.as_str()).unwrap_or("#5865f2");
    let accepted = q.get("accepted").and_then(|v| v.as_bool()).unwrap_or(false);
    let done = q.get("done").and_then(|v| v.as_bool()).unwrap_or(false);
    let accept_btn = if done {
        r#"<button class="quest-accept on" type="button" disabled>Completed ✓</button>"#.to_string()
    } else if accepted {
        format!(
            r#"<button class="quest-accept" type="button" data-act="quest-complete" data-id="{}">Claim {} Orbs</button>"#,
            esc(id),
            fmt_num(orbs)
        )
    } else {
        format!(
            r#"<button class="quest-accept" type="button" data-act="quest-accept" data-id="{}">Accept Quest</button>"#,
            esc(id)
        )
    };
    let play_msg =
        format!("{action} is a demo in ChudCord Classic. Accept the quest, then claim your Orbs.");
    format!(
        r#"<article class="quest-card{acc}"><div class="quest-art" style="--q1:{color};--q2:#111827"><span class="quest-emoji">{emoji}</span><span class="quest-game">{name}</span><span class="quest-ends">Ends 12/31</span><span class="quest-orb-mark">{orb}</span></div><div class="quest-body"><div class="quest-pub"><span class="quest-pub-ic">{emoji}</span><span class="quest-pub-name">{platform} · {action}</span></div><div class="quest-reward"><span class="quest-reward-ic">{orb}</span><div><b>{orbs} Orbs</b><small>{sub}</small></div><span class="quest-reward-deco">🎨</span></div><h3 class="quest-title">{title}</h3><p class="quest-desc">{desc}</p><div class="quest-foot">{accept}<button class="quest-play" type="button" data-act="toast" data-icon="🎮" data-msg="{play_msg}">{action}</button></div></div></article>"#,
        acc = if accepted || done { " accepted" } else { "" },
        color = esc(color),
        emoji = emoji,
        name = esc(name),
        orb = orb_svg(),
        platform = esc(platform),
        action = esc(action),
        orbs = fmt_num(orbs),
        sub = if done { "Claimed" } else { "Quest reward" },
        title = esc(title),
        desc = esc(desc),
        accept = accept_btn,
        play_msg = esc(&play_msg),
    )
}

fn quests_body(app: &App) -> String {
    let list = quests_list(app);
    let cards: String = list.iter().map(quest_card).collect();
    format!(
        r#"<div class="quest-head"><div class="ccx-grow"><h1 style="font-size:23px;color:var(--header);margin:0">Quests</h1><span class="ccx-muted">Complete quests to earn Orbs. Demo quests do not launch real games.</span></div><span class="quest-orbs" data-tip="Orbs">{orb}<span>{orbs}</span></span></div><div class="quest-grid">{cards}</div><div class="ccx-row" style="margin-top:14px"><button class="btn brand sm" type="button" data-act="quests">Open the Quests page</button></div>"#,
        orb = orb_svg(),
        orbs = fmt_num(quest_orbs(app)),
        cards = cards,
    )
}

pub fn quests_html(app: &App) -> String {
    let list = quests_list(app);
    let done_n = list
        .iter()
        .filter(|q| q.get("done").and_then(|v| v.as_bool()).unwrap_or(false))
        .count();
    let tab = if app.quests_tab == "claimed" {
        "claimed"
    } else {
        "all"
    };
    let orb = orb_svg();
    let orbs = fmt_num(quest_orbs(app));
    let tabs = format!(
        r#"<button class="hub-tab{on_all}" type="button" data-act="quest-tab" data-id="all">All Quests</button><button class="hub-tab{on_claimed}" type="button" data-act="quest-tab" data-id="claimed">Claimed Quests ({done_n})</button><span class="grow"></span><div class="quest-orbs" data-tip="Orbs">{orb}<span>{orbs}</span></div>"#,
        on_all = if tab == "all" { " on" } else { "" },
        on_claimed = if tab == "claimed" { " on" } else { "" },
        done_n = done_n,
        orb = orb,
        orbs = orbs,
    );
    let body = if tab == "claimed" {
        let done: Vec<Value> = list
            .iter()
            .filter(|q| q.get("done").and_then(|v| v.as_bool()).unwrap_or(false))
            .cloned()
            .collect();
        if done.is_empty() {
            format!(
                r#"<div class="quest-empty"><div class="quest-empty-art"><span class="qe-orb" style="color:#a78bfa;width:52px;height:52px">{orb}</span></div><h2>You haven't completed any Quests yet!</h2><p>Accept a Quest and play games to earn Orbs for the Shop.</p><button class="btn" type="button" data-act="quest-tab" data-id="all">See all Quests</button></div>"#,
                orb = orb_svg()
            )
        } else {
            let cards: String = done.iter().map(quest_card).collect();
            format!(
                r#"<h2 class="quest-h" style="margin-bottom:12px">Claimed Quests</h2><div class="quest-grid">{}</div>"#,
                cards
            )
        }
    } else {
        let avail: Vec<Value> = list
            .iter()
            .filter(|q| !q.get("done").and_then(|v| v.as_bool()).unwrap_or(false))
            .cloned()
            .collect();
        let earn: i64 = avail
            .iter()
            .filter_map(|q| q.get("orbs").and_then(|v| v.as_i64()))
            .sum();
        let cards: String = avail.iter().map(quest_card).collect();
        format!(
            r#"<div class="quest-head"><h2 class="quest-h">Available Quests</h2><span class="grow"></span><span class="quest-filter">{orb} {earn} Orbs to earn</span></div><div class="quest-grid">{cards}</div>"#,
            orb = orb_svg(),
            earn = fmt_num(earn),
            cards = cards,
        )
    };
    hub_frame(
        page_tb("star", "Quests", "Close Quests"),
        hub_side("quests", pending_in_count(app)),
        tabs,
        body,
        "hubScroll",
    )
}

// ---- Nitro page ----

fn nitro_bill_toggle(app: &App) -> String {
    format!(
        r#"<div class="nitro-billtoggle"><button type="button" class="{mon}" data-act="nitro-bill" data-id="monthly">Monthly</button><button type="button" class="{yr}" data-act="nitro-bill" data-id="yearly">Yearly <span>Save 16%</span></button></div>"#,
        mon = if app.nitro_yearly { "" } else { "on" },
        yr = if app.nitro_yearly { "on" } else { "" },
    )
}

fn nitro_plan_grid(app: &App) -> String {
    let y = app.nitro_yearly;
    let check = data::icon_w("check", 14);
    let basic_price = if y { "$29.99" } else { "$2.99" };
    let full_price = if y { "$99.99" } else { "$9.99" };
    let per = if y { "per year" } else { "per month" };
    let basic = [
        "Profile theme",
        "Avatar decorations & nameplates",
        "Custom emoji everywhere",
        "Bigger uploads",
        "Custom app icons",
    ];
    let full = [
        "Everything in Nitro Basic",
        "2 Server Boosts included",
        "Animated avatar & profile banner",
        "Profile effects, frames & name styles",
        "HD streaming & 500 MB uploads",
        "Access to all Nitro collectibles",
    ];
    let basic_li: String = basic
        .iter()
        .map(|p| format!("<li>{} {}</li>", check, esc(p)))
        .collect();
    let full_li: String = full
        .iter()
        .map(|p| format!("<li>{} {}</li>", check, esc(p)))
        .collect();
    format!(
        r#"<div class="nitro-plan-grid"><article class="nitro-plan basic"><header><span class="np-badge">Basic</span><h3>Nitro Basic</h3><p>For showing off your style with a few extra perks.</p></header><div class="np-price"><b>{basic_price}</b><span>{per}</span></div><ul>{basic_li}</ul><button class="btn grey full" type="button" data-act="toast" data-icon="💎" data-msg="Nitro Basic is a demo in ChudCord Classic. No payment is collected.">Subscribe</button></article><article class="nitro-plan fullplan"><header><span class="np-badge np-nitro">Nitro</span><h3>Nitro</h3><p>The full experience with every way to stand out.</p></header><div class="np-price"><b>{full_price}</b><span>{per}</span></div><ul>{full_li}</ul><button class="btn full st-nitro-cta2" type="button" data-act="toast" data-icon="💎" data-msg="Nitro is a demo in ChudCord Classic. No payment is collected.">Subscribe</button></article></div>"#,
        basic_price = basic_price,
        full_price = full_price,
        per = per,
        basic_li = basic_li,
        full_li = full_li,
    )
}

fn nitro_table() -> String {
    let rows = [
        ("Profile theme", "✓", "✓"),
        ("Avatar decorations & nameplates", "✓", "✓"),
        ("Custom emoji everywhere", "✓", "✓"),
        ("Bigger uploads", "50 MB", "500 MB"),
        ("Animated avatar & banner", "—", "✓"),
        ("Profile effects & frames", "—", "✓"),
        ("Server Boosts included", "—", "2"),
        ("HD streaming", "—", "✓"),
    ];
    let mut tr = String::new();
    for (n, a, b) in rows {
        tr.push_str(&format!(
            r#"<tr><td>{}</td><td>{}</td><td class="{}">{}</td></tr>"#,
            esc(n),
            a,
            if b == "✓" { "yes" } else { "" },
            b
        ));
    }
    format!(
        r#"<div class="nitro-table-wrap"><table class="nitro-table"><thead><tr><th>Perks</th><th>Basic</th><th>Nitro</th></tr></thead><tbody>{}</tbody></table></div>"#,
        tr
    )
}

pub fn gift_tiers() -> [(&'static str, &'static str, &'static str, &'static str); 3] {
    [
        ("1", "1 Month", "$4.99", "🎁"),
        ("3", "3 Months", "$13.99", "💝"),
        ("12", "1 Year", "$49.99", "💎"),
    ]
}

pub fn gift_tier(id: &str) -> (&'static str, &'static str, &'static str, &'static str) {
    gift_tiers()
        .into_iter()
        .find(|t| t.0 == id)
        .unwrap_or(("1", "1 Month", "$4.99", "🎁"))
}

fn nitro_gift_cards() -> String {
    gift_tiers()
        .iter()
        .map(|(id, l, p, e)| {
            format!(
                r#"<button type="button" class="nitro-gift-card" data-act="nitro-gift" data-id="{}"><span class="emoji">{}</span><b>{}</b><small>{}</small></button>"#,
                id, e, l, p
            )
        })
        .collect()
}

fn gift_row(g: &Value) -> String {
    let name = g.get("toName").and_then(|v| v.as_str()).unwrap_or("Friend");
    let months = g.get("months").and_then(|v| v.as_str()).unwrap_or("1");
    let (_, label, price, emoji) = gift_tier(months);
    let note = g.get("note").and_then(|v| v.as_str()).unwrap_or("");
    let at = g.get("at").and_then(|v| v.as_f64()).unwrap_or(0.0);
    let note_html = if note.is_empty() {
        String::new()
    } else {
        format!(
            r#"<span class="ccx-muted" style="font-size:12px">“{}”</span>"#,
            esc(note)
        )
    };
    format!(
        r#"<div class="ccx-card" style="flex-direction:row;align-items:center;gap:10px;padding:10px 12px"><span style="font-size:22px;flex:0 0 auto">{emoji}</span><div class="ccx-gift-info"><b>To {name} · Nitro {label} <span class="ccx-muted" style="font-weight:400">({price})</span></b>{note_html}</div><span class="ccx-muted" style="font-size:11px;flex:0 0 auto">{when}</span></div>"#,
        emoji = emoji,
        name = esc(name),
        label = esc(label),
        price = esc(price),
        note_html = note_html,
        when = esc(&data::fmt_relative(at)),
    )
}

fn gifts_sent_html(app: &App) -> String {
    let st = studio_data(app);
    let arr = st
        .get("gifts")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    if arr.is_empty() {
        return String::new();
    }
    let total = st
        .get("giftingSent")
        .and_then(|v| v.as_u64())
        .unwrap_or(arr.len() as u64);
    let rows: String = arr.iter().rev().take(6).map(gift_row).collect();
    let more = if total > 6 {
        format!(
            " Showing the latest 6 of {}. Manage all gifts in Settings > Gift Inventory.",
            total
        )
    } else {
        String::new()
    };
    format!(
        r#"<section class="nitro-section"><h2 class="hub-h1" style="font-size:18px">Gifts you sent <span class="ccx-muted" style="font-size:13px;font-weight:500">({total})</span></h2><p class="hub-lead">Nitro gifts you sent to friends. Demo only: nothing was charged and no gift was delivered.{more}</p><div class="ccx-stack">{rows}</div></section>"#,
        total = total,
        more = more,
        rows = rows,
    )
}

fn nitro_home_body(app: &App) -> String {
    let st = studio_data(app);
    let since = st
        .get("nitroSince")
        .and_then(|v| v.as_str())
        .unwrap_or("2026-08-07");
    let gift_ic = data::icon_w("gift", 16);
    format!(
        r#"<section class="nitro-hero"><div class="nh-copy"><span class="nh-kicker">NITRO</span><h2>Give the gift of Nitro</h2><p>Make someone's day with a gift subscription. They get animated avatars, profile themes, bigger uploads, 2 Server Boosts and more.</p><div class="nh-acts"><button class="btn" type="button" data-act="nitro-gift">{gift_ic} Gift Nitro</button><button class="btn grey" type="button" data-act="nitro-tab" data-id="compare">Compare plans</button></div></div><div class="nh-art"><span class="nh-orb o1">🔮</span><span class="nh-orb o2">🎁</span><span class="nh-orb o3">💎</span><span class="nh-shine"></span></div></section><section class="nitro-section" id="nitroPlans"><div class="nitro-plans-head"><div><span class="nh-kicker">CHOOSE YOUR PLAN</span><h2>Pick the Nitro that fits you</h2></div>{bill}</div>{plans}</section><section class="nitro-section" id="nitroCompare"><h2 class="hub-h1">Compare plans</h2>{table}</section><section class="nitro-section nitro-gift-sec"><div class="nitro-gift-copy"><h2>Give the gift of Nitro</h2><p>Nitro makes a great gift for friends, servers and communities. Pick a length, add a note and send it their way.</p><button class="btn" type="button" data-act="nitro-gift">Send a Gift</button></div><div class="nitro-gift-cards">{cards}</div></section>{sent}<p class="hub-fineprint">Demo Nitro member since <b>{since}</b>. Nitro is shown for demonstration only. ChudCord never asks for payment, and no purchase is ever made.</p><div class="ccx-row" style="justify-content:center;margin-top:12px"><button class="btn grey sm" type="button" data-act="studio">Open Profile Studio</button><button class="btn grey sm" type="button" data-act="shop">Open Shop</button><button class="btn grey sm" type="button" data-act="boost">Server Boosts</button></div>"#,
        gift_ic = gift_ic,
        bill = nitro_bill_toggle(app),
        plans = nitro_plan_grid(app),
        table = nitro_table(),
        cards = nitro_gift_cards(),
        sent = gifts_sent_html(app),
        since = esc(since),
    )
}

fn nitro_new_body() -> String {
    let cards = [
        ("n1", "🎁", "Give the gift of Nitro", "Send 1 month, 3 months or a full year of Nitro to a friend. They get the perks, you get the Gifting Badge.", r#"<button class="btn sm" type="button" data-act="nitro-gift">Gift Nitro</button>"#),
        ("n2", "🖼️", "Profile frames & effects", "Wrap your profile in animated frames, effects and nameplates. New drops arrive in the Shop every week.", r#"<button class="btn sm grey" type="button" data-act="shop">Open Shop</button>"#),
        ("n3", "🔮", "Introducing ChudCord Orbs", "Earn Orbs by completing Quests, then spend them on exclusive collectibles in the Orbs Shop.", r#"<button class="btn sm grey" type="button" data-act="quests">Go to Quests</button>"#),
    ];
    let grid: String = cards
        .iter()
        .map(|(cls, em, title, text, btn)| {
            format!(
                r#"<article class="hub-news-card {cls}"><span class="hn-emoji">{em}</span><h3>{title}</h3><p>{text}</p>{btn}</article>"#,
                cls = cls,
                em = em,
                title = esc(title),
                text = esc(text),
                btn = btn
            )
        })
        .collect();
    format!(
        r#"<h2 class="hub-h1">What's New with Nitro</h2><p class="hub-lead">Fresh perks, new collectibles and more ways to make your profile yours.</p><div class="hub-news-grid">{}</div><div class="ccx-row" style="margin-top:16px"><button class="btn grey sm" type="button" data-act="news">See all ChudCord updates</button></div>"#,
        grid
    )
}

fn nitro_best_body(app: &App) -> String {
    let mut cards = String::new();
    for (itype, n) in [
        ("profileEffect", 2usize),
        ("frame", 2),
        ("nameplate", 2),
        ("deco", 2),
    ] {
        for it in collect_shop(itype)
            .into_iter()
            .filter(|i| i.id != "none")
            .take(n)
        {
            let name = cosmetic_name(itype, &it.id);
            cards.push_str(&shop_card(app, itype, &it.id, &name));
        }
    }
    format!(
        r#"<h2 class="hub-h1">Best of Nitro</h2><p class="hub-lead">The most-loved collectibles from the Shop. Free to try in this demo.</p><div class="ccx-grid">{}</div>"#,
        cards
    )
}

pub fn nitro_html(app: &App) -> String {
    let tabs_def = [
        ("home", "Home"),
        ("new", "What's New"),
        ("best", "Best of Nitro"),
        ("plans", "Plans"),
        ("compare", "Compare"),
    ];
    let mut tabs: String = tabs_def
        .iter()
        .map(|(k, l)| {
            format!(
                r#"<button class="hub-tab{on}" type="button" data-act="nitro-tab" data-id="{k}">{l}</button>"#,
                on = if app.nitro_tab == *k { " on" } else { "" },
                k = k,
                l = l
            )
        })
        .collect();
    tabs.push_str(&format!(
        r#"<span class="grow"></span><button class="hub-gift-btn" type="button" data-act="nitro-gift">{}{}</button>"#,
        data::icon_w("gift", 16),
        " Gift Nitro"
    ));
    let body = match app.nitro_tab.as_str() {
        "new" => nitro_new_body(),
        "best" => nitro_best_body(app),
        "plans" => format!(
            r#"<div class="nitro-plans-head"><div><span class="nh-kicker">CHOOSE YOUR PLAN</span><h2>Pick the Nitro that fits you</h2></div>{}</div>{}<p class="hub-fineprint">Nitro is shown for demonstration only. ChudCord never asks for payment, and no purchase is ever made.</p>"#,
            nitro_bill_toggle(app),
            nitro_plan_grid(app)
        ),
        "compare" => format!("<h2 class=\"hub-h1\">Compare plans</h2><p class=\"hub-lead\">Every perk side by side. Prices are demo only.</p>{}", nitro_table()),
        _ => nitro_home_body(app),
    };
    hub_frame(
        page_tb("rocket", "Nitro", "Close Nitro"),
        hub_side("nitro", pending_in_count(app)),
        tabs,
        body,
        "hubScroll",
    )
}

// ---- Events page ----

fn event_rel(start: f64, live: bool) -> String {
    if live {
        return "Happening now".into();
    }
    let diff = (start - data::now_ms()) / 1000.0;
    if diff <= 0.0 {
        "Started".into()
    } else if diff < 3600.0 {
        format!("in {}m", ((diff / 60.0) as i64).max(1))
    } else if diff < 86400.0 {
        format!("in {}h", (diff / 3600.0) as i64)
    } else {
        format!("in {}d", (diff / 86400.0) as i64)
    }
}

fn event_card(ev: &Value) -> String {
    let eid = ev.get("id").and_then(|v| v.as_str()).unwrap_or("");
    let title = ev.get("title").and_then(|v| v.as_str()).unwrap_or("Event");
    let desc = ev.get("desc").and_then(|v| v.as_str()).unwrap_or("");
    let loc = ev.get("loc").and_then(|v| v.as_str()).unwrap_or("");
    let start = ev.get("start").and_then(|v| v.as_f64()).unwrap_or(0.0);
    let live = ev.get("live").and_then(|v| v.as_bool()).unwrap_or(false);
    let attendees = ev
        .get("attendees")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let interested = attendees.iter().any(|a| a.as_str() == Some("you"));
    let ends = ev
        .get("end")
        .and_then(|v| v.as_f64())
        .unwrap_or(start + 3600000.0);
    let colors = [
        "#5865f2", "#7c3aed", "#0ea5e9", "#ec4899", "#f59e0b", "#23a55a",
    ];
    let hsum: usize = eid.bytes().map(|b| b as usize).sum();
    let color = colors[hsum % colors.len()];
    let cal = data::icon_w("calendar", 16);
    let pin = data::icon_w("pin", 16);
    let users_ic = data::icon_w("users", 16);
    let desc_html = if desc.trim().is_empty() {
        String::new()
    } else {
        format!(
            r#"<div class="ev-desc md">{}</div>"#,
            data::markdown(desc.trim(), &[], false)
        )
    };
    let live_btns = if live {
        format!(
            r#"<button class="btn grey sm" type="button" data-act="event-join" data-id="{id}">Join Voice</button><button class="btn grey sm" type="button" data-act="event-live" data-id="{id}">End Live</button>"#,
            id = esc(eid)
        )
    } else {
        format!(
            r#"<button class="btn grey sm" type="button" data-act="event-live" data-id="{id}">Start Live</button>"#,
            id = esc(eid)
        )
    };
    format!(
        r#"<div class="ev-card" style="--ec:{color}"><div class="ev-cover"><span class="ev-when{live_cls}">{cal} {when}</span><span class="ev-rel">{rel}</span>{live_tag}</div><div class="ev-body"><h3>{title}</h3>{desc_html}<div class="ev-loc">{pin}<span>{loc}</span></div><div class="ev-foot"><span class="ev-int">{users_ic} {n} interested</span><span style="flex:1"></span><button class="btn {rsvp_cls} sm" type="button" data-act="event-rsvp" data-id="{id}">{rsvp_label}</button>{live_btns}<button class="btn danger sm" type="button" data-act="event-delete" data-id="{id}">Delete</button></div></div></div>"#,
        color = color,
        live_cls = if live { " live" } else { "" },
        cal = cal,
        when = esc(&format!(
            "{} – {}",
            data::fmt_stamp(start, true),
            data::fmt_clock(ends, true)
        )),
        rel = esc(&event_rel(start, live)),
        live_tag = if live {
            r#"<span class="ev-live">LIVE</span>"#
        } else {
            ""
        },
        title = esc(title),
        desc_html = desc_html,
        pin = pin,
        loc = esc(loc),
        users_ic = users_ic,
        n = attendees.len(),
        rsvp_cls = if interested { "grey" } else { "brand" },
        id = esc(eid),
        rsvp_label = if interested {
            "Interested ✓"
        } else {
            "Interested"
        },
        live_btns = live_btns,
    )
}

pub fn events_html(app: &App) -> String {
    let Some(sid) = app.active_server.clone() else {
        return String::new();
    };
    let srv_name = app
        .state
        .server(&sid)
        .and_then(|s| s.get("name"))
        .and_then(|v| v.as_str())
        .unwrap_or("Server")
        .to_string();
    let mut events = render::server_events(app, &sid);
    events.sort_by(|a, b| {
        a.get("start")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0)
            .partial_cmp(&b.get("start").and_then(|v| v.as_f64()).unwrap_or(0.0))
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    let total = events.len();
    let live_n = events
        .iter()
        .filter(|e| e.get("live").and_then(|v| v.as_bool()).unwrap_or(false))
        .count();
    let tab = if app.events_tab == "live" {
        "live"
    } else {
        "all"
    };
    let plus = data::icon_w("plus", 14);
    let tabs = format!(
        r#"<button class="shop-tab{on_all}" type="button" data-act="events-tab" data-id="all">All Events ({total})</button><button class="shop-tab{on_live}" type="button" data-act="events-tab" data-id="live">Live ({live_n})</button><span class="grow"></span><span class="ccx-muted ellip" style="font-size:12px;margin-right:8px;max-width:220px">{srv}</span><button class="btn brand sm" type="button" data-act="new-event">{plus} New Event</button>"#,
        on_all = if tab == "all" { " on" } else { "" },
        on_live = if tab == "live" { " on" } else { "" },
        total = total,
        live_n = live_n,
        srv = esc(&srv_name),
        plus = plus,
    );
    let shown: Vec<Value> = if tab == "live" {
        events
            .iter()
            .filter(|e| e.get("live").and_then(|v| v.as_bool()).unwrap_or(false))
            .cloned()
            .collect()
    } else {
        events.clone()
    };
    let mut body = String::from(
        r#"<div class="ccx-card" style="background:linear-gradient(135deg,#1d4ed8,#7c3aed);color:#fff;margin-bottom:14px"><b style="font-size:16px">Server events bring everyone together</b><p style="opacity:.9;font-size:13px;margin-top:4px">Schedule a talk, game night or watch party. Mark yourself interested, start the event as Live, and join its voice channel.</p></div>"#,
    );
    if shown.is_empty() {
        let (emoji, title, text) = if tab == "live" {
            (
                "🔴",
                "No live events right now",
                "Start an event as Live to see it here.",
            )
        } else {
            (
                "📅",
                "No events scheduled yet",
                "Click New Event to plan the first one.",
            )
        };
        body.push_str(&format!(
            r#"<div class="ccx-empty"><span class="emoji">{}</span><b>{}</b><span class="ccx-muted">{}</span><button class="btn brand sm" type="button" data-act="new-event" style="margin-top:8px">{} New Event</button></div>"#,
            emoji,
            title,
            text,
            data::icon_w("plus", 14)
        ));
    } else {
        body.push_str(r#"<div class="ev-list">"#);
        for ev in &shown {
            body.push_str(&event_card(ev));
        }
        body.push_str("</div>");
    }
    let side = page_side(
        "events",
        &[
            ("events", "Server Events", "calendar", "events"),
            ("boost", "Server Boosts", "boost", "boost"),
            ("close", "Back to Chat", "arrowL", "close-layer"),
        ],
    );
    format!(
        r#"<div class="shop-view" data-act="noop">{tb}<div class="shop-shell">{side}<div class="shop-main"><div class="shop-tabs">{tabs}</div><div class="shop-body"><div class="shop-scroll" id="hubScroll">{body}</div></div></div></div></div>"#,
        tb = page_tb("calendar", "Events", "Close Events"),
        side = side,
        tabs = tabs,
        body = body,
    )
}

// ---- Server Boosts page ----

pub fn boost_html(app: &App) -> String {
    let Some(s) = app.cur_server_ref() else {
        return String::new();
    };
    let sid = app.active_server.clone().unwrap_or_default();
    let name = s
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("Server")
        .to_string();
    let boosts = s.get("boosts").and_then(|v| v.as_u64()).unwrap_or(0);
    let level = if boosts >= 14 {
        3
    } else if boosts >= 7 {
        2
    } else if boosts >= 2 {
        1
    } else {
        0
    };
    let avail = boost_available(app, &sid);
    let total = boosts + avail;
    let levels: [(u64, u64, &str, [&str; 4]); 3] = [
        (
            1,
            2,
            "Level 1",
            [
                "50 emoji slots",
                "15 stickers",
                "128 kbps audio",
                "Animated server icon",
            ],
        ),
        (
            2,
            7,
            "Level 2",
            [
                "100 emoji slots",
                "30 stickers",
                "256 kbps audio",
                "Custom server banner",
            ],
        ),
        (
            3,
            14,
            "Level 3",
            [
                "250 emoji slots",
                "60 stickers",
                "384 kbps audio",
                "Vanity invite URL",
            ],
        ),
    ];
    let mut cards = String::new();
    for (lvl, need, title, perks) in levels {
        let prev = if lvl == 1 {
            0
        } else if lvl == 2 {
            2
        } else {
            7
        };
        let pct = (((boosts.saturating_sub(prev)) as f64 / (need - prev) as f64) * 100.0)
            .round()
            .clamp(0.0, 100.0) as u64;
        let active = level >= lvl;
        let mut lis = String::new();
        for (i, p) in perks.iter().enumerate() {
            let em = ["😀", "🖼️", "🔊", "✨"][i % 4];
            lis.push_str(&format!(
                r#"<li><span class="bs-pi">{}</span><span>{}</span></li>"#,
                em,
                esc(p)
            ));
        }
        lis.push_str(r#"<li class="more">...and more!</li>"#);
        let bico = data::icon_w("boost", 16);
        let foot = if active {
            format!(
                r#"<button class="btn bs-view" type="button" data-act="toast" data-icon="💎" data-msg="Level {lvl} is active on this server. All its perks are unlocked.">View Perks</button><div class="bs-foot">{bico}<span>{need} Boosts</span><span class="bs-state ok">Active</span></div>"#,
                lvl = lvl,
                bico = bico,
                need = need
            )
        } else {
            let remain = need.saturating_sub(boosts);
            format!(
                r#"<div class="bs-need">{bico}<span>{remain} more Boost{plural} to unlock</span></div><div class="bs-foot">{bico}<span>{need} Boosts</span><span class="bs-state">{remain} more</span></div>"#,
                bico = bico,
                remain = remain,
                plural = if remain == 1 { "" } else { "s" },
                need = need
            )
        };
        cards.push_str(&format!(
            r#"<div class="bs-card{on}"><div class="bs-card-top">{ico}<span class="bs-line"><i style="width:{pct}%"></i></span></div><h3>{title}</h3><ul class="bs-perks">{lis}</ul>{foot}</div>"#,
            on = if active { " on" } else { "" },
            ico = boost_icon(lvl, 22),
            pct = pct,
            title = title,
            lis = lis,
            foot = foot,
        ));
    }
    let perks = boost_additional_html(boosts);
    let (next_need, next_lvl): (u64, u64) = match level {
        0 => (2, 1),
        1 => (7, 2),
        _ => (14, 3),
    };
    let notice = if level < 3 {
        let remain = next_need.saturating_sub(boosts);
        format!(
            r#"<div class="bs-notice warn"><span class="bs-nw">!</span><b>{remain} more Boost{plural} to Level {next_lvl}</b><p>This server needs {remain} more Boost{plural} to unlock Level {next_lvl} perks.</p></div>"#,
            remain = remain,
            plural = if remain == 1 { "" } else { "s" },
            next_lvl = next_lvl
        )
    } else {
        r#"<div class="bs-notice ok"><span class="bs-nw">✓</span><b>All levels unlocked!</b><p>This server has reached Level 3 and keeps all Level 1, 2 and 3 perks.</p></div>"#.to_string()
    };
    let log = s
        .get("boostLog")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let mut log_html = String::new();
    if log.is_empty() {
        log_html.push_str(
            r#"<p class="bs-empty">No boosts yet. Boost this server to start the list.</p>"#,
        );
    } else {
        for entry in log.iter().rev().take(8) {
            let text = entry
                .get("text")
                .and_then(|v| v.as_str())
                .unwrap_or("Boost applied.");
            let at = entry.get("at").and_then(|v| v.as_f64()).unwrap_or(0.0);
            let lvl = entry
                .get("level")
                .and_then(|v| v.as_u64())
                .unwrap_or(1)
                .clamp(1, 3);
            log_html.push_str(&format!(
                r#"<div class="bs-log-row"><span class="bs-log-ico">{}</span><span class="bs-log-t"><b>{}</b><small>{}</small></span></div>"#,
                boost_icon(lvl, 18),
                esc(text),
                esc(&data::fmt_relative(at))
            ));
        }
    }
    let bico = data::icon_w("boost", 18);
    let x = data::icon_w("x", 18);
    format!(
        r#"<div class="boost-screen" data-act="noop"><header class="bs-head"><span class="bs-head-ico">{hico}</span><b>Server Boosts</b><span class="bs-head-srv ellip">{name}</span><button class="bs-x" type="button" data-act="close-layer" aria-label="Close Server Boosts">{x}</button></header><div class="bs-wrap"><main class="bs-main"><h2>Levels</h2><p class="bs-sub">Your server will automatically "level up" once it has enough available Boosts.</p><div class="bs-levels">{cards}</div><h2 class="bs-add-h">Additional Perks</h2><p class="bs-sub">Individual perks that can be unlocked using available Boosts. No level required.</p><div class="bs-adds">{perks}</div></main><aside class="bs-side"><div class="bs-side-h"><b>Server Boosts</b><button class="btn link sm" type="button" data-act="events">Server Events</button></div><div class="bs-stats"><div class="bs-stat"><span>{bico}</span><b>{avail}</b><small>Available</small></div><div class="bs-stat"><span>{bico}</span><b>{boosts}</b><small>Spent</small></div><div class="bs-stat"><span>{bico}</span><b>{total}</b><small>Total</small></div></div><button class="btn bs-boost-btn" type="button" data-act="boost-use" {dis}>{bico}<span>Boost This Server</span></button><button class="btn grey" style="width:100%;height:34px;margin:-12px 0 20px" type="button" data-act="boost-reset">Reset Boosts</button><h3>Notices</h3>{notice}<h3>Recent Activity</h3><div class="bs-log">{log_html}</div></aside></div></div>"#,
        hico = boost_icon(level.max(1), 20),
        name = esc(&name),
        x = x,
        cards = cards,
        perks = perks,
        bico = bico,
        avail = avail,
        boosts = boosts,
        total = total,
        dis = if avail == 0 { "disabled" } else { "" },
        notice = notice,
        log_html = log_html,
    )
}

/// Boosts needed for the Server Tag and Server Tag Badge Packs perks.
pub const TAG_BOOST_NEED: u64 = 3;

/// Additional Perks: (id, name, boosts needed, cost label, description, art kind).
pub const BOOST_PERKS: [(&str, &str, u64, &str, &str, &str); 3] = [
    (
        "tag",
        "Server Tag",
        TAG_BOOST_NEED,
        "3 Boosts",
        "Let your members represent your server everywhere on Discord.",
        "tags",
    ),
    (
        "packs",
        "Server Tag Badge Packs",
        TAG_BOOST_NEED,
        "2+ Boosts",
        "Stand out with special, themed badge packs for your Server Tag.",
        "packs",
    ),
    (
        "role-styles",
        "Enhanced Role Styles",
        TAG_BOOST_NEED,
        "3 Boosts",
        "Make certain roles stand out with animated, vibrant gradients.",
        "styles",
    ),
];

pub fn is_tag_badge(id: &str) -> bool {
    data::map_entry("BADGES", id)
        .and_then(|b| b.get("cat").and_then(|v| v.as_str()).map(|c| c == "tag"))
        .unwrap_or(false)
}

pub fn tag_pill_html(tag: &str, icon: &str) -> String {
    if tag.is_empty() {
        return r#"<span class="hint" style="font-weight:400">No tag set</span>"#.to_string();
    }
    let icon_html = if icon.is_empty() || !is_tag_badge(icon) {
        String::new()
    } else {
        data::map_entry("BADGES", icon)
            .and_then(|b| b.get("src").and_then(|v| v.as_str()).map(String::from))
            .map(|src| format!(r#"<img src="{}" alt="">"#, esc(&src)))
            .unwrap_or_default()
    };
    format!(
        r#"<span class="srv-tagpill">{}{}</span>"#,
        icon_html,
        esc(tag)
    )
}

fn boost_additional_html(boosts: u64) -> String {
    let mut out = String::new();
    for (id, name, need, cost_label, desc, art) in BOOST_PERKS {
        let unlocked = boosts >= need;
        let art_html = match art {
            "tags" => {
                r#"<span class="bs-pill blue"><span class="emoji">🛡️</span>POLR</span><span class="bs-pill pink"><span class="emoji">💖</span>GGEZ</span>"#
            }
            "packs" => r#"<span class="bs-pill dark"><span class="emoji">🐶</span>BORK</span>"#,
            _ => {
                r#"<span class="bs-wumpus"><span class="emoji">🐋</span></span><span class="bs-wumpus-txt">Wumpus</span>"#
            }
        };
        out.push_str(&format!(
            r#"<div class="bs-add{on}"><div class="bs-add-art {art}">{art_html}</div><h4>{name}</h4><p>{desc}</p><div class="bs-foot">{ico}<span>{cost_label}</span><button class="btn sm {btn}" type="button" data-act="perk-open" data-id="{id}">{label}</button></div></div>"#,
            on = if unlocked { " on" } else { "" },
            art = art,
            art_html = art_html,
            name = esc(name),
            desc = esc(desc),
            ico = boost_icon(1, 18),
            cost_label = esc(cost_label),
            btn = if unlocked { "" } else { "grey" },
            id = id,
            label = if unlocked { "Open" } else { "Locked" },
        ));
    }
    out
}

fn boost_available(app: &App, sid: &str) -> u64 {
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

fn boost_icon(level: u64, size: u32) -> String {
    // Reuse booster tier art when present, else a simple emoji orb.
    let tiers = data::arr("BOOSTER_TIERS");
    let idx = match level {
        0 => 0,
        1 => 1,
        2 => 3,
        _ => tiers.len().saturating_sub(1),
    };
    if let Some(art) = tiers
        .get(idx)
        .and_then(|t| t.get("art"))
        .and_then(|v| v.as_str())
    {
        if !art.is_empty() {
            return format!("<img src=\"{}\" alt=\"\" style=\"width:{size}px;height:{size}px;object-fit:contain\">", esc(art));
        }
    }
    format!("<span style=\"font-size:{}px\">💎</span>", size / 2)
}

// ============================================================================
// Server settings
// ============================================================================

fn server_mut_clone(app: &App) -> Value {
    app.cur_server_ref().cloned().unwrap_or(Value::Null)
}

pub fn server_settings_html(app: &App) -> String {
    let s = server_mut_clone(app);
    if s.is_null() {
        return String::new();
    }
    let tabs = [
        ("overview", "Overview", "gear"),
        ("roles", "Roles", "shield"),
        ("tag", "Server Tag", "bookmark"),
        ("channels", "Channels", "hash"),
        ("members", "Members", "users"),
        ("invites", "Invites", "invite"),
        ("automod", "AutoMod", "rules"),
        ("safety", "Safety & Access", "lock"),
        ("onboarding", "Onboarding", "book"),
        ("insights", "Server Insights", "poll"),
        ("webpage", "Server Web Page", "globe"),
        ("emojis", "Emoji & Sounds", "smile"),
        ("apps", "Apps & Templates", "apps"),
    ];
    let nav: String = tabs.iter().map(|(k, l, ic)| format!(
        r#"<button class="set-item{on}" type="button" data-act="server-set-tab" data-id="{k}">{ico}<span>{label}</span></button>"#,
        on = if app.server_settings_tab == *k { " on" } else { "" }, k = k, ico = data::icon_w(ic, 18), label = l
    )).collect();
    let body = match app.server_settings_tab.as_str() {
        "roles" => ss_roles(app, &s),
        "tag" => ss_tag(app, &s),
        "channels" => ss_channels(app, &s),
        "members" => ss_members(app, &s),
        "invites" => ss_invites(app, &s),
        "automod" => ss_automod(app, &s),
        "safety" => ss_safety(app, &s),
        "onboarding" => ss_onboarding(app, &s),
        "insights" => ss_insights(app, &s),
        "webpage" => ss_webpage(app, &s),
        "emojis" => ss_emojis(app, &s),
        "apps" => ss_apps(app, &s),
        _ => ss_overview(app, &s),
    };
    let sname = s.get("name").and_then(|v| v.as_str()).unwrap_or("Server");
    format!(
        r#"<div class="settings" data-act="noop"><div class="set-side"><div class="set-nav"><div class="set-h">{sname} Settings</div>{nav}<div class="set-sep"></div><button class="set-item" type="button" data-act="close-layer">{back}<span>Back to server</span></button></div></div><div class="set-main"><div class="set-content">{body}</div><div class="set-close"><button type="button" data-act="close-layer" aria-label="Close Server Settings"><span>{x}</span>ESC</button></div></div></div>"#,
        sname = esc(sname),
        nav = nav,
        back = data::icon_w("arrowL", 18),
        body = body,
        x = data::icon_w("x", 18),
    )
}

fn ss_title(t: &str, sub: &str) -> String {
    format!("<h1 style=\"font-size:22px;color:var(--header);margin-bottom:4px\">{}</h1><p class=\"ccx-muted\" style=\"margin-bottom:16px\">{}</p>", esc(t), esc(sub))
}

fn ss_overview(app: &App, s: &Value) -> String {
    let _ = app;
    let name = s.get("name").and_then(|v| v.as_str()).unwrap_or("");
    let icon = s.get("icon").and_then(|v| v.as_str()).unwrap_or("");
    let desc = s.get("description").and_then(|v| v.as_str()).unwrap_or("");
    let color = s.get("color").and_then(|v| v.as_str()).unwrap_or("#5865f2");
    let mut h = ss_title(
        "Server Overview",
        "Change how this server looks and how its system messages work.",
    );
    h.push_str(&format!("<div class=\"ccx-row\" style=\"align-items:flex-start;margin-bottom:10px\"><div style=\"width:74px;height:74px;border-radius:50%;background:var(--accent);display:grid;place-items:center;font-size:34px;overflow:hidden;flex:0 0 74px\">{}</div><div class=\"ccx-grow\">", super::state::State::server_icon(s)));
    h.push_str(&text_field(
        "Server Icon (emoji or image URL)",
        "ss.icon",
        icon,
        300,
    ));
    h.push_str(&text_field("Server Name", "ss.name", name, 100));
    h.push_str("</div></div>");
    h.push_str(&format!("<div class=\"ccx-field\"><label>Description</label><textarea class=\"ccx-input\" id=\"ssDesc\">{}</textarea></div>", esc(desc)));
    h.push_str(&color_field("Server Accent Color", "ss.color", color));
    let sys = s.get("sysChannel").and_then(|v| v.as_str()).unwrap_or("");
    h.push_str("<div class=\"ccx-field\"><label>System Messages Channel</label><select class=\"ccx-input\" id=\"ssSysChannel\">");
    if let Some(cats) = s.get("categories").and_then(|c| c.as_array()) {
        for ch in cats.iter().flat_map(|c| {
            c.get("channels")
                .and_then(|x| x.as_array())
                .into_iter()
                .flatten()
        }) {
            let id = ch.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let cname = ch.get("name").and_then(|v| v.as_str()).unwrap_or(id);
            h.push_str(&format!(
                "<option value=\"{}\"{}># {}</option>",
                esc(id),
                if id == sys { " selected" } else { "" },
                esc(cname)
            ));
        }
    }
    h.push_str("</select></div>");
    let def = s.get("defNotif").and_then(|v| v.as_str()).unwrap_or("all");
    h.push_str(&format!("<div class=\"ccx-field\"><label>Default Notifications</label><select class=\"ccx-input\" id=\"ssDefNotif\"><option value=\"all\"{}>All Messages</option><option value=\"mentions\"{}>Only @mentions</option><option value=\"none\"{}>Nothing</option></select></div>", if def == "all" { " selected" } else { "" }, if def == "mentions" { " selected" } else { "" }, if def == "none" { " selected" } else { "" }));
    h.push_str("<button class=\"btn brand\" type=\"button\" data-act=\"ss-save-overview\">Save Changes</button>");
    h.push_str("<div class=\"ccx-divider\"></div><h2 style=\"color:var(--header);font-size:16px;margin-bottom:8px\">Danger Zone</h2><div class=\"ccx-row\"><button class=\"btn grey\" type=\"button\" data-act=\"ss-leave\">Leave Server</button><button class=\"btn danger\" type=\"button\" data-act=\"ss-delete\">Delete Server</button></div>");
    let _ = app;
    h
}

fn ss_roles(app: &App, s: &Value) -> String {
    let sid = app.active_server.clone().unwrap_or_default();
    let mut h = ss_title("Roles", "Roles group members and give them colors. Drag order is not needed; the highest position wins.");
    h.push_str("<div class=\"ccx-row\" style=\"margin-bottom:12px\"><button class=\"btn brand\" type=\"button\" data-act=\"new-role\">Create Role</button><span class=\"ccx-muted\">Default @everyone role cannot be deleted.</span></div>");
    let mut roles = s
        .get("roles")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    roles.sort_by_key(|r| -(r.get("pos").and_then(|v| v.as_i64()).unwrap_or(0)));
    let members = s
        .get("members")
        .and_then(|m| m.as_array())
        .cloned()
        .unwrap_or_default();
    for r in &roles {
        let rid = r.get("id").and_then(|v| v.as_str()).unwrap_or("");
        let name = r.get("name").and_then(|v| v.as_str()).unwrap_or("");
        let color = r.get("color").and_then(|v| v.as_str()).unwrap_or("#99aab5");
        let hoist = r.get("hoist").and_then(|v| v.as_bool()).unwrap_or(false);
        let count = members
            .iter()
            .filter(|m| {
                m.as_str()
                    .map(|mid| {
                        s.get("memberRoles")
                            .and_then(|mr| mr.get(mid))
                            .and_then(|a| a.as_array())
                            .map(|a| a.iter().any(|x| x.as_str() == Some(rid)))
                            .unwrap_or(false)
                    })
                    .unwrap_or(false)
            })
            .count();
        h.push_str(&format!(
            "<div class=\"ccx-list-row\"><span class=\"ccx-role-dot\" style=\"background:{}\"></span><span class=\"ccx-grow\"><b style=\"color:var(--header)\">{}</b><div class=\"ccx-muted\">{} member{} · {}</div></span><button class=\"btn grey sm\" type=\"button\" data-act=\"edit-role\" data-id=\"{}\">Edit</button><button class=\"btn danger sm\" type=\"button\" data-act=\"delete-role\" data-id=\"{}\">Delete</button></div>",
            esc(color), esc(name), count, if count == 1 { "" } else { "s" }, if hoist { "Shown separately" } else { "Not hoisted" }, esc(rid), esc(rid)
        ));
    }
    let _ = sid;
    h
}

fn ss_tag(_app: &App, s: &Value) -> String {
    let boosts = s.get("boosts").and_then(|v| v.as_u64()).unwrap_or(0);
    let need = TAG_BOOST_NEED;
    let unlocked = boosts >= need;
    let left = need.saturating_sub(boosts);
    let name = s.get("name").and_then(|v| v.as_str()).unwrap_or("Server");
    let tag = s.get("tag").and_then(|v| v.as_str()).unwrap_or("");
    let tag_icon_raw = s.get("tagIcon").and_then(|v| v.as_str()).unwrap_or("");
    let tag_icon = if tag_icon_raw.is_empty() || is_tag_badge(tag_icon_raw) {
        tag_icon_raw
    } else {
        ""
    };
    let mut h = ss_title("Server Tag", "Let your members represent your server everywhere on Discord. Your server tag shows next to the server name, and your members can show it on their profile.");
    if !unlocked {
        h.push_str(&format!(
            r#"<div class="ss-lock"><span class="ss-lock-ico">{ico}</span><div><b>Server Tag needs {need} Boosts</b><p>This server has {boosts} Boost{bs}. It needs {left} more Boost{ls} to unlock the Server Tag and Server Tag Badge Packs perks.</p><div class="btn-row" style="margin-top:10px"><button class="btn sm" type="button" data-act="boost-use">Boost This Server</button><button class="btn link sm" type="button" data-act="boost">Open Server Boosts</button></div></div></div>"#,
            ico = boost_icon(1, 28),
            need = need,
            boosts = boosts,
            bs = if boosts == 1 { "" } else { "s" },
            left = left,
            ls = if left == 1 { "" } else { "s" },
        ));
    }
    let dis = if unlocked { "" } else { " disabled" };
    h.push_str(&format!(
        r#"<h3>Server Tag</h3><p class="hint" style="margin-bottom:8px">Pick 1 to 4 letters or numbers. Shown in uppercase.</p><div class="ccx-row" style="margin-bottom:14px"><input class="ccx-input ss-tag-in" id="ssTag" maxlength="4" value="{tag}" placeholder="TAG" autocomplete="off" aria-label="Server tag" data-change="ss-tag"{dis}><button class="btn brand" type="button" data-act="ss-save-tag"{dis}>Save Tag</button></div>"#,
        tag = esc(tag),
        dis = dis,
    ));
    h.push_str(r#"<h3>Server Tag Badge</h3><p class="hint" style="margin-bottom:8px">Pick an icon from the badge packs to show with your tag.</p>"#);
    h.push_str(&format!(
        r#"<div class="ss-tagicons{cls}"><button type="button" class="ss-tagicon{on}" data-act="ss-tagicon" data-id="" aria-label="No tag icon"{dis}>None</button>"#,
        cls = if unlocked { "" } else { " dis" },
        on = if tag_icon.is_empty() { " on" } else { "" },
        dis = dis,
    ));
    if let Some(obj) = data::value("BADGES").as_object() {
        let mut keys: Vec<&String> = obj
            .keys()
            .filter(|k| {
                obj.get(*k)
                    .and_then(|v| v.get("cat"))
                    .and_then(|v| v.as_str())
                    == Some("tag")
            })
            .collect();
        keys.sort();
        for k in keys {
            let b = &obj[k];
            let bname = b.get("name").and_then(|v| v.as_str()).unwrap_or("");
            let src = b.get("src").and_then(|v| v.as_str()).unwrap_or("");
            h.push_str(&format!(
                r#"<button type="button" class="ss-tagicon{on}" data-act="ss-tagicon" data-id="{id}" data-tip="{bname}" data-tip-pos="top" aria-label="{bname}"{dis}><img src="{src}" alt="" loading="lazy"></button>"#,
                on = if tag_icon == k { " on" } else { "" },
                id = esc(k),
                bname = esc(bname),
                src = esc(src),
                dis = dis,
            ));
        }
    }
    h.push_str("</div>");
    h.push_str(&format!(
        r#"<h3>Preview</h3><div class="ss-tag-preview"><span class="srv-card-name"><b>{}</b>{}</span></div>"#,
        esc(name),
        tag_pill_html(tag, tag_icon),
    ));
    h
}

fn ss_channels(app: &App, s: &Value) -> String {
    let mut h = ss_title(
        "Channels",
        "Create, edit, move and delete channels and categories.",
    );
    h.push_str(&"<div class=\"ccx-row\" style=\"margin-bottom:12px\"><button class=\"btn brand\" type=\"button\" data-act=\"new-channel\" data-id=\"\">Create Channel</button><button class=\"btn grey\" type=\"button\" data-act=\"new-category\">Create Category</button><button class=\"btn grey\" type=\"button\" data-act=\"new-thread\" data-id=\"{}\">New Forum Post</button></div>".replace("{}", &esc(app.active_channel.as_deref().unwrap_or(""))));
    if let Some(cats) = s.get("categories").and_then(|c| c.as_array()) {
        for cat in cats {
            let cid = cat.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let cname = cat
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("Category");
            h.push_str(&format!("<div class=\"ccx-row\" style=\"margin:14px 0 6px\"><b style=\"color:var(--header);flex:1\">📁 {}</b><button class=\"btn grey sm\" type=\"button\" data-act=\"new-channel\" data-id=\"{}\">+ Channel</button><button class=\"btn danger sm\" type=\"button\" data-act=\"delete-category\" data-id=\"{}\">Delete Category</button></div>", esc(cname), esc(cid), esc(cid)));
            if let Some(chs) = cat.get("channels").and_then(|c| c.as_array()) {
                for ch in chs {
                    let id = ch.get("id").and_then(|v| v.as_str()).unwrap_or("");
                    let n = ch.get("name").and_then(|v| v.as_str()).unwrap_or("");
                    let ct = ch.get("type").and_then(|v| v.as_str()).unwrap_or("text");
                    let topic = ch.get("topic").and_then(|v| v.as_str()).unwrap_or("");
                    h.push_str(&format!(
                        "<div class=\"ccx-list-row\"><span style=\"color:var(--muted)\">{}</span><span class=\"ccx-grow\"><b style=\"color:var(--header)\">{}</b> <span class=\"ccx-pill\">{}</span><div class=\"ccx-muted\">{}{}</div></span><button class=\"btn grey sm\" type=\"button\" data-act=\"edit-channel\" data-id=\"{}\">Edit</button><button class=\"btn grey sm\" type=\"button\" data-act=\"move-channel\" data-id=\"{}\">Move</button><button class=\"btn danger sm\" type=\"button\" data-act=\"delete-channel\" data-id=\"{}\">Delete</button></div>",
                        if ct == "voice" { data::icon_w("speaker", 16) } else if ct == "forum" { data::icon_w("forum", 16) } else { data::icon_w("hash", 16) },
                        esc(n), esc(ct), if topic.is_empty() { "No topic".to_string() } else { esc(topic) }, if ch.get("nsfw").and_then(|v| v.as_bool()).unwrap_or(false) { " · NSFW" } else { "" },
                        esc(id), esc(id), esc(id)
                    ));
                }
            }
        }
    }
    h
}

fn ss_members(app: &App, s: &Value) -> String {
    let sid = app.active_server.clone().unwrap_or_default();
    let members = s
        .get("members")
        .and_then(|m| m.as_array())
        .cloned()
        .unwrap_or_default();
    let roles = s
        .get("roles")
        .and_then(|r| r.as_array())
        .cloned()
        .unwrap_or_default();
    let mut h = ss_title(
        "Members",
        &format!(
            "{} members in this server. Assign roles, set nicknames, time out or remove members.",
            members.len()
        ),
    );
    for m in &members {
        let uid = m.as_str().unwrap_or("");
        let mine: Vec<String> = s
            .get("memberRoles")
            .and_then(|mr| mr.get(uid))
            .and_then(|a| a.as_array())
            .map(|a| {
                a.iter()
                    .filter_map(|x| x.as_str().map(String::from))
                    .collect()
            })
            .unwrap_or_default();
        let mut role_html = String::new();
        for rid in &mine {
            if let Some(r) = roles
                .iter()
                .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(rid.as_str()))
            {
                role_html.push_str(&format!(
                    "<span class=\"ccx-tag\" style=\"background:{}\">{}</span>",
                    esc(r.get("color").and_then(|v| v.as_str()).unwrap_or("#5865f2")),
                    esc(r.get("name").and_then(|v| v.as_str()).unwrap_or(rid))
                ));
            }
        }
        let nick = app
            .state
            .extra
            .get("nicknames")
            .and_then(|n| n.get(format!("{sid}:{uid}")))
            .and_then(|v| v.as_str())
            .unwrap_or("");
        h.push_str(&format!(
            "<div class=\"ccx-list-row\">{}<span class=\"ccx-grow\"><b style=\"color:var(--header)\">{} {}</b><span class=\"ccx-muted\"> @{}</span><div class=\"ccx-row\" style=\"margin-top:3px\">{}</div></span><div class=\"ccx-row\"><button class=\"btn grey sm\" type=\"button\" data-act=\"member-roles\" data-id=\"{}\">Roles</button><button class=\"btn grey sm\" type=\"button\" data-act=\"member-nick\" data-id=\"{}\">Nickname</button><button class=\"btn grey sm\" type=\"button\" data-act=\"member-timeout\" data-id=\"{}\">Timeout</button><button class=\"btn danger sm\" type=\"button\" data-act=\"member-kick\" data-id=\"{}\">Kick</button><button class=\"btn danger sm\" type=\"button\" data-act=\"member-ban\" data-id=\"{}\">Ban</button></div></div>",
            avatar_html(app, uid, 36, true, true), esc(&app.user_name(uid)),
            if nick.is_empty() { String::new() } else { format!("(nickname: {})", esc(nick)) }, esc(&app.user_username(uid)), role_html,
            esc(uid), esc(uid), esc(uid), esc(uid), esc(uid)
        ));
    }
    let bans = s
        .get("bans")
        .and_then(|b| b.as_array())
        .cloned()
        .unwrap_or_default();
    if !bans.is_empty() {
        h.push_str("<h2 style=\"color:var(--header);font-size:16px;margin:16px 0 8px\">Bans</h2>");
        for b in bans {
            let uid = b.get("uid").and_then(|v| v.as_str()).unwrap_or("");
            h.push_str(&format!("<div class=\"ccx-list-row\"><span class=\"ccx-grow\">🔨 {} — {}</span><button class=\"btn grey sm\" type=\"button\" data-act=\"member-unban\" data-id=\"{}\">Revoke Ban</button></div>", esc(uid), esc(b.get("reason").and_then(|v| v.as_str()).unwrap_or("No reason")), esc(uid)));
        }
    }
    h
}

fn ss_automod(_app: &App, s: &Value) -> String {
    let am = s.get("automod").cloned().unwrap_or(json!({}));
    let mut h = ss_title(
        "AutoMod",
        "Block messages that contain words or patterns your server does not allow.",
    );
    let enabled = am.get("enabled").and_then(|v| v.as_bool()).unwrap_or(false);
    h.push_str(&setting_row(
        "AutoMod",
        "Check every new message against the rules below before it is posted.",
        switcher(enabled, "ss-automod-toggle", ""),
    ));
    let words = am
        .get("words")
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|x| x.as_str())
                .collect::<Vec<_>>()
                .join("\n")
        })
        .unwrap_or_default();
    h.push_str(&format!("<div class=\"ccx-field\"><label>Blocked Words (one per line)</label><textarea class=\"ccx-input\" id=\"ssAutoWords\" style=\"min-height:100px\">{}</textarea></div>", esc(&words)));
    h.push_str(&format!("<div class=\"ccx-field\"><label>Blocked Links (one domain per line)</label><textarea class=\"ccx-input\" id=\"ssAutoLinks\" style=\"min-height:70px\">{}</textarea></div>", esc(am.get("links").and_then(|v| v.as_str()).unwrap_or(""))));
    h.push_str(&format!("<div class=\"ccx-field\"><label>Exempt Channels / Roles / Users (comma separated)</label><input class=\"ccx-input\" id=\"ssAutoExempt\" value=\"{}\"></div>", esc(am.get("exempt").and_then(|v| v.as_str()).unwrap_or(""))));
    h.push_str(&format!("<div class=\"ccx-field\"><label>Alert Channel</label><select class=\"ccx-input\" id=\"ssAutoAlert\"><option value=\"\">None</option>{}</select></div>", channel_options(s, am.get("alert").and_then(|v| v.as_str()).unwrap_or(""))));
    h.push_str("<div class=\"ccx-row\"><button class=\"btn brand\" type=\"button\" data-act=\"ss-save-automod\">Save AutoMod</button><span class=\"ccx-muted\">Violations are blocked only for the sender (ephemeral notice) when online.</span></div>");
    h
}

fn channel_options(s: &Value, selected: &str) -> String {
    let mut out = String::new();
    if let Some(cats) = s.get("categories").and_then(|c| c.as_array()) {
        for ch in cats.iter().flat_map(|c| {
            c.get("channels")
                .and_then(|x| x.as_array())
                .into_iter()
                .flatten()
        }) {
            let id = ch.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let n = ch.get("name").and_then(|v| v.as_str()).unwrap_or(id);
            out.push_str(&format!(
                "<option value=\"{}\"{}># {}</option>",
                esc(id),
                if id == selected { " selected" } else { "" },
                esc(n)
            ));
        }
    }
    out
}

fn ss_safety(app: &App, s: &Value) -> String {
    let _ = app;
    let flags = |key: &str, name: &str| {
        s.get(key)
            .and_then(|o| o.get(name))
            .and_then(|v| v.as_bool())
            .unwrap_or(false)
    };
    let mut h = ss_title(
        "Safety & Access",
        "Control who can join this server and how members behave.",
    );
    for (key, name, title, desc) in [
        (
            "safety",
            "raid",
            "Raid Protection",
            "Alert when many accounts join at once.",
        ),
        (
            "safety",
            "mentionSpam",
            "Mention Spam Protection",
            "Block messages that mention too many people.",
        ),
        (
            "safety",
            "explicit",
            "Explicit Media Filter",
            "Scan attachments for explicit content (demo setting).",
        ),
        (
            "safety",
            "dmScan",
            "DM Scan",
            "Warn members about suspicious DMs (demo setting).",
        ),
        (
            "access",
            "inviteOnly",
            "Invite Only",
            "Only people with an invite can join.",
        ),
        (
            "access",
            "approve",
            "Membership Approval",
            "New members must be approved by a moderator.",
        ),
    ] {
        h.push_str(&setting_row(
            title,
            desc,
            switcher(
                flags(key, name),
                "ss-flag-toggle",
                &format!("data-key=\"{key}\" data-name=\"{name}\""),
            ),
        ));
    }
    let onboarding = s
        .get("onboarding")
        .and_then(|v| v.as_bool())
        .unwrap_or(true);
    h.push_str(&setting_row(
        "Onboarding",
        "Show a welcome checklist to new members.",
        switcher(onboarding, "ss-onboarding-toggle", ""),
    ));
    let web = s.get("webPage").and_then(|v| v.as_bool()).unwrap_or(false);
    h.push_str(&setting_row(
        "Public Server Page",
        "Publish a simple read-only info page for this server.",
        switcher(web, "ss-webpage-toggle", ""),
    ));
    h.push_str("<p class=\"ccx-muted\" style=\"margin-top:8px\">Safety settings are saved with the server and sync when you are online.</p>");
    h
}

fn ss_emojis(app: &App, s: &Value) -> String {
    let _ = app;
    let mut h = ss_title(
        "Emoji, Stickers & Sounds",
        "Custom emoji can be used in messages with :name:.",
    );
    h.push_str("<h2 style=\"color:var(--header);font-size:15px;margin-bottom:6px\">Emoji</h2><div class=\"ccx-mini-grid\" style=\"margin-bottom:8px\">");
    let emojis = s
        .get("emojis")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    if emojis.is_empty() {
        h.push_str("<span class=\"ccx-muted\">No custom emoji yet.</span>");
    }
    for e in &emojis {
        h.push_str(&format!("<div class=\"ccx-card\" style=\"align-items:center;padding:8px\"><span style=\"font-size:28px\">{}</span><span class=\"ccx-muted\">:{name}:</span><button class=\"btn danger sm\" type=\"button\" data-act=\"ss-remove-emoji\" data-id=\"{name}\">Remove</button></div>", esc(e.get("emoji").and_then(|v| v.as_str()).unwrap_or("")), name = esc(e.get("name").and_then(|v| v.as_str()).unwrap_or(""))));
    }
    h.push_str("</div><div class=\"ccx-inline-form\"><input class=\"ccx-input\" id=\"ssEmojiName\" placeholder=\"emoji name (letters)\" style=\"max-width:180px\"><input class=\"ccx-input\" id=\"ssEmojiChar\" placeholder=\"😀\" style=\"max-width:90px\"><button class=\"btn brand sm\" type=\"button\" data-act=\"ss-add-emoji\">Add Emoji</button></div>");
    let stickers = s
        .get("stickers")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    h.push_str("<h2 style=\"color:var(--header);font-size:15px;margin:14px 0 6px\">Stickers</h2><div class=\"ccx-row\">");
    if stickers.is_empty() {
        h.push_str("<span class=\"ccx-muted\">No custom stickers yet.</span>");
    }
    for st in &stickers {
        h.push_str(&format!("<button class=\"ccx-chip\" type=\"button\" data-act=\"ss-remove-sticker\" data-id=\"{}\">{} :{}: ✕</button>", esc(st.get("name").and_then(|v| v.as_str()).unwrap_or("")), esc(st.get("emoji").and_then(|v| v.as_str()).unwrap_or("")), esc(st.get("name").and_then(|v| v.as_str()).unwrap_or(""))));
    }
    h.push_str("</div><div class=\"ccx-inline-form\" style=\"margin-top:8px\"><input class=\"ccx-input\" id=\"ssStickerName\" placeholder=\"sticker name\" style=\"max-width:180px\"><input class=\"ccx-input\" id=\"ssStickerChar\" placeholder=\"🦀\" style=\"max-width:90px\"><button class=\"btn brand sm\" type=\"button\" data-act=\"ss-add-sticker\">Add Sticker</button></div>");
    let sounds = s
        .get("sounds")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    h.push_str("<h2 style=\"color:var(--header);font-size:15px;margin:14px 0 6px\">Soundboard</h2><div class=\"ccx-stack\" style=\"gap:4px\">");
    if sounds.is_empty() {
        h.push_str("<span class=\"ccx-muted\">No sounds yet.</span>");
    }
    for snd in &sounds {
        let n = snd.get("name").and_then(|v| v.as_str()).unwrap_or("");
        h.push_str(&format!("<div class=\"ccx-list-row\"><span style=\"font-size:18px\">{}</span><span class=\"ccx-grow\">{}</span><span class=\"ccx-pill\">{}</span><button class=\"btn grey sm\" type=\"button\" data-act=\"play-sound\" data-id=\"{}\">Play</button><button class=\"btn danger sm\" type=\"button\" data-act=\"ss-remove-sound\" data-id=\"{}\">Remove</button></div>", esc(snd.get("emoji").and_then(|v| v.as_str()).unwrap_or("🔊")), esc(n), esc(snd.get("kind").and_then(|v| v.as_str()).unwrap_or("ping")), esc(snd.get("kind").and_then(|v| v.as_str()).unwrap_or("ping")), esc(n)));
    }
    h.push_str("</div><div class=\"ccx-inline-form\" style=\"margin-top:8px\"><input class=\"ccx-input\" id=\"ssSoundName\" placeholder=\"sound name\" style=\"max-width:180px\"><input class=\"ccx-input\" id=\"ssSoundEmoji\" placeholder=\"🔊\" style=\"max-width:90px\"><button class=\"btn brand sm\" type=\"button\" data-act=\"ss-add-sound\">Add Sound</button></div>");
    h
}

fn ss_apps(app: &App, s: &Value) -> String {
    let sid = app.active_server.clone().unwrap_or_default();
    let apps_enabled: Vec<String> = s
        .get("apps")
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|x| x.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    let mut h = ss_title(
        "Apps, Templates & Webhooks",
        "Server apps, reusable templates and webhook endpoints.",
    );
    h.push_str("<h2 style=\"color:var(--header);font-size:15px;margin-bottom:6px\">Server Apps</h2><div class=\"ccx-row\">");
    for (i, (_name, emoji, _desc, _kind)) in DISCOVER_APPS.iter().enumerate() {
        let app_name = DISCOVER_APPS[i].0;
        let on = apps_enabled.iter().any(|x| x == app_name);
        h.push_str(&format!("<button class=\"ccx-chip{}\" type=\"button\" data-act=\"ss-toggle-app\" data-id=\"{}\">{} {}</button>", if on { " on" } else { "" }, esc(app_name), emoji, esc(app_name)));
    }
    h.push_str("</div>");
    // Webhooks
    h.push_str("<h2 style=\"color:var(--header);font-size:15px;margin:16px 0 6px\">Webhooks</h2>");
    let hooks = app
        .state
        .extra
        .get("webhooks")
        .and_then(|w| w.get(&sid))
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    if hooks.is_empty() {
        h.push_str("<p class=\"ccx-muted\" style=\"font-size:13px\">No webhooks yet. Webhooks are a local demo label.</p>");
    }
    for (i, w) in hooks.iter().enumerate() {
        h.push_str(&format!("<div class=\"ccx-list-row\"><span class=\"ccx-grow\"><b style=\"color:var(--header)\">{}</b><div class=\"ccx-muted\">posts to #{}</div></span><button class=\"btn danger sm\" type=\"button\" data-act=\"ss-remove-webhook\" data-id=\"{}\">Delete</button></div>", esc(w.get("name").and_then(|v| v.as_str()).unwrap_or("Hook")), esc(w.get("channel").and_then(|v| v.as_str()).unwrap_or("")), i));
    }
    h.push_str("<div class=\"ccx-inline-form\" style=\"margin-top:8px\"><input class=\"ccx-input\" id=\"ssHookName\" placeholder=\"Webhook name\" style=\"max-width:180px\"><select class=\"ccx-input\" id=\"ssHookChannel\" style=\"max-width:200px\">");
    // channel list
    if let Some(cats) = s.get("categories").and_then(|c| c.as_array()) {
        for ch in cats.iter().flat_map(|c| {
            c.get("channels")
                .and_then(|x| x.as_array())
                .into_iter()
                .flatten()
        }) {
            let id = ch.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let n = ch.get("name").and_then(|v| v.as_str()).unwrap_or(id);
            h.push_str(&format!(
                "<option value=\"{}\"># {}</option>",
                esc(id),
                esc(n)
            ));
        }
    }
    h.push_str("</select><button class=\"btn brand sm\" type=\"button\" data-act=\"ss-add-webhook\">Create Webhook</button></div>");
    // Templates
    h.push_str(&format!("<h2 style=\"color:var(--header);font-size:15px;margin:16px 0 6px\">Server Templates</h2><div class=\"ccx-row\" style=\"margin-bottom:8px\"><button class=\"btn brand sm\" type=\"button\" data-act=\"ss-create-template\">Create Template from {}</button><span class=\"ccx-muted\">Templates copy channels, roles and settings (not messages).</span></div>", esc(s.get("name").and_then(|v| v.as_str()).unwrap_or("Server"))));
    let templates = app
        .state
        .extra
        .get("templates")
        .and_then(|t| t.as_object())
        .cloned()
        .unwrap_or_default();
    if templates.is_empty() {
        h.push_str("<p class=\"ccx-muted\" style=\"font-size:13px\">No templates saved yet.</p>");
    }
    for (code, t) in templates {
        h.push_str(&format!(
            "<div class=\"ccx-list-row\"><span class=\"ccx-grow\"><b style=\"color:var(--header)\">{} {}</b><div class=\"ccx-tag\">template:{}</div></span><button class=\"btn grey sm\" type=\"button\" data-act=\"ss-use-template\" data-id=\"{}\">Use Template</button><button class=\"btn danger sm\" type=\"button\" data-act=\"ss-delete-template\" data-id=\"{}\">Delete</button></div>",
            super::state::State::server_icon(&t), esc(t.get("name").and_then(|v| v.as_str()).unwrap_or("Template")), esc(&code), esc(&code), esc(&code)
        ));
    }
    h
}

// ============================================================================
// Server Settings: Invites, Onboarding, Insights, Web Page
// ============================================================================

fn ss_slug(name: &str) -> String {
    let mut out = String::new();
    for c in name.to_lowercase().chars() {
        if c.is_ascii_alphanumeric() {
            out.push(c);
        } else if !out.ends_with('-') && !out.is_empty() {
            out.push('-');
        }
    }
    out.trim_matches('-').chars().take(24).collect()
}

fn ss_invites(app: &App, s: &Value) -> String {
    let sid = app.active_server.clone().unwrap_or_default();
    let name = s.get("name").and_then(|v| v.as_str()).unwrap_or("Server");
    let code = s
        .get("invite")
        .and_then(|v| v.as_str())
        .filter(|c| !c.is_empty())
        .map(String::from)
        .unwrap_or_else(|| sid.clone());
    let origin = web_sys::window()
        .and_then(|w| w.location().origin().ok())
        .unwrap_or_default();
    let path = web_sys::window()
        .and_then(|w| w.location().pathname().ok())
        .unwrap_or_else(|| "/classic.html".into());
    let link = format!("{origin}{path}#invite/{code}");
    let boosts = s.get("boosts").and_then(|v| v.as_u64()).unwrap_or(0);
    let level = if boosts >= 14 {
        3
    } else if boosts >= 7 {
        2
    } else if boosts >= 2 {
        1
    } else {
        0
    };
    let slug = format!("chudcord.gg/{}", ss_slug(name));
    let mut h = ss_title(
        "Invites",
        "Share this server with friends. Everyone with the link can join.",
    );
    h.push_str(&format!(
        "<h3 style=\"color:var(--header);font-size:15px;margin-bottom:6px\">Server Invite Link</h3><div class=\"ccx-row\" style=\"margin-bottom:6px\"><input class=\"ccx-input\" id=\"inviteUrl\" readonly value=\"{}\" style=\"flex:1;min-width:0\"><button class=\"btn brand sm\" type=\"button\" data-act=\"copy-invite\">Copy</button><button class=\"btn grey sm\" type=\"button\" data-act=\"invite-reset\" data-id=\"{}\">Reset Code</button></div><p class=\"ccx-muted\" style=\"font-size:12px;margin-bottom:18px\">Invite code: <code class=\"ccx-code\">{}</code>. Resetting the code makes the old link stop working.</p>",
        esc(&link), esc(&sid), esc(&code)
    ));
    h.push_str("<h3 style=\"color:var(--header);font-size:15px;margin-bottom:6px\">Custom Server Invite Link</h3>");
    if level >= 3 {
        h.push_str(&format!(
            "<div class=\"ccx-row\" style=\"margin-bottom:6px\"><input class=\"ccx-input\" readonly value=\"{}\" style=\"flex:1;min-width:0\"><button class=\"btn brand sm\" type=\"button\" data-act=\"copy-text\" data-text=\"{}\">Copy</button></div><p class=\"ccx-muted\" style=\"font-size:12px;margin-bottom:18px\">Level 3 perk active. This is a demo link.</p>",
            esc(&slug), esc(&slug)
        ));
    } else {
        let left = 14u64.saturating_sub(boosts);
        h.push_str(&format!(
            "<div class=\"ccx-card\" style=\"margin-bottom:18px\"><div class=\"ccx-row\"><span style=\"font-size:26px\">🔒</span><div><b style=\"color:var(--header)\">Custom Server Invite Link unlocks at Level 3</b><div class=\"ccx-muted\">This server needs {} more Boost{} to reach Level 3. It has {} Boost{} right now.</div></div></div></div>",
            left, if left == 1 { "" } else { "s" }, boosts, if boosts == 1 { "" } else { "s" }
        ));
    }
    let members = s
        .get("members")
        .and_then(|m| m.as_array())
        .cloned()
        .unwrap_or_default();
    h.push_str(&format!("<h3 style=\"color:var(--header);font-size:15px;margin-bottom:6px\">Members ({} pre-filled)</h3><div class=\"ccx-row\">", members.len()));
    for m in members.iter().take(12) {
        if let Some(uid) = m.as_str() {
            h.push_str(&format!(
                "<span class=\"ccx-pill\">{}{}</span>",
                avatar_html(app, uid, 18, false, false),
                esc(&app.user_name(uid))
            ));
        }
    }
    h.push_str("</div>");
    h
}

fn ss_onboarding(app: &App, s: &Value) -> String {
    let _ = app;
    let on = s
        .get("onboarding")
        .and_then(|v| v.as_bool())
        .unwrap_or(true);
    let mut h = ss_title(
        "Onboarding",
        "Welcome new members with a Server Guide checklist.",
    );
    h.push_str(&setting_row(
        "Server Guide Onboarding",
        "Show a welcome checklist with to-dos to new members.",
        switcher(on, "ss-onboarding-toggle", ""),
    ));
    h.push_str(
        "<h3 style=\"color:var(--header);font-size:15px;margin:16px 0 6px\">Server Rules</h3>",
    );
    let rules = s
        .get("rules")
        .and_then(|r| r.as_array())
        .cloned()
        .unwrap_or_default();
    if rules.is_empty() {
        h.push_str("<p class=\"ccx-muted\" style=\"font-size:13px;margin-bottom:10px\">No rules set yet.</p>");
    } else {
        h.push_str(
            "<ol style=\"margin:0 0 12px 20px;font-size:14px;line-height:1.6;color:var(--text)\">",
        );
        for r in &rules {
            if let Some(t) = r.as_str() {
                h.push_str(&format!("<li>{}</li>", esc(t)));
            }
        }
        h.push_str("</ol>");
    }
    h.push_str("<h3 style=\"color:var(--header);font-size:15px;margin:14px 0 6px\">Guide To-Dos</h3><div class=\"ccx-card\"><div class=\"ccx-stack\" style=\"gap:6px\">");
    for (n, title, sub) in [
        (
            "1",
            "Create your first channel",
            "Text channels are where conversations happen.",
        ),
        ("2", "Say hello", "Send a message in any text channel."),
        (
            "3",
            "Personalize your profile",
            "Add a bio, avatar, name style or decoration.",
        ),
        (
            "4",
            "Invite your friends",
            "Servers are better with people in them.",
        ),
    ] {
        h.push_str(&format!("<div class=\"ccx-row\"><span class=\"ccx-pill\">{n}</span><span class=\"ccx-grow\"><b style=\"color:var(--header)\">{}</b><span class=\"ccx-muted\" style=\"display:block;font-size:12px\">{}</span></span></div>", esc(title), esc(sub)));
    }
    h.push_str("</div></div>");
    h.push_str("<div class=\"ccx-row\" style=\"margin-top:12px\"><button class=\"btn brand\" type=\"button\" data-act=\"guide\">Open Server Guide</button><button class=\"btn grey\" type=\"button\" data-act=\"invite\">Invite Friends</button></div>");
    h
}

fn ss_insights(app: &App, s: &Value) -> String {
    _ = app;
    let members = s
        .get("members")
        .and_then(|m| m.as_array())
        .map(|a| a.len())
        .unwrap_or(0);
    let roles = s
        .get("roles")
        .and_then(|r| r.as_array())
        .map(|a| a.len())
        .unwrap_or(0);
    let boosts = s.get("boosts").and_then(|v| v.as_u64()).unwrap_or(0);
    let mut text_ch = 0usize;
    let mut voice_ch = 0usize;
    let mut forum_ch = 0usize;
    let mut msgs_total = 0usize;
    let mut top = (String::from("None"), 0usize);
    if let Some(cats) = s.get("categories").and_then(|c| c.as_array()) {
        for ch in cats.iter().flat_map(|c| {
            c.get("channels")
                .and_then(|x| x.as_array())
                .into_iter()
                .flatten()
        }) {
            let ct = ch.get("type").and_then(|v| v.as_str()).unwrap_or("text");
            match ct {
                "voice" | "stage" => voice_ch += 1,
                "forum" => forum_ch += 1,
                _ => text_ch += 1,
            }
            let id = ch.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let name = ch
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or(id)
                .to_string();
            let n = app
                .state
                .messages
                .get(id)
                .and_then(|v| v.as_array())
                .map(|a| a.len())
                .unwrap_or(0);
            msgs_total += n;
            if n > top.1 {
                top = (name, n);
            }
        }
    }
    let created = s.get("createdAt").and_then(|v| v.as_f64()).unwrap_or(0.0);
    let created_txt = if created > 0.0 {
        let d = js_sys::Date::new(&wasm_bindgen::JsValue::from_f64(created));
        format!(
            "{:04}-{:02}-{:02}",
            d.get_full_year(),
            d.get_month() + 1,
            d.get_date()
        )
    } else {
        "Unknown".into()
    };
    let cards = [
        ("Members", members.to_string(), "users"),
        ("Messages", msgs_total.to_string(), "chat"),
        ("Text channels", text_ch.to_string(), "hash"),
        ("Voice channels", voice_ch.to_string(), "speaker"),
        ("Forum channels", forum_ch.to_string(), "forum"),
        ("Roles", roles.to_string(), "shield"),
        ("Boosts", boosts.to_string(), "boost"),
        ("Created", created_txt, "calendar"),
    ];
    let mut h = ss_title(
        "Server Insights",
        "A quick look at how this server is set up. Counts come from your local data.",
    );
    h.push_str("<div class=\"ccx-grid\" style=\"grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px\">");
    for (label, value, icon) in cards {
        h.push_str(&format!("<div class=\"ccx-card\"><div class=\"ccx-row\"><span style=\"color:var(--muted)\">{}</span><span class=\"ccx-grow ccx-muted\">{}</span></div><b style=\"color:var(--header);font-size:22px\">{}</b></div>", data::icon_w(icon, 18), esc(label), esc(&value)));
    }
    h.push_str("</div>");
    h.push_str(&format!("<div class=\"ccx-card\" style=\"margin-top:12px\"><b style=\"color:var(--header)\">Most active channel</b><div class=\"ccx-muted\">#{} — {} message{}</div></div>", esc(&top.0), top.1, if top.1 == 1 { "" } else { "s" }));
    h
}

fn ss_webpage(app: &App, s: &Value) -> String {
    _ = app;
    let on = s.get("webPage").and_then(|v| v.as_bool()).unwrap_or(false);
    let name = s.get("name").and_then(|v| v.as_str()).unwrap_or("Server");
    let desc = s.get("description").and_then(|v| v.as_str()).unwrap_or("");
    let code = s.get("invite").and_then(|v| v.as_str()).unwrap_or("");
    let members = s
        .get("members")
        .and_then(|m| m.as_array())
        .map(|a| a.len())
        .unwrap_or(0);
    let mut h = ss_title(
        "Server Web Page",
        "Publish a simple read-only info page for this server.",
    );
    h.push_str(&setting_row(
        "Public Server Page",
        "Publish a simple read-only info page for this server.",
        switcher(on, "ss-webpage-toggle", ""),
    ));
    h.push_str("<h3 style=\"color:var(--header);font-size:15px;margin:18px 0 8px\">Preview</h3>");
    h.push_str(&format!(
        "<div class=\"ccx-card\" style=\"max-width:520px;gap:10px;opacity:{}\"><div class=\"ccx-row\"><span style=\"width:56px;height:56px;border-radius:14px;background:var(--accent);display:grid;place-items:center;font-size:26px;overflow:hidden;flex:0 0 56px\">{}</span><div class=\"ccx-grow\"><b style=\"color:var(--header);font-size:18px\">{}</b><div class=\"ccx-muted\">{} member{} · invite code <code class=\"ccx-code\">{}</code></div></div><span class=\"ccx-pill\">{}</span></div><div class=\"ccx-muted\" style=\"font-size:14px\">{}</div><div class=\"ccx-row\"><button class=\"btn brand sm\" type=\"button\" data-act=\"invite\">Open Invite</button><button class=\"btn grey sm\" type=\"button\" data-act=\"guide\">Server Guide</button></div></div>",
        if on { "1" } else { "0.55" },
        super::state::State::server_icon(s),
        esc(name),
        members,
        if members == 1 { "" } else { "s" },
        esc(code),
        if on { "Published" } else { "Draft" },
        if desc.is_empty() { "No description yet. Add one in Server Overview.".to_string() } else { esc(desc) }
    ));
    h.push_str("<p class=\"ccx-muted\" style=\"font-size:12px;margin-top:10px\">Demo page: this preview shows what people see when they open your invite link. It is saved with the server and syncs when you are online.</p>");
    h
}

// ============================================================================
// Rich full profile (Board / Activity / Wishlist + mutual friends and servers)
// ============================================================================

pub fn rich_profile_html(app: &App, id: &str) -> String {
    let u = app.get_user(id);
    let uname = u
        .get("username")
        .and_then(|v| v.as_str())
        .unwrap_or(id)
        .to_string();
    let tab = if app.profile_tab.is_empty() {
        "board".to_string()
    } else {
        app.profile_tab.clone()
    };
    let st = studio_data(app);
    let games: Vec<String> = st
        .get("games")
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|x| x.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    let wishlist: Vec<String> = st
        .get("wishlist")
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|x| x.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    let suggested: Vec<String> = st
        .get("wishlistSuggested")
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|x| x.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    let fav = st
        .get("favoriteGame")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let hours = st
        .get("streamingHours")
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0) as i64;
    let played = st.get("gamesPlayed").and_then(|v| v.as_i64()).unwrap_or(0);

    let body = match tab.as_str() {
        "activity" => {
            let mut b = String::new();
            let act = render::activity_text(app, id);
            if !act.is_empty() {
                b.push_str(&format!("<div class=\"ccx-section\"><h4>Right Now</h4><div style=\"font-size:14px\">🎮 {}</div></div>", esc(&act)));
            }
            b.push_str(
                "<div class=\"ccx-section\"><h4>Game Collection</h4><div class=\"rp-tile\">",
            );
            let emo = ["🎯", "🛠️", "🕹️", "🧱", "🐸", "🦖", "🏙️", "⛏️"];
            for (i, g) in games.iter().enumerate() {
                b.push_str(&format!(
                    "<span style=\"--h:{}\" title=\"{}\">{}</span>",
                    (i * 47 + 200) % 360,
                    esc(g),
                    emo[i % emo.len()]
                ));
            }
            b.push_str("</div>");
            if games.is_empty() {
                b.push_str("<span class=\"ccx-muted\">No games added yet.</span>");
            } else {
                b.push_str("<div class=\"ccx-row\" style=\"margin-top:8px;flex-wrap:wrap\">");
                for g in games.iter().take(8) {
                    b.push_str(&format!("<span class=\"ccx-pill\">{}</span>", esc(g)));
                }
                b.push_str("</div>");
            }
            b.push_str("</div>");
            b.push_str(&format!(
                "<div class=\"ccx-section\"><h4>Stats</h4><div class=\"ccx-row\" style=\"flex-wrap:wrap\"><span class=\"ccx-pill\">Favorite game: {}</span><span class=\"ccx-pill\">{} h streamed</span><span class=\"ccx-pill\">{} games played</span></div></div>",
                esc(if fav.is_empty() { "None" } else { &fav }), hours, played
            ));
            b
        }
        "wishlist" => {
            let owned = id == "you" && !wishlist.is_empty();
            let items: Vec<String> = if owned {
                wishlist.clone()
            } else {
                suggested.clone()
            };
            let mut b =
                String::from("<div class=\"ccx-section\"><h4>Wishlist</h4><div class=\"rp-tile\">");
            let emo = ["🎁", "🌙", "🏮", "🕹️", "💎", "🌸", "☀️", "🔥"];
            for (i, w) in items.iter().take(8).enumerate() {
                b.push_str(&format!(
                    "<span style=\"--h:{}\" title=\"{}\">{}</span>",
                    (i * 41 + 280) % 360,
                    esc(w),
                    emo[i % emo.len()]
                ));
            }
            b.push_str("</div><div class=\"ccx-row\" style=\"margin-top:8px;flex-wrap:wrap\">");
            for w in items.iter().take(8) {
                b.push_str(&format!("<span class=\"ccx-pill\">{}</span>", esc(w)));
            }
            b.push_str("</div></div>");
            if id == "you" {
                b.push_str("<div class=\"ccx-row\"><button class=\"btn grey sm\" type=\"button\" data-act=\"studio\">Edit Wishlist in Studio</button></div>");
            }
            b
        }
        _ => {
            let mut b = String::new();
            let bio = u.get("bio").and_then(|v| v.as_str()).unwrap_or("");
            if let Some(note) = app
                .state
                .notes
                .get(id)
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
            {
                b.push_str(&format!("<div class=\"ccx-section\"><h4>Note</h4><div style=\"font-size:13px\">{}</div></div>", esc(note)));
            }
            b.push_str(&format!("<div class=\"ccx-section\"><h4>About Me</h4><div style=\"font-size:14px;line-height:1.45\">{}</div></div>", if bio.is_empty() { "<span class=\"ccx-muted\">No bio yet.</span>".to_string() } else { esc(bio) }));
            b.push_str(&profile_roles_html(app, id));
            b.push_str(&profile_connections_html(app, id));
            let badges = u
                .get("badges")
                .and_then(|v| v.as_array())
                .cloned()
                .unwrap_or_default();
            let badge_html: String = badges
                .iter()
                .filter_map(|x| x.as_str())
                .map(|bid| badge_img(bid, 26))
                .filter(|s| !s.is_empty())
                .collect();
            b.push_str(&format!("<div class=\"ccx-section\"><h4>Badges</h4><div class=\"ccx-badges big\">{}</div></div>", if badge_html.is_empty() { "<span class=\"ccx-muted\">No badges selected yet.</span>".to_string() } else { badge_html }));
            b
        }
    };

    let mut friend_ids: Vec<String> = app
        .state
        .friends
        .iter()
        .filter(|f| f.as_str() != id && f.as_str() != "you")
        .cloned()
        .collect();
    friend_ids.truncate(3);
    let friends_html: String = if friend_ids.is_empty() {
        "<p class=\"ccx-muted\" style=\"font-size:12px\">No mutual friends yet.</p>".to_string()
    } else {
        friend_ids.iter().map(|fid| format!(
            "<div class=\"rp-fr\">{}<div><b>{}</b><small>@{}</small></div><button class=\"ico-btn\" type=\"button\" data-act=\"profile\" data-id=\"{}\" aria-label=\"Open profile\">{}</button></div>",
            avatar_html(app, fid, 32, false, false), esc(&app.user_name(fid)), esc(&app.user_username(fid)), esc(fid), data::icon_w("chevRight", 16)
        )).collect()
    };

    let shared: Vec<Value> = app
        .state
        .servers
        .iter()
        .filter(|s| {
            s.get("members")
                .and_then(|m| m.as_array())
                .map(|a| a.iter().any(|x| x.as_str() == Some(id)))
                .unwrap_or(false)
        })
        .cloned()
        .collect();
    let servers_html: String = if shared.is_empty() {
        "<p class=\"ccx-muted\" style=\"font-size:12px\">No mutual servers yet.</p>".to_string()
    } else {
        shared.iter().take(4).map(|s| {
            let sid = s.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let sname = s.get("name").and_then(|v| v.as_str()).unwrap_or("Server");
            let scolor = s.get("color").and_then(|v| v.as_str()).unwrap_or("#5865f2");
            let count = s.get("members").and_then(|m| m.as_array()).map(|a| a.len()).unwrap_or(0);
            format!(
                "<div class=\"rp-srv\"><span class=\"rp-srv-ic\" style=\"background:{}\">{}</span><div><b>{}</b><small>{count} member{}</small></div><button class=\"ico-btn\" type=\"button\" data-act=\"rp-go\" data-id=\"{}\" aria-label=\"Open server\">{}</button></div>",
                esc(scolor), super::state::State::server_icon(s), esc(sname), if count == 1 { "" } else { "s" }, esc(sid), data::icon_w("chevRight", 16)
            )
        }).collect()
    };

    let card = profile_card_ex(app, id, false, false);
    let (left_open, wrap_style) = match render::frame_pb(app, id) {
        Some(pb) => (
            "<div class=\"prof-full-left\" style=\"padding:42px 30px 20px\">".to_string(),
            format!(" style=\"padding:0 0 {}px\"", pb + 10.0),
        ),
        None => ("<div class=\"prof-full-left\">".to_string(), String::new()),
    };
    let tabs_html = format!(
        r#"<div class="rp-tabs"><button type="button" class="rp-tab{}" data-act="rp-tab" data-id="board">Board</button><button type="button" class="rp-tab{}" data-act="rp-tab" data-id="activity">Activity</button><button type="button" class="rp-tab{}" data-act="rp-tab" data-id="wishlist">Wishlist</button><span class="grow"></span><button class="ico-btn" type="button" data-act="close-layer" aria-label="Close">{}</button></div>"#,
        if tab == "board" { " on" } else { "" },
        if tab == "activity" { " on" } else { "" },
        if tab == "wishlist" { " on" } else { "" },
        data::icon_w("x", 18)
    );
    let foot = if id == "you" {
        format!(
            r#"<div class="rp-foot"><button class="btn brand sm" type="button" data-act="studio">Edit Profile</button><span class="ccx-muted">@{}</span></div>"#,
            esc(&uname)
        )
    } else {
        format!(
            r#"<div class="rp-foot"><button class="btn brand sm" type="button" data-act="open-dm" data-id="{}">Message</button><span class="ccx-muted">@{}</span></div>"#,
            esc(id),
            esc(&uname)
        )
    };
    format!(
        r#"<div class="ccx-backdrop" data-act="close-layer" style="align-items:center;justify-content:center"><div class="prof-full" data-act="noop">{left_open}<div class="prof-full-cardwrap"{wrap_style}>{card}</div></div><div class="prof-full-right">{tabs_html}<div class="rp-scroll"><div class="rp-body" id="rpBody">{body}</div><div class="rp-mutual-sec"><h4>{} Mutual Friend{}</h4>{}</div><div class="rp-mutual-sec"><h4>{} Mutual Server{}</h4>{}</div></div>{}</div></div></div>"#,
        friend_ids.len(),
        if friend_ids.len() == 1 { "" } else { "s" },
        friends_html,
        shared.len().min(4),
        if shared.len().min(4) == 1 { "" } else { "s" },
        servers_html,
        foot,
        left_open = left_open,
        wrap_style = wrap_style,
        card = card
    )
}

// ============================================================================
// Composer app launcher and Server Guide
// ============================================================================

type AppLauncherSection<'a> = (&'a str, &'a [(&'a str, &'a str, &'a str)]);

pub fn app_launcher_body(app: &App) -> String {
    let q = app.apps_query.trim().to_lowercase();
    let sections: [AppLauncherSection; 3] = [
        (
            "Recents",
            &[("Discord", "🎮", "#5865f2"), ("Wordle", "🟩", "#538d4e")],
        ),
        (
            "Promoted",
            &[
                ("Wordle", "🟩", "#538d4e"),
                ("Magic Garden", "🌱", "#2f7d4f"),
                ("Farm Merge Valley", "🚜", "#8a5a2b"),
                ("YouTube", "▶️", "#ff0000"),
            ],
        ),
        ("Puzzle Games", &[("Daily Word Wheel", "🎡", "#6d28d9")]),
    ];
    let mut out = String::new();
    for (title, rows) in sections {
        let mut sec = String::new();
        for (name, emoji, color) in rows {
            if !q.is_empty() && !name.to_lowercase().contains(&q) {
                continue;
            }
            sec.push_str(&format!(
                r#"<button type="button" class="al-item" data-act="al-open" data-id="{}" data-emoji="{}"><span class="al-ic" style="--alc:{}">{}</span><span>{}</span>{}</button>"#,
                esc(name), esc(emoji), color, emoji, esc(name), data::icon_w("chevRight", 14)
            ));
        }
        if !sec.is_empty() {
            out.push_str(&format!(
                r#"<div class="al-sec"><div class="al-h">{}</div>{}</div>"#,
                esc(title),
                sec
            ));
        }
    }
    if out.is_empty() {
        out.push_str(r#"<div class="al-empty">No apps or commands match that search.</div>"#);
    }
    out
}

pub fn server_guide_body(app: &App) -> String {
    let Some(srv) = app.cur_server_ref() else {
        return String::new();
    };
    let name = srv
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("Server")
        .to_string();
    let desc = srv
        .get("description")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let color = srv
        .get("color")
        .and_then(|v| v.as_str())
        .unwrap_or("#5865f2")
        .to_string();
    let icon = super::state::State::server_icon(srv);
    let mut text_chs: Vec<(String, String, String)> = Vec::new();
    let mut first_cat = String::new();
    if let Some(cats) = srv.get("categories").and_then(|c| c.as_array()) {
        for cat in cats {
            let cid = cat
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if first_cat.is_empty() {
                first_cat = cid.clone();
            }
            for ch in cat
                .get("channels")
                .and_then(|c| c.as_array())
                .into_iter()
                .flatten()
            {
                let ct = ch.get("type").and_then(|v| v.as_str()).unwrap_or("text");
                if ct == "text" || ct == "announcement" || ct == "forum" {
                    let id = ch
                        .get("id")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string();
                    if !id.is_empty() {
                        let cname = ch
                            .get("name")
                            .and_then(|v| v.as_str())
                            .unwrap_or(&id)
                            .to_string();
                        let topic = ch
                            .get("topic")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_string();
                        text_chs.push((id, cname, topic));
                    }
                }
            }
        }
    }
    let has_text = !text_chs.is_empty();
    let said = text_chs.iter().any(|(id, _, _)| {
        app.state.msgs(id).iter().any(|m| {
            let a = m
                .get("authorId")
                .or_else(|| m.get("author_id"))
                .and_then(|v| v.as_str())
                == Some("you");
            a && !m.get("sys").and_then(|v| v.as_bool()).unwrap_or(false)
        })
    });
    let p = &app.state.config["profile"];
    let default_bio = data::value("DEFAULT_CONFIG")
        .get("profile")
        .and_then(|x| x.get("bio"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let styled = p
        .get("avatarImg")
        .and_then(|v| v.as_str())
        .map(|s| !s.is_empty())
        .unwrap_or(false)
        || p.get("decoration")
            .and_then(|v| v.as_str())
            .map(|s| !s.is_empty() && s != "none")
            .unwrap_or(false)
        || p.get("nameplate")
            .and_then(|v| v.as_str())
            .map(|s| !s.is_empty() && s != "none")
            .unwrap_or(false)
        || p.get("nameEffect")
            .and_then(|v| v.as_str())
            .map(|s| !s.is_empty() && s != "solid")
            .unwrap_or(false)
        || p.get("bio")
            .and_then(|v| v.as_str())
            .map(|s| !s.is_empty() && s != default_bio)
            .unwrap_or(false);
    let invited = srv
        .get("guide")
        .and_then(|g| g.get("invited"))
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let todos: [(bool, &str, &str, &str, &str, String); 4] = [
        (
            has_text,
            "Create your first channel",
            "Text channels are where conversations happen.",
            "new-channel",
            "Create",
            first_cat,
        ),
        (
            said,
            "Say hello",
            "Send a message in any text channel.",
            "guide-hello",
            "Go",
            String::new(),
        ),
        (
            styled,
            "Personalize your profile",
            "Add a bio, avatar, name style or decoration.",
            "guide-profile",
            "Open",
            String::new(),
        ),
        (
            invited,
            "Invite your friends",
            "Servers are better with people in them.",
            "invite",
            "Invite",
            String::new(),
        ),
    ];
    let done_n = todos.iter().filter(|t| t.0).count();
    let mut h = format!(
        r#"<div class="guide" style="padding:0;max-width:none"><div class="guide-hero" style="--gc:{}"><span class="guide-icon">{}</span><div><h2>Welcome to {}!</h2><p>{}</p><small>Use this guide to get the server ready for new members.</small></div></div>"#,
        esc(&color),
        icon,
        esc(&name),
        if desc.is_empty() {
            "This server has no description yet. Add one in Server Overview.".to_string()
        } else {
            esc(&desc)
        }
    );
    h.push_str(&format!(r#"<h3 class="guide-h">New Member To-Dos <span>{} of {}</span></h3><div class="guide-bar"><span style="width:{}%"></span></div><div class="guide-todos">"#, done_n, todos.len(), done_n * 100 / todos.len().max(1)));
    for (done, title, sub, act, label, extra) in &todos {
        let attrs = if act == &"new-channel" {
            format!(r#"data-id="{}""#, esc(extra))
        } else {
            String::new()
        };
        let disabled = if *done { " disabled" } else { "" };
        let mark = if *done {
            data::icon_w("check", 12)
        } else {
            String::new()
        };
        h.push_str(&format!(
            r#"<div class="todo{}" style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;background:var(--hover);border:1px solid var(--border)"><span style="width:22px;height:22px;border-radius:50%;display:grid;place-items:center;border:2px solid {};color:var(--green)">{}</span><div style="flex:1;min-width:0"><b style="color:var(--header);display:block">{}</b><small class="ccx-muted">{}</small></div><button class="btn{} sm" type="button" data-act="{}" {} aria-label="{}"{}>{}</button></div>"#,
            if *done { " done" } else { "" },
            if *done { "var(--green)" } else { "var(--muted)" },
            mark,
            esc(title), esc(sub),
            if *done { " grey" } else { " brand" }, act, attrs, esc(label), disabled, esc(label)
        ));
    }
    h.push_str(r#"</div><h3 class="guide-h">Resource Channels</h3><div class="guide-res">"#);
    if text_chs.is_empty() {
        h.push_str(r#"<p class="ccx-muted">No text channels yet. Create one to get started.</p>"#);
    }
    for (id, cname, topic) in text_chs.iter().take(6) {
        h.push_str(&format!(
            r#"<button class="guide-ch" type="button" data-act="open-channel" data-id="{}"><span class="gly">{}</span><span><b>#{}</b><small>{}</small></span></button>"#,
            esc(id), data::icon_w("hash", 22), esc(cname), esc(if topic.is_empty() { "No topic set." } else { topic })
        ));
    }
    h.push_str("</div></div>");
    h
}
