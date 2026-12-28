import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  clearGitHubStatsCache,
  formatUpdatedMonth,
  getGitHubRepoStats,
  parseGitHubRepoUrl,
} from "../src/lib/githubStats.ts";

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("githubStats", () => {
  beforeEach(() => {
    clearGitHubStatsCache();
  });

  it("parses valid GitHub repository URLs and rejects invalid or non-GitHub URLs", () => {
    assert.deepEqual(parseGitHubRepoUrl("https://github.com/manuja-me/vuln-radar"), {
      owner: "manuja-me",
      repo: "vuln-radar",
    });
    assert.deepEqual(parseGitHubRepoUrl("https://github.com/manuja-me/Linux-Configs/"), {
      owner: "manuja-me",
      repo: "Linux-Configs",
    });
    assert.deepEqual(parseGitHubRepoUrl("https://www.github.com/IEEEUWU/ieee-frontend.git"), {
      owner: "IEEEUWU",
      repo: "ieee-frontend",
    });
    assert.equal(parseGitHubRepoUrl("https://gitlab.com/manuja-me/vuln-radar"), null);
    assert.equal(parseGitHubRepoUrl("https://github.com/manuja-me"), null);
    assert.equal(parseGitHubRepoUrl("https://github.com/manuja-me/vuln-radar/issues"), null);
    assert.equal(parseGitHubRepoUrl("not-a-url"), null);
    assert.equal(parseGitHubRepoUrl(undefined), null);
  });

  it("formats ISO pushed_at timestamps in UTC Month Year format", () => {
    assert.equal(formatUpdatedMonth("2026-03-15T12:00:00Z"), "Mar 2026");
    assert.equal(formatUpdatedMonth("2026-02-01T00:00:00Z"), "Feb 2026");
    assert.equal(formatUpdatedMonth("2025-12-31T23:59:59Z"), "Dec 2025");
    assert.equal(formatUpdatedMonth("invalid-date"), undefined);
    assert.equal(formatUpdatedMonth(undefined), undefined);
  });

  it("fetches and maps repository stars, latest release, and updated date with GITHUB_TOKEN", async () => {
    const requests = [];
    const fetchImpl = async (url, init) => {
      requests.push({ url: String(url), headers: init?.headers });
      if (String(url).endsWith("/releases/latest")) {
        return jsonResponse({
          tag_name: "v1.5.2",
          html_url: "https://github.com/manuja-me/vuln-radar/releases/tag/v1.5.2",
        });
      }
      return jsonResponse({
        stargazers_count: 24,
        pushed_at: "2026-03-18T08:30:00Z",
      });
    };

    const stats = await getGitHubRepoStats("https://github.com/manuja-me/vuln-radar", {
      fetchImpl,
      token: "ghs_test_token",
    });

    assert.deepEqual(stats, {
      stars: 24,
      pushedAt: "2026-03-18T08:30:00Z",
      updatedLabel: "Mar 2026",
      latestRelease: "v1.5.2",
      releaseUrl: "https://github.com/manuja-me/vuln-radar/releases/tag/v1.5.2",
    });
    assert.equal(requests.length, 2);
    assert.equal(requests[0].headers.Authorization, "Bearer ghs_test_token");
    assert.equal(requests[0].headers.Accept, "application/vnd.github+json");
  });

  it("memoizes requests per repository across repeated calls", async () => {
    let callCount = 0;
    const fetchImpl = async (url) => {
      callCount += 1;
      if (String(url).endsWith("/releases/latest")) {
        return jsonResponse({ message: "Not Found" }, 404);
      }
      return jsonResponse({
        stargazers_count: 18,
        pushed_at: "2026-03-10T10:00:00Z",
      });
    };

    const [first, second] = await Promise.all([
      getGitHubRepoStats("https://github.com/manuja-me/habit-tracker", { fetchImpl, token: "" }),
      getGitHubRepoStats("https://github.com/MANUJA-ME/Habit-Tracker/", { fetchImpl, token: "" }),
    ]);

    assert.equal(callCount, 2);
    assert.deepEqual(first, second);
    assert.deepEqual(first, {
      stars: 18,
      pushedAt: "2026-03-10T10:00:00Z",
      updatedLabel: "Mar 2026",
    });
  });

  it("omits release fields cleanly when /releases/latest returns HTTP 404", async () => {
    const fetchImpl = async (url) => {
      if (String(url).endsWith("/releases/latest")) {
        return jsonResponse({ message: "Not Found" }, 404);
      }
      return jsonResponse({
        stargazers_count: 0,
        pushed_at: "2026-02-14T16:45:00Z",
      });
    };

    const stats = await getGitHubRepoStats("https://github.com/manuja-me/sinhala-explainer", {
      fetchImpl,
      token: "",
    });

    assert.deepEqual(stats, {
      stars: 0,
      pushedAt: "2026-02-14T16:45:00Z",
      updatedLabel: "Feb 2026",
    });
    assert.equal(stats?.latestRelease, undefined);
    assert.equal(stats?.releaseUrl, undefined);
  });

  it("returns undefined on HTTP 403/429 rate limits and network errors", async () => {
    const rateLimited = await getGitHubRepoStats("https://github.com/manuja-me/vuln-radar", {
      fetchImpl: async () => jsonResponse({ message: "API rate limit exceeded" }, 403),
      token: "",
      bypassCache: true,
    });
    assert.equal(rateLimited, undefined);

    const tooMany = await getGitHubRepoStats("https://github.com/manuja-me/vuln-radar", {
      fetchImpl: async () => jsonResponse({ message: "Too Many Requests" }, 429),
      token: "",
      bypassCache: true,
    });
    assert.equal(tooMany, undefined);

    const networkError = await getGitHubRepoStats("https://github.com/manuja-me/vuln-radar", {
      fetchImpl: async () => {
        throw new Error("ECONNREFUSED");
      },
      token: "",
      bypassCache: true,
    });
    assert.equal(networkError, undefined);
  });

  it("aborts and returns undefined when a request exceeds timeoutMs", async () => {
    const timedOut = await getGitHubRepoStats("https://github.com/manuja-me/vuln-radar", {
      fetchImpl: (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
      token: "",
      timeoutMs: 25,
      bypassCache: true,
    });

    assert.equal(timedOut, undefined);
  });
});
