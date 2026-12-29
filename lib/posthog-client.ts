"use client";

/**
 * Browser-side PostHog initialization and user-session helpers.
 *
 * @module lib/posthog-client
 */

import posthog from "posthog-js";

/** Resolves the public PostHog project key from supported env variable names. */
function getPostHogKey(): string | undefined {
  return (
    process.env.NEXT_PUBLIC_POSTHOG_KEY ??
    process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN
  );
}

/**
 * Initializes `posthog-js` in the browser when a public key is configured.
 * Enables pageview and exception capture, and turns on debug logging in dev.
 */
export function initPostHog(): void {
  const key = getPostHogKey();
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com";

  if (!key || typeof window === "undefined") {
    return;
  }

  posthog.init(key, {
    api_host: host,
    capture_pageview: true,
    capture_exceptions: true,
    debug: process.env.NODE_ENV === "development",
  });
}

/**
 * Associates subsequent browser events with the authenticated user ID.
 * No-op when PostHog is unconfigured.
 *
 * @param userId - Authenticated user ID.
 */
export function identifyPostHogUser(userId: string): void {
  if (!getPostHogKey()) {
    return;
  }

  posthog.identify(userId, { userId });
}

/**
 * Clears the active PostHog distinct ID on logout.
 * No-op when PostHog is unconfigured.
 */
export function resetPostHogUser(): void {
  if (!getPostHogKey()) {
    return;
  }

  posthog.reset();
}
