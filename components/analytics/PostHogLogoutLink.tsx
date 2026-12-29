"use client";

/**
 * Logout link wrapper that resets PostHog identity before signing out.
 *
 * @module components/analytics/PostHogLogoutLink
 */

import Link from "next/link";
import type { ReactNode } from "react";

import { resetPostHogUser } from "@/lib/posthog-client";

type Props = {
  children: ReactNode;
  className: string;
};

/**
 * Renders a non-prefetched link to `/api/auth/logout` that clears the active
 * PostHog user session on click.
 *
 * @param props.children - Link label or elements.
 * @param props.className - Tailwind classes applied to the anchor.
 */
export function PostHogLogoutLink({ children, className }: Props) {
  return (
    <Link
      href="/api/auth/logout"
      prefetch={false}
      className={className}
      onClick={() => {
        resetPostHogUser();
      }}
    >
      {children}
    </Link>
  );
}
