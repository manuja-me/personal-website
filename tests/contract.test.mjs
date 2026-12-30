import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import zlib from "node:zlib";
import { categories, projects } from "../src/data/projects.ts";
import { getProjectNavigationState } from "../src/lib/projectNavigation.ts";
import { distDir, readDist, rootDir, walkFiles } from "./helpers/dist.mjs";

const htmlTargets = [
  "index.html",
  "projects/index.html",
  "projects/g-helper-linux/index.html",
  "writing/index.html",
  "writing/reverse-engineering-asus-fan-curves-linux/index.html",
  "404.html",
];

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function extractInlineStyles(html) {
  const blocks = [];
  const re = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let m;
  while ((m = re.exec(html)) !== null) blocks.push(m[1]);
  return blocks;
}

function collectAllCssSources() {
  const sources = [];
  for (const file of walkFiles(distDir, ".css")) {
    sources.push({
      name: path.relative(rootDir, file),
      css: stripCssComments(fs.readFileSync(file, "utf8")),
    });
  }
  for (const rel of htmlTargets) {
    const html = readDist(rel);
    extractInlineStyles(html).forEach((css, i) => {
      sources.push({
        name: `dist/${rel} <style #${i + 1}>`,
        css: stripCssComments(css),
      });
    });
  }
  return sources;
}

function findRules(css) {
  const rules = [];
  const re = /([^{};]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css)) !== null) {
    rules.push({ selector: m[1].trim(), body: m[2] });
  }
  return rules;
}

