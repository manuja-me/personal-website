import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(rootDir, "dist");

const htmlTargets = [
  "index.html",
  "projects/index.html",
  "projects/g-helper-linux/index.html",
  "404.html",
];

function walkFiles(dir, ext) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, ext));
    else if (entry.name.endsWith(ext)) out.push(full);
  }
  return out;
}

function readDist(rel) {
  return fs.readFileSync(path.join(distDir, rel), "utf8");
}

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

  it("does not swap theme or footer copy icons using display: none", () => {
    const sources = collectAllCssSources();
    const iconSwapSelector = /\.(sun|moon|copy-icon|check-icon)\b/;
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
    const budgetBytes = 10 * 1024;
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
      /data-buttons\s*=\s*["']?(?:arrow|block)\b/i,
      /\.photo-band\b/,
      /\.nav--split\b/,
      /(?:^|[,}\s])\.link(?:\b|:)/,
      /(?:^|[,}\s])\.footer(?:\b|:)/,
      /(?:^|[,}\s])\.card(?:\s|\{|h3)/,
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
      /\[data-buttons=["']?tonal["']?\]/,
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
