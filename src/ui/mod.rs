//! UI module: application shell, login screen, chat view and dispatch glue.

pub mod chat;
pub mod dom;
pub mod login;
pub mod shell;

use std::cell::RefCell;
use std::rc::Rc;

use wasm_bindgen_futures::{spawn_local, JsFuture};

use crate::config::Config;
use crate::gateway::Gateway;
use crate::model::{Channel, Guild, Message};
use crate::rest::{Rest, TokenKind};
use crate::state::{State, View};

/// Root application object: owns config, REST client, state and DOM refs.
pub struct App {
    pub cfg: Config,
    pub rest: Rest,
    pub state: State,
    pub gateway: Option<Rc<RefCell<Gateway>>>,
    pub shell: Option<shell::Shell>,
    pub login: Option<login::LoginRefs>,
    pub token: String,
    pub token_kind: TokenKind,
    /// Guards against concurrent "load older messages" requests.
    pub loading_older: bool,
}

impl App {
    /// Creates the application with the given endpoint configuration.
    pub fn new(cfg: Config) -> Self {
        let rest = Rest::new(cfg.rest_base.clone());
        Self {
            cfg,
            rest,
            state: State::default(),
            gateway: None,
            shell: None,
            login: None,
            token: String::new(),
            token_kind: TokenKind::Bot,
            loading_older: false,
        }
    }
}

/// Routes a gateway DISPATCH event into state updates and UI renders.
pub fn dispatch(app: &Rc<RefCell<App>>, event_type: &str, data: serde_json::Value) {
    match event_type {
        "READY" => on_ready(app, &data),
        "MESSAGE_CREATE" => on_message_create(app, &data),
        "MESSAGE_UPDATE" => on_message_update(app, &data),
        "MESSAGE_DELETE" => on_message_delete(app, &data),
        "GUILD_CREATE" => on_guild_create(app, &data),
        "GUILD_DELETE" => on_guild_delete(app, &data),
        "CHANNEL_CREATE" | "CHANNEL_UPDATE" | "CHANNEL_DELETE" => {
            on_channel_change(app, event_type, &data)
        }
        "TYPING_START" => on_typing_start(app, &data),
        "USER_UPDATE" => on_user_update(app, &data),
        _ => {}
    }
}

fn on_ready(app: &Rc<RefCell<App>>, data: &serde_json::Value) {
    let session_id = data
        .get("session_id")
        .and_then(serde_json::Value::as_str)
        .map(str::to_string);
    let me: Option<crate::model::User> = data
        .get("user")
        .and_then(|value| serde_json::from_value(value.clone()).ok());
    let mut a = app.borrow_mut();
    if let Some(user) = me {
        a.state.me = Some(user);
    }
    if let Some(gateway) = &a.gateway {
        gateway.borrow_mut().set_session(session_id);
    }
}

fn on_message_create(app: &Rc<RefCell<App>>, data: &serde_json::Value) {
    let message: Message = match serde_json::from_value(data.clone()) {
        Ok(message) => message,
        Err(err) => {
            dom::log_error(&format!("MESSAGE_CREATE decode failed: {err}"));
            return;
        }
    };
    let is_active = {
        let mut a = app.borrow_mut();
        a.state.prune_typing();
        if let Some(bucket) = a.state.typing.get_mut(&message.channel_id) {
            bucket.remove(&message.author.id);
        }
        a.state.upsert_message(message.clone());
        a.state.active_channel.as_deref() == Some(message.channel_id.as_str())
    };
    if is_active {
        let mut a = app.borrow_mut();
        chat::append_message(&mut a, &message);
    }
}

fn on_message_update(app: &Rc<RefCell<App>>, data: &serde_json::Value) {
    let message: Message = match serde_json::from_value(data.clone()) {
        Ok(message) => message,
        Err(err) => {
            dom::log_error(&format!("MESSAGE_UPDATE decode failed: {err}"));
            return;
        }
    };
    let is_active = {
        let mut a = app.borrow_mut();
        a.state.upsert_message(message.clone());
        a.state.active_channel.as_deref() == Some(message.channel_id.as_str())
    };
    if is_active {
        let mut a = app.borrow_mut();
        chat::update_message(&mut a, &message);
    }
}

fn on_message_delete(app: &Rc<RefCell<App>>, data: &serde_json::Value) {
    let channel_id = data
        .get("channel_id")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let message_id = data.get("id").and_then(|v| v.as_str()).unwrap_or("");
    if channel_id.is_empty() || message_id.is_empty() {
        return;
    }
    let is_active = {
        let mut a = app.borrow_mut();
        a.state.remove_message(channel_id, message_id);
        a.state.active_channel.as_deref() == Some(channel_id)
    };
    if is_active {
        let mut a = app.borrow_mut();
        chat::delete_message(&mut a, message_id);
    }
}

