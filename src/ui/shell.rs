//! Application shell: guild rail, sidebar, chat frame, member list and the
//! user panel. Owns the long-lived DOM nodes the other UI modules render
//! into.

use std::cell::RefCell;
use std::rc::Rc;

use wasm_bindgen::prelude::Closure;
use wasm_bindgen::{JsCast, JsValue};
use wasm_bindgen_futures::spawn_local;

use crate::model::Member;
use crate::state::View;
use crate::ui::{chat, dom, App};

/// Handles to the shell's live DOM nodes.
pub struct Shell {
    pub rail_home: web_sys::HtmlElement,
    pub rail_guilds: web_sys::HtmlElement,
    pub sidebar: web_sys::HtmlElement,
    pub sb_title: web_sys::HtmlElement,
    pub sb_list: web_sys::HtmlElement,
    pub user_avatar: web_sys::HtmlImageElement,
    pub user_name: web_sys::HtmlElement,
    pub chat_title: web_sys::HtmlElement,
    pub chat_topic: web_sys::HtmlElement,
    pub chat_scroll: web_sys::HtmlElement,
    pub composer_input: web_sys::HtmlInputElement,
    pub composer_error: web_sys::HtmlElement,
    pub typing_bar: web_sys::HtmlElement,
    pub members_header: web_sys::HtmlElement,
    pub member_list: web_sys::HtmlElement,
    /// Shell-level handlers (menu, composer, scroll, home). Never read —
    /// owned purely to keep the JS closures alive for the app lifetime.
    #[allow(dead_code)]
    closures: Vec<Closure<dyn FnMut(JsValue)>>,
    /// Handlers attached to rail buttons; rebuilt on every rail render.
    rail_closures: Vec<Closure<dyn FnMut(JsValue)>>,
    /// Handlers attached to sidebar rows; rebuilt on every sidebar render.
    sidebar_closures: Vec<Closure<dyn FnMut(JsValue)>>,
}

