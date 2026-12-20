//! Typed REST layer over the Discord v9 API.
//!
//! HTTP itself is injected via [`Transport`], so this behaves identically in
//! the browser (fetch bridge) and natively (any HTTP client). Only the
//! endpoints a chat client actually uses are modeled.

use crate::error::{Error, Result};
use crate::models::{Channel, Message, User};
use crate::Snowflake;
use core::future::Future;
use core::pin::Pin;
use serde::Deserialize;

pub type BoxFuture<T> = Pin<Box<dyn Future<Output = T> + 'static>>;

/// A single HTTP exchange the host runtime must perform.
#[derive(Debug)]
pub struct HttpRequest {
    pub method: &'static str,
    /// Path with the API prefix applied (e.g. `/api/v9/users/@me`).
    pub path: String,
    pub body: Option<String>,
    /// `Authorization` header value when a token is set on the API client.
    pub auth: Option<String>,
}

#[derive(Debug)]
pub struct HttpResponse {
    pub status: u16,
    pub body: String,
}

/// Host-provided async HTTP transport.
pub trait Transport {
    fn send(&self, request: HttpRequest) -> BoxFuture<Result<HttpResponse>>;
}

/// POST /auth/login response. `token` is the session token; the `dbc_*`
/// fields mirror the web shim's login metadata (consumed by the gateway
/// pipe's IDENTIFY handling) and are absent against plain Discord.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct LoginResponse {
    pub token: Option<String>,
    pub user_id: Option<String>,
    pub mfa: Option<bool>,
    pub dbc_kind: Option<String>,
    pub dbc_intents: Option<u32>,
    pub dbc_bot_id: Option<String>,
    pub dbc_shards: Option<u32>,
}

/// REST client generic over the transport.
#[derive(Clone)]
pub struct DiscordApi<T: Transport> {
    transport: T,
    base_path: String,
    token: Option<String>,
}

impl<T: Transport> DiscordApi<T> {
    /// Client against the default `/api/v9` prefix.
    pub fn new(transport: T) -> Self {
        Self {
            transport,
            base_path: "/api/v9".to_string(),
            token: None,
        }
    }

    /// Override the API prefix (e.g. `https://discord.com/api/v9`).
    pub fn with_base_path(mut self, base: impl Into<String>) -> Self {
        self.base_path = base.into();
        self
    }

    /// Token used for the `Authorization` header on every request.
    pub fn with_token(mut self, token: impl Into<String>) -> Self {
        self.token = Some(token.into());
        self
    }

    async fn call(&self, method: &'static str, path: &str, body: Option<String>) -> Result<String> {
        let response = self
            .transport
            .send(HttpRequest {
                method,
                path: format!("{}{}", self.base_path, path),
                body,
                auth: self.token.clone(),
            })
            .await?;
        if (200..300).contains(&response.status) {
            Ok(response.body)
        } else {
            Err(Error::Status {
                code: response.status,
                body: response.body,
            })
        }
    }

    /// GET /users/@me — token validation and identity.
    pub async fn current_user(&self) -> Result<User> {
        Ok(serde_json::from_str(
            &self.call("GET", "/users/@me", None).await?,
        )?)
    }

    /// POST /auth/login — the desktop-client compatible credential check: a
    /// bot token in the password field (email empty) is validated with the
    /// `Bot ` prefix by the server; anything else is forwarded to Discord's
    /// real login (email + password, MFA, captcha). The returned session
    /// carries the effective token plus gateway metadata when provided.
    pub async fn login(&self, email: &str, password: &str) -> Result<LoginResponse> {
        let body = serde_json::json!({ "email": email, "password": password }).to_string();
        Ok(serde_json::from_str(
            &self.call("POST", "/auth/login", Some(body)).await?,
        )?)
    }

    /// GET /guilds/{guild}/channels
    pub async fn guild_channels(&self, guild: Snowflake) -> Result<Vec<Channel>> {
        Ok(serde_json::from_str(
            &self
                .call("GET", &format!("/guilds/{guild}/channels"), None)
                .await?,
        )?)
    }

    /// GET /users/@me/channels — the DM channel list.
    pub async fn direct_channels(&self) -> Result<Vec<Channel>> {
        Ok(serde_json::from_str(
            &self.call("GET", "/users/@me/channels", None).await?,
        )?)
    }

    /// GET /channels/{channel}/messages?limit={limit} — newest first per API.
    pub async fn messages(&self, channel: Snowflake, limit: u32) -> Result<Vec<Message>> {
        Ok(serde_json::from_str(
            &self
                .call(
                    "GET",
                    &format!("/channels/{channel}/messages?limit={limit}"),
                    None,
                )
                .await?,
        )?)
    }

    /// POST /channels/{channel}/messages
    pub async fn send_message(&self, channel: Snowflake, content: &str) -> Result<Message> {
        let body = serde_json::json!({ "content": content }).to_string();
        Ok(serde_json::from_str(
            &self
                .call("POST", &format!("/channels/{channel}/messages"), Some(body))
                .await?,
        )?)
    }
}
