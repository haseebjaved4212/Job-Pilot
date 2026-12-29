/**
 * Job discovery and AI match-scoring endpoint (`POST /api/agent/find`).
 *
 * Queries Adzuna for IT roles, batch-scores them against the user's profile
 * with OpenAI `gpt-4o`, records the run in `agent_runs`, persists jobs in
 * `jobs`, and tracks PostHog discovery events.
 *
 * @module app/api/agent/find/route
 */

import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

import { getCurrentUser } from "@/lib/auth";
import { createInsforgeServer } from "@/lib/insforge-server";
import { searchJobs } from "@/lib/adzuna";
import { trackPostHogEvent } from "@/lib/posthog-server";
import { MATCH_THRESHOLD } from "@/lib/utils";
import type { Job } from "@/types";
import type { AdzunaJob } from "@/lib/adzuna";

/** Expected JSON payload for `POST /api/agent/find`. */
type RequestBody = {
  jobTitle: string;
  location: string;
};

/** Match scoring output returned for a single Adzuna job. */
type ScoredResult = {
  jobId: string;
  matchScore: number;
  matchReason: string;
  matchedSkills: string[];
  missingSkills: string[];
};

/** Subset of profile fields sent to GPT-4o for job match scoring. */
type ProfileScoreContext = {
  skills: string[] | null;
  industries: string[] | null;
  experience_level: string | null;
  job_titles_seeking: string[] | null;
};

/**
 * Scores a batch of Adzuna job listings against the candidate profile using `gpt-4o`.
 *
 * Matches model results back to inputs by `jobId` (falling back to array index).
 * Returns zero-score placeholder entries if the model returns empty or unparseable JSON.
 *
 * @param jobs - Adzuna job results to evaluate.
 * @param profile - Candidate skills, industries, level, and target roles.
 * @returns One {@link ScoredResult} aligned with each input job.
 */
async function scoreJobsBatch(
  jobs: AdzunaJob[],
  profile: ProfileScoreContext,
): Promise<ScoredResult[]> {
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! });

  const jobList = jobs
    .map(
      (j, i) =>
        `Job ${i + 1} (id: "${j.id}"):
Title: ${j.title}
Company: ${j.company.display_name}
Description: ${j.description}`,
    )
    .join("\n\n");

  const profileContext = JSON.stringify({
    skills: profile.skills,
    industries: profile.industries,
    experience_level: profile.experience_level,
    desired_roles: profile.job_titles_seeking,
  });

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    response_format: { type: "json_object" },
    temperature: 0.3,
    max_tokens: 1200,
    messages: [
      {
        role: "system",
        content:
          "You are a job matching assistant. Score each job against the candidate profile and return only valid JSON.",
      },
      {
        role: "user",
        content: `Score each of the following ${jobs.length} jobs against this candidate profile and return JSON with this exact shape:
{
  "results": [
    {
      "jobId": "string — the id field from the job",
      "matchScore": number (0-100),
      "matchReason": "string — one concise paragraph explaining the match",
      "matchedSkills": ["string"],
      "missingSkills": ["string"]
    }
  ]
}

Candidate profile:
${profileContext}

Jobs to score:
${jobList}`,
      },
    ],
  });

  const raw = response.choices[0].message.content;
  if (!raw) {
    return jobs.map((j) => ({
      jobId: j.id,
      matchScore: 0,
      matchReason: "Score unavailable",
      matchedSkills: [],
      missingSkills: [],
    }));
  }

  try {
    const parsed = JSON.parse(raw) as { results?: ScoredResult[] };
    return jobs.map((job, i) => {
      const scored =
        parsed.results?.find((r) => r.jobId === job.id) ??
        parsed.results?.[i];
      return (
        scored ?? {
          jobId: job.id,
          matchScore: 0,
          matchReason: "Score unavailable",
          matchedSkills: [],
          missingSkills: [],
        }
      );
    });
  } catch {
    console.error("[api/agent/find] scoreJobsBatch JSON parse failed");
    return jobs.map((j) => ({
      jobId: j.id,
      matchScore: 0,
      matchReason: "Score unavailable",
      matchedSkills: [],
      missingSkills: [],
    }));
  }
}

