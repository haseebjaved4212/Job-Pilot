/**
 * Server-side authentication and post-login redirect helpers.
 *
 * @module lib/auth
 */

import { redirect } from "next/navigation";

import { createInsforgeServer } from "@/lib/insforge-server";

type ProfileCompletionRow = {
  is_complete: boolean | null;
};

/**
 * Returns the currently authenticated InsForge user, or `null` when signed out
 * or if the session lookup fails.
 */
export async function getCurrentUser() {
  const insforge = await createInsforgeServer();
  const { data, error } = await insforge.auth.getCurrentUser();

  if (error || !data.user) {
    return null;
  }

  return data.user;
}

/**
 * Returns the authenticated user or triggers a Next.js redirect to `/login`.
 *
 * @remarks Keep calls outside `try/catch` blocks so Next.js's `NEXT_REDIRECT`
 * throw is not swallowed.
 */
export async function requireUser() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}

/**
 * Determines where to redirect a signed-in user based on profile completion.
 *
 * @param userId - Authenticated user ID.
 * @returns `"/dashboard"` if `profiles.is_complete` is `true`, otherwise `"/profile"`.
 */
export async function getPostLoginRedirectPath(userId: string): Promise<string> {
  const insforge = await createInsforgeServer();
  const { data, error } = await insforge.database
    .from("profiles")
    .select("is_complete")
    .eq("id", userId)
    .maybeSingle<ProfileCompletionRow>();

  if (error || !data?.is_complete) {
    return "/profile";
  }

  return "/dashboard";
}
