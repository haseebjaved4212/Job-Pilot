/**
 * Shared match-score constants, color token helpers, and display formatters.
 *
 * @module lib/utils
 */

/** Minimum match score (`0–100`) considered a strong/high job match. */
export const MATCH_THRESHOLD = 70;

/**
 * Returns the Tailwind background token class corresponding to a match score.
 *
 * @param score - Job match score (`0–100`).
 */
export function getMatchScoreColor(score: number): string {
  if (score >= 80) return "bg-success";
  if (score >= 60) return "bg-info";
  return "bg-warning";
}

/**
 * Returns the Tailwind text token class corresponding to a match score.
 *
 * @param score - Job match score (`0–100`).
 */
export function getMatchScoreTextColor(score: number): string {
  if (score >= 80) return "text-success";
  if (score >= 60) return "text-info-medium";
  return "text-warning";
}

/**
 * Formats an optional salary string for display, falling back to an em dash.
 *
 * @param salary - Stored salary range string or `null`.
 */
export function formatSalary(salary: string | null): string {
  return salary ?? "—";
}

/**
 * Formats an ISO timestamp as a relative label (`"Just now"`, `"N hours ago"`,
 * `"Yesterday"`, `"N days ago"`) or a short `"Mon D"` date after 7 days.
 *
 * @param dateString - ISO-8601 date string.
 */
export function formatDate(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffHours / 24);

  if (diffHours < 1) return "Just now";
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
