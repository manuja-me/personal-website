import { defineConfig } from "astro/config";
import { rehypeHeadingIds } from "@astrojs/markdown-remark";
import sitemap from "@astrojs/sitemap";
import rehypeHeadingLinks from "./src/lib/rehypeHeadingLinks.mjs";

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
  integrations: [sitemap({ filter: (page) => !page.includes("/404") })],
});
