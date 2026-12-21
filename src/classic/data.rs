//! Access to the static catalog data exposed by `web/classic-bridge.js`.
//! The catalog files are plain data; all feature logic stays in Rust.

use js_sys::Reflect;
use serde_json::Value;
use wasm_bindgen::{JsCast, JsValue};

fn cc(key: &str) -> JsValue {
    let global = js_sys::global();
    let data = Reflect::get(&global, &JsValue::from_str("CC_DATA")).unwrap_or(JsValue::UNDEFINED);
    Reflect::get(&data, &JsValue::from_str(key)).unwrap_or(JsValue::UNDEFINED)
}

pub fn value(key: &str) -> Value {
    serde_wasm_bindgen::from_value(cc(key)).unwrap_or(Value::Null)
}

pub fn arr(key: &str) -> Vec<Value> {
    value(key).as_array().cloned().unwrap_or_default()
}

/// Look up a top-level catalog object (for example `DECO_ASSETS`) by key.
pub fn map_entry(map: &str, key: &str) -> Option<Value> {
    let m = cc(map);
    if !m.is_object() {
        return None;
    }
    let entry = Reflect::get(&m, &JsValue::from_str(key)).ok()?;
    if entry.is_undefined() || entry.is_null() {
        return None;
    }
    Some(serde_wasm_bindgen::from_value(entry).unwrap_or(Value::Null))
}

pub fn has_key(map: &str, key: &str) -> bool {
    map_entry(map, key).is_some()
}

pub fn icon(name: &str) -> String {
    let icons = cc("ICONS");
    if !icons.is_object() {
        return String::new();
    }
    Reflect::get(&icons, &JsValue::from_str(name))
        .ok()
        .and_then(|v| v.as_string())
        .unwrap_or_default()
}

pub fn icon_w(name: &str, size: u32) -> String {
    icon(name).replacen(
        "<svg",
        &format!("<svg width=\"{size}\" height=\"{size}\""),
        1,
    )
}

pub fn esc(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 8);
    for c in s.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(c),
        }
    }
    out
}

pub fn js(s: &Value) -> String {
    serde_json::to_string(s).unwrap_or_else(|_| "null".into())
}

pub fn tone_emoji(emoji: &str, tone: u8) -> String {
    if tone == 0 || tone > 5 {
        return emoji.to_string();
    }
    let toneable = value("TONEABLE");
    if let Some(obj) = toneable.as_object() {
        if obj.contains_key(emoji) {
            let tones = value("TONES");
            if let Some(t) = tones
                .as_array()
                .and_then(|a| a.get(tone as usize))
                .and_then(|t| t.as_str())
            {
                return format!("{emoji}{t}");
            }
        }
    }
    emoji.to_string()
}

pub fn now_ms() -> f64 {
    js_sys::Date::now()
}

pub fn uid() -> String {
    let t = js_sys::Date::now() as u64;
    format!("{:x}{:x}", t, (js_sys::Math::random() * 1e9) as u64)
}

pub fn storage_get(key: &str) -> Option<String> {
    let w = web_sys::window()?;
    let s = w.local_storage().ok()??;
    s.get_item(key).ok()?
}

pub fn storage_set(key: &str, value: &str) {
    if let Some(w) = web_sys::window() {
        if let Ok(Some(s)) = w.local_storage() {
            let _ = s.set_item(key, value);
        }
    }
}

pub fn storage_remove(key: &str) {
    if let Some(w) = web_sys::window() {
        if let Ok(Some(s)) = w.local_storage() {
            let _ = s.remove_item(key);
        }
    }
}

pub fn by_id(id: &str) -> Option<web_sys::Element> {
    web_sys::window()?.document()?.get_element_by_id(id)
}

pub fn set_html(id: &str, html: &str) {
    if let Some(el) = by_id(id) {
        el.set_inner_html(html);
    }
}

