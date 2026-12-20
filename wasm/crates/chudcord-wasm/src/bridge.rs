//! fetch bridge: implements `core::rest::Transport` on `window.fetch`.
//!
//! Relative paths optionally gain the `XTransformPort` rewrite so the client
//! reaches the API through the same gateway the web shim uses.

use chudcord_core::error::Error;
use chudcord_core::rest::{BoxFuture, HttpRequest, HttpResponse, Transport};
use chudcord_core::Result;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use wasm_bindgen_futures::JsFuture;
use web_sys::{Headers, RequestInit, Response};

use crate::dom;

/// Transport backed by the browser fetch API.
#[derive(Debug, Clone, Copy, Default)]
pub struct BrowserTransport {
    /// `?XTransformPort=<port>` appended to relative paths when set.
    rest_transform: Option<u16>,
}

impl BrowserTransport {
    pub fn new(rest_transform: Option<u16>) -> Self {
        Self { rest_transform }
    }
}

fn js_network_error(value: &JsValue) -> Error {
    Error::Network(
        value
            .as_string()
            .unwrap_or_else(|| "javascript error".to_string()),
    )
}

impl Transport for BrowserTransport {
    fn send(&self, request: HttpRequest) -> BoxFuture<Result<HttpResponse>> {
        let rest_transform = self.rest_transform;
        Box::pin(async move {
            let url = match rest_transform {
                Some(port) if !request.path.contains("://") => {
                    let separator = if request.path.contains('?') { '&' } else { '?' };
                    format!("{}{separator}XTransformPort={port}", request.path)
                }
                _ => request.path.clone(),
            };

            let init = RequestInit::new();
            init.set_method(request.method);
            if let Some(body) = request.body.as_deref() {
                init.set_body(&JsValue::from_str(body));
            }
            if request.auth.is_some() || request.body.is_some() {
                let headers = Headers::new().map_err(|e| js_network_error(&e))?;
                if let Some(auth) = request.auth.as_deref() {
                    headers
                        .set("Authorization", auth)
                        .map_err(|e| js_network_error(&e))?;
                }
                if request.body.is_some() {
                    headers
                        .set("Content-Type", "application/json")
                        .map_err(|e| js_network_error(&e))?;
                }
                init.set_headers(&headers);
            }

            let fetch = dom::window().fetch_with_str_and_init(&url, &init);
            let response = JsFuture::from(fetch)
                .await
                .map_err(|e| js_network_error(&e))?;
            let response: Response = response
                .dyn_into()
                .map_err(|_| Error::Network("fetch did not return a Response".to_string()))?;
            let status = response.status();
            let text = JsFuture::from(
                response
                    .text()
                    .map_err(|_| Error::Network("response.text() unavailable".to_string()))?,
            )
            .await
            .map_err(|e| js_network_error(&e))?;
            Ok(HttpResponse {
                status,
                body: text.as_string().unwrap_or_default(),
            })
        })
    }
}
