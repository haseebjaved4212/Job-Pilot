/**
 * Root App Router layout configuring global styles, metadata, and the Inter font.
 *
 * @module app/layout
 */

import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

/** Default page metadata shared across routes unless overridden. */
export const metadata: Metadata = {
  title: "JobPilot",
  description:
    "AI-powered job search assistance for matching roles, tailored resumes, and faster applications.",
};

/**
 * Wraps every page in the document shell with the configured font CSS variable.
 *
 * @param props.children - Active route segment rendered inside `<body>`.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-background">{children}</body>
    </html>
  );
}
