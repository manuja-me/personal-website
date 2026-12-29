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
  const re = /<a\b[^>]*data-section="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const href = m[0].match(/\bhref="([^"]+)"/i)?.[1];
    const ariaCurrent = m[0].match(/\baria-current="([^"]+)"/i)?.[1];
    links.set(m[1], { href, ariaCurrent, label: m[2].replace(/<[^>]+>/g, "").trim() });
  }
  return links;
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
});