pub fn input_value(id: &str) -> String {
    by_id(id)
        .and_then(|el| {
            wasm_bindgen::JsCast::dyn_into::<web_sys::HtmlInputElement>(el.clone())
                .map(|i| i.value())
                .or_else(|_| {
                    wasm_bindgen::JsCast::dyn_into::<web_sys::HtmlTextAreaElement>(el.clone())
                        .map(|t| t.value())
                })
                .ok()
        })
        .unwrap_or_default()
}

pub fn select_value(id: &str) -> String {
    by_id(id)
        .and_then(|el| wasm_bindgen::JsCast::dyn_into::<web_sys::HtmlSelectElement>(el).ok())
        .map(|s| s.value())
        .unwrap_or_default()
}

pub fn checked(id: &str) -> bool {
    by_id(id)
        .and_then(|el| wasm_bindgen::JsCast::dyn_into::<web_sys::HtmlInputElement>(el).ok())
        .map(|i| i.checked())
        .unwrap_or(false)
}

pub fn focus(id: &str) {
    if let Some(el) = by_id(id) {
        if let Ok(h) = wasm_bindgen::JsCast::dyn_into::<web_sys::HtmlElement>(el) {
            let _ = h.focus();
        }
    }
}

pub fn call_js(func: &str, args: &[JsValue]) {
    let global = js_sys::global();
    if let Ok(f) = Reflect::get(&global, &JsValue::from_str(func)) {
        if let Ok(func) = f.dyn_into::<js_sys::Function>() {
            let _ = func.apply(
                &JsValue::NULL,
                &js_sys::Array::from_iter(args.iter().cloned()),
            );
        }
    }
}

pub fn copy(text: &str) {
    call_js("ccCopy", &[JsValue::from_str(text)]);
}

pub fn download(name: &str, text: &str) {
    call_js(
        "ccDownload",
        &[JsValue::from_str(name), JsValue::from_str(text)],
    );
}

pub fn play_tone(kind: &str) {
    call_js("ccTone", &[JsValue::from_str(kind)]);
}

fn date(ts: f64) -> js_sys::Date {
    js_sys::Date::new(&JsValue::from_f64(ts))
}

pub fn fmt_clock(ts: f64, hour24: bool) -> String {
    let d = date(ts);
    let h = d.get_hours();
    let m = d.get_minutes();
    if hour24 {
        format!("{h:02}:{m:02}")
    } else {
        let h12 = if h.is_multiple_of(12) { 12 } else { h % 12 };
        format!("{h12}:{m:02} {}", if h < 12 { "AM" } else { "PM" })
    }
}

pub fn fmt_stamp(ts: f64, hour24: bool) -> String {
    let now = now_ms();
    let d = date(ts);
    let today = date(now);
    let same_day = d.get_full_year() == today.get_full_year()
        && d.get_month() == today.get_month()
        && d.get_date() == today.get_date();
    if same_day {
        format!("Today at {}", fmt_clock(ts, hour24))
    } else {
        let y = d.get_full_year();
        let mo = d.get_month() + 1;
        let da = d.get_date();
        if y == today.get_full_year() {
            format!("{mo}/{da}/{y} at {}", fmt_clock(ts, hour24))
        } else {
            format!("{mo}/{da}/{y}")
        }
    }
}

pub fn fmt_day(ts: f64) -> String {
    let d = date(ts);
    let months = [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
    ];
    let mo = months
        .get(d.get_month() as usize)
        .copied()
        .unwrap_or("January");
    format!("{} {}, {}", mo, d.get_date(), d.get_full_year())
}

pub fn fmt_relative(ts: f64) -> String {
    let diff = (now_ms() - ts) / 1000.0;
    if diff < 60.0 {
        "just now".into()
    } else if diff < 3600.0 {
        format!("{}m ago", (diff / 60.0) as i64)
    } else if diff < 86400.0 {
        format!("{}h ago", (diff / 3600.0) as i64)
    } else {
        format!("{}d ago", (diff / 86400.0) as i64)
    }
}

