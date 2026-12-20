//! Discord gateway protocol state machine — pure logic, no I/O.
//!
//! Feed frames in via [`Gateway::on_frame`], execute the returned
//! [`Incoming`] items (send frames, arm timers), and hand [`Incoming::Dispatch`]
//! payloads to the [`crate::store::Store`]. Keeping the state machine pure
//! makes the protocol behavior auditable in one place.

use crate::error::{Error, Result};
use crate::models::User;
use serde::Deserialize;
use serde_json::{json, Value};

/// Non-privileged intent set: guilds, guild messages, DMs. Safe for every bot
/// account regardless of which privileged intents it has enabled.
pub const DEFAULT_INTENTS: u32 = (1 << 0) | (1 << 9) | (1 << 12);

/// Gateway opcodes (v9 numbering).
pub mod op {
    pub const DISPATCH: u64 = 0;
    pub const HEARTBEAT: u64 = 1;
    pub const IDENTIFY: u64 = 2;
    pub const RESUME: u64 = 6;
    pub const RECONNECT: u64 = 7;
    pub const INVALID_SESSION: u64 = 9;
    pub const HELLO: u64 = 10;
    pub const HEARTBEAT_ACK: u64 = 11;
}

/// Login-derived gateway metadata stamped onto the IDENTIFY frame, mirroring
/// the web shim (dbc-web.js): the gateway pipe consumes these fields without
/// any outbound request of its own. All fields are optional — plain Discord
/// logins carry none of them.
#[derive(Debug, Clone, Default)]
pub struct IdentifyMetadata {
    /// "bot" or "user", from the login response.
    pub kind: Option<String>,
    /// Intent mask computed from the application's enabled privileged intents.
    pub intents: Option<u32>,
    /// Application (bot) user id.
    pub bot_id: Option<String>,
    /// Shard count for the account's guild count.
    pub shards: Option<u32>,
}

impl IdentifyMetadata {
    /// Whether any metadata was provided by the login endpoint.
    pub fn is_present(&self) -> bool {
        self.kind.is_some() || self.intents.is_some()
    }
}

/// READY payload fields the client consumes.
#[derive(Debug, Deserialize)]
#[serde(default)]
pub struct Ready {
    pub v: u8,
    pub user: User,
    pub session_id: String,
    pub resume_gateway_url: Option<String>,
}

impl Default for Ready {
    fn default() -> Self {
        Self {
            v: 9,
            user: User::default(),
            session_id: String::new(),
            resume_gateway_url: None,
        }
    }
}

/// Outbound actions derived from inbound frames.
#[derive(Debug, Clone, PartialEq)]
pub enum Action {
    /// op10 HELLO: (re)start the heartbeat timer, then identify or resume.
    Hello { heartbeat_ms: u64 },
    /// Send op2 (fresh session).
    Identify,
    /// Send op6 (resume the surviving session after a reconnect).
    Resume,
    /// Send op1 with the current sequence.
    Heartbeat,
    /// op7: transport-level reconnect requested.
    Reconnect,
    /// op9 with d=false: session unusable — reconnect and identify fresh.
    Invalidate,
}

/// Everything one inbound frame produces.
#[derive(Debug)]
pub enum Incoming {
    Control(Action),
    Dispatch { event: String, data: Value },
}

#[derive(Debug)]
pub struct Gateway {
    token: String,
    intents: u32,
    metadata: IdentifyMetadata,
    seq: Option<u64>,
    session_id: Option<String>,
    heartbeat_ms: u64,
    /// Set when a heartbeat has been sent and its op11 ack is still missing.
    awaiting_ack: bool,
}

impl Gateway {
    pub fn new(token: impl Into<String>) -> Self {
        Self {
            token: token.into(),
            intents: DEFAULT_INTENTS,
            metadata: IdentifyMetadata::default(),
            seq: None,
            session_id: None,
            heartbeat_ms: 41_250,
            awaiting_ack: false,
        }
    }

    /// Override the identify intent mask (see `DEFAULT_INTENTS`).
    pub fn with_intents(mut self, intents: u32) -> Self {
        self.intents = intents;
        self
    }

    /// Attach login-derived metadata stamped onto IDENTIFY.
    pub fn with_metadata(mut self, metadata: IdentifyMetadata) -> Self {
        self.metadata = metadata;
        self
    }

    pub fn intents(&self) -> u32 {
        self.intents
    }

