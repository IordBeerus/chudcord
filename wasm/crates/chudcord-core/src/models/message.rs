//! Messages, attachments and embeds.

use crate::models::User;
use crate::Snowflake;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Message {
    pub id: Snowflake,
    pub channel_id: Snowflake,
    pub author: User,
    pub content: String,
    pub timestamp: String,
    pub edited_timestamp: Option<String>,
    #[serde(rename = "type")]
    pub kind: u8,
    pub mention_everyone: bool,
    pub mentions: Vec<User>,
    pub attachments: Vec<Attachment>,
    pub embeds: Vec<Embed>,
}

impl Message {
    /// "2026-01-02T13:45:07.000000+00:00" -> "13:45" (UTC clock time).
    pub fn short_time(&self) -> String {
        time_of_day(&self.timestamp).unwrap_or_default()
    }

    /// Placeholder line for content-less messages carrying attachments or
    /// embeds, so they still render as something.
    pub fn fallback_content(&self) -> Option<String> {
        if !self.content.trim().is_empty() {
            return None;
        }
        if let Some(attachment) = self.attachments.first() {
            return Some(format!("attachment: {}", attachment.filename));
        }
        let title = self.embeds.first().and_then(|e| e.title.clone());
        Some(match title {
            Some(t) => format!("embed: {t}"),
            None => "embed".to_string(),
        })
    }
}

/// Attachment metadata (rendered as a plain placeholder line for now).
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Attachment {
    pub id: Snowflake,
    pub filename: String,
    pub size: u64,
    pub url: String,
    pub content_type: Option<String>,
}

/// Embed metadata (title only — the client renders a compact preview).
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Embed {
    pub title: Option<String>,
    pub description: Option<String>,
    pub url: Option<String>,
    pub color: Option<u32>,
}

/// Pull "HH:MM" out of an ISO-8601 timestamp without a datetime crate.
/// Discord timestamps are UTC, so the rendered clock matches the API.
pub fn time_of_day(iso: &str) -> Option<String> {
    let start = iso.find('T')? + 1;
    let rest = iso.get(start..)?;
    let bytes = rest.as_bytes();
    if bytes.len() < 6 || bytes[2] != b':' || bytes[5] != b':' {
        return None;
    }
    Some(format!("{}:{}", &rest[0..2], &rest[3..5]))
}
