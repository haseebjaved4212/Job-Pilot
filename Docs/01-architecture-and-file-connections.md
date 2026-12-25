# File-to-File Connections and Dependency Map

This document lists every verified internal import (`@/...` or `./...`), HTTP fetch call to `/api/...`, Server Action call, and database/storage table reference across the `Job-Pilot` repository.

## Visual Dependency Graph (Core Layers)

```mermaid
flowchart LR
  subgraph Entry["Pages & Layouts"]
    P_Home["app/page.tsx"]
    P_Login["app/(auth)/login/page.tsx"]
    P_Dash["app/dashboard/page.tsx"]
    P_Prof["app/profile/page.tsx"]
    P_Find["app/find-jobs/page.tsx"]
    P_Job["app/find-jobs/[id]/page.tsx"]
  end

  subgraph ClientUI["Interactive Client Components"]
    C_Login["LoginCard.tsx"]
    C_PPC["ProfilePageClient.tsx"]
    C_PF["ProfileForm.tsx"]
    C_RS["ResumeSection.tsx"]
    C_FJC["FindJobsClient.tsx"]
    C_RCB["ResearchCompanyButton.tsx"]
    C_Logout["PostHogLogoutLink.tsx"]
  end

  subgraph Server["Server Actions, Agents & Route Handlers"]
    SA_Prof["actions/profile.ts"]
    API_OAuth["/api/auth/oauth/[provider]"]
    API_CB["(auth)/callback/route.ts"]
    API_Out["/api/auth/logout"]
    API_Ref["/api/auth/refresh"]
    API_Jobs["/api/jobs"]
    API_Find["/api/agent/find"]
    API_Res["/api/agent/research"]
    API_RGen["/api/resume/generate/route.tsx"]
    API_RDl["/api/resume/download"]
    AG_Res["agent/research.ts"]
  end

  subgraph Libs["lib/ & types/"]
    L_Auth["lib/auth.ts"]
    L_IS["lib/insforge-server.ts"]
    L_IC["lib/insforge-client.ts"]
    L_Adz["lib/adzuna.ts"]
    L_BB["lib/browserbase.ts"]
    L_PHC["lib/posthog-client.ts"]
    L_PHS["lib/posthog-server.ts"]
    L_PU["lib/profile-utils.ts"]
    L_U["lib/utils.ts"]
    T["types/index.ts"]
  end

  P_Login --> C_Login
  C_Login -->|GET| API_OAuth --> API_CB
  C_Logout -->|GET| API_Out
  C_Logout --> L_PHC

  P_Prof --> C_PPC
  C_PPC --> C_PF & C_RS
  C_PF -->|Server Action| SA_Prof
  C_RS -->|Server Action| SA_Prof
  C_RS -->|POST| API_RGen
  C_RS -->|GET| API_RDl

  P_Find --> C_FJC
  C_FJC -->|GET| API_Jobs
  C_FJC -->|POST| API_Find

  P_Job --> C_RCB
  C_RCB -->|POST| API_Res --> AG_Res --> L_BB

  SA_Prof --> L_Auth & L_IS & L_PHS & L_PU & T
  API_Find --> L_Auth & L_IS & L_Adz & L_PHS & L_U & T
  API_Res --> L_Auth & L_IS & L_PHS & T
  API_Jobs --> L_Auth & L_IS & L_U & T
  API_RGen --> L_Auth & L_IS & T
  API_RDl --> L_Auth & L_IS
  L_Auth --> L_IS
  L_IC -->|refreshEndpoint| API_Ref
```

## Complete Internal Import Table (Every Source File)

