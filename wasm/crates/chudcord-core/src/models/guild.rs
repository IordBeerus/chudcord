//! Guild (server) objects.

use crate::Snowflake;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Guild {
    pub id: Snowflake,
    pub name: String,
    pub icon: Option<String>,
    pub unavailable: bool,
}

/// READY `guilds` entries; resolved by the GUILD_CREATE dispatches that
/// follow. Kept as a distinct type so READY can't silently replace live
/// guild state with placeholders.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct UnavailableGuild {
    pub id: Snowflake,
    pub unavailable: bool,
}

impl From<UnavailableGuild> for Guild {
    fn from(g: UnavailableGuild) -> Self {
        Guild {
            id: g.id,
            name: String::new(),
            icon: None,
            unavailable: true,
        }
    }
}
