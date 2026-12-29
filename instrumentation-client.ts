/**
 * Next.js client instrumentation entry point.
 *
 * Initializes browser-side PostHog analytics on app startup, catching errors
 * so telemetry failures never prevent the application from hydrating.
 *
 * @module instrumentation-client
 */

import { initPostHog } from "@/lib/posthog-client";

try {
  initPostHog();
} catch (error) {
  console.error("[instrumentation-client]", error);
}