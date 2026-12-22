// Web shim for the `electron` module — used by the ported DiscordBotClient
// API server so its source code stays 100% verbatim. Electron APIs that only
// make sense on the desktop are implemented as browser-server equivalents or
// safe no-ops.
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";

const SERVICE_ROOT = process.cwd();
const APP_VERSION = "3.9.3";

export const net = {
    isOnline: () => true,
    // Electron's net.fetch — plain undici/fetch in the server runtime.
    fetch: ((input: any, init?: any) => globalThis.fetch(input as any, init)) as typeof fetch,
    // Electron's net.request — node http/https ClientRequest has the same
    // event/stream API the ported Util.proxy expects (setHeader, on("response"),
    // write/end/pipe, streaming response events).
    request: (opts: { method?: string; url?: string; [key: string]: unknown }) => {
        const url = new URL(String(opts.url));
        const transport = url.protocol === "http:" ? http : https;
        return transport.request(url, { method: opts.method || "GET" });
    },
};

export const app = {
    getVersion: () => APP_VERSION,
    getAppPath: () => SERVICE_ROOT,
    getPath: (name: string) => {
        const dir = path.join(SERVICE_ROOT, "data", name);
        try {
            fs.mkdirSync(dir, { recursive: true });
        } catch {}
        return dir;
    },
    isReady: () => true,
    isPackaged: false,
};

export const dialog = {
    showErrorBox: (title: string, content: string) => {
        console.error(`[dialog:showErrorBox] ${title}: ${content}`);
    },
};

export const nativeImage = {
    createFromPath: (_p: string) => ({
        resize: (_opts?: unknown) => ({}),
        toDataURL: () => "",
        toPNG: () => Buffer.alloc(0),
    }),
};

export const ipcMain = {
    on: () => undefined,
    once: () => undefined,
    handle: () => undefined,
    removeListener: () => undefined,
    removeAllListeners: () => undefined,
    emit: () => false,
};

export class IpcMainEvent {}

export const session = {
    fetch: ((input: any, init?: any) => globalThis.fetch(input as any, init)) as typeof fetch,
};

export const shell = {
    openExternal: async (url: string) => {
        console.log(`[shell:openExternal] ${url}`);
    },
};

export const protocol = { registerFileProtocol: () => true };

export default { net, app, dialog, nativeImage, ipcMain, IpcMainEvent, session, shell, protocol };
