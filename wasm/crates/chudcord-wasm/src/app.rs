//! Application state machine: login flow, gateway wiring, REST fills and
//! render scheduling. The DOM lives in `ui.rs`; this file owns the data.

use crate::bridge::BrowserTransport;
use crate::config::Config;
use crate::console;
use crate::dom;
use crate::gateway_io::{GatewayIo, Timers};
use crate::ui;
use chudcord_core::gateway::{Action, Gateway, IdentifyMetadata, Incoming};
use chudcord_core::rest::DiscordApi;
use chudcord_core::store::{Change, Store};
use chudcord_core::Snowflake;
use std::cell::{Cell, RefCell};
use std::rc::Rc;
use wasm_bindgen::prelude::Closure;
use wasm_bindgen::JsCast;
use wasm_bindgen_futures::spawn_local;
use web_sys::HtmlElement;

/// Discord-ish avatar fallback palette, indexed by snowflake hash.
pub(crate) const AVATAR_COLORS: [&str; 8] = [
    "#5865f2", "#f23f43", "#3ba55d", "#faa81a", "#eb459e", "#9b59b6", "#1abc9c", "#e67e22",
];

/// Handles held by the shell while logged in. Lives in `App::shell`.
pub(crate) struct ShellDom {
    pub rail: HtmlElement,
    pub sidebar: HtmlElement,
    pub header_title: HtmlElement,
    pub header_topic: HtmlElement,
    pub messages: HtmlElement,
}

pub struct App {
    pub(crate) config: Config,
    pub(crate) api: RefCell<Option<DiscordApi<BrowserTransport>>>,
    pub(crate) store: RefCell<Store>,
    pub(crate) gateway: RefCell<Gateway>,
    pub(crate) socket: RefCell<Option<GatewayIo>>,
    pub(crate) timers: RefCell<Timers>,
    pub(crate) attempts: Cell<u32>,
    /// Selected guild; `None` = home (Direct Messages).
    pub(crate) active_guild: Cell<Option<Snowflake>>,
    pub(crate) active_channel: Cell<Option<Snowflake>>,
    pub(crate) shell: RefCell<Option<ShellDom>>,
}

impl App {
    /// Entry point: replace the boot splash with the login screen.
    pub fn mount() {
        console::info("native core ready");
        if let Some(boot) = dom::document().get_element_by_id("boot") {
            boot.remove();
        }
        let app = Rc::new(App {
            config: Config::from_location(),
            api: RefCell::new(None),
            store: RefCell::new(Store::default()),
            gateway: RefCell::new(Gateway::new(String::new())),
            socket: RefCell::new(None),
            timers: RefCell::new(Timers::default()),
            attempts: Cell::new(0),
            active_guild: Cell::new(None),
            active_channel: Cell::new(None),
            shell: RefCell::new(None),
        });
        ui::render_login(&app);
    }

    // ── login ────────────────────────────────────────────────────────────

    /// Log in: validate credentials through /auth/login (the desktop-client
    /// flow — a bot token in the password field), fall back to direct token
    /// validation when no /auth/login endpoint exists (plain Discord API),
    /// then open the gateway with the login-derived metadata stamped on
    /// IDENTIFY.
    pub fn login(self: &Rc<Self>, token: String) {
        ui::set_login_busy(true);
        let app = Rc::clone(self);
        spawn_local(async move {
            let bootstrap = DiscordApi::new(BrowserTransport::new(app.config.rest_transform));

            // 1. Credential check via /auth/login. Errors surface verbatim
            //    (invalid token, MFA ticket, captcha, rate limit).
            let session = match bootstrap.login("", &token).await {
                Ok(session) => Some(session),
                Err(err) => {
                    console::info(&format!(
                        "auth/login unavailable ({err}) — validating the token directly"
                    ));
                    None
                }
            };

            // 2. Resolve the effective token + validate identity. Direct
            //    validation also covers real-Discord deployments where the
            //    /auth/login path does not accept bot tokens. The raw token
            //    is tried first (user + bot tokens both work unprefixed);
            //    a `Bot `-prefixed retry covers servers that require it.
            let session_token = session
                .as_ref()
                .and_then(|s| s.token.clone())
                .unwrap_or_else(|| token.clone());
            let api = bootstrap.clone().with_token(session_token.clone());
            let mut identity = api.current_user().await;
            if identity.is_err() && session.is_none() {
                let bot_api = bootstrap.with_token(format!("Bot {token}"));
                if let Ok(me) = bot_api.current_user().await {
                    identity = Ok(me);
                }
            }
            match (&session, &identity) {
                // Neither endpoint accepted the credentials — real failure.
                (None, Err(err)) => {
                    console::error(&format!("login failed: {err}"));
                    ui::set_login_busy(false);
                    ui::show_login_error(&err.to_string());
                    return;
                }
                _ => {}
            }
            if let Ok(me) = &identity {
                console::info(&format!("logged in as {}", me.display_name()));
                app.store.borrow_mut().me = Some(me.clone());
            }

            // 3. Install the gateway with the login metadata and connect.
            let metadata = IdentifyMetadata {
                kind: session.as_ref().and_then(|s| s.dbc_kind.clone()),
                intents: session.as_ref().and_then(|s| s.dbc_intents),
                bot_id: session.as_ref().and_then(|s| s.dbc_bot_id.clone()),
                shards: session.as_ref().and_then(|s| s.dbc_shards),
            };
            *app.api.borrow_mut() = Some(api);
            app.install_gateway(&session_token, metadata);
            app.attempts.set(0);
            app.connect_gateway();
        });
    }