fn on_guild_create(app: &Rc<RefCell<App>>, data: &serde_json::Value) {
    let guild: Guild = match serde_json::from_value(data.clone()) {
        Ok(guild) => guild,
        Err(err) => {
            dom::log_error(&format!("GUILD_CREATE decode failed: {err}"));
            return;
        }
    };
    let guild_id = guild.id.clone();
    let unavailable = guild.unavailable;
    {
        let mut a = app.borrow_mut();
        if let Some(existing) = a.state.guild_mut(&guild_id) {
            existing.name = guild.name.clone();
            existing.icon = guild.icon.clone();
            existing.unavailable = false;
        } else {
            a.state.guilds.push(guild);
        }
    }
    let needs_channels = {
        let a = app.borrow();
        a.state.channels_for(&guild_id).is_empty() && !unavailable
    };
    if needs_channels {
        fetch_channels(app.clone(), guild_id);
    }
    shell::rerender_rail(app);
}

fn on_guild_delete(app: &Rc<RefCell<App>>, data: &serde_json::Value) {
    let guild_id = data.get("id").and_then(|v| v.as_str()).unwrap_or("");
    if guild_id.is_empty() {
        return;
    }
    let mut a = app.borrow_mut();
    a.state.guilds.retain(|guild| guild.id != guild_id);
    a.state.channels.remove(guild_id);
    a.state.members.remove(guild_id);
    if a.state.view == View::Guild(guild_id.to_string()) {
        a.state.view = View::DirectMessages;
        a.state.active_channel = None;
        drop(a);
        shell::rerender_rail(app);
        shell::select_dm_home(app);
    }
}

fn on_channel_change(app: &Rc<RefCell<App>>, event_type: &str, data: &serde_json::Value) {
    let channel: Channel = match serde_json::from_value(data.clone()) {
        Ok(channel) => channel,
        Err(err) => {
            dom::log_error(&format!("{event_type} decode failed: {err}"));
            return;
        }
    };
    let Some(guild_id) = channel.guild_id.clone() else {
        return; // DM channel events are handled via the REST snapshot
    };
    let mut a = app.borrow_mut();
    let buckets = a.state.channels.entry(guild_id.clone()).or_default();
    match event_type {
        "CHANNEL_CREATE" => {
            if !buckets.iter().any(|existing| existing.id == channel.id) {
                buckets.push(channel);
            }
        }
        "CHANNEL_UPDATE" => {
            if let Some(existing) = buckets
                .iter_mut()
                .find(|existing| existing.id == channel.id)
            {
                *existing = channel;
            }
        }
        "CHANNEL_DELETE" => {
            buckets.retain(|existing| existing.id != channel.id);
            if a.state.active_channel.as_deref() == Some(channel.id.as_str()) {
                a.state.active_channel = None;
            }
        }
        _ => {}
    }
    if a.state.view == View::Guild(guild_id) {
        drop(a);
        shell::rerender_sidebar(app);
    }
}

fn on_typing_start(app: &Rc<RefCell<App>>, data: &serde_json::Value) {
    let channel_id = data
        .get("channel_id")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let user_id = data
        .get("user_id")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    if channel_id.is_empty() || user_id.is_empty() {
        return;
    }
    let name = data
        .pointer("/member/nick")
        .and_then(|v| v.as_str())
        .map(str::to_string)
        .or_else(|| {
            data.pointer("/member/user/username")
                .and_then(|v| v.as_str())
                .map(str::to_string)
        })
        .or_else(|| {
            data.get("username")
                .and_then(|v| v.as_str())
                .map(str::to_string)
        });
    let is_me = {
        let a = app.borrow();
        a.state
            .me
            .as_ref()
            .map(|me| me.id == user_id)
            .unwrap_or(false)
    };
    if is_me {
        return;
    }
    let resolved = {
        let mut a = app.borrow_mut();
        let fallback = a
            .state
            .user_name(&user_id)
            .unwrap_or_else(|| "Someone".to_string());
        a.state
            .set_typing(&channel_id, &user_id, name.unwrap_or(fallback));
        a.state.active_channel.as_deref() == Some(channel_id.as_str())
    };
    if resolved {
        chat::render_typing(app);
    }
    // Schedule a prune pass so the indicator clears itself.
    let app = app.clone();
    spawn_local(async move {
        JsFuture::from(dom::delay(8_500)).await.ok();
        let is_active = {
            let mut a = app.borrow_mut();
            a.state.prune_typing();
            a.state.active_channel.is_some()
        };
        if is_active {
            chat::render_typing(&app);
        }
    });
}

