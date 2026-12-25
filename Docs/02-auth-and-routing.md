# Authentication and Route Protection

Job Pilot uses InsForge SSR OAuth PKCE authentication backed by HTTP-only cookies. No passwords are stored or handled by the application itself.

## Involved Files

- `proxy.ts`: Next.js 16 request proxy guarding protected routes.
- `app/(auth)/login/page.tsx`: Public login page (redirects signed-in users via `getPostLoginRedirectPath`).
- `components/auth/LoginCard.tsx`: Renders Google and GitHub sign-in buttons linking to `/api/auth/oauth/google` and `/api/auth/oauth/github`.
- `app/api/auth/oauth/[provider]/route.ts`: Starts the PKCE OAuth handshake and sets the temporary `jobpilot_oauth_code_verifier` cookie.
- `app/(auth)/callback/route.ts`: Exchanges `insforge_code` + verifier for session tokens and sets auth cookies.
- `app/api/auth/logout/route.ts`: Clears auth cookies via InsForge SSR SDK.
- `app/api/auth/refresh/route.ts`: Exposes InsForge SSR session refresh handler.
- `components/analytics/PostHogLogoutLink.tsx`: Resets PostHog identity on logout click before navigating to `/api/auth/logout`.
- `lib/auth.ts`: Server helpers (`getCurrentUser`, `requireUser`, `getPostLoginRedirectPath`).
- `lib/insforge-server.ts`: Builds a per-request InsForge server client using `next/headers` cookies.

## End-to-End OAuth PKCE Flow

```mermaid
sequenceDiagram
  actor User
  participant LoginCard as LoginCard.tsx
  participant OAuth as /api/auth/oauth/[provider]
  participant InsForge as InsForge Auth
  participant Callback as (auth)/callback/route.ts
  participant DB as public.profiles

  User->>LoginCard: Clicks Google or GitHub
  LoginCard->>OAuth: GET /api/auth/oauth/google (or github)
  OAuth->>InsForge: signInWithOAuth(provider, { redirectTo: /callback, skipBrowserRedirect: true })
  InsForge-->>OAuth: { url, codeVerifier }
  OAuth-->>User: 302 Redirect to provider + Set-Cookie jobpilot_oauth_code_verifier (10 min, HttpOnly)
  User->>InsForge: Approves OAuth login
  InsForge-->>Callback: GET /callback?insforge_code=...
  Callback->>InsForge: exchangeOAuthCode(code, codeVerifier)
  InsForge-->>Callback: { accessToken, refreshToken, user }
  Note over DB: Trigger on_auth_user_created auto-inserts row in public.profiles
  Callback->>DB: SELECT is_complete FROM profiles WHERE id = user.id
  Callback-->>User: Delete verifier cookie + setAuthCookies + redirect to /dashboard or /profile
```

## How Route Protection Works (`proxy.ts`)

`proxy.ts` matches these route prefixes:

```ts
export const config = {
  matcher: ["/dashboard/:path*", "/profile/:path*", "/find-jobs/:path*"],
};
```

For every request matching those paths:

1. Creates a `CookieStore` adapter wrapping Next.js `request.cookies` and `response.cookies`.
2. Calls `updateSession(...)` from `@insforge/sdk/ssr` to refresh tokens if needed.
3. If `session.accessToken` is missing, redirects to `/login?next=<original-pathname>`.
4. Otherwise passes the request through with refreshed cookies attached.

In addition, Server Components and API routes call helpers from `lib/auth.ts`:

- `getCurrentUser()`: Returns the authenticated user or `null` (used by API routes that return `401 JSON`).
- `requireUser()`: Calls `getCurrentUser()` and triggers `redirect("/login")` if unauthenticated (used by Server Components and Server Actions).
  - Note: In `actions/profile.ts`, `requireUser()` is intentionally called **outside** `try/catch` so Next.js's internal `NEXT_REDIRECT` exception is not swallowed.
- `getPostLoginRedirectPath(userId)`: Queries `profiles.is_complete`; sends complete profiles to `/dashboard` and incomplete ones to `/profile`.

## Allowed Providers & Security Cookies

- `app/api/auth/oauth/[provider]/route.ts` restricts providers to `new Set(["google", "github"])`.
- Verifier cookie `jobpilot_oauth_code_verifier` is set with `httpOnly: true`, `sameSite: "lax"`, `secure: request.nextUrl.protocol === "https:"`, `path: "/"`, `maxAge: 600`.
- On any callback error (missing code, missing verifier, or failed token exchange), the callback deletes the verifier cookie, calls `clearAuthCookies(response.cookies)`, and redirects to `/login?error=callback`.