/// Builds the application shell and mounts it into `#app`.
pub fn build(app: &Rc<RefCell<App>>) {
    let root = dom::by_id("app").expect("#app root should exist");
    dom::clear(&root);

    let app_el = dom::elc("div", "cc-app");
    let rail = dom::elc("nav", "cc-rail");
    let sidebar = dom::elc("aside", "cc-sidebar");
    let main = dom::elc("main", "cc-main");
    let members = dom::elc("aside", "cc-members");

    // Guild rail ------------------------------------------------------
    let rail_home = dom::elc("button", "cc-rail-home");
    rail_home.set_attribute("type", "button").ok();
    rail_home.set_attribute("title", "Direct Messages").ok();
    rail_home
        .set_attribute("aria-label", "Direct Messages")
        .ok();
    dom::append(&rail_home, &dom::icon("home"));
    dom::append(&rail, &rail_home);
    let rail_sep = dom::elc("div", "cc-rail-sep");
    dom::append(&rail, &rail_sep);
    let rail_guilds = dom::elc("div", "cc-rail-guilds");
    dom::append(&rail, &rail_guilds);

    // Sidebar ----------------------------------------------------------
    let sb_title = dom::elc("span", "cc-sidebar-title");
    let sb_header = dom::elc("header", "cc-sidebar-header");
    dom::append(&sb_header, &sb_title);
    let sb_list = dom::elc("div", "cc-channel-list");
    let user_panel = dom::elc("div", "cc-user-panel");
    let user_avatar = dom::img("", "", "cc-avatar");
    let user_text = dom::elc("div", "cc-user-name");
    let user_name = dom::elc("strong", "cc-user-name-line");
    dom::append(&user_text, &user_name);
    let user_status = dom::elc("small", "cc-user-status");
    user_status.set_text_content(Some("online"));
    dom::append(&user_text, &user_status);
    let user_dot = dom::elc("span", "cc-user-dot");
    dom::append(&user_panel, &user_avatar);
    dom::append(&user_panel, &user_text);
    dom::append(&user_panel, &user_dot);
    dom::append(&sidebar, &sb_header);
    dom::append(&sidebar, &sb_list);
    dom::append(&sidebar, &user_panel);

    // Main column --------------------------------------------------------
    let menu_btn = dom::elc("button", "cc-menu-btn");
    menu_btn.set_attribute("type", "button").ok();
    menu_btn
        .set_attribute("aria-label", "Toggle channel list")
        .ok();
    dom::append(&menu_btn, &dom::icon("menu"));
    let chat_title = dom::elc("span", "cc-chat-title");
    let chat_topic = dom::elc("span", "cc-chat-topic");
    let chat_header = dom::elc("header", "cc-chat-header");
    dom::append(&chat_header, &menu_btn);
    dom::append(&chat_header, &chat_title);
    dom::append(&chat_header, &chat_topic);
    let chat_scroll = dom::elc("div", "cc-chat-scroll");
    let typing_bar = dom::elc("div", "cc-typing");
    typing_bar.set_attribute("aria-live", "polite").ok();
    let composer_row = dom::elc("div", "cc-composer-row");
    let composer_input = dom::el("input").unchecked_into::<web_sys::HtmlInputElement>();
    composer_input.set_class_name("cc-composer-input");
    composer_input.set_type("text");
    composer_input.set_max_length(2000);
    composer_input.set_attribute("aria-label", "Message").ok();
    let send_btn = dom::elc("button", "cc-composer-send");
    send_btn.set_attribute("type", "submit").ok();
    send_btn.set_attribute("aria-label", "Send message").ok();
    dom::append(&send_btn, &dom::icon("send"));
    dom::append(&composer_row, &composer_input);
    dom::append(&composer_row, &send_btn);
    let composer_error = dom::elc("div", "cc-composer-error");
    let composer_form = dom::elc("form", "cc-composer");
    dom::append(&composer_form, &composer_row);
    dom::append(&composer_form, &composer_error);
    dom::append(&main, &chat_header);
    dom::append(&main, &chat_scroll);
    dom::append(&main, &typing_bar);
    dom::append(&main, &composer_form);

    // Member list ------------------------------------------------------
    let members_header = dom::elc("header", "cc-members-header");
    members_header.set_text_content(Some("Members"));
    let member_list = dom::elc("div", "cc-member-list");
    dom::append(&members, &members_header);
    dom::append(&members, &member_list);

    dom::append(&app_el, &rail);
    dom::append(&app_el, &sidebar);
    dom::append(&app_el, &main);
    dom::append(&app_el, &members);
    dom::append(&root, &app_el);

    let mut closures: Vec<Closure<dyn FnMut(JsValue)>> = Vec::new();

    // Mobile sidebar toggle.
    {
        let sidebar_el = sidebar.clone();
        let on_menu = Closure::<dyn FnMut(JsValue)>::new(move |_event: JsValue| {
            sidebar_el.class_list().toggle("cc-sidebar-open").ok();
        });
        menu_btn.set_onclick(Some(on_menu.as_ref().unchecked_ref()));
        closures.push(on_menu);
    }

    // Composer submit.
    {
        let rc = app.clone();
        let on_submit = Closure::<dyn FnMut(JsValue)>::new(move |event: JsValue| {
            let event: web_sys::Event = event.unchecked_into();
            event.prevent_default();
            chat::send_current_message(&rc);
        });
        composer_form.set_onsubmit(Some(on_submit.as_ref().unchecked_ref()));
        closures.push(on_submit);
    }

    // Infinite scroll for older history.
    {
        let rc = app.clone();
        let on_scroll = Closure::<dyn FnMut(JsValue)>::new(move |_event: JsValue| {
            chat::maybe_load_older(&rc);
        });
        chat_scroll.set_onscroll(Some(on_scroll.as_ref().unchecked_ref()));
        closures.push(on_scroll);
    }

    // Rail home -> direct messages.
    {
        let rc = app.clone();
        let on_home = Closure::<dyn FnMut(JsValue)>::new(move |_event: JsValue| {
            select_dm_home(&rc);
        });
        rail_home.set_onclick(Some(on_home.as_ref().unchecked_ref()));
        closures.push(on_home);
    }

    let shell = Shell {
        rail_home,
        rail_guilds,
        sidebar,
        sb_title,
        sb_list,
        user_avatar,
        user_name,
        chat_title,
        chat_topic,
        chat_scroll,
        composer_input,
        composer_error,
        typing_bar,
        members_header,
        member_list,
        closures,
        rail_closures: Vec::new(),
        sidebar_closures: Vec::new(),
    };
    app.borrow_mut().shell = Some(shell);
}

