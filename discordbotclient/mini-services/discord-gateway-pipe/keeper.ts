// keeper.ts — ensure the discord-server mini service (mock REST, :3033) is
// running. Spawned from the gateway-pipe's boot because ad-hoc sandbox shells
// run in ephemeral PID namespaces: a discord-server started by hand from a
// shell is reaped the moment that shell exits, while the pipe (booted by the
 // sandbox bootstrap) persists for the whole session and hot-reloads on file
// changes — so this check re-runs on every reload and re-adopts the REST
// server if it ever dies. In the published deployment start.sh owns the
// discord-server and the port check simply no-ops.
import net from "node:net";
import { spawn } from "node:child_process";
import path from "node:path";

const REST_PORT = 3033;

export function ensureDiscordServerUp(): void {
    const g = globalThis as { __dbcDiscordServerKeeperLast?: number };
    // Debounce hot-reload storms: at most one check/spawn per 10s.
    if (g.__dbcDiscordServerKeeperLast && Date.now() - g.__dbcDiscordServerKeeperLast < 10_000) return;
    g.__dbcDiscordServerKeeperLast = Date.now();

    const socket = net.createConnection({ port: REST_PORT, host: "127.0.0.1" });
    const finish = (open: boolean) => {
        socket.destroy();
        if (open) return; // already up — nothing to do
        const serviceDir = path.resolve(import.meta.dir, "..", "discord-server");
        try {
            const child = spawn("bash", ["supervisor.sh"], {
                cwd: serviceDir,
                detached: true,
                stdio: "ignore",
            });
            child.unref();
            console.log(`[keeper] discord-server was DOWN — spawned supervisor (pid ${child.pid}) from ${serviceDir}`);
        } catch (err) {
            console.error("[keeper] failed to spawn discord-server supervisor:", err);
        }
    };
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
    socket.setTimeout(1500, () => finish(false));
}
