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

  it("hides inactive .gallery-slide elements with display: none rather than visibility: hidden in built CSS", () => {
    const zenith = readDist("projects/zenith/index.html");
    const cssHrefs = [
      ...zenith.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi),
    ].map((m) => m[1]);
    assert.ok(cssHrefs.length > 0, "Expected /projects/zenith/ to link at least one stylesheet");

    const combinedCss = cssHrefs.map((href) => readDist(href.replace(/^\//, ""))).join("\n");

    const baseSlideRule = combinedCss.match(/\.gallery-slide(?:\[[^\]]+\])?\{([^}]*)\}/);
    assert.ok(baseSlideRule, "Built CSS missing base .gallery-slide rule");
    assert.match(
      baseSlideRule[1],
      /\bdisplay\s*:\s*none\b/i,
      `Expected base .gallery-slide rule to set display: none, got: ${baseSlideRule[1]}`
    );
    assert.doesNotMatch(
      baseSlideRule[1],
      /\bvisibility\s*:\s*hidden\b/i,
      `Expected base .gallery-slide rule not to use visibility: hidden, got: ${baseSlideRule[1]}`
    );

    assert.match(
      combinedCss,
      /\.gallery-radio(?:\[[^\]]+\])*\[data-slide=["']?0["']?\]:checked\s*~\s*\.artwork(?:\[[^\]]+\])?\s+\.gallery-slide(?:\[[^\]]+\])*\[data-slide=["']?0["']?\][^{]*\{[^}]*\bdisplay\s*:\s*block\b/i,
      "Expected active checked .gallery-slide selector to set display: block"
    );

    assert.match(
      combinedCss,
      /@keyframes\s+gallery-slide-in\b/i,
      "Expected PurgeCSS to preserve @keyframes gallery-slide-in"
    );
    assert.match(
      combinedCss,
      /@media\s*\(prefers-reduced-motion\s*:\s*no-preference\)\s*\{[\s\S]*?\.gallery-slide(?:\[[^\]]+\])*\[data-slide=["']?0["']?\][^{]*\{[^}]*\banimation\s*:\s*gallery-slide-in\b/i,
      "Expected active .gallery-slide fade-in animation inside prefers-reduced-motion: no-preference"
    );
  });

  it("generates project-specific OG/Twitter JPEG and alt text for projects with images and falls back to /share.jpg otherwise", () => {
    for (const slug of featuredWithScreenshots) {
      const html = readDist(`projects/${slug}/index.html`);
      const ogImage = getMetaContent(html, "property", "og:image");
      const twitterImage = getMetaContent(html, "name", "twitter:image");
      const ogAlt = getMetaContent(html, "property", "og:image:alt");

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

      assert.equal(
        ogImage,
        "https://manuja.dev/share.jpg",
        `/projects/${slug}/ should fall back to /share.jpg`
      );
      assert.equal(twitterImage, "https://manuja.dev/share.jpg");
      assert.equal(ogAlt, "Manuja Medhankara | Linux Systems Engineer &#38; Full-Stack Developer");
    }
  });
});
