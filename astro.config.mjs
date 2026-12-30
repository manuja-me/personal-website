import { readFileSync } from "node:fs";
import { defineConfig } from "astro/config";
import { rehypeHeadingIds } from "@astrojs/markdown-remark";
import sitemap from "@astrojs/sitemap";
import rehypeHeadingLinks from "./src/lib/rehypeHeadingLinks.mjs";

const INLINE_THEME_SUFFIX = "?inline-navbar-theme";

function inlineNavbarThemePlugin() {
  return {
    name: "inline-navbar-theme",
    apply: "build",
    enforce: "pre",
    async resolveId(source, importer, options) {
      if (!importer || !importer.includes("Navbar.astro")) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (!resolved || !resolved.id.replace(/\\/g, "/").endsWith("/src/lib/theme.ts")) {
        return null;
      }
      return `${resolved.id}${INLINE_THEME_SUFFIX}`;
    },
    load(id) {
      if (!id.endsWith(INLINE_THEME_SUFFIX)) return null;
      return readFileSync(id.slice(0, -INLINE_THEME_SUFFIX.length), "utf8");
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
    plugins: [inlineNavbarThemePlugin()],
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
  integrations: [sitemap({ filter: (page) => !page.includes("/404") })],
});