/// Minimal safe markdown: escapes HTML first, then applies inline styles,
/// mentions, custom emoji, code, spoilers and clickable links.
pub fn markdown(raw: &str, custom_emojis: &[(String, String)], emoticons: bool) -> String {
    let mut text = esc(raw);
    // Code blocks and inline code
    text = text.replace("```", "\u{0001}");
    let mut parts: Vec<String> = Vec::new();
    let mut in_code = false;
    for chunk in text.split('\u{0001}') {
        if in_code {
            parts.push(format!("<pre class=\"ccx-code\" style=\"white-space:pre-wrap;padding:8px;border-radius:6px;overflow:auto\">{chunk}</pre>"));
        } else {
            parts.push(inline_md(chunk, custom_emojis, emoticons));
        }
        in_code = !in_code;
    }
    parts.join("")
}

fn inline_md(chunk: &str, custom_emojis: &[(String, String)], emoticons: bool) -> String {
    let mut s = chunk.to_string();
    // inline code
    let mut out = String::new();
    let mut rest = s.as_str();
    loop {
        if let Some(i) = rest.find('`') {
            let (before, after) = rest.split_at(i);
            out.push_str(&emphasis(before, custom_emojis, emoticons));
            let tail = &after[1..];
            if let Some(j) = tail.find('`') {
                out.push_str(&format!("<code class=\"ccx-code\">{}</code>", &tail[..j]));
                rest = &tail[j + 1..];
            } else {
                out.push('`');
                rest = tail;
            }
        } else {
            out.push_str(&emphasis(rest, custom_emojis, emoticons));
            break;
        }
    }
    s = out;
    s
}

