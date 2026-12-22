/*
 * Next.js instrumentation hook (runs once per server process boot).
 * Thin edge-safe wrapper — all Node.js logic lives in lib/dbc-keeper, which
 * is only imported when running on the Node.js runtime (the Edge bundle
 * never executes it and must not trace node: builtins).
 */
export async function register() {
    if (process.env.NEXT_RUNTIME === "nodejs") {
        await import("./lib/dbc-keeper");
    }
}
