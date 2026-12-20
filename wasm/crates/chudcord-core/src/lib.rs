//! chudcord-core — the platform-agnostic Discord client core.
//!
//! Everything that makes the client a client lives here as pure, auditable
//! Rust: API models, the REST layer (transport-agnostic), the gateway opcode
//! state machine, and the client-side event store. I/O is injected: the
//! browser shell (the chudcord-wasm crate) provides fetch + WebSocket, and
//! the same core can drive a native client unchanged.

pub mod error;
pub mod gateway;
pub mod models;
pub mod rest;
pub mod snowflake;
pub mod store;

pub use error::{Error, Result};
pub use snowflake::Snowflake;