describe("Seam 3 motion contract (dist/)", () => {
  it("marks key built HTML pages with data-reveal", () => {
    for (const rel of htmlTargets) {
      const html = readDist(rel);
      assert.match(html, /\bdata-reveal\b/, `dist/${rel} missing data-reveal`);
    }
  });

  it("bundles runtime scripts under /_astro/ with zero unbundled /assets/*.js references and zero createTreeWalker", () => {
    const getExternalScriptSrcs = (rel) => {
      const html = readDist(rel);
      const matches = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)];
      return matches.map((m) => m[1]);
    };

    for (const rel of htmlTargets) {
      const html = readDist(rel);
      assert.doesNotMatch(
        html,
        /\/assets\/system\.js|\/assets\/motion\/motion\.js/i,
        `dist/${rel} must not reference unbundled /assets/system.js or /assets/motion/motion.js`
      );
      const srcs = getExternalScriptSrcs(rel);
      assert.ok(srcs.length > 0, `dist/${rel} should load at least one Astro-bundled script`);
      assert.ok(
        srcs.length <= 2,
        `dist/${rel} loads ${srcs.length} external scripts (expected <= 2): ${srcs.join(", ")}`
      );
      for (const src of srcs) {
        assert.match(
          src,
          /^\/_astro\/[^/]+\.js$/,
          `dist/${rel} script ${src} is not a hashed /_astro/ bundle`
        );
      }
    }

    const jsFiles = walkFiles(distDir, ".js");
    assert.ok(jsFiles.length > 0, "expected built JS chunks in dist/");
    for (const file of jsFiles) {
      const rel = path.relative(rootDir, file);
      assert.doesNotMatch(
        rel,
        /^dist\/assets\//,
        `superseded unbundled JS file still exists in dist: ${rel}`
      );
      const src = fs.readFileSync(file, "utf8");
      assert.doesNotMatch(
        src,
        /\bcreateTreeWalker\b/,
        `${rel} contains createTreeWalker placeholder scan`
      );
    }

    const homeSrcs = getExternalScriptSrcs("index.html");
    const homeGzippedBytes = homeSrcs.reduce((sum, src) => {
      const file = path.join(distDir, src.replace(/^\//, ""));
      assert.ok(fs.existsSync(file), `Missing built script ${file}`);
      return sum + zlib.gzipSync(fs.readFileSync(file)).length;
    }, 0);
    assert.ok(
      homeGzippedBytes < 5 * 1024,
      `Initial gzipped JS on / is ${homeGzippedBytes} B (exceeds 5 KiB budget)`
    );
  });

  it("exports initReveals from src/scripts/reveal.ts and wires m-reveal-ready in bundled JS", () => {
    const revealSrc = fs.readFileSync(path.join(rootDir, "src/scripts/reveal.ts"), "utf8");
    assert.match(
      revealSrc,
      /\bexport\s+function\s+initReveals\b/,
      "src/scripts/reveal.ts must export initReveals"
    );
    const bundledJs = walkFiles(path.join(distDir, "_astro"), ".js")
      .map((f) => fs.readFileSync(f, "utf8"))
      .join("\n");
    assert.match(bundledJs, /m-reveal-ready/, "built /_astro/ JS missing reveal initialization");
    assert.match(bundledJs, /is-revealed/, "built /_astro/ JS missing is-revealed class toggle");
  });

  it("declares @view-transition, [data-reveal], and prefers-reduced-motion in built CSS", () => {
    const combined = collectAllCssSources()
      .map((s) => s.css)
      .join("\n");
    assert.match(combined, /@view-transition\b/, "built CSS missing @view-transition");
    assert.match(combined, /\[data-reveal\b/, "built CSS missing [data-reveal]");
    assert.match(combined, /prefers-reduced-motion/i, "built CSS missing prefers-reduced-motion");
  });

  it("contains zero transition: all and zero exact scale(0) across built CSS and inline styles", () => {
    const sources = collectAllCssSources();
    assert.ok(sources.length > 0, "no CSS sources found in dist/");
    for (const { name, css } of sources) {
      assert.doesNotMatch(css, /\btransition\s*:\s*all\b/i, `${name} contains transition: all`);
      assert.doesNotMatch(css, /\bscale\(\s*0\s*\)/i, `${name} contains scale(0)`);
    }
  });

  it("includes (hover: hover) and (pointer: fine) and prefers-reduced-motion in built CSS", () => {
    const combined = collectAllCssSources()
      .map((s) => s.css)
      .join("\n");
    assert.match(
      combined,
      /@media\s*\(\s*hover\s*:\s*hover\s*\)\s*and\s*\(\s*pointer\s*:\s*fine\s*\)/i,
      "built CSS missing @media (hover: hover) and (pointer: fine)"
    );
    assert.match(combined, /prefers-reduced-motion/i, "built CSS missing prefers-reduced-motion");
  });

  it("does not swap theme, nav toggle, or footer copy icons using display: none", () => {
    const sources = collectAllCssSources();
    const iconSwapSelector = /\.(sun|moon|copy-icon|check-icon|menu-icon|close-icon)\b/;
    const violations = [];
    for (const { name, css } of sources) {
      for (const { selector, body } of findRules(css)) {
        if (iconSwapSelector.test(selector) && /\bdisplay\s*:\s*none\b/i.test(body)) {
          violations.push(`${name}: ${selector} { ${body.trim()} }`);
        }
      }
    }
    assert.deepEqual(
      violations,
      [],
      `Icon swap rules still use display: none:\n${violations.join("\n")}`
    );
  });

  it("renders SSR Lucide menu and close icons in .nav__toggle and swaps them via CSS without innerHTML", () => {
    for (const rel of htmlTargets) {
      const html = readDist(rel);
      const toggleMatch = html.match(
        /<button\b[^>]*class=["'][^"']*\bnav__toggle\b[^"']*["'][^>]*>([\s\S]*?)<\/button>/i
      );
      assert.ok(toggleMatch, `dist/${rel} missing .nav__toggle button`);
      const toggleHtml = toggleMatch[1];
      assert.match(
        toggleHtml,
        /<svg\b[^>]*class=["'][^"']*\bmenu-icon\b[^"']*["'][^>]*>/i,
        `dist/${rel} .nav__toggle missing SSR .menu-icon SVG`
      );
      assert.match(
        toggleHtml,
        /<svg\b[^>]*class=["'][^"']*\bclose-icon\b[^"']*["'][^>]*>/i,
        `dist/${rel} .nav__toggle missing SSR .close-icon SVG`
      );
    }

    const combinedCss = collectAllCssSources()
      .map((s) => s.css)
      .join("\n");
    assert.match(
      combinedCss,
      /\.nav__toggle\[aria-expanded=["']?false["']?\]\s+\.close-icon\b/,
      'built CSS missing .nav__toggle[aria-expanded="false"] .close-icon rule'
    );
    assert.match(
      combinedCss,
      /\.nav__toggle\[aria-expanded=["']?true["']?\]\s+\.menu-icon\b/,
      'built CSS missing .nav__toggle[aria-expanded="true"] .menu-icon rule'
    );

    const jsFiles = walkFiles(path.join(distDir, "_astro"), ".js");
    assert.ok(jsFiles.length > 0, "no built JS bundles found in dist/_astro/");
    for (const file of jsFiles) {
      const rel = path.relative(rootDir, file);
      const code = fs.readFileSync(file, "utf8");
      assert.doesNotMatch(
        code,
        /\.innerHTML\b/,
        `${rel} mutates innerHTML instead of swapping SSR icons with CSS`
      );
    }
  });

  it("bundles all stylesheets under /_astro/ with zero /assets/*.css links and stays within gzipped budget", () => {
    const getStylesheetHrefs = (rel) => {
      const html = readDist(rel);
      const matches = [...html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi)];
      return matches.map((m) => m[0].match(/href=["']([^"']+)["']/i)?.[1]).filter(Boolean);
    };

    for (const rel of ["index.html", "projects/index.html"]) {
      const hrefs = getStylesheetHrefs(rel);
      assert.ok(hrefs.length > 0, `dist/${rel} should link at least one stylesheet`);
      assert.ok(
        hrefs.length <= 2,
        `dist/${rel} linked ${hrefs.length} stylesheets (expected <= 2): ${hrefs.join(", ")}`
      );
      for (const href of hrefs) {
        assert.doesNotMatch(
          href,
          /^\/assets\/.*\.css$/i,
          `dist/${rel} still links static stylesheet ${href}`
        );
        assert.match(
          href,
          /^\/_astro\/[^/]+\.css$/,
          `dist/${rel} stylesheet ${href} is not a hashed /_astro/ bundle`
        );
      }
    }

    const homeHrefs = getStylesheetHrefs("index.html");
    const totalGzippedBytes = homeHrefs.reduce((sum, href) => {
      const file = path.join(distDir, href.replace(/^\//, ""));
      assert.ok(fs.existsSync(file), `Missing built stylesheet ${file}`);
      return sum + zlib.gzipSync(fs.readFileSync(file)).length;
    }, 0);
    const budgetBytes = 12 * 1024;
    assert.ok(
      totalGzippedBytes <= budgetBytes,
      `Gzipped CSS on / is ${totalGzippedBytes} B (exceeds ${budgetBytes} B budget)`
    );
  });

  it("prunes dead template selectors from built CSS while preserving active state and theme selectors", () => {
    const cssFiles = walkFiles(path.join(distDir, "_astro"), ".css");
    assert.ok(cssFiles.length > 0, "no built CSS files found in dist/_astro/");

    const combinedCss = cssFiles
      .map((f) => stripCssComments(fs.readFileSync(f, "utf8")))
      .join("\n");

    const deadSelectors = [
      /data-type\s*=\s*["']?place\b/i,
      /data-tone\b/i,
      /data-radius\s*=\s*["']?(?:sharp|round)\b/i,
      /data-ground\b/i,
      /data-buttons\s*=\s*["']?(?:arrow|block|tonal)\b/i,
      /\.photo-band\b/,
      /\.nav--split\b/,
      /(?:^|[,}\s])\.link(?:\b|:)/,
      /(?:^|[,}\s])\.footer(?:\b|:)/,
      /(?:^|[,}\s])\.card(?:\s|\{|h3)/,
      /\.section--hero\b/,
      /\.card--open\b/,
      /\bactionbar\b/,
      /\.closing__cta\b/,
      /\.close__media\b/,
      /\.hero__media\s*>\s*img\b/,
      /\.hero__media\s*>\s*video\b/,
      /\.hero--split\s+\.hero__text\s*>\s*h1:first-child\b/,
      /html:not\(\[data-motion=["']?off["']?\]\)\s*\.btn--secondary:hover\b/,
    ];
    for (const pattern of deadSelectors) {
      assert.doesNotMatch(
        combinedCss,
        pattern,
        `Built CSS still contains dead template selector matching ${pattern}`
      );
    }

    const activeSelectors = [
      /\[data-theme=["']?dark["']?\]/,
      /html\[data-buttons\]\s*\.btn\.btn--secondary\b/,
      /\[aria-current=["']?page["']?\]/,
      /\[aria-pressed=["']?true["']?\]/,
      /\.is-open\b/,
      /\.nav-locked\b/,
      /\.m-reveal-ready\b/,
      /\.is-revealed\b/,
      /\.copied\b/,
    ];
    for (const pattern of activeSelectors) {
      assert.match(
        combinedCss,
        pattern,
        `Built CSS is missing required active selector matching ${pattern}`
      );
    }

    const allCss = collectAllCssSources()
      .map((s) => s.css)
      .join("\n");
    assert.match(
      allCss,
      /\.stack-pill\.is-match\b/,
      "Built CSS is missing required .stack-pill.is-match highlight rule"
    );
  });

  it("loads all first-party CSS and JS from hashed /_astro/* with zero /assets/* references across all built HTML", () => {
    const htmlFiles = walkFiles(distDir, ".html");
    assert.ok(htmlFiles.length > 0, "no built HTML files found in dist/");

    for (const file of htmlFiles) {
      const rel = path.relative(distDir, file);
      const html = fs.readFileSync(file, "utf8");

      const linkTags = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
      for (const tag of linkTags) {
        const href = tag.match(/href=["']([^"']+)["']/i)?.[1] ?? "";
        assert.doesNotMatch(
          href,
          /^\/assets\//i,
          `dist/${rel} references unbundled stylesheet/link ${href}`
        );
      }

      const scriptSrcs = [...html.matchAll(/<script\b[^>]*src=["']([^"']+)["'][^>]*>/gi)].map(
        (m) => m[1]
      );
      assert.ok(scriptSrcs.length > 0, `dist/${rel} should load bundled scripts from /_astro/`);
      for (const src of scriptSrcs) {
        assert.doesNotMatch(src, /^\/assets\//i, `dist/${rel} references unbundled script ${src}`);
        if (src.startsWith("/")) {
          assert.match(
            src,
            /^\/_astro\/[^/]+\.js$/,
            `dist/${rel} first-party script ${src} is not a hashed /_astro/ bundle`
          );
        }
      }
    }
  });

  it("does not load word-highlight CSS on inner pages", () => {
    const innerPages = htmlTargets.filter((rel) => rel !== "index.html");
    for (const rel of innerPages) {
      const html = readDist(rel);
      const cssRefs = [...html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi)]
        .map((m) => m[0].match(/href=["']([^"']+)["']/i)?.[1])
        .filter(Boolean);

      for (const ref of cssRefs) {
        if (!ref.startsWith("/_astro/")) continue;
        const content = readDist(ref.replace(/^\//, ""));
        assert.doesNotMatch(
          content,
          /word-highlight|\.mo-wh\b/,
          `Inner page dist/${rel} unexpectedly loads word-highlight CSS via ${ref}`
        );
      }

      const scriptSrcs = [...html.matchAll(/<script\b[^>]*src=["']([^"']+)["'][^>]*>/gi)].map(
        (m) => m[1]
      );
      for (const src of scriptSrcs) {
        assert.doesNotMatch(
          src,
          /word-highlight/i,
          `Inner page dist/${rel} eagerly loads word-highlight script ${src}`
        );
      }
    }
  });

  it("excludes guards, PLACEHOLDER, getImageData, and unused widget initializers from built JS bundles", () => {
    const jsFiles = walkFiles(path.join(distDir, "_astro"), ".js");
    assert.ok(jsFiles.length > 0, "no built JS bundles found in dist/_astro/");

    const forbidden = [
      /\bguards\b/,
      /\bPLACEHOLDER\b/,
      /\bgetImageData\b/,
      /\bactionbar\b/,
      /\bdata-peek\b/,
      /\brole=["']tablist["']/,
      /\.faq\s+details/,
      /\bdl\.hours\b/,
      /\bform\.form\b/,
    ];

    for (const file of jsFiles) {
      const rel = path.relative(rootDir, file);
      const code = fs.readFileSync(file, "utf8");
      for (const pattern of forbidden) {
        assert.doesNotMatch(
          code,
          pattern,
          `${rel} contains forbidden dead code matching ${pattern}`
        );
      }
    }
  });

  it("preloads a compact Source Serif 4 woff2 (<= 60,000 B) and declares fallback metric overrides", () => {
    const html = readDist("index.html");
    const preloadLinks = [...html.matchAll(/<link\b[^>]*rel=["']preload["'][^>]*>/gi)].map(
      (m) => m[0]
    );
    const fontPreloadHrefs = preloadLinks
      .filter((tag) => /\bas=["']font["']/i.test(tag))
      .map((tag) => tag.match(/href=["']([^"']+)["']/i)?.[1])
      .filter(Boolean);

    assert.doesNotMatch(
      html,
      /source-serif-4-latin-standard-normal/i,
      "dist/index.html must not preload the dual-axis source-serif-4-latin-standard-normal font"
    );

    const serifHrefs = fontPreloadHrefs.filter((href) => /source-serif-4.*\.woff2$/i.test(href));
    assert.equal(
      serifHrefs.length,
      1,
      `Expected exactly 1 preloaded Source Serif 4 .woff2 in dist/index.html, found: ${serifHrefs.join(", ")}`
    );

    const serifHref = serifHrefs[0];
    const serifFile = path.join(distDir, serifHref.replace(/^\//, ""));
    assert.ok(fs.existsSync(serifFile), `Preloaded Source Serif 4 file missing: ${serifFile}`);

    const serifBytes = fs.statSync(serifFile).size;
    assert.ok(
      serifBytes <= 60_000,
      `Preloaded Source Serif 4 file ${serifHref} is ${serifBytes} B (exceeds 60,000 B budget)`
    );

    const combinedCss = collectAllCssSources()
      .map((s) => s.css)
      .join("\n");
    assert.ok(
      combinedCss.includes(serifHref),
      `Built CSS does not reference preloaded font URL ${serifHref}`
    );
    assert.match(combinedCss, /\bsize-adjust\s*:/i, "built CSS missing size-adjust");
    assert.match(combinedCss, /\bascent-override\s*:/i, "built CSS missing ascent-override");
    assert.match(combinedCss, /\bdescent-override\s*:/i, "built CSS missing descent-override");
  });

  it("renders hero text immediately without m-enter HTML class or opacity: 0 on hero h1", () => {
    for (const rel of htmlTargets) {
      const html = readDist(rel);
      assert.doesNotMatch(html, /\bm-enter\b/, `dist/${rel} must not reference m-enter`);
      assert.doesNotMatch(html, /\bmo-js\b/, `dist/${rel} must not reference mo-js`);
      assert.doesNotMatch(html, /\bmo-safe\b/, `dist/${rel} must not reference mo-safe`);
    }
    const homeHtml = readDist("index.html");
    assert.doesNotMatch(
      homeHtml,
      /<section\b[^>]*id=["']hero["'][^>]*\bdata-enter\b/i,
      "dist/index.html #hero section must not have data-enter"
    );

    const sources = collectAllCssSources();
    const violations = [];
    for (const { name, css } of sources) {
      assert.doesNotMatch(css, /\.m-enter\b/, `${name} must not contain .m-enter rules`);
      for (const { selector, body } of findRules(css)) {
        if (
          /(?:\.hero|#hero)\b[^,{]*\bh1\b/i.test(selector) &&
          /\bopacity\s*:\s*0(?:\s*;|\s*$)/i.test(body)
        ) {
          violations.push(`${name}: ${selector} { ${body.trim()} }`);
        }
      }
    }
    assert.deepEqual(
      violations,
      [],
      `Built CSS hides hero h1 at opacity: 0:\n${violations.join("\n")}`
    );
  });

  it("keeps hero metadata social links visible instead of hiding .networks with display: none", () => {
    const sources = collectAllCssSources();
    const violations = [];
    for (const { name, css } of sources) {
      for (const { selector, body } of findRules(css)) {
        if (
          /\.hero-meta\b[^,{]*\.networks\b/i.test(selector) &&
          /\bdisplay\s*:\s*none\b/i.test(body)
        ) {
          violations.push(`${name}: ${selector} { ${body.trim()} }`);
        }
      }
    }
    assert.deepEqual(
      violations,
      [],
      `Built CSS hides hero metadata social links:\n${violations.join("\n")}`
    );
  });
});

function parseCspDirectives(csp) {
  const directives = new Map();
  for (const part of csp.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [name, ...values] = trimmed.split(/\s+/);
    directives.set(name.toLowerCase(), values);
  }
  return directives;
}

function getExecutableInlineScriptHashes(html) {
  const hashes = new Set();
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptRe.exec(html)) !== null) {
    const attrs = match[1];
    const body = match[2];
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const typeMatch = attrs.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const type = typeMatch
      ? (typeMatch[1] ?? typeMatch[2] ?? typeMatch[3] ?? "").toLowerCase()
      : "";
    if (type === "application/ld+json") continue;
    const digest = crypto.createHash("sha256").update(body, "utf8").digest("base64");
    hashes.add(`'sha256-${digest}'`);
  }
  return hashes;
}

describe("Content-Security-Policy contract (dist/ and public/_headers)", () => {
  const cspMetaPlaceholder = "__CSP_META_PLACEHOLDER__";
  const cspHeaderPlaceholder = "__CSP_HEADER_PLACEHOLDER__";
  const unusedFontCdns = [
    "cdn.jsdelivr.net",
    "api.fontshare.com",
    "cdn.fontshare.com",
    "fonts.googleapis.com",
    "fonts.gstatic.com",
  ];

  it("replaces explicit CSP placeholders with exact SHA-256 hashes on all HTML pages and syncs dist/_headers", () => {
    const layoutSource = fs.readFileSync(
      path.join(rootDir, "src", "layouts", "Layout.astro"),
      "utf8"
    );
    assert.ok(
      layoutSource.includes(`content="${cspMetaPlaceholder}"`),
      `src/layouts/Layout.astro must use ${cspMetaPlaceholder} for Content-Security-Policy`
    );
    assert.ok(
      !layoutSource.includes("default-src 'self'"),
      "src/layouts/Layout.astro must not hardcode CSP directives"
    );

    const publicHeaders = fs.readFileSync(path.join(rootDir, "public", "_headers"), "utf8");
    const publicCspMatch = publicHeaders.match(/^[ \t]*Content-Security-Policy:\s*(.+)$/m);
    assert.ok(publicCspMatch, "public/_headers is missing Content-Security-Policy header");
    assert.equal(
      publicCspMatch[1].trim(),
      cspHeaderPlaceholder,
      `public/_headers must use ${cspHeaderPlaceholder} instead of hardcoded CSP directives`
    );
    assert.ok(
      !publicHeaders.includes("default-src 'self'"),
      "public/_headers must not hardcode CSP directives"
    );

    const htmlFiles = walkFiles(distDir, ".html").sort();
    assert.ok(htmlFiles.length > 0, "expected built HTML files in dist/");

    const allInlineScriptHashes = new Set();
    let sampleMetaDirectives = null;

    for (const file of htmlFiles) {
      const rel = path.relative(rootDir, file);
      const html = fs.readFileSync(file, "utf8");
      assert.ok(
        !html.includes(cspMetaPlaceholder) && !html.includes(cspHeaderPlaceholder),
        `${rel} must not contain unresolved CSP placeholder tokens`
      );
      const metaMatch = html.match(
        /<meta\b[^>]*\bhttp-equiv=["']Content-Security-Policy["'][^>]*\bcontent="([^"]+)"/i
      );
      assert.ok(metaMatch, `${rel} is missing Content-Security-Policy <meta> tag`);

      const directives = parseCspDirectives(metaMatch[1]);
      if (!sampleMetaDirectives) sampleMetaDirectives = directives;

      const scriptSrc = directives.get("script-src") ?? [];
      assert.ok(
        !scriptSrc.includes("'unsafe-inline'"),
        `${rel} script-src must not allow 'unsafe-inline'`
      );
      assert.ok(scriptSrc.includes("'self'"), `${rel} script-src missing 'self'`);
      assert.ok(
        scriptSrc.includes("https://static.cloudflareinsights.com"),
        `${rel} script-src missing Cloudflare Insights origin`
      );
      assert.ok(
        scriptSrc.includes("https://www.googletagmanager.com"),
        `${rel} script-src missing Google Tag Manager origin`
      );
      assert.ok(!directives.has("frame-ancestors"), `${rel} meta CSP should omit frame-ancestors`);

      const expectedHashes = getExecutableInlineScriptHashes(html);
      const actualHashes = new Set(scriptSrc.filter((token) => token.startsWith("'sha256-")));
      for (const hash of expectedHashes) {
        allInlineScriptHashes.add(hash);
        assert.ok(
          actualHashes.has(hash),
          `${rel} script-src is missing inline script hash ${hash}`
        );
      }
      assert.deepEqual(
        [...actualHashes].sort(),
        [...expectedHashes].sort(),
        `${rel} script-src hashes should exactly match its executable inline scripts`
      );
    }

    assert.ok(allInlineScriptHashes.size > 0, "expected executable inline scripts in dist/");

    const distHeaders = fs.readFileSync(path.join(rootDir, "dist/_headers"), "utf8");
    assert.ok(
      !distHeaders.includes(cspMetaPlaceholder) && !distHeaders.includes(cspHeaderPlaceholder),
      "dist/_headers must not contain unresolved CSP placeholder tokens"
    );
    const cspMatch = distHeaders.match(/^[ \t]*Content-Security-Policy:\s*(.+)$/m);
    assert.ok(cspMatch, "dist/_headers is missing Content-Security-Policy header");

    for (const cdn of unusedFontCdns) {
      assert.ok(!distHeaders.includes(cdn), `dist/_headers must not allowlist unused CDN ${cdn}`);
    }

    const directives = parseCspDirectives(cspMatch[1]);
    const scriptSrc = directives.get("script-src") ?? [];
    assert.ok(
      !scriptSrc.includes("'unsafe-inline'"),
      "dist/_headers script-src must not allow 'unsafe-inline'"
    );
    assert.deepEqual(
      directives.get("style-src"),
      ["'self'", "'unsafe-inline'"],
      "dist/_headers style-src must be 'self' 'unsafe-inline'"
    );
    assert.deepEqual(
      directives.get("font-src"),
      ["'self'"],
      "dist/_headers font-src must be 'self'"
    );
    assert.deepEqual(
      directives.get("frame-ancestors"),
      ["'none'"],
      "dist/_headers frame-ancestors must be 'none'"
    );
    assert.ok(scriptSrc.includes("'self'"), "dist/_headers script-src missing 'self'");
    assert.ok(
      scriptSrc.includes("https://static.cloudflareinsights.com"),
      "dist/_headers script-src missing Cloudflare Insights origin"
    );
    assert.ok(
      scriptSrc.includes("https://www.googletagmanager.com"),
      "dist/_headers script-src missing Google Tag Manager origin"
    );

    const headerHashes = new Set(scriptSrc.filter((token) => token.startsWith("'sha256-")));
    assert.deepEqual(
      [...headerHashes].sort(),
      [...allInlineScriptHashes].sort(),
      "dist/_headers script-src hashes must equal the union of all page inline script hashes"
    );

    for (const [name, values] of sampleMetaDirectives.entries()) {
      if (name === "script-src") continue;
      assert.deepEqual(
        directives.get(name),
        values,
        `dist/_headers directive ${name} drifted from HTML meta CSP`
      );
    }
  });

  it("fails fast in scripts/postbuild.js when either CSP placeholder token is missing", (t) => {
    const postbuildPath = path.join(rootDir, "scripts", "postbuild.js");

    const runPostbuildFixture = (htmlContent, headersContent) => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "postbuild-csp-"));
      t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
      const tmpDist = path.join(tmpDir, "dist");
      fs.mkdirSync(tmpDist, { recursive: true });
      fs.writeFileSync(path.join(tmpDist, "security.txt"), "Contact: mailto:test@example.com\n");
      fs.writeFileSync(path.join(tmpDist, "index.html"), htmlContent);
      fs.writeFileSync(path.join(tmpDist, "_headers"), headersContent);

      return spawnSync(process.execPath, [postbuildPath], {
        cwd: tmpDir,
        encoding: "utf8",
      });
    };

    const missingMetaPlaceholder = runPostbuildFixture(
      '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'self\';" /></head><body></body></html>',
      `/*\n  Content-Security-Policy: ${cspHeaderPlaceholder}\n`
    );
    assert.notEqual(
      missingMetaPlaceholder.status,
      0,
      "expected postbuild to fail on missing meta placeholder"
    );
    assert.match(missingMetaPlaceholder.stderr, new RegExp(cspMetaPlaceholder));

    const missingHeaderPlaceholder = runPostbuildFixture(
      `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${cspMetaPlaceholder}" /></head><body></body></html>`,
      "/*\n  Content-Security-Policy: default-src 'self';\n"
    );
    assert.notEqual(
      missingHeaderPlaceholder.status,
      0,
      "expected postbuild to fail on missing header placeholder"
    );
    assert.match(missingHeaderPlaceholder.stderr, new RegExp(cspHeaderPlaceholder));
  });
});

describe("security.txt contract (dist/)", () => {
  it("generates dist/security.txt and dist/.well-known/security.txt with identical bytes", () => {
    const rootPolicyPath = path.join(distDir, "security.txt");
    const wellKnownPolicyPath = path.join(distDir, ".well-known", "security.txt");

    assert.ok(fs.existsSync(rootPolicyPath), "dist/security.txt must exist");
    assert.ok(fs.existsSync(wellKnownPolicyPath), "dist/.well-known/security.txt must exist");

    const rootBytes = fs.readFileSync(rootPolicyPath);
    const wellKnownBytes = fs.readFileSync(wellKnownPolicyPath);

    assert.equal(
      Buffer.compare(rootBytes, wellKnownBytes),
      0,
      "dist/security.txt and dist/.well-known/security.txt must match byte-for-byte"
    );

    const text = rootBytes.toString("utf8");
    assert.match(text, /^Contact: mailto:.+$/m, "security.txt missing Contact field");
    assert.match(text, /^Expires: .+$/m, "security.txt missing Expires field");
    assert.match(text, /^Preferred-Languages: en$/m, "security.txt missing Preferred-Languages");
    assert.match(
      text,
      /^Canonical: https:\/\/.+\/\.well-known\/security\.txt$/m,
      "security.txt missing Canonical field"
    );
    assert.match(text, /^Policy: https:\/\/.+\/#contact$/m, "security.txt missing Policy field");
    assert.ok(text.endsWith("\n"), "security.txt must end with a trailing newline");
  });
});

describe("Writing archive and RSS feed contract (dist/)", () => {
  const expectedSlugs = [
    "reverse-engineering-asus-fan-curves-linux",
    "auditing-tls-http-security-headers-rust",
    "reproducible-nixos-flakes-hardened-workstations",
  ];

  it("builds dist/writing/index.html and article detail pages with BlogPosting JSON-LD", () => {
    const writingIndexPath = path.join(distDir, "writing", "index.html");
    assert.ok(fs.existsSync(writingIndexPath), "dist/writing/index.html must exist");

    const indexHtml = fs.readFileSync(writingIndexPath, "utf8");
    assert.match(indexHtml, /<h1\b[^>]*>[\s\S]*?Writing/i, "writing index missing Writing heading");
    assert.match(indexHtml, /href="\/rss\.xml"/i, "writing index missing RSS feed link");
    assert.doesNotMatch(
      indexHtml,
      /id="featured-heading"/i,
      "writing index should omit Featured section when 4 or fewer articles exist"
    );
    assert.match(indexHtml, /All articles/i, "writing index missing All articles section");
    assert.match(
      indexHtml,
      /<a\b[^>]*data-section="writing"[^>]*aria-current="page"/i,
      "writing index navbar link missing aria-current='page'"
    );

    const rowLinks = [...indexHtml.matchAll(/<a\b[^>]*class="[^"]*\barticle-link\b[^"]*"[^>]*>/gi)];
    assert.equal(
      rowLinks.length,
      expectedSlugs.length,
      `writing index should render ${expectedSlugs.length} article rows with no duplicates`
    );
    for (const slug of expectedSlugs) {
      const slugLinks = [...indexHtml.matchAll(new RegExp(`href="/writing/${slug}/"`, "g"))];
      assert.equal(
        slugLinks.length,
        1,
        `writing index should link to /writing/${slug}/ exactly once (found ${slugLinks.length})`
      );
    }
    assert.match(
      indexHtml,
      /Linux &amp; systems · 4 min read/,
      "writing index missing row metadata"
    );
    assert.match(indexHtml, /Security · 3 min read/, "writing index missing row metadata");

    for (const slug of expectedSlugs) {
      const articlePath = path.join(distDir, "writing", slug, "index.html");
      assert.ok(fs.existsSync(articlePath), `dist/writing/${slug}/index.html must exist`);
      const articleHtml = fs.readFileSync(articlePath, "utf8");
      assert.match(
        articleHtml,
        /"@type"\s*:\s*"BlogPosting"/,
        `dist/writing/${slug}/index.html missing BlogPosting JSON-LD`
      );
      assert.match(
        articleHtml,
        /property="og:type"\s+content="article"/i,
        `dist/writing/${slug}/index.html missing og:type="article"`
      );
      assert.match(
        articleHtml,
        /<a\b[^>]*data-section="writing"[^>]*aria-current="page"/i,
        `dist/writing/${slug}/index.html navbar link missing aria-current='page'`
      );
      assert.match(
        articleHtml,
        /Previous article · /i,
        `dist/writing/${slug}/index.html missing Previous article link`
      );
      assert.match(
        articleHtml,
        /Next article · /i,
        `dist/writing/${slug}/index.html missing Next article link`
      );
      assert.match(
        articleHtml,
        /Related project · /i,
        `dist/writing/${slug}/index.html missing Related project link`
      );
    }
  });

  it("renders inline related article backlinks on matching project detail pages", () => {
    const expectations = [
      {
        projectSlug: "g-helper-linux",
        articleHref: "/writing/reverse-engineering-asus-fan-curves-linux/",
      },
      {
        projectSlug: "vulnradar",
        articleHref: "/writing/auditing-tls-http-security-headers-rust/",
      },
      {
        projectSlug: "linux-configs",
        articleHref: "/writing/reproducible-nixos-flakes-hardened-workstations/",
        extraHref: "/uses/",
      },
    ];

    for (const { projectSlug, articleHref, extraHref } of expectations) {
      const html = readDist(`projects/${projectSlug}/index.html`);
      assert.match(
        html,
        new RegExp(`href="${articleHref.replace(/\//g, "\\/")}"`),
        `dist/projects/${projectSlug}/index.html missing inline link to ${articleHref}`
      );
      assert.match(
        html,
        /Related article · /,
        `dist/projects/${projectSlug}/index.html missing Related article label`
      );
      if (extraHref) {
        assert.match(
          html,
          new RegExp(`href="${extraHref.replace(/\//g, "\\/")}"`),
          `dist/projects/${projectSlug}/index.html missing preserved manual link to ${extraHref}`
        );
      }
    }
  });

  it("emits an RSS alternate discovery link in <head> across all built HTML pages", () => {
    const htmlFiles = walkFiles(distDir, ".html");
    assert.ok(htmlFiles.length > 0, "expected built HTML files in dist/");
    for (const file of htmlFiles) {
      const rel = path.relative(distDir, file);
      const html = fs.readFileSync(file, "utf8");
      assert.match(
        html,
        /<link\b[^>]*rel=["']alternate["'][^>]*type=["']application\/rss\+xml["'][^>]*href=["']\/rss\.xml["'][^>]*>/i,
        `dist/${rel} is missing RSS <link rel="alternate" type="application/rss+xml" href="/rss.xml">`
      );
    }
  });

  it("generates valid RSS 2.0 XML at dist/rss.xml sorted newest-first", () => {
    const rssPath = path.join(distDir, "rss.xml");
    assert.ok(fs.existsSync(rssPath), "dist/rss.xml must exist");
    const xml = fs.readFileSync(rssPath, "utf8");

    assert.match(
      xml,
      /<rss\b[^>]*version=["']2\.0["']/i,
      "dist/rss.xml missing <rss version='2.0'>"
    );
    assert.match(xml, /<channel>[\s\S]*<\/channel>/i, "dist/rss.xml missing <channel>");
    assert.match(xml, /<title>[\s\S]*?<\/title>/i, "dist/rss.xml missing channel <title>");
    assert.match(
      xml,
      /<link>https:\/\/manuja\.dev\/?<\/link>/i,
      "dist/rss.xml missing channel <link>"
    );

    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].map((m) => m[1]);
    assert.ok(items.length >= 2, `Expected at least 2 RSS items, found ${items.length}`);

    const pubDates = items.map((item) => {
      const dateMatch = item.match(/<pubDate>([^<]+)<\/pubDate>/i);
      assert.ok(dateMatch, `RSS item missing <pubDate>: ${item}`);
      assert.match(item, /<title>[^<]+<\/title>/i, "RSS item missing <title>");
      assert.match(
        item,
        /<link>https:\/\/manuja\.dev\/writing\/[^<]+<\/link>/i,
        "RSS item missing writing <link>"
      );
      assert.match(item, /<description>[^<]+<\/description>/i, "RSS item missing <description>");
      const ts = Date.parse(dateMatch[1]);
      assert.ok(!Number.isNaN(ts), `Invalid RSS pubDate: ${dateMatch[1]}`);
      return ts;
    });

    for (let i = 1; i < pubDates.length; i++) {
      assert.ok(
        pubDates[i - 1] >= pubDates[i],
        "RSS items must be sorted by newest publication date first"
      );
    }
  });

  it("includes /writing/ routes in sitemap and llms.txt", () => {
    const sitemapPath = path.join(distDir, "sitemap-0.xml");
    assert.ok(fs.existsSync(sitemapPath), "dist/sitemap-0.xml must exist");
    const sitemap = fs.readFileSync(sitemapPath, "utf8");
    assert.match(sitemap, /https:\/\/manuja\.dev\/writing\//, "sitemap missing /writing/");
    for (const slug of expectedSlugs) {
      assert.match(
        sitemap,
        new RegExp(`https://manuja\\.dev/writing/${slug}/`),
        `sitemap missing /writing/${slug}/`
      );
    }

    const llmsTxt = readDist("llms.txt");
    assert.match(llmsTxt, /https:\/\/manuja\.dev\/writing\//, "llms.txt missing /writing/");
    assert.match(llmsTxt, /https:\/\/manuja\.dev\/rss\.xml/, "llms.txt missing /rss.xml");
  });
});

describe("ProjectArt inline SVG consolidation contract (dist/)", () => {
  const extractArtSvgs = (html) =>
    [...html.matchAll(/<svg\b[^>]*class=["'][^"']*\bart\b[^"']*["'][^>]*>[\s\S]*?<\/svg>/gi)].map(
      (match) => match[0]
    );

  const countMatches = (text, regex) => (text.match(regex) ?? []).length;

  it("keeps ProjectArt SVGs consolidated within strict node and byte budgets across key pages", () => {
    const pageBudgets = [
      {
        rel: "index.html",
        expectedCards: true,
        minArtSvgs: 0,
        maxArtChildNodes: 15,
        maxArtBytes: 27_000,
        maxHtmlBytes: 95_000,
      },
      {
        rel: "projects/index.html",
        expectedCards: true,
        minArtSvgs: 10,
        maxArtChildNodes: 40,
        maxArtBytes: 38_000,
        maxHtmlBytes: 120_000,
      },
      {
        rel: "projects/zenith/index.html",
        expectedCards: false,
        minArtSvgs: 0,
        maxArtChildNodes: 10,
        maxArtBytes: 22_000,
        maxHtmlBytes: 65_000,
      },
      {
        rel: "projects/linux-configs/index.html",
        expectedCards: false,
        minArtSvgs: 1,
        maxArtChildNodes: 10,
        maxArtBytes: 22_000,
        maxHtmlBytes: 75_000,
      },
    ];

    for (const budget of pageBudgets) {
      const html = readDist(budget.rel);
      const htmlBytes = Buffer.byteLength(html, "utf8");
      const artSvgs = extractArtSvgs(html);

      assert.ok(
        artSvgs.length >= budget.minArtSvgs,
        `dist/${budget.rel} rendered ${artSvgs.length} .art <svg> elements (expected >= ${budget.minArtSvgs})`
      );

      if (budget.expectedCards) {
        const cardCount = countMatches(
          html,
          /<a\b[^>]*class=["'][^"']*\bproject-link\b[^"']*["']/gi
        );
        const mediaPictureCount = countMatches(
          html,
          /<picture\b[^>]*class=["'][^"']*\bproject-media\b[^"']*["']/gi
        );
        assert.equal(
          artSvgs.length + mediaPictureCount,
          cardCount,
          `dist/${budget.rel} has ${cardCount} project cards but ${artSvgs.length} .art <svg> and ${mediaPictureCount} .project-media <picture> elements`
        );
      }

      let totalArtBytes = 0;
      let totalArtChildNodes = 0;

      for (const svg of artSvgs) {
        totalArtBytes += Buffer.byteLength(svg, "utf8");

        const openingTag = svg.match(/^<svg\b[^>]*>/i)?.[0] ?? "";
        assert.match(
          openingTag,
          /\baria-hidden=["']true["']/i,
          `dist/${budget.rel} .art <svg> missing aria-hidden="true": ${openingTag}`
        );

        const slug = openingTag.match(/\bdata-project=["']([^"']+)["']/i)?.[1];
        assert.ok(slug, `dist/${budget.rel} .art <svg> missing data-project attribute`);

        const inner = svg.slice(openingTag.length);
        const childNodes = countMatches(inner, /<(?!\/)[a-z][a-z0-9-]*\b/gi);
        const pathCount = countMatches(inner, /<path\b/gi);
        const legacyPrimitives = countMatches(inner, /<(?:rect|circle|ellipse)\b/gi);

        totalArtChildNodes += childNodes;

        assert.equal(
          legacyPrimitives,
          0,
          `dist/${budget.rel} .art[data-project="${slug}"] must not emit unmerged <rect>/<circle>/<ellipse> primitives`
        );

        assert.equal(
          pathCount,
          1,
          `dist/${budget.rel} .art[data-project="${slug}"] has ${pathCount} <path> elements (expected 1)`
        );
      }

      assert.ok(
        totalArtChildNodes <= budget.maxArtChildNodes,
        `dist/${budget.rel} .art SVG child nodes = ${totalArtChildNodes} (exceeds budget ${budget.maxArtChildNodes})`
      );
      assert.ok(
        totalArtBytes <= budget.maxArtBytes,
        `dist/${budget.rel} .art SVG bytes = ${totalArtBytes} B (exceeds budget ${budget.maxArtBytes} B)`
      );
      assert.ok(
        htmlBytes <= budget.maxHtmlBytes,
        `dist/${budget.rel} raw HTML bytes = ${htmlBytes} B (exceeds budget ${budget.maxHtmlBytes} B)`
      );
    }
  });
});

function extractGtagInlineScript(html) {
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptRe.exec(html)) !== null) {
    const attrs = match[1];
    const body = match[2];
    if (/\bsrc\s*=/i.test(attrs)) continue;
    if (body.includes("googletagmanager.com/gtag/js")) {
      return body;
    }
  }
  return null;
}

function runGtagScript(
  scriptBody,
  { hostname = "manuja.dev", readyState = "loading", withIdleCallback = true } = {}
) {
  const listeners = new Map();
  const appendedTags = [];
  const idleCalls = [];
  const timeoutCalls = [];

  const windowObj = {
    dataLayer: undefined,
    addEventListener(type, fn, opts) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push({ fn, opts });
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type);
      if (!list) return;
      listeners.set(
        type,
        list.filter((entry) => entry.fn !== fn)
      );
    },
    setTimeout(fn, delay) {
      timeoutCalls.push({ fn, delay });
      return timeoutCalls.length;
    },
  };

  if (withIdleCallback) {
    windowObj.requestIdleCallback = (fn, opts) => {
      idleCalls.push({ fn, opts });
      return idleCalls.length;
    };
  }

  const documentObj = {
    readyState,
    createElement(tagName) {
      return { tagName: tagName.toUpperCase(), async: false, src: "" };
    },
    head: {
      append(node) {
        appendedTags.push(node);
      },
    },
  };

  const sandbox = {
    window: windowObj,
    document: documentObj,
    location: { hostname },
    Date,
  };

  vm.runInNewContext(scriptBody, sandbox);

  const dispatch = (type) => {
    const list = [...(listeners.get(type) ?? [])];
    for (const entry of list) {
      if (entry.opts?.once) {
        windowObj.removeEventListener(type, entry.fn);
      }
      entry.fn();
    }
  };

  return { windowObj, listeners, appendedTags, idleCalls, timeoutCalls, dispatch };
}

describe("Deferred analytics loader contract (dist/)", () => {
  it("queues window.dataLayer inline and defers gtag.js injection until load idle or interaction", () => {
    for (const rel of htmlTargets) {
      const html = readDist(rel);
      const scriptBody = extractGtagInlineScript(html);
      assert.ok(scriptBody, `dist/${rel} is missing the inline analytics script`);
      assert.match(
        scriptBody,
        /location\.hostname\s*===\s*["']manuja\.dev["']/,
        `dist/${rel} analytics script missing manuja.dev hostname guard`
      );
      assert.match(
        scriptBody,
        /window\.dataLayer\s*=/,
        `dist/${rel} analytics script missing window.dataLayer initialization`
      );
    }

    const scriptBody = extractGtagInlineScript(readDist("index.html"));

    // 1. Default load path with requestIdleCallback
    const idleRun = runGtagScript(scriptBody);
    assert.ok(Array.isArray(idleRun.windowObj.dataLayer), "window.dataLayer should be initialized");
    assert.equal(
      idleRun.windowObj.dataLayer.length,
      2,
      "window.dataLayer should immediately queue js and config calls"
    );
    assert.equal(idleRun.windowObj.dataLayer[0][0], "js");
    assert.equal(idleRun.windowObj.dataLayer[1][0], "config");
    assert.equal(idleRun.windowObj.dataLayer[1][1], "G-QPWZ92Z5SS");
    assert.equal(
      idleRun.appendedTags.length,
      0,
      "gtag.js must not be appended eagerly during <head> parsing"
    );

    for (const evt of ["pointerdown", "keydown", "scroll"]) {
      const entries = idleRun.listeners.get(evt) ?? [];
      assert.equal(entries.length, 1, `expected one ${evt} listener`);
      assert.equal(entries[0].opts?.once, true, `${evt} listener must be once-only`);
      assert.equal(entries[0].opts?.passive, true, `${evt} listener must be passive`);
    }

    idleRun.dispatch("load");
    assert.equal(
      idleRun.appendedTags.length,
      0,
      "gtag.js should wait for idle callback after load"
    );
    assert.equal(idleRun.idleCalls.length, 1, "load should schedule requestIdleCallback");
    assert.equal(idleRun.idleCalls[0].opts?.timeout, 2000);

    idleRun.idleCalls[0].fn();
    assert.equal(idleRun.appendedTags.length, 1, "gtag.js should be appended once when idle fires");
    assert.equal(idleRun.appendedTags[0].async, true, "gtag.js script must set async = true");
    assert.equal(
      idleRun.appendedTags[0].src,
      "https://www.googletagmanager.com/gtag/js?id=G-QPWZ92Z5SS"
    );
    for (const evt of ["pointerdown", "keydown", "scroll"]) {
      assert.equal(
        (idleRun.listeners.get(evt) ?? []).length,
        0,
        `${evt} listener should be removed after loading gtag.js`
      );
    }

    // 2. First user interaction loads once and prevents duplicate injection
    const interactionRun = runGtagScript(scriptBody);
    interactionRun.dispatch("pointerdown");
    assert.equal(interactionRun.appendedTags.length, 1, "pointerdown should inject gtag.js once");
    for (const evt of ["pointerdown", "keydown", "scroll"]) {
      assert.equal(
        (interactionRun.listeners.get(evt) ?? []).length,
        0,
        `remaining ${evt} listener should be cleaned up on first interaction`
      );
    }
    interactionRun.dispatch("keydown");
    interactionRun.dispatch("scroll");
    interactionRun.dispatch("load");
    assert.equal(
      interactionRun.idleCalls.length,
      0,
      "load after interaction should not reschedule"
    );
    assert.equal(interactionRun.appendedTags.length, 1, "gtag.js must only be injected once");

    // 3. Fallback to setTimeout when requestIdleCallback is unavailable
    const fallbackRun = runGtagScript(scriptBody, { withIdleCallback: false });
    fallbackRun.dispatch("load");
    assert.equal(fallbackRun.appendedTags.length, 0);
    assert.equal(fallbackRun.timeoutCalls.length, 1, "should fall back to setTimeout");
    assert.equal(fallbackRun.timeoutCalls[0].delay, 2000);
    fallbackRun.timeoutCalls[0].fn();
    assert.equal(fallbackRun.appendedTags.length, 1);

    // 4. Schedules immediately when document.readyState === "complete"
    const completeRun = runGtagScript(scriptBody, { readyState: "complete" });
    assert.equal(
      completeRun.idleCalls.length,
      1,
      "complete readyState should schedule immediately"
    );
    assert.equal(completeRun.appendedTags.length, 0);
    completeRun.idleCalls[0].fn();
    assert.equal(completeRun.appendedTags.length, 1);

    // 5. Non-production hostname remains a no-op
    const previewRun = runGtagScript(scriptBody, { hostname: "localhost" });
    assert.equal(previewRun.windowObj.dataLayer, undefined);
    assert.equal(previewRun.appendedTags.length, 0);
    assert.equal(previewRun.listeners.size, 0);
  });
});

describe("Decorative SVG accessibility contract (dist/)", () => {
  it("hides every rendered SVG across all built HTML pages with aria-hidden='true'", () => {
    const htmlFiles = walkFiles(distDir, ".html");
    assert.ok(htmlFiles.length > 0, "no built HTML files found in dist/");

    const violations = [];
    for (const file of htmlFiles) {
      const rel = path.relative(rootDir, file);
      const html = fs.readFileSync(file, "utf8");
      const svgs = [...html.matchAll(/<svg\b[^>]*>/gi)];
      for (const [tag] of svgs) {
        if (!/\baria-hidden=["']true["']/i.test(tag)) {
          violations.push(`${rel}: ${tag}`);
        }
      }
    }

    assert.deepEqual(
      violations,
      [],
      `Found decorative <svg> elements missing aria-hidden="true":\n${violations.join("\n")}`
    );
  });
});

describe("Project detail heading typography contract (dist/)", () => {
  it("renders the accent period flush after the project title without preceding whitespace", () => {
    const html = readDist("projects/g-helper-linux/index.html");
    const h1Match = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
    assert.ok(h1Match, "dist/projects/g-helper-linux/index.html is missing an <h1> element");

    const h1Inner = h1Match[1];
    assert.match(
      h1Inner,
      /\S<span\b[^>]*\bclass="period"[^>]*>\.<\/span>/i,
      `Expected <span class="period">.</span> to follow title text directly with no whitespace, got: ${h1Inner}`
    );
    assert.doesNotMatch(
      h1Inner,
      /\s<span\b[^>]*\bclass="period"[^>]*>\.<\/span>/i,
      `Unexpected whitespace before <span class="period">.</span> in <h1>: ${h1Inner}`
    );
  });
});

describe("Theme preference and mobile menu toggle contract (dist/)", () => {
  it("falls back to prefers-color-scheme: dark in built HTML and sets an action-oriented default aria-label", () => {
    for (const rel of htmlTargets) {
      const html = readDist(rel);
      assert.match(
        html,
        /matchMedia\(["']\(prefers-color-scheme:\s*dark\)["']\)\.matches/,
        `dist/${rel} inline theme script missing prefers-color-scheme: dark fallback`
      );
      assert.match(
        html,
        /<button\b[^>]*class="theme"[^>]*aria-label="Switch to dark mode"/,
        `dist/${rel} theme toggle button missing default aria-label="Switch to dark mode"`
      );
    }
  });

  it("keeps .nav.is-open .nav__actions .theme visible in built CSS with two-column mobile footer layout", () => {
    const sources = collectAllCssSources();
    const hiddenViolations = [];
    let hasTwoColumnActions = false;

    for (const { name, css } of sources) {
      for (const { selector, body } of findRules(css)) {
        if (
          /\.nav\.is-open\s+\.nav__actions\s+\.theme\b/.test(selector) &&
          /\bdisplay\s*:\s*none\b/i.test(body)
        ) {
          hiddenViolations.push(`${name}: ${selector} { ${body.trim()} }`);
        }
        if (
          /\.nav\.is-open\s+\.nav__actions\b/.test(selector) &&
          !/\.nav\.is-open\s+\.nav__actions\s+/.test(selector) &&
          /\bgrid-template-columns\s*:\s*auto\s+1fr\b/i.test(body)
        ) {
          hasTwoColumnActions = true;
        }
      }
    }

    assert.deepEqual(
      hiddenViolations,
      [],
      `Built CSS still hides .theme in open mobile menu:\n${hiddenViolations.join("\n")}`
    );
    assert.ok(
      hasTwoColumnActions,
      "Built CSS missing grid-template-columns: auto 1fr on .nav.is-open .nav__actions"
    );
  });
});

describe("Hero viewport layout contract (dist/)", () => {
  it("uses flex-direction: column on main > :is(.hero) and scopes main > :is(.hero) > .wrap height", () => {
    const sources = collectAllCssSources();
    let hasHeroFlexColumn = false;
    let hasHeroWrapScoped = false;

    for (const { css } of sources) {
      for (const { selector, body } of findRules(css)) {
        if (
          /^main\s*>\s*:is\(\.hero(?:,\s*\.section--hero)?\)$/.test(selector) &&
          /\bdisplay\s*:\s*flex\b/i.test(body) &&
          /\bflex-direction\s*:\s*column\b/i.test(body)
        ) {
          hasHeroFlexColumn = true;
        }
        if (
          /^main\s*>\s*:is\(\.hero(?:,\s*\.section--hero)?\)\s*>\s*\.wrap$/.test(selector) &&
          /\bheight\s*:\s*auto\b/i.test(body) &&
          /\bflex\s*:\s*1\s+0\s+auto\b/i.test(body) &&
          /\bmin-height\s*:\s*0\b/i.test(body)
        ) {
          hasHeroWrapScoped = true;
        }
      }
    }

    assert.ok(
      hasHeroFlexColumn,
      "Built CSS missing display: flex + flex-direction: column on main > :is(.hero)"
    );
    assert.ok(
      hasHeroWrapScoped,
      "Built CSS missing main > :is(.hero) > .wrap with height: auto, flex: 1 0 auto, min-height: 0"
    );
  });
});

function getMetaTagContent(html, attr, key) {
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

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.ok(buf.length >= 24, `${filePath} is too small to be a valid PNG`);
  assert.equal(
    Buffer.compare(buf.subarray(0, 8), pngSig),
    0,
    `${filePath} does not have a valid PNG signature`
  );
  assert.equal(buf.subarray(12, 16).toString("ascii"), "IHDR", `${filePath} missing IHDR chunk`);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function extractJsonLdGraph(html, rel) {
  const match = html.match(
    /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i
  );
  assert.ok(match, `dist/${rel} missing application/ld+json script`);
  const parsed = JSON.parse(match[1]);
  assert.ok(Array.isArray(parsed["@graph"]), `dist/${rel} JSON-LD missing @graph array`);
  return parsed["@graph"];
}

describe("Static Open Graph cards and JSON-LD image contract (dist/)", () => {
  const screenshotProjectSlugs = ["g-helper-linux", "zenith", "vulnradar"];
  const generatedProjectSlugs = [
    "linux-configs",
    "vpn-gate",
    "kumana-guest",
    "synapse",
    "apex",
    "heckzar",
    "ieee-uwu",
    "lan-challenge",
    "portfolio",
    "sinhala-explainer",
  ];
  const articleSlugs = [
    "reverse-engineering-asus-fan-curves-linux",
    "auditing-tls-http-security-headers-rust",
    "reproducible-nixos-flakes-hardened-workstations",
  ];
  const sectionSlugs = ["projects", "writing", "uses"];

  it("outputs 1200x630 PNG files in dist/og/ for sections, articles, and screenshot-less projects", () => {
    const expectedOgRelPaths = [
      ...sectionSlugs.map((slug) => `og/${slug}.png`),
      ...articleSlugs.map((slug) => `og/writing/${slug}.png`),
      ...generatedProjectSlugs.map((slug) => `og/projects/${slug}.png`),
    ];

    for (const rel of expectedOgRelPaths) {
      const fullPath = path.join(distDir, rel);
      assert.ok(fs.existsSync(fullPath), `Missing generated OG PNG: dist/${rel}`);
      const { width, height } = readPngDimensions(fullPath);
      assert.equal(width, 1200, `dist/${rel} width should be 1200, got ${width}`);
      assert.equal(height, 630, `dist/${rel} height should be 630, got ${height}`);
    }

    for (const slug of screenshotProjectSlugs) {
      assert.ok(
        !fs.existsSync(path.join(distDir, "og", "projects", `${slug}.png`)),
        `Screenshot-backed project ${slug} should not emit an unused dist/og/projects/${slug}.png`
      );
    }
  });

  it("resolves a non-fallback og:image, twitter:image, and dimensions on every non-home route", () => {
    const htmlFiles = walkFiles(distDir, ".html");
    const nonHomeIndexable = htmlFiles
      .map((file) => path.relative(distDir, file).split(path.sep).join("/"))
      .filter((rel) => rel !== "index.html" && rel !== "404.html")
      .sort();

    assert.ok(
      nonHomeIndexable.length >= 19,
      `Expected at least 19 non-home HTML routes, found ${nonHomeIndexable.length}`
    );

    const seenOgImages = new Set();

    for (const rel of nonHomeIndexable) {
      const html = readDist(rel);
      const ogImage = getMetaTagContent(html, "property", "og:image");
      const twitterImage = getMetaTagContent(html, "name", "twitter:image");
      const ogWidth = getMetaTagContent(html, "property", "og:image:width");
      const ogHeight = getMetaTagContent(html, "property", "og:image:height");
      const ogAlt = getMetaTagContent(html, "property", "og:image:alt");

      assert.ok(ogImage, `dist/${rel} missing og:image`);
      assert.equal(ogImage, twitterImage, `dist/${rel} og:image and twitter:image must match`);
      assert.doesNotMatch(
        ogImage,
        /\/share\.jpg$/i,
        `dist/${rel} must not fall back to /share.jpg (got ${ogImage})`
      );
      assert.ok(ogWidth && Number(ogWidth) > 0, `dist/${rel} missing positive og:image:width`);
      assert.ok(ogHeight && Number(ogHeight) > 0, `dist/${rel} missing positive og:image:height`);
      assert.ok(ogAlt && ogAlt.length > 5, `dist/${rel} missing og:image:alt`);

      const assetRel = new URL(ogImage).pathname.replace(/^\//, "");
      const assetPath = path.join(distDir, assetRel);
      assert.ok(
        fs.existsSync(assetPath),
        `dist/${rel} references og:image ${ogImage}, but dist/${assetRel} does not exist`
      );

      assert.ok(
        !seenOgImages.has(ogImage),
        `dist/${rel} shares duplicate og:image ${ogImage} with another route`
      );
      seenOgImages.add(ogImage);
    }
  });

  it("populates valid image URLs on all BlogPosting and project JSON-LD nodes", () => {
    for (const slug of articleSlugs) {
      const rel = `writing/${slug}/index.html`;
      const html = readDist(rel);
      const ogImage = getMetaTagContent(html, "property", "og:image");
      const graph = extractJsonLdGraph(html, rel);
      const blogPost = graph.find((node) => node["@type"] === "BlogPosting");
      assert.ok(blogPost, `dist/${rel} missing BlogPosting node`);
      assert.equal(blogPost.image, ogImage, `dist/${rel} BlogPosting.image should match og:image`);
      assert.match(
        blogPost.image,
        new RegExp(`^https://manuja\\.dev/og/writing/${slug}\\.png$`),
        `dist/${rel} BlogPosting.image unexpected: ${blogPost.image}`
      );
    }

    for (const slug of [...screenshotProjectSlugs, ...generatedProjectSlugs]) {
      const rel = `projects/${slug}/index.html`;
      const html = readDist(rel);
      const ogImage = getMetaTagContent(html, "property", "og:image");
      const graph = extractJsonLdGraph(html, rel);
      const webPage = graph.find((node) => node["@type"] === "WebPage");
      const entity = webPage?.mainEntity;
      assert.ok(entity, `dist/${rel} missing project mainEntity JSON-LD`);
      assert.ok(
        entity["@type"] === "SoftwareApplication" || entity["@type"] === "SoftwareSourceCode",
        `dist/${rel} unexpected project JSON-LD @type: ${entity["@type"]}`
      );
      assert.equal(
        entity.image,
        ogImage,
        `dist/${rel} project JSON-LD image should match og:image`
      );
      assert.ok(
        typeof entity.image === "string" && entity.image.startsWith("https://manuja.dev/"),
        `dist/${rel} project JSON-LD image must be an absolute URL`
      );
    }
  });
});

function decodeHtmlEntities(value) {
  return value
    .replaceAll("&#38;", "&")
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'");
}

function getHtmlAttr(tag, name) {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = tag.match(new RegExp(`\\b${escapedName}="([^"]*)"`, "i"));
  return match ? decodeHtmlEntities(match[1]) : null;
}

describe("Project detail navigation bundle contract (dist/)", () => {
  it("preserves static unfiltered navigation links and embeds precomputed category metadata on all project detail pages", () => {
    assert.ok(projects.length > 0, "expected projects in src/data/projects.ts");

    for (const project of projects) {
      const rel = `projects/${project.slug}/index.html`;
      const html = readDist(rel);

      const unfiltered = getProjectNavigationState(project.slug, null, projects, categories);
      const scoped = getProjectNavigationState(
        project.slug,
        project.category,
        projects,
        categories
      );
      assert.ok(unfiltered, `missing unfiltered nav state for ${project.slug}`);
      assert.ok(scoped && scoped.activeCategory, `missing scoped nav state for ${project.slug}`);

      const articleMatch = html.match(/<article\b[^>]*\bdata-project-slug="[^"]+"[^>]*>/i);
      assert.ok(articleMatch, `dist/${rel} missing <article data-project-slug>`);
      const articleTag = articleMatch[0];

      const expectedAttrs = [
        ["data-category-key", scoped.activeCategory],
        ["data-category-back-href", scoped.backHref],
        ["data-category-back-label", scoped.backLabel],
        ["data-category-prev-href", scoped.prev.href],
        ["data-category-prev-title", scoped.prev.title],
        ["data-category-next-href", scoped.next.href],
        ["data-category-next-title", scoped.next.title],
      ];

      for (const [attr, value] of expectedAttrs) {
        assert.equal(
          getHtmlAttr(articleTag, attr),
          value,
          `dist/${rel} <article> attribute ${attr} mismatch`
        );
      }

      const decodedHtml = decodeHtmlEntities(html);
      const backRe = new RegExp(
        `<a\\b[^>]*href="${unfiltered.backHref.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*data-project-back[^>]*>[\\s\\S]*?${unfiltered.backLabel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[\\s\\S]*?<\\/a>`,
        "i"
      );
      assert.match(decodedHtml, backRe, `dist/${rel} missing static unfiltered back link`);

      const prevRe = new RegExp(
        `<a\\b[^>]*href="${unfiltered.prev.href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*data-project-prev[^>]*>[\\s\\S]*?Previous project · ${unfiltered.prev.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[\\s\\S]*?<\\/a>`,
        "i"
      );
      assert.match(decodedHtml, prevRe, `dist/${rel} missing static unfiltered previous link`);

      const nextRe = new RegExp(
        `<a\\b[^>]*href="${unfiltered.next.href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*data-project-next[^>]*>[\\s\\S]*?Next project · ${unfiltered.next.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[\\s\\S]*?<\\/a>`,
        "i"
      );
      assert.match(decodedHtml, nextRe, `dist/${rel} missing static unfiltered next link`);
    }
  });

  it("keeps the built project detail script chunk under 2,000 B raw (900 B gzip) and excludes projects catalog prose", () => {
    const slugScriptSrcs = new Set();

    for (const project of projects) {
      const rel = `projects/${project.slug}/index.html`;
      const html = readDist(rel);
      const srcs = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].map(
        (m) => m[1]
      );
      assert.ok(
        srcs.length <= 2,
        `dist/${rel} loads ${srcs.length} external scripts (expected <= 2): ${srcs.join(", ")}`
      );
      const detailChunk = srcs.find((src) => /^\/_astro\/_slug_[^/]+\.js$/.test(src));
      assert.ok(detailChunk, `dist/${rel} missing /_astro/_slug_*.js script chunk`);
      slugScriptSrcs.add(detailChunk);
    }

    assert.equal(
      slugScriptSrcs.size,
      1,
      `expected all project detail pages to share one _slug_ chunk, found: ${[...slugScriptSrcs].join(", ")}`
    );

    const [detailChunkSrc] = slugScriptSrcs;
    const detailChunkPath = path.join(distDir, detailChunkSrc.replace(/^\//, ""));
    assert.ok(fs.existsSync(detailChunkPath), `missing built chunk ${detailChunkPath}`);

    const rawBuf = fs.readFileSync(detailChunkPath);
    const gzipBytes = zlib.gzipSync(rawBuf).length;
    assert.ok(
      rawBuf.length < 2_000,
      `${detailChunkSrc} is ${rawBuf.length} B raw (exceeds 2,000 B budget)`
    );
    assert.ok(gzipBytes < 900, `${detailChunkSrc} is ${gzipBytes} B gzip (exceeds 900 B budget)`);

    const code = rawBuf.toString("utf8");
    for (const project of projects) {
      assert.ok(
        !code.includes(project.slug),
        `${detailChunkSrc} unexpectedly bundles project slug "${project.slug}"`
      );
      assert.ok(
        !code.includes(project.title),
        `${detailChunkSrc} unexpectedly bundles project title "${project.title}"`
      );
      assert.ok(
        !code.includes(project.description),
        `${detailChunkSrc} unexpectedly bundles project description for "${project.slug}"`
      );
      for (const highlight of project.highlights) {
        assert.ok(
          !code.includes(highlight),
          `${detailChunkSrc} unexpectedly bundles highlight prose for "${project.slug}"`
        );
      }
    }
  });
});

describe("Article inline code wrapping contract (dist/)", () => {
  it("enables wrapping on inline .prose code while preserving horizontal scroll on .prose pre code", () => {
    const articleHtml = readDist("writing/reverse-engineering-asus-fan-curves-linux/index.html");
    const cssSources = [
      ...extractInlineStyles(articleHtml).map((css) => stripCssComments(css)),
      ...[...articleHtml.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi)]
        .map((m) => m[0].match(/href=["']([^"']+)["']/i)?.[1])
        .filter((href) => href && href.startsWith("/_astro/"))
        .map((href) => stripCssComments(readDist(href.replace(/^\//, "")))),
    ];

    let hasInlineCodeWrap = false;
    let hasPreOverflowScroll = false;
    let hasPreCodeReset = false;

    for (const css of cssSources) {
      for (const { selector, body } of findRules(css)) {
        if (
          /^\.prose(?:\[data-astro-cid-[^\]]+\])?\s+code$/.test(selector) &&
          /\bword-break\s*:\s*break-word\b/i.test(body) &&
          /\boverflow-wrap\s*:\s*anywhere\b/i.test(body)
        ) {
          hasInlineCodeWrap = true;
        }
        if (
          /^\.prose(?:\[data-astro-cid-[^\]]+\])?\s+pre$/.test(selector) &&
          /\boverflow-x\s*:\s*auto\b/i.test(body)
        ) {
          hasPreOverflowScroll = true;
        }
        if (
          /^\.prose(?:\[data-astro-cid-[^\]]+\])?\s+pre\s+code$/.test(selector) &&
          /\boverflow-wrap\s*:\s*normal\b/i.test(body) &&
          /\bword-break\s*:\s*normal\b/i.test(body)
        ) {
          hasPreCodeReset = true;
        }
      }
    }

    assert.ok(
      hasInlineCodeWrap,
      "Compiled article CSS missing word-break: break-word and overflow-wrap: anywhere on .prose code"
    );
    assert.ok(hasPreOverflowScroll, "Compiled article CSS missing overflow-x: auto on .prose pre");
    assert.ok(
      hasPreCodeReset,
      "Compiled article CSS missing overflow-wrap: normal and word-break: normal on .prose pre code"
    );
  });
});
