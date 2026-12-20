//! Chat view: message list rendering, composer, typing indicator and
//! history pagination.

use std::cell::RefCell;
use std::rc::Rc;

use serde_json::json;
use wasm_bindgen_futures::spawn_local;

use crate::format;
use crate::model::channel_kind;
use crate::model::{Embed, Message};
use crate::state::State;
use crate::ui::dom;
use crate::ui::App;

/// Messages fetched per history page.
const PAGE_SIZE: u32 = 50;

/// Group consecutive messages by the same author within five minutes.
const GROUP_WINDOW_MS: f64 = 5.0 * 60_000.0;

/// Opens a channel: header, composer state and (async) history load.
pub fn open_channel(app: &Rc<RefCell<App>>, channel_id: &str) {
    {
        let a = app.borrow_mut();
        let Some(shell) = a.shell.as_ref() else {
            return;
        };
        let channel = a.state.channel(channel_id).cloned();
        let (title, topic) = match &channel {
            Some(ch) => {
                let prefix = if ch.kind == channel_kind::DM {
                    "@"
                } else {
                    "#"
                };
                (
                    format!("{prefix}{}", ch.label()),
                    ch.topic.clone().unwrap_or_default(),
                )
            }
            None => (String::new(), String::new()),
        };
        shell.chat_title.set_text_content(Some(&title));
        shell.chat_topic.set_text_content(Some(&topic));
        let placeholder = if title.is_empty() {
            String::from("Message")
        } else {
            format!("Message {title}")
        };
        shell.composer_input.set_placeholder(&placeholder);
        shell.composer_input.set_disabled(false);
        shell.composer_input.set_value("");
        shell.composer_error.set_text_content(Some(""));
        shell.typing_bar.set_text_content(Some(""));
        dom::clear(&shell.chat_scroll);
        let loading = dom::elc("div", "cc-chat-loading");
        loading.set_text_content(Some("Loading messages..."));
        dom::append(&shell.chat_scroll, &loading);
    }
    fetch_messages(app, channel_id.to_string(), None);
}

fn fetch_messages(app: &Rc<RefCell<App>>, channel_id: String, before: Option<String>) {
    let app = app.clone();
    spawn_local(async move {
        let rest = app.borrow().rest.clone();
        let path = match &before {
            Some(id) => format!("/channels/{channel_id}/messages?limit={PAGE_SIZE}&before={id}"),
            None => format!("/channels/{channel_id}/messages?limit={PAGE_SIZE}"),
        };
        match rest.get::<Vec<Message>>(&path).await {
            Ok(messages) => {
                let is_current = {
                    let mut a = app.borrow_mut();
                    let has_more = messages.len() as u32 >= PAGE_SIZE;
                    if before.is_none() {
                        a.state.has_more.insert(channel_id.clone(), has_more);
                        a.state.messages.insert(channel_id.clone(), messages);
                    } else {
                        let bucket = a.state.messages.entry(channel_id.clone()).or_default();
                        for message in messages {
                            if !bucket.iter().any(|existing| existing.id == message.id) {
                                bucket.push(message);
                            }
                        }
                        bucket.sort_by(|x, y| x.id.cmp(&y.id));
                        a.state.has_more.insert(channel_id.clone(), has_more);
                    }
                    a.state.active_channel.as_deref() == Some(channel_id.as_str())
                };
                if is_current {
                    render_messages(&app, &channel_id, before.is_none());
                }
            }
            Err(err) => {
                let is_current =
                    app.borrow().state.active_channel.as_deref() == Some(channel_id.as_str());
                if is_current {
                    let a = app.borrow();
                    if let Some(shell) = a.shell.as_ref() {
                        dom::clear(&shell.chat_scroll);
                        let empty = dom::elc("div", "cc-chat-empty");
                        empty.set_text_content(Some(&format!("Failed to load messages: {err}")));
                        dom::append(&shell.chat_scroll, &empty);
                    }
                }
            }
        }
    });
}

