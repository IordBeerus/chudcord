//! Discord gateway (WebSocket) protocol driver: identify/resume, heartbeats
//! and dispatch routing into the UI layer.

use std::cell::RefCell;
use std::rc::Rc;

use serde_json::{json, Value};
use wasm_bindgen::prelude::Closure;
use wasm_bindgen::{JsCast, JsValue};
use wasm_bindgen_futures::{spawn_local, JsFuture};

use crate::ui::{self, dom, App};

/// Gateway opcodes.
/// See: <https://discord.com/developers/docs/topics/opcodes-and-status-codes#gateway>
pub mod op {
    /// Server → client events.
    pub const DISPATCH: u8 = 0;
    /// Bidirectional heartbeat.
    pub const HEARTBEAT: u8 = 1;
    /// Client → server authentication.
    pub const IDENTIFY: u8 = 2;
    /// Client → server resume after a reconnect.
    pub const RESUME: u8 = 6;
    /// Server → client request to reconnect.
    pub const RECONNECT: u8 = 7;
    /// Server → client session invalidation (may or may not resume).
    pub const INVALID_SESSION: u8 = 9;
    /// Server → client hello with heartbeat interval.
    pub const HELLO: u8 = 10;
    /// Server → client heartbeat acknowledgement.
    pub const HEARTBEAT_ACK: u8 = 11;
}

/// Intents Chudcord subscribes to: guilds, guild messages, direct messages
/// and message content. For bot tokens the Message Content intent must be
/// enabled in the developer portal for message bodies to be visible.
pub const INTENTS: u64 = (1 << 0) | (1 << 9) | (1 << 12) | (1 << 15);

/// Live gateway connection: websocket, heartbeat timer and resume state.
pub struct Gateway {
    token: String,
    url: String,
    ws: Option<web_sys::WebSocket>,
    seq: Option<u64>,
    session_id: Option<String>,
    heartbeat_handle: Option<i32>,
    heartbeat_closure: Option<Closure<dyn Fn()>>,
    listeners: Vec<Closure<dyn FnMut(JsValue)>>,
    backoff_ms: u32,
}

impl Gateway {
    /// Opens a connection and wires the app into its event handlers.
    pub fn connect(token: String, url: String, app: &Rc<RefCell<App>>) -> Rc<RefCell<Gateway>> {
        let gateway = Rc::new(RefCell::new(Gateway {
            token,
            url,
            ws: None,
            seq: None,
            session_id: None,
            heartbeat_handle: None,
            heartbeat_closure: None,
            listeners: Vec::new(),
            backoff_ms: 1_000,
        }));
        gateway.borrow_mut().reopen(app, &gateway);
        gateway
    }

    /// (Re)opens the underlying websocket and installs handlers.
    pub fn reopen(&mut self, app: &Rc<RefCell<App>>, self_rc: &Rc<RefCell<Gateway>>) {
        self.teardown();
        let ws = match web_sys::WebSocket::new(&self.url) {
            Ok(ws) => ws,
            Err(err) => {
                dom::log_error(&format!(
                    "gateway: failed to connect: {}",
                    dom::js_str(&err)
                ));
                return;
            }
        };

        let app_for_message = app.clone();
        let gateway_for_message = self_rc.clone();
        let on_message = Closure::<dyn FnMut(JsValue)>::new(move |event: JsValue| {
            let event: web_sys::MessageEvent = event.unchecked_into();
            if let Some(text) = event.data().as_string() {
                handle_frame(&gateway_for_message, &app_for_message, &text);
            }
        });

        let app_for_close = app.clone();
        let gateway_for_close = self_rc.clone();
        let on_close = Closure::<dyn FnMut(JsValue)>::new(move |event: JsValue| {
            let event: web_sys::CloseEvent = event.unchecked_into();
            dom::log_warn(&format!(
                "gateway: closed ({} {})",
                event.code(),
                event.reason()
            ));
            schedule_reconnect(&gateway_for_close, &app_for_close, event.code());
        });

        let on_error = Closure::<dyn FnMut(JsValue)>::new(move |event: JsValue| {
            dom::log_error(&format!("gateway: socket error {}", dom::js_str(&event)));
        });

        ws.set_onmessage(Some(on_message.as_ref().unchecked_ref()));
        ws.set_onclose(Some(on_close.as_ref().unchecked_ref()));
        ws.set_onerror(Some(on_error.as_ref().unchecked_ref()));

        self.listeners = vec![on_message, on_close, on_error];
        self.ws = Some(ws);
    }

    fn teardown(&mut self) {
        if let Some(handle) = self.heartbeat_handle.take() {
            dom::window().clear_interval_with_handle(handle);
        }
        self.heartbeat_closure = None;
        if let Some(ws) = &self.ws {
            ws.set_onmessage(None);
            ws.set_onclose(None);
            ws.set_onerror(None);
            let _ = ws.close();
        }
        self.ws = None;
        self.listeners.clear();
    }

