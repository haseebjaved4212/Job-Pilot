"use server";

/**
 * Server Actions for managing the authenticated user's profile and resume PDF.
 *
 * Covers persisting profile form data, uploading resume PDFs to private
 * InsForge storage, and extracting structured profile fields using OpenAI
 * `gpt-4o`.
 *
 * @module actions/profile
 */

import { revalidatePath } from "next/cache";
import OpenAI from "openai";
/**
 * Loaded directly from `lib/pdf-parse.js` to bypass `pdf-parse`'s `index.js`
 * debug mode, which reads a test file on every `require()` call and crashes
 * when `module.parent` is `null` (always the case under Next.js/Turbopack).
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports 
const pdfParse = require("pdf-parse/lib/pdf-parse.js") as (
  buf: Buffer,
) => Promise<{ text: string }>;

import { requireUser } from "@/lib/auth";
import { createInsforgeServer } from "@/lib/insforge-server";
import { trackPostHogEvent } from "@/lib/posthog-server";
import { calculateCompletion } from "@/lib/profile-utils";
import type { Education, WorkExperience } from "@/types";

/**
 * Raw work experience entry submitted from the profile form.
 */
type WorkExperienceEntry = {
  /** Employer name. */
  company: string;
  /** Role or job title held. */
  title: string;
  /** Role start date string. */
  start_date: string;
  /** Role end date string; ignored and stored as `null` when `is_current` is `true`. */
  end_date: string;
  /** Whether the user currently holds this role. */
  is_current: boolean;
  /** Summary of duties and achievements. */
  responsibilities: string;
};

/**
 * Payload submitted from the profile editor form to {@link saveProfile}.
 */
type ProfileFormData = {
  /** Candidate's full name. */
  fullName: string;
  /** Contact phone number. */
  phone: string;
  /** Current city/region/country. */
  location: string;
  /** LinkedIn profile URL. */
  linkedinUrl: string;
  /** Personal website or portfolio URL. */
  portfolioUrl: string;
  /** Work authorization status (e.g., citizen, visa, sponsorship). */
  workAuth: string;
  /** Current or most recent job title. */
  currentTitle: string;
  /** Seniority level (e.g., Junior, Mid-Level, Senior, Lead). */
  experienceLevel: string;
  /** Years of experience as a numeric string parsed into an integer before storage. */
  yearsExperience: string;
  /** List of technical and domain skills. */
  skills: string[];
  /** Target or prior industries. */
  industries: string[];
  /** Work history entries from the form. */
  workEntries: WorkExperienceEntry[];
  /** Highest or most relevant degree earned. */
  degree: string;
  /** Academic major or field of study. */
  fieldOfStudy: string;
  /** Educational institution name. */
  institution: string;
  /** Graduation year string. */
  graduationYear: string;
  /** Roles the candidate is targeting. */
  jobTitlesSeeking: string[];
  /** Remote, hybrid, or on-site preference. */
  remotePreference: string;
  /** Desired compensation range or amount. */
  salaryExpectation: string;
  /** Preferred work locations. */
  preferredLocations: string[];
  /** Preferred writing tone for future cover letters. */
  coverLetterTone: string;
};

/**
 * Persists the authenticated user's profile fields to `public.profiles`.
 *
 * Normalizes empty strings to `null`, parses `yearsExperience` to an integer,
 * recalculates completion via {@link calculateCompletion}, emits a PostHog
 * `profile_completed` event when the profile transitions from incomplete to
 * complete, and revalidates the `/profile` route.
 *
 * @param data - Form values submitted from the profile editor.
 * @returns Result object indicating success or a user-facing error message.
 * @throws Re-throws Next.js's redirect error from {@link requireUser} when unauthenticated.
 */
