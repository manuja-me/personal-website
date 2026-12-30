import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { countWords, estimateReadingTime, resolveReadingTime } from "../src/lib/readingTime.ts";
import rehypeHeadingLinks from "../src/lib/rehypeHeadingLinks.mjs";
import { initCodeCopy } from "../src/scripts/code-copy.ts";
import { createClassList } from "./helpers/dom.mjs";
import { distDir, readDist, rootDir } from "./helpers/dist.mjs";

function makeFakeElement(tagName) {
  const attrs = new Map();
  const listeners = new Map();
  const children = [];
  const el = {
    tagName: tagName.toUpperCase(),
    className: "",
    textContent: "",
    parentNode: null,
    children,
    classList: createClassList(),
    setAttribute(name, value) {
      attrs.set(name, String(value));
    },
    getAttribute(name) {
      return attrs.has(name) ? attrs.get(name) : null;
    },
    appendChild(child) {
      if (child.parentNode && child.parentNode.children) {
        const idx = child.parentNode.children.indexOf(child);
        if (idx !== -1) child.parentNode.children.splice(idx, 1);
      }
      child.parentNode = el;
      children.push(child);
      return child;
    },
    insertBefore(newNode, refNode) {
      const idx = children.indexOf(refNode);
      newNode.parentNode = el;
      if (idx === -1) {
        children.push(newNode);
      } else {
        children.splice(idx, 0, newNode);
      }
      return newNode;
    },
    querySelector(selector) {
      const tag = selector.toUpperCase();
      for (const child of children) {
        if (child.tagName === tag) return child;
        const nested = child.querySelector?.(selector);
        if (nested) return nested;
      }
      return null;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    async trigger(type) {
      for (const fn of listeners.get(type) ?? []) {
        await fn();
      }
    },
  };
  return el;
}

describe("Reading time helpers", () => {
  it("computes reading time at 200 WPM rounded up with a 1 minute minimum", () => {
    assert.equal(countWords(""), 0);
    assert.equal(countWords("   \n\t  "), 0);
    assert.equal(estimateReadingTime(""), "1 min read");
    assert.equal(estimateReadingTime("hello world"), "1 min read");
    assert.equal(estimateReadingTime("word ".repeat(200)), "1 min read");
    assert.equal(estimateReadingTime("word ".repeat(201)), "2 min read");
    assert.equal(estimateReadingTime("word ".repeat(359)), "2 min read");
    assert.equal(estimateReadingTime("word ".repeat(465)), "3 min read");
    assert.equal(estimateReadingTime("word ".repeat(640)), "4 min read");
  });

  it("supports optional frontmatter readingTime overrides", () => {
    assert.equal(resolveReadingTime("word ".repeat(400), undefined), "2 min read");
    assert.equal(resolveReadingTime("word ".repeat(400), "  "), "2 min read");
    assert.equal(resolveReadingTime("word ".repeat(400), "5 min read"), "5 min read");
  });
});

describe("rehypeHeadingLinks plugin", () => {
  it("appends accessible fragment anchor links to h2-h4 headings with ids", () => {
    const tree = {
      type: "root",
      children: [
        {
          type: "element",
          tagName: "h2",
          properties: { id: "mapping-sysfs" },
          children: [{ type: "text", value: "Mapping sysfs" }],
        },
        {
          type: "element",
          tagName: "h3",
          properties: { id: "nested-code" },
          children: [
            { type: "text", value: "Using " },
            {
              type: "element",
              tagName: "code",
              properties: {},
              children: [{ type: "text", value: "hwmon" }],
            },
          ],
        },
        {
          type: "element",
          tagName: "h2",
          properties: {},
          children: [{ type: "text", value: "No ID heading" }],
        },
      ],
    };

    rehypeHeadingLinks()(tree);

    const [h2, h3, h2NoId] = tree.children;
    assert.equal(h2.children.length, 2);
    assert.equal(h2.children[1].tagName, "a");
    assert.equal(h2.children[1].properties.href, "#mapping-sysfs");
    assert.equal(h2.children[1].properties.ariaLabel, "Link to section: Mapping sysfs");
    assert.deepEqual(h2.children[1].properties.className, ["heading-anchor"]);

    assert.equal(h3.children.length, 3);
    assert.equal(h3.children[2].tagName, "a");
    assert.equal(h3.children[2].properties.href, "#nested-code");
    assert.equal(h3.children[2].properties.ariaLabel, "Link to section: Using hwmon");

    assert.equal(h2NoId.children.length, 1);
  });

  it("keeps .heading-anchor at full resting opacity with muted rest color and accent focus/hover colors", () => {
    const slugSource = fs.readFileSync(
      path.join(rootDir, "src", "pages", "writing", "[slug].astro"),
      "utf8"
    );

    const restMatch = slugSource.match(/\.prose\s+:global\(\.heading-anchor\)\s*\{([^}]*)\}/);
    assert.ok(restMatch, "Expected .prose :global(.heading-anchor) rule in [slug].astro");
    const restBlock = restMatch[1];
    assert.match(
      restBlock,
      /color:\s*var\(--muted\)\s*;/,
      "Expected resting .heading-anchor to use color: var(--muted)"
    );
    const opacityMatch = restBlock.match(/opacity:\s*([0-9.]+)\s*;/);
    if (opacityMatch) {
      assert.ok(
        Number(opacityMatch[1]) >= 1,
        `Expected resting .heading-anchor opacity >= 1, got ${opacityMatch[1]}`
      );
    }

    const focusMatch = slugSource.match(
      /\.prose\s+:global\(\.heading-anchor:focus-visible\)\s*\{([^}]*)\}/
    );
    assert.ok(
      focusMatch,
      "Expected .prose :global(.heading-anchor:focus-visible) rule in [slug].astro"
    );
    assert.match(
      focusMatch[1],
      /color:\s*var\(--accent\)\s*;/,
      "Expected :focus-visible .heading-anchor to use color: var(--accent)"
    );

    const hoverMatch = slugSource.match(
      /\.prose\s+:global\(\.heading-anchor:hover\)\s*\{([^}]*)\}/
    );
    assert.ok(hoverMatch, "Expected .prose :global(.heading-anchor:hover) rule in [slug].astro");
    assert.match(
      hoverMatch[1],
      /color:\s*var\(--accent\)\s*;/,
      "Expected :hover .heading-anchor to use color: var(--accent)"
    );
  });
});

