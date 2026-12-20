//! chudcord-wasm — the browser shell for the chudcord Rust core.
//!
//! Compiled to wasm32 and loaded by `web/index.html` through the generated
//! glue (`web/chudcord.js`). Contains no business logic: endpoint
//! configuration, the fetch/WebSocket bridges, gateway I/O and the DOM
//! renderer. All protocol and state logic lives in `chudcord-core`.

mod app;
mod bridge;
mod config;
mod console;
mod dom;
mod gateway_io;
mod ui;

use wasm_bindgen::prelude::*;

/// wasm-bindgen `start` hook: runs as soon as the glue initializes the module.
#[wasm_bindgen(start)]
pub fn run() -> Result<(), JsValue> {
    console::install_panic_hook();
    app::App::mount();
    Ok(())
}
