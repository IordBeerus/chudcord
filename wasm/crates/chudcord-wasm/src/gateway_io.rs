//! WebSocket I/O for the gateway: connect, frame pump, heartbeat and
//! reconnect timers. Handler closures hold `Weak` references to the app so
//! replacing a socket can never create a reference cycle.

use crate::app::App;
use crate::console;
use crate::dom;
use std::rc::Rc;
use wasm_bindgen::{prelude::Closure, JsCast, JsValue};
use web_sys::{CloseEvent, MessageEvent, WebSocket};

/// A live gateway connection plus the closures keeping its handlers alive.
/// The closure fields are never read again from Rust after `connect` wires
/// them into the socket — they exist to keep the handlers from being
/// collected while the WebSocket lives. Dropping this struct detaches them.
pub struct GatewayIo {
    pub ws: WebSocket,
    #[allow(dead_code)] // handler keepalives, see struct doc
    pub onopen: Closure<dyn FnMut(JsValue)>,
    #[allow(dead_code)] // handler keepalives, see struct doc
    pub onmessage: Closure<dyn FnMut(JsValue)>,
    #[allow(dead_code)] // handler keepalives, see struct doc
    pub onerror: Closure<dyn FnMut(JsValue)>,
    #[allow(dead_code)] // handler keepalives, see struct doc
    pub onclose: Closure<dyn FnMut(JsValue)>,
}

impl GatewayIo {
    /// Open `url` and wire every handler into `app` through weak refs.
    pub fn connect(url: &str, app: &Rc<App>) -> Result<GatewayIo, JsValue> {
        let ws = WebSocket::new(url)?;

        let weak = Rc::downgrade(app);
        let onopen = Closure::<dyn FnMut(JsValue)>::new(move |event: JsValue| {
            let _ = event;
            if let Some(app) = weak.upgrade() {
                app.gateway_opened();
            }
        });

        let weak = Rc::downgrade(app);
        let onmessage = Closure::<dyn FnMut(JsValue)>::new(move |event: JsValue| {
            let Some(app) = weak.upgrade() else { return };
            let Ok(message) = event.dyn_into::<MessageEvent>() else {
                return;
            };
            if let Some(text) = message.data().as_string() {
                app.gateway_frame(&text);
            }
        });

        let onerror = Closure::<dyn FnMut(JsValue)>::new(move |_event: JsValue| {
            console::warn("gateway socket error");
        });

        let weak = Rc::downgrade(app);
        let onclose = Closure::<dyn FnMut(JsValue)>::new(move |event: JsValue| {
            let Some(app) = weak.upgrade() else { return };
            let code = event
                .dyn_ref::<CloseEvent>()
                .map(|close| close.code())
                .unwrap_or(0);
            app.gateway_closed(code);
        });

        ws.set_onopen(Some(onopen.as_ref().unchecked_ref()));
        ws.set_onmessage(Some(onmessage.as_ref().unchecked_ref()));
        ws.set_onerror(Some(onerror.as_ref().unchecked_ref()));
        ws.set_onclose(Some(onclose.as_ref().unchecked_ref()));

        Ok(GatewayIo {
            ws,
            onopen,
            onmessage,
            onerror,
            onclose,
        })
    }
}

/// Heartbeat interval + reconnect timeout owned by the app; the closures are
/// kept alongside the ids so both are dropped (and cleared) together.
#[derive(Default)]
pub struct Timers {
    pub heartbeat: Option<(i32, Closure<dyn FnMut()>)>,
    pub reconnect: Option<(i32, Closure<dyn FnMut()>)>,
}

impl Timers {
    pub fn stop_heartbeat(&mut self) {
        if let Some((id, _)) = self.heartbeat.take() {
            dom::window().clear_interval_with_handle(id);
        }
    }

    pub fn stop_reconnect(&mut self) {
        if let Some((id, _)) = self.reconnect.take() {
            dom::window().clear_timeout_with_handle(id);
        }
    }
}