    /// Starts the heartbeat interval negotiated in HELLO.
    fn start_heartbeat(&mut self, interval_ms: u32, self_rc: &Rc<RefCell<Gateway>>) {
        if self.heartbeat_handle.is_some() {
            return;
        }
        let gateway = self_rc.clone();
        let closure = Closure::<dyn Fn()>::new(move || {
            if let Err(err) = gateway.borrow().send_heartbeat() {
                dom::log_error(&format!(
                    "gateway: heartbeat send failed {}",
                    dom::js_str(&err)
                ));
            }
        });
        let handle = dom::window().set_interval_with_callback_and_timeout_and_arguments_0(
            closure.as_ref().unchecked_ref(),
            interval_ms.max(1_000) as i32,
        );
        self.heartbeat_handle = handle.ok();
        self.heartbeat_closure = Some(closure);
    }

    fn send_heartbeat(&self) -> Result<(), JsValue> {
        let payload = json!({ "op": op::HEARTBEAT, "d": self.seq });
        self.send_json(&payload)
    }

    fn send_json(&self, payload: &Value) -> Result<(), JsValue> {
        let text =
            serde_json::to_string(payload).map_err(|err| JsValue::from_str(&err.to_string()))?;
        if let Some(ws) = &self.ws {
            ws.send_with_str(&text)?;
        }
        Ok(())
    }

    fn identify(&self) {
        let payload = json!({
            "op": op::IDENTIFY,
            "d": {
                "token": self.token,
                "intents": INTENTS,
                "properties": { "os": "web", "browser": "chudcord", "device": "chudcord" },
            },
        });
        if let Err(err) = self.send_json(&payload) {
            dom::log_error(&format!("gateway: identify failed {}", dom::js_str(&err)));
        }
    }

    fn resume(&self) {
        let payload = json!({
            "op": op::RESUME,
            "d": {
                "token": self.token,
                "session_id": self.session_id,
                "seq": self.seq,
            },
        });
        if let Err(err) = self.send_json(&payload) {
            dom::log_error(&format!("gateway: resume failed {}", dom::js_str(&err)));
        }
    }

    /// Stores the session id handed out in READY so reconnects can resume.
    pub fn set_session(&mut self, session_id: Option<String>) {
        self.session_id = session_id;
    }
}

impl Drop for Gateway {
    fn drop(&mut self) {
        self.teardown();
    }
}

fn handle_frame(gateway_rc: &Rc<RefCell<Gateway>>, app: &Rc<RefCell<App>>, raw: &str) {
    let frame: Value = match serde_json::from_str(raw) {
        Ok(frame) => frame,
        Err(err) => {
            dom::log_error(&format!("gateway: malformed frame {err}"));
            return;
        }
    };
    let opcode = frame.get("op").and_then(Value::as_u64).unwrap_or(0) as u8;

    match opcode {
        op::HELLO => {
            let interval = frame
                .pointer("/d/heartbeat_interval")
                .and_then(Value::as_u64)
                .unwrap_or(41_250) as u32;
            let can_resume = {
                let mut gateway = gateway_rc.borrow_mut();
                gateway.backoff_ms = 1_000;
                let resume = gateway.session_id.is_some() && gateway.seq.is_some();
                gateway.start_heartbeat(interval, gateway_rc);
                resume
            };
            if can_resume {
                gateway_rc.borrow().resume();
            } else {
                gateway_rc.borrow().identify();
            }
        }
        op::HEARTBEAT_ACK => {} // liveness is observed via close events
        op::DISPATCH => {
            let event_type = frame.get("t").and_then(Value::as_str).unwrap_or("");
            {
                let mut gateway = gateway_rc.borrow_mut();
                if let Some(seq) = frame.get("s").and_then(Value::as_u64) {
                    gateway.seq = Some(seq);
                }
            }
            if event_type == "RESUMED" {
                dom::log_info("gateway: session resumed");
            }
            ui::dispatch(
                app,
                event_type,
                frame.get("d").cloned().unwrap_or(Value::Null),
            );
        }
        op::RECONNECT => {
            // The server asked for a reconnect; close and let on_close resume.
            if let Some(ws) = gateway_rc.borrow().ws.as_ref() {
                let _ = ws.close();
            }
        }
        op::INVALID_SESSION => {
            let resumable = frame.get("d").and_then(Value::as_bool).unwrap_or(false);
            if !resumable {
                gateway_rc.borrow_mut().session_id = None;
            }
            if let Some(ws) = gateway_rc.borrow().ws.as_ref() {
                let _ = ws.close();
            }
        }
        _ => {}
    }
}

fn schedule_reconnect(gateway_rc: &Rc<RefCell<Gateway>>, app: &Rc<RefCell<App>>, close_code: u16) {
    // 4004 = authentication failed; retrying with the same token is futile.
    if close_code == 4004 {
        ui::auth_failed(app, "The gateway rejected this token (invalid or revoked).");
        return;
    }
    let delay_ms = {
        let mut gateway = gateway_rc.borrow_mut();
        let delay = gateway.backoff_ms;
        gateway.backoff_ms = (gateway.backoff_ms * 2).min(30_000);
        delay
    };
    let gateway = gateway_rc.clone();
    let app = app.clone();
    spawn_local(async move {
        JsFuture::from(dom::delay(delay_ms)).await.ok();
        gateway.borrow_mut().reopen(&app, &gateway);
    });
}