fn emphasis(s: &str, custom_emojis: &[(String, String)], emoticons: bool) -> String {
    let mut out = String::with_capacity(s.len() + 16);
    // tokens: links, spoilers, mentions, emoji, blockquote
    let mut i = 0;
    let chars: Vec<char> = s.chars().collect();
    while i < chars.len() {
        let rem: String = chars[i..].iter().collect();
        if let Some(rest) = rem.strip_prefix("||") {
            if let Some(end) = rest.find("||") {
                let inner: String = rest[..end].to_string();
                out.push_str(&format!(
                    "<span class=\"spoiler\" data-act=\"spoiler\">{inner}</span>"
                ));
                i += 2 + inner.chars().count() + 2;
                continue;
            }
        }
        let tok: Option<&str> = if rem.starts_with("**") {
            Some("**")
        } else if rem.starts_with("__") {
            Some("__")
        } else {
            None
        };
        if let Some(tok) = tok {
            if let Some(rest) = rem.strip_prefix(tok) {
                if let Some(end) = rest.find(tok) {
                    let inner: String = rest[..end].to_string();
                    if !inner.is_empty() {
                        out.push_str(&format!("<strong>{}</strong>", inner));
                        i += 2 + inner.chars().count() + 2;
                        continue;
                    }
                }
            }
        }
        if let Some(rest) = rem.strip_prefix("~~") {
            if let Some(end) = rest.find("~~") {
                let inner: String = rest[..end].to_string();
                if !inner.is_empty() {
                    out.push_str(&format!("<s>{}</s>", inner));
                    i += 2 + inner.chars().count() + 2;
                    continue;
                }
            }
        }
        if rem.starts_with('*') || rem.starts_with('_') {
            let tok = chars[i];
            if let Some(end) = rem[1..].find(tok) {
                let inner: String = rem[1..1 + end].to_string();
                if !inner.is_empty() && !inner.starts_with(' ') {
                    out.push_str(&format!("<em>{}</em>", inner));
                    i += 1 + inner.chars().count() + 1;
                    continue;
                }
            }
        }
        if rem.starts_with("<@") {
            if let Some(end) = rem.find('>') {
                let id: String = rem[2..end]
                    .trim_start_matches('&')
                    .trim_start_matches('!')
                    .to_string();
                out.push_str(&format!(
                    "<span class=\"mention\" data-act=\"profile\" data-id=\"{}\">@{}</span>",
                    esc(&id),
                    esc(&id)
                ));
                i += rem[..=end].chars().count();
                continue;
            }
        }
        if rem.starts_with("<#") {
            if let Some(end) = rem.find('>') {
                let id: String = rem[2..end].to_string();
                out.push_str(&format!(
                    "<span class=\"mention\" data-act=\"jump-channel\" data-id=\"{}\">#{}</span>",
                    esc(&id),
                    esc(&id)
                ));
                i += rem[..=end].chars().count();
                continue;
            }
        }
        if rem.starts_with("http://") || rem.starts_with("https://") {
            let end = rem
                .find(|c: char| c.is_whitespace() || c == ')' || c == '<' || c == '"')
                .unwrap_or(rem.len());
            let url = &rem[..end];
            let safe = url.starts_with("https://") || url.starts_with("http://");
            if safe {
                let label = esc(url);
                out.push_str(&format!(
                    "<a href=\"{label}\" target=\"_blank\" rel=\"noopener noreferrer\">{label}</a>"
                ));
            } else {
                out.push_str(&esc(url));
            }
            i += url.chars().count();
            continue;
        }
        if chars[i] == ':' {
            // :name: custom emoji
            let end_rel = chars[i + 1..].iter().position(|&c| c == ':');
            if let Some(rel) = end_rel {
                if rel > 0 && rel < 32 {
                    let name: String = chars[i + 1..i + 1 + rel].iter().collect();
                    if let Some((_, src)) = custom_emojis.iter().find(|(n, _)| n == &name) {
                        out.push_str(&format!("<img class=\"emoji\" src=\"{}\" alt=\":{}:\" style=\"width:22px;height:22px;object-fit:contain;vertical-align:-4px\" title=\":{}:\">", esc(src), esc(&name), esc(&name)));
                        i += rel + 2;
                        continue;
                    }
                }
            }
        }
        // @everyone / @here
        if rem.starts_with("@everyone") || rem.starts_with("@here") {
            let tok = if rem.starts_with("@everyone") {
                "@everyone"
            } else {
                "@here"
            };
            out.push_str(&format!("<span class=\"mention\">{tok}</span>"));
            i += tok.chars().count();
            continue;
        }
        out.push(chars[i]);
        i += 1;
    }
    if emoticons {
        let emo = value("EMOTICONS");
        if let Some(obj) = emo.as_object() {
            for (k, v) in obj {
                if let Some(ch) = v.as_str() {
                    let padded = format!(" {out} ");
                    let replaced = padded.replace(&format!(" {k} "), &format!(" {ch} "));
                    out = replaced.trim().to_string();
                }
            }
        }
    }
    out
}

/// Emoji picker: returns (char, name) rows, optionally filtered by query.
pub fn search_emojis(query: &str) -> Vec<(String, String)> {
    let q = query.trim().to_lowercase();
    let mut out: Vec<(String, String)> = Vec::new();
    let cats = value("EMOJI_CATS");
    if let Some(cats) = cats.as_array() {
        for c in cats {
            if let Some(list) = c.get("list").and_then(|l| l.as_array()) {
                for e in list {
                    let ch = e.get("e").and_then(|x| x.as_str()).unwrap_or("");
                    let name = e.get("n").and_then(|x| x.as_str()).unwrap_or("");
                    let keys = e.get("k").and_then(|x| x.as_str()).unwrap_or("");
                    if ch.is_empty() {
                        continue;
                    }
                    if (q.is_empty() || name.contains(&q) || keys.contains(&q))
                        && !out.iter().any(|(x, _)| x == ch)
                    {
                        out.push((ch.to_string(), name.to_string()));
                    }
                }
            }
        }
    }
    out
}