/// Rebuilds the guild rail from state.
pub fn rerender_rail(app: &Rc<RefCell<App>>) {
    let a = &mut *app.borrow_mut();
    let Some(shell) = a.shell.as_mut() else {
        return;
    };
    shell.rail_closures.clear();
    dom::clear(&shell.rail_guilds);
    let active_view = a.state.view.clone();
    for guild in &a.state.guilds {
        let guild_id = guild.id.clone();
        let is_active = active_view == View::Guild(guild_id.clone());
        let button = dom::elc(
            "button",
            if is_active {
                "cc-rail-guild cc-active"
            } else {
                "cc-rail-guild"
            },
        );
        button.set_attribute("type", "button").ok();
        button.set_attribute("title", &guild.name).ok();
        match dom::guild_icon_url(guild) {
            Some(url) => dom::append(&button, &dom::img(&url, &guild.name, "cc-rail-icon")),
            None => {
                let letter = dom::elc("span", "cc-rail-letter");
                let initial = guild
                    .name
                    .chars()
                    .next()
                    .unwrap_or('?')
                    .to_uppercase()
                    .next()
                    .unwrap_or('?');
                letter.set_text_content(Some(&initial.to_string()));
                dom::append(&button, &letter);
            }
        }
        let rc = app.clone();
        let on_click = Closure::<dyn FnMut(JsValue)>::new(move |_event: JsValue| {
            select_guild(&rc, &guild_id, None);
        });
        button.set_onclick(Some(on_click.as_ref().unchecked_ref()));
        shell.rail_closures.push(on_click);
        dom::append(&shell.rail_guilds, &button);
    }
}

/// Rebuilds the sidebar (guild channels or DM list) from state.
pub fn rerender_sidebar(app: &Rc<RefCell<App>>) {
    let a = &mut *app.borrow_mut();
    let Some(shell) = a.shell.as_mut() else {
        return;
    };
    shell.sidebar_closures.clear();
    dom::clear(&shell.sb_list);
    match a.state.view.clone() {
        View::DirectMessages => {
            shell.sb_title.set_text_content(Some("Direct Messages"));
            let active = a.state.active_channel.clone();
            for channel in &a.state.dm_channels {
                let row = dm_row(channel);
                mark_active(&row, active.as_deref() == Some(channel.id.as_str()));
                let channel_id = channel.id.clone();
                let rc = app.clone();
                let on_click = Closure::<dyn FnMut(JsValue)>::new(move |_event: JsValue| {
                    select_channel(&rc, &channel_id);
                });
                row.set_onclick(Some(on_click.as_ref().unchecked_ref()));
                shell.sidebar_closures.push(on_click);
                dom::append(&shell.sb_list, &row);
            }
            if a.state.dm_channels.is_empty() {
                let empty = dom::elc("div", "cc-sidebar-empty");
                empty.set_text_content(Some("No direct messages yet."));
                dom::append(&shell.sb_list, &empty);
            }
        }
        View::Guild(guild_id) => {
            let title = a
                .state
                .guild(&guild_id)
                .map(|guild| guild.name.clone())
                .unwrap_or_else(|| "Unknown Guild".to_string());
            shell.sb_title.set_text_content(Some(&title));
            let active = a.state.active_channel.clone();
            let channels: Vec<&crate::model::Channel> = a.state.text_channels_for(&guild_id);
            for channel in channels {
                let row = dom::elc(
                    "button",
                    if active.as_deref() == Some(channel.id.as_str()) {
                        "cc-channel cc-active"
                    } else {
                        "cc-channel"
                    },
                );
                row.set_attribute("type", "button").ok();
                let hash = dom::elc("span", "cc-channel-hash");
                hash.set_text_content(Some("#"));
                dom::append(&row, &hash);
                let name = dom::elc("span", "cc-channel-name");
                name.set_text_content(Some(&channel.label()));
                dom::append(&row, &name);
                let channel_id = channel.id.clone();
                let rc = app.clone();
                let on_click = Closure::<dyn FnMut(JsValue)>::new(move |_event: JsValue| {
                    select_channel(&rc, &channel_id);
                });
                row.set_onclick(Some(on_click.as_ref().unchecked_ref()));
                shell.sidebar_closures.push(on_click);
                dom::append(&shell.sb_list, &row);
            }
            if a.state.text_channels_for(&guild_id).is_empty() {
                let empty = dom::elc("div", "cc-sidebar-empty");
                empty.set_text_content(Some("Loading channels..."));
                dom::append(&shell.sb_list, &empty);
            }
        }
    }
}

