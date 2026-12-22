//! discord-core — the Discord client core compiled to WebAssembly.
//!
//! This is the REAL WASM port of the client's protocol core (no iframes, no
//! hashing tricks): every gateway frame the client sends or receives flows
//! through this engine, which parses the payload, tracks the session state
//! machine and exposes builders + protocol math, all compiled from Rust to
//! wasm32-unknown-unknown. Zero external crates: hand-rolled JSON parser
//! (json.rs) and DEFLATE/zlib decoder (inflate.rs).
//!
//! The DOM UI stays where any web client's UI must be; everything below the
//! UI on the protocol layer runs in WebAssembly when the login screen's
//! Client/WASM toggle is set to WASM.
//!
//! ABI: raw C ABI (no wasm-bindgen). JS allocates scratch with dc_alloc,
//! copies bytes into linear memory, calls the engine, and reads results
//! from e.out via dc_out_len/dc_out_copy. Single-threaded by contract.

#![allow(static_mut_refs)]

mod inflate;
mod json;

use json::Val;
use std::alloc::{alloc, dealloc, Layout};

const MAX_INPUT: u32 = 64 << 20; // 64MB — generous READY-payload headroom
const MAX_INFLATE: usize = 32 << 20;
const MAX_EVENTS: usize = 12;

// ─── Permission bits (Discord constants) ──────────────────────────────────
const ADMINISTRATOR: u64 = 1 << 3;
const ALL_PERMS: u64 = u64::MAX;

const EPOCH_MS: u64 = 1420070400000; // Discord epoch 2015-01-01T00:00:00Z

pub struct Engine {
    // transport stats
    frames: u32,
    outbound: u32,
    bytes: u64,
    inflates: u32,
    errors: u32,
    // session state machine
    last_op: i32,
    last_seq: i32,
    hb_interval: i32,
    hello: bool,
    ready: bool,
    acks: u32,
    heartbeats_out: u32,
    reconnect_seen: bool,
    invalid_seen: bool,
    session_id: String,
    // traffic breakdown
    op_counts: [u32; 16],
    op_other: u32,
    events: Vec<(String, u32)>,
    last_event: String,
    // engine-produced output (built frames, inflate results, stats JSON)
    out: Vec<u8>,
}

impl Engine {
    fn new() -> Engine {
        Engine {
            frames: 0,
            outbound: 0,
            bytes: 0,
            inflates: 0,
            errors: 0,
            last_op: -1,
            last_seq: -1,
            hb_interval: 0,
            hello: false,
            ready: false,
            acks: 0,
            heartbeats_out: 0,
            reconnect_seen: false,
            invalid_seen: false,
            session_id: String::new(),
            op_counts: [0; 16],
            op_other: 0,
            events: Vec::new(),
            last_event: String::new(),
            out: Vec::with_capacity(1024),
        }
    }

    fn reset(&mut self) {
        *self = Engine::new();
    }

    fn bump_event(&mut self, name: &str) {
        for (k, v) in self.events.iter_mut() {
            if k == name {
                *v = v.saturating_add(1);
                return;
            }
        }
        if self.events.len() < MAX_EVENTS {
            self.events.push((name.to_string(), 1));
        }
    }
}

static mut ENG: *mut Engine = std::ptr::null_mut();

unsafe fn eng() -> &'static mut Engine {
    if ENG.is_null() {
        ENG = Box::into_raw(Box::new(Engine::new()));
    }
    &mut *ENG
}

// ─── Memory ABI ────────────────────────────────────────────────────────────
// Pointers are real pointer-typed across the ABI (i32 on wasm32, native
// usize in tests) — never truncated through u32.

#[no_mangle]
pub extern "C" fn dc_alloc(n: u32) -> *mut u8 {
    if n == 0 {
        return 16usize as *mut u8; // non-null dummy for zero-length writes
    }
    if n > MAX_INPUT {
        return std::ptr::null_mut();
    }
    unsafe {
        match Layout::from_size_align(n as usize, 16) {
            Ok(l) => alloc(l),
            Err(_) => std::ptr::null_mut(),
        }
    }
}

