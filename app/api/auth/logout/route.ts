/**
 * Sign-out route handler (`/api/auth/logout`).
 *
 * @module app/api/auth/logout/route
 */

import { NextRequest, NextResponse } from "next/server";
import { clearAuthCookies, createServerClient } from "@insforge/sdk/ssr";

/**
 * Signs out the current InsForge session, clears HTTP-only auth cookies, and
 * redirects to `/login`.
 *
 * Cookies are cleared even if the upstream `signOut()` call throws so the
 * browser always ends in a logged-out state.
 *
 * @param request - Incoming logout request carrying auth cookies.
 * @returns Redirect response to `/login`.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const insforge = createServerClient({
      cookies: request.cookies,
    });

    await insforge.auth.signOut();
  } catch (error) {
    console.error("[auth/logout]", error);
  }

  const response = NextResponse.redirect(new URL("/login", request.url));
  clearAuthCookies(response.cookies);

  return response;
}
