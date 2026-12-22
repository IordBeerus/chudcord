/* MFA challenge proxy — the client's native two-factor flow for HUMAN
   email/password logins.

   Real Discord's auth/login returns {mfa: true, ticket, …} when the account
   has 2FA enabled; the client then shows its native TOTP/SMS/backup-code
   prompt and POSTs the answer here (…/auth/mfa/totp, /auth/mfa/sms, …).
   Forward the challenge VERBATIM to canary — on success the response carries
   the session token (kind: user), on failure Discord's own error shape
   renders natively in the form. Successful tokens are recorded in the
   TokenKinds registry so the REST proxy sends the raw token upstream. */
import { Router } from "express";
import Util from "src/AppUtils/Utils";
import { setTokenKind } from "src/AppUtils/TokenKinds";

const app = Router({ mergeParams: true });

const KNOWN_METHODS = new Set(["totp", "sms", "webauthn", "backup"]);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function upstreamHeaders(req: any): Record<string, string> {
    const skip = new Set(["host", "connection", "content-length", "transfer-encoding", "upgrade"]);
    const headers: Record<string, string> = {};
    Object.entries(req.headers || {}).forEach(([key, value]) => {
        if (value && !skip.has(key.toLowerCase())) {
            try {
                headers[key] = Array.isArray(value) ? value.join(", ") : String(value);
            } catch {}
        }
    });
    headers.origin = "https://canary.discord.com";
    headers.referer = "https://canary.discord.com/";
    headers["content-type"] = "application/json";
    return headers;
}

app.post("/", (req, res) => {
    const method = String((req.params as Record<string, string | undefined>).method || "").toLowerCase();
    if (!KNOWN_METHODS.has(method)) {
        // Unknown challenge type — Discord's 404 shape; the client just
        // won't render anything exotic we don't know about.
        return res.status(404).send({ message: "404: Not Found", code: 0 });
    }
    Util.getDataFromRequest(req, res, (reqC, resC) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const body: any = (reqC as any).body ?? {};
        fetch(`https://canary.discord.com/api/v9/auth/mfa/${method}`, {
            method: "POST",
            headers: upstreamHeaders(req),
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(15_000),
        })
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .then(async (r: any) => {
                const text = await r.text();
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                let parsed: any = null;
                try {
                    parsed = JSON.parse(text);
                } catch {
                    parsed = null;
                }
                if (r.ok && parsed && typeof parsed.token === "string" && parsed.token) {
                    // Challenge solved — this is a HUMAN user token.
                    setTokenKind(parsed.token, "user");
                    parsed.dbc_kind = "user";
                    return resC.status(r.status).send(parsed);
                }
                if (parsed) return resC.status(r.status).send(parsed);
                resC.status(r.status).type("text/plain").send(text);
            })
            .catch(err => {
                console.error(`[auth/mfa/${method}] upstream error:`, err);
                resC.status(503).send({
                    message: "Could not reach Discord's verification endpoint — try again.",
                    code: 0,
                });
            });
    });
});

export default app;
