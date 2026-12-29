import { defineConfig } from "astro/config";
import { rehypeHeadingIds } from "@astrojs/markdown-remark";
import sitemap from "@astrojs/sitemap";
import { PurgeCSS } from "purgecss";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import rehypeHeadingLinks from "./src/lib/rehypeHeadingLinks.mjs";

function extractHtml(content) {
  const cleaned = content
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");

  const tags = new Set();
  const classes = new Set();
  const ids = new Set();
  const attrNames = new Set();
  const attrValues = new Set();

  const tagRe = /<([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g;
  let tagMatch;
  while ((tagMatch = tagRe.exec(cleaned)) !== null) {
    tags.add(tagMatch[1].toLowerCase());
    const attrRe =
      /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let attrMatch;
    while ((attrMatch = attrRe.exec(tagMatch[2])) !== null) {
      const name = attrMatch[1].toLowerCase();
      const val = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? "";
      attrNames.add(name);
      if (name === "class") {
        for (const cls of val.split(/\s+/)) {
          if (cls) classes.add(cls);
        }
      } else if (name === "id") {
        if (val) ids.add(val);
      } else if (val) {
        attrValues.add(val);
      }
    }
  }

  return {
    tags: [...tags],
    classes: [...classes],
    ids: [...ids],
    attributes: { names: [...attrNames], values: [...attrValues] },
    undetermined: [],
  };
}

function extractScript(content) {
  const classes = new Set();
  const attrNames = new Set();
  const attrValues = new Set();

  for (const match of content.matchAll(
    /(?:classList\.(?:add|remove|toggle|contains)\(|className\s*=\s*)["']([^"']+)["']/g
  )) {
    for (const cls of match[1].split(/\s+/)) {
      if (cls) classes.add(cls);
    }
  }
  for (const match of content.matchAll(
    /(?:set|get|has|remove)Attribute\(\s*["']([a-zA-Z_:][a-zA-Z0-9_.:-]*)["'](?:\s*,\s*["']([^"']*)["'])?/g
  )) {
    attrNames.add(match[1].toLowerCase());
    if (match[2]) attrValues.add(match[2]);
  }

  return {
    tags: [],
    classes: [...classes],
    ids: [],
    attributes: { names: [...attrNames], values: [...attrValues] },
    undetermined: [],
  };
}

function purgeCssIntegration() {
  return {
    name: "purge-css",
    hooks: {
      "astro:build:done": async ({ dir }) => {
        const distDir = fileURLToPath(dir);
        const results = await new PurgeCSS().purge({
          content: [path.join(distDir, "**/*.html"), "src/scripts/**/*.ts"],
          css: [path.join(distDir, "_astro/*.css")],
          extractors: [
            { extractor: extractHtml, extensions: ["html"] },
            { extractor: extractScript, extensions: ["ts"] },
          ],
          safelist: {
            standard: [
              "m-reveal-ready",
              "is-open",
              "nav-locked",
              "is-revealed",
              "mo-wh",
              "mo-w",
              "is-on",
              "copied",
            ],
            greedy: [/^data-theme$/, /^data-state/, /^aria-invalid/],
          },
        });
        await Promise.all(
          results.filter((r) => r.file).map((r) => writeFile(r.file, r.css, "utf8"))
        );
      },
    },
  };
}

export default defineConfig({
  site: "https://manuja.dev",
  output: "static",
  devToolbar: { enabled: false },
  markdown: {
    rehypePlugins: [rehypeHeadingIds, rehypeHeadingLinks],
  },
  vite: {
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("src/scripts/code-copy")) {
              return "code-copy";
            }
          },
        },
      },
    },
  },
  integrations: [sitemap({ filter: (page) => !page.includes("/404") }), purgeCssIntegration()],
});
