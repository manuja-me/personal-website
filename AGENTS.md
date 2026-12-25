# Agent Guidelines

This repository is an Astro static portfolio site. Use Node.js 22 (22.12 or later).

## Local Verification

Run the same checks locally that GitHub Actions enforces in `.github/workflows/ci.yml` and `.github/workflows/deploy.yml`:

```sh
npm ci
npm run check
npm run build
npm test
```

### Verification Order

1. `npm ci` — installs dependencies from `package-lock.json`.
2. `npm run check` — runs `astro check` for Astro and TypeScript diagnostics.
3. `npm run build` — builds the static site into `dist/` and runs `scripts/postbuild.js`.
4. `npm test` — runs `node --test tests/*.test.mjs` across all test files in `tests/`.

> **Note:** Always run `npm run build` before `npm test`, because `tests/contract.test.mjs` validates built HTML and motion assets in `dist/`.
