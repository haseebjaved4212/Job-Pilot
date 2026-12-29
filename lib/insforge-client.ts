"use client";

/**
 * Browser-side InsForge SSR client configured to refresh sessions via `/api/auth/refresh`.
 *
 * @module lib/insforge-client
 */

import { createBrowserClient } from "@insforge/sdk/ssr";

/** Shared InsForge client instance for Client Components. */
export const insforge = createBrowserClient({
  refreshUrl: "/api/auth/refresh",
});
