//! Client-side state: guilds, channels, messages and ephemera. Everything
//! the UI renders comes from this store.

use std::collections::HashMap;

use crate::model::{Channel, Guild, Member, Message, User};

/// Which part of the app is currently open.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub enum View {
    /// The direct-messages home (sidebar lists DM channels).
    #[default]
    DirectMessages,
    /// A specific guild whose id is carried here.
    Guild(String),
}

/// A typing indicator entry.
#[derive(Debug, Clone)]
pub struct Typing {
    pub name: String,
    pub until_ms: f64,
}

/// Everything the UI renders from.
#[derive(Debug, Default)]
pub struct State {
    pub me: Option<User>,
    pub guilds: Vec<Guild>,
    pub channels: HashMap<String, Vec<Channel>>,
    pub dm_channels: Vec<Channel>,
    pub view: View,
    pub active_channel: Option<String>,
    pub messages: HashMap<String, Vec<Message>>,
    pub has_more: HashMap<String, bool>,
    pub members: HashMap<String, Vec<Member>>,
    pub typing: HashMap<String, HashMap<String, Typing>>,
    /// Cached user ids → display names for mention/typing resolution.
    pub user_names: HashMap<String, String>,
}

impl State {
    /// Looks up a guild by id.
    pub fn guild(&self, id: &str) -> Option<&Guild> {
        self.guilds.iter().find(|guild| guild.id == id)
    }

    /// Mutable lookup of a guild by id.
    pub fn guild_mut(&mut self, id: &str) -> Option<&mut Guild> {
        self.guilds.iter_mut().find(|guild| guild.id == id)
    }

    /// All channels known for a guild (may be empty until fetched).
    pub fn channels_for(&self, guild_id: &str) -> &[Channel] {
        self.channels
            .get(guild_id)
            .map(Vec::as_slice)
            .unwrap_or(&[])
    }

    /// Textual channels of a guild, sorted by position then name.
    pub fn text_channels_for(&self, guild_id: &str) -> Vec<&Channel> {
        let mut list: Vec<&Channel> = self
            .channels_for(guild_id)
            .iter()
            .filter(|channel| channel.is_textual())
            .collect();
        list.sort_by(|a, b| {
            a.position
                .cmp(&b.position)
                .then_with(|| a.label().cmp(&b.label()))
        });
        list
    }

    /// Looks up a channel by id across guilds and DMs.
    pub fn channel(&self, id: &str) -> Option<&Channel> {
        for channels in self.channels.values() {
            if let Some(channel) = channels.iter().find(|channel| channel.id == id) {
                return Some(channel);
            }
        }
        self.dm_channels.iter().find(|channel| channel.id == id)
    }

    /// Inserts or replaces a message, keeping the bucket id-ordered
    /// (snowflake ids sort chronologically).
    pub fn upsert_message(&mut self, message: Message) {
        self.user_names.insert(
            message.author.id.clone(),
            message.author.display_name().to_string(),
        );
        for mention in &message.mentions {
            self.user_names
                .insert(mention.id.clone(), mention.display_name().to_string());
        }
        let bucket = self.messages.entry(message.channel_id.clone()).or_default();
        match bucket.iter().position(|m| m.id == message.id) {
            Some(index) => bucket[index] = message,
            None => bucket.push(message),
        }
        bucket.sort_by(|a, b| a.id.cmp(&b.id));
    }

    /// Removes a message from its bucket.
    pub fn remove_message(&mut self, channel_id: &str, message_id: &str) {
        if let Some(bucket) = self.messages.get_mut(channel_id) {
            bucket.retain(|message| message.id != message_id);
        }
    }

    /// Resolves a user id to a display name via cache, members and DMs.
    pub fn user_name(&self, user_id: &str) -> Option<String> {
        if let Some(name) = self.user_names.get(user_id) {
            return Some(name.clone());
        }
        for members in self.members.values() {
            if let Some(member) = members
                .iter()
                .find(|member| member.user.as_ref().map(|u| u.id.as_str()) == Some(user_id))
            {
                if member.user.is_some() {
                    return Some(member.display_name());
                }
            }
        }
        for channel in &self.dm_channels {
            if let Some(user) = channel.recipients.iter().find(|user| user.id == user_id) {
                return Some(user.display_name().to_string());
            }
        }
        None
    }

    /// Records a typing event that expires after ~8 seconds.
    pub fn set_typing(&mut self, channel_id: &str, user_id: &str, name: String) {
        let entry = self.typing.entry(channel_id.to_string()).or_default();
        entry.insert(
            user_id.to_string(),
            Typing {
                name,
                until_ms: js_sys::Date::now() + 8_000.0,
            },
        );
    }

    /// Drops expired typing entries.
    pub fn prune_typing(&mut self) {
        let now = js_sys::Date::now();
        for bucket in self.typing.values_mut() {
            bucket.retain(|_, entry| entry.until_ms > now);
        }
    }

    /// Typing names for a channel, oldest insertion first.
    pub fn typing_names(&self, channel_id: &str) -> Vec<String> {
        self.typing
            .get(channel_id)
            .map(|bucket| bucket.values().map(|entry| entry.name.clone()).collect())
            .unwrap_or_default()
    }

    /// One-line summary used by the debug export.
    pub fn summary(&self) -> String {
        let messages: usize = self.messages.values().map(Vec::len).sum();
        format!(
            "guilds={} channels={} dms={} messages={} active={:?}",
            self.guilds.len(),
            self.channels.values().map(Vec::len).sum::<usize>(),
            self.dm_channels.len(),
            messages,
            self.active_channel,
        )
    }
}
