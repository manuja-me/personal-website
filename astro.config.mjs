import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  site: 'https://manuja.dev',
  output: 'static',
  compressHTML: true,
  vite: {
    optimizeDeps: {
      include: ['number-flow'],
    },
  },
  integrations: [
    tailwind({
      applyBaseStyles: false,
    }),
    sitemap({
      filter: (page) => !page.includes('/404'),
      changefreq: 'weekly',
      priority: 0.9,
      lastmod: new Date(),
    }),
  ],
});