| Source File | Imports These Internal Files |
| --- | --- |
| `actions/profile.ts` | `@/lib/auth`, `@/lib/insforge-server`, `@/lib/posthog-server`, `@/lib/profile-utils`, `@/types` |
| `agent/research.ts` | `@/lib/browserbase`, `@/types` |
| `app/(auth)/callback/route.ts` | None (uses `@insforge/sdk/ssr` directly) |
| `app/(auth)/login/page.tsx` | `@/components/auth/LoginCard`, `@/components/layout/Footer`, `@/components/layout/Navbar`, `@/lib/auth` |
| `app/api/agent/find/route.ts` | `@/lib/auth`, `@/lib/insforge-server`, `@/lib/adzuna`, `@/lib/posthog-server`, `@/lib/utils`, `@/types` |
| `app/api/agent/research/route.ts` | `@/agent/research`, `@/lib/auth`, `@/lib/insforge-server`, `@/lib/posthog-server`, `@/types` |
| `app/api/auth/logout/route.ts` | None (uses `@insforge/sdk/ssr` directly) |
| `app/api/auth/oauth/[provider]/route.ts` | None (uses `@insforge/sdk/ssr` directly) |
| `app/api/auth/refresh/route.ts` | None (uses `@insforge/sdk/ssr` directly) |
| `app/api/jobs/route.ts` | `@/lib/auth`, `@/lib/insforge-server`, `@/lib/utils`, `@/types` |
| `app/api/resume/download/route.ts` | `@/lib/insforge-server`, `@/lib/auth` |
| `app/api/resume/generate/ResumePDF.tsx` | `@/types` |
| `app/api/resume/generate/route.tsx` | `@/lib/auth`, `@/lib/insforge-server`, `@/types`, `./ResumePDF` |
| `app/dashboard/page.tsx` | `@/components/analytics/PostHogIdentify`, `@/components/dashboard/StatsBar`, `@/components/dashboard/RecentActivity`, `@/components/dashboard/AnalyticsCharts`, `@/components/profile/ProfileAttentionBanner`, `@/components/layout/Navbar`, `@/lib/auth`, `@/lib/insforge-server`, `@/lib/profile-utils`, `@/lib/utils`, `@/types` |
| `app/find-jobs/[id]/page.tsx` | `@/components/analytics/PostHogIdentify`, `@/components/job-details/CompanyResearch`, `@/components/job-details/JobActions`, `@/components/job-details/JobDescription`, `@/components/job-details/JobInfo`, `@/components/job-details/MatchScore`, `@/components/layout/Navbar`, `@/lib/auth`, `@/lib/insforge-server`, `@/types` |
| `app/find-jobs/page.tsx` | `@/components/analytics/PostHogIdentify`, `@/components/find-jobs/FindJobsClient`, `@/components/layout/Navbar`, `@/lib/auth`, `@/lib/insforge-server`, `@/types` |
| `app/layout.tsx` | `./globals.css` (plus `next/font/google`) |
| `app/page.tsx` | `@/components/homepage/CTASection`, `@/components/homepage/Features`, `@/components/homepage/Hero`, `@/components/homepage/HowItWorks`, `@/components/homepage/SuccessStory`, `@/components/layout/Footer`, `@/components/layout/Navbar` |
| `app/profile/page.tsx` | `@/components/analytics/PostHogIdentify`, `@/components/layout/Navbar`, `@/components/profile/ProfileAttentionBanner`, `@/components/profile/ProfilePageClient`, `@/lib/auth`, `@/lib/insforge-server`, `@/lib/profile-utils`, `@/types` |
| `components/analytics/PostHogIdentify.tsx` | `@/lib/posthog-client` |
| `components/analytics/PostHogLogoutLink.tsx` | `@/lib/posthog-client` |
| `components/find-jobs/FindJobsClient.tsx` | `@/components/find-jobs/SearchControls`, `@/components/find-jobs/JobFilters`, `@/components/find-jobs/JobsTable`, `@/components/find-jobs/JobsPagination`, `@/types` |
| `components/find-jobs/JobsTable.tsx` | `@/lib/utils`, `@/types` |
| `components/job-details/CompanyResearch.tsx` | `@/components/job-details/ResearchCompanyButton`, `@/types` |
| `components/job-details/JobInfo.tsx` | `@/lib/utils`, `@/types` |
| `components/job-details/ResearchCompanyButton.tsx` | `@/types` |
| `components/layout/Footer.tsx` | `@/components/layout/Logo` |
| `components/layout/Navbar.tsx` | `@/components/layout/Logo`, `@/components/analytics/PostHogLogoutLink` |
| `components/profile/ProfileAttentionBanner.tsx` | `@/types` |
| `components/profile/ProfileForm.tsx` | `@/actions/profile`, `@/types` |
| `components/profile/ProfilePageClient.tsx` | `@/actions/profile`, `@/types`, `./ProfileForm`, `./ResumeSection` |
| `components/profile/ResumeSection.tsx` | `@/actions/profile` |
| `instrumentation-client.ts` | `@/lib/posthog-client` |
| `lib/auth.ts` | `@/lib/insforge-server` |
| `lib/profile-utils.ts` | `@/types` |

