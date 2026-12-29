import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { distDir, getNavLinks, readDist } from "./helpers/dist.mjs";

function collectPageCss(rel) {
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
}

describe("/uses/ static workstation page (dist/)", () => {
  it("renders all four workstation categories and cross-links to /projects/linux-configs/", () => {
    const html = readDist("uses/index.html");

    assert.match(
      html,
      /<h1\b[^>]*>[\s\S]*?Uses<span\b[^>]*class="period"[^>]*>\.<\/span>[\s\S]*?<\/h1>/i
    );
    assert.match(html, /Operating Systems &amp; Window Managers/);
    assert.match(html, /Editor &amp; Terminal/);
    assert.match(html, /Self-Hosting &amp; Security/);
    assert.match(html, /Hardware/);

    assert.match(
      html,
      /<a\b[^>]*href="\/projects\/linux-configs\/"[^>]*>[\s\S]*?Linux Hardening &amp; Configs[\s\S]*?<\/a>/i,
      "dist/uses/index.html should cross-link to /projects/linux-configs/"
    );
    assert.match(
      html,
      /<footer\b[^>]*class="[^"]*\bcompact\b[^"]*"[^>]*id="contact"/i,
      "dist/uses/index.html should render compact footer"
    );
    assert.match(
      html,
      /<footer\b[\s\S]*?<a\b[^>]*href="\/uses\/"[^>]*>[\s\S]*?Uses[\s\S]*?<\/a>[\s\S]*?<\/footer>/i,
      "compact footer on /uses/ should include Uses link"
    );
  });

  it("keeps the exact six top-level navigation links on /uses/ and homepage with active /uses/ state", () => {
    const expected = [
      ["hero", "Home"],
      ["projects", "Projects"],
      ["writing", "Writing"],
      ["uses", "Uses"],
      ["about", "About"],
      ["contact", "Contact"],
    ];

    for (const rel of ["index.html", "uses/index.html"]) {
      const navLinks = getNavLinks(readDist(rel));
      assert.equal(navLinks.size, 6, `${rel} navbar should have exactly 6 links`);
      for (const [key, label] of expected) {
        assert.equal(navLinks.get(key)?.label, label, `${rel} navbar label for ${key}`);
      }
    }

    const homeNav = getNavLinks(readDist("index.html"));
    assert.equal(homeNav.get("uses")?.href, "/uses/");
    assert.equal(homeNav.get("uses")?.ariaCurrent, undefined);

    const usesNav = getNavLinks(readDist("uses/index.html"));
    assert.equal(usesNav.get("hero")?.href, "/");
    assert.equal(usesNav.get("projects")?.href, "/projects/");
    assert.equal(usesNav.get("writing")?.href, "/writing/");
    assert.equal(usesNav.get("uses")?.href, "/uses/");
    assert.equal(usesNav.get("uses")?.ariaCurrent, "page");
    assert.equal(usesNav.get("about")?.href, "/#about");
    assert.equal(usesNav.get("contact")?.href, "#contact");
  });

  it("excludes placeholder copy and links all /uses/ tools with safe external link attributes", () => {
    const html = readDist("uses/index.html");

    assert.doesNotMatch(
      html,
      /to be documented/i,
      'dist/uses/index.html must not contain "to be documented" placeholder copy'
    );
    assert.doesNotMatch(
      html,
      /to be added/i,
      'dist/uses/index.html must not contain "to be added" placeholder copy'
    );

    const rows = [
      ...html.matchAll(/<div\b[^>]*class="[^"]*\buses-row\b[^"]*"[^>]*>([\s\S]*?)<\/div>/gi),
    ];
    assert.ok(rows.length >= 11, `expected at least 11 .uses-row entries, found ${rows.length}`);
    for (const [, rowHtml] of rows) {
      assert.match(
        rowHtml,
        /<a\b[^>]*class="[^"]*\buses-row__link\b[^"]*"[^>]*\bhref="[^"]+"[^>]*>/i,
        `every .uses-row should include a link: ${rowHtml}`
      );
    }

    const externalRowLinks = [
      ...html.matchAll(
        /<a\b[^>]*class="[^"]*\buses-row__link\b[^"]*"[^>]*\bhref="https?:\/\/[^"]+"[^>]*>[\s\S]*?<\/a>/gi
      ),
    ].map((m) => m[0]);
    assert.ok(
      externalRowLinks.length >= 6,
      `expected at least 6 external tool links on /uses/, found ${externalRowLinks.length}`
    );
    for (const anchor of externalRowLinks) {
      assert.match(
        anchor,
        /\btarget="_blank"/i,
        `external /uses/ link missing target="_blank": ${anchor}`
      );
      assert.match(
        anchor,
        /\brel="noopener noreferrer"/i,
        `external /uses/ link missing rel="noopener noreferrer": ${anchor}`
      );
    }
  });

  it("links to /uses/ from homepage #about alongside the primary résumé CTA and from full footer", () => {
    const home = readDist("index.html");
    const aboutMatch = home.match(/<section\b[^>]*id="about"[^>]*>([\s\S]*?)<\/section>/i);
    assert.ok(aboutMatch, "dist/index.html missing #about section");

    const aboutHtml = aboutMatch[1];
    assert.match(
      aboutHtml,
      /<a\b[^>]*class="[^"]*\bbtn--primary\b[^"]*"[^>]*href="\/resume\.pdf"[^>]*>/i,
      "#about should retain primary View résumé button"
    );
    assert.match(
      aboutHtml,
      /<a\b[^>]*href="\/uses\/"[^>]*>/i,
      "#about should include a secondary link to /uses/"
    );

    const footerMatch = home.match(/<footer\b[^>]*id="contact"[^>]*>([\s\S]*?)<\/footer>/i);
    assert.ok(footerMatch, "dist/index.html missing footer#contact");
    assert.match(
      footerMatch[1],
      /<a\b[^>]*href="\/uses\/"[^>]*>[\s\S]*?Uses[\s\S]*?<\/a>/i,
      "full footer on homepage should include Uses link"
    );
    assert.match(
      footerMatch[1],
      /<a\b[^>]*href="\/security\.txt"[^>]*>[\s\S]*?Security policy[\s\S]*?<\/a>/i,
      "full footer on homepage should retain Security policy link"
    );
  });

  it("cross-links /projects/linux-configs/ back to /uses/", () => {
    const linuxConfigs = readDist("projects/linux-configs/index.html");
    assert.match(
      linuxConfigs,
      /<a\b[^>]*href="\/uses\/"[^>]*>/i,
      "/projects/linux-configs/ should link back to /uses/"
    );
  });

  it("publishes /uses/ summary and URL in dist/llms.txt", () => {
    const llms = readDist("llms.txt");
    assert.match(llms, /https:\/\/manuja\.dev\/uses\//, "llms.txt missing /uses/ URL");
    assert.match(llms, /Operating Systems & Window Managers/);
    assert.match(llms, /Editor & Terminal/);
    assert.match(llms, /Self-Hosting & Security/);
    assert.match(llms, /Hardware/);
  });

  it("emits WebPage JSON-LD rather than projects CollectionPage on /uses/", () => {
    const html = readDist("uses/index.html");
    const ldMatch = html.match(
      /<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/i
    );
    assert.ok(ldMatch, "dist/uses/index.html missing JSON-LD script");
    const graph = JSON.parse(ldMatch[1]);
    const pageNode = graph["@graph"].find((node) => node.url === "https://manuja.dev/uses/");
    assert.ok(pageNode, "JSON-LD missing page node for https://manuja.dev/uses/");
    assert.equal(pageNode["@type"], "WebPage");
  });

  it("omits unfinished hardware placeholder notes while keeping hardware item names", () => {
    const html = readDist("uses/index.html");
    assert.match(html, /Primary Workstation/);
    assert.match(html, /Peripherals &amp; Display/);
    assert.doesNotMatch(html, /to be documented/i);
    assert.doesNotMatch(html, /to be added/i);
    assert.doesNotMatch(html, /exact hardware specifications/i);
    assert.doesNotMatch(html, /specific display and peripheral models/i);
  });

  it("renders ArrowRight on internal links, keeps ArrowUpRight on external links, and sets 44px touch targets for .uses-row__link", () => {
    const html = readDist("uses/index.html");

    const heroLinkMatch = html.match(
      /<a\b[^>]*class="[^"]*\buses-hero__crosslink\b[^"]*"[^>]*>[\s\S]*?<\/a>/i
    );
    assert.ok(heroLinkMatch, "dist/uses/index.html missing .uses-hero__crosslink");
    assert.match(
      heroLinkMatch[0],
      /\blucide-arrow-right\b/,
      ".uses-hero__crosslink should render lucide-arrow-right"
    );
    assert.doesNotMatch(
      heroLinkMatch[0],
      /\blucide-arrow-up-right\b/,
      ".uses-hero__crosslink should not render lucide-arrow-up-right"
    );

    const rowLinks = [
      ...html.matchAll(/<a\b[^>]*class="[^"]*\buses-row__link\b[^"]*"[^>]*>[\s\S]*?<\/a>/gi),
    ].map((m) => m[0]);
    assert.equal(rowLinks.length, 12, "expected 12 .uses-row__link anchors on /uses/");

    const internalLinks = rowLinks.filter((anchor) => /\bhref="\//i.test(anchor));
    const externalLinks = rowLinks.filter((anchor) => /\bhref="https?:\/\//i.test(anchor));
    assert.equal(internalLinks.length, 5, "expected 5 internal .uses-row__link anchors");
    assert.equal(externalLinks.length, 7, "expected 7 external .uses-row__link anchors");

    for (const anchor of internalLinks) {
      assert.match(
        anchor,
        /\blucide-arrow-right\b/,
        `internal .uses-row__link should render lucide-arrow-right: ${anchor}`
      );
      assert.doesNotMatch(
        anchor,
        /\blucide-arrow-up-right\b/,
        `internal .uses-row__link should not render lucide-arrow-up-right: ${anchor}`
      );
      assert.doesNotMatch(
        anchor,
        /\btarget="_blank"/i,
        `internal .uses-row__link should not open in new tab: ${anchor}`
      );
    }

    assert.ok(
      externalLinks.some((anchor) =>
        /\bhref="https:\/\/github\.com\/manuja-me\/Linux-Configs"/i.test(anchor)
      ),
      "expected external GitHub link to manuja-me/Linux-Configs"
    );
    for (const anchor of externalLinks) {
      assert.match(
        anchor,
        /\buses-row__link--external\b/,
        `external .uses-row__link should include .uses-row__link--external: ${anchor}`
      );
      assert.match(
        anchor,
        /\blucide-arrow-up-right\b/,
        `external .uses-row__link should render lucide-arrow-up-right: ${anchor}`
      );
      assert.doesNotMatch(
        anchor,
        /\blucide-arrow-right\b/,
        `external .uses-row__link should not render lucide-arrow-right: ${anchor}`
      );
      assert.match(anchor, /\btarget="_blank"/i);
      assert.match(anchor, /\brel="noopener noreferrer"/i);
      assert.match(anchor, /<span\b[^>]*\bclass="sr-only"[^>]*> \(opens in new tab\)<\/span>/i);
    }

    const css = collectPageCss("uses/index.html");
    const rowLinkRule = css.match(/\.uses-row__link(?:\[data-astro-cid-[^\]]+\])?\{([^}]*)\}/);
    assert.ok(rowLinkRule, "built CSS for /uses/ missing .uses-row__link rule");
    assert.match(
      rowLinkRule[1],
      /\bmin-height\s*:\s*44px\b/i,
      `.uses-row__link should set min-height: 44px (got: ${rowLinkRule[1]})`
    );
  });
});