    pub fn session_id(&self) -> Option<&str> {
        self.session_id.as_deref()
    }

    pub fn seq(&self) -> Option<u64> {
        self.seq
    }

    /// A dropped transport can resume if a session survived with a sequence.
    pub fn resumable(&self) -> bool {
        self.session_id.is_some() && self.seq.is_some()
    }

    /// Drop the session entirely (invalid token / unresumable close).
    pub fn invalidate(&mut self) {
        self.session_id = None;
        self.seq = None;
        self.awaiting_ack = false;
    }

    pub fn awaiting_ack(&self) -> bool {
        self.awaiting_ack
    }

    pub fn mark_heartbeat_sent(&mut self) {
        self.awaiting_ack = true;
    }

    /// Consume one gateway frame; returns what to do about it.
    pub fn on_frame(&mut self, frame: &Value) -> Result<Vec<Incoming>> {
        let op = frame
            .get("op")
            .and_then(Value::as_u64)
            .ok_or_else(|| Error::Gateway("frame without an op code".to_string()))?;
        // Every server frame carries the sequence; remember the latest.
        if let Some(s) = frame.get("s").and_then(Value::as_u64) {
            self.seq = Some(s);
        }
        Ok(match op {
            op::HELLO => {
                let heartbeat_ms = frame
                    .pointer("/d/heartbeat_interval")
                    .and_then(Value::as_u64)
                    .unwrap_or(41_250);
                self.heartbeat_ms = heartbeat_ms;
                self.awaiting_ack = false;
                let resume = self.resumable();
                vec![
                    Incoming::Control(Action::Hello { heartbeat_ms }),
                    Incoming::Control(if resume {
                        Action::Resume
                    } else {
                        Action::Identify
                    }),
                ]
            }
            op::HEARTBEAT_ACK => {
                self.awaiting_ack = false;
                Vec::new()
            }
            op::HEARTBEAT => vec![Incoming::Control(Action::Heartbeat)],
            op::INVALID_SESSION => {
                if frame.get("d").and_then(Value::as_bool).unwrap_or(false) && self.resumable() {
                    vec![Incoming::Control(Action::Resume)]
                } else {
                    self.invalidate();
                    vec![Incoming::Control(Action::Invalidate)]
                }
            }
            op::RECONNECT => vec![Incoming::Control(Action::Reconnect)],
            op::DISPATCH => {
                let event = frame
                    .get("t")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string();
                if event == "READY" {
                    // Own the session id before the shell sees the dispatch.
                    if let Some(id) = frame.pointer("/d/session_id").and_then(Value::as_str) {
                        self.session_id = Some(id.to_string());
                    }
                }
                vec![Incoming::Dispatch {
                    event,
                    data: frame.get("d").cloned().unwrap_or(Value::Null),
                }]
            }
            // Outbound-only opcodes echoed back, or protocol extensions this
            // client does not implement (voice, presence sharing, op>11).
            _ => Vec::new(),
        })
    }

    /// op2 IDENTIFY with client properties plus the login-derived metadata.
    pub fn identify_frame(&self) -> Value {
        let mut d = json!({
            "token": self.token,
            "intents": self.intents,
            "properties": {
                "os": "web",
                "browser": "chudcord",
                "device": "chudcord",
            },
        });
        if self.metadata.is_present() {
            let fields = d.as_object_mut().expect("identify d is an object");
            if let Some(kind) = &self.metadata.kind {
                fields.insert("dbc_kind".to_string(), json!(kind));
            }
            if let Some(intents) = self.metadata.intents {
                fields.insert("dbc_intents".to_string(), json!(intents));
            }
            if let Some(bot_id) = &self.metadata.bot_id {
                fields.insert("dbc_bot_id".to_string(), json!(bot_id));
            }
            if let Some(shards) = self.metadata.shards {
                fields.insert("dbc_shards".to_string(), json!(shards));
            }
        }
        json!({ "op": op::IDENTIFY, "d": d })
    }

    /// op6 RESUME with the stored session id and sequence.
    pub fn resume_frame(&self) -> Value {
        json!({
            "op": op::RESUME,
            "d": {
                "token": self.token,
                "session_id": self.session_id.clone().unwrap_or_default(),
                "seq": self.seq,
            },
        })
    }

    /// op1 HEARTBEAT carrying the current sequence (null before the first).
    pub fn heartbeat_frame(&self) -> Value {
        json!({ "op": op::HEARTBEAT, "d": self.seq })
    }
}
