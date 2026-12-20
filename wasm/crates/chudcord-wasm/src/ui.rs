//! DOM renderer: Discord-styled layout rebuilt from `Store` snapshots.
//! Every render function reads the store, rebuilds its region and (where
//! relevant) attaches fresh listeners. No virtual DOM, no diffing.

use crate::app::{App, AVATAR_COLORS};
use crate::dom::{child, element, on, root, set_text};
use crate::dom::{document, schedule_remove};
use chudcord_core::models::initials_of;
use std::rc::Rc;
use wasm_bindgen::JsCast;
use web_sys::{Event, HtmlElement, HtmlInputElement, KeyboardEvent};

// ── login ────────────────────────────────────────────────────────────────

pub fn render_login(app: &Rc<App>) {
    let app_root = root();
    app_root.set_inner_html("");

    let screen = element("div", "login-screen");
    screen.set_id("chudcord-login");
    app_root.append_child(&screen).expect("append login screen");

    let card = child(&screen, "div", "login-card");
    let logo = child(&card, "div", "login-logo");
    set_text(&logo, "chudcord");
    let sub = child(&card, "div", "login-sub");
    set_text(&sub, "native core · webassembly");

    let input: HtmlInputElement = child(&card, "input", "login-input")
        .dyn_into()
        .expect("input element");
    input.set_attribute("type", "password").ok();
    input.set_attribute("placeholder", "bot token").ok();
    input.set_attribute("autocomplete", "off").ok();
    input.set_attribute("spellcheck", "false").ok();

    let error = child(&card, "div", "login-error hidden");
    error.set_id("chudcord-login-error");

    let button: HtmlElement = child(&card, "button", "login-button");
    button.set_id("chudcord-login-button");
    set_text(&button, "Log In");

    let hint = child(&card, "div", "login-hint");
    set_text(
        &hint,
        "targets the discord rest + gateway pipe by default — override with ?rest= ?gateway= ?port= ?intents=",
    );

    let submit = {
        let app = Rc::clone(app);
        let input = input.clone();
        move || {
            let token = input.value().trim().to_string();
            if !token.is_empty() {
                app.login(token);
            }
        }
    };
    on(&button, "click", {
        let submit = submit.clone();
        move |_event: Event| submit()
    });
    on(&input, "keydown", move |event| {
        if let Ok(key) = event.dyn_into::<KeyboardEvent>() {
            if key.key() == "Enter" {
                submit();
            }
        }
    });
    let _ = input.focus();
}

pub fn show_login_error(message: &str) {
    if let Some(node) = document().get_element_by_id("chudcord-login-error") {
        node.set_text_content(Some(message));
        node.set_attribute("class", "login-error").ok();
    }
}

pub fn set_login_busy(busy: bool) {
    if let Some(node) = document().get_element_by_id("chudcord-login-button") {
        let Ok(button) = node.dyn_into::<HtmlElement>() else {
            return;
        };
        if busy {
            button.set_attribute("disabled", "true").ok();
            set_text(&button, "Connecting…");
        } else {
            button.remove_attribute("disabled").ok();
            set_text(&button, "Log In");
        }
    }
}

// ── shell ────────────────────────────────────────────────────────────────

pub fn render_shell(app: &Rc<App>) {
    // Drop the login screen (render_shell only runs after a successful READY).
    if let Some(node) = document().get_element_by_id("chudcord-login") {
        node.remove();
    }

    let app_root = root();
    app_root.set_inner_html("");
    let shell = child(&app_root, "div", "shell");
    let rail = child(&shell, "div", "rail");
    let sidebar = child(&shell, "div", "sidebar");
    let main = child(&shell, "div", "main");

    let header = child(&main, "div", "chat-header");
    let header_title = child(&header, "div", "chat-header-title");
    let header_topic = child(&header, "div", "chat-header-topic");

    let messages = child(&main, "div", "messages");

    let composer = child(&main, "div", "composer");
    let composer_input: HtmlInputElement = child(&composer, "input", "composer-input")
        .dyn_into()
        .expect("input element");
    composer_input.set_id("chudcord-composer-input");
    composer_input.set_attribute("placeholder", "Message").ok();
    composer_input.set_attribute("autocomplete", "off").ok();
    let send = child(&composer, "button", "composer-send");
    set_text(&send, "Send");

    let submit = {
        let app = Rc::clone(app);
        let input = composer_input.clone();
        move || {
            let content = input.value();
            if !content.trim().is_empty() {
                input.set_value("");
                app.send_current_message(content);
            }
        }
    };
    on(&send, "click", {
        let submit = submit.clone();
        move |_event: Event| submit()
    });
    on(&composer_input, "keydown", {
        let submit = submit.clone();
        move |event| {
            if let Ok(key) = event.dyn_into::<KeyboardEvent>() {
                if key.key() == "Enter" {
                    submit();
                }
            }
        }
    });

    *app.shell.borrow_mut() = Some(crate::app::ShellDom {
        rail,
        sidebar,
        header_title,
        header_topic,
        messages,
    });
}