export async function saveProfile(
  data: ProfileFormData,
): Promise<{ success: boolean; error?: string }> {
  // requireUser must be outside try/catch — redirect() throws NEXT_REDIRECT
  // which would otherwise be caught and swallowed as a generic error.
  const user = await requireUser();

  try {
    const insforge = await createInsforgeServer();

    const education: Education = {
      degree: data.degree || null,
      field: data.fieldOfStudy || null,
      institution: data.institution || null,
      graduation_year: data.graduationYear || null,
    };

    const parsed = parseInt(data.yearsExperience, 10);
    const yearsExperience =
      data.yearsExperience && !isNaN(parsed) ? parsed : null;

    const workExperience: WorkExperience[] = data.workEntries.map((e) => ({
      company: e.company,
      title: e.title,
      start_date: e.start_date,
      end_date: e.is_current ? null : e.end_date || null,
      is_current: e.is_current,
      responsibilities: e.responsibilities,
    }));

    const { data: existing } = await insforge.database
      .from("profiles")
      .select("is_complete")
      .eq("id", user.id)
      .maybeSingle<{ is_complete: boolean }>();

    const { isComplete } = calculateCompletion({
      full_name: data.fullName || null,
      phone: data.phone || null,
      location: data.location || null,
      current_title: data.currentTitle || null,
      experience_level: data.experienceLevel || null,
      years_experience: yearsExperience,
      skills: data.skills,
      work_experience: workExperience,
      education,
    });

    const { data: updated, error } = await insforge.database
      .from("profiles")
      .update({
        full_name: data.fullName || null,
        phone: data.phone || null,
        location: data.location || null,
        linkedin_url: data.linkedinUrl || null,
        portfolio_url: data.portfolioUrl || null,
        work_authorization: data.workAuth || null,
        current_title: data.currentTitle || null,
        experience_level: data.experienceLevel || null,
        years_experience: yearsExperience,
        skills: data.skills,
        industries: data.industries,
        work_experience: workExperience,
        education,
        job_titles_seeking: data.jobTitlesSeeking,
        remote_preference: data.remotePreference || null,
        salary_expectation: data.salaryExpectation || null,
        preferred_locations: data.preferredLocations,
        cover_letter_tone: data.coverLetterTone || null,
        is_complete: isComplete,
      })
      .eq("id", user.id)
      .select("id")
      .maybeSingle<{ id: string }>();

    if (error) {
      console.error("[actions/profile] saveProfile", error);
      return { success: false, error: "Failed to save profile" };
    }

    if (!updated) {
      console.error("[actions/profile] saveProfile no row matched for user", user.id);
      return { success: false, error: "Profile not found. Please sign out and sign in again." };
    }

    if (isComplete && !existing?.is_complete) {
      await trackPostHogEvent({
        event: "profile_completed",
        properties: { userId: user.id },
      });
    }

    revalidatePath("/profile");
    return { success: true };
  } catch (error) {
    console.error("[actions/profile] saveProfile", error);
    return { success: false, error: "Failed to save profile" };
  }
}

/**
 * Uploads the authenticated user's resume PDF to the private `resumes` storage bucket.
 *
 * Validates that the `"resume"` form field is a PDF `File` no larger than 2 MB.
 * Removes any existing object at `{user.id}/resume.pdf` before uploading (the
 * InsForge Storage SDK does not expose an upsert option), stores the private
 * storage path in `profiles.resume_pdf_url` (served via `/api/resume/download`),
 * and revalidates `/profile`.
 *
 * @param formData - Multipart form data containing the PDF under the `"resume"` key.
 * @returns Result object indicating success or a user-facing error message.
 * @throws Re-throws Next.js's redirect error from {@link requireUser} when unauthenticated.
 */
export async function uploadResume(
  formData: FormData,
): Promise<{ success: boolean; error?: string }> {
  // requireUser must be outside try/catch — redirect() throws NEXT_REDIRECT
  // which would otherwise be caught and swallowed as a generic error.
  const user = await requireUser();

  try {
    const insforge = await createInsforgeServer();

    const file = formData.get("resume");
    if (!(file instanceof File)) {
      return { success: false, error: "No file provided" };
    }
    if (file.type !== "application/pdf") {
      return { success: false, error: "File must be a PDF" };
    }
    if (file.size > 2 * 1024 * 1024) {
      return { success: false, error: "File must be under 2MB" };
    }

    const path = `${user.id}/resume.pdf`;

    // SDK has no upsert option — remove existing file first, then upload fresh
    await insforge.storage.from("resumes").remove(path);

    const { error: uploadError } = await insforge.storage
      .from("resumes")
      .upload(path, file);

    if (uploadError) {
      console.error("[actions/profile] uploadResume storage", uploadError);
      return { success: false, error: "Failed to upload resume" };
    }

    // Store the storage path, not a public URL — bucket is private.
    // Download happens via /api/resume/download which authenticates server-side.
    const { error: dbError } = await insforge.database
      .from("profiles")
      .update({ resume_pdf_url: path })
      .eq("id", user.id);

    if (dbError) {
      console.error("[actions/profile] uploadResume db", dbError);
      return { success: false, error: "Failed to save resume URL" };
    }

    revalidatePath("/profile");
    return { success: true };
  } catch (error) {
    console.error("[actions/profile] uploadResume", error);
    return { success: false, error: "Failed to upload resume" };
  }
}

