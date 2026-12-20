//! DOM construction helpers shared by the UI modules.

use wasm_bindgen::{JsCast, JsValue};

use crate::model::{Guild, User};

/// The browser window (unavailable only outside a browser context, which
/// cannot happen in the WASM runtime).
pub fn window() -> web_sys::Window {
    web_sys::window().expect("browser window should be available")
}

/// The current document.
pub fn document() -> web_sys::Document {
    window().document().expect("document should be available")
}

/// Creates an element and casts it to `HtmlElement`.
pub fn el(tag: &str) -> web_sys::HtmlElement {
    document()
        .create_element(tag)
        .expect("element creation should not fail")
        .unchecked_into()
}

/// Creates an element with an initial class name.
pub fn elc(tag: &str, class: &str) -> web_sys::HtmlElement {
    let element = el(tag);
    element.set_class_name(class);
    element
}

/// Creates a text node.
pub fn text_node(text: &str) -> web_sys::Text {
    document().create_text_node(text)
}

/// Appends `child` to `parent`.
pub fn append(parent: &impl AsRef<web_sys::Node>, child: &impl AsRef<web_sys::Node>) {
    parent
        .as_ref()
        .append_child(child.as_ref())
        .expect("append should not fail");
}

/// Removes every child of `parent`.
pub fn clear(parent: &impl AsRef<web_sys::Node>) {
    let parent = parent.as_ref();
    while let Some(child) = parent.first_child() {
        parent
            .remove_child(&child)
            .expect("remove_child should not fail");
    }
}

/// Looks up an element by id in the current document.
pub fn by_id(id: &str) -> Option<web_sys::HtmlElement> {
    document()
        .get_element_by_id(id)
        .map(|element| element.unchecked_into())
}

pub fn log_info(message: &str) {
    web_sys::console::info_1(&JsValue::from_str(message));
}

pub fn log_warn(message: &str) {
    web_sys::console::warn_1(&JsValue::from_str(message));
}

pub fn log_error(message: &str) {
    web_sys::console::error_1(&JsValue::from_str(message));
}

/// Turns a `JsValue` into a readable string for logs and error messages.
pub fn js_str(value: &JsValue) -> String {
    value.as_string().unwrap_or_else(|| format!("{value:?}"))
}

/// A promise-based sleep usable from `spawn_local`.
pub fn delay(ms: u32) -> js_sys::Promise {
    js_sys::Promise::new(&mut |resolve, _reject| {
        let _ = window().set_timeout_with_callback_and_timeout_and_arguments_0(&resolve, ms as i32);
    })
}

/// CDN avatar URL for a user (falls back to Discord's default avatars).
pub fn avatar_url(user: &User) -> String {
    match &user.avatar {
        Some(hash) => {
            format!(
                "https://cdn.discordapp.com/avatars/{}/{}.png?size=64",
                user.id, hash
            )
        }
        None => {
            let index = user.id.parse::<u64>().map(|id| (id >> 22) % 6).unwrap_or(0);
            format!("https://cdn.discordapp.com/embed/avatars/{index}.png")
        }
    }
}

/// CDN icon URL for a guild, if it has one.
pub fn guild_icon_url(guild: &Guild) -> Option<String> {
    guild.icon.as_ref().map(|hash| {
        format!(
            "https://cdn.discordapp.com/icons/{}/{}.png?size=64",
            guild.id, hash
        )
    })
}

/// `HH:MM` out of Discord ISO timestamps.
pub fn timestamp_hhmm(timestamp: &str) -> String {
    timestamp.get(11..16).unwrap_or_default().to_string()
}

/// Builds an `<img>` element with common attributes preset.
pub fn img(src: &str, alt: &str, class: &str) -> web_sys::HtmlImageElement {
    let element = el("img").unchecked_into::<web_sys::HtmlImageElement>();
    element.set_class_name(class);
    element.set_attribute("src", src).ok();
    element.set_attribute("alt", alt).ok();
    element.set_attribute("loading", "lazy").ok();
    element.set_attribute("draggable", "false").ok();
    element
}

/// Trusted inline SVG chrome icons. These are compile-time constants —
/// never feed message content through `set_inner_html`.
pub fn icon(name: &str) -> web_sys::HtmlElement {
    let markup = match name {
        "logo" => "<svg viewBox=\"0 0 24 24\" width=\"28\" height=\"28\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M12 3C6.5 3 2 6.6 2 11c0 2.5 1.4 4.7 3.6 6.2-.2 1.3-.8 2.6-1.9 3.7 1.9-.2 3.6-.9 5-1.9 1 .3 2.1.5 3.3.5 5.5 0 10-3.6 10-8S17.5 3 12 3z\"/></svg>",
        "home" => "<svg viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M12 3 2.5 11.5h3V20h5v-6h3v6h5v-8.5h3L12 3z\"/></svg>",
        "send" => "<svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M3 20.6 21.8 12 3 3.4v6.8L14.4 12 3 13.8v6.8z\"/></svg>",
        "menu" => "<svg viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M3 6h18v2H3V6zm0 5h18v2H3v-2zm0 5h18v2H3v-2z\"/></svg>",
        _ => "",
    };
    let wrapper = el("span");
    wrapper.set_class_name("cc-icon");
    wrapper.set_inner_html(markup);
    wrapper
}
