//! Token login screen. Supports bot tokens (`Authorization: Bot ...`) and
//! user tokens (no prefix). The token can optionally be remembered in
//! `localStorage` — it is only ever sent to the configured REST endpoint.

use std::cell::RefCell;
use std::rc::Rc;

use wasm_bindgen::prelude::Closure;
use wasm_bindgen::{JsCast, JsValue};
use wasm_bindgen_futures::spawn_local;

use crate::model::User;
use crate::rest::{Rest, TokenKind};
use crate::ui::{dom, shell, App};

/// References to the login form's live DOM nodes.
pub struct LoginRefs {
    pub token_input: web_sys::HtmlInputElement,
    pub remember: web_sys::HtmlInputElement,
    pub user_radio: web_sys::HtmlInputElement,
    pub connect_btn: web_sys::HtmlElement,
    pub error: web_sys::HtmlElement,
    /// Event handlers kept alive for as long as the login screen exists.
    pub closures: Vec<Closure<dyn FnMut(JsValue)>>,
}

/// Renders (or re-renders) the login screen into `#app`.
pub fn render(app: &Rc<RefCell<App>>) {
    let root = dom::by_id("app").expect("#app root should exist");
    dom::clear(&root);

    let wrap = dom::elc("div", "cc-login");
    let card = dom::elc("form", "cc-login-card");

    let logo = dom::elc("div", "cc-login-logo");
    dom::append(&logo, &dom::icon("logo"));
    let brand = dom::elc("span", "cc-login-brand");
    brand.set_text_content(Some("Chudcord"));
    dom::append(&logo, &brand);
    dom::append(&card, &logo);

    let heading = dom::elc("h1", "cc-login-heading");
    heading.set_text_content(Some("Welcome back"));
    dom::append(&card, &heading);

    let sub = dom::elc("p", "cc-login-sub");
    sub.set_text_content(Some(
        "A Discord client rebuilt in Rust, compiled to WebAssembly. Sign in with a token.",
    ));
    dom::append(&card, &sub);

    let token_field = dom::elc("label", "cc-field");
    let token_label = dom::elc("span", "cc-field-label");
    token_label.set_text_content(Some("Token"));
    dom::append(&token_field, &token_label);
    let token_input = dom::el("input").unchecked_into::<web_sys::HtmlInputElement>();
    token_input.set_type("password");
    token_input.set_class_name("cc-input");
    token_input.set_placeholder("Paste your bot or user token");
    token_input.set_attribute("autocomplete", "off").ok();
    token_input.set_attribute("spellcheck", "false").ok();
    dom::append(&token_field, &token_input);
    dom::append(&card, &token_field);
    token_input.focus().ok();

    let kind_row = dom::elc("div", "cc-token-kind");
    let bot_label = dom::elc("label", "cc-radio");
    let bot_radio = dom::el("input").unchecked_into::<web_sys::HtmlInputElement>();
    bot_radio.set_type("radio");
    bot_radio.set_name("cc-token-kind");
    bot_radio.set_checked(true);
    dom::append(&bot_label, &bot_radio);
    dom::append(&bot_label, &dom::text_node("Bot token"));
    let user_label = dom::elc("label", "cc-radio");
    let user_radio = dom::el("input").unchecked_into::<web_sys::HtmlInputElement>();
    user_radio.set_type("radio");
    user_radio.set_name("cc-token-kind");
    dom::append(&user_label, &user_radio);
    dom::append(&user_label, &dom::text_node("User token"));
    dom::append(&kind_row, &bot_label);
    dom::append(&kind_row, &user_label);
    dom::append(&card, &kind_row);

    let remember_label = dom::elc("label", "cc-radio");
    let remember = dom::el("input").unchecked_into::<web_sys::HtmlInputElement>();
    remember.set_type("checkbox");
    remember.set_checked(true);
    dom::append(&remember_label, &remember);
    dom::append(
        &remember_label,
        &dom::text_node("Remember me on this device"),
    );
    dom::append(&card, &remember_label);

    let connect_btn = dom::elc("button", "cc-login-submit");
    connect_btn.set_attribute("type", "submit").ok();
    connect_btn.set_text_content(Some("Connect"));
    dom::append(&card, &connect_btn);

    let error = dom::elc("div", "cc-login-error");
    error.set_attribute("hidden", "").ok();
    dom::append(&card, &error);

    let note = dom::elc("p", "cc-login-note");
    note.set_text_content(Some(
        "Your token stays in this browser and is sent only to the configured Discord API endpoint.",
    ));
    dom::append(&card, &note);

    let classic = dom::el("a");
    classic.set_class_name("cc-classic-link");
    classic.set_attribute("href", "./classic.html").ok();
    classic.set_text_content(Some("Open ChudCord Classic (all features, WebAssembly) →"));
    dom::append(&card, &classic);

    dom::append(&wrap, &card);
    dom::append(&root, &wrap);

    let mut refs = LoginRefs {
        token_input,
        remember,
        user_radio,
        connect_btn,
        error,
        closures: Vec::new(),
    };

    let rc = app.clone();
    let on_submit = Closure::<dyn FnMut(JsValue)>::new(move |event: JsValue| {
        let event: web_sys::Event = event.unchecked_into();
        event.prevent_default();
        start_login(&rc);
    });
    card.set_onsubmit(Some(on_submit.as_ref().unchecked_ref()));
    refs.closures.push(on_submit);

    let saved_token = storage_get("chudcord_token");
    let saved_kind = storage_get("chudcord_token_kind");
    if let Some(token) = &saved_token {
        refs.token_input.set_value(token);
        if saved_kind.as_deref() == Some("user") {
            refs.user_radio.set_checked(true);
        }
    }

    app.borrow_mut().login = Some(refs);

    // Auto-connect when a remembered token is available.
    if saved_token.is_some() {
        let rc = app.clone();
        spawn_local(async move {
            start_login(&rc);
        });
    }
}

