//! Serde models for the Discord API payloads the client consumes.
//!
//! Unknown fields are ignored everywhere (the API surface is far larger than
//! a chat client needs) and every field defaults, so payloads never fail to
//! parse just because Discord added a key.

mod channel;
mod guild;
mod message;
mod user;

pub use channel::{kinds, Channel};
pub use guild::{Guild, UnavailableGuild};
pub use message::{time_of_day, Attachment, Embed, Message};
pub use user::{initials_of, User};
