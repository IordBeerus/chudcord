//! Hand-rolled JSON parser (RFC 8259) — zero external crates.
//!
//! Written for the gateway engine: small, allocation-bounded, and
//! precision-safe for Discord identifiers. `Val::Num` keeps the RAW text of
//! every number alongside the f64, because snowflakes exceed f64's 53-bit
//! mantissa and must never round-trip through a float.

#[derive(Debug, Clone)]
#[allow(dead_code)] // complete RFC-8259 Value type — consumers read only what the protocol needs
pub enum Val {
    Null,
    Bool(bool),
    /// (parsed value, raw text — BigInt-safe for snowflakes/permission bits)
    Num(f64, String),
    Str(String),
    Arr(Vec<Val>),
    Obj(Vec<(String, Val)>),
}

impl Val {
    pub fn get(&self, key: &str) -> Option<&Val> {
        match self {
            Val::Obj(m) => m.iter().find(|(k, _)| k == key).map(|(_, v)| v),
            _ => None,
        }
    }
    pub fn as_str(&self) -> Option<&str> {
        match self {
            Val::Str(s) => Some(s),
            _ => None,
        }
    }
    pub fn as_i32(&self) -> Option<i32> {
        match self {
            Val::Num(f, _) => {
                if *f >= i32::MIN as f64 && *f <= i32::MAX as f64 && f.fract() == 0.0 {
                    Some(*f as i32)
                } else {
                    None
                }
            }
            _ => None,
        }
    }
}

const MAX_DEPTH: usize = 64;
const MAX_MEMBERS: usize = 16384;

pub struct Parser<'a> {
    b: &'a [u8],
    i: usize,
    depth: usize,
}

pub fn parse(bytes: &[u8]) -> Option<Val> {
    let mut p = Parser { b: bytes, i: 0, depth: 0 };
    p.ws();
    let v = p.value()?;
    Some(v) // trailing bytes (e.g. trailing whitespace) are tolerated
}

impl<'a> Parser<'a> {
    fn ws(&mut self) {
        while self.i < self.b.len() && matches!(self.b[self.i], b' ' | b'\t' | b'\n' | b'\r') {
            self.i += 1;
        }
    }

    fn peek(&self) -> Option<u8> {
        self.b.get(self.i).copied()
    }

    fn value(&mut self) -> Option<Val> {
        if self.depth >= MAX_DEPTH {
            return None;
        }
        match self.peek()? {
            b'{' => self.object(),
            b'[' => self.array(),
            b'"' => self.string().map(Val::Str),
            b't' => self.lit(b"true", Val::Bool(true)),
            b'f' => self.lit(b"false", Val::Bool(false)),
            b'n' => self.lit(b"null", Val::Null),
            _ => self.number(),
        }
    }

    fn lit(&mut self, word: &[u8], v: Val) -> Option<Val> {
        if self.b.len() - self.i >= word.len() && &self.b[self.i..self.i + word.len()] == word {
            self.i += word.len();
            Some(v)
        } else {
            None
        }
    }

    fn object(&mut self) -> Option<Val> {
        self.i += 1; // consume '{'
        self.depth += 1;
        let mut members = Vec::new();
        self.ws();
        if self.peek()? == b'}' {
            self.i += 1;
            self.depth -= 1;
            return Some(Val::Obj(members));
        }
        loop {
            self.ws();
            if self.peek()? != b'"' {
                return None;
            }
            let k = self.string()?;
            self.ws();
            if self.peek()? != b':' {
                return None;
            }
            self.i += 1;
            self.ws();
            let v = self.value()?;
            members.push((k, v));
            if members.len() > MAX_MEMBERS {
                return None;
            }
            self.ws();
            match self.peek()? {
                b',' => {
                    self.i += 1;
                }
                b'}' => {
                    self.i += 1;
                    self.depth -= 1;
                    return Some(Val::Obj(members));
                }
                _ => return None,
            }
        }
    }

    fn array(&mut self) -> Option<Val> {
        self.i += 1; // consume '['
        self.depth += 1;
        let mut items = Vec::new();
        self.ws();
        if self.peek()? == b']' {
            self.i += 1;
            self.depth -= 1;
            return Some(Val::Arr(items));
        }
        loop {
            self.ws();
            let v = self.value()?;
            items.push(v);
            if items.len() > MAX_MEMBERS {
                return None;
            }
            self.ws();
            match self.peek()? {
                b',' => {
                    self.i += 1;
                }
                b']' => {
                    self.i += 1;
                    self.depth -= 1;
                    return Some(Val::Arr(items));
                }
                _ => return None,
            }
        }
    }