/// Renders the login screen with an error banner visible.
pub fn render_with_error(app: &Rc<RefCell<App>>, message: &str) {
    render(app);
    set_login_error(app, message);
}

fn start_login(app: &Rc<RefCell<App>>) {
    let (token, kind, remember, valid) = {
        let a = app.borrow();
        let Some(login) = a.login.as_ref() else {
            return;
        };
        let token = login.token_input.value().trim().to_string();
        let valid = !token.is_empty();
        let kind = if login.user_radio.checked() {
            TokenKind::User
        } else {
            TokenKind::Bot
        };
        let remember = login.remember.checked();
        (token, kind, remember, valid)
    };
    if !valid {
        set_login_error(app, "Enter a token first.");
        return;
    }

    {
        let a = app.borrow();
        let Some(login) = a.login.as_ref() else {
            return;
        };
        login.error.set_attribute("hidden", "").ok();
        login.connect_btn.set_attribute("disabled", "").ok();
        login.connect_btn.set_text_content(Some("Connecting..."));
    }

    {
        let mut a = app.borrow_mut();
        a.token = token.clone();
        a.token_kind = kind;
        a.rest.set_token(&token, kind);
    }

    let rest = app.borrow().rest.clone();
    let app2 = app.clone();
    spawn_local(async move {
        match rest.get::<User>("/users/@me").await {
            Ok(user) => {
                if remember {
                    storage_set("chudcord_token", &token);
                    storage_set(
                        "chudcord_token_kind",
                        if kind == TokenKind::Bot {
                            "bot"
                        } else {
                            "user"
                        },
                    );
                }
                {
                    let mut a = app2.borrow_mut();
                    a.login = None;
                    a.state.me = Some(user);
                }
                shell::build(&app2);
                shell::render_user_panel(&app2);
                shell::select_dm_home(&app2);
                super::bootstrap_after_login(&app2);
            }
            Err(err) => {
                let message = friendly_login_error(&err);
                {
                    let mut a = app2.borrow_mut();
                    // Drop the rejected token from the client.
                    a.rest = Rest::new(a.cfg.rest_base.clone());
                }
                set_login_error(&app2, &message);
            }
        }
    });
}

fn set_login_error(app: &Rc<RefCell<App>>, message: &str) {
    let a = app.borrow();
    let Some(login) = a.login.as_ref() else {
        dom::log_error(&format!("login error: {message}"));
        return;
    };
    login.error.remove_attribute("hidden").ok();
    login.error.set_text_content(Some(message));
    login.connect_btn.remove_attribute("disabled").ok();
    login.connect_btn.set_text_content(Some("Connect"));
}

fn friendly_login_error(err: &crate::rest::ApiError) -> String {
    match err {
        crate::rest::ApiError::Status { status: 401, .. } => {
            "Invalid token. Double-check it and try again.".to_string()
        }
        crate::rest::ApiError::Status { status: 403, .. } => {
            "Access denied for this token.".to_string()
        }
        crate::rest::ApiError::Network(_) => {
            "Could not reach the API endpoint. Check your connection or the ?api= override."
                .to_string()
        }
        other => format!("Could not sign in: {other}"),
    }
}

fn storage() -> Option<web_sys::Storage> {
    dom::window().local_storage().ok().flatten()
}

fn storage_get(key: &str) -> Option<String> {
    storage().and_then(|store| store.get_item(key).ok().flatten())
}

fn storage_set(key: &str, value: &str) {
    if let Some(store) = storage() {
        store.set_item(key, value).ok();
    }
}
