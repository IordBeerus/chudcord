//! # Chudcord
//!
//! A Discord client rebuilt in Rust and compiled to WebAssembly.
//!
//! The whole client lives in this crate: the gateway protocol driver
//! ([`gateway`]), the REST layer ([`rest`]), the state store ([`state`]),
//! message formatting ([`format`]) and the DOM interface ([`ui`]). The JS
//! side (`web/`) only bootstraps the module and provides static assets —
//! no Discord web-client code is loaded at runtime.

pub mod classic;
pub mod config;
pub mod format;
pub mod gateway;
pub mod model;
pub mod rest;
pub mod state;
pub mod ui;

use std::cell::RefCell;
use std::rc::Rc;

use wasm_bindgen::prelude::*;

use crate::ui::App;

thread_local! {
    /// The single application instance for this page.
    static APP: RefCell<Option<Rc<RefCell<App>>>> = const { RefCell::new(None) };
}

/// Entry point invoked by `web/main.js` once the module has initialised.
#[wasm_bindgen]
pub fn boot() {
    std::panic::set_hook(Box::new(console_error_panic_hook::hook));
    let app = Rc::new(RefCell::new(App::new(config::Config::from_location())));
    APP.with(|slot| *slot.borrow_mut() = Some(app.clone()));
    ui::login::render(&app);
}

/// Renders a compact snapshot of the client state for console debugging.
#[wasm_bindgen]
pub fn debug_state() -> String {
    APP.with(|slot| match &*slot.borrow() {
        Some(app) => app.borrow().state.summary(),
        None => "not booted".to_string(),
    })
}
