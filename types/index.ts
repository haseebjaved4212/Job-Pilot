/**
 * Shared TypeScript domain interfaces matching the InsForge PostgreSQL schema.
 *
 * @module types
 */

/** Labels for required profile fields reported as incomplete by `calculateCompletion`. */
export type MissingField =
  | "FULL NAME"
  | "PHONE"
  | "LOCATION"
  | "JOB TITLE"
  | "EXPERIENCE LEVEL"
  | "YEARS EXP"
  | "SKILLS"
  | "WORK EXPERIENCE"
  | "EDUCATION";

/** Candidate profile record stored in `public.profiles`. */
export interface Profile {
  /** Primary key referencing `auth.users(id)`. */
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  current_title: string | null;
  experience_level: string | null;
  years_experience: number | null;
  skills: string[];
  industries: string[];
  work_experience: WorkExperience[] | null;
  education: Education | null;
  job_titles_seeking: string[];
  remote_preference: string | null;
  preferred_locations: string[];
  salary_expectation: string | null;
  cover_letter_tone: string | null;
  linkedin_url: string | null;
  portfolio_url: string | null;
  work_authorization: string | null;
  /** Private InsForge storage path (e.g. `{user_id}/resume.pdf`), not a public URL. */
  resume_pdf_url: string | null;
  /** Legacy Browserbase context ID for unused LinkedIn integration. */
  linkedin_context_id: string | null;
  /** Legacy LinkedIn session status flag. */
  linkedin_connected: boolean;
  /** `true` once all 9 required {@link MissingField} values are populated. */
  is_complete: boolean;
  created_at: string;
  updated_at: string;
}

/** Single employment entry persisted inside `profiles.work_experience` (JSONB). */
export interface WorkExperience {
  company: string;
  title: string;
  start_date: string;
  /** End date string, or `null` when `is_current` is `true`. */
  end_date: string | null;
  is_current: boolean;
  responsibilities: string;
}

/** Education summary persisted inside `profiles.education` (JSONB). */
export interface Education {
  degree: string | null;
  field: string | null;
  institution: string | null;
  graduation_year: string | null;
}

/** Job discovery run record stored in `public.agent_runs`. */
export interface AgentRun {
  id: string;
  /** Owner referencing `profiles(id)`. */
  user_id: string;
  status: "running" | "completed" | "failed";
  job_title_searched: string | null;
  location_searched: string | null;
  jobs_found: number;
  started_at: string;
  completed_at: string | null;
}

/** Saved job listing and AI match evaluation stored in `public.jobs`. */
export interface Job {
  id: string;
  /** Originating discovery run referencing `agent_runs(id)`, or `null`. */
  run_id: string | null;
  /** Owner referencing `profiles(id)`. */
  user_id: string;
  source: "search" | "url";
  source_url: string | null;
  external_apply_url: string | null;
  title: string | null;
  company: string | null;
  location: string | null;
  salary: string | null;
  job_type: string | null;
  about_role: string | null;
  responsibilities: string[];
  requirements: string[];
  nice_to_have: string[];
  benefits: string[];
  about_company: string | null;
  /** AI-computed compatibility score (`0–100`), or `null` if unscored. */
  match_score: number | null;
  match_reason: string | null;
  matched_skills: string[];
  missing_skills: string[];
  /** Reserved column for future cover letter generation. */
  cover_letter: string | null;
  /** Reserved column for future job-specific tailored resumes. */
  tailored_resume_url: string | null;
  /** Reserved column for post-tailoring match score. */
  tailored_match_score: number | null;
  is_tailored: boolean;
  /** Structured employer briefing stored in `jobs.company_research` (JSONB). */
  company_research: CompanyResearchDossier | null;
  found_at: string;
}

/**
 * Structured employer and interview-prep briefing produced by `researchCompany`
 * in `agent/research.ts`.
 */
export interface CompanyResearchDossier {
  companyOverview: string;
  techStack: string[];
  culture: string[];
  whyThisRole: string;
  yourEdge: string[];
  gapsToAddress: string[];
  smartQuestions: string[];
  interviewPrep: string[];
  /** Public company URLs visited and cited during browser research. */
  sources: string[];
}

/** Step-by-step agent execution log entry stored in `public.agent_logs`. */
export interface AgentLog {
  id: string;
  /** Optional discovery run reference (`agent_runs(id)`). */
  run_id: string | null;
  /** Owner referencing `profiles(id)`. */
  user_id: string;
  message: string;
  level: "info" | "success" | "warning" | "error";
  /** Optional related job reference (`jobs(id)`). */
  job_id: string | null;
  created_at: string;
}
