import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { distDir, readDist } from "./helpers/dist.mjs";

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

    const figcaptions = [...zenith.matchAll(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/gi)].map(
      (m) => m[1].trim()
    );
    assert.deepEqual(
      figcaptions,
      ["52-week consistency heatmap", "Daily planner schedule", "6-digit PIN lock screen"],
      "Expected all three Zenith gallery captions to render as <figcaption> elements"
    );
  });

  it("aligns project media containers to 1.2 aspect ratio and defaults ProjectMedia to object-fit: contain", () => {
    const cssDir = path.join(distDir, "_astro");
    const externalCss = fs
      .readdirSync(cssDir)
      .filter((f) => f.endsWith(".css"))
      .map((f) => fs.readFileSync(path.join(cssDir, f), "utf8"));
    const inlineCss = ["index.html", "projects/index.html", "projects/zenith/index.html"].flatMap(
      (rel) => [...readDist(rel).matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1])
    );
    const builtCss = [...externalCss, ...inlineCss].join("\n");

    assert.match(
      builtCss,
      /\.project-media__img(?:\[data-astro-cid-[^\]]+\])?\{[^}]*object-fit:contain/i,
      "Built CSS should default .project-media__img to object-fit: contain"
    );
    assert.match(
      builtCss,
      /\.project-media(?:\[data-astro-cid-[^\]]+\])?\{[^}]*background:var\(--surface\)/i,
      "Built CSS should set var(--surface) canvas backdrop on .project-media"
    );
    assert.match(
      builtCss,
      /\.work-list \.thumb\{[^}]*aspect-ratio:1\.2\b/i,
      "Built CSS should set .work-list .thumb to aspect-ratio: 1.2"
    );
    assert.doesNotMatch(
      builtCss,
      /\.work-list(?:\.archive)? \.thumb\{[^}]*aspect-ratio:(?:2\.05|1\.3|1(?:\.0)?)[;}]/i,
      "Built CSS must not override .work-list .thumb with non-1.2 aspect ratios"
    );
    assert.match(
      builtCss,
      /\.gallery-thumb__frame(?:\[data-astro-cid-[^\]]+\])?\{[^}]*aspect-ratio:1\.2\b/i,
      "Built CSS should set .gallery-thumb__frame to aspect-ratio: 1.2"
    );
    assert.doesNotMatch(
      builtCss,
      /\.artwork(?:\[data-astro-cid-[^\]]+\])?\{[^}]*aspect-ratio:1\.7\b/i,
      "Built CSS must not override mobile .artwork to aspect-ratio: 1.7"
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
      /\.gallery-radio(?:\[[^\]]+\])*\[data-slide=["']?0["']?\]:checked\s*~\s*\.gallery-stage(?:\[[^\]]+\])?\s+\.gallery-slide(?:\[[^\]]+\])*\[data-slide=["']?0["']?\][^{]*\{[^}]*\bdisplay\s*:\s*flex\b/i,
      "Expected active checked .gallery-slide selector to set display: flex"
    );

    assert.match(
      combinedCss,
      /@keyframes\s+gallery-slide-in\b/i,
      "Expected built CSS to preserve @keyframes gallery-slide-in"
    );
    assert.match(
      combinedCss,
      /@media\s*\(prefers-reduced-motion\s*:\s*no-preference\)\s*\{[\s\S]*?\.gallery-radio(?:\[[^\]]+\])*\[data-slide=["']?0["']?\]:checked\s*~\s*\.gallery-stage(?:\[[^\]]+\])?\s+\.gallery-slide(?:\[[^\]]+\])*\[data-slide=["']?0["']?\][^{]*\{[^}]*\banimation\s*:\s*gallery-slide-in\b/i,
      "Expected active .gallery-slide fade-in animation inside prefers-reduced-motion: no-preference"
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
