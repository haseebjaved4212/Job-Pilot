/**
 * Public OAuth sign-in page (`/login`).
 *
 * @module app/(auth)/login/page
 */

import { redirect } from "next/navigation";

import { LoginCard } from "@/components/auth/LoginCard";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { getCurrentUser, getPostLoginRedirectPath } from "@/lib/auth";

type LoginPageProps = {
  searchParams: Promise<{
    error?: string | string[];
  }>;
};

/**
 * Renders the Google/GitHub sign-in card, or redirects already-authenticated
 * users to their post-login destination (`/dashboard` or `/profile`).
 *
 * @param props.searchParams - Route query params; reads optional `error` code.
 */
export default async function LoginPage({ searchParams }: LoginPageProps) {
  const user = await getCurrentUser();

  if (user) {
    redirect(await getPostLoginRedirectPath(user.id));
  }

  const params = await searchParams;
  const error = Array.isArray(params.error) ? params.error[0] : params.error;

  return (
    <>
      <Navbar />
      <main>
        <LoginCard error={error} />
      </main>
      <div className="px-4 sm:px-6 lg:px-8">
        <Footer />
      </div>
    </>
  );
}