    fn string(&mut self) -> Option<String> {
        self.i += 1; // consume opening '"'
        let mut buf: Vec<u8> = Vec::with_capacity(16);
        loop {
            let c = self.peek()?;
            self.i += 1;
            match c {
                b'"' => {
                    return String::from_utf8(buf).ok();
                }
                b'\\' => {
                    let e = self.peek()?;
                    self.i += 1;
                    match e {
                        b'"' => buf.push(b'"'),
                        b'\\' => buf.push(b'\\'),
                        b'/' => buf.push(b'/'),
                        b'b' => buf.push(0x08),
                        b'f' => buf.push(0x0C),
                        b'n' => buf.push(b'\n'),
                        b'r' => buf.push(b'\r'),
                        b't' => buf.push(b'\t'),
                        b'u' => {
                            let cp = self.hex4()?;
                            if (0xD800..0xDC00).contains(&cp) {
                                // high surrogate — must pair with \uDC00..\uDFFF
                                if self.peek()? == b'\\' {
                                    self.i += 1;
                                    if self.peek()? == b'u' {
                                        self.i += 1;
                                        let lo = self.hex4()?;
                                        if (0xDC00..0xE000).contains(&lo) {
                                            let c = 0x10000 + ((cp - 0xD800) << 10) + (lo - 0xDC00);
                                            push_utf8(&mut buf, c);
                                            continue;
                                        }
                                    }
                                }
                                return None;
                            }
                            push_utf8(&mut buf, cp);
                        }
                        _ => return None,
                    }
                }
                _ => {
                    if c < 0x20 {
                        return None; // raw control chars are invalid in strings
                    }
                    buf.push(c);
                }
            }
        }
    }

    fn hex4(&mut self) -> Option<u32> {
        let mut v: u32 = 0;
        for _ in 0..4 {
            let c = self.peek()?;
            self.i += 1;
            let d = match c {
                b'0'..=b'9' => (c - b'0') as u32,
                b'a'..=b'f' => (c - b'a' + 10) as u32,
                b'A'..=b'F' => (c - b'A' + 10) as u32,
                _ => return None,
            };
            v = (v << 4) | d;
        }
        Some(v)
    }

    fn number(&mut self) -> Option<Val> {
        let start = self.i;
        if self.peek()? == b'-' {
            self.i += 1;
        }
        let mut saw_digit = false;
        while let Some(c) = self.peek() {
            if c.is_ascii_digit() {
                self.i += 1;
                saw_digit = true;
            } else {
                break;
            }
        }
        if !saw_digit {
            return None;
        }
        if self.peek()? == b'.' {
            self.i += 1;
            let mut frac = false;
            while let Some(c) = self.peek() {
                if c.is_ascii_digit() {
                    self.i += 1;
                    frac = true;
                } else {
                    break;
                }
            }
            if !frac {
                return None;
            }
        }
        if matches!(self.peek(), Some(b'e') | Some(b'E')) {
            self.i += 1;
            if matches!(self.peek(), Some(b'+') | Some(b'-')) {
                self.i += 1;
            }
            let mut exp = false;
            while let Some(c) = self.peek() {
                if c.is_ascii_digit() {
                    self.i += 1;
                    exp = true;
                } else {
                    break;
                }
            }
            if !exp {
                return None;
            }
        }
        let raw = std::str::from_utf8(&self.b[start..self.i]).ok()?.to_string();
        let f: f64 = raw.parse().ok()?;
        Some(Val::Num(f, raw))
    }
}

fn push_utf8(buf: &mut Vec<u8>, cp: u32) {
    let ch = match char::from_u32(cp) {
        Some(c) => c,
        None => return,
    };
    let mut tmp = [0u8; 4];
    let s = ch.encode_utf8(&mut tmp);
    buf.extend_from_slice(s.as_bytes());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_gateway_frame() {
        let v = parse(br#"{"op":10,"t":null,"s":null,"d":{"heartbeat_interval":30000}}"#).unwrap();
        assert_eq!(v.get("op").unwrap().as_i32(), Some(10));
        assert!(matches!(v.get("t"), Some(Val::Null)));
        let d = v.get("d").unwrap();
        assert_eq!(d.get("heartbeat_interval").unwrap().as_i32(), Some(30000));
    }

    #[test]
    fn keeps_raw_number_text() {
        let v = parse(br#"{"id":1431639858174103563}"#).unwrap();
        match v.get("id").unwrap() {
            Val::Num(_, raw) => assert_eq!(raw, "1431639858174103563"),
            _ => panic!("not a number"),
        }
    }

    #[test]
    fn handles_escapes_and_surrogates() {
        let v = parse(br#"{"s":"a\"b\\c\ud83d\ude00\n"}"#).unwrap();
        assert_eq!(v.get("s").unwrap().as_str(), Some("a\"b\\c\u{1F600}\n"));
    }

    #[test]
    fn rejects_garbage() {
        assert!(parse(b"{op:1}").is_none());
        assert!(parse(b"{\"a\":}").is_none());
        assert!(parse(b"nope").is_none());
    }
}