    fn install_gateway(&self, token: &str, metadata: IdentifyMetadata) {
        let intents = metadata.intents.unwrap_or(self.config.intents);
        *self.gateway.borrow_mut() = Gateway::new(token)
            .with_intents(intents)
            .with_metadata(metadata);
    }

    // ── gateway lifecycle ────────────────────────────────────────────────

    fn connect_gateway(self: &Rc<Self>) {
        let url = self.config.gateway_url();
        console::info(&format!("connecting gateway {url}"));
        match GatewayIo::connect(&url, self) {
            Ok(io) => *self.socket.borrow_mut() = Some(io),
            Err(err) => {
                console::error(&format!("gateway connect failed: {err:?}"));
                ui::set_login_busy(false);
                ui::show_login_error("could not reach the gateway");
            }
        }
    }

    pub fn gateway_opened(&self) {
        console::info("gateway open");
        self.attempts.set(0);
    }

    /// Feed one text frame from the socket through the state machine.
    pub fn gateway_frame(self: &Rc<Self>, text: &str) {
        let frame: serde_json::Value = match serde_json::from_str(text) {
            Ok(value) => value,
            Err(_) => return,
        };
        let events = match self.gateway.borrow_mut().on_frame(&frame) {
            Ok(events) => events,
            Err(err) => {
                console::warn(&format!("bad gateway frame: {err}"));
                return;
            }
        };
        for event in events {
            match event {
                Incoming::Control(action) => self.run_control(action),
                Incoming::Dispatch { event, data } => self.on_dispatch(&event, &data),
            }
        }
    }

    fn run_control(self: &Rc<Self>, action: Action) {
        match action {
            Action::Hello { heartbeat_ms } => self.start_heartbeat(heartbeat_ms),
            Action::Identify => {
                let frame = self.gateway.borrow().identify_frame().to_string();
                self.send_text(&frame);
                console::info("identify sent");
            }
            Action::Resume => {
                let frame = self.gateway.borrow().resume_frame().to_string();
                self.send_text(&frame);
                console::info("resume sent");
            }
            Action::Heartbeat => {
                let frame = self.gateway.borrow().heartbeat_frame().to_string();
                self.send_text(&frame);
            }
            Action::Reconnect | Action::Invalidate => {
                self.close_socket(4000);
                self.schedule_reconnect();
            }
        }
    }

    fn send_text(&self, text: &str) {
        if let Some(io) = self.socket.borrow().as_ref() {
            if let Err(err) = io.ws.send_with_str(text) {
                console::warn(&format!("gateway send failed: {err:?}"));
            }
        }
    }

    fn start_heartbeat(self: &Rc<Self>, ms: u64) {
        self.timers.borrow_mut().stop_heartbeat();
        let weak = Rc::downgrade(self);
        let closure = Closure::<dyn FnMut()>::new(move || {
            let Some(app) = weak.upgrade() else { return };
            // A heartbeat that never got its ack means the socket is a zombie.
            if app.gateway.borrow().awaiting_ack() {
                console::warn("heartbeat ack overdue — reconnecting");
                app.close_socket(4000);
                app.schedule_reconnect();
                return;
            }
            let frame = {
                let mut gateway = app.gateway.borrow_mut();
                gateway.mark_heartbeat_sent();
                gateway.heartbeat_frame().to_string()
            };
            app.send_text(&frame);
        });
        let id = dom::window()
            .set_interval_with_callback_and_timeout_and_arguments(
                closure.as_ref().unchecked_ref(),
                ms as i32,
                &js_sys::Array::new(),
            )
            .expect("heartbeat interval");
        self.timers.borrow_mut().heartbeat = Some((id, closure));
    }

