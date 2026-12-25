# Job Pilot: Architecture and Documentation Guide

This documentation set explains how the `haseebjaved4212/Job-Pilot` repository works end to end and maps how every source file connects to the rest of the codebase. Every detail in these READMEs is derived directly from the repository source files, `package.json`, and SQL migrations.

## What Job Pilot Does

Job Pilot is a Next.js App Router web application that helps a job seeker:

1. Sign in with Google or GitHub via InsForge OAuth PKCE authentication.
2. Upload an existing PDF resume, auto-extract structured profile fields using `pdf-parse` and OpenAI `gpt-4o`, edit and save the profile, or generate a new PDF resume server-side with `@react-pdf/renderer`.
3. Search live IT job listings through the Adzuna API, score each batch against the user's profile using OpenAI `gpt-4o`, and store results and search runs in InsForge (PostgreSQL).
4. Filter, sort, and paginate saved jobs by keyword, match score threshold (`MATCH_THRESHOLD = 70`), and recency.
5. Open any saved job to inspect its match breakdown and run an AI company research agent powered by Browserbase, Stagehand, and OpenAI `gpt-4o` that saves a structured `CompanyResearchDossier` back to PostgreSQL.
6. Track metrics and weekly activity charts on a protected dashboard backed by live database queries and PostHog analytics.

## Verified Tech Stack

From `package.json`:

| Layer | Package | Version | Role |
| --- | --- | --- | --- |
| Framework | `next` | `16.2.7` | App Router, Server Components, Server Actions, Route Handlers |
| UI | `react` / `react-dom` | `19.2.4` | Client and Server UI rendering |
| Styling | `tailwindcss` / `@tailwindcss/postcss` | `^4` | Utility-first styling (`app/globals.css`) |
| Backend & Auth | `@insforge/sdk` | `^1.3.1` | SSR OAuth PKCE auth, PostgreSQL queries, private Storage bucket |
| AI / LLM | `openai` | `^6.42.0` | `gpt-4o` for resume parsing, resume rewriting, job scoring, and dossier synthesis |
| Browser Agent | `@browserbasehq/sdk` | `^2.12.0` | Redirect resolution API and remote browser sessions |
| Web Extraction | `@browserbasehq/stagehand` | `^3.5.0` | Structured LLM-driven extraction from company websites |
| Browser Driver | `playwright-core` | `^1.60.0` | Peer browser automation dependency |
| Validation | `zod` | `^4.4.3` | Schema validation for Stagehand extractions and final dossier |
| PDF Parse | `pdf-parse` | `^1.1.1` | Extract text from uploaded PDF resumes (`pdf-parse/lib/pdf-parse.js`) |
| PDF Render | `@react-pdf/renderer` | `^4.5.1` | Server-side PDF resume generation (`renderToBuffer`) |
| Charts | `recharts` | `^3.8.1` | Dashboard data visualization |
| Icons | `lucide-react` | `^1.17.0` | UI iconography |
| Analytics | `posthog-js` / `posthog-node` | `^1.379.0` / `^5.35.12` | Client identification and server-side event tracking |

## High-Level System Architecture

```mermaid
flowchart TB
  User["Browser / User"]
  Proxy["proxy.ts (Session Refresh & Auth Gate)"]

  subgraph Pages["App Router Pages"]
    Home["app/page.tsx (Landing)"]
    Login["app/(auth)/login/page.tsx"]
    Dash["app/dashboard/page.tsx"]
    Profile["app/profile/page.tsx"]
    Find["app/find-jobs/page.tsx"]
    JobDetail["app/find-jobs/[id]/page.tsx"]
  end

  subgraph ServerLayer["Server Actions & API Routes"]
    OAuth["/api/auth/oauth/[provider] + /callback + /logout + /refresh"]
    ProfileAct["actions/profile.ts (saveProfile, uploadResume, extractProfile)"]
    ResGen["/api/resume/generate + ResumePDF.tsx"]
    ResDl["/api/resume/download"]
    JobsApi["/api/jobs"]
    FindApi["/api/agent/find"]
    ResApi["/api/agent/research"]
  end

  subgraph AgentsAndLibs["Agents & Shared Libraries"]
    ResearchAgent["agent/research.ts"]
    AdzunaLib["lib/adzuna.ts"]
    AuthLib["lib/auth.ts"]
    InsforgeSrv["lib/insforge-server.ts"]
    BBLib["lib/browserbase.ts"]
    PostHog["lib/posthog-server.ts & posthog-client.ts"]
  end

  subgraph External["External Services"]
    InsforgeDB["InsForge PostgreSQL + Storage (resumes bucket)"]
    OpenAI["OpenAI API (gpt-4o)"]
    Adzuna["Adzuna Jobs API"]
    Browserbase["Browserbase + Stagehand"]
    PH["PostHog"]
  end

  User --> Proxy
  Proxy --> Dash & Profile & Find & JobDetail
  User --> Home & Login
  Login --> OAuth
  Profile --> ProfileAct & ResGen & ResDl
  Find --> JobsApi & FindApi
  JobDetail --> ResApi
  ResApi --> ResearchAgent --> BBLib --> Browserbase
  ResearchAgent --> OpenAI
  FindApi --> AdzunaLib --> Adzuna
  FindApi --> OpenAI
  ProfileAct --> OpenAI
  ResGen --> OpenAI
  ProfileAct & ResGen & ResDl & JobsApi & FindApi & ResApi --> AuthLib --> InsforgeSrv --> InsforgeDB
  ProfileAct & FindApi & ResApi --> PostHog --> PH
```

