# Profile and Resume Pipeline

The `/profile` area handles user profile editing, completion scoring, PDF resume upload, AI resume parsing, AI resume generation, and private PDF downloads.

## Involved Files

- `app/profile/page.tsx`: Server Component that fetches the user's row from `public.profiles`, calculates completion via `lib/profile-utils.ts`, and renders `ProfileAttentionBanner` + `ProfilePageClient`.
- `components/profile/ProfileAttentionBanner.tsx`: Displays profile completion percentage and missing field badges.
- `components/profile/ProfilePageClient.tsx`: Client coordinator linking `ResumeSection` and `ProfileForm` via a `ref` (`ProfileFormHandle`) so extracted resume fields automatically populate the form.
- `components/profile/ProfileForm.tsx`: Full multi-section profile editor that calls the `saveProfile` Server Action.
- `components/profile/ResumeSection.tsx`: Drag-and-drop PDF uploader (`uploadResume`), AI extractor button (`extractProfile`), AI resume generator button (`POST /api/resume/generate`), and download link (`/api/resume/download`).
- `actions/profile.ts`: Houses the three Server Actions (`saveProfile`, `uploadResume`, `extractProfile`).
- `lib/profile-utils.ts`: Exports `calculateCompletion`.
- `app/api/resume/generate/route.tsx`: Calls OpenAI `gpt-4o`, renders PDF buffer via `ResumePDF.tsx`, uploads to InsForge Storage, updates `profiles.resume_pdf_url`.
- `app/api/resume/generate/ResumePDF.tsx`: React PDF layout built with `@react-pdf/renderer`.
- `app/api/resume/download/route.ts`: Authenticates the user, reads `profiles.resume_pdf_url`, downloads from the private `resumes` bucket, and streams inline PDF bytes.

## Data Flow Between Files

```mermaid
flowchart TD
  Page["app/profile/page.tsx"] -->|loads profile + completion| Client["ProfilePageClient.tsx"]
  Client --> Banner["ProfileAttentionBanner.tsx"]
  Client --> RS["ResumeSection.tsx"]
  Client --> PF["ProfileForm.tsx"]

  RS -->|1. uploadResume(formData)| SA["actions/profile.ts"]
  SA -->|remove + upload {uid}/resume.pdf| Bucket["InsForge Storage: resumes"]
  SA -->|update resume_pdf_url| DB["public.profiles"]

  RS -->|2. extractProfile()| SA
  SA -->|download {uid}/resume.pdf| Bucket
  SA -->|pdf-parse text extraction| Parse["pdf-parse/lib/pdf-parse.js"]
  Parse -->|first 6000 chars| GPT1["OpenAI gpt-4o (JSON mode)"]
  GPT1 -->|ExtractedProfile| Client
  Client -->|onExtracted callback via ref| PF

  PF -->|3. saveProfile(data)| SA
  SA -->|calculateCompletion| PU["lib/profile-utils.ts"]
  SA -->|update row + is_complete| DB
  SA -->|track profile_completed if newly true| PH["lib/posthog-server.ts"]

  RS -->|4. POST /api/resume/generate| Gen["app/api/resume/generate/route.tsx"]
  Gen -->|select * from profiles| DB
  Gen -->|rewrite summary + bullets| GPT2["OpenAI gpt-4o (JSON mode)"]
  GPT2 -->|GeneratedContent| PDF["ResumePDF.tsx (@react-pdf/renderer)"]
  PDF -->|renderToBuffer -> Blob| Bucket
  Gen -->|update resume_pdf_url| DB

  RS -->|5. window.open /api/resume/download| DL["app/api/resume/download/route.ts"]
  DL -->|read resume_pdf_url + download| Bucket
  DL -->|Content-Type: application/pdf| Browser["Browser PDF Viewer"]
```

## Key Implementation Details

### 1. Completion Scoring (`lib/profile-utils.ts`)

`calculateCompletion` checks 9 fields (`MissingField` union in `types/index.ts`):
- `FULL NAME`
- `PHONE`
- `LOCATION`
- `JOB TITLE`
- `EXPERIENCE LEVEL`
- `YEARS EXP`
- `SKILLS` (array length > 0)
- `WORK EXPERIENCE` (array length > 0)
- `EDUCATION` (`education.degree` truthy)

`isComplete` is `true` only when `missingFields.length === 0`. `completionPercent` is rounded to the nearest integer. When `saveProfile` transitions `is_complete` from `false` to `true`, it fires a PostHog `profile_completed` event.

### 2. PDF Upload Constraints (`uploadResume`)

- Accepts only `application/pdf`.
- Enforces a 2 MB maximum (`2 * 1024 * 1024` bytes).
- Always writes to the deterministic private path `{user.id}/resume.pdf`.
- Removes any existing file at that path first because the InsForge SDK storage upload has no upsert option.
- Stores only the storage path in `profiles.resume_pdf_url` (never a public URL).

### 3. Why `pdf-parse/lib/pdf-parse.js` Is Imported Directly

In `actions/profile.ts`, `pdf-parse` is loaded via `require("pdf-parse/lib/pdf-parse.js")` rather than the package root. This bypasses `pdf-parse/index.js` debug mode, which tries to read a local test file when `module.parent` is `null` under Next.js / Turbopack.

### 4. Resume Parsing (`extractProfile`)

- Downloads `{user.id}/resume.pdf` from InsForge Storage.
- Requires at least 50 characters of extracted text.
- Sends up to `6000` characters to `gpt-4o` (`temperature: 0.3`, `max_tokens: 800`, `response_format: { type: "json_object" }`).
- Returns `ExtractedProfile` to `ResumeSection`, which forwards it to `ProfilePageClient` to prefill `ProfileForm` for review before saving.

### 5. Resume Generation (`POST /api/resume/generate`)

- Loads the saved profile row from `public.profiles`.
- Sends profile JSON to `gpt-4o` (`temperature: 0.7`, `max_tokens: 1000`, `response_format: { type: "json_object" }`) to generate a 2 to 3 sentence summary and 3 to 5 action-verb bullets per role.
- Renders a PDF server-side via `renderToBuffer(<ResumePDF ... />)`.
- Converts the Node `Buffer` into a `Blob` (`type: "application/pdf"`), removes the previous `{user.id}/resume.pdf`, uploads the new PDF, updates `profiles.resume_pdf_url`, and calls `revalidatePath("/profile")`.
- On success, `ResumeSection.tsx` opens `/api/resume/download` in a new tab.
