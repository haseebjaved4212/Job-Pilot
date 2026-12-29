/**
 * HTTP client for querying live IT job listings from the Adzuna API.
 *
 * @module lib/adzuna
 */

/** Raw job listing shape returned by the Adzuna search endpoint. */
export type AdzunaJob = {
  id: string;
  title: string;
  company: { display_name: string };
  location: { display_name: string };
  description: string;
  redirect_url: string;
  salary_min?: number;
  salary_max?: number;
  salary_is_predicted: "0" | "1";
  contract_type?: string;
  created: string;
  category: { tag: string; label: string };
};

/**
 * Searches Adzuna's `it-jobs` category (up to 10 results, page 1) for a role
 * and optional location.
 *
 * @param jobTitle - Role or keyword query passed as `what`.
 * @param location - Optional city/state/region passed as `where`.
 * @param country - Two-letter Adzuna country code (defaults to `"us"`).
 * @returns Matching Adzuna job listings, or an empty array if `results` is absent.
 * @throws {Error} When the Adzuna API responds with a non-OK status code.
 */
export async function searchJobs(
  jobTitle: string,
  location: string,
  country: string = "us",
): Promise<AdzunaJob[]> {
  const params = new URLSearchParams({
    app_id: process.env.ADZUNA_APP_ID!,
    app_key: process.env.ADZUNA_APP_KEY!,
    what: jobTitle,
    category: "it-jobs",
    results_per_page: "10",
    "content-type": "application/json",
  });

  if (location) {
    params.set("where", location);
  }

  const response = await fetch(
    `https://api.adzuna.com/v1/api/jobs/${country}/search/1?${params}`,
  );

  if (!response.ok) {
    throw new Error(`Adzuna API error: ${response.status}`);
  }

  const data = (await response.json()) as { results?: AdzunaJob[] };
  return data.results ?? [];
}