fn on_user_update(app: &Rc<RefCell<App>>, data: &serde_json::Value) {
    let me: Option<crate::model::User> = match serde_json::from_value(data.clone()) {
        Ok(me) => Some(me),
        Err(err) => {
            dom::log_error(&format!("USER_UPDATE decode failed: {err}"));
            None
        }
    };
    if let Some(me) = me {
        let mut a = app.borrow_mut();
        a.state.me = Some(me);
        drop(a);
        shell::render_user_panel(app);
    }
}

/// Hands the login screen an error (e.g. gateway 4004) and tears the app
/// view back down.
pub fn auth_failed(app: &Rc<RefCell<App>>, message: &str) {
    let mut a = app.borrow_mut();
    a.gateway = None; // dropping the Gateway closes the socket
    a.shell = None;
    a.state = State::default();
    dom::log_error(&format!("auth failed: {message}"));
    drop(a);
    login::render_with_error(app, message);
}

/// Connects the gateway and loads the initial REST snapshot (guilds, DMs,
/// per-guild channels), then opens the first available channel.
pub fn bootstrap_after_login(app: &Rc<RefCell<App>>) {
    let (token, url) = {
        let a = app.borrow();
        (a.token.clone(), a.cfg.gateway_url.clone())
    };
    let gateway = Gateway::connect(token, url, app);
    app.borrow_mut().gateway = Some(gateway);

    let app2 = app.clone();
    spawn_local(async move {
        let rest = app2.borrow().rest.clone();
        match rest.get::<Vec<Guild>>("/users/@me/guilds").await {
            Ok(guilds) => app2.borrow_mut().state.guilds = guilds,
            Err(err) => dom::log_error(&format!("failed to load guilds: {err}")),
        }

        let rest = app2.borrow().rest.clone();
        match rest.get::<Vec<Channel>>("/users/@me/channels").await {
            Ok(channels) => {
                app2.borrow_mut().state.dm_channels = channels;
            }
            Err(err) => dom::log_error(&format!("failed to load DM channels: {err}")),
        }

        let guild_ids: Vec<String> = app2
            .borrow()
            .state
            .guilds
            .iter()
            .map(|g| g.id.clone())
            .collect();
        for guild_id in guild_ids {
            fetch_channels_inner(&app2, &guild_id).await;
        }

        shell::rerender_rail(&app2);

        let first_guild = app2.borrow().state.guilds.first().map(|g| g.id.clone());
        if let Some(guild_id) = first_guild {
            let first_channel = {
                let a = app2.borrow();
                a.state
                    .text_channels_for(&guild_id)
                    .first()
                    .map(|channel| channel.id.clone())
            };
            if let Some(channel_id) = first_channel {
                shell::select_guild(&app2, &guild_id, Some(&channel_id));
                return;
            }
        }
        shell::select_dm_home(&app2);
    });
}

/// Loads channels for a guild in the background and refreshes the sidebar
/// when it is the guild currently being viewed.
pub fn fetch_channels(app: Rc<RefCell<App>>, guild_id: String) {
    spawn_local(async move {
        fetch_channels_inner(&app, &guild_id).await;
    });
}

async fn fetch_channels_inner(app: &Rc<RefCell<App>>, guild_id: &str) {
    let rest = app.borrow().rest.clone();
    let result = rest
        .get::<Vec<Channel>>(&format!("/guilds/{guild_id}/channels"))
        .await;
    match result {
        Ok(channels) => {
            let is_current = {
                let mut a = app.borrow_mut();
                a.state.channels.insert(guild_id.to_string(), channels);
                a.state.view == View::Guild(guild_id.to_string())
            };
            if is_current {
                let needs_pick = app.borrow().state.active_channel.is_none();
                if needs_pick {
                    let first_channel = {
                        let a = app.borrow();
                        a.state
                            .text_channels_for(guild_id)
                            .first()
                            .map(|channel| channel.id.clone())
                    };
                    if let Some(channel_id) = first_channel {
                        shell::select_channel(app, &channel_id);
                        return;
                    }
                }
                shell::rerender_sidebar(app);
            }
        }
        Err(err) => dom::log_error(&format!(
            "failed to load channels for guild {guild_id}: {err}"
        )),
    }
}