/// Full re-render of the active channel's message list.
fn render_messages(app: &Rc<RefCell<App>>, channel_id: &str, anchor_bottom: bool) {
    let a = app.borrow_mut();
    let Some(shell) = a.shell.as_ref() else {
        return;
    };
    let old_height = shell.chat_scroll.scroll_height();
    dom::clear(&shell.chat_scroll);
    let messages: Vec<Message> = a
        .state
        .messages
        .get(channel_id)
        .cloned()
        .unwrap_or_default();
    let mut last_author: Option<String> = None;
    let mut last_time = f64::NEG_INFINITY;
    for message in &messages {
        let timestamp = js_sys::Date::parse(&message.timestamp);
        let grouped = last_author.as_deref() == Some(message.author.id.as_str())
            && timestamp - last_time < GROUP_WINDOW_MS
            && timestamp >= 0.0
            && last_time >= 0.0;
        let row = build_message_row(&a.state, message, grouped);
        dom::append(&shell.chat_scroll, &row);
        if !grouped {
            last_author = Some(message.author.id.clone());
        }
        last_time = timestamp;
    }
    if messages.is_empty() {
        let empty = dom::elc("div", "cc-chat-empty");
        empty.set_text_content(Some("No messages here yet. Say something first."));
        dom::append(&shell.chat_scroll, &empty);
    }
    if anchor_bottom {
        shell
            .chat_scroll
            .set_scroll_top(shell.chat_scroll.scroll_height());
    } else {
        // Keep the viewport anchored to the content the user was reading.
        shell
            .chat_scroll
            .set_scroll_top(shell.chat_scroll.scroll_height() - old_height);
    }
}

fn build_message_row(state: &State, message: &Message, grouped: bool) -> web_sys::HtmlElement {
    let row = dom::elc(
        "div",
        if grouped {
            "cc-message cc-message-grouped"
        } else {
            "cc-message"
        },
    );
    row.set_attribute("data-id", &message.id).ok();

    if grouped {
        dom::append(&row, &dom::elc("div", "cc-msg-avatar-spacer"));
    } else {
        dom::append(
            &row,
            &dom::img(
                &dom::avatar_url(&message.author),
                message.author.display_name(),
                "cc-msg-avatar",
            ),
        );
    }

    let body = dom::elc("div", "cc-msg-body");
    if !grouped {
        let header = dom::elc("div", "cc-msg-header");
        let author = dom::elc("span", "cc-msg-author");
        author.set_text_content(Some(message.author.display_name()));
        dom::append(&header, &author);
        if message.author.bot {
            let chip = dom::elc("span", "cc-msg-bot-chip");
            chip.set_text_content(Some("BOT"));
            dom::append(&header, &chip);
        }
        let time = dom::elc("span", "cc-msg-time");
        time.set_text_content(Some(&dom::timestamp_hhmm(&message.timestamp)));
        dom::append(&header, &time);
        if message.edited_timestamp.is_some() {
            let edited = dom::elc("span", "cc-msg-edited");
            edited.set_text_content(Some("(edited)"));
            dom::append(&header, &edited);
        }
        dom::append(&body, &header);
    }

    if message.kind != 0 {
        let system = dom::elc("div", "cc-msg-content cc-system");
        system.set_text_content(Some(&message.content));
        dom::append(&body, &system);
    } else {
        let nodes = format::render(&message.content, state);
        if !nodes.is_empty() {
            let content = dom::elc("div", "cc-msg-content");
            for node in &nodes {
                dom::append(&content, node);
            }
            dom::append(&body, &content);
        }
    }

    for attachment in &message.attachments {
        if attachment.is_image() {
            dom::append(
                &body,
                &dom::img(&attachment.url, &attachment.filename, "cc-attachment"),
            );
        } else {
            let wrap = dom::elc("div", "cc-attachment-row");
            let link = dom::elc("a", "cc-link");
            link.set_attribute("href", &attachment.url).ok();
            link.set_attribute("target", "_blank").ok();
            link.set_attribute("rel", "noopener noreferrer").ok();
            link.set_text_content(Some(&attachment.filename));
            dom::append(&wrap, &link);
            dom::append(&body, &wrap);
        }
    }

    for embed in &message.embeds {
        dom::append(&body, &build_embed(state, embed));
    }

    dom::append(&row, &body);
    row
}

