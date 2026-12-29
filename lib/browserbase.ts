/**
 * Shared Browserbase SDK client singleton.
 *
 * @module lib/browserbase
 */

import Browserbase from "@browserbasehq/sdk";

/** Pre-configured Browserbase client authenticated via `BROWSERBASE_API_KEY`. */
export const bb = new Browserbase({
  apiKey: process.env.BROWSERBASE_API_KEY!,
});