/**
 * Executes a job discovery run (`POST /api/agent/find`).
 *
 * Validates auth and `jobTitle`, creates a `"running"` row in `agent_runs`,
 * queries Adzuna, batch-scores matches with GPT-4o, inserts saved records into
 * `jobs`, emits `job_search_started` and `job_found` PostHog events, and marks
 * the run `"completed"` (or `"failed"` if an unexpected error occurs).
 *
 * @param req - Incoming JSON request containing `{ jobTitle, location }`.
 * @returns JSON response with saved jobs and a summary message, or an error status.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  let body: RequestBody;
  try {
    body = (await req.json()) as RequestBody;
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid request body" },
      { status: 400 },
    );
  }

  const { jobTitle, location } = body;
  if (!jobTitle?.trim()) {
    return NextResponse.json(
      { success: false, error: "jobTitle is required" },
      { status: 400 },
    );
  }

  const insforge = await createInsforgeServer();
  let runId: string | null = null;

  try {
    const { data: profile, error: profileError } = await insforge.database
      .from("profiles")
      .select("skills, industries, experience_level, job_titles_seeking")
      .eq("id", user.id)
      .maybeSingle<ProfileScoreContext>();

    if (profileError || !profile) {
      return NextResponse.json(
        { success: false, error: "Profile not found" },
        { status: 404 },
      );
    }

    const { data: run, error: runError } = await insforge.database
      .from("agent_runs")
      .insert([
        {
          user_id: user.id,
          status: "running",
          job_title_searched: jobTitle.trim(),
          location_searched: location.trim() || null,
          jobs_found: 0,
          started_at: new Date().toISOString(),
        },
      ])
      .select("id")
      .single<{ id: string }>();

    if (runError || !run) {
      console.error("[api/agent/find] create agent_run", runError);
      return NextResponse.json(
        { success: false, error: "Failed to start agent run" },
        { status: 500 },
      );
    }

    runId = run.id;

    await trackPostHogEvent({
      event: "job_search_started",
      properties: {
        userId: user.id,
        jobTitle: jobTitle.trim(),
        location: location.trim(),
      },
    });

    const adzunaJobs = await searchJobs(jobTitle.trim(), location.trim());

    if (adzunaJobs.length === 0) {
      await insforge.database
        .from("agent_runs")
        .update({
          status: "completed",
          jobs_found: 0,
          completed_at: new Date().toISOString(),
        })
        .eq("id", runId)
        .eq("user_id", user.id);

      return NextResponse.json({
        success: true,
        data: {
          jobs: [],
          successMessage:
            "No jobs found for that search. Try a different title or location.",
        },
      });
    }

    const scoredResults = await scoreJobsBatch(adzunaJobs, profile);

    const jobRecords = adzunaJobs.map((job, i) => {
      const score = scoredResults[i] ?? {
        matchScore: 0,
        matchReason: "Score unavailable",
        matchedSkills: [],
        missingSkills: [],
      };

      return {
        user_id: user.id,
        run_id: runId,
        source: "search" as const,
        source_url: job.redirect_url,
        external_apply_url: job.redirect_url,
        title: job.title,
        company: job.company.display_name,
        location: job.location.display_name,
        salary:
          job.salary_min != null
            ? `$${Math.round(job.salary_min / 1000)}k - $${Math.round((job.salary_max ?? job.salary_min) / 1000)}k`
            : null,
        job_type: job.contract_type ?? "fulltime",
        about_role: job.description,
        match_score: score.matchScore,
        match_reason: score.matchReason,
        matched_skills: score.matchedSkills,
        missing_skills: score.missingSkills,
        found_at: new Date().toISOString(),
      };
    });

    const { data: insertedJobs, error: insertError } = await insforge.database
      .from("jobs")
      .insert(jobRecords)
      .select();

    if (insertError) {
      console.error("[api/agent/find] insert jobs", insertError);
      throw new Error("Failed to save jobs");
    }

    const savedJobs = (insertedJobs as Job[]) ?? [];

    for (const job of savedJobs) {
      await trackPostHogEvent({
        event: "job_found",
        properties: {
          userId: user.id,
          source: "search",
          matchScore: job.match_score ?? 0,
        },
      });
    }

    await insforge.database
      .from("agent_runs")
      .update({
        status: "completed",
        jobs_found: savedJobs.length,
        completed_at: new Date().toISOString(),
      })
      .eq("id", runId)
      .eq("user_id", user.id);

    const highMatchCount = savedJobs.filter(
      (j) => (j.match_score ?? 0) >= MATCH_THRESHOLD,
    ).length;

    const successMessage =
      highMatchCount > 0
        ? `Found ${savedJobs.length} jobs and saved ${highMatchCount} strong match${highMatchCount === 1 ? "" : "es"}.`
        : `Found ${savedJobs.length} job${savedJobs.length === 1 ? "" : "s"}. No high matches yet — try a broader search.`;

    return NextResponse.json({
      success: true,
      data: { jobs: savedJobs, successMessage },
    });
  } catch (error) {
    console.error("[api/agent/find]", error);

    if (runId) {
      await insforge.database
        .from("agent_runs")
        .update({
          status: "failed",
          completed_at: new Date().toISOString(),
        })
        .eq("id", runId)
        .eq("user_id", user.id);
    }

    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 },
    );
  }
}
