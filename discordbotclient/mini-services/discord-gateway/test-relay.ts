// E2E test for the gateway relay (run: bun mini-services/discord-gateway/test-relay.ts)
import { io, type Socket } from "socket.io-client";

const [token, expect] = process.argv.slice(2); // expect: "error" | "ready"
const socket: Socket = io("http://localhost:3031", { path: "/", transports: ["websocket"], timeout: 8000 });
let done = false;

const finish = (ok: boolean, msg: string) => {
  if (done) return;
  done = true;
  console.log(`${ok ? "PASS" : "FAIL"}: ${msg}`);
  socket.disconnect();
  process.exit(ok ? 0 : 1);
};

setTimeout(() => finish(false, "timeout waiting for gateway result"), 20_000);

socket.on("connect", () => {
  console.log("relay connected");
  socket.emit("gw:start", { sessionKey: `test-${Date.now()}`, token, intents: 0 });
});
socket.on("connect_error", (e) => finish(false, `connect_error: ${e.message}`));
socket.on("gw:status", (p) => console.log("status:", JSON.stringify(p)));
socket.on("gw:error", (p) => {
  if (expect === "error") finish(true, `got error as expected: ${p?.message}`);
  else finish(false, `unexpected error: ${p?.message}`);
});
socket.on("gw:dispatch", (p) => {
  if (p?.t === "READY") {
    const user = (p.d as { user?: { username?: string } })?.user;
    if (expect === "ready") finish(true, `READY as ${user?.username ?? "?"} (session ${String((p.d as { session_id?: string })?.session_id).slice(0, 8)}...)`);
    else finish(false, `unexpected READY`);
  }
});
