/* Copyright Elysia © 2025. All rights reserved */

import { Router } from "express";
import Constants from "src/AppCore/Constants";

const app = Router({ mergeParams: true });

app.get("/", (req, res) => {
    res.send(Constants.UserWelcome);
});

// No 404 catch-all here: subpaths (e.g. /profile) must fall through to the
// sibling route files (profile.ts) registered after this one.

export default app;