fn dm_row(channel: &crate::model::Channel) -> web_sys::HtmlElement {
    let row = dom::elc("button", "cc-channel");
    row.set_attribute("type", "button").ok();
    if let Some(user) = channel.recipients.first() {
        dom::append(
            &row,
            &dom::img(&dom::avatar_url(user), user.display_name(), "cc-avatar"),
        );
    }
    let name = dom::elc("span", "cc-channel-name");
    name.set_text_content(Some(&channel.label()));
    dom::append(&row, &name);
    row
}

fn mark_active(row: &web_sys::HtmlElement, active: bool) {
    if active {
        row.set_class_name("cc-channel cc-active");
    }
}

/// Switches to a guild and opens its first (or preferred) channel.
pub fn select_guild(app: &Rc<RefCell<App>>, guild_id: &str, prefer_channel: Option<&str>) {
    {
        let mut a = app.borrow_mut();
        a.state.view = View::Guild(guild_id.to_string());
        a.state.active_channel = prefer_channel.map(str::to_string).or_else(|| {
            a.state
                .text_channels_for(guild_id)
                .first()
                .map(|channel| channel.id.clone())
        });
    }
    rerender_rail(app);
    rerender_sidebar(app);
    fetch_members(app.clone(), guild_id.to_string());
    let active = app.borrow().state.active_channel.clone();
    match active {
        Some(channel_id) => chat::open_channel(app, &channel_id),
        None => render_chat_placeholder(app, "Loading channels..."),
    }
}

/// Switches to the direct-messages home view.
pub fn select_dm_home(app: &Rc<RefCell<App>>) {
    {
        let mut a = app.borrow_mut();
        a.state.view = View::DirectMessages;
        a.state.active_channel = None;
    }
    rerender_rail(app);
    rerender_sidebar(app);
    render_member_list(app);
    render_chat_placeholder(
        app,
        "Welcome to Chudcord. Pick a conversation from the sidebar, or a server from the rail.",
    );
}

/// Activates a specific channel (used by sidebar clicks).
pub fn select_channel(app: &Rc<RefCell<App>>, channel_id: &str) {
    let guild_id = {
        let mut a = app.borrow_mut();
        a.state.active_channel = Some(channel_id.to_string());
        a.state
            .channel(channel_id)
            .and_then(|channel| channel.guild_id.clone())
    };
    if let Some(guild_id) = guild_id {
        let switched = {
            let mut a = app.borrow_mut();
            if a.state.view != View::Guild(guild_id.clone()) {
                a.state.view = View::Guild(guild_id.clone());
                true
            } else {
                false
            }
        };
        if switched {
            rerender_rail(app);
            fetch_members(app.clone(), guild_id);
        }
    }
    rerender_sidebar(app);
    chat::open_channel(app, channel_id);
}