    pub fn gateway_closed(self: &Rc<Self>, code: u16) {
        console::warn(&format!("gateway closed ({code})"));
        self.timers.borrow_mut().stop_heartbeat();
        *self.socket.borrow_mut() = None;
        if code == 4004 {
            // Authentication failure: drop the session and go back to login.
            console::info("token rejected by the gateway");
            self.gateway.borrow_mut().invalidate();
            *self.api.borrow_mut() = None;
            self.shell.borrow_mut().take();
            ui::render_login(self);
            ui::show_login_error("token rejected by the gateway");
            return;
        }
        self.schedule_reconnect();
    }

    /// Exponential backoff: 1s, 2s, 4s, 8s, capped at 15s.
    fn schedule_reconnect(self: &Rc<Self>) {
        if self.api.borrow().is_none() {
            return; // logged out — nothing to reconnect
        }
        self.timers.borrow_mut().stop_reconnect();
        let attempts = self.attempts.get();
        self.attempts.set(attempts + 1);
        let delay = (1_000u32 << attempts.min(4)).min(15_000);
        let weak = Rc::downgrade(self);
        let closure = Closure::<dyn FnMut()>::new(move || {
            if let Some(app) = weak.upgrade() {
                app.connect_gateway();
            }
        });
        let id = dom::window()
            .set_timeout_with_callback_and_timeout_and_arguments(
                closure.as_ref().unchecked_ref(),
                delay as i32,
                &js_sys::Array::new(),
            )
            .expect("reconnect timeout");
        self.timers.borrow_mut().reconnect = Some((id, closure));
        ui::toast(&format!(
            "gateway lost — reconnecting in {}s",
            delay / 1_000
        ));
    }

    /// Tear down the current socket (handlers drop with it).
    pub fn close_socket(&self, code: u16) {
        self.timers.borrow_mut().stop_heartbeat();
        if let Some(io) = self.socket.borrow_mut().take() {
            let _ = io.ws.close_with_code(code);
        }
    }

    // ── dispatch reduction ───────────────────────────────────────────────

    fn on_dispatch(self: &Rc<Self>, event: &str, data: &serde_json::Value) {
        if event == "READY" {
            console::info("READY");
            ui::render_shell(self);
        }
        let change = self.store.borrow_mut().apply_dispatch(event, data);
        match change {
            Change::Nothing => {}
            Change::Identity => {
                ui::render_rail(self);
                ui::render_sidebar(self);
                self.ensure_first_selection();
            }
            Change::Guilds => {
                ui::render_rail(self);
                ui::render_sidebar(self);
            }
            Change::Channels => ui::render_sidebar(self),
            Change::Messages(channel) => {
                if self.active_channel.get() == Some(channel) {
                    ui::render_messages(self);
                }
            }
        }
    }

    /// Open the most recent DM once the identity is known, so the app never
    /// shows an empty chat pane after READY.
    fn ensure_first_selection(self: &Rc<Self>) {
        if self.active_channel.get().is_some() {
            return;
        }
        let first = self.store.borrow().dm_list().first().map(|dm| dm.id);
        if let Some(channel) = first {
            self.open_channel(channel);
        }
    }

    // ── user actions ─────────────────────────────────────────────────────

    pub fn select_guild(self: &Rc<Self>, guild: Option<Snowflake>) {
        self.active_guild.set(guild);
        self.active_channel.set(None);
        ui::render_rail(self);
        ui::render_sidebar(self);
        ui::render_chat_header(self);
        ui::render_messages(self);
    }

    pub fn open_channel(self: &Rc<Self>, channel: Snowflake) {
        self.active_channel.set(Some(channel));
        ui::render_sidebar(self);
        ui::render_chat_header(self);
        ui::render_messages(self);
        ui::focus_composer();
        let app = Rc::clone(self);
        spawn_local(async move {
            let api = app.api.borrow().clone();
            let Some(api) = api else { return };
            match api.messages(channel, 50).await {
                Ok(list) => {
                    app.store.borrow_mut().replace_messages(channel, list);
                    if app.active_channel.get() == Some(channel) {
                        ui::render_messages(&app);
                    }
                }
                Err(err) => console::warn(&format!("history fetch failed: {err}")),
            }
        });
    }

    pub fn send_current_message(self: &Rc<Self>, content: String) {
        let Some(channel) = self.active_channel.get() else {
            return;
        };
        if content.trim().is_empty() {
            return;
        }
        let app = Rc::clone(self);
        spawn_local(async move {
            let api = app.api.borrow().clone();
            let Some(api) = api else { return };
            match api.send_message(channel, &content).await {
                Ok(message) => {
                    // Idempotent: the WS echo usually lands first.
                    app.store.borrow_mut().put_message(message);
                    if app.active_channel.get() == Some(channel) {
                        ui::render_messages(&app);
                    }
                }
                Err(err) => {
                    console::error(&format!("send failed: {err}"));
                    ui::toast(&format!("message failed: {err}"));
                }
            }
        });
    }
}