#[no_mangle]
pub extern "C" fn dc_free(ptr: *mut u8, n: u32) {
    if ptr.is_null() || n == 0 {
        return;
    }
    unsafe {
        if let Ok(l) = Layout::from_size_align(n as usize, 16) {
            dealloc(ptr, l);
        }
    }
}

fn bytes_in(ptr: *const u8, len: u32) -> &'static [u8] {
    unsafe { std::slice::from_raw_parts(ptr, len as usize) }
}

// ─── Gateway frame processor ───────────────────────────────────────────────
// flags: bit0 = binary (zlib gateway transport), bit1 = outbound (client→ws)
// returns a status bitmask:
//   1  payload decoded       2  sequence updated      4  hello (op10)
//   8  heartbeat ack (op11)  16 inflated              32 dispatch (op0)
//   64 parse/decode error    128 READY seen

#[no_mangle]
pub extern "C" fn dc_in(ptr: *const u8, len: u32, flags: u32) -> u32 {
    let bytes = bytes_in(ptr, len);
    let e = unsafe { eng() };
    e.frames = e.frames.wrapping_add(1);
    e.bytes = e.bytes.wrapping_add(len as u64);
    if flags & 2 != 0 {
        e.outbound = e.outbound.wrapping_add(1);
    }

    let text: String;
    let mut status: u32 = 1;
    if flags & 1 != 0 {
        match inflate::zlib_decompress(bytes, MAX_INFLATE) {
            Some(raw) => {
                e.inflates = e.inflates.wrapping_add(1);
                status |= 16;
                match String::from_utf8(raw) {
                    Ok(s) => text = s,
                    Err(_) => {
                        e.errors = e.errors.wrapping_add(1);
                        return status | 64;
                    }
                }
            }
            None => {
                // not a zlib stream — maybe uncompressed JSON bytes
                match String::from_utf8(bytes.to_vec()) {
                    Ok(s) => text = s,
                    Err(_) => {
                        e.errors = e.errors.wrapping_add(1);
                        return status | 64;
                    }
                }
            }
        }
    } else {
        match String::from_utf8(bytes.to_vec()) {
            Ok(s) => text = s,
            Err(_) => {
                e.errors = e.errors.wrapping_add(1);
                return status | 64;
            }
        }
    }

    let v = match json::parse(text.as_bytes()) {
        Some(v) => v,
        None => {
            e.errors = e.errors.wrapping_add(1);
            return status | 64;
        }
    };

    let op = v.get("op").and_then(|x| x.as_i32()).unwrap_or(-1);
    let seq = v.get("s").and_then(|x| x.as_i32()).unwrap_or(-1);
    let t = v
        .get("t")
        .and_then(|x| x.as_str())
        .unwrap_or("")
        .to_string();

    e.last_op = op;
    if op >= 0 {
        if (op as usize) < 16 {
            e.op_counts[op as usize] = e.op_counts[op as usize].saturating_add(1);
        } else {
            e.op_other = e.op_other.saturating_add(1);
        }
    }
    if op == 0 && seq >= 0 {
        e.last_seq = seq;
        status |= 2;
    }

    match op {
        0 => {
            status |= 32;
            e.last_event = t.clone();
            e.bump_event(&t);
            if t == "READY" {
                e.ready = true;
                status |= 128;
                if let Some(sid) = v.get("d").and_then(|d| d.get("session_id")).and_then(|x| x.as_str()) {
                    e.session_id = sid.chars().take(64).collect();
                }
            }
        }
        10 => {
            e.hello = true;
            status |= 4;
            if let Some(iv) = v
                .get("d")
                .and_then(|d| d.get("heartbeat_interval"))
                .and_then(|x| x.as_i32())
            {
                e.hb_interval = iv;
            }
        }
        11 => {
            e.acks = e.acks.wrapping_add(1);
            status |= 8;
        }
        7 => {
            e.reconnect_seen = true;
        }
        9 => {
            e.invalid_seen = true;
        }
        _ => {}
    }
    if flags & 2 != 0 && op == 1 {
        e.heartbeats_out = e.heartbeats_out.wrapping_add(1);
    }
    status
}