fn build_embed(state: &State, embed: &Embed) -> web_sys::HtmlElement {
    let card = dom::elc("div", "cc-embed");
    if let Some(color) = embed.color {
        card.set_attribute("style", &format!("border-left-color: #{color:06x}"))
            .ok();
    }
    if let Some(author) = &embed.author {
        let el = dom::elc("div", "cc-embed-author");
        el.set_text_content(Some(&author.name));
        dom::append(&card, &el);
    }
    if let Some(title) = &embed.title {
        let title_el = dom::elc("div", "cc-embed-title");
        match &embed.url {
            Some(url) => {
                let link = dom::elc("a", "cc-link");
                link.set_attribute("href", url).ok();
                link.set_attribute("target", "_blank").ok();
                link.set_attribute("rel", "noopener noreferrer").ok();
                link.set_text_content(Some(title));
                dom::append(&title_el, &link);
            }
            None => title_el.set_text_content(Some(title)),
        }
        dom::append(&card, &title_el);
    }
    if let Some(description) = &embed.description {
        let desc = dom::elc("div", "cc-embed-desc");
        for node in format::render(description, state) {
            dom::append(&desc, &node);
        }
        dom::append(&card, &desc);
    }
    if !embed.fields.is_empty() {
        let grid = dom::elc("div", "cc-embed-fields");
        for field in &embed.fields {
            let cell = dom::elc("div", "cc-embed-field");
            let name = dom::el("strong");
            name.set_text_content(Some(&field.name));
            let value = dom::el("span");
            value.set_text_content(Some(&field.value));
            dom::append(&cell, &name);
            dom::append(&cell, &value);
            dom::append(&grid, &cell);
        }
        dom::append(&card, &grid);
    }
    if let Some(image) = &embed.image {
        if !image.url.is_empty() {
            dom::append(&card, &dom::img(&image.url, "", "cc-embed-img"));
        }
    }
    if let Some(footer) = &embed.footer {
        let footer_el = dom::elc("div", "cc-embed-footer");
        footer_el.set_text_content(Some(&footer.text));
        dom::append(&card, &footer_el);
    }
    card
}

/// Appends a newly created message to the active channel view.
pub fn append_message(a: &mut App, message: &Message) {
    let Some(shell) = a.shell.as_ref() else {
        return;
    };
    let scroll = &shell.chat_scroll;
    // Gateway echo of a message already rendered from its REST response:
    // replace the row instead of appending a duplicate.
    let selector = format!("[data-id='{}']", message.id);
    if let Ok(Some(existing)) = scroll.query_selector(&selector) {
        let row = build_message_row(&a.state, message, false);
        if let Some(parent) = existing.parent_node() {
            let _ = parent.replace_child(&row, &existing);
        }
        render_typing_inner(a);
        return;
    }
    let near_bottom = scroll.scroll_top() + scroll.client_height() >= scroll.scroll_height() - 200;
    if let Ok(Some(empty)) = scroll.query_selector(".cc-chat-empty") {
        empty.remove();
    }
    let grouped = a
        .state
        .messages
        .get(&message.channel_id)
        .and_then(|bucket| {
            let index = bucket.iter().position(|m| m.id == message.id)?;
            let prev = bucket.get(index.checked_sub(1)?)?;
            let delta =
                js_sys::Date::parse(&message.timestamp) - js_sys::Date::parse(&prev.timestamp);
            (prev.author.id == message.author.id
                && (0.0..GROUP_WINDOW_MS).contains(&delta)
                && js_sys::Date::parse(&message.timestamp) >= 0.0)
                .then_some(())
        })
        .is_some();
    let row = build_message_row(&a.state, message, grouped);
    dom::append(scroll, &row);
    if near_bottom {
        scroll.set_scroll_top(scroll.scroll_height());
    }
    render_typing_inner(a);
}

/// Replaces an edited message in place.
pub fn update_message(a: &mut App, message: &Message) {
    let Some(shell) = a.shell.as_ref() else {
        return;
    };
    let selector = format!("[data-id='{}']", message.id);
    let Ok(Some(existing)) = shell.chat_scroll.query_selector(&selector) else {
        return;
    };
    let row = build_message_row(&a.state, message, false);
    if let Some(parent) = existing.parent_node() {
        let _ = parent.replace_child(&row, &existing);
    }
}

/// Removes a deleted message from the view.
pub fn delete_message(a: &mut App, message_id: &str) {
    let Some(shell) = a.shell.as_ref() else {
        return;
    };
    let selector = format!("[data-id='{}']", message_id);
    if let Ok(Some(existing)) = shell.chat_scroll.query_selector(&selector) {
        existing.remove();
    }
}

