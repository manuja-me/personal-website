import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { distDir, getNavLinks, readDist, walkFiles } from "./helpers/dist.mjs";

function extractBtnRow(html) {
  const match = html.match(/<div\s+class="btn-row"[^>]*>([\s\S]*?)<\/div>/i);
  return match ? match[1] : null;
}

describe("Inner-page contact links and project detail CTAs (dist/)", () => {
  const innerPages = [
    "projects/index.html",
    "projects/zenith/index.html",
    "projects/portfolio/index.html",
    "projects/g-helper-linux/index.html",
    "projects/apex/index.html",
    "projects/heckzar/index.html",
    "writing/index.html",
    "writing/reverse-engineering-asus-fan-curves-linux/index.html",
    "404.html",
  ];

  it("routes navbar Contact to local #contact on inner pages while keeping homepage links unchanged", () => {
    const homeLinks = getNavLinks(readDist("index.html"));
    assert.equal(homeLinks.get("hero")?.href, "#hero");
    assert.equal(homeLinks.get("projects")?.href, "#projects");
    assert.equal(homeLinks.get("writing")?.href, "/writing/");
    assert.equal(homeLinks.get("about")?.href, "#about");
    assert.equal(homeLinks.get("contact")?.href, "#contact");

    for (const rel of innerPages) {
      const html = readDist(rel);
      const navLinks = getNavLinks(html);
      assert.equal(navLinks.get("hero")?.href, "/", `${rel}: hero link`);
      assert.equal(navLinks.get("projects")?.href, "/projects/", `${rel}: projects link`);
      assert.equal(navLinks.get("writing")?.href, "/writing/", `${rel}: writing link`);
      assert.equal(navLinks.get("about")?.href, "/#about", `${rel}: about link`);
      assert.equal(navLinks.get("contact")?.href, "#contact", `${rel}: contact link`);
      assert.match(html, /<footer\b[^>]*\bid="contact"/i, `${rel}: missing footer#contact`);
    }
  });

  it("opens external project site and source links in a new tab with noopener noreferrer", () => {
    const zenith = readDist("projects/zenith/index.html");
    const btnRow = extractBtnRow(zenith);
    assert.ok(btnRow, "zenith should render .btn-row");

    const anchors = [...btnRow.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/gi)].map((m) => m[0]);
    assert.equal(anchors.length, 2, "zenith should render Visit website and View on GitHub");
    for (const anchor of anchors) {
      assert.match(anchor, /\btarget="_blank"/i, `missing target="_blank" in ${anchor}`);
      assert.match(
        anchor,
        /\brel="noopener noreferrer"/i,
        `missing rel="noopener noreferrer" in ${anchor}`
      );
    }
  });

  it("renders View on GitHub CTA and omits Visit website on /projects/portfolio/", () => {
    const portfolio = readDist("projects/portfolio/index.html");
    const btnRow = extractBtnRow(portfolio);
    assert.ok(btnRow, "portfolio should render .btn-row");
    const anchors = [...btnRow.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/gi)].map((m) => m[0]);
    assert.equal(anchors.length, 1, "portfolio should render only one CTA button");
    assert.match(anchors[0], /\bclass="[^"]*\bbtn--primary\b[^"]*"/i);
    assert.match(anchors[0], /\bhref="https:\/\/github\.com\/manuja-me\/personal-website"/i);
    assert.match(anchors[0], /View on GitHub/i);
    assert.match(anchors[0], /\btarget="_blank"/i);
    assert.match(anchors[0], /\brel="noopener noreferrer"/i);
    assert.doesNotMatch(portfolio, /Visit website/i);
    assert.doesNotMatch(btnRow, /Get in touch/i);
  });

  it("renders a ?project=<slug>#contact Get in touch CTA for private-only projects", () => {
    for (const slug of ["g-helper-linux", "apex"]) {
      const rel = `projects/${slug}/index.html`;
      const html = readDist(rel);
      const btnRow = extractBtnRow(html);
      assert.ok(btnRow, `${rel} should render .btn-row`);
      assert.match(
        btnRow,
        new RegExp(
          `<a\\b[^>]*href="\\?project=${slug}#contact"[^>]*>[\\s\\S]*?Get in touch[\\s\\S]*?<\\/a>`,
          "i"
        ),
        `${rel} should render a Get in touch link to ?project=${slug}#contact`
      );
      assert.doesNotMatch(btnRow, /\btarget="_blank"/i, `${rel} #contact CTA should stay in tab`);
      assert.match(html, /Private repository/i, `${rel} should keep Private repository label`);
    }
  });

  it("keeps Visit website and Private repository on /projects/heckzar/ without duplicating CTAs", () => {
    const heckzar = readDist("projects/heckzar/index.html");
    const btnRow = extractBtnRow(heckzar);
    assert.ok(btnRow, "heckzar should render .btn-row");
    const anchors = [...btnRow.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/gi)].map((m) => m[0]);
    assert.equal(anchors.length, 1, "heckzar should render only one CTA button");
    assert.match(anchors[0], /\bhref="https:\/\/heckzar\.app"/i);
    assert.match(anchors[0], /\btarget="_blank"/i);
    assert.match(anchors[0], /\brel="noopener noreferrer"/i);
    assert.doesNotMatch(btnRow, /Get in touch/i);
    assert.match(heckzar, /Private repository/i);
  });

  it("renders static All projects back link, paired Previous/Next links, and query-free canonical URL", () => {
    const html = readDist("projects/g-helper-linux/index.html");
    assert.match(
      html,
      /<a\b[^>]*href="\/projects\/"[^>]*data-project-back[^>]*>[\s\S]*?All projects[\s\S]*?<\/a>/i
    );
    assert.match(
      html,
      /<a\b[^>]*href="\/projects\/sinhala-explainer\/"[^>]*data-project-prev[^>]*>[\s\S]*?Previous project · Sinhala Explainer AI Suite[\s\S]*?<\/a>/i
    );
    assert.match(
      html,
      /<a\b[^>]*href="\/projects\/zenith\/"[^>]*data-project-next[^>]*>[\s\S]*?Next project · Zenith Habit Tracker[\s\S]*?<\/a>/i
    );
    assert.match(
      html,
      /<link\b[^>]*rel="canonical"[^>]*href="https:\/\/manuja\.dev\/projects\/g-helper-linux\/"/i
    );
  });

  it("renders ArrowRight on internal Related project links in .article-nav on built writing pages", () => {
    const writingDir = path.join(distDir, "writing");
    const articleFiles = fs
      .readdirSync(writingDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join("writing", entry.name, "index.html"))
      .filter((rel) => fs.existsSync(path.join(distDir, rel)));

    assert.ok(articleFiles.length > 0, "expected built writing article pages in dist/writing/");

    let relatedProjectLinks = 0;
    for (const rel of articleFiles) {
      const html = readDist(rel);
      const navMatch = html.match(
        /<nav\b[^>]*class="[^"]*\barticle-nav\b[^"]*"[^>]*>([\s\S]*?)<\/nav>/i
      );
      assert.ok(navMatch, `${rel} missing .article-nav`);

      const anchors = [...navMatch[1].matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/gi)].map((m) => m[0]);
      for (const anchor of anchors) {
        if (!/Related project/i.test(anchor)) continue;
        relatedProjectLinks += 1;
        assert.match(
          anchor,
          /\bhref="\/projects\/[^"]+"/i,
          `${rel}: expected internal project href`
        );
        assert.doesNotMatch(
          anchor,
          /\btarget="_blank"/i,
          `${rel}: Related project should stay in tab`
        );
        assert.match(
          anchor,
          /\blucide-arrow-right\b/,
          `${rel}: Related project link should render lucide-arrow-right`
        );
        assert.doesNotMatch(
          anchor,
          /\blucide-arrow-up-right\b/,
          `${rel}: Related project link should not render lucide-arrow-up-right`
        );
      }
    }

    assert.ok(
      relatedProjectLinks > 0,
      "expected at least one Related project link across built writing pages"
    );
  });

  it("includes sr-only new-tab and PDF warnings on every target=_blank link and preserves .sr-only in built CSS", () => {
    const htmlFiles = walkFiles(distDir, ".html");
    assert.ok(htmlFiles.length > 0, "expected built HTML files in dist/");

    let blankLinkCount = 0;
    for (const file of htmlFiles) {
      const rel = path.relative(distDir, file);
      const html = fs.readFileSync(file, "utf8");
      const anchors = [...html.matchAll(/<a\b[^>]*\btarget="_blank"[^>]*>[\s\S]*?<\/a>/gi)].map(
        (m) => m[0]
      );

      for (const anchor of anchors) {
        blankLinkCount += 1;
        const isResumePdf = /\bhref="\/resume\.pdf"/i.test(anchor);
        const expectedText = isResumePdf ? " (PDF, opens in new tab)" : " (opens in new tab)";
        assert.match(
          anchor,
          new RegExp(
            `<span\\b[^>]*\\bclass="sr-only"[^>]*>${expectedText.replace(/[()]/g, "\\$&")}<\\/span>`
          ),
          `${rel}: target="_blank" link missing expected sr-only warning "${expectedText}": ${anchor}`
        );

        const svgs = [...anchor.matchAll(/<svg\b[^>]*>/gi)].map((m) => m[0]);
        for (const svg of svgs) {
          assert.match(
            svg,
            /\baria-hidden="true"/i,
            `${rel}: decorative SVG inside target="_blank" link missing aria-hidden="true": ${svg}`
          );
        }
      }
    }

    assert.ok(blankLinkCount > 0, "expected at least one target=_blank link across dist/");

    const cssFiles = walkFiles(path.join(distDir, "_astro"), ".css");
    const combinedCss = cssFiles.map((f) => fs.readFileSync(f, "utf8")).join("\n");
    assert.match(combinedCss, /\.sr-only\b/, "built CSS is missing .sr-only utility rule");
  });
});