// ─── Outbound builders ─────────────────────────────────────────────────────

#[no_mangle]
pub extern "C" fn dc_build_heartbeat(seq: i32) -> u32 {
    let e = unsafe { eng() };
    e.out.clear();
    e.out.extend_from_slice(b"{\"op\":1,\"d\":");
    push_i64(&mut e.out, seq as i64);
    e.out.push(b'}');
    e.out.len() as u32
}

#[no_mangle]
pub extern "C" fn dc_build_identify(ptr: *const u8, len: u32, intents: u64) -> u32 {
    let token = String::from_utf8_lossy(bytes_in(ptr, len)).to_string();
    let e = unsafe { eng() };
    e.out.clear();
    e.out.extend_from_slice(b"{\"op\":2,\"d\":{\"token\":\"");
    json_escape(&mut e.out, &token);
    e.out.extend_from_slice(b"\",\"intents\":");
    push_u64(&mut e.out, intents);
    e.out.extend_from_slice(
        b",\"properties\":{\"os\":\"windows\",\"browser\":\"Discord Client (DBC WASM Core)\",\"device\":\"dbc-wasm-core\"},\"compress\":false}}",
    );
    e.out.len() as u32
}

// ─── Protocol math ─────────────────────────────────────────────────────────

/// Snowflake → Unix epoch milliseconds: ((id >> 22) + 1420070400000).
#[no_mangle]
pub extern "C" fn dc_snowflake_ms(ptr: *const u8, len: u32) -> f64 {
    let b = bytes_in(ptr, len);
    let mut id: u64 = 0;
    for &c in b.iter().take(20) {
        if !c.is_ascii_digit() {
            return -1.0;
        }
        id = id.wrapping_mul(10).wrapping_add((c - b'0') as u64);
    }
    ((id >> 22).saturating_add(EPOCH_MS)) as f64
}

/// Permission solver — Discord's guild-channel algorithm.
///
/// Request JSON (all bit fields as strings to stay BigInt-safe):
///   {"base":"1024","everyone":"2048","everyoneId":"111",
///    "roles":[["222","8192"]],
///    "overwrites":[["111","0","2048"],["222","8","0"]]}
/// Returns the effective permission bitmask (u64 crossing as i64), or -1
/// on a malformed request. u64 crossing: JS reads via BigInt.asUintN(64, BigInt(ret)).
#[no_mangle]
pub extern "C" fn dc_perm_compute(ptr: *const u8, len: u32) -> i64 {
    let bytes = bytes_in(ptr, len);
    let v = match json::parse(bytes) {
        Some(v) => v,
        None => return -1,
    };
    let base = v.get("base").and_then(u64_of).unwrap_or(0);
    let everyone = v.get("everyone").and_then(u64_of).unwrap_or(0);
    let everyone_id = v
        .get("everyoneId")
        .and_then(|x| x.as_str())
        .unwrap_or("")
        .to_string();

    // member's roles: id → perms
    let mut roles: Vec<(String, u64)> = Vec::new();
    if let Some(Val::Arr(arr)) = v.get("roles") {
        for r in arr.iter().take(256) {
            if let Val::Arr(pair) = r {
                if pair.len() == 2 {
                    let id = pair[0].as_str().unwrap_or("").to_string();
                    let perms = u64_of(&pair[1]).unwrap_or(0);
                    roles.push((id, perms));
                }
            }
        }
    }

    // 1. union of @everyone + every member role, on top of the base
    let mut eff = base | everyone;
    for (_, perms) in roles.iter() {
        eff |= *perms;
    }
    // 2. administrator grants everything
    if eff & ADMINISTRATOR != 0 {
        return ALL_PERMS as i64;
    }
    // 3. channel overwrites: @everyone first
    if let Some(Val::Arr(arr)) = v.get("overwrites") {
        let mut role_allow: u64 = 0;
        let mut role_deny: u64 = 0;
        for ow in arr.iter().take(256) {
            if let Val::Arr(trio) = ow {
                if trio.len() != 3 {
                    continue;
                }
                let target = trio[0].as_str().unwrap_or("");
                let allow = u64_of(&trio[1]).unwrap_or(0);
                let deny = u64_of(&trio[2]).unwrap_or(0);
                if target == everyone_id {
                    eff = (eff & !deny) | allow;
                } else if roles.iter().any(|(id, _)| id == target) {
                    role_allow |= allow;
                    role_deny |= deny;
                }
            }
        }
        // 4. role overwrites merged, then applied
        eff = (eff & !role_deny) | role_allow;
    }
    eff as i64
}

