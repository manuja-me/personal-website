export interface GitHubRepoIdentifier {
  owner: string;
  repo: string;
}

export interface GitHubRepoStats {
  stars: number;
  pushedAt?: string;
  updatedLabel?: string;
  latestRelease?: string;
  releaseUrl?: string;
}

export interface GitHubStatsOptions {
  fetchImpl?: typeof fetch;
  token?: string;
  timeoutMs?: number;
  bypassCache?: boolean;
}

const GITHUB_API_BASE = "https://api.github.com";
const DEFAULT_TIMEOUT_MS = 5000;
const USER_AGENT = "manuja-me-personal-website-build";

const monthYearFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const statsCache = new Map<string, Promise<GitHubRepoStats | undefined>>();

export function parseGitHubRepoUrl(sourceUrl?: string): GitHubRepoIdentifier | null {
  if (!sourceUrl) return null;
  let parsed: URL;
  try {
    parsed = new URL(sourceUrl);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== "github.com" && host !== "www.github.com") {
    return null;
  }

  const segments = parsed.pathname.split("/").filter(Boolean);
  if (segments.length !== 2) {
    return null;
  }

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, "");
  if (!owner || !repo) {
    return null;
  }

  return { owner, repo };
}

export function formatUpdatedMonth(isoDate?: string): string | undefined {
  if (!isoDate) return undefined;
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return undefined;
  }
  return monthYearFormatter.format(date);
}

export function clearGitHubStatsCache(): void {
  statsCache.clear();
}

async function fetchJsonWithTimeout(
  url: string,
  headers: Record<string, string>,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<Response | undefined> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, {
      headers,
      signal: controller.signal,
    });
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

async function loadGitHubRepoStats(
  { owner, repo }: GitHubRepoIdentifier,
  options: GitHubStatsOptions
): Promise<GitHubRepoStats | undefined> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    return undefined;
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const token = (options.token ?? process.env.GITHUB_TOKEN ?? "").trim();

  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": USER_AGENT,
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const encodedOwner = encodeURIComponent(owner);
  const encodedRepo = encodeURIComponent(repo);
  const repoUrl = `${GITHUB_API_BASE}/repos/${encodedOwner}/${encodedRepo}`;
  const releaseApiUrl = `${repoUrl}/releases/latest`;

  const [repoResponse, releaseResponse] = await Promise.all([
    fetchJsonWithTimeout(repoUrl, headers, fetchImpl, timeoutMs),
    fetchJsonWithTimeout(releaseApiUrl, headers, fetchImpl, timeoutMs),
  ]);

  if (!repoResponse || !repoResponse.ok) {
    return undefined;
  }

  let repoData: Record<string, unknown>;
  try {
    repoData = (await repoResponse.json()) as Record<string, unknown>;
  } catch {
    return undefined;
  }

  const rawStars = repoData.stargazers_count;
  const stars =
    typeof rawStars === "number" && Number.isFinite(rawStars) && rawStars >= 0 ? rawStars : 0;

  const pushedAt = typeof repoData.pushed_at === "string" ? repoData.pushed_at : undefined;
  const updatedLabel = formatUpdatedMonth(pushedAt);

  let latestRelease: string | undefined;
  let releaseUrl: string | undefined;

  if (releaseResponse && releaseResponse.ok) {
    try {
      const releaseData = (await releaseResponse.json()) as Record<string, unknown>;
      const tag = typeof releaseData.tag_name === "string" ? releaseData.tag_name.trim() : "";
      const htmlUrl =
        typeof releaseData.html_url === "string" && /^https:\/\//i.test(releaseData.html_url)
          ? releaseData.html_url
          : undefined;
      if (tag) {
        latestRelease = tag;
        releaseUrl = htmlUrl;
      }
    } catch {
      // Ignore malformed release payloads and return repository metadata.
    }
  }

  return {
    stars,
    ...(pushedAt ? { pushedAt } : {}),
    ...(updatedLabel ? { updatedLabel } : {}),
    ...(latestRelease ? { latestRelease } : {}),
    ...(releaseUrl ? { releaseUrl } : {}),
  };
}

export function getGitHubRepoStats(
  sourceUrl?: string,
  options: GitHubStatsOptions = {}
): Promise<GitHubRepoStats | undefined> {
  const parsed = parseGitHubRepoUrl(sourceUrl);
  if (!parsed) {
    return Promise.resolve(undefined);
  }

  if (options.bypassCache) {
    return loadGitHubRepoStats(parsed, options);
  }

  const cacheKey = `${parsed.owner.toLowerCase()}/${parsed.repo.toLowerCase()}`;
  const cached = statsCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const promise = loadGitHubRepoStats(parsed, options);
  statsCache.set(cacheKey, promise);
  return promise;
}
