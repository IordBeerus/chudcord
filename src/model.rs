//! Serde models for the subset of the Discord REST/gateway surface that
//! Chudcord implements. Fields the client does not need are simply absent —
//! every struct is tolerant of missing data via `#[serde(default)]`.

use serde::Deserialize;

/// A Discord user.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct User {
    pub id: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub global_name: Option<String>,
    #[serde(default)]
    pub discriminator: Option<String>,
    #[serde(default)]
    pub avatar: Option<String>,
    #[serde(default)]
    pub bot: bool,
}

impl User {
    /// The name to render in the UI (display name with username fallback).
    pub fn display_name(&self) -> &str {
        self.global_name
            .as_deref()
            .filter(|s| !s.is_empty())
            .unwrap_or(&self.username)
    }
}

/// A guild (server).
#[derive(Debug, Clone, Default, Deserialize)]
pub struct Guild {
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub unavailable: bool,
}

/// Channel kinds Chudcord understands.
pub mod channel_kind {
    /// Standard text channel.
    pub const TEXT: u8 = 0;
    /// Direct message channel.
    pub const DM: u8 = 1;
    /// Voice channel (text chat inside it is not supported).
    pub const VOICE: u8 = 2;
    /// Group direct message.
    pub const GROUP_DM: u8 = 3;
    /// Channel category.
    pub const CATEGORY: u8 = 4;
    /// Server announcement channel.
    pub const ANNOUNCEMENT: u8 = 5;
}

/// A channel.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct Channel {
    pub id: String,
    #[serde(rename = "type", default)]
    pub kind: u8,
    #[serde(default)]
    pub guild_id: Option<String>,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub topic: Option<String>,
    #[serde(default)]
    pub position: i64,
    #[serde(default)]
    pub recipients: Vec<User>,
}

impl Channel {
    /// Whether the channel can carry text messages Chudcord can display.
    pub fn is_textual(&self) -> bool {
        matches!(
            self.kind,
            channel_kind::TEXT
                | channel_kind::DM
                | channel_kind::GROUP_DM
                | channel_kind::ANNOUNCEMENT
        )
    }

    /// Label used in the sidebar and the chat header.
    pub fn label(&self) -> String {
        if let Some(name) = &self.name {
            return name.clone();
        }
        if self.recipients.len() == 1 {
            return self.recipients[0].display_name().to_string();
        }
        if self.recipients.is_empty() {
            return "Unnamed".to_string();
        }
        let names: Vec<&str> = self
            .recipients
            .iter()
            .take(3)
            .map(|user| user.display_name())
            .collect();
        names.join(", ")
    }
}

/// A message attachment.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct Attachment {
    pub id: String,
    #[serde(default)]
    pub filename: String,
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub content_type: Option<String>,
    #[serde(default)]
    pub width: Option<u32>,
    #[serde(default)]
    pub height: Option<u32>,
}

impl Attachment {
    /// Whether the attachment can be shown as an inline image.
    pub fn is_image(&self) -> bool {
        self.content_type
            .as_deref()
            .map(|kind| kind.starts_with("image/"))
            .unwrap_or(false)
            || (self.width.is_some() && self.height.is_some() && !self.url.is_empty())
    }
}

/// A single embed field.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct EmbedField {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub value: String,
}

/// Footer of a rich embed.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct EmbedFooter {
    #[serde(default)]
    pub text: String,
}

/// Author block of a rich embed.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct EmbedAuthor {
    #[serde(default)]
    pub name: String,
}

/// Image of a rich embed.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct EmbedImage {
    #[serde(default)]
    pub url: String,
}

/// A rich embed attached to a message.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct Embed {
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub url: Option<String>,
    #[serde(default)]
    pub color: Option<u32>,
    #[serde(default)]
    pub footer: Option<EmbedFooter>,
    #[serde(default)]
    pub author: Option<EmbedAuthor>,
    #[serde(default)]
    pub image: Option<EmbedImage>,
    #[serde(default)]
    pub fields: Vec<EmbedField>,
}

/// A chat message.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct Message {
    pub id: String,
    #[serde(default)]
    pub channel_id: String,
    #[serde(default)]
    pub author: User,
    #[serde(default)]
    pub content: String,
    #[serde(default)]
    pub timestamp: String,
    #[serde(default)]
    pub edited_timestamp: Option<String>,
    #[serde(default)]
    pub mentions: Vec<User>,
    #[serde(default)]
    pub attachments: Vec<Attachment>,
    #[serde(default)]
    pub embeds: Vec<Embed>,
    #[serde(rename = "type", default)]
    pub kind: i64,
}

/// A guild member as returned by `GET /guilds/:id/members`.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct Member {
    #[serde(default)]
    pub user: Option<User>,
    #[serde(default)]
    pub nick: Option<String>,
}

impl Member {
    /// Name to render for this member.
    pub fn display_name(&self) -> String {
        match &self.user {
            Some(user) => self
                .nick
                .clone()
                .filter(|n| !n.is_empty())
                .unwrap_or_else(|| user.display_name().to_string()),
            None => "Unknown".to_string(),
        }
    }
}
