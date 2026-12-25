# Job Search and AI Matching Pipeline

The `/find-jobs` workflow searches live IT job listings through the Adzuna API, batch-scores them against the user's saved profile with OpenAI `gpt-4o`, saves them to `public.jobs`, and provides server-backed filtering, sorting, and pagination.

## Involved Files

- `app/find-jobs/page.tsx`: Protected Server Component that loads page 1 (first 20 rows ordered by `match_score` descending) from `public.jobs` and passes them as `initialJobs` and `initialTotalCount` to `FindJobsClient`.
- `components/find-jobs/FindJobsClient.tsx`: Client state container managing search execution, filters, sort option, page number, and fetches to `/api/jobs` and `/api/agent/find`.
- `components/find-jobs/SearchControls.tsx`: Job title and location search inputs triggering `POST /api/agent/find`.
- `components/find-jobs/JobFilters.tsx`: Keyword search (`title`/`company`), match filter (`all` | `high` | `low`), and sort selector (`score` | `newest` | `oldest`).
- `components/find-jobs/JobsTable.tsx`: Renders saved jobs with score colors from `lib/utils.ts` and links each row to `/find-jobs/[id]`.
- `components/find-jobs/JobsPagination.tsx`: Pagination controls (`PAGE_SIZE = 20`).
- `app/api/agent/find/route.ts`: Orchestrates Adzuna fetch, `agent_runs` lifecycle, GPT-4o batch scoring, `jobs` insert, and PostHog events.
- `app/api/jobs/route.ts`: Returns paginated, filtered, and sorted jobs from `public.jobs`.
- `lib/adzuna.ts`: HTTP client calling `https://api.adzuna.com/v1/api/jobs/${country}/search/1`.
- `lib/utils.ts`: Exports `MATCH_THRESHOLD = 70`, color helpers (`getMatchScoreColor`, `getMatchScoreTextColor`), `formatSalary`, and `formatDate`.

## End-to-End Search & Scoring Sequence

```mermaid
sequenceDiagram
  actor User
  participant UI as FindJobsClient.tsx
  participant FindAPI as POST /api/agent/find
  participant Adzuna as lib/adzuna.ts (Adzuna API)
  participant OpenAI as OpenAI gpt-4o
  participant DB as InsForge PostgreSQL
  participant JobsAPI as GET /api/jobs

  User->>UI: Submits jobTitle + location
  UI->>FindAPI: POST { jobTitle, location }
  FindAPI->>DB: SELECT skills, industries, experience_level, job_titles_seeking FROM profiles
  FindAPI->>DB: INSERT INTO agent_runs (status = "running")
  FindAPI->>Adzuna: searchJobs(jobTitle, location, "us")
  Adzuna-->>FindAPI: Up to 10 IT job listings
  FindAPI->>OpenAI: scoreJobsBatch(adzunaJobs, profile)
  OpenAI-->>FindAPI: JSON { results: [{ jobId, matchScore, matchReason, matchedSkills, missingSkills }] }
  FindAPI->>DB: INSERT INTO jobs (source = "search", run_id, ...)
  FindAPI->>DB: UPDATE agent_runs SET status = "completed", jobs_found = N
  FindAPI-->>UI: { success: true, data: { jobs, successMessage } }
  UI->>JobsAPI: GET /api/jobs?search=&matchFilter=&sortOption=&page=1
  JobsAPI->>DB: Filtered, sorted, ranged query on jobs
  JobsAPI-->>UI: { jobs, totalCount, page, pageSize }
```

## Key Implementation Details

### Adzuna Search (`lib/adzuna.ts`)

- Defaults `country` to `"us"`.
- Queries `category: "it-jobs"` and `results_per_page: "10"`.
- Reads `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` from environment variables.
- Maps each listing into `public.jobs`:
  - `source`: `"search"`
  - `source_url` and `external_apply_url`: `job.redirect_url`
  - `salary`: formatted as `$Xk - $Yk` when `salary_min` is present, otherwise `null`
  - `job_type`: `job.contract_type ?? "fulltime"`

### AI Batch Scoring (`scoreJobsBatch` in `app/api/agent/find/route.ts`)

- Scores all returned listings in **one** `gpt-4o` call (`temperature: 0.3`, `max_tokens: 1200`, `response_format: { type: "json_object" }`).
- Matches returned score objects to Adzuna jobs by `jobId`, falling back to array index `i`, and defaulting to `matchScore: 0` / `"Score unavailable"` if parsing fails.
- Counts high matches where `(j.match_score ?? 0) >= MATCH_THRESHOLD` (`70`).

### Run Lifecycle & Error Handling

- Creates an `agent_runs` row with `status: "running"` before calling Adzuna.
- If Adzuna returns 0 results, marks the run `completed` with `jobs_found: 0` and returns a friendly message.
- On any exception in the `try` block, updates the `agent_runs` row to `status: "failed"` with `completed_at` and returns HTTP `500`.

### PostHog Events Emitted

- `job_search_started` (properties: `userId`, `jobTitle`, `location`)
- `job_found` once per inserted job (properties: `userId`, `source: "search"`, `matchScore`)

### Querying Saved Jobs (`GET /api/jobs`)

- Enforces user ownership via `.eq("user_id", user.id)`.
- Supports:
  - `matchFilter=high`: `match_score >= 70`
  - `matchFilter=low`: `match_score < 70`
  - `search`: case-insensitive substring match via `title.ilike.%<search>%,company.ilike.%<search>%`
  - `sortOption`: `score` (desc, nulls last), `newest` (`found_at` desc), `oldest` (`found_at` asc)
  - `page`: 1-indexed pagination with `PAGE_SIZE = 20`.