## Runtime API & Action Call Map (Who Calls Each Endpoint)

| Endpoint / Action | Method / Type | Called By | Route / File That Handles It |
| --- | --- | --- | --- |
| `/api/auth/oauth/google` | `GET` (link) | `components/auth/LoginCard.tsx` | `app/api/auth/oauth/[provider]/route.ts` |
| `/api/auth/oauth/github` | `GET` (link) | `components/auth/LoginCard.tsx` | `app/api/auth/oauth/[provider]/route.ts` |
| `/callback` | `GET` (OAuth redirect) | InsForge OAuth redirect target | `app/(auth)/callback/route.ts` |
| `/api/auth/logout` | `GET` (link) | `components/analytics/PostHogLogoutLink.tsx` | `app/api/auth/logout/route.ts` |
| `/api/auth/refresh` | `POST` (SDK) | `lib/insforge-client.ts` | `app/api/auth/refresh/route.ts` |
| `/api/jobs` | `GET` (`fetch`) | `components/find-jobs/FindJobsClient.tsx` | `app/api/jobs/route.ts` |
| `/api/agent/find` | `POST` (`fetch`) | `components/find-jobs/FindJobsClient.tsx` | `app/api/agent/find/route.ts` |
| `/api/agent/research` | `POST` (`fetch`) | `components/job-details/ResearchCompanyButton.tsx` | `app/api/agent/research/route.ts` |
| `/api/resume/generate` | `POST` (`fetch`) | `components/profile/ResumeSection.tsx` | `app/api/resume/generate/route.tsx` |
| `/api/resume/download` | `GET` (link / `window.open`) | `components/profile/ResumeSection.tsx` | `app/api/resume/download/route.ts` |
| `saveProfile` | Server Action | `components/profile/ProfileForm.tsx` | `actions/profile.ts` |
| `uploadResume` | Server Action | `components/profile/ResumeSection.tsx` | `actions/profile.ts` |
| `extractProfile` | Server Action | `components/profile/ResumeSection.tsx` | `actions/profile.ts` |

## Database & Storage Connection Map

| Table / Bucket | Read By | Written / Updated By |
| --- | --- | --- |
| `public.profiles` | `lib/auth.ts`, `app/(auth)/callback/route.ts`, `app/dashboard/page.tsx`, `app/profile/page.tsx`, `actions/profile.ts`, `app/api/agent/find/route.ts`, `app/api/agent/research/route.ts`, `app/api/resume/generate/route.tsx`, `app/api/resume/download/route.ts` | Trigger `on_auth_user_created` (insert), `actions/profile.ts` (update), `app/api/resume/generate/route.tsx` (update `resume_pdf_url`) |
| `public.agent_runs` | `app/dashboard/page.tsx` | `app/api/agent/find/route.ts` (insert `running`, update `completed` or `failed`) |
| `public.jobs` | `app/dashboard/page.tsx`, `app/find-jobs/page.tsx`, `app/find-jobs/[id]/page.tsx`, `app/api/jobs/route.ts`, `app/api/agent/research/route.ts` | `app/api/agent/find/route.ts` (insert scored jobs), `app/api/agent/research/route.ts` (update `company_research`) |
| `public.agent_logs` | Not queried by UI currently | `app/api/agent/research/route.ts` (inserts info/warning/success/error logs) |
| Storage bucket `resumes` | `actions/profile.ts` (`extractProfile`), `app/api/resume/download/route.ts` | `actions/profile.ts` (`uploadResume`), `app/api/resume/generate/route.tsx` |

## Notable Unused / Unwired Files

- `components/profile/ConnectedAccounts.tsx`: Exists in the repository but is not imported by `ProfilePageClient.tsx` or any page. It calls `POST /api/linkedin/connect` and `POST /api/linkedin/save-context`, neither of which exists in `app/api/`.
- `lib/insforge-client.ts`: Configures the browser-side InsForge client pointing to `/api/auth/refresh`, but is currently not imported by any component (auth is handled server-side via cookies and route handlers).
- `components/dashboard/AnalyticsCharts.tsx`, `RecentActivity.tsx`, `StatsBar.tsx`: All three are actively imported by `app/dashboard/page.tsx`.
