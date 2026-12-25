<div align="center">
  <img src="public/readme/jobpilot-banner.jpg" alt="JobPilot — AI-Powered Job Search, Resume Builder & Company Research" width="100%" />

  <br />
  <br />

  <p>
    A full-stack personal job-hunting assistant built with Next.js, GPT-4o, InsForge, Adzuna, and Browserbase/Stagehand.
    <br />
    Set up your profile once, discover matching IT roles, generate a clean PDF resume, and research companies before you apply.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js&logoColor=white" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/React-19-149ECA?style=for-the-badge&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 5" />
    <img src="https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
    <br />
    <img src="https://img.shields.io/badge/OpenAI-GPT--4o-412991?style=for-the-badge&logo=openai&logoColor=white" alt="OpenAI GPT-4o" />
    <img src="https://img.shields.io/badge/InsForge-Postgres%20%2B%20Auth-166534?style=for-the-badge" alt="InsForge" />
    <img src="https://img.shields.io/badge/Browserbase-Stagehand-EA580C?style=for-the-badge" alt="Browserbase Stagehand" />
    <img src="https://img.shields.io/badge/PostHog-Analytics-1D4AFF?style=for-the-badge&logo=posthog&logoColor=white" alt="PostHog" />
  </p>
</div>

---

## Overview

Job hunting involves a lot of repetitive prep work: scanning dozens of job postings, figuring out whether your skills actually line up, and researching each company before hitting apply.

**JobPilot** streamlines that workflow into one workspace:

1. Build your career profile manually or auto-fill it from an uploaded PDF resume.
2. Search live IT roles through the Adzuna API and score every job `0–100` against your profile using GPT-4o.
3. Review a transparent match breakdown with matched skills, missing skills, and reasoning.
4. Run an on-demand **Company Research Agent** powered by Browserbase and Stagehand to inspect a company's public website and generate an interview-ready briefing dossier.
5. Track your search activity and score trends on a clean analytics dashboard.

---

## Key Features

- **OAuth Authentication (InsForge Auth)** — Sign in with Google or GitHub. Protected routes (`/dashboard`, `/find-jobs`, `/profile`) are guarded and session-refreshed by `proxy.ts`.
- **Profile Management & AI Resume Parsing** — Save contact details, work history, education, skills, industries, target roles, salary expectations, and work preferences. Upload a PDF resume (up to 2 MB) to private InsForge storage and optionally extract structured fields with `pdf-parse` + GPT-4o.
- **AI Resume PDF Generation** — Rewrites your profile summary and work experience into achievement-focused bullet points with GPT-4o and renders a downloadable PDF server-side via `@react-pdf/renderer`.
- **Job Discovery & Match Scoring** — Searches IT jobs via the Adzuna API (defaulting to US listings, 10 results per search), scores each posting `0–100` with GPT-4o, flags strong matches (`>= 70`), and records every run in Postgres.
- **Searchable Job Inventory** — Filter discovered jobs (`All`, `High Match`, `Low Match`), sort by match score or date (`newest` / `oldest`), search by title or company, and paginate at 20 jobs per page.
- **On-Demand Company Research Agent** — Resolves the employer's domain from redirect links, visits the homepage and up to 3 internal pages (`about`, `blog`, `engineering`, `product`, `team`, `careers`) using Browserbase + Stagehand, and synthesizes a Zod-validated dossier covering:
  - Company overview, tech stack, and culture
  - Why the role likely exists
  - Your competitive edge and gaps to address
  - Tailored questions to ask and interview prep notes
  - Source URLs (falls back gracefully to job/profile synthesis if browser credentials or pages are unavailable)
- **Analytics Dashboard** — Displays an incomplete-profile banner, four live KPI cards (Total Jobs Found, Avg. Match Rate, Companies Researched, Jobs This Week), a merged recent activity feed, and three Recharts visualizations (Company Research Activity, Jobs Found Over Time over the last 7 days, and Match Score Distribution).
- **Product Event Tracking** — Integrated PostHog client and server tracking for key actions and auth events.

---

## How It Works

