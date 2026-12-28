import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(rootDir, "dist");

function readDist(rel) {
  return fs.readFileSync(path.join(distDir, rel), "utf8");
}

describe("Social links semantics and navigation landmarks (dist/)", () => {
  const pages = [
    { rel: "index.html", expectedSocialLists: 2 },
    { rel: "projects/index.html", expectedSocialLists: 1 },
    { rel: "projects/g-helper-linux/index.html", expectedSocialLists: 1 },
    { rel: "404.html", expectedSocialLists: 1 },
  ];

  it("renders only the primary Main nav landmark without duplicate social nav landmarks", () => {
    for (const { rel } of pages) {
      const html = readDist(rel);
      const navTags = [...html.matchAll(/<nav\b[^>]*>/gi)].map((m) => m[0]);

      assert.equal(
        navTags.length,
        1,
        `dist/${rel} should render exactly 1 <nav> landmark, found ${navTags.length}: ${navTags.join(", ")}`
      );
      assert.match(
        navTags[0],
        /\baria-label="Main"/i,
        `dist/${rel} <nav> landmark should be labeled "Main"`
      );
      assert.doesNotMatch(
        html,
        /<nav\b[^>]*aria-label="Social profiles"/i,
        `dist/${rel} must not render a <nav> landmark for social profiles`
      );
    }
  });

  it("renders social profiles as a semantic list with list items wrapping each link", () => {
    for (const { rel, expectedSocialLists } of pages) {
      const html = readDist(rel);
      const lists = [
        ...html.matchAll(
          /<ul\b[^>]*class="networks"[^>]*aria-label="Social profiles"[^>]*>([\s\S]*?)<\/ul>/gi
        ),
      ];

      assert.equal(
        lists.length,
        expectedSocialLists,
        `dist/${rel} should render ${expectedSocialLists} .networks social list(s), found ${lists.length}`
      );

      for (const match of lists) {
        const listBody = match[1];
        const listItems = [...listBody.matchAll(/<li>\s*<a\b[^>]*>[\s\S]*?<\/a>\s*<\/li>/gi)];
        assert.equal(
          listItems.length,
          3,
          `dist/${rel} .networks list should contain 3 <li><a> items, found ${listItems.length}`
        );
      }
    }
  });
});
