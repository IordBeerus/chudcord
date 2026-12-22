/* Copyright Elysia © 2025. All rights reserved */

import { Router } from "express";

const app = Router({ mergeParams: true });

// Accept the join like the real API (204 No Content). The previous 403 kept
// the client stuck in "preview mode" (member bar hidden, no op37 member-list
// subscription), which made guild-side e2e verification impossible.
app.put("/", (_req, res) => {
    res.status(204).send();
});

export default app;
