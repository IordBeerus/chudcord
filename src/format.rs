//! Renders Discord-flavoured message content into DOM nodes.
//!
//! Supports the common subset: fenced code blocks, inline code, bold,
//! italics, underline, strikethrough, user/channel mentions, custom emoji
//! and links. Everything is built with text nodes and elements — message
//! content is never interpreted as HTML.

use wasm_bindgen::JsCast;

use crate::state::State;
use crate::ui::dom;

/// Deepest nesting the inline formatter will recurse into before bailing
/// out to plain text. Keeps pathological input off the wasm stack.
const MAX_DEPTH: u8 = 12;

/// Inline markers, longest first so `**` wins over `*` at the same index.
const MARKERS: [&str; 11] = [
    "**", "__", "~~", "<@", "<#", "<a:", "<:", "*", "`", "https://", "http://",
];

enum Segment {
    Text(String),
    Code(String),
}

/// Renders message content into a list of DOM nodes.
pub fn render(content: &str, state: &State) -> Vec<web_sys::Node> {
    let mut nodes = Vec::new();
    for segment in split_fenced(content) {
        match segment {
            Segment::Text(text) => render_inline(&text, state, &mut nodes, 0),
            Segment::Code(code) => nodes.push(code_block(&code)),
        }
    }
    nodes
}

fn split_fenced(content: &str) -> Vec<Segment> {
    let mut segments = Vec::new();
    let mut rest = content;
    while let Some(start) = rest.find("```") {
        if start > 0 {
            segments.push(Segment::Text(rest[..start].to_string()));
        }
        let after = &rest[start + 3..];
        // Skip an optional language tag on the fence line.
        let body = match after.find('\n') {
            Some(newline) if newline < after.len() => &after[newline + 1..],
            _ => after,
        };
        match body.find("```") {
            Some(end) => {
                segments.push(Segment::Code(
                    body[..end].trim_end_matches('\n').to_string(),
                ));
                rest = &body[end + 3..];
            }
            None => {
                segments.push(Segment::Code(body.to_string()));
                rest = "";
                break;
            }
        }
    }
    if !rest.is_empty() {
        segments.push(Segment::Text(rest.to_string()));
    }
    segments
}

fn render_inline(text: &str, state: &State, out: &mut Vec<web_sys::Node>, depth: u8) {
    if depth > MAX_DEPTH {
        push_lines(text, out);
        return;
    }
    let best = MARKERS
        .iter()
        .filter_map(|marker| text.find(marker).map(|index| (index, *marker)))
        .min_by_key(|(index, _)| *index);

    let Some((index, marker)) = best else {
        push_lines(text, out);
        return;
    };

    let (before, after) = (&text[..index], &text[index + marker.len()..]);
    if !before.is_empty() {
        push_lines(before, out);
    }
    match marker {
        "**" => wrap_pair(after, "**", "strong", state, out, depth),
        "__" => wrap_pair(after, "__", "u", state, out, depth),
        "*" => wrap_pair(after, "*", "em", state, out, depth),
        "~~" => wrap_pair(after, "~~", "s", state, out, depth),
        "`" => inline_code(after, state, out, depth),
        "<@" => mention_user(after, state, out, depth),
        "<#" => mention_channel(after, state, out, depth),
        "<a:" | "<:" => emoji(after, marker == "<a:", state, out, depth),
        _ => link(after, state, out, depth),
    }
}

fn wrap_pair(
    rest: &str,
    marker: &str,
    tag: &str,
    state: &State,
    out: &mut Vec<web_sys::Node>,
    depth: u8,
) {
    match rest.find(marker) {
        Some(end) => {
            let element = dom::el(tag);
            let mut children = Vec::new();
            render_inline(&rest[..end], state, &mut children, depth + 1);
            for child in &children {
                dom::append(&element, child);
            }
            out.push(element.unchecked_into());
            render_inline(&rest[end + marker.len()..], state, out, depth);
        }
        None => {
            push_lines(marker, out);
            render_inline(rest, state, out, depth);
        }
    }
}

