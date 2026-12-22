/* Port of DiscordBotClient's /users/@me/settings-proto route.
   The Electron app round-trips settings through IPC to a local database;
   in the web server we keep the same proto merge logic backed by files in
   data/settings/<botId>.json. */
import { FrecencyUserSettings, PreloadedUserSettings } from "discord-protos";
import { Request, Response, Router } from "express";
import fs from "node:fs";
import path from "node:path";
import Util from "src/AppUtils/Utils";

const app = Router({ mergeParams: true });

const STORE_DIR = path.join(process.cwd(), "data", "settings");

function readStore(uid: string): Record<string, string> {
    try {
        return JSON.parse(fs.readFileSync(path.join(STORE_DIR, `${uid}.json`), "utf8"));
    } catch {
        return {};
    }
}

function writeStore(uid: string, data: Record<string, string>) {
    try {
        fs.mkdirSync(STORE_DIR, { recursive: true });
        fs.writeFileSync(path.join(STORE_DIR, `${uid}.json`), JSON.stringify(data), "utf8");
    } catch (err) {
        console.error("settings-proto store write error:", err);
    }
}

async function handleSettings(
    req: Request,
    res: Response,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Proto: { fromBase64: (b64: string) => any; toBase64: (obj: any) => any },
    storeKey: string,
) {
    const uid = Util.getIDFromToken(req.headers.authorization);
    if (!uid) {
        return res.send({ settings: "" });
    }
    try {
        const store = readStore(uid);
        const stored = store[storeKey] || "";
        if (req.method.toUpperCase() === "GET") {
            return res.send({ settings: stored });
        }
        const callback = async (
            reqC: Request<unknown, unknown, { settings?: string; required_data_version?: number }>,
            resC: Response,
        ) => {
            const current = await Proto.fromBase64(stored);
            const decoded = await Proto.fromBase64(reqC.body?.settings || "");
            for (const key of Object.keys(decoded)) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                (current as any)[key] = (decoded as any)[key];
            }
            const base64 = await Proto.toBase64(current);
            store[storeKey] = base64;
            writeStore(uid, store);
            return resC.send({ settings: base64 });
        };
        return Util.getDataFromRequest(req, res, callback);
    } catch (err) {
        console.error(`Error in settings-proto /${storeKey === "preloaded" ? 1 : 2}:`, err);
        if (!res.headersSent) {
            return res.status(500).send({ settings: "" });
        }
    }
}

app.all("/1", (req, res) => handleSettings(req, res, PreloadedUserSettings, "preloaded"));
app.all("/2", (req, res) => handleSettings(req, res, FrecencyUserSettings, "frecency"));

export default app;
