//! Runtime configuration resolved from the page URL.

use crate::ui::dom::window;

/// Discord's public REST base, used when no `?api=` override is present.
pub const DEFAULT_REST_BASE: &str = "https://discord.com/api/v10";

/// Discord's public gateway, used when no `?gw=` override is present.
pub const DEFAULT_GATEWAY_URL: &str = "wss://gateway.discord.gg/?v=10&encoding=json";

/// Endpoints the client talks to. Both default to Discord's public API and
/// can be pointed at a compatible gateway (e.g. a local dev gateway) via
/// `?api=` and `?gw=` query parameters.
#[derive(Debug, Clone)]
pub struct Config {
    pub rest_base: String,
    pub gateway_url: String,
}

impl Config {
    /// Reads `?api=` and `?gw=` from the current page location.
    pub fn from_location() -> Self {
        let search = window().location().search().unwrap_or_default();
        let rest_base = query_param(&search, "api")
            .unwrap_or_else(|| DEFAULT_REST_BASE.to_string())
            .trim_end_matches('/')
            .to_string();
        let gateway_url =
            query_param(&search, "gw").unwrap_or_else(|| DEFAULT_GATEWAY_URL.to_string());
        Self {
            rest_base,
            gateway_url,
        }
    }
}

fn query_param(search: &str, key: &str) -> Option<String> {
    for pair in search.trim_start_matches('?').split('&') {
        let mut parts = pair.splitn(2, '=');
        if parts.next() == Some(key) {
            return parts.next().filter(|v| !v.is_empty()).map(str::to_string);
        }
    }
    None
}