describe("initCodeCopy progressive enhancement", () => {
  it("wraps <pre><code> blocks, copies raw code, toggles .copied, and updates aria-live", async (t) => {
    const copiedTexts = [];
    const origNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        clipboard: {
          writeText: async (text) => {
            copiedTexts.push(text);
          },
        },
      },
    });
    t.after(() => {
      if (origNavigator) {
        Object.defineProperty(globalThis, "navigator", origNavigator);
      } else {
        delete globalThis.navigator;
      }
    });

    const prose = makeFakeElement("div");
    const pre = makeFakeElement("pre");
    pre.setAttribute("data-language", "rust");
    const code = makeFakeElement("code");
    code.textContent = 'fn main() {\n    println!("hi");\n}';
    pre.appendChild(code);
    prose.appendChild(pre);

    const fakeDoc = {
      createElement: makeFakeElement,
      querySelectorAll: (sel) => (sel === ".prose pre" ? [pre] : []),
    };
    prose.ownerDocument = fakeDoc;

    const count = initCodeCopy({
      ownerDocument: fakeDoc,
      querySelectorAll: fakeDoc.querySelectorAll,
    });
    assert.equal(count, 1);
    assert.equal(
      initCodeCopy({ ownerDocument: fakeDoc, querySelectorAll: fakeDoc.querySelectorAll }),
      0,
      "initCodeCopy should be idempotent"
    );

    assert.equal(prose.children.length, 1);
    const wrapper = prose.children[0];
    assert.equal(wrapper.className, "code-block");
    assert.equal(wrapper.children.length, 2);

    const header = wrapper.children[0];
    assert.equal(header.className, "code-block__header");
    const [langEl, button, status] = header.children;
    assert.equal(langEl.textContent, "rust");
    assert.equal(button.getAttribute("type"), "button");
    assert.equal(button.getAttribute("aria-label"), "Copy rust code");
    assert.equal(status.getAttribute("role"), "status");
    assert.equal(status.getAttribute("aria-live"), "polite");

    await button.trigger("click");
    assert.deepEqual(copiedTexts, ['fn main() {\n    println!("hi");\n}']);
    assert.ok(button.classList.contains("copied"));
    assert.equal(button.children[0].textContent, "Copied");
    assert.equal(status.textContent, "Copied rust code to clipboard");
  });

  it("returns 0 without mutating DOM when navigator.clipboard is unavailable", (t) => {
    const origNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {},
    });
    t.after(() => {
      if (origNavigator) {
        Object.defineProperty(globalThis, "navigator", origNavigator);
      } else {
        delete globalThis.navigator;
      }
    });

    const count = initCodeCopy({
      querySelectorAll: () => {
        throw new Error("should not query DOM without clipboard");
      },
    });
    assert.equal(count, 0);
  });
});

