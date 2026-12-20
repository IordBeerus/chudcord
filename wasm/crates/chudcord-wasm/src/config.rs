//! Endpoint configuration.
//!
//! Defaults mirror the DiscordBotClient web shim exactly:
//!   REST — same-origin `/api/v9/...` with `?XTransformPort=3033` appended
//!          (the rewrite itself is applied by the fetch bridge)
//!   WS   — `/?XTransformPort=3032&v=9&encoding=json` (the gateway pipe)
//!
//! Query-string overrides point the client at any other Discord-compatible
//! API: `?rest=<url>&port=<n>&gateway=<url>&intents=<mask>`.

use crate::dom;
use chudcord_core::gateway::DEFAULT_INTENTS;

#[derive(Debug, Clone)]
pub struct Config {
    /// REST origin + prefix, e.g. `/api/v9` or `https://discord.com/api/v9`.
    pub rest_base: String,
    /// When set, every relative REST URL gains `?XTransformPort=<port>`.
    pub rest_transform: Option<u16>,
    /// Explicit gateway URL; the default resolves to the same-origin pipe.
    pub gateway_override: Option<String>,
    /// Gateway identify intent mask.
    pub intents: u32,
}

impl Config {
    /// Read overrides from `window.location.search`.
    pub fn from_location() -> Self {
        let query = dom::window().location().search().unwrap_or_default();
        let mut config = Config {
            rest_base: "/api/v9".to_string(),
            rest_transform: Some(3033),
            gateway_override: None,
            intents: DEFAULT_INTENTS,
        };
        for pair in query
            .trim_start_matches('?')
            .split('&')
            .filter(|p| !p.is_empty())
        {
            let (key, value) = match pair.split_once('=') {
                Some(kv) => kv,
                None => continue,
            };
            match key {
                "rest" => {
                    config.rest_base = value.trim_end_matches('/').to_string();
                    // Absolute bases talk to a real API host directly.
                    if value.contains("://") {
                        config.rest_transform = None;
                    }
                }
                "port" => {
                    if let Ok(port) = value.parse::<u16>() {
                        config.rest_transform = Some(port);
                    }
                }
                "gateway" => config.gateway_override = Some(value.to_string()),
                "intents" => {
                    if let Ok(mask) = value.parse::<u32>() {
                        config.intents = mask;
                    }
                }
                _ => {}
            }
        }
        config
    }

    /// Default gateway: same-origin gateway pipe, matching the shim's rewrite
    /// of `wss://<host>/gateway?v=9&encoding=json`.
    pub fn gateway_url(&self) -> String {
        if let Some(url) = self.gateway_override.clone() {
            return url;
        }
        let https = dom::window().location().protocol().unwrap_or_default() == "https:";
        let scheme = if https { "wss" } else { "ws" };
        let host = dom::window().location().host().unwrap_or_default();
        format!("{scheme}://{host}/?XTransformPort=3032&v=9&encoding=json")
    }
}
