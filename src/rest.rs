//! Async REST client backed by the browser `fetch` API.

use serde::de::DeserializeOwned;
use wasm_bindgen::{JsCast, JsValue};
use wasm_bindgen_futures::JsFuture;

use crate::ui::dom::window;

/// Which `Authorization` scheme to use for a token.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TokenKind {
    /// A bot token — sent as `Authorization: Bot ...`.
    Bot,
    /// A user token — sent without a prefix.
    User,
}

impl TokenKind {
    fn prefix(self) -> &'static str {
        match self {
            TokenKind::Bot => "Bot ",
            TokenKind::User => "",
        }
    }
}

/// Failure modes for a REST call.
#[derive(Debug)]
pub enum ApiError {
    Network(String),
    Status { status: u16, body: String },
    Decode(String),
    Encode(String),
    Js(String),
}

impl std::fmt::Display for ApiError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            ApiError::Network(reason) => write!(f, "network error: {reason}"),
            ApiError::Status { status, body } => write!(f, "HTTP {status}: {body}"),
            ApiError::Decode(reason) => write!(f, "decode error: {reason}"),
            ApiError::Encode(reason) => write!(f, "encode error: {reason}"),
            ApiError::Js(reason) => write!(f, "js error: {reason}"),
        }
    }
}

/// Minimal REST client for the Discord HTTP API.
#[derive(Clone)]
pub struct Rest {
    base: String,
    auth: Option<String>,
}

impl Rest {
    /// Creates a client against the configured base URL.
    pub fn new(base: String) -> Self {
        Self { base, auth: None }
    }

    /// Installs the token used for subsequent calls.
    pub fn set_token(&mut self, token: &str, kind: TokenKind) {
        self.auth = Some(format!("{}{token}", kind.prefix()));
    }

    /// GET a path and decode the JSON response.
    pub async fn get<T: DeserializeOwned>(&self, path: &str) -> Result<T, ApiError> {
        self.request("GET", path, None).await
    }

    /// POST a JSON body and decode the JSON response.
    pub async fn post<T: DeserializeOwned>(
        &self,
        path: &str,
        body: &serde_json::Value,
    ) -> Result<T, ApiError> {
        self.request("POST", path, Some(body)).await
    }

    async fn request<T: DeserializeOwned>(
        &self,
        method: &str,
        path: &str,
        body: Option<&serde_json::Value>,
    ) -> Result<T, ApiError> {
        let url = format!("{}{}", self.base, path);

        let init = web_sys::RequestInit::new();
        init.set_method(method);
        if let Some(value) = body {
            let payload =
                serde_json::to_string(value).map_err(|err| ApiError::Encode(err.to_string()))?;
            init.set_body(&JsValue::from_str(&payload));
        }
        let headers = web_sys::Headers::new().map_err(|err| ApiError::Js(js_str(&err)))?;
        headers
            .set("Content-Type", "application/json")
            .map_err(|err| ApiError::Js(js_str(&err)))?;
        if let Some(auth) = &self.auth {
            headers
                .set("Authorization", auth)
                .map_err(|err| ApiError::Js(js_str(&err)))?;
        }
        init.set_headers(&headers);

        let request = web_sys::Request::new_with_str_and_init(&url, &init)
            .map_err(|err| ApiError::Js(js_str(&err)))?;
        let response: web_sys::Response = JsFuture::from(window().fetch_with_request(&request))
            .await
            .map_err(|err| ApiError::Network(js_str(&err)))?
            .unchecked_into();

        if response.ok() {
            let json = JsFuture::from(response.json().map_err(|err| ApiError::Js(js_str(&err)))?)
                .await
                .map_err(|err| ApiError::Network(js_str(&err)))?;
            serde_wasm_bindgen::from_value(json).map_err(|err| ApiError::Decode(err.to_string()))
        } else {
            let text = JsFuture::from(response.text().map_err(|err| ApiError::Js(js_str(&err)))?)
                .await
                .map(|value| value.as_string().unwrap_or_default())
                .unwrap_or_default();
            Err(ApiError::Status {
                status: response.status(),
                body: text,
            })
        }
    }
}

fn js_str(value: &JsValue) -> String {
    value.as_string().unwrap_or_else(|| format!("{value:?}"))
}