fn inline_code(rest: &str, state: &State, out: &mut Vec<web_sys::Node>, depth: u8) {
    match rest.find('`') {
        Some(end) => {
            let code = dom::el("code");
            code.set_text_content(Some(&rest[..end]));
            out.push(code.unchecked_into());
            render_inline(&rest[end + 1..], state, out, depth);
        }
        None => {
            push_lines("`", out);
            render_inline(rest, state, out, depth);
        }
    }
}

fn mention_user(rest: &str, state: &State, out: &mut Vec<web_sys::Node>, depth: u8) {
    match rest.find('>') {
        Some(end) => {
            let id = rest[..end].trim_start_matches('!');
            let label = state.user_name(id).map(|name| format!("@{name}"));
            match label {
                Some(text) => {
                    let span = dom::elc("span", "cc-mention");
                    span.set_text_content(Some(&text));
                    out.push(span.unchecked_into());
                }
                None => push_lines(&format!("<@{}>", &rest[..end]), out),
            }
            render_inline(&rest[end + 1..], state, out, depth);
        }
        None => {
            push_lines("<@", out);
            render_inline(rest, state, out, depth);
        }
    }
}

fn mention_channel(rest: &str, state: &State, out: &mut Vec<web_sys::Node>, depth: u8) {
    match rest.find('>') {
        Some(end) => {
            let id = &rest[..end];
            let label = state
                .channel(id)
                .map(|channel| format!("#{}", channel.label()));
            match label {
                Some(text) => {
                    let span = dom::elc("span", "cc-mention");
                    span.set_text_content(Some(&text));
                    out.push(span.unchecked_into());
                }
                None => push_lines(&format!("<#{id}>"), out),
            }
            render_inline(&rest[end + 1..], state, out, depth);
        }
        None => {
            push_lines("<#", out);
            render_inline(rest, state, out, depth);
        }
    }
}

fn emoji(rest: &str, animated: bool, state: &State, out: &mut Vec<web_sys::Node>, depth: u8) {
    let body = if animated {
        rest.strip_prefix('a').unwrap_or(rest)
    } else {
        rest
    };
    let Some(end) = body.find('>') else {
        push_lines(if animated { "<a:" } else { "<:" }, out);
        render_inline(body, state, out, depth);
        return;
    };
    match body[..end].split(':').collect::<Vec<_>>().as_slice() {
        [name, id] if !id.is_empty() => {
            let extension = if animated { "gif" } else { "png" };
            let img = dom::elc("img", "cc-emoji");
            img.set_attribute(
                "src",
                &format!("https://cdn.discordapp.com/emojis/{id}.{extension}?size=32"),
            )
            .ok();
            img.set_attribute("alt", &format!(":{name}:")).ok();
            img.set_attribute("title", &format!(":{name}:")).ok();
            img.set_attribute("loading", "lazy").ok();
            out.push(img.unchecked_into());
        }
        _ => push_lines(&format!("<:{}>", &body[..end]), out),
    }
    render_inline(&body[end + 1..], state, out, depth);
}

fn link(rest: &str, state: &State, out: &mut Vec<web_sys::Node>, depth: u8) {
    let end = rest
        .find(|c: char| c.is_whitespace() || c == ')' || c == '<')
        .unwrap_or(rest.len());
    let url = &rest[..end];
    let anchor = dom::elc("a", "cc-link");
    anchor.set_attribute("href", url).ok();
    anchor.set_attribute("target", "_blank").ok();
    anchor.set_attribute("rel", "noopener noreferrer").ok();
    anchor.set_text_content(Some(url));
    out.push(anchor.unchecked_into());
    render_inline(&rest[end..], state, out, depth);
}

/// Pushes text, converting `\n` into `<br>` elements.
fn push_lines(text: &str, out: &mut Vec<web_sys::Node>) {
    for (index, line) in text.split('\n').enumerate() {
        if index > 0 {
            out.push(dom::el("br").unchecked_into());
        }
        if !line.is_empty() {
            out.push(dom::text_node(line).unchecked_into());
        }
    }
}

fn code_block(code: &str) -> web_sys::Node {
    let pre = dom::elc("pre", "cc-codeblock");
    let inner = dom::el("code");
    inner.set_text_content(Some(code));
    dom::append(&pre, &inner);
    pre.unchecked_into()
}
