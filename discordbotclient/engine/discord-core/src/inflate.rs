//! DEFLATE (RFC 1951) + zlib wrapper (RFC 1950) decoder — zero external crates.
//!
//! The Discord gateway's binary transport mode is zlib: each frame is a
//! zlib stream (2-byte header, deflate body, adler32 tail) carrying one
//! gateway payload. This decoder handles stored, fixed-Huffman and
//! dynamic-Huffman blocks with a hard output cap so hostile frames can
//! never balloon memory.

/// LSB-first bit reader over a byte slice (puff-style).
struct BitReader<'a> {
    b: &'a [u8],
    /// position in bits
    pos: usize,
}

impl<'a> BitReader<'a> {
    fn bits(&mut self, n: u32) -> Option<u32> {
        let mut out: u32 = 0;
        for i in 0..n {
            let byte = *self.b.get(self.pos >> 3)?;
            let bit = (byte >> (self.pos & 7)) & 1;
            out |= (bit as u32) << i;
            self.pos += 1;
        }
        Some(out)
    }

    fn align(&mut self) {
        self.pos = (self.pos + 7) & !7;
    }
}

/// Canonical Huffman decoder built from code lengths (puff-style
/// counts + offsets, bit-by-bit walk — small tables, branch-light).
struct Huffman {
    counts: [u16; 16],
    symbols: Vec<u16>,
}

impl Huffman {
    fn new(lengths: &[u8]) -> Option<Huffman> {
        let mut counts = [0u16; 16];
        for &l in lengths {
            if l as usize > 15 {
                return None;
            }
            counts[l as usize] += 1;
        }
        counts[0] = 0; // zero-length codes are not decoded
        // check for over-subscription: Kraft inequality
        let mut left: i32 = 1;
        for l in 1..16 {
            left <<= 1;
            left -= counts[l] as i32;
            if left < 0 {
                return None;
            }
        }
        let mut offs = [0u16; 16];
        let mut total: u16 = 0;
        for l in 1..16 {
            offs[l] = total;
            total += counts[l];
        }
        let mut symbols = vec![0u16; total as usize];
        let mut cursor = offs;
        for (sym, &l) in lengths.iter().enumerate() {
            if l != 0 {
                symbols[cursor[l as usize] as usize] = sym as u16;
                cursor[l as usize] += 1;
            }
        }
        Some(Huffman { counts, symbols })
    }

    fn decode(&self, br: &mut BitReader) -> Option<u16> {
        let mut code: i32 = 0;
        let mut first: i32 = 0;
        let mut index: i32 = 0;
        for len in 1..16usize {
            code |= br.bits(1)? as i32;
            let count = self.counts[len] as i32;
            if code - first < count {
                return self.symbols.get((index + (code - first)) as usize).copied();
            }
            index += count;
            first = (first + count) << 1;
            code <<= 1;
        }
        None
    }
}

const LEN_BASE: [u16; 29] = [
    3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131,
    163, 195, 227, 258,
];
const LEN_EXTRA: [u8; 29] = [
    0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
];
const DIST_BASE: [u16; 30] = [
    1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537,
    2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577,
];
const DIST_EXTRA: [u8; 30] = [
    0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13,
    13,
];
const CLC_ORDER: [usize; 19] = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/// Raw DEFLATE stream -> bytes. `max_out` hard-caps the output size.
pub fn inflate(b: &[u8], max_out: usize) -> Option<Vec<u8>> {
    let mut br = BitReader { b, pos: 0 };
    let mut out: Vec<u8> = Vec::with_capacity(4096.min(max_out));
    loop {
        let last = br.bits(1)?;
        let btype = br.bits(2)?;
        match btype {
            0 => {
                // stored block
                br.align();
                let p = br.pos >> 3;
                if p + 4 > b.len() {
                    return None;
                }
                let len = u16::from_le_bytes([b[p], b[p + 1]]) as usize;
                let nlen = u16::from_le_bytes([b[p + 2], b[p + 3]]) as usize;
                if len ^ 0xFFFF != nlen {
                    return None;
                }
                let start = p + 4;
                if start + len > b.len() {
                    return None;
                }
                if out.len() + len > max_out {
                    return None;
                }
                out.extend_from_slice(&b[start..start + len]);
                br.pos = (start + len) << 3;
            }
            1 => {
                // fixed Huffman
                let mut litlens = [0u8; 288];
                for (i, l) in litlens.iter_mut().enumerate() {
                    *l = match i {
                        0..=143 => 8,
                        144..=255 => 9,
                        256..=279 => 7,
                        _ => 8,
                    };
                }
                let distlens = [5u8; 30];
                let lit = Huffman::new(&litlens)?;
                let dist = Huffman::new(&distlens)?;
                inflate_block(&mut br, &mut out, &lit, &dist, max_out)?;
            }
            2 => {
                // dynamic Huffman
                let hlit = br.bits(5)? as usize + 257;
                let hdist = br.bits(5)? as usize + 1;
                let hclen = br.bits(4)? as usize + 4;
                let mut clclens = [0u8; 19];
                for i in 0..hclen {
                    clclens[CLC_ORDER[i]] = br.bits(3)? as u8;
                }
                let clc = Huffman::new(&clclens)?;
                let mut lens = vec![0u8; hlit + hdist];
                let mut i = 0usize;
                while i < lens.len() {
                    let sym = clc.decode(&mut br)?;
                    match sym {
                        0..=15 => {
                            lens[i] = sym as u8;
                            i += 1;
                        }
                        16 => {
                            if i == 0 {
                                return None;
                            }
                            let prev = lens[i - 1];
                            let rep = 3 + br.bits(2)? as usize;
                            if i + rep > lens.len() {
                                return None;
                            }
                            for _ in 0..rep {
                                lens[i] = prev;
                                i += 1;
                            }
                        }
                        17 => {
                            let rep = 3 + br.bits(3)? as usize;
                            if i + rep > lens.len() {
                                return None;
                            }
                            i += rep;
                        }
                        18 => {
                            let rep = 11 + br.bits(7)? as usize;
                            if i + rep > lens.len() {
                                return None;
                            }
                            i += rep;
                        }
                        _ => return None,
                    }
                }
                let lit = Huffman::new(&lens[..hlit])?;
                let dist = Huffman::new(&lens[hlit..])?;
                inflate_block(&mut br, &mut out, &lit, &dist, max_out)?;
            }
            _ => return None,
        }
        if out.len() > max_out {
            return None;
        }
        if last == 1 {
            break;
        }
    }
    Some(out)
}

