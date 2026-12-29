import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  FEATURED_ARCHIVE_MIN_ARTICLES,
  filterWritingByProject,
  getAdjacentWriting,
  partitionWritingArchive,
} from "../src/lib/writingArchive.ts";

function makeArticle(id, { featured = false, relatedProject = undefined } = {}) {
  return {
    id,
    data: {
      featured,
      relatedProject,
    },
  };
}

describe("partitionWritingArchive", () => {
  it("renders a single All articles list with no Featured section when 4 or fewer posts exist", () => {
    const threePosts = [
      makeArticle("a", { featured: true }),
      makeArticle("b", { featured: true }),
      makeArticle("c", { featured: false }),
    ];
    const fourPosts = [...threePosts, makeArticle("d", { featured: false })];

    for (const catalog of [threePosts, fourPosts]) {
      const result = partitionWritingArchive(catalog);
      assert.equal(result.showFeatured, false);
      assert.deepEqual(result.featuredArticles, []);
      assert.deepEqual(result.listArticles, catalog);
      assert.equal(result.listHeading, "All articles");
    }
  });

  it("splits Featured and More articles with zero overlap when more than 4 posts exist", () => {
    const fivePosts = [
      makeArticle("a", { featured: true }),
      makeArticle("b", { featured: true }),
      makeArticle("c", { featured: false }),
      makeArticle("d", { featured: false }),
      makeArticle("e", { featured: false }),
    ];

    assert.equal(FEATURED_ARCHIVE_MIN_ARTICLES, 5);
    const result = partitionWritingArchive(fivePosts);
    assert.equal(result.showFeatured, true);
    assert.equal(result.listHeading, "More articles");
    assert.deepEqual(
      result.featuredArticles.map((p) => p.id),
      ["a", "b"]
    );
    assert.deepEqual(
      result.listArticles.map((p) => p.id),
      ["c", "d", "e"]
    );

    const featuredIds = new Set(result.featuredArticles.map((p) => p.id));
    for (const post of result.listArticles) {
      assert.equal(featuredIds.has(post.id), false, `Article ${post.id} appeared in both sections`);
    }
  });

  it("omits lower list items when more than 4 posts exist and all are featured", () => {
    const allFeatured = [
      makeArticle("a", { featured: true }),
      makeArticle("b", { featured: true }),
      makeArticle("c", { featured: true }),
      makeArticle("d", { featured: true }),
      makeArticle("e", { featured: true }),
    ];

    const result = partitionWritingArchive(allFeatured);
    assert.equal(result.showFeatured, true);
    assert.equal(result.featuredArticles.length, 5);
    assert.deepEqual(result.listArticles, []);
  });

  it("omits Featured section when more than 4 posts exist and none are featured", () => {
    const noneFeatured = [
      makeArticle("a"),
      makeArticle("b"),
      makeArticle("c"),
      makeArticle("d"),
      makeArticle("e"),
    ];

    const result = partitionWritingArchive(noneFeatured);
    assert.equal(result.showFeatured, false);
    assert.deepEqual(result.featuredArticles, []);
    assert.equal(result.listArticles.length, 5);
    assert.equal(result.listHeading, "All articles");
  });
});

describe("filterWritingByProject", () => {
  const articles = [
    makeArticle("asus-fans", { relatedProject: "g-helper-linux" }),
    makeArticle("tls-rust", { relatedProject: "vulnradar" }),
    makeArticle("nixos-flakes", { relatedProject: "linux-configs" }),
    makeArticle("asus-battery", { relatedProject: "g-helper-linux" }),
  ];

  it("returns matching articles in original order for a project slug", () => {
    const matches = filterWritingByProject(articles, "g-helper-linux");
    assert.deepEqual(
      matches.map((p) => p.id),
      ["asus-fans", "asus-battery"]
    );
  });

  it("returns an empty array when no articles match the project slug", () => {
    assert.deepEqual(filterWritingByProject(articles, "zenith"), []);
  });
});

describe("getAdjacentWriting", () => {
  it("returns nulls when fewer than two articles exist", () => {
    assert.deepEqual(getAdjacentWriting([], 0), { prev: null, next: null });
    assert.deepEqual(getAdjacentWriting(["only"], 0), { prev: null, next: null });
  });

  it("returns circular prev and next articles when two or more articles exist", () => {
    const articles = ["first", "second", "third"];
    assert.deepEqual(getAdjacentWriting(articles, 0), { prev: "third", next: "second" });
    assert.deepEqual(getAdjacentWriting(articles, 1), { prev: "first", next: "third" });
    assert.deepEqual(getAdjacentWriting(articles, 2), { prev: "second", next: "first" });
  });
});
