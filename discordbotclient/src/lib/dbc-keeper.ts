/*
 * dbc-keeper — boot-time adoption of the backend mini services.
 *
 * Runs once per Next.js server process boot (via instrumentation.ts).
 *
 * Why this exists: ad-hoc sandbox shells (lint/test/agent calls) run in
 * ephemeral PID namespaces — any background process they spawn is reaped the
 * moment the shell exits, so a mini service started by hand never survives.
 * The Next dev server, however, lives in the root namespace for the whole
 * session. Adopting the services from here makes them children of that
 * persistent process tree — and in the published deployment the same checks
 * double as self-healing: if a packaged service ever exits, the Next server
 * restarts it on the next boot.
 *
 * Port ownership (dev AND published):
 *   3032 — discord-gateway-pipe (WS relay)      entry: bun --hot index.ts
 *   3033 — discord-server (mock REST + HTML)    entry: bash supervisor.sh
 *                                                 (loops `bun run dev` forever,
 *                                                  so crashes self-heal)
 */
import net from "node:net";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PIPE_PORT = 3032;
const REST_PORT = 3033;

function portOpen(port: number): Promise<boolean> {
    return new Promise(resolve => {
        const socket = net.createConnection({ port, host: "127.0.0.1" });
        const done = (open: boolean) => {
            socket.destroy();
            resolve(open);
        };
        socket.once("connect", () => done(true));
        socket.once("error", () => done(false));
        socket.setTimeout(1500, () => done(false));
    });
}

/** First existing dir among candidates, else null. */
function findDir(...candidates: string[]): string | null {
    for (const dir of candidates) {
        try {
            if (fs.existsSync(dir)) return dir;
        } catch {
            // keep looking
        }
    }
    return null;
}

function spawnDetached(cmd: string, args: string[], cwd: string): number | undefined {
    const child = spawn(cmd, args, { cwd, detached: true, stdio: "ignore" });
    child.unref();
    return child.pid;
}

export async function runKeeper(): Promise<void> {
    // Guard against double registration across dev hot reloads.
    const g = globalThis as { __dbcKeeperRan?: boolean };
    if (g.__dbcKeeperRan) return;
    g.__dbcKeeperRan = true;

    const cwd = process.cwd();
    // Dev sandbox cwd = project root; published Next standalone cwd = next-service-dist.
    const root = fs.existsSync(path.join(cwd, "mini-services")) ? cwd : path.dirname(cwd);

    const ensureAll = async () => {
        try {
            // ── discord-server (mock REST, 3033) ─────────────────────────
            if (!(await portOpen(REST_PORT))) {
                const dir = findDir(
                    path.join(root, "mini-services", "discord-server"),
                    path.join(root, "discord-server"),
                );
                if (dir && fs.existsSync(path.join(dir, "supervisor.sh"))) {
                    const pid = spawnDetached("bash", ["supervisor.sh"], dir);
                    console.log(`[dbc-keeper] REST :${REST_PORT} was DOWN — spawned supervisor (pid ${pid}) in ${dir}`);
                } else {
                    console.log(`[dbc-keeper] REST :${REST_PORT} down but no discord-server sources found — skipping`);
                }
            }

            // ── discord-gateway-pipe (WS relay, 3032) ────────────────────
            if (!(await portOpen(PIPE_PORT))) {
                const dir = findDir(
                    path.join(root, "mini-services", "discord-gateway-pipe"),
                    path.join(root, "discord-gateway-pipe"),
                );
                if (dir && fs.existsSync(path.join(dir, "index.ts"))) {
                    const pid = spawnDetached("bun", ["--hot", "index.ts"], dir);
                    console.log(`[dbc-keeper] WS :${PIPE_PORT} was DOWN — spawned pipe (pid ${pid}) in ${dir}`);
                } else {
                    console.log(`[dbc-keeper] WS :${PIPE_PORT} down but no pipe sources found — skipping`);
                }
            }
        } catch (err) {
            console.error("[dbc-keeper] failed:", err);
        }
    };

    // Boot check + a periodic sweep: a hot-reload bind race (EADDRINUSE) can
    // take a service down long after boot; adopt it again within a minute.
    await ensureAll();
    const t = setInterval(() => void ensureAll(), 60_000);
    // Never hold the Next process open on this timer alone.
    if (typeof t.unref === "function") t.unref();
}

void runKeeper();