## Directory Structure Overview

```text
job_pilot/
├── actions/
│   └── profile.ts                     # Server Actions: saveProfile, uploadResume, extractProfile
├── agent/
│   └── research.ts                    # Company research agent (Browserbase + Stagehand + GPT-4o)
├── app/
│   ├── (auth)/
│   │   ├── callback/route.ts          # OAuth code exchange and redirect handler
│   │   └── login/page.tsx             # Login page
│   ├── api/
│   │   ├── agent/
│   │   │   ├── find/route.ts          # Adzuna search + GPT-4o scoring + DB insert
│   │   │   └── research/route.ts      # Invokes agent/research.ts and saves dossier
│   │   ├── auth/
│   │   │   ├── logout/route.ts        # Clears session cookies via InsForge SSR SDK
│   │   │   ├── oauth/[provider]/route.ts  # Starts Google/GitHub PKCE OAuth flow
│   │   │   └── refresh/route.ts       # InsForge SSR session refresh endpoint
│   │   ├── jobs/route.ts              # Paginated, filtered, sorted saved jobs API
│   │   └── resume/
│   │       ├── download/route.ts      # Authenticated PDF download proxy
│   │       └── generate/
│   │           ├── ResumePDF.tsx      # @react-pdf/renderer layout component
│   │           └── route.tsx          # GPT-4o rewrite + PDF render + Storage upload
│   ├── dashboard/page.tsx             # Protected dashboard with stats, activity, charts
│   ├── find-jobs/
│   │   ├── page.tsx                   # Protected job search & saved jobs page
│   │   └── [id]/page.tsx              # Protected job detail & company research page
│   ├── profile/page.tsx               # Protected profile & resume manager page
│   ├── globals.css                    # Tailwind CSS v4 styles and theme tokens
│   ├── layout.tsx                     # Root HTML layout and Google Font setup
│   └── page.tsx                       # Public marketing homepage
├── components/
│   ├── analytics/                     # PostHogIdentify, PostHogLogoutLink
│   ├── auth/                          # LoginCard
│   ├── dashboard/                     # AnalyticsCharts, RecentActivity, StatsBar
│   ├── find-jobs/                     # FindJobsClient, JobFilters, JobsPagination, JobsTable, SearchControls
│   ├── homepage/                      # CTASection, Features, Hero, HowItWorks, SuccessStory
│   ├── job-details/                   # CompanyResearch, JobActions, JobDescription, JobInfo, MatchScore, ResearchCompanyButton
│   ├── layout/                        # Footer, Logo, Navbar
│   └── profile/                       # ConnectedAccounts (unused), ProfileAttentionBanner, ProfileForm, ProfilePageClient, ResumeSection
├── lib/
│   ├── adzuna.ts                      # Adzuna API HTTP client
│   ├── auth.ts                        # getCurrentUser, requireUser, getPostLoginRedirectPath
│   ├── browserbase.ts                 # Browserbase SDK singleton
│   ├── insforge-client.ts             # Browser InsForge client (points to /api/auth/refresh)
│   ├── insforge-server.ts             # Server InsForge client using Next.js cookies
│   ├── posthog-client.ts              # Client-side PostHog init/identify/reset
│   ├── posthog-server.ts              # Server-side PostHog event tracking
│   ├── profile-utils.ts               # calculateCompletion (9 required profile fields)
│   └── utils.ts                       # MATCH_THRESHOLD (70), colors, salary/date formatters
├── migrations/                        # 6 PostgreSQL migration SQL files (tables, RLS, triggers)
├── types/
│   └── index.ts                       # Shared TypeScript interfaces and types
├── instrumentation-client.ts          # Next.js client instrumentation hook (init PostHog)
├── proxy.ts                           # Next.js 16 request proxy (session refresh + route guard)
├── next.config.ts                     # Next.js configuration
└── package.json                       # Dependencies and npm scripts
```

## Documentation Index

| File | What It Covers |
| --- | --- |
| `README.md` | Project overview, tech stack, architecture diagram, directory map |
| `01-architecture-and-file-connections.md` | Complete file-to-file import graph, reverse dependency map, API caller map, and unused files |
| `02-auth-and-routing.md` | OAuth PKCE flow, `proxy.ts` guard, session cookies, and route protection |
| `03-profile-and-resume-pipeline.md` | Profile form, Server Actions, completion logic, PDF upload, extraction, generation, download |
| `04-job-search-and-ai-matching.md` | Adzuna search pipeline, GPT-4o batch scoring, `agent_runs`, filtering, and pagination |
| `05-company-research-agent.md` | Job details page, Browserbase/Stagehand crawl pipeline, Zod schemas, fallback dossier |
| `06-dashboard-analytics-and-database.md` | Dashboard stats/charts, PostHog telemetry, PostgreSQL schema, RLS policies, and triggers |
