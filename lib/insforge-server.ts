/**
 * Factory for creating a cookie-bound InsForge client in server contexts.
 *
 * @module lib/insforge-server
 */

import { cookies } from "next/headers";
import { createServerClient } from "@insforge/sdk/ssr";

/**
 * Creates a per-request InsForge SSR client hydrated with the current
 * Next.js request cookies.
 */
export async function createInsforgeServer() {
  return createServerClient({
    cookies: await cookies(),
  });
}