describe("Writing article navigation, reading time, and code copy contract (dist/)", () => {
  const articles = [
    {
      slug: "reverse-engineering-asus-fan-curves-linux",
      expectedReadingTime: "4 min read",
      expectedHeadings: [
        "mapping-the-kernel-sysfs-surface",
        "enforcing-monotonic-curves-before-writing-to-firmware",
        "keeping-the-desktop-app-small-with-direct-c-ffi",
        "handling-privileges-cleanly",
      ],
      prevSlug: "reproducible-nixos-flakes-hardened-workstations",
      nextSlug: "auditing-tls-http-security-headers-rust",
    },
    {
      slug: "auditing-tls-http-security-headers-rust",
      expectedReadingTime: "3 min read",
      expectedHeadings: [
        "running-network-probes-concurrently-without-blocking-the-ui",
        "separating-raw-observations-from-severity-scoring",
        "guardrails-for-a-desktop-security-scanner",
      ],
      prevSlug: "reverse-engineering-asus-fan-curves-linux",
      nextSlug: "reproducible-nixos-flakes-hardened-workstations",
    },
    {
      slug: "reproducible-nixos-flakes-hardened-workstations",
      expectedReadingTime: "2 min read",
      expectedHeadings: [
        "structuring-a-multi-host-flake",
        "applying-practical-workstation-hardening-baselines",
        "safe-rollbacks-on-both-nixos-and-arch-linux",
      ],
      prevSlug: "auditing-tls-http-security-headers-rust",
      nextSlug: "reverse-engineering-asus-fan-curves-linux",
    },
  ];

  it("renders computed reading times on /writing/ and every /writing/<slug>/ page", () => {
    const indexHtml = readDist("writing/index.html");
    assert.match(indexHtml, /4 min read/, "writing index missing computed 4 min read");
    assert.match(indexHtml, /3 min read/, "writing index missing computed 3 min read");
    assert.doesNotMatch(
      indexHtml,
      /[678] min read/,
      "writing index still shows inflated reading time"
    );

    for (const article of articles) {
      const html = readDist(`writing/${article.slug}/index.html`);
      assert.match(
        html,
        new RegExp(`<span\\b[^>]*>${article.expectedReadingTime}</span>`),
        `dist/writing/${article.slug}/index.html missing computed ${article.expectedReadingTime}`
      );
    }
  });

  it("renders a build-time TOC, clickable h2 heading anchors, and bidirectional prev/next links on every article", () => {
    for (const article of articles) {
      const html = readDist(`writing/${article.slug}/index.html`);

      const tocMatch = html.match(
        /<nav\b[^>]*aria-label="Table of contents"[^>]*>([\s\S]*?)<\/nav>/i
      );
      assert.ok(
        tocMatch,
        `dist/writing/${article.slug}/index.html missing Table of contents <nav>`
      );
      const tocHtml = tocMatch[1];
      assert.match(tocHtml, /<details\b/i, `TOC on ${article.slug} missing native <details>`);
      assert.match(tocHtml, /<summary\b/i, `TOC on ${article.slug} missing native <summary>`);

      for (const headingId of article.expectedHeadings) {
        assert.match(
          tocHtml,
          new RegExp(`<a\\b[^>]*href="#${headingId}"[^>]*>`, "i"),
          `TOC on ${article.slug} missing link to #${headingId}`
        );
        assert.match(
          html,
          new RegExp(
            `<h2\\b[^>]*id="${headingId}"[^>]*>[\\s\\S]*?<a\\b[^>]*class="[^"]*heading-anchor[^"]*"[^>]*href="#${headingId}"[^>]*aria-label="Link to section:[^"]+"[^>]*>`,
            "i"
          ),
          `dist/writing/${article.slug}/index.html missing clickable heading anchor for #${headingId}`
        );
      }

      const navMatch = html.match(
        /<nav\b[^>]*class="[^"]*\barticle-nav\b[^"]*"[^>]*>([\s\S]*?)<\/nav>/i
      );
      assert.ok(navMatch, `dist/writing/${article.slug}/index.html missing .article-nav`);
      const navHtml = navMatch[1];
      assert.match(
        navHtml,
        new RegExp(`href="/writing/${article.prevSlug}/"[\\s\\S]*?Previous article`, "i"),
        `dist/writing/${article.slug}/index.html missing previous article link to ${article.prevSlug}`
      );
      assert.match(
        navHtml,
        new RegExp(`href="/writing/${article.nextSlug}/"[\\s\\S]*?Next article`, "i"),
        `dist/writing/${article.slug}/index.html missing next article link to ${article.nextSlug}`
      );
    }
  });

  it("scopes code-copy JS to article pages and never loads it on /", () => {
    const homeHtml = readDist("index.html");
    const homeScripts = [...homeHtml.matchAll(/<script\b[^>]*src="([^"]+)"[^>]*>/gi)].map(
      (m) => m[1]
    );
    for (const src of homeScripts) {
      const code = fs.readFileSync(path.join(distDir, src.replace(/^\//, "")), "utf8");
      assert.doesNotMatch(
        code,
        /code-block__copy/,
        `Homepage script ${src} unexpectedly includes article code-copy code`
      );
    }

    const articleHtml = readDist("writing/reverse-engineering-asus-fan-curves-linux/index.html");
    const articleScripts = [...articleHtml.matchAll(/<script\b[^>]*src="([^"]+)"[^>]*>/gi)].map(
      (m) => m[1]
    );
    assert.equal(articleScripts.length, 2, "Article page should load exactly 2 external scripts");
    const hasCodeCopy = articleScripts.some((src) => {
      const code = fs.readFileSync(path.join(distDir, src.replace(/^\//, "")), "utf8");
      if (code.includes("code-block__copy")) return true;
      const chunkMatch = code.match(/from\s*["']\.\/(code-copy\.[^"']+\.js)["']/);
      if (!chunkMatch) return false;
      const chunkCode = fs.readFileSync(path.join(distDir, "_astro", chunkMatch[1]), "utf8");
      return chunkCode.includes("code-block__copy");
    });
    assert.ok(hasCodeCopy, "Article page should load bundled code-copy script");
  });

  it("defines --control-border-inverse and uses it on .code-block__copy in built CSS", () => {
    const astroAssetsDir = path.join(distDir, "_astro");
    const allCss = fs
      .readdirSync(astroAssetsDir)
      .filter((name) => name.endsWith(".css"))
      .map((name) => fs.readFileSync(path.join(astroAssetsDir, name), "utf8"))
      .join("\n");

    assert.match(
      allCss,
      /--control-border-inverse\s*:\s*color-mix\(\s*in oklab\s*,\s*var\(\s*--p-inv-ink\s*\)\s+50%\s*,\s*var\(\s*--p-inv-bg\s*\)\s*\)/i,
      "built CSS must define --control-border-inverse from --p-inv-ink and --p-inv-bg"
    );
    assert.match(
      allCss,
      /\.code-block__copy\s*\{[^}]*border\s*:[^;]*var\(\s*--control-border-inverse\s*\)/i,
      ".code-block__copy must use var(--control-border-inverse) for its border"
    );
  });
});
