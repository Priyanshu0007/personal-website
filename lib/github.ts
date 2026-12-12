import { z } from "zod";
import { envConfig } from "@/utils/envConfig";

/** Re-read GitHub at most once a day. Only 200 answers are cached. */
/**
 * Repositories kept out of the open-source stats: the owner's own projects
 * that live under another account, or anything not worth showing. Matched
 * case-insensitively as "owner/name". Hard-coded for now.
 */
export const EXCLUDED_REPOS: readonly string[] = [
  "ashivliving/react-threesixty",
  "piyushgarg-dev/review-app",
];

/** True when `repo` ("owner/name") is on the exclude list. */
export function isExcludedRepo(repo: string): boolean {
  const key = repo.toLowerCase();
  return EXCLUDED_REPOS.some((excluded) => excluded.toLowerCase() === key);
}

export const GITHUB_REVALIDATE = 86_400;
const TIMEOUT_MS = 4_000;

const searchSchema = z.object({
  total_count: z.number(),
  items: z.array(
    z.object({
      title: z.string(),
      html_url: z.string(),
      repository_url: z.string(),
      closed_at: z.string().nullable(),
      created_at: z.string().nullable().optional(),
    })
  ),
});

export type IssueSearch = z.infer<typeof searchSchema>;

/** The GitHub login from a profile URL such as https://github.com/someone. */
export function githubLogin(profileUrl: string): string | null {
  const match = /github\.com\/([A-Za-z0-9-]+)\/?$/.exec(profileUrl.trim());
  return match?.[1] ?? null;
}

/** "https://api.github.com/repos/owner/name" → "owner/name" */
export const repoOf = (repositoryUrl: string) =>
  repositoryUrl.replace(/^.*\/repos\//, "");

/**
 * GitHub's issue search (which also finds pull requests). Throws when GitHub
 * is unreachable, rate-limited or answers with an unexpected shape.
 */
export async function searchIssues(
  query: string,
  perPage: number
): Promise<IssueSearch> {
  const url = `${envConfig.githubApiUrl}/search/issues?q=${encodeURIComponent(
    query
  )}&per_page=${perPage}`;
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "portfolio-open-source-stats",
  };
  if (envConfig.githubToken) {
    headers.Authorization = `Bearer ${envConfig.githubToken}`;
  }
  const res = await fetch(url, {
    headers,
    next: { revalidate: GITHUB_REVALIDATE },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`GitHub search failed: ${res.status}`);
  return searchSchema.parse(await res.json());
}
