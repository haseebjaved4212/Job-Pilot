/**
 * Profile completeness calculation helpers.
 *
 * @module lib/profile-utils
 */

import type { MissingField } from "@/types";

/** Subset of profile fields inspected by {@link calculateCompletion}. */
type CompletionInput = {
  full_name: string | null;
  phone: string | null;
  location: string | null;
  current_title: string | null;
  experience_level: string | null;
  years_experience: number | null;
  skills: string[];
  work_experience: { company: string }[] | null;
  education: { degree: string | null } | null;
};

/** Summary of required profile field completeness. */
type CompletionResult = {
  isComplete: boolean;
  completionPercent: number;
  missingFields: MissingField[];
};

/**
 * Evaluates the 9 required profile fields and returns completion status,
 * rounded percentage (`0–100`), and the labels of any missing fields.
 *
 * @param data - Candidate profile fields to evaluate.
 * @returns Completion flag, percentage, and ordered list of missing field labels.
 */
export function calculateCompletion(data: CompletionInput): CompletionResult {
  const checks: Array<{ field: MissingField; filled: boolean }> = [
    { field: "FULL NAME", filled: !!data.full_name?.trim() },
    { field: "PHONE", filled: !!data.phone?.trim() },
    { field: "LOCATION", filled: !!data.location?.trim() },
    { field: "JOB TITLE", filled: !!data.current_title?.trim() },
    { field: "EXPERIENCE LEVEL", filled: !!data.experience_level },
    { field: "YEARS EXP", filled: data.years_experience !== null },
    { field: "SKILLS", filled: (data.skills ?? []).length > 0 },
    { field: "WORK EXPERIENCE", filled: (data.work_experience ?? []).length > 0 },
    { field: "EDUCATION", filled: !!data.education?.degree },
  ];

  const missingFields = checks.filter((c) => !c.filled).map((c) => c.field);
  const completionPercent = Math.round(
    ((checks.length - missingFields.length) / checks.length) * 100,
  );

  return {
    isComplete: missingFields.length === 0,
    completionPercent,
    missingFields,
  };
}