#[no_mangle]
pub extern "C" fn dc_inflate(ptr: *const u8, len: u32) -> i32 {
    let bytes = bytes_in(ptr, len);
    let e = unsafe { eng() };
    match inflate::zlib_decompress(bytes, MAX_INFLATE) {
        Some(raw) => {
            e.inflates = e.inflates.wrapping_add(1);
            e.out = raw;
            e.out.len() as i32
        }
        None => -1,
    }
}

// ─── Output + stats ────────────────────────────────────────────────────────
// The engine keeps ONE output buffer; the last producer (builder, inflate,
// stats) owns it. dc_out_len + dc_out_copy hand the bytes to JS.

#[no_mangle]
pub extern "C" fn dc_out_len() -> u32 {
    let e = unsafe { eng() };
    e.out.len() as u32
}

#[no_mangle]
pub extern "C" fn dc_out_copy(dst: *mut u8) {
    let e = unsafe { eng() };
    if dst.is_null() || e.out.is_empty() {
        return;
    }
    unsafe {
        std::ptr::copy_nonoverlapping(e.out.as_ptr(), dst, e.out.len());
    }
}

/// Build the live stats snapshot into e.out and return its length.
#[no_mangle]
pub extern "C" fn dc_stats() -> u32 {
    let e = unsafe { eng() };
    e.out.clear();
    e.out.extend_from_slice(b"{\"frames\":");
    push_u64(&mut e.out, e.frames as u64);
    e.out.extend_from_slice(b",\"outbound\":");
    push_u64(&mut e.out, e.outbound as u64);
    e.out.extend_from_slice(b",\"bytes\":");
    push_u64(&mut e.out, e.bytes);
    e.out.extend_from_slice(b",\"lastOp\":");
    push_i64(&mut e.out, e.last_op as i64);
    e.out.extend_from_slice(b",\"lastSeq\":");
    push_i64(&mut e.out, e.last_seq as i64);
    e.out.extend_from_slice(b",\"hbInterval\":");
    push_i64(&mut e.out, e.hb_interval as i64);
    e.out.extend_from_slice(b",\"hello\":");
    push_u64(&mut e.out, e.hello as u64);
    e.out.extend_from_slice(b",\"ready\":");
    push_u64(&mut e.out, e.ready as u64);
    e.out.extend_from_slice(b",\"acks\":");
    push_u64(&mut e.out, e.acks as u64);
    e.out.extend_from_slice(b",\"heartbeatsOut\":");
    push_u64(&mut e.out, e.heartbeats_out as u64);
    e.out.extend_from_slice(b",\"reconnect\":");
    push_u64(&mut e.out, e.reconnect_seen as u64);
    e.out.extend_from_slice(b",\"invalidSession\":");
    push_u64(&mut e.out, e.invalid_seen as u64);
    e.out.extend_from_slice(b",\"inflates\":");
    push_u64(&mut e.out, e.inflates as u64);
    e.out.extend_from_slice(b",\"errors\":");
    push_u64(&mut e.out, e.errors as u64);
    e.out.extend_from_slice(b",\"ops\":[");
    for (i, c) in e.op_counts.iter().enumerate() {
        if i > 0 {
            e.out.push(b',');
        }
        push_u64(&mut e.out, *c as u64);
    }
    e.out.extend_from_slice(b"],\"opOther\":");
    push_u64(&mut e.out, e.op_other as u64);
    e.out.extend_from_slice(b",\"events\":{");
    for (i, (k, c)) in e.events.iter().enumerate() {
        if i > 0 {
            e.out.push(b',');
        }
        e.out.push(b'"');
        json_escape(&mut e.out, k);
        e.out.extend_from_slice(b"\":");
        push_u64(&mut e.out, *c as u64);
    }
    e.out.push(b'}');
    e.out.extend_from_slice(b",\"lastEvent\":\"");
    json_escape(&mut e.out, &e.last_event);
    e.out.extend_from_slice(b"\",\"sessionId\":\"");
    json_escape(&mut e.out, &e.session_id);
    e.out.extend_from_slice(b"\",\"engine\":\"discord-core-wasm\",\"lang\":\"rust\",\"target\":\"wasm32-unknown-unknown\"}");
    e.out.len() as u32
}

