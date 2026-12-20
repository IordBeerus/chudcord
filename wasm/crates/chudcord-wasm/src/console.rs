//! Console plumbing: log helpers and a panic hook that surfaces Rust panics
//! in browser devtools instead of losing them to an opaque wasm trap.

use wasm_bindgen::prelude::*;

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = console, js_name = log)]
    fn console_log(s: &str);
    #[wasm_bindgen(js_namespace = console, js_name = warn)]
    fn console_warn(s: &str);
    #[wasm_bindgen(js_namespace = console, js_name = error)]
    fn console_error(s: &str);
}

pub fn info(message: &str) {
    console_log(&format!("[chudcord] {message}"));
}

pub fn warn(message: &str) {
    console_warn(&format!("[chudcord] {message}"));
}

pub fn error(message: &str) {
    console_error(&format!("[chudcord] {message}"));
}

pub fn install_panic_hook() {
    std::panic::set_hook(Box::new(|info| {
        error(&format!("panic: {info}"));
    }));
}
