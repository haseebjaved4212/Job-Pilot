/**
 * Authenticated resume PDF download route (`GET /api/resume/download`).
 *
 * Proxies files from the private InsForge `resumes` storage bucket so storage
 * objects never require public URLs.
 *
 * @module app/api/resume/download/route
 */

import { NextRequest, NextResponse } from "next/server";

import { createInsforgeServer } from "@/lib/insforge-server";
import { getCurrentUser } from "@/lib/auth";

/**
 * Streams the authenticated user's stored resume PDF inline (`GET /api/resume/download`).
 *
 * Reads the storage path from `profiles.resume_pdf_url`, downloads the blob
 * from the private `resumes` bucket, and returns it with `application/pdf`
 * headers.
 *
 * @param request - Incoming GET request.
 * @returns Inline PDF response, or a `401`/`404`/`500` JSON error.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const insforge = await createInsforgeServer();

    const { data: profile } = await insforge.database
      .from("profiles")
      .select("resume_pdf_url")
      .eq("id", user.id)
      .maybeSingle<{ resume_pdf_url: string | null }>();

    if (!profile?.resume_pdf_url) {
      return NextResponse.json({ error: "No resume on file" }, { status: 404 });
    }

    const { data: blob, error } = await insforge.storage
      .from("resumes")
      .download(profile.resume_pdf_url);

    if (error || !blob) {
      console.error("[api/resume/download]", error);
      return NextResponse.json(
        { error: "Failed to download resume" },
        { status: 500 },
      );
    }

    const buffer = await blob.arrayBuffer();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="resume.pdf"',
      },
    });
  } catch (error) {
    console.error("[api/resume/download]", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
