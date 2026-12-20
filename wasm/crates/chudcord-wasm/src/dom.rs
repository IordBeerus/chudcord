//! Minimal DOM toolkit: the handful of web-sys helpers the renderer needs.
//! Deliberately framework-free — the UI is rebuilt from `Store` snapshots.

use wasm_bindgen::{prelude::Closure, JsCast};
use web_sys::{Document, Element, Event, HtmlElement, Window};

pub fn window() -> Window {
    web_sys::window().expect("chudcord needs a browser window")
}

pub fn document() -> Document {
    window().document().expect("chudcord needs a document")
}

/// The `#app` mount point from index.html.
pub fn root() -> Element {
    document()
        .get_element_by_id("app")
        .expect("#app mount point")
}

/// Create `<tag class="class">` (not yet attached).
pub fn element(tag: &str, class: &str) -> HtmlElement {
    let node = document()
        .create_element(tag)
        .expect("valid tag name")
        .dyn_into::<HtmlElement>()
        .expect("html element");
    if !class.is_empty() {
        node.set_attribute("class", class).expect("class attribute");
    }
    node
}

/// Append `<tag class="class">` to `parent` and return it.
pub fn child(parent: &Element, tag: &str, class: &str) -> HtmlElement {
    let node = element(tag, class);
    parent.append_child(&node).expect("append child");
    node
}

pub fn set_text(target: &HtmlElement, text: &str) {
    target.set_text_content(Some(text));
}

/// Attach an event listener for the element's lifetime. The closure is
/// leaked deliberately: DOM nodes live as long as the page anyway, and the
/// handler must survive across every event firing.
pub fn on<F>(target: &HtmlElement, event: &str, handler: F)
where
    F: FnMut(Event) + 'static,
{
    let closure = Closure::wrap(Box::new(handler) as Box<dyn FnMut(Event)>);
    target
        .add_event_listener_with_callback(event, closure.as_ref().unchecked_ref())
        .expect("event listener");
    closure.forget();
}

/// One-shot timeout that removes the node with `id` (used for toasts).
pub fn schedule_remove(id: &'static str, ms: i32) {
    let closure = Closure::<dyn FnMut()>::new(move || {
        if let Some(node) = document().get_element_by_id(id) {
            node.remove();
        }
    });
    window()
        .set_timeout_with_callback_and_timeout_and_arguments(
            closure.as_ref().unchecked_ref(),
            ms,
            &js_sys::Array::new(),
        )
        .expect("timeout");
    closure.forget(); // single fire; statically named target
}