#[no_mangle]
pub extern "C" fn dc_reset() {
    unsafe { eng().reset() };
}

#[no_mangle]
pub extern "C" fn dc_version() -> u32 {
    1
}

// ─── helpers (no std::fmt — keeps the binary tiny) ─────────────────────────

fn push_u64(v: &mut Vec<u8>, mut n: u64) {
    if n == 0 {
        v.push(b'0');
        return;
    }
    let mut buf = [0u8; 20];
    let mut i = buf.len();
    while n > 0 {
        i -= 1;
        buf[i] = b'0' + (n % 10) as u8;
        n /= 10;
    }
    v.extend_from_slice(&buf[i..]);
}

fn push_i64(v: &mut Vec<u8>, n: i64) {
    if n < 0 {
        v.push(b'-');
        push_u64(v, (n as i64).unsigned_abs());
    } else {
        push_u64(v, n as u64);
    }
}

fn json_escape(v: &mut Vec<u8>, s: &str) {
    for c in s.chars() {
        match c {
            '"' => v.extend_from_slice(b"\\\""),
            '\\' => v.extend_from_slice(b"\\\\"),
            '\n' => v.extend_from_slice(b"\\n"),
            '\r' => v.extend_from_slice(b"\\r"),
            '\t' => v.extend_from_slice(b"\\t"),
            c if (c as u32) < 0x20 => {
                v.extend_from_slice(b"\\u00");
                let hex = c as u32;
                v.push(b'0' + ((hex >> 4) & 0xF) as u8);
                v.push(b'0' + (hex & 0xF) as u8);
            }
            c => {
                let mut tmp = [0u8; 4];
                v.extend_from_slice(c.encode_utf8(&mut tmp).as_bytes());
            }
        }
    }
}

