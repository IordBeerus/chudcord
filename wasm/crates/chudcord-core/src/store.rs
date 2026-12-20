//! Client-side state: the reduction of READY/dispatch events plus REST fills.
//!
//! The UI renders straight from this snapshot; nothing else is kept. Unknown
//! dispatch events are ignored — the client only reduces what it renders.

use crate::models::{Channel, Guild, Message, User};
use crate::snowflake::Snowflake;
use serde_json::Value;
use std::collections::BTreeMap;

/// What changed, so the UI re-renders the narrowest slice possible.
#[derive(Debug, Clone, PartialEq)]
pub enum Change {
    Nothing,
    Identity,
    Guilds,
    Channels,
    Messages(Snowflake),
}

#[derive(Debug, Default)]
pub struct Store {
    pub me: Option<User>,
    pub guilds: BTreeMap<Snowflake, Guild>,
    pub channels: BTreeMap<Snowflake, Channel>,
    /// channel id -> (message id -> message)
    pub messages: BTreeMap<Snowflake, BTreeMap<Snowflake, Message>>,
}

impl Store {
    /// Apply one gateway DISPATCH event.
    pub fn apply_dispatch(&mut self, event: &str, data: &Value) -> Change {
        match event {
            "READY" => self.apply_ready(data),
            "GUILD_CREATE" | "GUILD_UPDATE" => self.apply_guild(data),
            "GUILD_DELETE" => self.apply_guild_delete(data),
            "CHANNEL_CREATE" | "CHANNEL_UPDATE" => self.apply_channel(data),
            "CHANNEL_DELETE" => self.apply_channel_delete(data),
            "MESSAGE_CREATE" => self.apply_message_create(data),
            "MESSAGE_UPDATE" => self.apply_message_update(data),
            "MESSAGE_DELETE" => self.apply_message_delete(data),
            _ => Change::Nothing,
        }
    }

    fn apply_ready(&mut self, data: &Value) -> Change {
        if let Some(user) = data.get("user").filter(|u| u.is_object()) {
            if let Ok(me) = serde_json::from_value::<User>(user.clone()) {
                self.me = Some(me);
            }
        }
        // Guild placeholders; the real guilds arrive as GUILD_CREATE dispatches.
        if let Some(list) = data.get("guilds").and_then(Value::as_array) {
            for guild in list {
                if let Ok(g) = serde_json::from_value::<Guild>(guild.clone()) {
                    self.guilds.insert(g.id, g);
                }
            }
        }
        // Private channels (DMs) ship in READY for user-shaped sessions.
        if let Some(list) = data.get("private_channels").and_then(Value::as_array) {
            for channel in list {
                self.put_channel_value(channel);
            }
        }
        Change::Identity
    }

    fn apply_guild(&mut self, data: &Value) -> Change {
        let Ok(guild) = serde_json::from_value::<Guild>(data.clone()) else {
            return Change::Nothing;
        };
        if guild.id.as_u64() == 0 {
            return Change::Nothing;
        }
        if let Some(channels) = data.get("channels").and_then(Value::as_array) {
            for channel in channels {
                self.put_channel_value(channel);
            }
        }
        self.guilds.insert(guild.id, guild);
        Change::Guilds
    }

    fn apply_guild_delete(&mut self, data: &Value) -> Change {
        let Some(id) = parse_id(data) else {
            return Change::Nothing;
        };
        self.guilds.remove(&id);
        self.channels.retain(|_, c| c.guild_id != Some(id));
        Change::Guilds
    }

    fn apply_channel(&mut self, data: &Value) -> Change {
        if self.put_channel_value(data) {
            Change::Channels
        } else {
            Change::Nothing
        }
    }

    fn apply_channel_delete(&mut self, data: &Value) -> Change {
        let Some(id) = parse_id(data) else {
            return Change::Nothing;
        };
        if self.channels.remove(&id).is_some() {
            self.messages.remove(&id);
        }
        Change::Channels
    }