/// Scoped helper: clone a handle out of the shell borrow, then use it.
fn shell_part<T>(app: &Rc<App>, pick: impl FnOnce(&crate::app::ShellDom) -> T) -> Option<T> {
    let shell = app.shell.borrow();
    shell.as_ref().map(pick)
}

// ── regions ──────────────────────────────────────────────────────────────

pub fn render_rail(app: &Rc<App>) {
    let Some(rail) = shell_part(app, |s| s.rail.clone()) else {
        return;
    };
    rail.set_inner_html("");

    let home = child(&rail, "button", "rail-item rail-home");
    set_text(&home, "@");
    home.set_attribute("title", "Direct Messages").ok();
    if app.active_guild.get().is_none() {
        home.set_attribute("class", "rail-item rail-home rail-active")
            .ok();
    }
    on(&home, "click", {
        let app = Rc::clone(app);
        move |_event: Event| app.select_guild(None)
    });

    for guild in app.store.borrow().guild_list() {
        let button = child(&rail, "button", "rail-item");
        set_text(&button, &guild_initials(&guild.name));
        button.set_attribute("title", &guild.name).ok();
        if app.active_guild.get() == Some(guild.id) {
            button.set_attribute("class", "rail-item rail-active").ok();
        }
        on(&button, "click", {
            let app = Rc::clone(app);
            let id = guild.id;
            move |_event: Event| app.select_guild(Some(id))
        });
    }
}

pub fn render_sidebar(app: &Rc<App>) {
    let Some(sidebar) = shell_part(app, |s| s.sidebar.clone()) else {
        return;
    };
    sidebar.set_inner_html("");

    match app.active_guild.get() {
        None => {
            let label = child(&sidebar, "div", "sidebar-label");
            set_text(&label, "Direct Messages");
            let dms = app.store.borrow().dm_list();
            if dms.is_empty() {
                let empty = child(&sidebar, "div", "sidebar-empty");
                set_text(&empty, "No DMs yet");
            }
            for dm in dms {
                let partner = dm
                    .recipients
                    .first()
                    .map(|u| u.display_name().to_string())
                    .unwrap_or_else(|| dm.display_name());
                let row = child(&sidebar, "button", "channel-row");
                if app.active_channel.get() == Some(dm.id) {
                    row.set_attribute("class", "channel-row channel-active")
                        .ok();
                }
                let avatar = child(&row, "span", "dm-avatar");
                set_text(&avatar, &initials_of(&partner));
                avatar
                    .set_attribute("style", &format!("background: {}", accent(dm.id.as_u64())))
                    .ok();
                let name = child(&row, "span", "channel-name");
                set_text(&name, &partner);
                on(&row, "click", {
                    let app = Rc::clone(app);
                    let id = dm.id;
                    move |_event: Event| app.open_channel(id)
                });
            }
        }
        Some(guild_id) => {
            let guild_name = app
                .store
                .borrow()
                .guilds
                .get(&guild_id)
                .map(|g| g.name.clone())
                .unwrap_or_else(|| "Unknown Guild".to_string());
            let head = child(&sidebar, "div", "sidebar-guild-name");
            set_text(&head, &guild_name);

            let channels = app.store.borrow().text_channels(guild_id);
            if channels.is_empty() {
                let empty = child(&sidebar, "div", "sidebar-empty");
                set_text(&empty, "No text channels");
            }
            for channel in channels {
                let row = child(&sidebar, "button", "channel-row");
                if app.active_channel.get() == Some(channel.id) {
                    row.set_attribute("class", "channel-row channel-active")
                        .ok();
                }
                let hash = child(&row, "span", "channel-hash");
                set_text(&hash, "#");
                let name = child(&row, "span", "channel-name");
                set_text(&name, &channel.display_name());
                on(&row, "click", {
                    let app = Rc::clone(app);
                    let id = channel.id;
                    move |_event: Event| app.open_channel(id)
                });
            }
        }
    }
}

