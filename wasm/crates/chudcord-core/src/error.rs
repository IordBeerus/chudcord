//! Error type shared across the core.

use std::fmt;

#[derive(Debug)]
pub enum Error {
    /// Transport failure (fetch rejected, WebSocket dropped, ...).
    Network(String),
    /// HTTP response outside 2xx.
    Status { code: u16, body: String },
    /// JSON encode/decode failure.
    Json(String),
    /// Gateway protocol violation or unexpected frame.
    Gateway(String),
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Error::Network(m) => write!(f, "network error: {m}"),
            Error::Status { code, body } => write!(f, "HTTP {code}: {body}"),
            Error::Json(m) => write!(f, "json error: {m}"),
            Error::Gateway(m) => write!(f, "gateway error: {m}"),
        }
    }
}

impl std::error::Error for Error {}

impl From<serde_json::Error> for Error {
    fn from(e: serde_json::Error) -> Self {
        Error::Json(e.to_string())
    }
}

pub type Result<T> = std::result::Result<T, Error>;
