/* Token-kind registry — which sessions are BOT tokens and which are HUMAN
   (user) tokens.

   The client always sends its raw token in the Authorization header. The REST
   proxy historically prefixed EVERY token with `Bot ` (the desktop app's
   behavior — this was a bot-only client). Human email/password sessions must
   go upstream with the RAW token (a `Bot `-prefixed user token is invalid),
   so the proxy needs to know each token's kind.

   The registry is populated wherever a login is validated server-side:
     • auth/login.ts  — bot-token logins (kind "bot") and human email/password
       logins (kind "user"),
     • auth/login.ts heal probes — raw-token validation for restored sessions,
     • auth/mfa/#method.ts — TOTP/SMS/WebAuthn challenges (kind "user").
   It persists to data/token-kinds.json (same data dir as the DM store) so a
   service restart does not forget kinds for restored sessions. Unknown tokens
   default to "bot" (the pre-human-login behavior). `mfa.` tokens are always
   user tokens by definition. */

import fs from "node:fs";
import path from "node:path";

type TokenKind = "bot" | "user";

// Mirrors the gateway pipe's data dir strategy, but TokenKinds.ts lives
// NESTED (src/AppUtils/) — import.meta.dir points there, so walk up to the
// service root. Candidate order: service-root/data (dev-from-source and
// published bundle cwd), module-relative data, then cwd/data. The first
// candidate that already exists wins; otherwise the first creatable one.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const DATA_DIR: string = (() => {
    const candidates = [
        process.env.DBC_DATA_DIR,
        path.resolve(import.meta.dir, "..", "..", "data"), // src/AppUtils → service root
        path.join(import.meta.dir, "data"),
        path.join(process.cwd(), "data"),
    ].filter((c): c is string => !!c);
    for (const candidate of candidates) {
        try {
            if (fs.existsSync(candidate)) return candidate;
        } catch {}
    }
    for (const candidate of candidates) {
        try {
            fs.mkdirSync(candidate, { recursive: true });
            return candidate;
        } catch {}
    }
    return candidates[candidates.length - 1] ?? path.join(process.cwd(), "data");
})();

const FILE = path.join(DATA_DIR, "token-kinds.json");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const memory = new Map<string, TokenKind>();
let loaded = false;

function load(): void {
    if (loaded) return;
    loaded = true;
    try {
        const raw = JSON.parse(fs.readFileSync(FILE, "utf8"));
        if (raw && typeof raw === "object" && !Array.isArray(raw)) {
            for (const [token, kind] of Object.entries(raw)) {
                if ((kind === "bot" || kind === "user") && typeof token === "string" && token) {
                    memory.set(token, kind);
                }
            }
        }
        if (memory.size) console.log(`[token-kinds] loaded ${memory.size} entr(ies)`);
    } catch {
        // First boot or unreadable file — start empty (defaults to "bot").
    }
}

function persist(): void {
    try {
        fs.mkdirSync(DATA_DIR, { recursive: true });
        // Cap the file: this client only ever holds a handful of sessions.
        const entries = Array.from(memory.entries()).slice(-64);
        const tmp = `${FILE}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(Object.fromEntries(entries)), "utf8");
        fs.renameSync(tmp, FILE);
    } catch (err) {
        // Read-only deployments keep working in-memory only.
        console.error("[token-kinds] persist failed:", err);
    }
}

export function normalizeToken(raw: string): string {
    return String(raw ?? "")
        .replace(/^(Bot|Bearer)\s*/i, "")
        .trim();
}

export function setTokenKind(rawToken: string, kind: TokenKind): void {
    const token = normalizeToken(rawToken);
    if (!token) return;
    load();
    if (memory.get(token) !== kind) {
        memory.set(token, kind);
        persist();
    }
}

export function getTokenKind(rawToken: string): TokenKind | null {
    const token = normalizeToken(rawToken);
    if (!token) return null;
    load();
    return memory.get(token) ?? null;
}

/** Kind used by the REST proxy for an incoming Authorization header value.
    Unknown tokens default to "bot" — the historical behavior — and `mfa.`
    tokens are always human sessions. */
export function resolveAuthKind(rawAuth: string): TokenKind {
    const token = normalizeToken(rawAuth);
    if (!token) return "bot";
    if (token.startsWith("mfa.")) return "user";
    return getTokenKind(token) ?? "bot";
}