/// Fetches guild members in the background and refreshes the member list.
pub fn fetch_members(app: Rc<RefCell<App>>, guild_id: String) {
    spawn_local(async move {
        let rest = app.borrow().rest.clone();
        let result = rest
            .get::<Vec<Member>>(&format!("/guilds/{guild_id}/members?limit=200"))
            .await;
        match result {
            Ok(members) => {
                let is_current = {
                    let mut a = app.borrow_mut();
                    for member in &members {
                        if let Some(user) = &member.user {
                            a.state
                                .user_names
                                .insert(user.id.clone(), user.display_name().to_string());
                        }
                    }
                    a.state.members.insert(guild_id.clone(), members);
                    a.state.view == View::Guild(guild_id.clone())
                };
                if is_current {
                    render_member_list(&app);
                }
            }
            Err(err) => {
                dom::log_warn(&format!(
                    "member list unavailable for guild {guild_id}: {err}"
                ));
            }
        }
    });
}

/// Rebuilds the member list for the active guild.
pub fn render_member_list(app: &Rc<RefCell<App>>) {
    let a = app.borrow_mut();
    let Some(shell) = a.shell.as_ref() else {
        return;
    };
    match a.state.view.clone() {
        View::Guild(guild_id) => {
            let members = a.state.members.get(&guild_id).cloned().unwrap_or_default();
            shell
                .members_header
                .set_text_content(Some(&format!("Members - {}", members.len())));
            dom::clear(&shell.member_list);
            for member in members {
                let row = dom::elc("div", "cc-member");
                let (avatar_src, alt) = member
                    .user
                    .as_ref()
                    .map(|user| (dom::avatar_url(user), user.display_name().to_string()))
                    .unwrap_or_else(|| (String::new(), String::from("Unknown")));
                dom::append(&row, &dom::img(&avatar_src, &alt, "cc-avatar"));
                let name = dom::elc("span", "cc-member-name");
                name.set_text_content(Some(&member.display_name()));
                dom::append(&row, &name);
                dom::append(&shell.member_list, &row);
            }
        }
        View::DirectMessages => {
            shell.members_header.set_text_content(Some(""));
            dom::clear(&shell.member_list);
        }
    }
}

/// Renders the signed-in user into the bottom-left panel.
pub fn render_user_panel(app: &Rc<RefCell<App>>) {
    let a = app.borrow();
    let Some(shell) = a.shell.as_ref() else {
        return;
    };
    match &a.state.me {
        Some(me) => {
            shell
                .user_avatar
                .set_attribute("src", &dom::avatar_url(me))
                .ok();
            shell
                .user_avatar
                .set_attribute("alt", me.display_name())
                .ok();
            shell.user_name.set_text_content(Some(me.display_name()));
        }
        None => shell.user_name.set_text_content(Some("Not signed in")),
    }
}

/// Clears the chat column and shows a muted hint.
pub fn render_chat_placeholder(app: &Rc<RefCell<App>>, text: &str) {
    let a = app.borrow();
    let Some(shell) = a.shell.as_ref() else {
        return;
    };
    dom::clear(&shell.chat_scroll);
    let empty = dom::elc("div", "cc-chat-empty");
    empty.set_text_content(Some(text));
    dom::append(&shell.chat_scroll, &empty);
    shell.chat_title.set_text_content(Some(""));
    shell.chat_topic.set_text_content(Some(""));
    shell.composer_input.set_placeholder("Select a channel");
    shell.composer_input.set_disabled(true);
    shell.composer_error.set_text_content(Some(""));
    shell.typing_bar.set_text_content(Some(""));
}