/**
 * Structured profile fields extracted from a resume PDF by {@link extractProfile}.
 */
export type ExtractedProfile = {
  /** Candidate's full name, or `null` if not found. */
  full_name: string | null;
  /** Contact phone number, or `null` if not found. */
  phone: string | null;
  /** Candidate location, or `null` if not found. */
  location: string | null;
  /** Current or most recent job title, or `null` if not found. */
  current_title: string | null;
  /**
   * Normalized seniority level: one of `"Junior"`, `"Mid-Level"`, `"Senior"`,
   * `"Lead"`, `"Manager"`, `"Director"`, `"Executive"`, or `null`.
   */
  experience_level: string | null;
  /** Total years of experience, or `null` if not determinable. */
  years_experience: number | null;
  /** Extracted technical and soft skills (empty array if none found). */
  skills: string[];
  /** Extracted industries (empty array if none found). */
  industries: string[];
  /** Extracted work history entries (empty array if none found). */
  work_experience: WorkExperience[];
  /** Extracted education details. */
  education: Education;
  /** Inferred or explicitly stated target job titles. */
  job_titles_seeking: string[];
  /** LinkedIn profile URL, or `null` if not found. */
  linkedin_url: string | null;
  /** Portfolio or personal website URL, or `null` if not found. */
  portfolio_url: string | null;
};

/**
 * Downloads the user's stored resume PDF and extracts structured profile data using GPT-4o.
 *
 * Reads `{user.id}/resume.pdf` from the private `resumes` bucket, extracts raw
 * text via `pdf-parse` (requiring at least 50 non-whitespace characters), sends
 * the first 6,000 characters to OpenAI `gpt-4o` in JSON response mode, and
 * returns the parsed {@link ExtractedProfile}.
 *
 * @returns Result object containing `data` on success or a user-facing `error` message.
 * @throws Re-throws Next.js's redirect error from {@link requireUser} when unauthenticated.
 */
export async function extractProfile(): Promise<{
  success: boolean;
  data?: ExtractedProfile;
  error?: string;
}> {
  const user = await requireUser();

  try {
    const insforge = await createInsforgeServer();

    const { data: fileData, error: downloadError } = await insforge.storage
      .from("resumes")
      .download(`${user.id}/resume.pdf`);

    if (downloadError || !fileData) {
      return {
        success: false,
        error: "No resume found. Please upload your resume first.",
      };
    }

    const arrayBuffer = await fileData.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const pdfData = await pdfParse(buffer);
    const extractedText = pdfData.text;

    if (!extractedText || extractedText.trim().length < 50) {
      return {
        success: false,
        error:
          "Could not extract text from this PDF. Please try a different file.",
      };
    }

    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! });

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      response_format: { type: "json_object" },
      temperature: 0.3,
      max_tokens: 800,
      messages: [
        {
          role: "system",
          content:
            "You are a resume parser. Extract structured profile data from the resume text and return only valid JSON matching the exact schema provided. Use null for missing fields. Arrays must always be arrays (never null). experience_level must be one of: Junior, Mid-Level, Senior, Lead, Manager, Director, Executive — pick the closest match or null.",
        },
        {
          role: "user",
          content: `Extract profile data from this resume and return JSON with this exact shape:
{
  "full_name": string | null,
  "phone": string | null,
  "location": string | null,
  "current_title": string | null,
  "experience_level": "Junior"|"Mid-Level"|"Senior"|"Lead"|"Manager"|"Director"|"Executive"|null,
  "years_experience": number | null,
  "skills": string[],
  "industries": string[],
  "work_experience": [{ "company": string, "title": string, "start_date": string, "end_date": string|null, "is_current": boolean, "responsibilities": string }],
  "education": { "degree": string|null, "field": string|null, "institution": string|null, "graduation_year": string|null },
  "job_titles_seeking": string[],
  "linkedin_url": string|null,
  "portfolio_url": string|null
}

Resume text:
${extractedText.slice(0, 6000)}`,
        },
      ],
    });

    const raw = response.choices[0].message.content;
    if (!raw) {
      return { success: false, error: "AI returned an empty response." };
    }

    const extracted = JSON.parse(raw) as ExtractedProfile;

    return { success: true, data: extracted };
  } catch (error) {
    console.error("[actions/profile] extractProfile", error);
    return { success: false, error: "Failed to extract profile from resume." };
  }
}
