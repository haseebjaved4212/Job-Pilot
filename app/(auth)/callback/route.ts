/**
 * OAuth PKCE callback route handler (`/callback`).
 *
 * Exchanges the provider's `insforge_code` and stored PKCE code verifier for
 * InsForge session tokens, sets HTTP-only auth cookies, and redirects to
 * `/dashboard` (complete profile) or `/profile` (incomplete profile).
 *
 * @module app/(auth)/callback/route
 */

import { NextRequest, NextResponse } from "next/server";
import {
  clearAuthCookies,
  createServerClient,
  setAuthCookies,
} from "@insforge/sdk/ssr";

const verifierCookieName = "jobpilot_oauth_code_verifier";

type ProfileCompletionRow = {
  is_complete: boolean | null;
};

/**
 * Determines the post-login destination based on whether the user's profile is complete.
 *
 * @param userId - Authenticated user ID.
 * @param accessToken - Freshly exchanged InsForge access token.
 * @returns `"/dashboard"` when `is_complete` is `true`, otherwise `"/profile"`.
 */
async function getRedirectPath(userId: string, accessToken: string): Promise<string> {
  const insforge = createServerClient({ accessToken });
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

/**
 * Handles the OAuth redirect callback (`GET /callback`).
 *
 * Clears the temporary `jobpilot_oauth_code_verifier` cookie in all branches.
 * On missing/invalid params or exchange failure, clears auth cookies and
 * redirects to `/login?error=callback`.
 *
 * @param request - Incoming redirect request with `insforge_code` or `error` query params.
 * @returns Redirect response to `/dashboard`, `/profile`, or `/login?error=callback`.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const loginUrl = new URL("/login", request.url);

  try {
    const callbackError = request.nextUrl.searchParams.get("error");
    const code = request.nextUrl.searchParams.get("insforge_code");
    const codeVerifier = request.cookies.get(verifierCookieName)?.value;

    if (callbackError || !code || !codeVerifier) {
      loginUrl.searchParams.set("error", "callback");
      const response = NextResponse.redirect(loginUrl);
      response.cookies.delete(verifierCookieName);
      clearAuthCookies(response.cookies);
      return response;
    }

    const insforge = createServerClient();
    const { data, error } = await insforge.auth.exchangeOAuthCode(
      code,
      codeVerifier,
    );

    if (error || !data?.accessToken || !data.user) {
      console.error("[auth/callback]", error);
      loginUrl.searchParams.set("error", "callback");
      const response = NextResponse.redirect(loginUrl);
      response.cookies.delete(verifierCookieName);
      clearAuthCookies(response.cookies);
      return response;
    }

    const redirectPath = await getRedirectPath(data.user.id, data.accessToken);
    const response = NextResponse.redirect(new URL(redirectPath, request.url));
    response.cookies.delete(verifierCookieName);
    setAuthCookies(response.cookies, {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });

    return response;
  } catch (error) {
    console.error("[auth/callback]", error);
    loginUrl.searchParams.set("error", "callback");
    const response = NextResponse.redirect(loginUrl);
    response.cookies.delete(verifierCookieName);
    clearAuthCookies(response.cookies);
    return response;
  }
}
