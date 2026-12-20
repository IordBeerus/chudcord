//! Channel objects: guild text channels and DMs.

use crate::models::User;
use crate::Snowflake;
use serde::{Deserialize, Serialize};

/// The channel types a text client renders.
pub mod kinds {
    pub const GUILD_TEXT: u8 = 0;
    pub const DM: u8 = 1;
    pub const GROUP_DM: u8 = 3;
    pub const GUILD_ANNOUNCEMENT: u8 = 5;
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Channel {
    pub id: Snowflake,
    #[serde(rename = "type")]
    pub kind: u8,
    pub guild_id: Option<Snowflake>,
    pub name: Option<String>,
    pub topic: Option<String>,
    pub position: i32,
    pub last_message_id: Option<Snowflake>,
    pub recipients: Vec<User>,
}

impl Channel {
    /// True for channels a text client can open and message.
    pub fn is_text_like(&self) -> bool {
        matches!(
            self.kind,
            kinds::GUILD_TEXT | kinds::DM | kinds::GROUP_DM | kinds::GUILD_ANNOUNCEMENT
        )
    }

    /// True for DM and group-DM channels (sidebar "Direct Messages" group).
    pub fn is_dm(&self) -> bool {
        matches!(self.kind, kinds::DM | kinds::GROUP_DM)
    }

    /// Sidebar label: the channel name, else the DM partner's display name.
    pub fn display_name(&self) -> String {
        if let Some(name) = self.name.as_deref().filter(|n| !n.is_empty()) {
            return name.to_string();
        }
        self.recipients
            .first()
            .map(|u| u.display_name().to_string())
            .unwrap_or_else(|| "direct-message".to_string())
    }
}