    fn apply_message_create(&mut self, data: &Value) -> Change {
        let Ok(message) = serde_json::from_value::<Message>(data.clone()) else {
            return Change::Nothing;
        };
        if message.id.as_u64() == 0 || message.channel_id.as_u64() == 0 {
            return Change::Nothing;
        }
        self.put_message(message)
    }

    fn apply_message_update(&mut self, data: &Value) -> Change {
        let Ok(message) = serde_json::from_value::<Message>(data.clone()) else {
            return Change::Nothing;
        };
        if message.id.as_u64() == 0 || message.channel_id.as_u64() == 0 {
            return Change::Nothing;
        }
        self.put_message(message)
    }

    fn apply_message_delete(&mut self, data: &Value) -> Change {
        let (Some(id), Some(channel_id)) = (
            data.get("id").and_then(|v| parse_value_id(v)),
            data.get("channel_id").and_then(|v| parse_value_id(v)),
        ) else {
            return Change::Nothing;
        };
        if let Some(bucket) = self.messages.get_mut(&channel_id) {
            bucket.remove(&id);
        }
        Change::Messages(channel_id)
    }

    /// Insert (or replace) one channel object; returns true if accepted.
    fn put_channel_value(&mut self, data: &Value) -> bool {
        let Ok(channel) = serde_json::from_value::<Channel>(data.clone()) else {
            return false;
        };
        if channel.id.as_u64() == 0 || !channel.is_text_like() {
            return false;
        }
        self.channels.insert(channel.id, channel);
        true
    }

    /// Insert (or replace) one message; idempotent against the WS echo when
    /// the optimistic REST response landed first.
    pub fn put_message(&mut self, message: Message) -> Change {
        let channel = message.channel_id;
        let id = message.id;
        self.messages
            .entry(channel)
            .or_default()
            .insert(id, message);
        Change::Messages(channel)
    }

    /// REST fill for a freshly opened channel (the API returns newest-first;
    /// stored ascending by id for rendering).
    pub fn replace_messages(&mut self, channel: Snowflake, mut incoming: Vec<Message>) -> Change {
        let bucket = self.messages.entry(channel).or_default();
        bucket.clear();
        incoming.sort_by_key(|m| m.id);
        for message in incoming {
            bucket.insert(message.id, message);
        }
        Change::Messages(channel)
    }

    /// Guilds in id order (≈ creation order).
    pub fn guild_list(&self) -> Vec<Guild> {
        self.guilds.values().cloned().collect()
    }

    /// Text-like channels of one guild, sidebar order.
    pub fn text_channels(&self, guild: Snowflake) -> Vec<Channel> {
        let mut list: Vec<Channel> = self
            .channels
            .values()
            .filter(|c| c.guild_id == Some(guild) && c.is_text_like())
            .cloned()
            .collect();
        list.sort_by_key(|c| (c.position, c.id));
        list
    }

    /// DM channels, most recent activity first.
    pub fn dm_list(&self) -> Vec<Channel> {
        let mut list: Vec<Channel> = self
            .channels
            .values()
            .filter(|c| c.is_dm())
            .cloned()
            .collect();
        list.sort_by_key(|c| std::cmp::Reverse(c.last_message_id.unwrap_or_default()));
        list
    }

    /// Messages of one channel, ascending by id (render order).
    pub fn messages_of(&self, channel: Snowflake) -> Vec<Message> {
        match self.messages.get(&channel) {
            Some(bucket) => bucket.values().cloned().collect(),
            None => Vec::new(),
        }
    }
}

/// Extract the id field of a dispatch payload (string or number).
fn parse_id(data: &Value) -> Option<Snowflake> {
    parse_value_id(data.get("id")?)
}

fn parse_value_id(value: &Value) -> Option<Snowflake> {
    match value {
        Value::String(s) => s.parse::<u64>().ok().map(Snowflake),
        Value::Number(n) => n.as_u64().map(Snowflake),
        _ => None,
    }
}
