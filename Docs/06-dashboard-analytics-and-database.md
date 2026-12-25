# Dashboard, Analytics, and Database Schema

This guide documents how the protected dashboard aggregates metrics, how PostHog telemetry connects client and server files, and the complete PostgreSQL schema created by the 6 migrations.

## Dashboard (`app/dashboard/page.tsx`)

The dashboard runs 4 parallel database queries via `Promise.all`:

1. `profiles`: Full user row, fed into `calculateCompletion(...)` from `lib/profile-utils.ts` to conditionally display `ProfileAttentionBanner` when `< 100%`.
2. `jobs` (`match_score, company_research, found_at`): Computes:
   - `totalJobs`: Total saved jobs for the user.
   - `avgMatchRate`: Mean `match_score` rounded to an integer.
   - `companiesResearched`: Count of jobs where `company_research !== null`.
   - `jobsThisWeek`: Count of jobs with `found_at >= weekAgo`.
   - `jobsOverTimeData`: Last 7 days grouped by weekday (`Mon` through `Sun`).
   - `researchActivityData`: Researched jobs in last 7 days grouped by weekday.
   - `matchDistributionData`: All-time buckets for scores `>= 50` (`50-60%`, `60-70%`, `70-80%`, `80-90%`, `90-100%`).
3. `agent_runs` (latest 10 completed): Mapped to `"job_found"` activity items.
4. `jobs` where `company_research IS NOT NULL` (latest 10): Mapped to `"researched"` activity items.

Those arrays are merged, sorted newest-first, sliced to 10 items, and passed to:
- `components/dashboard/StatsBar.tsx`
- `components/dashboard/RecentActivity.tsx`
- `components/dashboard/AnalyticsCharts.tsx` (`CompanyResearchChart`, `JobsOverTimeChart`, `MatchDistributionChart`)

## PostHog Analytics Wiring

| File | Responsibility |
| --- | --- |
| `instrumentation-client.ts` | Calls `initPostHog()` on client boot |
| `lib/posthog-client.ts` | Exports `initPostHog`, `identifyPostHogUser`, `resetPostHogUser` |
| `components/analytics/PostHogIdentify.tsx` | Rendered on authenticated pages (`dashboard`, `profile`, `find-jobs`, `find-jobs/[id]`) to call `identifyPostHogUser(userId)` |
| `components/analytics/PostHogLogoutLink.tsx` | Rendered inside `Navbar.tsx`; calls `resetPostHogUser()` when logging out |
| `lib/posthog-server.ts` | Exports `createPostHogServer` and `trackPostHogEvent` |

Server events emitted across the codebase:
- `profile_completed` (`actions/profile.ts` when `is_complete` flips to `true`)
- `job_search_started` (`app/api/agent/find/route.ts`)
- `job_found` (`app/api/agent/find/route.ts`, once per inserted job)
- `company_researched` (`app/api/agent/research/route.ts`)

## Database Schema (PostgreSQL / InsForge Migrations)

```mermaid
erDiagram
  "auth.users" ||--|| "public.profiles" : "id (PK/FK, cascade)"
  "public.profiles" ||--o{ "public.agent_runs" : "user_id (cascade)"
  "public.profiles" ||--o{ "public.jobs" : "user_id (cascade)"
  "public.agent_runs" |o--o{ "public.jobs" : "run_id (set null)"
  "public.profiles" ||--o{ "public.agent_logs" : "user_id (cascade)"
  "public.agent_runs" |o--o{ "public.agent_logs" : "run_id (cascade)"
  "public.jobs" |o--o{ "public.agent_logs" : "job_id (set null)"
```

### Migrations Applied in Order

1. `20260603114532_create-profiles.sql`
   - Table `public.profiles` keyed by `id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`.
   - RLS enabled with `SELECT`, `INSERT`, `UPDATE`, `DELETE` policies requiring `auth.uid() = id`.
   - Trigger `on_profile_updated` calls `public.handle_updated_at()` to refresh `updated_at`.
   - Trigger `on_auth_user_created` calls `public.handle_new_user()` to insert a minimal profile row (`id`, `email`) whenever a new user signs up.
2. `20260603114534_create-agent-runs.sql`
   - Table `public.agent_runs` (`id`, `user_id`, `status`, `job_title_searched`, `location_searched`, `jobs_found`, `started_at`, `completed_at`).
   - RLS policies enforce `auth.uid() = user_id` for all operations.
3. `20260603114535_create-jobs.sql`
   - Table `public.jobs` (`id`, `run_id`, `user_id`, `source`, `source_url`, `external_apply_url`, `title`, `company`, `location`, `salary`, `job_type`, `about_role`, `responsibilities[]`, `requirements[]`, `nice_to_have[]`, `benefits[]`, `about_company`, `match_score`, `match_reason`, `matched_skills[]`, `missing_skills[]`, `cover_letter`, `tailored_resume_url`, `tailored_match_score`, `is_tailored`, `found_at`).
   - RLS policies enforce `auth.uid() = user_id` for all operations.
4. `20260603114536_create-agent-logs.sql`
   - Table `public.agent_logs` (`id`, `run_id`, `user_id`, `message`, `level`, `job_id`, `created_at`).
   - RLS policies enforce `auth.uid() = user_id` for all operations.
5. `20260603114724_create-storage-rls.sql`
   - Enables RLS on `storage.objects` for bucket `'resumes'`.
   - Path convention: `{user_id}/resume.pdf` (or `{user_id}/{job_id}-tailored.pdf`).
   - Enforces `auth.uid()::text = (string_to_array(key, '/'))[1]` on `SELECT`, `INSERT`, `UPDATE`, and `DELETE`.
6. `20260605000000_add-company-research-to-jobs.sql`
   - Adds `company_research jsonb` column to `public.jobs`.

## Environment Variables Referenced in Code

From inspecting server/lib files (values not included):
- `OPENAI_API_KEY` (used in `actions/profile.ts`, `agent/research.ts`, `app/api/agent/find/route.ts`, `app/api/resume/generate/route.tsx`)
- `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` (used in `lib/adzuna.ts`)
- `BROWSERBASE_API_KEY` and `BROWSERBASE_PROJECT_ID` (used in `lib/browserbase.ts` and `agent/research.ts`)
- PostHog and InsForge configuration keys via `@insforge/sdk/ssr`, `lib/posthog-client.ts`, and `lib/posthog-server.ts`