pub fn render_chat_header(app: &Rc<App>) {
    let Some((title, topic)) =
        shell_part(app, |s| (s.header_title.clone(), s.header_topic.clone()))
    else {
        return;
    };
    let active = app.active_channel.get();
    let channel = active.and_then(|id| app.store.borrow().channels.get(&id).cloned());
    match channel {
        Some(channel) => {
            let prefix = if channel.is_dm() { "@" } else { "#" };
            set_text(&title, &format!("{prefix} {}", channel.display_name()));
            set_text(&topic, channel.topic.as_deref().unwrap_or(""));
            if let Some(input) = document().get_element_by_id("chudcord-composer-input") {
                let placeholder = format!("Message {prefix} {}", channel.display_name());
                input.set_attribute("placeholder", &placeholder).ok();
            }
        }
        None => {
            set_text(&title, "chudcord");
            set_text(&topic, "pick a channel from the sidebar");
        }
    }
}

pub fn render_messages(app: &Rc<App>) {
    let Some(messages) = shell_part(app, |s| s.messages.clone()) else {
        return;
    };
    messages.set_inner_html("");

    let Some(channel) = app.active_channel.get() else {
        let empty = child(&messages, "div", "messages-empty");
        set_text(&empty, "Select a channel to start chatting.");
        return;
    };

    let list = app.store.borrow().messages_of(channel);
    if list.is_empty() {
        let empty = child(&messages, "div", "messages-empty");
        set_text(&empty, "No messages here yet — say hi.");
    }
    for message in list {
        let row = child(&messages, "div", "message-row");
        let avatar = child(&row, "div", "message-avatar");
        set_text(&avatar, &message.author.initials());
        avatar
            .set_attribute(
                "style",
                &format!("background: {}", accent(message.author.id.as_u64())),
            )
            .ok();

        let body = child(&row, "div", "message-body");
        let head = child(&body, "div", "message-head");
        let name = child(&head, "span", "message-author");
        set_text(&name, message.author.display_name());
        name.set_attribute(
            "style",
            &format!("color: {}", accent(message.author.id.as_u64())),
        )
        .ok();
        let time = child(&head, "span", "message-time");
        set_text(&time, &message.short_time());
        if message.edited_timestamp.is_some() {
            let edited = child(&head, "span", "message-edited");
            set_text(&edited, "(edited)");
        }

        let content = child(&body, "div", "message-content");
        match message.fallback_content() {
            Some(placeholder) => set_text(&content, &placeholder),
            None => set_text(&content, &message.content),
        }
    }

    // Stick to the newest message.
    messages.set_scroll_top(messages.scroll_height());
}

// ── small utilities ──────────────────────────────────────────────────────

pub fn focus_composer() {
    if let Some(node) = document().get_element_by_id("chudcord-composer-input") {
        if let Ok(input) = node.dyn_into::<HtmlInputElement>() {
            let _ = input.focus();
        }
    }
}

pub fn toast(message: &str) {
    if let Some(existing) = document().get_element_by_id("chudcord-toast") {
        existing.remove();
    }
    let body = document().body().expect("body");
    let toast = child(&body, "div", "toast");
    toast.set_id("chudcord-toast");
    set_text(&toast, message);
    schedule_remove("chudcord-toast", 4_000);
}

/// Deterministic accent color for avatars and usernames.
fn accent(id: u64) -> &'static str {
    AVATAR_COLORS[(id % AVATAR_COLORS.len() as u64) as usize]
}

fn guild_initials(name: &str) -> String {
    if name.trim().is_empty() {
        return "?".to_string();
    }
    initials_of(name)
}