function decodeEntities(str) {
  return str.replace(/&#38;|&amp;/g, "&");
}

function extractProjectRows(html) {
  const rows = [];
  const startRe = /<li\b[^>]*\bdata-category="[^"]+"[^>]*>/gi;
  const tagRe = /<\/?li(?:\s[^>]*)?>/gi;
  let startMatch;
  while ((startMatch = startRe.exec(html)) !== null) {
    let depth = 1;
    const contentStart = startMatch.index + startMatch[0].length;
    tagRe.lastIndex = contentStart;
    let tagMatch;
    while ((tagMatch = tagRe.exec(html)) !== null) {
      if (tagMatch[0].startsWith("</")) {
        depth -= 1;
        if (depth === 0) {
          rows.push(html.slice(contentStart, tagMatch.index));
          startRe.lastIndex = tagRe.lastIndex;
          break;
        }
      } else {
        depth += 1;
      }
    }
  }
  return rows;
}

function assertNoNestedAnchors(html, label) {
  let depth = 0;
  const tagRe = /<\/?a(?:\s[^>]*)?>/gi;
  let m;
  while ((m = tagRe.exec(html)) !== null) {
    if (m[0].startsWith("</")) {
      depth = Math.max(0, depth - 1);
    } else {
      depth += 1;
      assert.equal(depth, 1, `${label} contains nested <a> tags near: ${m[0]}`);
    }
  }
}

