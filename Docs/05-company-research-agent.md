# Company Research Agent and Job Details

Opening `/find-jobs/[id]` shows the full saved job record, match score analysis, and an on-demand Company Research Agent that inspects the employer's website using Browserbase and Stagehand, then synthesizes a personalized briefing with OpenAI `gpt-4o`.

## Involved Files

- `app/find-jobs/[id]/page.tsx`: Protected Server Component that loads a single job (`eq("id", id).eq("user_id", user.id)`) or calls `notFound()`.
- `components/job-details/JobActions.tsx`: Back link and external apply button.
- `components/job-details/JobInfo.tsx`: Job title, company, location, salary, job type, and match score badge (uses `lib/utils.ts`).
- `components/job-details/MatchScore.tsx`: Displays `match_reason`, `matched_skills`, and `missing_skills`.
- `components/job-details/JobDescription.tsx`: Displays `about_role`, `responsibilities`, `requirements`, `nice_to_have`, `benefits`, and source link.
- `components/job-details/CompanyResearch.tsx`: Renders the saved `CompanyResearchDossier` if present, otherwise renders `ResearchCompanyButton`.
- `components/job-details/ResearchCompanyButton.tsx`: Client button that sends `POST /api/agent/research` with `{ jobId }` and calls `router.refresh()` on success.
- `app/api/agent/research/route.ts`: Validates UUID `jobId`, checks cache (`job.company_research`), logs progress to `public.agent_logs`, runs `researchCompany(...)`, saves dossier to `jobs.company_research`, emits PostHog `company_researched`, and calls `revalidatePath`.
- `agent/research.ts`: The core multi-stage research agent.
- `lib/browserbase.ts`: Exports the singleton `bb = new Browserbase({ apiKey })` client.

## Research Agent Pipeline (`agent/research.ts`)

```mermaid
flowchart TD
  Btn["ResearchCompanyButton.tsx"] -->|POST /api/agent/research { jobId }| Route["app/api/agent/research/route.ts"]
  Route -->|1. Verify UUID + load job| JobsDB["public.jobs"]
  JobsDB -->|Already has company_research?| Cache{"Cached?"}
  Cache -->|Yes| ReturnCached["Return cached dossier immediately"]
  Cache -->|No| LoadProf["Load user profile from public.profiles"]
  LoadProf --> LogStart["Log info to public.agent_logs"]
  LogStart --> Agent["researchCompany() in agent/research.ts"]

  subgraph ResearchSteps["Inside agent/research.ts"]
    Resolve["resolveHomepageUrl(): Follow up to 5 redirects via Browserbase fetchAPI"]
    CheckJB{"Known job board?"}
    FallbackURL["fallbackHomepageUrl(company)"]
    Session["Create Browserbase session (timeout 120s) + init Stagehand (openai/gpt-4o)"]
    Home["Navigate homepage -> stagehand.extract(homepageSchema)"]
    SubPages["Rank & pick up to 3 internal links (about, blog, engineering, product, team, careers)"]
    Crawl["Visit each sub-page -> stagehand.extract(subPageSchema)"]
    Synth["synthesizeDossier(): OpenAI gpt-4o -> validate with dossierSchema (Zod)"]
    FB["buildFallbackDossier() if LLM output invalid/empty"]
  end

  Agent --> Resolve --> CheckJB
  CheckJB -->|Yes or error| FallbackURL --> Session
  CheckJB -->|No| Session
  Session --> Home --> SubPages --> Crawl --> Synth
  Synth -->|Zod pass| Save["UPDATE jobs SET company_research = dossier"]
  Synth -->|Parse/validation fail| FB --> Save
  Save --> PH["trackPostHogEvent('company_researched')"]
  PH --> Reval["revalidatePath('/find-jobs/' + jobId)"]
  Reval --> Refresh["Client router.refresh() shows dossier"]
```

## Key Technical Details

### 1. Redirect Resolution & Job-Board Detection

Job listings from Adzuna often redirect through job boards. `resolveHomepageUrl` follows up to `MAX_REDIRECTS = 5` HTTP redirects using `bb.fetchAPI.create({ allowRedirects: false, proxies: false })`. If the resolved hostname matches any known job board:
- `adzuna.com`, `greenhouse.io`, `lever.co`, `workdayjobs.com`, `myworkdayjobs.com`, `ashbyhq.com`, `workable.com`, `smartrecruiters.com`, `icims.com`, `jobvite.com`, `bamboohr.com`

it falls back to `https://www.<cleaned-company-name>.com`.

### 2. Graceful Degradation

- If `BROWSERBASE_API_KEY`, `BROWSERBASE_PROJECT_ID`, or `OPENAI_API_KEY` are missing during `collectBrowserResearch`, browser crawling is skipped and a warning is logged to `public.agent_logs`. The agent still synthesizes a dossier from the saved job posting and candidate profile.
- Sub-page failures are caught individually and skipped without aborting the run.
- `stagehand.close()` always runs in a `finally` block so remote sessions are cleaned up.
- If `gpt-4o` returns empty or invalid JSON that fails `dossierSchema.safeParse(...)`, `buildFallbackDossier` guarantees a valid `CompanyResearchDossier` object is still returned.

### 3. Zod Schemas Used in `agent/research.ts`

- `homepageSchema`: `oneLiner`, `productSummary`, `signals[]`, `pageLinks[{ url, kind }]`
- `subPageSchema`: `keyPoints[]`, `technologies[]`, `valuesOrCulture[]`, `notable[]`
- `dossierSchema`: Matches `CompanyResearchDossier` in `types/index.ts`:
  - `companyOverview` (string)
  - `techStack` (string[])
  - `culture` (string[])
  - `whyThisRole` (string)
  - `yourEdge` (string[])
  - `gapsToAddress` (string[])
  - `smartQuestions` (string[])
  - `interviewPrep` (string[])
  - `sources` (string[])
