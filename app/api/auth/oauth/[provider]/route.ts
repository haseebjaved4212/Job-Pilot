/**
 * Dynamic OAuth PKCE initiator route (`/api/auth/oauth/[provider]`).
 *
 * Supports `"google"` and `"github"` providers via InsForge Auth.
 *
 * @module app/api/auth/oauth/[provider]/route
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@insforge/sdk/ssr";

const allowedProviders = new Set(["google", "github"]);
const verifierCookieName = "jobpilot_oauth_code_verifier";

type RouteContext = {
  params: Promise<{
    provider: string;
  }>;
};

/**
 * Starts the OAuth PKCE sign-in flow for the requested provider (`GET /api/auth/oauth/[provider]`).
 *
 * Validates the provider against the allowlist, requests an authorization URL
 * and PKCE code verifier from InsForge, stores the verifier in a 10-minute
 * HTTP-only cookie (`jobpilot_oauth_code_verifier`), and redirects to the
 * provider. Redirects back to `/login?error=provider|oauth` on failure.
 *
 * @param request - Incoming OAuth initiation request.
 * @param context - Dynamic route params containing the OAuth `provider` slug.
 * @returns Redirect response to the OAuth provider or `/login` on error.
 */
export async function GET(
  request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  const loginUrl = new URL("/login", request.url);

  try {
    const { provider } = await context.params;
    const normalizedProvider = provider.toLowerCase();

    if (!allowedProviders.has(normalizedProvider)) {
      loginUrl.searchParams.set("error", "provider");
      return NextResponse.redirect(loginUrl);
    }

    const callbackUrl = new URL("/callback", request.nextUrl.origin);
    const insforge = createServerClient();
    const { data, error } = await insforge.auth.signInWithOAuth(
      normalizedProvider,
      {
        redirectTo: callbackUrl.toString(),
        skipBrowserRedirect: true,
      },
    );

    if (error || !data.url || !data.codeVerifier) {
      console.error("[auth/oauth]", error);
      loginUrl.searchParams.set("error", "oauth");
      return NextResponse.redirect(loginUrl);
    }

    const response = NextResponse.redirect(data.url);
    response.cookies.set(verifierCookieName, data.codeVerifier, {
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      path: "/",
      maxAge: 60 * 10,
    });

    return response;
  } catch (error) {
    console.error("[auth/oauth]", error);
    loginUrl.searchParams.set("error", "oauth");
    return NextResponse.redirect(loginUrl);
  }
}
