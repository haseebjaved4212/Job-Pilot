/**
 * InsForge SSR session refresh endpoint (`POST /api/auth/refresh`).
 *
 * Delegates token rotation and cookie updates to `@insforge/sdk/ssr`.
 *
 * @module app/api/auth/refresh/route
 */

import { createRefreshAuthRouter } from "@insforge/sdk/ssr";

/** Handles session refresh requests from the browser InsForge client. */
export const { POST } = createRefreshAuthRouter();
