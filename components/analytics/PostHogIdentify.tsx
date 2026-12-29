"use client";

/**
 * Client-side PostHog user identification helper.
 *
 * @module components/analytics/PostHogIdentify
 */

import { useEffect } from "react";

import { identifyPostHogUser } from "@/lib/posthog-client";

type Props = {
  userId: string;
};

/**
 * Identifies the authenticated user in PostHog on mount or when `userId` changes.
 * Renders nothing to the DOM.
 *
 * @param props.userId - Authenticated user ID.
 */
export function PostHogIdentify({ userId }: Props) {
  useEffect(() => {
    identifyPostHogUser(userId);
  }, [userId]);

  return null;
}
