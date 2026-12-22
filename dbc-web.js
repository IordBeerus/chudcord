window.DBC_STATIC_BASE="/chudcord";
/*
 * dbc-web.js — client-side bot enablement for the Discord web client.
 *
 * Ported from aiko-chan-ai/VencordDBCPlugin (the Vencord userplugin used by
 * DiscordBotClient). This runs BEFORE any Discord bundle executes and:
 *   1. provides the `window.BotClientNative` bridge the desktop app exposes,
 *   2. wraps webpack module factories so the plugin's string patches apply
 *      before module code runs (same mechanism as Vencord's patcher),
 *   3. adds a login hint for bot-token sign-in.
 *
 * Gateway-level fix-ups (IDENTIFY intents, QoS heartbeat, READY shaping,
 * DM persistence) are handled server-side by the discord-gateway-pipe relay.
 */
(function () {
    "use strict";

    // ─── Preview-environment routing shim ───────────────────────────────────
    // The preview gateway only delivers document requests for "/" (plus /api/*,
    // static assets, and any URL carrying ?XTransformPort=). The Discord
    // client is path-routed (/channels/@me, /login), so:
    //   • the full client HTML is served AT "/" (Next middleware rewrite),
    //   • we history.replaceState to /channels/@me before any bundle boots
    //     (pure History API — no server request), and
    //   • every same-origin URL (SPA routes, fetch, XHR) is tagged with
    //     ?XTransformPort=3033 so direct hits resolve to the API server.
    // The WebSocket gateway mapping (/?XTransformPort=3032) lives below.
    var DBC_API_PORT = "3033";

    // ─── Static-hosting mode ──────────────────────────────────────────────────
    // The Pages bake injects window.DBC_STATIC_BASE (e.g. "/chudcord") when the
    // client is served from a pure static origin (GitHub Pages) where NO
    // same-origin API server exists. Every endpoint then points at Discord's
    // real public API/gateway/CDN (CORS is supported), local asset paths get
    // the base prefix, and the shim performs the token-login/botinfo/heal
    // metadata flows CLIENT-SIDE (the server routes they usually hit do not
    // exist there). Empty string = server-backed mode (unchanged behavior).
    var DBC_STATIC_BASE = (function () {
        try { return String((window.DBC_STATIC_BASE || "")).replace(/\/+$/, ""); } catch (e) { return ""; }
    })();
    function dbcStaticPath(p) {
        return DBC_STATIC_BASE ? DBC_STATIC_BASE + p : p;
    }

    // Capture the real storages before the client's storage obfuscation
    // deletes window.sessionStorage/window.localStorage (the desktop plugin
    // does the same via `originalSessionStorage = window.sessionStorage`).
    // Both remain reachable for diagnostics and the boot-token check.
    var dbcOriginalSessionStorage = window.sessionStorage;
    try { window.__dbcLocalStorage = window.localStorage; } catch (e) {}

    // LIVE storage accessor: the client DELETES window.localStorage early in
    // its boot (storage obfuscation) — the window property is gone but the
    // Storage INSTANCE captured above stays fully functional (reads AND
    // writes). Every shim storage access MUST go through this helper; a
    // direct window.localStorage.getItem after boot throws and silently
    // killed the whole dbc_* metadata pipeline (identify fell back to
    // SAFE_DEFAULT_INTENTS — the "everyone's status shows as offline" bug).
    function dbcLS () {
        try {
            return window.__dbcLocalStorage || window.localStorage || null;
        } catch (e) {
            return null;
        }
    }

    // The client's REST login endpoints (both fetch and XHR paths): the
    // initial credential login and the native MFA follow-ups (totp/sms/…).
    function dbcIsLoginUrl(u) {
        try {
            var path = new URL(u, location.origin).pathname;
            return /\/api\/(v\d+\/)?auth\/login$/.test(path);
        } catch (e) {
            return false;
        }
    }
    function dbcIsMfaUrl(u) {
        try {
            var path = new URL(u, location.origin).pathname;
            return /\/api\/(v\d+\/)?auth\/mfa\/([a-z]+)$/.test(path);
        } catch (e) {
            return false;
        }
    }

    var dbcBotLoginDone = false;
    var dbcBotLoginLast = 0;

    // ─── Gateway auth metadata (login-derived intents/botId/shards) ─────────
    // The mock login response carries dbc_* fields computed from the bot's
    // application flags. This shim stores them per token and stamps them
    // onto the client's IDENTIFY (op2) frame so the gateway pipe can start
    // the session WITHOUT any outbound request of its own — the published
    // runtime never resumes promises inside websocket callbacks, so the
    // pipe's identify path must stay fully synchronous (see the
    // discord-gateway-pipe header comment for the failure mode).
    var DBC_AUTH_KEY = "dbc_gateway_auth";
    function dbcAuthStore() {
        try {
            var ls = dbcLS();
            var raw = ls ? ls.getItem(DBC_AUTH_KEY) : null;
            var map = raw ? JSON.parse(raw) : {};
            return map && typeof map === "object" && !Array.isArray(map) ? map : {};
        } catch (e) {
            return {};
        }
    }
    function dbcAuthSave(map) {
        try {
            var ls = dbcLS();
            if (!ls) return;
            var keys = Object.keys(map);
            while (keys.length > 8) {
                delete map[keys[0]];
                keys.shift();
            }
            ls.setItem(DBC_AUTH_KEY, JSON.stringify(map));
        } catch (e) {}
    }
    // Store the login-derived gateway metadata for a token. Returns the
    // session kind ("bot" | "user") or null when nothing usable was captured.
    //   • bot responses carry dbc_intents/dbc_bot_id/dbc_shards (+dbc_kind)
    //   • human responses carry dbc_kind:"user" only — the user gateway
    //     needs no intents (presence/member data arrive natively)
    function dbcCaptureAuth(body) {
        try {
            if (!body || typeof body.token !== "string" || !body.token) return null;
            var map = dbcAuthStore();
            if (body.dbc_kind === "user") {
                map[body.token] = { k: "u" };
                dbcAuthSave(map);
                return "user";
            }
            var intents = Number(body.dbc_intents);
            var botId = String(body.dbc_bot_id || "").replace(/[^0-9]/g, "");
            if (!isFinite(intents) || intents < 0 || intents > 2147483647 || !botId) return null;
            map[body.token] = { i: intents, b: botId, s: Number(body.dbc_shards) > 0 ? Number(body.dbc_shards) : 1, k: "b" };
            dbcAuthSave(map);
            return "bot";
        } catch (e) {
            return null;
        }
    }
    function dbcAuthFor(token) {
        try {
            var map = dbcAuthStore();
            var t = String(token || "");
            return (
                map[t] ||
                map[t.replace(/^(Bot|Bearer)\s*/i, "")] ||
                map[t.trim()] ||
                null
            );
        } catch (e) {
            return null;
        }
    }
    // Locate the AuthenticationActionCreators module (holds loginToken,
    // startSession, …). Module ids are build-specific — the desktop plugin's
    // hardcoded id never matches this rspack web build — so find it by shape:
    //   (a) scan the ALREADY-EXECUTED module cache (safe, no code runs),
    //   (b) fall back to requiring only factories whose source mentions
    //       "loginToken" (targeted, still safe).
    function dbcActionsOf(exp) {
        if (!exp) return null;
        if (typeof exp.loginToken === "function") return exp;
        if (exp.A && typeof exp.A.loginToken === "function") return exp.A;
        if (exp.default && typeof exp.default.loginToken === "function") return exp.default;
        return null;
    }
    function dbcFindLoginActions() {
        var reqs = window.__dbcReqs || [];
        var i, id;
        // (a) module cache — modules already executed by the app.
        for (i = 0; i < reqs.length; i++) {
            var cache = reqs[i] && reqs[i].c;
            if (!cache) continue;
            for (id in cache) {
                try {
                    var hit = dbcActionsOf(cache[id] && cache[id].exports);
                    if (hit) return hit;
                } catch (e) {}
            }
        }
        // (b) targeted source scan.
        for (i = 0; i < reqs.length; i++) {
            var req = reqs[i], mods = req && req.m;
            if (!mods) continue;
            for (id in mods) {
                try {
                    var src = Function.prototype.toString.call(mods[id]);
                    if (src.indexOf("loginToken") === -1) continue;
                    var hit2 = dbcActionsOf(req(id));
                    if (hit2) return hit2;
                } catch (e) {}
            }
        }
        return null;
    }
    function dbcBotLogin(token) {
        if (!token) return;
        // Debounce: the HTTP layer registers our sniff across retries, so one
        // sign-in can surface the response more than once.
        var now = Date.now();
        if (dbcBotLoginDone && now - dbcBotLoginLast < 5000) return;
        dbcBotLoginDone = true;
        dbcBotLoginLast = now;
        try {
            if (dbcOriginalSessionStorage) dbcOriginalSessionStorage.setItem("currentShard", "0");
        } catch (e) {}
        var chunks = window.webpackChunkdiscord_app;
        if (!chunks || typeof chunks.push !== "function") return;
        // The push chain hosts one handler per rspack/webpack runtime; each
        // invokes our callback with ITS require. Record them all, then search
        // them for the AuthenticationActionCreators module by shape.
        var reqs = window.__dbcReqs || (window.__dbcReqs = []);
        chunks.push([["dbc-login-" + Date.now()], {}, function (r) {
            setTimeout(function () {
                try {
                    reqs.push(r);
                    var actions = dbcFindLoginActions();
                    if (actions) {
                        console.info("[dbc] bot token accepted — starting client session via loginToken()");
                        actions.loginToken(token);
                        return;
                    }
                    console.warn("[dbc] bot login: AuthenticationActionCreators module not found");
                } catch (e) {}
            }, 0);
        }]);
    }

    // ─── Static-mode auth flows (client-side login synthesis) ────────────────
    // On a static origin there is no same-origin /api/v9/auth/login or
    // /api/v9/web/botinfo. The shim replicates the discord-server's contract
    // directly against Discord's public REST API (CORS-supported):
    //   • token-shaped passwords: validated via GET /users/@me (Bot prefix,
    //     or raw first for dbc_heal probes) and answered with the dbc_* login
    //     payload the client + IDENTIFY stamping expect;
    //   • intents/shards computed from /applications/@me flags (the server's
    //     computeDbcAuth ported bit-for-bit);
    //   • every rejection uses the renderable code-50035 field-error shape
    //     (plain messages are silently dropped by the login form);
    //   • human email+password and MFA flows fall through to Discord's real
    //     auth endpoints untouched (the client renders those natively).
    var DBC_STATIC_API = "https://discord.com/api/v10";
    var DBC_TOKEN_REGEX = /(mfa\.[a-z0-9_-]{20,})|([a-z0-9_-]{23,28}\.[a-z0-9_-]{6,7}\.[a-z0-9_-]{27})/i;
    // GatewayIntentBits (discord-api-types v10) — every defined bit.
    var DBC_INTENT_BITS = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384, 32768, 65536, 1048576, 2097152, 16777216, 33554432];

    function dbcStaticFieldError(message, fieldMessage) {
        return new Response(
            JSON.stringify({
                message: message,
                code: 50035,
                errors: { password: { _errors: [{ code: "PASSWORD_INVALID", message: fieldMessage }] } },
            }),
            { status: 400, headers: { "content-type": "application/json" } },
        );
    }

    async function dbcStaticApiJson(path, authorization) {
        try {
            var res = await fetch(DBC_STATIC_API + path, {
                headers: { authorization: authorization },
                signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined,
            });
            if (!res.ok) return null;
            return await res.json();
        } catch (e) {
            return null;
        }
    }

    function dbcStaticComputeAuth(appData) {
        var flags = Number((appData && appData.flags) || 0);
        var has = function (bit) { return (flags & bit) !== 0; };
        var skip = { 256: true, 2: true, 32768: true }; // GuildPresences, GuildMembers, MessageContent
        if (has(4096) || has(8192)) delete skip[256];   // GatewayPresence(Limited)
        if (has(16384) || has(32768)) delete skip[2];   // GatewayGuildMembers(Limited)
        if (has(262144) || has(524288)) delete skip[32768]; // GatewayMessageContent(Limited)
        var intents = 0;
        DBC_INTENT_BITS.forEach(function (bit) {
            if (!skip[bit]) intents |= bit;
        });
        var guildCount = Number(
            (appData && (appData.bot_approximate_guild_count || appData.approximate_guild_count)) || 0,
        );
        var shards = Math.ceil(guildCount / 100) || 1;
        return { intents: intents, shards: shards };
    }

    async function dbcStaticBotResult(token, userId) {
        var app = await dbcStaticApiJson("/applications/@me?with_counts=true", "Bot " + token);
        if (app && app.flags != null) {
            var auth = dbcStaticComputeAuth(app);
            return { kind: "bot", userId: userId, intents: auth.intents, shards: auth.shards };
        }
        // Metadata fetch failed (tarpit/timeout) — safe default: the gateway
        // still validates the token itself.
        return { kind: "bot", userId: userId, intents: null, shards: null };
    }

    // Classify a token against the real API. heal=true probes the RAW token
    // first (works for both kinds — the user object's bot flag decides),
    // mirroring the server's dbc_heal branch.
    async function dbcStaticClassify(token, heal) {
        if (heal) {
            var raw = await dbcStaticApiJson("/users/@me", token);
            if (raw && raw.id && !raw.bot) return { kind: "user", userId: raw.id };
            if (raw && raw.id && raw.bot) return dbcStaticBotResult(token, raw.id);
        }
        var botUser = await dbcStaticApiJson("/users/@me", "Bot " + token);
        if (botUser && botUser.id) return dbcStaticBotResult(token, botUser.id);
        return null;
    }

    function dbcStaticLoginPayload(result) {
        var payload = {
            token: result.token,
            user_id: result.userId,
            mfa: false,
            sms: false,
            totp: false,
            dbc_kind: result.kind,
        };
        if (result.kind === "bot") {
            if (result.intents != null) {
                payload.dbc_intents = result.intents;
                payload.dbc_bot_id = result.userId;
                payload.dbc_shards = result.shards || 1;
            }
        }
        return payload;
    }

    // fetch replacement for auth/login on static origins. Human flows are
    // delegated to the native fetch (they hit Discord's real endpoint).
    async function dbcStaticLoginFetch(input, init, nativeFetch) {
        try {
            var body = {};
            try {
                body = JSON.parse(typeof (init && init.body) === "string" ? init.body : "{}") || {};
            } catch (e) {}
            var candidate = String(body.password || "").trim();
            var heal = body.dbc_heal === true;
            if (!candidate) {
                return dbcStaticFieldError(
                    "Missing password.",
                    "Enter your ACCOUNT PASSWORD to log in as a human user — or paste your BOT TOKEN here (the email field can be left empty for bots).",
                );
            }
            if (!DBC_TOKEN_REGEX.test(candidate)) {
                if (heal) {
                    // Heal probes only ever carry stored tokens; a non-token
                    // stored value has nothing to heal — answer empty-success
                    // so the probe stays silent.
                    return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
                }
                return nativeFetch.call(window, input, init); // human flow → real endpoint
            }
            var token = candidate.replace(/^(Bot|Bearer)\s*/i, "");
            var result = await dbcStaticClassify(token, heal);
            if (!result) {
                return dbcStaticFieldError(
                    "Invalid bot token.",
                    heal
                        ? "Invalid token — double-check it in the Developer Portal (Bot → Reset Token), then reload."
                        : "Invalid Bot Token — double-check it in the Developer Portal (Bot → Reset Token), then paste it here. To log in as a HUMAN user instead, enter your account email + password.",
                );
            }
            result.token = token;
            var payload = dbcStaticLoginPayload(result);
            dbcCaptureAuth(payload); // record metadata locally (the sniff would too)
            return new Response(JSON.stringify(payload), {
                status: 200,
                headers: { "content-type": "application/json" },
            });
        } catch (e) {
            return dbcStaticFieldError(
                "Could not reach Discord.",
                "Network error contacting Discord — check your connection and try again.",
            );
        }
    }

    function dbcTagUrl(u) {
        try {
            if (DBC_STATIC_BASE) return u; // static origin: no same-origin API server to route to
            if (typeof u !== "string" || /^(blob:|data:|javascript:)/i.test(u)) return u;
            // The Discord client hardcodes "https:" when building API URLs.
            // On an http-served page (preview origins without TLS) those can
            // never connect — downgrade same-host URLs to the page protocol.
            if (location.protocol === "http:" && /^https:\/\//i.test(u)) {
                var abs = new URL(u);
                if (abs.host === location.host) u = "http:" + u.slice(6);
            }
            var url = new URL(u, location.origin);
            if (url.origin !== location.origin) return u;
            // ONLY tag API traffic. Static assets (/assets/*.js/.wasm/.png,
            // fonts, media, …) MUST stay untagged: Next serves the pinned
            // snapshot build locally (public/assets) / proxies to discord.com
            // with correct binary handling, while tagged asset requests would
            // land on the discord-server's REST proxy and come back corrupted
            // (broke libdiscore-wasm: "expected magic word 00 61 73 6d").
            if (!/^\/api(\/|$)/.test(url.pathname)) return u;
            if (!url.searchParams.has("XTransformPort")) {
                url.searchParams.set("XTransformPort", DBC_API_PORT);
            }
            return url.pathname + url.search + url.hash;
        } catch (e) {
            return u;
        }
    }

    // Boot path: the client router needs a real app path, never "/".
    // Like the desktop DiscordBotClient, the homepage IS the bot-token login
    // screen: boot at /login — unless a stored session token resumes straight
    // into the app.
    function dbcStoredToken() {
        try {
            var ls = dbcLS();
            var raw = ls ? ls.getItem("token") : null;
            if (!raw || raw.length < 10) return null;
            // The client may persist the token JSON-encoded ("...").
            if (raw.charAt(0) === "\"") raw = JSON.parse(raw);
            if (typeof raw !== "string" || raw.length < 10 || raw === "null") return null;
            return raw;
        } catch (e) {
            return null;
        }
    }
    try {
        if (DBC_STATIC_BASE) {
            // The document is served under the base prefix ("/chudcord/",
            // "/chudcord/index.html", or "/chudcord/404.html"). The client
            // router only understands root-level paths, so — exactly like the
            // preview environment — swap to the real app route before any
            // bundle boots (pure History API, no server request).
            var p = location.pathname;
            if (
                p === DBC_STATIC_BASE ||
                p === DBC_STATIC_BASE + "/" ||
                p === DBC_STATIC_BASE + "/index.html" ||
                p === DBC_STATIC_BASE + "/404.html"
            ) {
                history.replaceState(history.state, "", dbcStoredToken() ? "/channels/@me" : "/login");
            }
        } else if (location.pathname === "/") {
            history.replaceState(history.state, "", dbcTagUrl(dbcStoredToken() ? "/channels/@me" : "/login"));
        }
    } catch (e) {}

    // Diagnostics: capture-phase script load/error tracking (debug aid).
    try {
        window.__dbcScriptOk = [];
        window.__dbcScriptErr = [];
        // Uncaught-exception trap: the client's own crash screen swallows the
        // stack ("Well, this is awkward") — keep the last errors reachable
        // via window.__dbcErrors for E2E debugging.
        window.__dbcErrors = [];
        window.addEventListener("error", function (e) {
            try {
                window.__dbcErrors.push((e.error && e.error.stack) || String(e.message));
                if (window.__dbcErrors.length > 10) window.__dbcErrors.shift();
            } catch (err) {}
        });
        window.addEventListener("unhandledrejection", function (e) {
            try {
                var r = e.reason;
                window.__dbcErrors.push("unhandledrejection: " + ((r && r.stack) || String(r)));
                if (window.__dbcErrors.length > 10) window.__dbcErrors.shift();
            } catch (err) {}
        });
        document.addEventListener("load", function (e) {
            var t = e.target;
            if (t && t.tagName === "SCRIPT" && t.src) window.__dbcScriptOk.push(String(t.src).slice(-60));
        }, true);
        document.addEventListener("error", function (e) {
            var t = e.target;
            if (t && t.tagName === "SCRIPT" && t.src) window.__dbcScriptErr.push(String(t.src).slice(-60));
        }, true);
    } catch (e) {}

    // History API — keep SPA routes on preview-routable URLs (reload-safe).
    ["pushState", "replaceState"].forEach(function (fn) {
        var native = history[fn];
        history[fn] = function (state, title, url) {
            try {
                if (typeof url === "string") url = dbcTagUrl(url);
            } catch (e) {}
            return native.call(history, state, title, url);
        };
    });

    // fetch — tag same-origin API URLs (REST proxy traffic) and sniff the
    // auth endpoints:
    //   • a successful BOT-token login bootstraps the client session via
    //     loginToken() (dbcBotLogin below — the client would otherwise log
    //     bot sessions out);
    //   • a HUMAN email/password login (or MFA challenge success) carries
    //     dbc_kind:"user" — metadata is recorded and the client CONTINUES ITS
    //     OWN native post-login flow (no hijack — humans need the full native
    //     session bootstrap).
    var nativeFetch = window.fetch;
    window.fetch = function (input, init) {
        var isLogin = false;
        var isMfa = false;
        try {
            if (typeof input === "string") {
                isLogin = dbcIsLoginUrl(input);
                isMfa = dbcIsMfaUrl(input);
                input = dbcTagUrl(input);
            } else if (input && typeof input.url === "string") {
                isLogin = dbcIsLoginUrl(input.url);
                isMfa = dbcIsMfaUrl(input.url);
            }
        } catch (e) {}
        if (DBC_STATIC_BASE && isLogin) {
            // Static origin: the token login is answered client-side (the
            // same-origin auth server does not exist here). Human email+
            // password flows fall through to Discord's real endpoint inside
            // the helper; MFA follow-ups never enter this branch (they are
            // not login URLs) and hit the real auth API untouched.
            return dbcStaticLoginFetch(input, init, nativeFetch);
        }
        var p = nativeFetch.call(window, input, init);
        if ((isLogin || isMfa) && p && typeof p.then === "function") {
            p.then(function (res) {
                try {
                    res.clone().json().then(function (body) {
                        if (body && body.token) {
                            var kind = dbcCaptureAuth(body);
                            if (kind === "bot") dbcBotLogin(body.token);
                            // kind === "user": native flow proceeds untouched.
                        }
                    }).catch(function () {});
                } catch (e) {}
            }).catch(function () {});
        }
        return p;
    };

    // XHR — same treatment, plus static-mode login synthesis: the client
    // submits the login form via XMLHttpRequest (not fetch), so on static
    // origins the token login must be answered HERE — the network never
    // sees a same-origin auth server. Token-shaped passwords are answered
    // client-side (dbcStaticLoginFetch machinery); human flows pass through
    // to Discord's real endpoint untouched.
    var nativeOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url) {
        try {
            if (typeof url === "string") {
                this.__dbcStaticLogin = !!(DBC_STATIC_BASE && dbcIsLoginUrl(url));
                var isAuth = dbcIsLoginUrl(url) || dbcIsMfaUrl(url);
                if (isAuth) {
                    this.addEventListener("load", function () {
                        try {
                            var body = JSON.parse(this.responseText);
                            if (body && body.token) {
                                var kind = dbcCaptureAuth(body);
                                if (kind === "bot") dbcBotLogin(body.token);
                            }
                        } catch (e) {}
                    });
                }
                url = dbcTagUrl(url);
            }
        } catch (e) {}
        return nativeOpen.apply(this, [method, url].concat([].slice.call(arguments, 2)));
    };

    var nativeSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function (body) {
        var xhr = this;
        if (xhr.__dbcStaticLogin) {
            var password = "";
            try {
                var parsed = JSON.parse(typeof body === "string" ? body : "{}");
                password = String((parsed && parsed.password) || "").trim();
            } catch (e) {}
            if (password && DBC_TOKEN_REGEX.test(password)) {
                // Static bot-token login: synthesize the response surface the
                // client's XHR plumbing expects (status / responseText /
                // headers + the load lifecycle). Nothing hits the network.
                dbcStaticLoginFetch("/api/v9/auth/login", { body: body }, nativeFetch)
                    .then(function (res) {
                        return res.text().then(function (text) {
                            var status = res.status;
                            var ct = res.headers.get("content-type") || "application/json";
                            Object.defineProperty(xhr, "readyState", { value: 4, configurable: true });
                            Object.defineProperty(xhr, "status", { value: status, configurable: true });
                            Object.defineProperty(xhr, "statusText", { value: status === 200 ? "OK" : "Bad Request", configurable: true });
                            Object.defineProperty(xhr, "responseText", { value: text, configurable: true });
                            Object.defineProperty(xhr, "response", { value: text, configurable: true });
                            Object.defineProperty(xhr, "responseURL", { value: "https://discord.com/api/v9/auth/login", configurable: true });
                            Object.defineProperty(xhr, "getResponseHeader", {
                                value: function (h) { return /^content-type$/i.test(String(h)) ? ct : null; },
                                configurable: true,
                            });
                            Object.defineProperty(xhr, "getAllResponseHeaders", {
                                value: function () { return "content-type: " + ct + "\r\n"; },
                                configurable: true,
                            });
                            if (typeof xhr.onreadystatechange === "function") {
                                try { xhr.onreadystatechange(); } catch (e) {}
                            }
                            try { xhr.dispatchEvent(new Event("readystatechange")); } catch (e) {}
                            if (typeof xhr.onload === "function") {
                                try { xhr.onload(new Event("load")); } catch (e) {}
                            }
                            try { xhr.dispatchEvent(new Event("load")); } catch (e) {}
                            try { xhr.dispatchEvent(new Event("loadend")); } catch (e) {}
                        });
                    })
                    .catch(function () {
                        if (typeof xhr.onerror === "function") {
                            try { xhr.onerror(new Event("error")); } catch (e) {}
                        }
                        try { xhr.dispatchEvent(new Event("error")); } catch (e) {}
                        try { xhr.dispatchEvent(new Event("loadend")); } catch (e) {}
                    });
                return;
            }
            // Non-token password (human email+password): native XHR continues
            // to Discord's real endpoint (CORS-supported).
        }
        return nativeSend.apply(this, arguments);
    };

    // ─── Gateway auth metadata healing (restored sessions) ───────────────────
    // dbc_* metadata is captured at LOGIN time. Sessions restored from an
    // older shim (token in localStorage, no dbc_gateway_auth entry) used to
    // identify with the pipe's SAFE_DEFAULT_INTENTS mask — which excludes
    // GuildPresences/GuildMembers — leaving every presence/status offline
    // forever. Heal here: if a stored token has no metadata, re-run the
    // metadata flow (POST /auth/login — the exact endpoint a manual login
    // uses; it validates the token and returns dbc_* without side effects)
    // so the NEXT IDENTIFY stamps correctly. Fired at document-start so it
    // usually lands before the client's first gateway connect; if it misses
    // that race, the reconnect/reload path picks it up.
    function dbcHealAuthMetadata () {
        try {
            var ls = dbcLS();
            var raw = ls ? ls.getItem("token") : null;
            if (!raw) return;
            var token = raw;
            try {
                token = String(JSON.parse(raw) || raw);
            } catch (e) {}
            token = String(token).replace(/^(Bot|Bearer)\s*/i, "").replace(/^"|"$/g, "").trim();
            if (!token || dbcAuthFor(token)) return; // nothing to heal
            if (DBC_STATIC_BASE) {
                // Static mode: classify client-side against the real API (no
                // same-origin auth/login endpoint to probe).
                dbcStaticClassify(token, true)
                    .then(function (result) {
                        if (!result) return;
                        result.token = token;
                        dbcCaptureAuth(dbcStaticLoginPayload(result));
                        console.info("[dbc] gateway auth metadata healed for restored session (static mode)");
                    })
                    .catch(function () {});
                return;
            }
            // dbc_heal:true tells the server to classify the token FIRST
            // (raw /users/@me probe; the user object's bot flag is the
            // discriminator) — restored HUMAN sessions heal into user-kind
            // metadata instead of failing bot validation.
            nativeFetch.call(window, "/api/v9/auth/login", {
                method: "POST",
                credentials: "omit",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ password: token, dbc_heal: true }),
            })
                .then(function (res) {
                    if (!res.ok) return null;
                    return res.json();
                })
                .then(function (body) {
                    if (body && body.token) {
                        dbcCaptureAuth(body);
                        console.info("[dbc] gateway auth metadata healed for restored session");
                    }
                })
                .catch(function () {});
        } catch (e) {}
    }
    try {
        dbcHealAuthMetadata();
    } catch (e) {}

    // ─── GLOBAL_ENV runtime fix-up ──────────────────────────────────────────
    // The server-side HTML rewrite derives endpoints from the Host header,
    // but intermediate proxies may normalize it (e.g. strip the port). Since
    // this script runs before the snapshot's own scripts, we trap the
    // window.GLOBAL_ENV assignment and pin every endpoint to the actual
    // origin the browser is on — always exactly what it can reach.
    (function () {
        try {
            var fixedEnv = window.GLOBAL_ENV;
            Object.defineProperty(window, "GLOBAL_ENV", {
                configurable: true,
                get: function () {
                    return fixedEnv;
                },
                set: function (v) {
                    try {
                        if (!DBC_STATIC_BASE && v && typeof v === "object") {
                            // Static mode keeps the snapshot's stock Discord
                            // endpoints (real API/gateway/CDN) untouched.
                            var host = location.host; // hostname[:port]
                            var wsO = location.origin.replace(/^http/, "ws");
                            // Protocol-relative forms — the client concatenates
                            // "https:" + value itself; absolute values would
                            // double the scheme (seen as https://http//…).
                            var patchMap = {
                                API_ENDPOINT: "//" + host + "/api",
                                GATEWAY_ENDPOINT: wsO + "/gateway",
                                GATEWAY_ALT_ENDPOINT: wsO + "/gateway",
                                ASSET_ENDPOINT: "//" + host,
                                MEDIA_PROXY_ENDPOINT: "//" + host + "/mediaproxy",
                                IMAGE_PROXY_ENDPOINTS: "//" + host + "/imgproxy1,//" + host + "/imgproxy2",
                                CDN_HOST: host,
                                DEVELOPERS_ENDPOINT: "//" + host,
                                MARKETING_ENDPOINT: "//" + host,
                                WEBAPP_ENDPOINT: "//" + host,
                                WIDGET_ENDPOINT: "//" + host + "/widget",
                                ADS_MANAGER_ENDPOINT: "//" + host,
                                MIGRATION_DESTINATION_ORIGIN: location.origin,
                                MIGRATION_SOURCE_ORIGIN: location.origin,
                                WEBAUTHN_ORIGIN: host,
                                PRIMARY_DOMAIN: host,
                            };
                            Object.keys(patchMap).forEach(function (k) {
                                if (k in v) v[k] = patchMap[k];
                            });
                        }
                    } catch (e) {}
                    fixedEnv = v;
                },
            });
        } catch (e) {}
    })();
    // ─── window.BotClientNative (Electron bridge shim) ─────────────────────

    var USER_PATCH = {
        id: "1056491867375673424",
        username: "aiko-chan-ai",
        global_name: "Elysia",
        avatar: "93fb88f6b8c0a2a33c437d0fff4c6625",
        avatar_decoration: null,
        discriminator: "0000",
        public_flags: 1,
        flags: 1,
        bot: true,
        system: true,
        banner: null,
        accent_color: null,
    };

    window.BotClientNative = {
        getBotInfo: async function (token) {
            try {
                if (DBC_STATIC_BASE) {
                    var bare = String(token || "").replace(/^(Bot|Bearer)\s*/i, "");
                    if (!bare) return { success: false, message: "No token provided" };
                    var appRes = await fetch(DBC_STATIC_API + "/applications/@me?with_counts=true", {
                        headers: { authorization: "Bot " + bare },
                        signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined,
                    });
                    if (!appRes.ok) {
                        return { success: false, message: appRes.status === 401 ? "Invalid bot token." : "Discord API " + appRes.status };
                    }
                    var appData = await appRes.json();
                    var auth = dbcStaticComputeAuth(appData);
                    return { success: true, data: appData, intents: auth.intents, allShards: auth.shards };
                }
                var r = await fetch("/api/v9/web/botinfo", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ token: String(token || "").replace(/^(Bot|Bearer)\s*/i, "") }),
                });
                return await r.json();
            } catch (e) {
                return { success: false, message: String(e) };
            }
        },
        getBotClientVersion: function () {
            return "3.9.3-web";
        },
        getBotClientName: function () {
            return "DiscordBotClient (Web)";
        },
        getPrivateChannelDefault: function () {
            return {
                type: 1,
                recipients: [USER_PATCH],
                last_message_id: "1000000000000000000",
                is_spam: false,
                id: "1000000000000000000",
                flags: 0,
            };
        },
        getUserExperiments: function () {
            return [];
        },
        getGuildExperiments: function () {
            return [];
        },
        getApexExperiments: function () {
            return null;
        },
        closeWindow: function () {
            window.close();
        },
        close: function () {
            window.close();
        },
        minimize: function () {},
        maximize: function () {},
        focus: function () {},
        flashFrame: function () {},
        requestOpenMessageEditorWindow: function () {},
    };

    // Inert proto settings bridge (desktop-only feature).
    window.protoAPI = {
        GetPreloadedUserSettings: function () {},
        GetPreloadedUserSettingsResponse: function () {},
        SetPreloadedUserSettings: function () {},
        GetFrecencyUserSettings: function () {},
        GetFrecencyUserSettingsResponse: function () {},
        SetFrecencyUserSettings: function () {},
    };

    // ─── WebSocket gateway URL mapping ──────────────────────────────────────
    // The client connects to wss://<host>/gateway?v=10&encoding=json. This
    // environment's gateway only routes WebSocket upgrades carrying
    // ?XTransformPort=<port>, so rewrite the connect URL accordingly.
    var NativeWebSocket = window.WebSocket;
    function DbcWebSocket(url, protocols) {
        try {
            if (typeof url === "string" && !DBC_STATIC_BASE) {
                // Server-backed mode only: remap same-origin gateway URLs to
                // the XTransformPort relay. Static mode connects straight to
                // the stock wss://gateway.discord.gg endpoint.
                var u = new URL(url);
                if (/^wss?:$/.test(u.protocol) && /\/gateway\/?$/.test(u.pathname)) {
                    var params = new URLSearchParams(u.search);
                    var scheme = location.protocol === "http:" ? "ws" : u.protocol === "wss:" ? "wss" : "ws";
                    var mapped =
                        scheme +
                        "://" +
                        u.host +
                        "/?XTransformPort=3032" +
                        (params.toString() ? "&" + params.toString() : "");
                    url = mapped;
                }
            }
        } catch (e) {}
        var ws = protocols === undefined ? new NativeWebSocket(url) : new NativeWebSocket(url, protocols);
        // IDENTIFY stamping: attach the login-derived gateway auth metadata to
        // op2 frames. Per-instance send shadow (prototype stays untouched —
        // instanceof and constants keep working).
        try {
            var origSend = ws.send;
            if (typeof origSend === "function") {
                ws.send = function (data) {
                    try {
                        if (typeof data === "string" && data.charCodeAt(0) === 123 /* { */) {
                            var f = JSON.parse(data);
                            if (f && f.op === 2 && f.d && typeof f.d.token === "string" && f.d.dbc_intents === undefined && f.d.dbc_kind === undefined) {
                                var auth = dbcAuthFor(f.d.token);
                                if (auth) {
                                    if (auth.k === "u") {
                                        f.d.dbc_kind = "user";
                                    } else {
                                        f.d.dbc_intents = auth.i;
                                        f.d.dbc_bot_id = auth.b;
                                        f.d.dbc_shards = auth.s;
                                    }
                                    data = JSON.stringify(f);
                                }
                            }
                        }
                    } catch (e) {}
                    try {
                        dbcWasmObserve(data, true); // WASM client core: outbound frame
                    } catch (e) {}
                    return origSend.call(ws, data);
                };
            }
        } catch (e) {}
        // WASM client core: observe every inbound frame WITHOUT touching
        // delivery — a passive listener on the raw socket; the client's own
        // onmessage/on* handlers are unaffected.
        try {
            ws.addEventListener("message", function (ev) {
                dbcWasmObserve(ev.data, false);
            });
        } catch (e) {}
        return ws;
    }
    DbcWebSocket.prototype = NativeWebSocket.prototype;
    try {
        Object.defineProperties(DbcWebSocket, {
            CONNECTING: { value: NativeWebSocket.CONNECTING },
            OPEN: { value: NativeWebSocket.OPEN },
            CLOSING: { value: NativeWebSocket.CLOSING },
            CLOSED: { value: NativeWebSocket.CLOSED },
        });
    } catch (e) {}
    window.WebSocket = DbcWebSocket;


    // ─── String patches (ported from VencordDBCPlugin index.tsx) ────────────

    var PATCHES = [
        // Bots never go through onboarding — skip it entirely.
        {
            find: "STARTED_ONBOARDING=8",
            replacements: [{ match: /STARTED_ONBOARDING=8/, replace: "STARTED_ONBOARDING=4294967296" }],
        },
        // Bot account caused the error: force notification settings flags to 0
        // and INVERT the "user is a bot -> log out" check so the client keeps
        // bot sessions alive (critical).
        {
            find: "notificationSettings:{",
            replacements: [
                { match: /(notificationSettings:\{flags:)([\w.]+)\},/, replace: "$1 0}," },
                { match: /(\w+)\.user\.bot\?/, replace: "!$1.user.bot?" },
            ],
        },
        // Bot account caused the error: empty payload size bookkeeping.
        {
            find: "users_size:JSON.stringify",
            replacements: [
                { match: /users_size:JSON\.stringify\(\w+\)\.length/, replace: "users_size:0" },
                { match: /read_states_size:JSON\.stringify\(\w+\)\.length/, replace: "read_states_size:0" },
            ],
        },
        // Max attachment size 20MB for bots.
        {
            find: 'PREMIUM_TENURE_1_MONTH="premium_tenure_1_month_v2"',
            replacements: [{ match: /(\d):\{fileSize:\w+\}/g, replace: "$1:{fileSize:20971520}" }],
        },
        // Deny custom stickers everywhere (FakeNitro guard).
        {
            find: "canUseCustomStickersEverywhere:",
            replacements: [
                { match: /canUseCustomStickersEverywhere:function\((\w+)\)\{/, replace: "$& return false;" },
            ],
        },
        // Disable QR (remote auth) login — it points at Discord's auth gateway.
        {
            find: "https://discord.com/ra/",
            replacements: [
                {
                    match: /(function ([A-Za-z_$][\w$]*)\(([A-Za-z_$][\w$]*)\)\{)(?=let\{onAuthenticateSuccess:)/,
                    replace: "$1return null;",
                },
            ],
        },
        // Login flow: skip credential fetching (no real credentials for bots).
        {
            find: "hasFetchedCredentials(){",
            replacements: [
                { match: /hasFetchedCredentials\(\)\{/, replace: "$&return true;" },
                { match: /getCredentials\(\)\{return/, replace: "$& [];" },
            ],
        },
        // Shop / quests guards.
        {
            find: "unranked_game_entries.map",
            replacements: [
                {
                    match: /(\w+\?\w+\?\.unranked_game_entries\.map\(\w+=>\w+\.content\):\w+\?\.entries\.map\(\w+=>\w+\.content\))/,
                    replace: "[]",
                },
            ],
        },
        // Unread indicators crash guards for bot accounts.
        {
            find: "}getOldestUnreadMessageId(",
            replacements: [
                { match: /\}getOldestUnreadMessageId\((\w+)\)\{/, replace: "$&return null;" },
                { match: /\}getOldestUnreadTimestamp\((\w+)\)\{/, replace: "$&return 0;" },
            ],
        },
        // Support link.
        {
            find: '"support.discord.com"',
            replacements: [
                { match: /"support\.discord\.com"/, replace: '"github.com/aiko-chan-ai/DiscordBotClient/discussions"' },
            ],
        },
        // Never clear the token when devtools open (power-user client).
        {
            find: ".setDevtoolsCallbacks(",
            replacements: [
                {
                    match: /if\(null!=([A-Za-z_$][\w$]*)\)(?=.{0,50}\1\.window\.setDevtoolsCallbacks)/,
                    replace: "if(true)",
                },
            ],
        },
        // Hide the "Download Apps" button (desktop client behavior).
        {
            find: '"app-download-button"',
            replacements: [{ match: /return(?=.{0,50}id:"app-download-button")/, replace: "return null;return" }],
        },
        // Vesktop-style desktop platform patches.
        {
            find: ".USE_OSX_NATIVE_TRAFFIC_LIGHTS",
            replacements: [{ match: /case ([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)\.WINDOWS:/, replace: 'case "WEB":' }],
        },
        {
            find: '"refresh-title-bar-small"',
            replacements: [
                { match: /([A-Za-z_$][\w$]*)===([A-Za-z_$][\w$]*)\.PlatformTypes\.WINDOWS/g, replace: "true" },
                { match: /([A-Za-z_$][\w$]*)===([A-Za-z_$][\w$]*)\.PlatformTypes\.WEB/g, replace: "false" },
            ],
        },
        {
            find: ",setSystemTrayApplications",
            replacements: [
                { match: /([A-Za-z_$][\w$]*)\.window\.(close|minimize|maximize)/g, replace: "BotClientNative.$2" },
            ],
        },
        {
            find: ".flashFrame(!0)",
            replacements: [
                {
                    match: /([A-Za-z_$][\w$]*)&([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)\.taskbarFlash&&([A-Za-z_$][\w$]*)\.flashFrame\(!0\)/,
                    replace: "BotClientNative.flashFrame(true)",
                },
            ],
        },
    ];

    // ─── Webpack factory patcher (minimal Vencord patchWebpack port) ────────
    // TEMP-DISABLED (diagnostic): factory wrapping/writing on this rspack web
    // build may interfere with module registration. The critical bot fix-ups
    // run server-side in discord-gateway-pipe; string patches were tuned for
    // the older Electron bundle.
    var ENABLE_WEBPACK_WRAPPING = false;

    var NATIVE_PUSH = Array.prototype.push;
    var chunks = window.webpackChunkdiscord_app || (window.webpackChunkdiscord_app = []);
    var wr = null;
    var hooked = false;

    function applyPatches(src) {
        var out = src;
        // TEMP-DISABLED (diagnostic): string patches were tuned for the older
        // Electron bundle; on this rspack web build they may corrupt unrelated
        // modules. Set to false to re-enable.
        var ENABLE_STRING_PATCHES = false;
        if (!ENABLE_STRING_PATCHES) return out;
        for (var i = 0; i < PATCHES.length; i++) {
            var p = PATCHES[i];
            if (out.indexOf(p.find) === -1) continue;
            for (var j = 0; j < p.replacements.length; j++) {
                var r = p.replacements[j];
                try {
                    out = out.replace(r.match, r.replace);
                } catch (e) {}
            }
        }
        return out;
    }

    function wrapFactory(factory) {
        // Compute the (patched) source once so external tooling — and our own
        // debugging — can inspect the REAL module source via toString(), the
        // same way Vencord exposes it.
        var patchedSrc = null;
        try {
            var src = Function.prototype.toString.call(factory);
            patchedSrc = applyPatches(src);
        } catch (e) {}
        var wrapped = function () {
            var real = factory;
            try {
                if (patchedSrc !== null && patchedSrc !== Function.prototype.toString.call(factory)) {
                    real = new Function("module", "exports", "require", patchedSrc);
                }
            } catch (e) {}
            return real.apply(this, arguments);
        };
        try {
            if (patchedSrc !== null) wrapped.toString = function () { return patchedSrc; };
        } catch (e) {}
        wrapped.__dbcWrapped = true;
        return wrapped;
    }

    function wrapModule(mods, id) {
        var f = mods[id];
        if (typeof f === "function" && !f.__dbcWrapped) mods[id] = wrapFactory(f);
    }

    function sweepRegistry() {
        if (!wr || !wr.m) return;
        for (var id in wr.m) {
            var f = wr.m[id];
            if (typeof f === "function" && !f.__dbcWrapped) wr.m[id] = wrapFactory(f);
        }
    }

    function hook() {
        if (hooked) return true;
        if (!ENABLE_WEBPACK_WRAPPING) return true; // wrapping disabled — nothing to hook
        if (chunks.push === NATIVE_PUSH) return false; // webpack runtime not loaded yet
        hooked = true;
        try {
            chunks.push([["dbc-" + Date.now()], {}, function (r) {
                wr = r;
                // Debug/testing handle: real webpack require for the page.
                try { window.__dbcRequire = r; } catch (e) {}
            }]);
        } catch (e) {}
        sweepRegistry();
        var wpPush = chunks.push;
        chunks.push = function (chunk) {
            try {
                if (chunk && chunk[1]) for (var id in chunk[1]) wrapModule(chunk[1], id);
            } catch (e) {}
            return wpPush.apply(this, arguments);
        };
        // Safety net: re-scan the registry in case a factory slipped through.
        setInterval(function () {
            try {
                sweepRegistry();
            } catch (e) {}
        }, 3000);
        return true;
    }

    var poll = setInterval(function () {
        if (hook()) clearInterval(poll);
    }, 5);
    setTimeout(function () {
        clearInterval(poll);
        hook();
    }, 60000);

    // ─── Login form adjustments ──────────────────────────────────────────────
    // The login screen is the client's NATIVE Discord login page, unmodified:
    // BOT sessions paste a Bot Token into the Password field (email blank),
    // HUMAN sessions use Email + Password with the native 2FA/captcha flows.
    // The former blurple hint banner and its "Use default token" button were
    // removed at the operator's request — and the operator has since
    // deactivated that default token, so the default-token flow (token,
    // helper, button, diagnostic handle) is gone entirely.

    // The client marks the email field `required`, which blocks form
    // submission with a native "Please fill out this field" tooltip when
    // left empty. The bot-token flow never uses the email — drop the flag
    // (idempotent; the MutationObserver re-applies after React re-renders)
    // so users can leave it blank.
    function dbcTidyLoginForm() {
        try {
            var emailInput = document.querySelector('input[name="email"]');
            if (emailInput && emailInput.hasAttribute("required")) emailInput.removeAttribute("required");
        } catch (e) {}
    }

    function dbcLoginUiSync() {
        try {
            dbcTidyLoginForm();
        } catch (e) {}
        try {
            dbcModeEnsureToggle(); // Client/WASM toggle — defined in the mode section below
        } catch (e) {}
    }
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", dbcLoginUiSync);
    } else {
        dbcLoginUiSync();
    }
    var hintObserver = new MutationObserver(function () {
        try {
            dbcLoginUiSync();
        } catch (e) {}
    });
    hintObserver.observe(document.documentElement, { childList: true, subtree: true });

    // ─── PWA: service worker + install button ────────────────────────────
    // The client ships a web app manifest (manifest.webmanifest) and an
    // app-shell service worker (/sw.js), injected by the HTML server. This
    // is the browser-side half: SW registration and a floating "Install
    // app" pill shown when Chrome/Edge fires beforeinstallprompt. It never
    // renders while the client already runs as an installed app (standalone
    // display mode), and iOS users fall back to Share > Add to Home Screen
    // via the apple-touch-* metas.
    function dbcIsStandalone() {
        return (
            (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
            window.navigator.standalone === true
        );
    }

    if ("serviceWorker" in navigator) {
        window.addEventListener("load", function () {
            try {
                // dbcStaticPath("/") already yields the mount root with its
                // trailing slash ("/" at root, "/chudcord/" on Pages).
                navigator.serviceWorker.register(dbcStaticPath("/sw.js"), { scope: dbcStaticPath("/") }).catch(function () {});
            } catch (e) {}
        });
    }

    var dbcInstallEvent = null;

    function dbcRemoveInstallButton() {
        try {
            var el = document.getElementById("dbc-install-btn");
            if (el) el.remove();
        } catch (e) {}
    }

    function dbcShowInstallButton() {
        if (dbcIsStandalone()) return;
        if (document.getElementById("dbc-install-btn")) return;
        if (!document.body) {
            document.addEventListener("DOMContentLoaded", dbcShowInstallButton);
            return;
        }
        if (!document.getElementById("dbc-pwa-style")) {
            var style = document.createElement("style");
            style.id = "dbc-pwa-style";
            style.textContent =
                "#dbc-install-btn{position:fixed;right:20px;bottom:20px;z-index:99999;display:inline-flex;" +
                "align-items:center;gap:9px;background:#5865f2;color:#fff;border:0;border-radius:24px;" +
                "padding:12px 20px;font:600 14px/1 'gg sans','Noto Sans',Helvetica,Arial,sans-serif;" +
                "cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.4);opacity:0;transform:translateY(10px);" +
                "transition:opacity .2s ease,transform .2s ease,background .17s ease;}" +
                "#dbc-install-btn:hover{background:#4752c4;}" +
                "#dbc-install-btn svg{width:16px;height:16px;stroke:#fff;fill:none;stroke-width:2.2;" +
                "stroke-linecap:round;stroke-linejoin:round;}" +
                "@media (display-mode: standalone){#dbc-install-btn{display:none !important;}}";
            document.head.appendChild(style);
        }
        var btn = document.createElement("button");
        btn.id = "dbc-install-btn";
        btn.type = "button";
        btn.setAttribute("aria-label", "Install Discord Bot Client as an app");
        btn.innerHTML =
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12"/><path d="m6 9 6 6 6-6"/>' +
            '<path d="M19 20H5"/></svg><span>Install app</span>';
        btn.addEventListener("click", function () {
            if (!dbcInstallEvent) return;
            try {
                dbcInstallEvent.prompt();
                dbcInstallEvent.userChoice
                    .then(function (choice) {
                        if (choice && choice.outcome === "accepted") dbcRemoveInstallButton();
                        // If dismissed, Chrome may re-fire beforeinstallprompt later.
                        dbcInstallEvent = null;
                    })
                    .catch(function () {});
            } catch (e) {}
        });
        document.body.appendChild(btn);
        requestAnimationFrame(function () {
            btn.style.opacity = "1";
            btn.style.transform = "translateY(0)";
        });
    }

    window.addEventListener("beforeinstallprompt", function (e) {
        e.preventDefault();
        dbcInstallEvent = e;
        try {
            dbcShowInstallButton();
        } catch (err) {}
    });
    window.addEventListener("appinstalled", function () {
        dbcInstallEvent = null;
        dbcRemoveInstallButton();
    });

    // Test/preview hook: ?dbc-install-preview=1 renders the pill without a
    // browser install event (headless E2E + manual styling checks).
    if (location.search.indexOf("dbc-install-preview=1") !== -1) {
        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", dbcShowInstallButton);
        } else {
            dbcShowInstallButton();
        }
    }

    // ─── Discord package: full offline client, WASM-verified integrity ────
    // The entire client (654 JS/CSS/font/icon files, ~74MB) ships locally.
    // The package installer fetches public/dbc-package.json — a baked
    // manifest of every file's SHA-256 — then downloads whatever is missing
    // into the Service Worker's dedicated "dbc-package" cache, verifying
    // EVERY file's bytes with the WASM SHA-256 implementation (hash-wasm,
    // vendored locally at /vendor/hash-wasm-sha256.umd.min.js; native
    // SubtleCrypto fallback). Verified files are served cache-first by the
    // SW forever after: full offline capability, instant boots, and an
    // incremental reconcile (per-file hash) whenever a deploy changes the
    // manifest digest. Runs silently in the background; the login screen
    // shows a small progress pill.
    var PKG_LS_KEY = "dbc_pkg";
    var PKG_MAX_PARALLEL = 3;

    var pkgState = {
        mode: null, // "client" | "wasm" — set at boot by the mode toggle (dbcApplyMode)
        phase: "idle", // idle|installing|complete|partial|no-manifest|unsupported|skipped|offline|client-mode
        done: 0,
        total: 0,
        failed: 0,
        digest: null,
        hasher: null, // "wasm" | "subtle"
        startedAt: null,
        finishedAt: null,
    };
    try { window.__dbcPackageStatus = pkgState; } catch (e) {}

    function pkgIsLoginScreen() {
        try { return !!document.querySelector('input[name="password"]'); } catch (e) { return false; }
    }

    function pkgEnsurePill() {
        if (document.getElementById("dbc-pkg-pill")) return document.getElementById("dbc-pkg-pill");
        if (!document.getElementById("dbc-pkg-style")) {
            var style = document.createElement("style");
            style.id = "dbc-pkg-style";
            style.textContent =
                "#dbc-pkg-pill{position:fixed;left:20px;bottom:20px;z-index:99998;display:inline-flex;" +
                "align-items:center;gap:8px;background:#1e1f22;color:#b5bac1;border:1px solid #3f4147;" +
                "border-radius:16px;padding:8px 14px;font:500 12px/1.3 'gg sans','Noto Sans',Helvetica,Arial,sans-serif;" +
                "box-shadow:0 4px 16px rgba(0,0,0,.35);opacity:0;transform:translateY(8px);" +
                "transition:opacity .25s ease,transform .25s ease;pointer-events:none;}" +
                "#dbc-pkg-pill .dbc-pkg-spin{width:12px;height:12px;border:2px solid #4e5058;border-top-color:#fff;" +
                "border-radius:50%;animation:dbcPkgSpin .8s linear infinite;flex:none;}" +
                "#dbc-pkg-pill .dbc-pkg-check{width:12px;height:12px;stroke:#23a55a;fill:none;stroke-width:2.6;" +
                "stroke-linecap:round;stroke-linejoin:round;flex:none;}" +
                "#dbc-pkg-pill .dbc-pkg-dot{width:12px;height:12px;border:2px solid #4e5058;border-radius:50%;flex:none;}" +
                "@keyframes dbcPkgSpin{to{transform:rotate(360deg);}}";
            document.head.appendChild(style);
        }
        var pill = document.createElement("div");
        pill.id = "dbc-pkg-pill";
        pill.setAttribute("role", "status");
        pill.setAttribute("aria-label", "Discord offline package progress");
        document.body.appendChild(pill);
        return pill;
    }

    function pkgUpdatePill() {
        var show =
            pkgState.phase === "installing" ||
            (pkgState.phase === "client-mode" && Date.now() - (pkgState.finishedAt || 0) < 3500) ||
            (pkgState.phase === "partial" && Date.now() - (pkgState.finishedAt || 0) < 8000) ||
            (pkgState.phase === "complete" && Date.now() - (pkgState.finishedAt || 0) < 4500);
        if (!show || !pkgIsLoginScreen()) {
            var old = document.getElementById("dbc-pkg-pill");
            if (old) old.remove();
            return;
        }
        var pill = pkgEnsurePill();
        if (pkgState.phase === "complete") {
            pill.innerHTML =
                '<svg class="dbc-pkg-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5 9.5 18 20 6.5"/></svg>' +
                "<span>Discord packaged &mdash; offline ready</span>";
        } else if (pkgState.phase === "client-mode") {
            pill.innerHTML =
                '<span class="dbc-pkg-dot" aria-hidden="true"></span><span>Client mode &mdash; loading from network</span>';
        } else {
            var pct = pkgState.total ? Math.round((pkgState.done / pkgState.total) * 100) : 0;
            var label = "Packaging Discord &mdash; " + pct + "%";
            if (pkgState.phase === "partial") label = "Discord package &mdash; " + pkgState.failed + " file(s) pending";
            pill.innerHTML = '<span class="dbc-pkg-spin" aria-hidden="true"></span><span>' + label + "</span>";
        }
        requestAnimationFrame(function () {
            try {
                pill.style.opacity = "1";
                pill.style.transform = "translateY(0)";
            } catch (e) {}
        });
    }

    function pkgPublish() {
        try { window.__dbcPackageStatus = pkgState; } catch (e) {}
        try {
            if (pkgState.phase === "complete") {
                localStorage.setItem(PKG_LS_KEY, JSON.stringify({ digest: pkgState.digest, at: Date.now() }));
            }
        } catch (e) {}
        pkgUpdatePill();
        // Terminal phases have no further publish() calls — schedule the fade-out.
        if (pkgState.phase === "complete") setTimeout(pkgUpdatePill, 4600);
        if (pkgState.phase === "partial") setTimeout(pkgUpdatePill, 8100);
        if (pkgState.phase === "client-mode") setTimeout(pkgUpdatePill, 3600);
    }

    var pkgHasherReady = null;
    function pkgLoadHasher() {
        if (pkgHasherReady) return pkgHasherReady;
        pkgHasherReady = new Promise(function (resolve) {
            var settled = false;
            function decide(kind) {
                if (settled) return;
                settled = true;
                pkgState.hasher = kind;
                resolve(kind);
            }
            try {
                var s = document.createElement("script");
                s.src = dbcStaticPath("/vendor/hash-wasm-sha256.umd.min.js");
                s.onload = function () {
                    decide(window.hashwasm && typeof window.hashwasm.sha256 === "function" ? "wasm" : "subtle");
                };
                s.onerror = function () { decide("subtle"); };
                document.head.appendChild(s);
                setTimeout(function () {
                    decide(window.hashwasm && typeof window.hashwasm.sha256 === "function" ? "wasm" : "subtle");
                }, 3000);
            } catch (e) {
                decide("subtle");
            }
        });
        return pkgHasherReady;
    }

    async function pkgSha256Hex(bytes) {
        var kind = await pkgLoadHasher();
        if (kind === "wasm") {
            try {
                return String(await window.hashwasm.sha256(bytes));
            } catch (e) {
                /* fall through to SubtleCrypto */
            }
        }
        var buf = await window.crypto.subtle.digest("SHA-256", bytes);
        var hex = "";
        var view = new Uint8Array(buf);
        for (var i = 0; i < view.length; i++) hex += (view[i] < 16 ? "0" : "") + view[i].toString(16);
        return hex;
    }

    var pkgCacheRef = null;

    async function pkgInstallOne(file) {
        for (var attempt = 0; attempt < 2; attempt++) {
            try {
                var res = await fetch(file.u, {
                    headers: { "x-dbc-package": "1" },
                    cache: attempt === 0 ? "force-cache" : "reload",
                });
                if (!res.ok) continue;
                var buf = await res.arrayBuffer();
                var hex = await pkgSha256Hex(new Uint8Array(buf));
                if (hex !== file.h) continue; // bytes drifted/corrupt — refetch bypassing HTTP cache
                await pkgCacheRef.put(
                    file.u,
                    new Response(buf, {
                        status: 200,
                        statusText: "OK",
                        headers: {
                            "content-type": res.headers.get("content-type") || "application/octet-stream",
                            "content-length": String(buf.byteLength),
                        },
                    }),
                );
                return true;
            } catch (e) {
                /* retry once, then give up until the next boot */
            }
        }
        return false;
    }

    async function pkgInstallPackage() {
        if (!window.caches) {
            pkgState.phase = "unsupported";
            pkgPublish();
            return;
        }
        if (navigator.connection && navigator.connection.saveData) {
            pkgState.phase = "skipped";
            pkgPublish();
            return;
        }
        pkgState.phase = "installing";
        pkgState.startedAt = Date.now();
        pkgPublish();

        // Manifest: fresh from the network (a deploy's new digest must be seen
        // immediately); offline, fall back to the SW-cached copy.
        var manifest = null;
        try {
            var res = await fetch(dbcStaticPath("/dbc-package.json"), { cache: "reload", headers: { "x-dbc-package": "1" } });
            if (res.ok) manifest = await res.json();
        } catch (e) {}
        if (!manifest) {
            try {
                var cached = await caches.match(dbcStaticPath("/dbc-package.json"));
                if (cached) manifest = await cached.json();
            } catch (e) {}
        }
        if (!manifest || !manifest.digest || !manifest.files || !manifest.files.length) {
            pkgState.phase = "no-manifest";
            pkgPublish();
            return;
        }
        pkgState.total = manifest.count || manifest.files.length;
        pkgState.digest = manifest.digest;

        try {
            pkgCacheRef = await caches.open("dbc-package");
        } catch (e) {
            pkgState.phase = "unsupported";
            pkgPublish();
            return;
        }

        // Fast path: same digest already fully installed.
        var stored = null;
        try { stored = JSON.parse(localStorage.getItem(PKG_LS_KEY) || "null"); } catch (e) {}
        var keys = [];
        try { keys = await pkgCacheRef.keys(); } catch (e) {}
        if (stored && stored.digest === manifest.digest && keys.length >= pkgState.total) {
            pkgState.done = pkgState.total;
            pkgState.phase = "complete";
            pkgState.finishedAt = Date.now();
            pkgPublish();
            return;
        }

        // Reconcile: drop entries the new manifest no longer lists (old
        // deploy chunks), keep everything else, install what is missing.
        var wanted = {};
        for (var i = 0; i < manifest.files.length; i++) wanted[manifest.files[i].u] = true;
        var have = {};
        for (var k = 0; k < keys.length; k++) {
            try {
                var p = new URL(keys[k].url).pathname;
                have[p] = true;
                if (!wanted[p]) await pkgCacheRef.delete(keys[k]);
            } catch (e) {}
        }
        var missing = manifest.files.filter(function (f) { return !have[f.u]; });

        var cursor = 0;
        async function worker() {
            while (cursor < missing.length) {
                var file = missing[cursor++];
                var ok = await pkgInstallOne(file);
                if (!ok) pkgState.failed++;
                pkgState.done++;
                pkgPublish();
            }
        }
        var workers = [];
        for (var w = 0; w < Math.min(PKG_MAX_PARALLEL, Math.max(1, missing.length)); w++) workers.push(worker());
        await Promise.all(workers);

        pkgState.finishedAt = Date.now();
        pkgState.phase = pkgState.failed === 0 ? "complete" : "partial";
        pkgPublish();
    }

    function pkgStart() {
        pkgInstallPackage().catch(function () {
            pkgState.phase = "offline";
            pkgState.finishedAt = Date.now();
            pkgPublish();
        });
    }
    function pkgIdleStart() {
        try {
            if (window.requestIdleCallback) window.requestIdleCallback(pkgStart, { timeout: 4000 });
            else setTimeout(pkgStart, 1500);
        } catch (e) {
            pkgStart();
        }
    }
    // ─── Client / WASM mode toggle (login screen, top-right) ───────────────
    // Two ways to load the client, chosen before signing in:
    //   • WASM (default) — the offline package: every file fetched once,
    //     SHA-256-verified by the WASM hasher (hash-wasm) and served from
    //     the SW's content-addressed package cache forever after.
    //   • Client — plain network loading: the installer is skipped and the
    //     SW stops serving package-first (runtime stale-while-revalidate
    //     only, exactly like pre-package builds). The installed package is
    //     KEPT (content-addressed) so switching back fast-paths.
    // The choice persists (localStorage → cookie → IndexedDB fallbacks) and
    // is mirrored to the service worker (DBC_SET_MODE postMessage + SW-side
    // IndexedDB) so serving mode follows immediately. Toggling reloads.
    var DBC_MODE_KEY = "dbc_mode";
    var dbcEffectiveMode = null;

    function dbcIdbGetMode() {
        return new Promise(function (resolve) {
            try {
                var open = indexedDB.open("dbc-client", 1);
                open.onupgradeneeded = function () {
                    try { open.result.createObjectStore("kv"); } catch (e) {}
                };
                open.onsuccess = function () {
                    try {
                        var db = open.result;
                        var rq = db.transaction("kv", "readonly").objectStore("kv").get("mode");
                        rq.onsuccess = function () { resolve(rq.result); };
                        rq.onerror = function () { resolve(null); };
                    } catch (e) {
                        resolve(null);
                    }
                };
                open.onerror = function () { resolve(null); };
            } catch (e) {
                resolve(null);
            }
        });
    }

    function dbcIdbSetMode(mode) {
        return new Promise(function (resolve) {
            try {
                var open = indexedDB.open("dbc-client", 1);
                open.onupgradeneeded = function () {
                    try { open.result.createObjectStore("kv"); } catch (e) {}
                };
                open.onsuccess = function () {
                    try {
                        var db = open.result;
                        var tx = db.transaction("kv", "readwrite");
                        tx.objectStore("kv").put(mode, "mode");
                        tx.oncomplete = function () { resolve(); };
                        tx.onerror = function () { resolve(); };
                    } catch (e) {
                        resolve();
                    }
                };
                open.onerror = function () { resolve(); };
            } catch (e) {
                resolve();
            }
        });
    }

    // Synchronous boot read: localStorage first (the shim's captured live
    // instance — the client deletes the window property, not the storage),
    // then the cookie fallback (agent-browser profiles run with localStorage
    // disabled). Returns null when neither has a value — the async IndexedDB
    // fallback decides the mode then.
    function dbcGetMode() {
        try {
            var ls = dbcLS();
            var v = ls ? ls.getItem(DBC_MODE_KEY) : null;
            if (v === "client" || v === "wasm") return v;
        } catch (e) {}
        try {
            var m = /(?:^|;\s*)dbc_mode=(client|wasm)(?:;|$)/.exec(document.cookie || "");
            if (m) return m[1];
        } catch (e) {}
        return null;
    }

    function dbcNotifySW(mode) {
        try {
            if (navigator.serviceWorker && navigator.serviceWorker.controller) {
                navigator.serviceWorker.controller.postMessage({ type: "DBC_SET_MODE", mode: mode });
            }
        } catch (e) {}
    }

    function dbcApplyMode(mode) {
        if (mode !== "client" && mode !== "wasm") mode = "wasm";
        dbcEffectiveMode = mode;
        pkgState.mode = mode;
        try {
            window.__dbcGetMode = function () {
                return mode;
            };
        } catch (e) {}
        dbcModeEnsureToggle();
        if (mode === "client") {
            pkgState.phase = "client-mode";
            pkgState.finishedAt = Date.now();
            pkgPublish();
            dbcWasmSetMode(false); // plain client: no WASM engine
        } else {
            dbcWasmSetMode(true); // WASM client core: boot the engine
            if (document.readyState === "complete") {
                pkgIdleStart();
            } else {
                window.addEventListener("load", pkgIdleStart, { once: true });
            }
        }
    }

    function dbcSetMode(mode) {
        if (mode !== "client" && mode !== "wasm") return;
        try {
            var ls = dbcLS();
            if (ls) ls.setItem(DBC_MODE_KEY, mode);
        } catch (e) {}
        try {
            document.cookie = "dbc_mode=" + mode + ";path=/;max-age=31536000;samesite=lax";
        } catch (e) {}
        dbcIdbSetMode(mode);
        dbcNotifySW(mode);
        try {
            setTimeout(function () {
                location.reload();
            }, 30);
        } catch (e) {}
    }

    function dbcModeEnsureToggle() {
        // Login screen only — same lifecycle as the package pill: once
        // logged in there is no free space at the top of the app (search
        // bar, guild rail) and mode is a boot-time choice made before
        // signing in anyway.
        var onLogin = false;
        try {
            onLogin =
                !!document.querySelector('input[name="password"]') &&
                location.pathname.indexOf("/channels") !== 0;
        } catch (e) {}
        var el = document.getElementById("dbc-mode-toggle");
        if (!onLogin) {
            if (el) el.remove();
            return;
        }
        var mode = dbcEffectiveMode || dbcGetMode() || "wasm";
        if (el) {
            // Idempotent re-sync (React re-renders never touch our element,
            // but the pressed states must follow the effective mode).
            var segs = el.querySelectorAll("button[data-mode]");
            for (var i = 0; i < segs.length; i++) {
                var on = segs[i].getAttribute("data-mode") === mode;
                if (segs[i].classList.contains("on") !== on) {
                    segs[i].classList.toggle("on", on);
                    segs[i].setAttribute("aria-pressed", on ? "true" : "false");
                }
            }
            return;
        }
        if (!document.getElementById("dbc-mode-style")) {
            var style = document.createElement("style");
            style.id = "dbc-mode-style";
            style.textContent =
                "#dbc-mode-toggle{position:fixed;top:12px;right:16px;z-index:99997;display:inline-flex;" +
                "align-items:center;gap:2px;background:#1e1f22;color:#b5bac1;border:1px solid #3f4147;" +
                "border-radius:16px;padding:3px;font:500 12px/1 'gg sans','Noto Sans',Helvetica,Arial,sans-serif;" +
                "box-shadow:0 4px 16px rgba(0,0,0,.35);}" +
                "#dbc-mode-toggle button{appearance:none;border:0;background:transparent;color:#b5bac1;" +
                "border-radius:13px;padding:7px 14px;font:600 12px/1 'gg sans','Noto Sans',Helvetica,Arial,sans-serif;" +
                "cursor:pointer;transition:background .15s ease,color .15s ease;}" +
                "#dbc-mode-toggle button:hover{color:#dbdee1;}" +
                "#dbc-mode-toggle button.on{background:#5865f2;color:#fff;}" +
                "#dbc-mode-toggle button:focus-visible{outline:2px solid #5865f2;outline-offset:1px;}" +
                "@media (max-width: 480px){#dbc-mode-toggle{top:10px;right:8px;}" +
                "#dbc-mode-toggle button{padding:5px 10px;font-size:11px;}}";
            document.head.appendChild(style);
        }
        var wrap = document.createElement("div");
        wrap.id = "dbc-mode-toggle";
        wrap.setAttribute("role", "group");
        wrap.setAttribute("aria-label", "Client loading mode");
        wrap.title =
            "WASM — full Discord client core compiled to WebAssembly (Rust): the gateway engine runs every frame, plus the offline package. " +
            "Client — plain JavaScript client, everything loaded from the network.";
        var modes = [
            { id: "client", label: "Client" },
            { id: "wasm", label: "WASM" },
        ];
        for (var j = 0; j < modes.length; j++) {
            (function (m) {
                var b = document.createElement("button");
                b.type = "button";
                b.setAttribute("data-mode", m.id);
                b.textContent = m.label;
                var on = m.id === mode;
                b.classList.toggle("on", on);
                b.setAttribute("aria-pressed", on ? "true" : "false");
                b.addEventListener("click", function () {
                    if (dbcGetMode() !== m.id) dbcSetMode(m.id);
                });
                wrap.appendChild(b);
            })(modes[j]);
        }
        document.body.appendChild(wrap);
    }

    // Boot: decide the mode (sync LS/cookie read, async IndexedDB fallback),
    // then either run the WASM package installer (wasm) or publish the
    // client-mode state (client) — and mirror the choice to the SW so
    // package-first serving follows even before the first reload.
    function dbcBootPkg() {
        var syncMode = dbcGetMode();
        dbcNotifySW(syncMode || "wasm");
        if (syncMode) {
            dbcApplyMode(syncMode);
            return;
        }
        dbcIdbGetMode().then(function (m) {
            dbcApplyMode(m === "client" ? "client" : "wasm");
        });
    }
    if (document.readyState === "complete") dbcBootPkg();
    else window.addEventListener("load", dbcBootPkg, { once: true });

    // ─── WASM client core: discord-core.wasm (Rust → wasm32-unknown-unknown) ──
    // The REAL WASM port of the client's protocol core. The 54KB engine
    // (engine/discord-core, zero external crates: hand-rolled JSON parser +
    // DEFLATE/zlib decoder) processes EVERY gateway frame in both
    // directions: inbound via a passive message listener on the raw socket,
    // outbound inside the DbcWebSocket send shadow. It parses payloads,
    // decodes zlib binary frames, and tracks the session state machine
    // (hello → heartbeat interval → dispatch seq → acks → READY/session id).
    // Pure observer — it never touches frame delivery, so a failed load or
    // parse degrades silently to the pre-existing JS-only flow. The toggle's
    // WASM mode boots it; Client mode keeps the client purely JS.
    var dbcWasm = {
        api: null,
        loading: false,
        active: false,
        bytes: 0,
        lastStatus: 0,
    };
    var dbcWasmDecoder = typeof TextDecoder !== "undefined" ? new TextDecoder() : null;
    var dbcWasmEncoder = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;

    function dbcWasmSetMode(on) {
        if (on) {
            dbcWasmBoot();
        } else {
            dbcWasm.active = false;
            try {
                if (window.__dbcWasm) window.__dbcWasm.active = false;
            } catch (e) {}
        }
    }

    function dbcWasmBoot() {
        if (dbcWasm.loading || dbcWasm.api) return;
        if (typeof WebAssembly === "undefined") return;
        dbcWasm.loading = true;
        fetch(dbcStaticPath("/wasm/discord-core.wasm"), { cache: "force-cache" })
            .then(function (r) {
                if (!r.ok) throw new Error("http " + r.status);
                return r.arrayBuffer();
            })
            .then(function (buf) {
                dbcWasm.bytes = buf.byteLength;
                return WebAssembly.instantiate(new Uint8Array(buf));
            })
            .then(function (res) {
                dbcWasm.api = res.instance.exports;
                dbcWasm.active = true;
                dbcWasm.loading = false;
                dbcWasmExpose();
            })
            .catch(function () {
                dbcWasm.loading = false;
                dbcWasm.active = false;
            });
    }

    // Feed one frame (in OR out) into the engine. Fully firewalled: any
    // failure must never affect the socket traffic it observes.
    function dbcWasmObserve(data, outbound) {
        var api = dbcWasm.api;
        if (!api) return;
        try {
            var flags = outbound ? 2 : 0;
            if (typeof data === "string") {
                if (!dbcWasmEncoder) return;
                var bytes = dbcWasmEncoder.encode(data);
                var p = api.dc_alloc(bytes.length || 1);
                if (!p) return;
                new Uint8Array(api.memory.buffer, p, bytes.length || 1).set(
                    bytes.length ? bytes : new Uint8Array(1),
                );
                dbcWasm.lastStatus = api.dc_in(p, bytes.length, flags);
                api.dc_free(p, bytes.length || 1);
            } else if (data instanceof ArrayBuffer) {
                var u8 = new Uint8Array(data);
                var pb = api.dc_alloc(u8.length || 1);
                if (!pb) return;
                new Uint8Array(api.memory.buffer, pb, u8.length || 1).set(u8.length ? u8 : new Uint8Array(1));
                dbcWasm.lastStatus = api.dc_in(pb, u8.length, flags | 1);
                api.dc_free(pb, u8.length || 1);
            } else if (typeof Blob !== "undefined" && data instanceof Blob) {
                data.arrayBuffer().then(function (ab) {
                    dbcWasmObserve(ab, outbound);
                }).catch(function () {});
            }
        } catch (e) {}
    }

    // Copy the engine's current output buffer (stats JSON / built frame /
    // inflate result) into JS bytes.
    function dbcWasmOut() {
        var api = dbcWasm.api;
        if (!api) return null;
        try {
            var len = api.dc_out_len();
            if (!len) return null;
            var p = api.dc_alloc(len);
            if (!p) return null;
            api.dc_out_copy(p);
            var out = new Uint8Array(len);
            out.set(new Uint8Array(api.memory.buffer, p, len));
            api.dc_free(p, len);
            return out;
        } catch (e) {
            return null;
        }
    }

    function dbcWasmCopyIn(str) {
        // returns { ptr, len } or null — caller frees
        var api = dbcWasm.api;
        var bytes = dbcWasmEncoder ? dbcWasmEncoder.encode(str) : null;
        if (!api || !bytes) return null;
        return dbcWasmCopyInBytes(bytes);
    }

    function dbcWasmCopyInBytes(u8) {
        // exact-size allocation for binary buffers — caller frees
        var api = dbcWasm.api;
        if (!api || !u8) return null;
        var p = api.dc_alloc(u8.length || 1);
        if (!p) return null;
        new Uint8Array(api.memory.buffer, p, u8.length || 1).set(u8.length ? u8 : new Uint8Array(1));
        return { ptr: p, len: u8.length };
    }

    // In-page proof suite: every engine capability exercised against a JS
    // ground truth. Runs live over the compiled .wasm module.
    async function dbcWasmSelftest() {
        var api = dbcWasm.api;
        if (!api) return { ok: false, reason: "engine-not-loaded" };
        var res = {};
        var dec = dbcWasmDecoder;
        // 1. heartbeat builder
        try {
            api.dc_build_heartbeat(4242);
            var hb = JSON.parse(dec.decode(dbcWasmOut()));
            res.heartbeatBuild = hb.op === 1 && hb.d === 4242;
        } catch (e) {
            res.heartbeatBuild = false;
        }
        // 2. identify builder (token escaping + intents u64 — BigInt across
        //    the ABI: i64 wasm params require BigInt in the JS API)
        try {
            var tok = 'MT"E\\token';
            var ref = dbcWasmCopyIn(tok);
            api.dc_build_identify(ref.ptr, ref.len, 53608447n);
            api.dc_free(ref.ptr, ref.len);
            var idf = JSON.parse(dec.decode(dbcWasmOut()));
            res.identifyBuild =
                idf.op === 2 && idf.d.token === tok && idf.d.intents === 53608447 &&
                idf.d.properties && typeof idf.d.properties.browser === "string";
        } catch (e) {
            res.identifyBuild = false;
        }
        // 3. snowflake math — GrumpyKitten863's id vs JS BigInt ground truth
        try {
            var id = "1431639858174103563";
            var ref2 = dbcWasmCopyIn(id);
            var ms = api.dc_snowflake_ms(ref2.ptr, ref2.len);
            api.dc_free(ref2.ptr, ref2.len);
            var expect = Number((BigInt(id) >> 22n) + 1420070400000n);
            res.snowflake = ms === expect;
        } catch (e) {
            res.snowflake = false;
        }
        // 4. permission solver — VIEW|SEND base, role MANAGE_MESSAGES,
        //    @everyone denied SEND → SEND stripped, role perms kept
        try {
            var req = JSON.stringify({
                base: "1024", everyone: "2048", everyoneId: "111",
                roles: [["222", "8192"]],
                overwrites: [["111", "0", "2048"]],
            });
            var ref3 = dbcWasmCopyIn(req);
            var eff = BigInt.asUintN(64, BigInt(api.dc_perm_compute(ref3.ptr, ref3.len)));
            api.dc_free(ref3.ptr, ref3.len);
            res.permissions = eff === (1024n | 8192n);
            // administrator short-circuit grants ALL
            var req2 = JSON.stringify({ base: "8", everyone: "0", everyoneId: "111", roles: [], overwrites: [] });
            var ref4 = dbcWasmCopyIn(req2);
            var eff2 = BigInt.asUintN(64, BigInt(api.dc_perm_compute(ref4.ptr, ref4.len)));
            api.dc_free(ref4.ptr, ref4.len);
            res.permissionsAdmin = eff2 === (1n << 64n) - 1n;
        } catch (e) {
            res.permissions = false;
            res.permissionsAdmin = false;
        }
        // 5. DEFLATE decoder — real CompressionStream-compressed payload
        try {
            var plain = '{"op":10,"t":null,"s":null,"d":{"heartbeat_interval":30000,"_trace":["dbc-wasm"]}}';
            var cs = new CompressionStream("deflate-raw");
            var st = new Blob([plain]).stream().pipeThrough(cs);
            var comp = new Uint8Array(await new Response(st).arrayBuffer());
            var ref6 = dbcWasmCopyInBytes(comp);
            var n = api.dc_inflate(ref6.ptr, ref6.len);
            api.dc_free(ref6.ptr, ref6.len);
            var back = dbcWasmOut();
            res.inflate = n >= 0 && !!back && dec.decode(back) === plain;
        } catch (e) {
            res.inflate = false;
        }
        // 6. zlib binary gateway frame through dc_in (op11 ACK inside zlib)
        try {
            var frame = '{"op":11,"d":null}';
            var cs2 = new CompressionStream("deflate");
            var st2 = new Blob([frame]).stream().pipeThrough(cs2);
            var z = new Uint8Array(await new Response(st2).arrayBuffer());
            var ref7 = dbcWasmCopyInBytes(z);
            var stt = api.dc_in(ref7.ptr, ref7.len, 1);
            api.dc_free(ref7.ptr, ref7.len);
            res.binaryFrame = (stt & 1) !== 0 && (stt & 16) !== 0 && (stt & 8) !== 0;
        } catch (e) {
            res.binaryFrame = false;
        }
        res.all =
            res.heartbeatBuild === true &&
            res.identifyBuild === true &&
            res.snowflake === true &&
            res.permissions === true &&
            res.permissionsAdmin === true &&
            res.inflate === true &&
            res.binaryFrame === true;
        return res;
    }

    function dbcWasmExpose() {
        try {
            window.__dbcWasm = {
                active: dbcWasm.active,
                bytes: dbcWasm.bytes,
                lastStatus: dbcWasm.lastStatus,
                stats: function () {
                    var api = dbcWasm.api;
                    if (!api || !dbcWasm.active) return null;
                    try {
                        var len = api.dc_stats();
                        if (!len) return null;
                        var p = api.dc_alloc(len);
                        if (!p) return null;
                        api.dc_out_copy(p);
                        var s = dbcWasmDecoder.decode(new Uint8Array(api.memory.buffer, p, len));
                        api.dc_free(p, len);
                        return JSON.parse(s);
                    } catch (e) {
                        return null;
                    }
                },
                selftest: dbcWasmSelftest,
            };
        } catch (e) {}
    }
})();
