// One-shot probe: verifies the pipe's role-hierarchy member list synthesis
// end-to-end (identify → op37 with ranges → GUILD_MEMBER_LIST_UPDATE groups).
// Requires the test gateway mock marker (/tmp/dbc-pipe-mock).
import fs from "node:fs";

const WS_URL = "ws://127.0.0.1:3032/gateway?v=9&encoding=json";
const GUILD_ID = "9001";
const CHANNEL_ID = "9002";

if (!fs.existsSync("/tmp/dbc-pipe-mock")) {
    console.error("probe: /tmp/dbc-pipe-mock missing — test mock not active");
    process.exit(2);
}

const ws = new WebSocket(WS_URL);
const seen = [];
let identified = false;
let done = false;

const finish = (code, msg) => {
    if (done) return;
    done = true;
    console.log(msg);
    try { ws.close(); } catch {}
    setTimeout(() => process.exit(code), 100);
};

const timeout = setTimeout(() => finish(1, "probe: TIMEOUT — no member list update"), 12000);

ws.onopen = () => {};
ws.onmessage = (ev) => {
    const frame = JSON.parse(String(ev.data));
    if (frame.op === 10) {
        // HELLO → identify (testMode fixture bot)
        ws.send(JSON.stringify({
            op: 2,
            d: { token: "probe.token.value", properties: { os: "linux", browser: "probe" } },
        }));
        return;
    }
    if (frame.op === 0 && frame.t === "READY" && !identified) {
        identified = true;
        // subscribe to the member list exactly like the web client does
        ws.send(JSON.stringify({
            op: 37,
            d: { subscriptions: { [GUILD_ID]: { typing: true, activities: true, threads: true, channels: { [CHANNEL_ID]: [[0, 99]] } } } },
        }));
        return;
    }
    if (frame.op === 0 && frame.t === "GUILD_MEMBER_LIST_UPDATE") {
        clearTimeout(timeout);
        const groups = frame.d.groups ?? [];
        const placement = [];
        for (const op of frame.d.ops ?? []) {
            if (op.op !== "SYNC") continue;
            let currentGroup = null;
            for (const item of op.items ?? []) {
                if (item.group) currentGroup = item.group;
                else if (item.member) placement.push(`${currentGroup?.id} :: ${item.member.user?.username} (${item.member.presence?.status ?? "?"})`);
            }
        }
        finish(0, [
            "probe: GUILD_MEMBER_LIST_UPDATE received",
            `groups: ${JSON.stringify(groups)}`,
            `online_count=${frame.d.online_count} member_count=${frame.d.member_count}`,
            "rows:",
            ...placement.map(p => `  ${p}`),
        ].join("\n"));
    }
    seen.push(frame.t ?? `op${frame.op}`);
};

ws.onerror = () => finish(1, "probe: websocket error");