describe("ProjectList stack pills and direct action links (dist/)", () => {
  it("renders capped stack pills, valid external action links, and zero nested anchors on / and /projects/", () => {
    for (const [rel, expectedRowCount] of [
      ["index.html", 3],
      ["projects/index.html", 13],
    ]) {
      const html = readDist(rel);
      assertNoNestedAnchors(html, `dist/${rel}`);

      const rows = extractProjectRows(html);
      assert.equal(
        rows.length,
        expectedRowCount,
        `dist/${rel} should render ${expectedRowCount} project rows`
      );

      for (const row of rows) {
        const titleMatch = row.match(
          /<a\b[^>]*class="[^"]*\bproject-link\b[^"]*"[^>]*>([\s\S]*?)<\/a>/i
        );
        assert.ok(titleMatch, `dist/${rel} row missing .project-link`);
        const title = decodeEntities(titleMatch[1].replace(/<[^>]+>/g, "").trim());

        assert.match(
          row,
          /<ul\b[^>]*class="[^"]*\bstack\b[^"]*"[^>]*aria-label="Technologies"[^>]*>/i,
          `dist/${rel} row "${title}" should render .stack as a semantic <ul aria-label="Technologies">`
        );
        assert.doesNotMatch(
          row,
          /<(?:div|span)\b[^>]*\b(?:aria-label|aria-labelledby)=/i,
          `dist/${rel} row "${title}" must not place aria-label or aria-labelledby on generic <div> or <span>`
        );

        const techPills = [
          ...row.matchAll(
            /<li\b[^>]*>\s*<a\b[^>]*class="[^"]*\bstack-pill\b[^"]*"[^>]*href="\/projects\/\?tech=[^"]+"[^>]*>([\s\S]*?)<\/a>\s*<\/li>/gi
          ),
        ].map((m) => m[1].trim());
        const overflowPills = [
          ...row.matchAll(
            /<li\b[^>]*>\s*<span\b[^>]*class="[^"]*\bstack-pill\b[^"]*\bstack-pill--more\b[^"]*"[^>]*>/gi
          ),
        ];
        assert.ok(techPills.length >= 1, `dist/${rel} row "${title}" missing stack pill links`);
        assert.ok(
          techPills.length <= 4,
          `dist/${rel} row "${title}" rendered ${techPills.length} tech pills (max 4)`
        );
        assert.ok(
          overflowPills.length <= 1,
          `dist/${rel} row "${title}" rendered multiple overflow pills`
        );

        const actionLinks = [
          ...row.matchAll(/<a\b[^>]*class="[^"]*\baction-link\b[^"]*"[^>]*>[\s\S]*?<\/a>/gi),
        ].map((m) => m[0]);
        for (const anchor of actionLinks) {
          assert.match(
            anchor,
            /\btarget="_blank"/i,
            `dist/${rel} "${title}" missing target="_blank"`
          );
          assert.match(
            anchor,
            /\brel="noopener noreferrer"/i,
            `dist/${rel} "${title}" missing rel="noopener noreferrer"`
          );
          const ariaMatch = anchor.match(/\baria-label="([^"]+)"/i);
          assert.ok(ariaMatch, `dist/${rel} "${title}" action link missing aria-label`);
          assert.ok(
            decodeEntities(ariaMatch[1]).includes(title),
            `dist/${rel} "${title}" action link aria-label "${ariaMatch[1]}" should include project title`
          );
        }
      }
    }
  });

  it("caps overflow pills accurately and renders Live, GitHub, and Private repo combinations on /projects/", () => {
    const archiveHtml = readDist("projects/index.html");
    const rows = extractProjectRows(archiveHtml);
    const bySlug = new Map();
    for (const row of rows) {
      const slug = row.match(/href="\/projects\/([^/"]+)\/"/i)?.[1];
      if (slug) bySlug.set(slug, row);
    }

    // 4-item stack: no overflow pill, private repo indicator
    const gHelper = bySlug.get("g-helper-linux");
    assert.ok(gHelper, "missing g-helper-linux row");
    assert.doesNotMatch(gHelper, /stack-pill--more/);
    assert.match(gHelper, /Private repo/);

    // 5-item stack: +1 overflow pill, both Live and GitHub links
    const zenith = bySlug.get("zenith");
    assert.ok(zenith, "missing zenith row");
    assert.match(zenith, /<span\b[^>]*aria-hidden="true"[^>]*>\s*\+1\s*<\/span>/i);
    assert.match(zenith, /<span\b[^>]*class="sr-only"[^>]*>\s*1 more technology\s*<\/span>/i);
    assert.match(zenith, /href="https:\/\/habits\.manuja\.dev"/i);
    assert.match(zenith, /href="https:\/\/github\.com\/manuja-me\/habit-tracker"/i);

    // 6-item stack: +2 overflow pill
    const kumana = bySlug.get("kumana-guest");
    assert.ok(kumana, "missing kumana-guest row");
    assert.match(kumana, /<span\b[^>]*aria-hidden="true"[^>]*>\s*\+2\s*<\/span>/i);
    assert.match(kumana, /<span\b[^>]*class="sr-only"[^>]*>\s*2 more technologies\s*<\/span>/i);
    assert.match(kumana, /href="https:\/\/kumanaguest\.com"/i);

    // Private repo + Live site: renders both Live link and Private repo label
    const heckzar = bySlug.get("heckzar");
    assert.ok(heckzar, "missing heckzar row");
    assert.match(heckzar, /href="https:\/\/heckzar\.app"/i);
    assert.match(heckzar, /Private repo/);

    // Portfolio: renders GitHub link without Live link
    const portfolio = bySlug.get("portfolio");
    assert.ok(portfolio, "missing portfolio row");
    assert.match(portfolio, /href="https:\/\/github\.com\/manuja-me\/personal-website"/i);
    assert.doesNotMatch(portfolio, />Live\b/);
  });

  it("enforces WCAG 2.5.8 minimum target size (>=24x24px) on .work-list .action-link and .stack-pill across / and /projects/", () => {
    const collectPageCss = (rel) => {
      const html = readDist(rel);
      const chunks = [];
      for (const match of html.matchAll(
        /<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>|<link\b[^>]*href="([^"]+)"[^>]*rel="stylesheet"[^>]*>/gi
      )) {
        const href = match[1] || match[2];
        if (!href || !href.startsWith("/")) continue;
        const cssPath = path.join(distDir, href.replace(/^\/+/, ""));
        if (fs.existsSync(cssPath)) {
          chunks.push(fs.readFileSync(cssPath, "utf8"));
        }
      }
      for (const match of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
        chunks.push(match[1]);
      }
      return chunks.join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
    };

    const getDeclarationsForSelector = (css, targetSelector) => {
      const declarations = new Map();
      const normalize = (s) => s.replace(/\s+/g, " ").trim();
      const normalizedTarget = normalize(targetSelector);
      for (const match of css.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
        const selectors = match[1].split(",").map(normalize);
        if (!selectors.includes(normalizedTarget)) continue;
        for (const decl of match[2].split(";")) {
          const idx = decl.indexOf(":");
          if (idx === -1) continue;
          const prop = decl.slice(0, idx).trim().toLowerCase();
          const val = decl.slice(idx + 1).trim();
          if (prop && val) declarations.set(prop, val);
        }
      }
      return declarations;
    };

    const parsePx = (value, label) => {
      assert.ok(value, `missing CSS declaration for ${label}`);
      const m = value.match(/^(\d+(?:\.\d+)?)px$/i);
      assert.ok(m, `expected pixel value for ${label}, got "${value}"`);
      return Number.parseFloat(m[1]);
    };

    const getMediaBlocksCss = (css, conditionRegex) => {
      const blocks = [];
      const mediaRegex = /@media\s*([^{]+)\{/gi;
      let match;
      while ((match = mediaRegex.exec(css)) !== null) {
        const condition = match[1].replace(/\s+/g, " ").trim();
        let depth = 1;
        let i = mediaRegex.lastIndex;
        while (i < css.length && depth > 0) {
          if (css[i] === "{") depth += 1;
          else if (css[i] === "}") depth -= 1;
          i += 1;
        }
        if (conditionRegex.test(condition)) {
          blocks.push(css.slice(mediaRegex.lastIndex, i - 1));
        }
      }
      return blocks.join("\n");
    };

    for (const rel of ["index.html", "projects/index.html"]) {
      const css = collectPageCss(rel);
      const actionLinkDecls = getDeclarationsForSelector(css, ".work-list .action-link");
      const minHeight = parsePx(
        actionLinkDecls.get("min-height"),
        `dist/${rel} .work-list .action-link min-height`
      );
      const minWidth = parsePx(
        actionLinkDecls.get("min-width"),
        `dist/${rel} .work-list .action-link min-width`
      );
      assert.ok(
        minHeight >= 24,
        `dist/${rel} .work-list .action-link min-height (${minHeight}px) must be >= 24px`
      );
      assert.ok(
        minWidth >= 24,
        `dist/${rel} .work-list .action-link min-width (${minWidth}px) must be >= 24px`
      );

      const actionsDecls = getDeclarationsForSelector(css, ".work-list .actions");
      const gap = parsePx(actionsDecls.get("gap"), `dist/${rel} .work-list .actions gap`);
      assert.ok(gap >= 16, `dist/${rel} .work-list .actions gap (${gap}px) must be >= 16px`);
      assert.equal(
        actionsDecls.get("align-items"),
        "center",
        `dist/${rel} .work-list .actions should keep align-items: center`
      );

      const stackPillDecls = getDeclarationsForSelector(css, ".work-list .stack-pill");
      const pillMinHeight = parsePx(
        stackPillDecls.get("min-height"),
        `dist/${rel} .work-list .stack-pill min-height`
      );
      const pillMinWidth = parsePx(
        stackPillDecls.get("min-width"),
        `dist/${rel} .work-list .stack-pill min-width`
      );
      assert.ok(
        pillMinHeight >= 24,
        `dist/${rel} .work-list .stack-pill min-height (${pillMinHeight}px) must be >= 24px`
      );
      assert.ok(
        pillMinWidth >= 24,
        `dist/${rel} .work-list .stack-pill min-width (${pillMinWidth}px) must be >= 24px`
      );
      assert.equal(
        stackPillDecls.get("display"),
        "inline-flex",
        `dist/${rel} .work-list .stack-pill should use display: inline-flex`
      );
      assert.equal(
        stackPillDecls.get("align-items"),
        "center",
        `dist/${rel} .work-list .stack-pill should use align-items: center`
      );
      assert.equal(
        stackPillDecls.get("justify-content"),
        "center",
        `dist/${rel} .work-list .stack-pill should use justify-content: center`
      );

      const mobileCss = getMediaBlocksCss(css, /max-width\s*:\s*639px/i);
      const mobileStackPillDecls = getDeclarationsForSelector(mobileCss, ".work-list .stack-pill");
      if (mobileStackPillDecls.has("min-height")) {
        const mobileMinHeight = parsePx(
          mobileStackPillDecls.get("min-height"),
          `dist/${rel} @media (max-width: 639px) .work-list .stack-pill min-height`
        );
        assert.ok(
          mobileMinHeight >= 24,
          `dist/${rel} @media (max-width: 639px) .work-list .stack-pill min-height (${mobileMinHeight}px) must be >= 24px`
        );
      }
      if (mobileStackPillDecls.has("min-width")) {
        const mobileMinWidth = parsePx(
          mobileStackPillDecls.get("min-width"),
          `dist/${rel} @media (max-width: 639px) .work-list .stack-pill min-width`
        );
        assert.ok(
          mobileMinWidth >= 24,
          `dist/${rel} @media (max-width: 639px) .work-list .stack-pill min-width (${mobileMinWidth}px) must be >= 24px`
        );
      }
    }
  });
});
