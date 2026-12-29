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

function getMetaContent(html, attr, key) {
  const re = new RegExp(
    `<meta\\b[^>]*\\b${attr}=["']${key}["'][^>]*\\bcontent=["']([^"']+)["'][^>]*>`,
    "i"
  );
  const reverseRe = new RegExp(
    `<meta\\b[^>]*\\bcontent=["']([^"']+)["'][^>]*\\b${attr}=["']${key}["'][^>]*>`,
    "i"
  );
  return html.match(re)?.[1] ?? html.match(reverseRe)?.[1] ?? null;
}

function findProjectRow(html, slug) {
  const rows = html.match(/<li\b[^>]*>[\s\S]*?<\/li>/gi) ?? [];
  return rows.find((row) => row.includes(`href="/projects/${slug}/"`)) ?? null;
}

describe("Project screenshots, Picture optimization, SVG fallback, and OG metadata (dist/)", () => {
  const featuredWithScreenshots = ["g-helper-linux", "zenith", "vulnradar"];
  const fallbackProjects = ["linux-configs", "sinhala-explainer", "portfolio"];

  it("renders AVIF and WebP <picture> elements with explicit dimensions and alt text for featured projects on /", () => {
    const home = readDist("index.html");
    for (const slug of featuredWithScreenshots) {
      const card = findProjectRow(home, slug);
      assert.ok(card, `Homepage missing project card for ${slug}`);
      assert.match(card, /<picture\b/i, `Homepage card for ${slug} missing <picture>`);
      assert.match(
        card,
        /<source\b[^>]*type=["']image\/avif["']/i,
        `Homepage card for ${slug} missing AVIF <source>`
      );
      assert.match(
        card,
        /<source\b[^>]*type=["']image\/webp["']/i,
        `Homepage card for ${slug} missing WebP <source>`
      );
      assert.match(
        card,
        /<img\b[^>]*\bwidth=["']\d+["']/i,
        `Homepage card for ${slug} missing width`
      );
      assert.match(
        card,
        /<img\b[^>]*\bheight=["']\d+["']/i,
        `Homepage card for ${slug} missing height`
      );
      assert.match(
        card,
        /<img\b[^>]*\balt=["'][^"']{10,}["']/i,
        `Homepage card for ${slug} missing descriptive alt text`
      );
    }
  });

  it("renders AVIF/WebP <picture> on detail pages for projects with screenshots", () => {
    for (const slug of featuredWithScreenshots) {
      const html = readDist(`projects/${slug}/index.html`);
      assert.match(html, /<picture\b/i, `/projects/${slug}/ missing <picture>`);
      assert.match(
        html,
        /<source\b[^>]*type=["']image\/avif["']/i,
        `/projects/${slug}/ missing AVIF <source>`
      );
      assert.match(
        html,
        /<source\b[^>]*type=["']image\/webp["']/i,
        `/projects/${slug}/ missing WebP <source>`
      );
      assert.match(html, /<img\b[^>]*\bwidth=["']\d+["']/i, `/projects/${slug}/ missing img width`);
      assert.match(
        html,
        /<img\b[^>]*\bheight=["']\d+["']/i,
        `/projects/${slug}/ missing img height`
      );
      assert.doesNotMatch(
        html,
        /<svg\b[^>]*class=["'][^"']*\bart\b/i,
        `/projects/${slug}/ should not fall back to ProjectArt SVG`
      );
    }
  });

  it("falls back to decorative aria-hidden ProjectArt SVG for projects without screenshots", () => {
    const archive = readDist("projects/index.html");
    for (const slug of fallbackProjects) {
      const detail = readDist(`projects/${slug}/index.html`);
      assert.match(
        detail,
        new RegExp(`<svg\\b[^>]*class=["'][^"']*\\bart\\b[^>]*data-project=["']${slug}["']`, "i"),
        `/projects/${slug}/ missing ProjectArt fallback SVG`
      );
      assert.match(
        detail,
        /<svg\b[^>]*aria-hidden=["']true["']/i,
        `/projects/${slug}/ ProjectArt SVG must keep aria-hidden="true"`
      );
      assert.doesNotMatch(
        detail,
        /<picture\b/i,
        `/projects/${slug}/ should not render <picture> when no screenshot is configured`
      );

      const archiveCard = findProjectRow(archive, slug);
      assert.ok(archiveCard, `Archive missing row for ${slug}`);
      assert.match(
        archiveCard,
        /<svg\b[^>]*class=["'][^"']*\bart\b/i,
        `Archive row for ${slug} missing ProjectArt fallback`
      );
    }
  });

  it("renders a zero-JS accessible gallery strip on /projects/zenith/ with 3 slides", () => {
    const zenith = readDist("projects/zenith/index.html");
    const radios = [
      ...zenith.matchAll(
        /<input\b[^>]*type=["']radio["'][^>]*name=["']project-gallery["'][^>]*>/gi
      ),
    ];
    assert.equal(radios.length, 3, "Expected 3 radio inputs in Zenith gallery");
    assert.match(radios[0][0], /\bchecked\b/i, "First gallery slide should be checked by default");

    const thumbs = [...zenith.matchAll(/<label\b[^>]*for=["']gallery-slide-\d+["'][^>]*>/gi)];
    assert.equal(thumbs.length, 3, "Expected 3 thumbnail labels in Zenith gallery");

    const scriptSrcs = [...zenith.matchAll(/<script\b[^>]*src=["']([^"']+)["'][^>]*>/gi)].map(
      (m) => m[1]
    );
    const baselineDetail = readDist("projects/linux-configs/index.html");
    const baselineScriptSrcs = [
      ...baselineDetail.matchAll(/<script\b[^>]*src=["']([^"']+)["'][^>]*>/gi),
    ].map((m) => m[1]);
    assert.deepEqual(
      scriptSrcs,
      baselineScriptSrcs,
      `Expected /projects/zenith/ to match baseline project detail scripts (zero gallery JS), found: ${scriptSrcs.join(", ")}`
    );
  });

  it("generates project-specific OG/Twitter JPEG for projects with screenshots and static 1200x630 PNG cards otherwise", () => {
    for (const slug of featuredWithScreenshots) {
      const html = readDist(`projects/${slug}/index.html`);
      const ogImage = getMetaContent(html, "property", "og:image");
      const twitterImage = getMetaContent(html, "name", "twitter:image");
      const ogAlt = getMetaContent(html, "property", "og:image:alt");
      const ogWidth = getMetaContent(html, "property", "og:image:width");
      const ogHeight = getMetaContent(html, "property", "og:image:height");

      assert.ok(ogImage, `/projects/${slug}/ missing og:image`);
      assert.equal(
        ogImage,
        twitterImage,
        `/projects/${slug}/ og:image and twitter:image should match`
      );
      assert.doesNotMatch(
        ogImage,
        /\/share\.jpg$/i,
        `/projects/${slug}/ should not use /share.jpg`
      );
      assert.match(
        ogImage,
        /^https:\/\/manuja\.dev\/_astro\/.+\.jpg$/i,
        `/projects/${slug}/ og:image should be an optimized JPEG under /_astro/: ${ogImage}`
      );
      assert.ok(
        ogWidth && Number(ogWidth) > 0,
        `/projects/${slug}/ missing positive og:image:width`
      );
      assert.ok(
        ogHeight && Number(ogHeight) > 0,
        `/projects/${slug}/ missing positive og:image:height`
      );

      const relAsset = new URL(ogImage).pathname.replace(/^\//, "");
      assert.ok(
        fs.existsSync(path.join(distDir, relAsset)),
        `Optimized OG image asset missing in dist/: ${relAsset}`
      );

      assert.ok(ogAlt && ogAlt.length > 10, `/projects/${slug}/ missing descriptive og:image:alt`);
      assert.notEqual(
        ogAlt,
        "Manuja Medhankara | Linux Systems Engineer &#38; Full-Stack Developer",
        `/projects/${slug}/ og:image:alt should not fall back to site.title`
      );
    }

    for (const slug of fallbackProjects) {
      const html = readDist(`projects/${slug}/index.html`);
      const ogImage = getMetaContent(html, "property", "og:image");
      const twitterImage = getMetaContent(html, "name", "twitter:image");
      const ogAlt = getMetaContent(html, "property", "og:image:alt");
      const ogWidth = getMetaContent(html, "property", "og:image:width");
      const ogHeight = getMetaContent(html, "property", "og:image:height");

      const expectedUrl = `https://manuja.dev/og/projects/${slug}.png`;
      assert.equal(
        ogImage,
        expectedUrl,
        `/projects/${slug}/ should use generated OG card ${expectedUrl}`
      );
      assert.equal(twitterImage, expectedUrl);
      assert.equal(ogWidth, "1200");
      assert.equal(ogHeight, "630");
      assert.ok(ogAlt && ogAlt.length > 10, `/projects/${slug}/ missing descriptive og:image:alt`);
      assert.notEqual(
        ogAlt,
        "Manuja Medhankara | Linux Systems Engineer &#38; Full-Stack Developer",
        `/projects/${slug}/ og:image:alt should not fall back to site.title`
      );
      assert.ok(
        fs.existsSync(path.join(distDir, "og", "projects", `${slug}.png`)),
        `Generated OG card missing in dist/og/projects/${slug}.png`
      );
    }
  });
});
