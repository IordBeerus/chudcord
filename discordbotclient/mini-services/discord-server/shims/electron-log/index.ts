// Web shim for `electron-log` — routes scoped loggers to console.
type Level = "log" | "info" | "warn" | "error" | "debug";

function makeScope(scopeName: string) {
    const write = (level: Level) => (...args: unknown[]) => {
        const method = level === "debug" ? "log" : level;
        // eslint-disable-next-line no-console
        console[method](`[${scopeName}]`, ...args);
    };
    return {
        log: write("log"),
        info: write("info"),
        warn: write("warn"),
        error: write("error"),
        debug: write("debug"),
    };
}

export function scope(name: string) {
    return makeScope(name);
}

export default {
    scope,
    ...makeScope("electron-log"),
};
