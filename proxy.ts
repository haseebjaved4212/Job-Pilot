/**
 * Next.js 16 request proxy for session refresh and route protection.
 *
 * Runs before matched protected routes (`/dashboard`, `/profile`, `/find-jobs`),
 * refreshes the InsForge SSR session via cookies, and redirects unauthenticated
 * visitors to `/login?next=<pathname>`.
 *
 * @module proxy
 */

import { NextRequest, NextResponse } from "next/server";
import type { ResponseCookies } from "next/dist/server/web/spec-extension/cookies";
import type { RequestCookies } from "next/dist/server/web/spec-extension/cookies";
import { updateSession } from "@insforge/sdk/ssr";
import type { CookieOptions, CookieStore } from "@insforge/sdk/ssr";

/**
 * Adapts Next.js `RequestCookies` or `ResponseCookies` to the `CookieStore`
 * interface expected by `@insforge/sdk/ssr`'s `updateSession`.
 *
 * @param cookies - Next.js request or response cookie container.
 */
function createCookieStoreAdapter(
  cookies: RequestCookies | ResponseCookies,
): CookieStore {
  function setCookie(
    name: string,
    value: string,
    options?: CookieOptions,
  ): unknown;
  function setCookie(
    options: { name: string; value: string } & CookieOptions,
  ): unknown;
  function setCookie(
    nameOrOptions: string | ({ name: string; value: string } & CookieOptions),
    value?: string,
    options?: CookieOptions,
  ): unknown {
    if (typeof nameOrOptions === "string") {
      cookies.set({ name: nameOrOptions, value: value ?? "", ...options });
      return;
    }

    cookies.set(nameOrOptions);
    return undefined;
  }

  function deleteCookie(name: string): unknown;
  function deleteCookie(options: { name: string } & CookieOptions): unknown;
  function deleteCookie(
    nameOrOptions: string | ({ name: string } & CookieOptions),
  ): unknown {
    cookies.delete(
      typeof nameOrOptions === "string" ? nameOrOptions : nameOrOptions.name,
    );
    return undefined;
  }

  return {
    get: (name: string) => cookies.get(name),
    set: setCookie,
    delete: deleteCookie,
  };
}

/**
 * Refreshes the user's InsForge session and guards protected app routes.
 *
 * @param request - Incoming Next.js request for a matched route.
 * @returns Continued response with refreshed auth cookies, or redirect to `/login`.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const response = NextResponse.next({ request });
  const session = await updateSession({
    requestCookies: createCookieStoreAdapter(request.cookies),
    responseCookies: createCookieStoreAdapter(response.cookies),
  });

  if (!session.accessToken) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

/** Route patterns protected by {@link proxy}. */
export const config = {
  matcher: ["/dashboard/:path*", "/profile/:path*", "/find-jobs/:path*"],
};