/// Sends the composer's contents to the active channel.
pub fn send_current_message(app: &Rc<RefCell<App>>) {
    let (channel_id, content) = {
        let a = app.borrow();
        let Some(shell) = a.shell.as_ref() else {
            return;
        };
        let Some(channel_id) = a.state.active_channel.clone() else {
            return;
        };
        (channel_id, shell.composer_input.value().trim().to_string())
    };
    if content.is_empty() {
        return;
    }
    {
        let a = app.borrow();
        if let Some(shell) = a.shell.as_ref() {
            shell.composer_input.set_value("");
            shell.composer_error.set_text_content(Some(""));
        }
    }

    let rest = app.borrow().rest.clone();
    let app2 = app.clone();
    spawn_local(async move {
        let result = rest
            .post::<Message>(
                &format!("/channels/{channel_id}/messages"),
                &json!({ "content": content.clone() }),
            )
            .await;
        match result {
            Ok(sent) => {
                let is_active = {
                    let mut a = app2.borrow_mut();
                    a.state.upsert_message(sent.clone());
                    a.state.active_channel.as_deref() == Some(channel_id.as_str())
                };
                if is_active {
                    let mut a = app2.borrow_mut();
                    append_message(&mut a, &sent);
                }
            }
            Err(err) => {
                let a = app2.borrow();
                if let Some(shell) = a.shell.as_ref() {
                    shell.composer_input.set_value(&content);
                    shell
                        .composer_error
                        .set_text_content(Some(&format!("Failed to send: {err}")));
                }
            }
        }
    });
}

/// Loads the previous page of history when the user scrolls near the top.
pub fn maybe_load_older(app: &Rc<RefCell<App>>) {
    let (channel_id, first_message_id, has_more, near_top) = {
        let a = app.borrow();
        let Some(shell) = a.shell.as_ref() else {
            return;
        };
        let Some(channel_id) = a.state.active_channel.clone() else {
            return;
        };
        let has_more = a.state.has_more.get(&channel_id).copied().unwrap_or(false);
        let first = a
            .state
            .messages
            .get(&channel_id)
            .and_then(|bucket| bucket.first().map(|m| m.id.clone()));
        let near_top = shell.chat_scroll.scroll_top() < 80;
        (channel_id, first, has_more, near_top)
    };
    if !has_more || !near_top || first_message_id.is_none() {
        return;
    }
    {
        let mut a = app.borrow_mut();
        if a.loading_older {
            return;
        }
        a.loading_older = true;
    }
    let rest = app.borrow().rest.clone();
    let app2 = app.clone();
    spawn_local(async move {
        let path = format!(
            "/channels/{channel_id}/messages?limit={PAGE_SIZE}&before={}",
            first_message_id.unwrap_or_default()
        );
        let result = rest.get::<Vec<Message>>(&path).await;
        let mut a = app2.borrow_mut();
        a.loading_older = false;
        match result {
            Ok(messages) if !messages.is_empty() => {
                let has_more = messages.len() as u32 >= PAGE_SIZE;
                let bucket = a.state.messages.entry(channel_id.clone()).or_default();
                for message in &messages {
                    if !bucket.iter().any(|existing| existing.id == message.id) {
                        bucket.push(message.clone());
                    }
                }
                bucket.sort_by(|x, y| x.id.cmp(&y.id));
                a.state.has_more.insert(channel_id.clone(), has_more);
                drop(a);
                render_messages(&app2, &channel_id, false);
            }
            Ok(_) => {
                a.state.has_more.insert(channel_id, false);
            }
            Err(err) => {
                dom::log_warn(&format!("failed to load older messages: {err}"));
            }
        }
    });
}

/// Refreshes the typing indicator from state.
pub fn render_typing(app: &Rc<RefCell<App>>) {
    let a = app.borrow();
    render_typing_inner(&a);
}

fn render_typing_inner(a: &App) {
    let Some(shell) = a.shell.as_ref() else {
        return;
    };
    let text = match &a.state.active_channel {
        Some(channel_id) => {
            let names = a.state.typing_names(channel_id);
            match names.len() {
                0 => String::new(),
                1 => format!("{} is typing", names[0]),
                2 => format!("{} and {} are typing", names[0], names[1]),
                _ => "Several people are typing".to_string(),
            }
        }
        None => String::new(),
    };
    if text.is_empty() {
        shell.typing_bar.set_text_content(Some(""));
    } else {
        shell
            .typing_bar
            .set_text_content(Some(&format!("{text}...")));
    }
}
