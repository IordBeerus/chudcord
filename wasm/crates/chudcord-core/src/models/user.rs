//! User objects: the self account, message authors, DM partners.

use crate::Snowflake;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct User {
    pub id: Snowflake,
    pub username: String,
    pub discriminator: String,
    pub global_name: Option<String>,
    pub bot: bool,
    pub avatar: Option<String>,
}

impl User {
    /// Best display name: global name, else username.
    pub fn display_name(&self) -> &str {
        match self.global_name.as_deref() {
            Some(g) if !g.trim().is_empty() => g,
            _ => &self.username,
        }
    }

    /// Up to two uppercase initials for the rendered avatar fallback.
    pub fn initials(&self) -> String {
        initials_of(self.display_name())
    }
}

/// Two-letter initials of `name` for avatar fallbacks.
pub fn initials_of(name: &str) -> String {
    let chars: Vec<char> = name.chars().filter(|c| !c.is_whitespace()).collect();
    match chars.len() {
        0 => "?".to_string(),
        1 => chars[0].to_uppercase().collect(),
        _ => format!("{}{}", chars[0], chars[1]).to_uppercase(),
    }
}