fn u64_of(v: &Val) -> Option<u64> {
    match v {
        Val::Str(s) => {
            if s.is_empty() || s.len() > 20 {
                return None;
            }
            let mut n: u64 = 0;
            for c in s.chars() {
                if !c.is_ascii_digit() {
                    return None;
                }
                n = n.wrapping_mul(10).wrapping_add(c as u64 - '0' as u64);
            }
            Some(n)
        }
        Val::Num(f, raw) => {
            if *f < 0.0 || f.fract() != 0.0 {
                return None;
            }
            if raw.len() <= 19 {
                let mut n: u64 = 0;
                for c in raw.chars() {
                    if !c.is_ascii_digit() {
                        return None;
                    }
                    n = n.wrapping_mul(10).wrapping_add(c as u64 - '0' as u64);
                }
                Some(n)
            } else {
                None // big values must be passed as strings
            }
        }
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn heartbeat_frame() {
        dc_build_heartbeat(4242);
        let e = unsafe { eng() };
        assert_eq!(e.out, b"{\"op\":1,\"d\":4242}".to_vec());
    }

    #[test]
    fn identify_frame_escapes_token() {
        let tok = b"a\"b\\c";
        let p = dc_alloc(tok.len() as u32);
        unsafe {
            std::ptr::copy_nonoverlapping(tok.as_ptr(), p, tok.len());
        }
        dc_build_identify(p, tok.len() as u32, 53608447);
        dc_free(p, tok.len() as u32);
        let e = unsafe { eng() };
        let s = String::from_utf8(e.out.clone()).unwrap();
        let v = json::parse(s.as_bytes()).unwrap();
        assert_eq!(v.get("op").unwrap().as_i32(), Some(2));
        assert_eq!(
            v.get("d").unwrap().get("token").unwrap().as_str(),
            Some("a\"b\\c")
        );
        assert_eq!(
            v.get("d").unwrap().get("intents").map(u64_of).flatten(),
            Some(53608447)
        );
    }

    #[test]
    fn snowflake_math() {
        let id = b"1431639858174103563";
        let p = dc_alloc(id.len() as u32);
        unsafe {
            std::ptr::copy_nonoverlapping(id.as_ptr(), p, id.len());
        }
        let ms = dc_snowflake_ms(p, id.len() as u32);
        dc_free(p, id.len() as u32);
        assert_eq!(ms, ((1431639858174103563u64 >> 22) + EPOCH_MS) as f64);
    }

    #[test]
    fn permission_solver() {
        // base VIEW_CHANNEL(1024) + everyone SEND_MESSAGES(2048) +
        // role 222 MANAGE_MESSAGES(8192); @everyone denied SEND_MESSAGES
        let req = br#"{"base":"1024","everyone":"2048","everyoneId":"111","roles":[["222","8192"]],"overwrites":[["111","0","2048"]]}"#;
        let p = dc_alloc(req.len() as u32);
        unsafe {
            std::ptr::copy_nonoverlapping(req.as_ptr(), p, req.len());
        }
        let eff = dc_perm_compute(p, req.len() as u32);
        dc_free(p, req.len() as u32);
        assert_eq!(eff as u64, 1024 | 8192); // SEND removed by everyone-deny
    }

    #[test]
    fn administrator_grants_all() {
        let req = br#"{"base":"8","everyone":"0","everyoneId":"111","roles":[],"overwrites":[["111","0","18446744073709551615"]]}"#;
        let p = dc_alloc(req.len() as u32);
        unsafe {
            std::ptr::copy_nonoverlapping(req.as_ptr(), p, req.len());
        }
        let eff = dc_perm_compute(p, req.len() as u32);
        dc_free(p, req.len() as u32);
        assert_eq!(eff, -1); // u64::MAX crossing
    }

    #[test]
    fn gateway_dispatch_updates_state() {
        unsafe { eng().reset() };
        let frame = br#"{"t":"MESSAGE_CREATE","s":7,"op":0,"d":{"content":"hi"}}"#;
        let p = dc_alloc(frame.len() as u32);
        unsafe {
            std::ptr::copy_nonoverlapping(frame.as_ptr(), p, frame.len());
        }
        let st = dc_in(p, frame.len() as u32, 0);
        dc_free(p, frame.len() as u32);
        assert!(st & 32 != 0 && st & 2 != 0);
        let e = unsafe { eng() };
        assert_eq!(e.last_seq, 7);
        assert_eq!(e.last_event, "MESSAGE_CREATE");
    }
}
