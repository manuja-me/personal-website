import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { PurgeCSS } from 'purgecss';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

function purgeCssIntegration() {
  return {
    name: 'purge-css',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const distDir = fileURLToPath(dir);
        const results = await new PurgeCSS().purge({
          content: [
            path.join(distDir, '**/*.html'),
            'src/**/*.{astro,ts,tsx,js,mjs}',
            'public/assets/**/*.js',
          ],
          css: [path.join(distDir, '_astro/*.css')],
          safelist: {
            standard: [
              'm-enter',
              'm-enter-done',
              'm-reveal-ready',
              'mo-js',
              'mo-safe',
              'is-open',
              'nav-locked',
              'is-revealed',
              'is-entered',
              'is-entering',
              'is-still',
              'm-w',
              'm-w__in',
              'mo-wh',
              'mo-w',
              'mo-i',
              'is-on',
              'is-done',
              'copied',
              'm-menu-open',
              'is-expanded',
            ],
            greedy: [
              /data-theme/,
              /data-reveal/,
              /data-motion/,
              /data-enter/,
              /data-moment/,
              /data-type/,
              /data-radius/,
              /data-buttons/,
              /data-tone/,
              /aria-current/,
              /aria-pressed/,
              /aria-expanded/,
              /aria-hidden/,
            ],
          },
        });
        await Promise.all(
          results
            .filter(r => r.file)
            .map(r => writeFile(r.file, r.css, 'utf8')),
        );
      },
    },
  };
}

export default defineConfig({
  site: 'https://manuja.dev',
  output: 'static',
  devToolbar: { enabled: false },
  integrations: [
    sitemap({ filter: page => !page.includes('/404') }),
    purgeCssIntegration(),
  ],
});
