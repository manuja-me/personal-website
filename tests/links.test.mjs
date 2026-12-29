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

function getNavLinks(html) {
  const links = new Map();
  const re = /<a\b[^>]*data-section="([^"]+)"[^>]*>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const href = m[0].match(/\bhref="([^"]+)"/i)?.[1];
    links.set(m[1], href);
  }
  return links;
}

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
    assert.equal(homeLinks.get("hero"), "#hero");
    assert.equal(homeLinks.get("projects"), "#projects");
    assert.equal(homeLinks.get("writing"), "/writing/");
    assert.equal(homeLinks.get("about"), "#about");
    assert.equal(homeLinks.get("contact"), "#contact");

    for (const rel of innerPages) {
      const html = readDist(rel);
      const navLinks = getNavLinks(html);
      assert.equal(navLinks.get("hero"), "/", `${rel}: hero link`);
      assert.equal(navLinks.get("projects"), "/projects/", `${rel}: projects link`);
      assert.equal(navLinks.get("writing"), "/writing/", `${rel}: writing link`);
      assert.equal(navLinks.get("about"), "/#about", `${rel}: about link`);
      assert.equal(navLinks.get("contact"), "#contact", `${rel}: contact link`);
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

  it("includes sr-only new-tab and PDF warnings on every target=_blank link and preserves .sr-only in built CSS", () => {
    const walkFiles = (dir, ext) => {
      const out = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walkFiles(full, ext));
        else if (entry.name.endsWith(ext)) out.push(full);
      }
      return out;
    };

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
  return [...html.matchAll(/<li\b[^>]*\bdata-category="[^"]+"[^>]*>([\s\S]*?)<\/li>/gi)].map(
    (m) => m[1]
  );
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

        const techPills = [
          ...row.matchAll(
            /<a\b[^>]*class="[^"]*\bstack-pill\b[^"]*"[^>]*href="\/projects\/\?tech=[^"]+"[^>]*>([\s\S]*?)<\/a>/gi
          ),
        ].map((m) => m[1].trim());
        const overflowPills = [
          ...row.matchAll(
            /<span\b[^>]*class="[^"]*\bstack-pill\b[^"]*\bstack-pill--more\b[^"]*"[^>]*>([\s\S]*?)<\/span>/gi
          ),
        ].map((m) => m[1].trim());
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
    assert.match(zenith, />\s*\+1\s*</);
    assert.match(zenith, /href="https:\/\/habits\.manuja\.dev"/i);
    assert.match(zenith, /href="https:\/\/github\.com\/manuja-me\/habit-tracker"/i);

    // 6-item stack: +2 overflow pill
    const kumana = bySlug.get("kumana-guest");
    assert.ok(kumana, "missing kumana-guest row");
    assert.match(kumana, />\s*\+2\s*</);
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
});