```text
Sign In (Google / GitHub)
   └──► Complete Profile (or upload PDF & extract with GPT-4o)
           └──► Find Jobs (Adzuna API → GPT-4o match scoring → saved to InsForge)
                   └──► Review Job Details (match score, matched & missing skills)
                           └──► Research Company (Browserbase + Stagehand → GPT-4o dossier)
                                   └──► Apply Directly via External Link
```

---

## Documentation

In-depth architecture and codebase documentation lives in the [`Docs/`](Docs/) folder:

| Guide | Description |
| --- | --- |
| [Documentation Index](Docs/README.md) | System overview, verified tech stack, high-level Mermaid architecture, and directory map |
| [01 · Architecture & File Connections](Docs/01-architecture-and-file-connections.md) | Import graph, reverse dependency map, API caller map, and unused files |
| [02 · Auth & Routing](Docs/02-auth-and-routing.md) | OAuth PKCE flow, `proxy.ts` guard, session cookies, and route protection |
| [03 · Profile & Resume Pipeline](Docs/03-profile-and-resume-pipeline.md) | Profile editor, Server Actions, completion scoring, PDF upload, extraction, generation, and download |
| [04 · Job Search & AI Matching](Docs/04-job-search-and-ai-matching.md) | Adzuna search pipeline, GPT-4o batch scoring, `agent_runs`, filtering, and pagination |
| [05 · Company Research Agent](Docs/05-company-research-agent.md) | Job details page, Browserbase/Stagehand crawl pipeline, Zod schemas, and fallback dossier |
| [06 · Dashboard, Analytics & Database](Docs/06-dashboard-analytics-and-database.md) | Dashboard stats & charts, PostHog telemetry, PostgreSQL schema, RLS policies, and triggers |

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | [Next.js 16](https://nextjs.org/) (App Router, Server Actions, Route Handlers) |
| UI & Styling | [React 19](https://react.dev/), [Tailwind CSS v4](https://tailwindcss.com/), [Lucide React](https://lucide.dev/), [Recharts](https://recharts.org/) |
| Language & Validation | [TypeScript 5](https://www.typescriptlang.org/), [Zod 4](https://zod.dev/) |
| Backend & Database | [InsForge](https://insforge.dev/) (PostgreSQL with RLS, OAuth, private Storage) |
| AI | [OpenAI GPT-4o](https://platform.openai.com/) (job scoring, resume parsing & rewriting, dossier synthesis) |
| Job Data | [Adzuna API](https://developer.adzuna.com/) |
| Browser Agent | [Browserbase](https://www.browserbase.com/) + [Stagehand](https://github.com/browserbase/stagehand) + `playwright-core` |
| PDFs | [`pdf-parse`](https://www.npmjs.com/package/pdf-parse) (extraction), [`@react-pdf/renderer`](https://react-pdf.org/) (generation) |
| Analytics | [PostHog](https://posthog.com/) (`posthog-js`, `posthog-node`) |

---

## Project Structure

```text
job_pilot/
├── Docs/                       # In-depth architecture & module documentation
├── actions/
│   └── profile.ts              # Server actions: saveProfile, uploadResume, extractProfile
├── agent/
│   └── research.ts             # Browserbase + Stagehand + GPT-4o company research agent
├── app/
│   ├── (auth)/
│   │   ├── login/page.tsx      # Google & GitHub OAuth sign-in page
│   │   └── callback/route.ts   # OAuth callback handler
│   ├── api/
│   │   ├── agent/find/         # Adzuna search + GPT-4o batch scoring
│   │   ├── agent/research/     # On-demand company research endpoint
│   │   ├── auth/               # Logout & session refresh routes
│   │   ├── jobs/               # Paginated, filterable job inventory API
│   │   └── resume/             # PDF generation & authenticated download routes
│   ├── dashboard/page.tsx      # Stats, recent activity feed, Recharts visualizations
│   ├── find-jobs/
│   │   ├── page.tsx            # Job search & inventory table
│   │   └── [id]/page.tsx       # Job details, match breakdown, company research dossier
│   ├── profile/page.tsx        # Profile editor & resume management
│   └── page.tsx                # Public landing page
├── components/                 # UI components grouped by feature
├── lib/                        # Adzuna, Auth, Browserbase, InsForge, PostHog, and utils
├── migrations/                 # SQL migrations & Row-Level Security policies
├── types/index.ts              # Shared TypeScript interfaces
└── proxy.ts                    # Session refresh & route protection
```

---

## Database Schema

All tables live in PostgreSQL (InsForge) with Row-Level Security scoped to `auth.uid()`:

| Table / Bucket | Purpose |
| --- | --- |
| `public.profiles` | Candidate profile, preferences, resume storage path, completion flag (auto-created on signup via trigger) |
| `public.agent_runs` | Job discovery run records, search parameters, status, and result counts |
| `public.jobs` | Saved job listings, match scores, skill diffs, and `company_research` JSONB dossiers |
| `public.agent_logs` | Step-by-step logs emitted by the company research agent |
| `storage` (`resumes`) | Private PDF bucket scoped per user (`{user_id}/resume.pdf`) |

---

## API Routes

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/agent/find` | Queries Adzuna for IT roles, scores them via GPT-4o, and saves results |
| `POST` | `/api/agent/research` | Runs the company research agent for a saved job and stores the dossier |
| `GET` | `/api/jobs` | Returns paginated jobs (`search`, `matchFilter`, `sortOption`, `page`) |
| `POST` | `/api/resume/generate` | Generates a polished resume PDF from profile data and uploads it to storage |
| `GET` | `/api/resume/download` | Streams the authenticated user's stored resume PDF |
| `GET` | `/api/auth/oauth/[provider]` | Starts Google or GitHub PKCE OAuth sign-in flow |
| `GET` | `/api/auth/logout` | Signs the user out and clears session |
| `POST` | `/api/auth/refresh` | Refreshes the InsForge auth session |

---

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v20+ recommended)
- `npm`
- Accounts / API keys for [InsForge](https://insforge.dev/), [OpenAI](https://platform.openai.com/), [Adzuna](https://developer.adzuna.com/), [Browserbase](https://www.browserbase.com/), and optionally [PostHog](https://posthog.com/)

### 1. Clone the Repository

```bash
git clone https://github.com/haseebjaved4212/Job-Pilot.git
cd Job-Pilot
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```env
NEXT_PUBLIC_INSFORGE_URL=https://your-project.region.insforge.app
NEXT_PUBLIC_INSFORGE_ANON_KEY=

NEXT_PUBLIC_POSTHOG_KEY=
NEXT_PUBLIC_POSTHOG_HOST=https://eu.i.posthog.com

OPENAI_API_KEY=

BROWSERBASE_API_KEY=
BROWSERBASE_PROJECT_ID=

ADZUNA_APP_ID=
ADZUNA_APP_KEY=
```

> **Note:** If Browserbase credentials are omitted, company research gracefully falls back to generating a dossier solely from the saved job description and your profile.

### 4. Apply Database Migrations

Run the SQL files in [`migrations/`](migrations/) in chronological order against your InsForge Postgres database, and make sure a private storage bucket named `resumes` exists.

### 5. Run Locally

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000).

### Useful Scripts

```bash
npm run dev     # Start the development server
npm run build   # Create a production build
npm run start   # Run the production server
npm run lint    # Lint the codebase with ESLint
```

---

## Analytics Events

Key events tracked with PostHog (see [`.posthog-events.json`](.posthog-events.json) for full metadata):

- **Server-side:** `job_search_started`, `job_found`, `profile_completed`, `company_researched`, `user_signed_in`, `user_sign_in_failed`, `user_signed_out`
- **Client-side:** `get_started_clicked`, `find_first_match_clicked`, `cta_get_started_clicked`, `cta_find_first_match_clicked`, `sign_in_provider_clicked`

---

## Scope & Current Limitations

- **No auto-apply or LinkedIn scraping:** JobPilot helps you discover, evaluate, and research roles, then links directly to the external application page.
- **Single active resume:** One uploaded or AI-generated PDF resume is stored per user at a time.
- **Adzuna region & category:** Searches default to US IT jobs (`category=it-jobs`, 10 results per query).
- **Dashboard charts:** Charts currently aggregate directly from your saved Postgres `jobs` records while PostHog captures event analytics.

---

## Author

**Haseeb Javed** — [@haseebjaved4212](https://github.com/haseebjaved4212)