fn inflate_block(
    br: &mut BitReader,
    out: &mut Vec<u8>,
    lit: &Huffman,
    dist: &Huffman,
    max_out: usize,
) -> Option<()> {
    loop {
        let sym = lit.decode(br)?;
        match sym {
            0..=255 => {
                out.push(sym as u8);
            }
            256 => return Some(()),
            257..=285 => {
                let idx = (sym - 257) as usize;
                let len = LEN_BASE[idx] as usize + br.bits(LEN_EXTRA[idx] as u32)? as usize;
                let dsym = dist.decode(br)? as usize;
                if dsym >= 30 {
                    return None;
                }
                let d = DIST_BASE[dsym] as usize + br.bits(DIST_EXTRA[dsym] as u32)? as usize;
                if d == 0 || d > out.len() {
                    return None;
                }
                if out.len() + len > max_out {
                    return None;
                }
                let start = out.len() - d;
                // byte-by-byte: overlapping copies (d < len) are legal and
                // intentional in DEFLATE (run-length trick)
                for k in 0..len {
                    let byte = out[start + k];
                    out.push(byte);
                }
            }
            _ => return None,
        }
    }
}

/// zlib stream (RFC 1950: CMF/FLG header + deflate + adler32) -> bytes.
/// The 2-byte header is validated (CM must be 8); adler32 is not checked
/// (gateway consumers don't need it and one bad byte would drop a frame).
pub fn zlib_decompress(b: &[u8], max_out: usize) -> Option<Vec<u8>> {
    if b.len() >= 2 && (b[0] & 0x0F) == 8 && (b[0] >> 4) <= 7 {
        inflate(&b[2..], max_out)
    } else {
        inflate(b, max_out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn zlib_compress(data: &[u8]) -> Vec<u8> {
        // reference compressor via flate2 is unavailable (zero deps) —
        // build stored-block zlib by hand
        let mut v = vec![0x78, 0x01];
        let mut pos = 0;
        loop {
            let chunk = (data.len() - pos).min(65535);
            let last = pos + chunk >= data.len();
            v.push(if last { 1 } else { 0 });
            v.extend_from_slice(&(chunk as u16).to_le_bytes());
            v.extend_from_slice(&(!(chunk as u16)).to_le_bytes());
            v.extend_from_slice(&data[pos..pos + chunk]);
            pos += chunk;
            if last {
                break;
            }
        }
        v.extend_from_slice(&1u32.to_be_bytes()); // adler32 placeholder
        v
    }

    #[test]
    fn stored_zlib_roundtrip() {
        let data = b"{\"op\":10,\"d\":{\"heartbeat_interval\":30000}}";
        let comp = zlib_compress(data);
        let out = zlib_decompress(&comp, 1 << 20).unwrap();
        assert_eq!(out, data.to_vec());
    }

    #[test]
    fn rejects_garbage() {
        assert!(inflate(&[0xFF, 0xFF, 0xFF], 1024).is_none());
        assert!(zlib_decompress(&[], 1024).is_none());
    }
}
