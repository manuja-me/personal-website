# Agent Guidelines

This repository is an Astro static portfolio site. Use Node.js 22.22.3 or later (pinned in `.nvmrc`).

## Pre-Commit Hooks

This repository uses [Lefthook](https://github.com/evilmartians/lefthook), Astro Check, ESLint (`eslint-plugin-astro`), and Prettier (`prettier-plugin-astro`) to enforce code quality and formatting before commit and in CI.

The `pre-commit` hook runs `eslint` and `prettier` on staged files, and runs `npm run check` (Astro Check) whenever staged code or config files (`*.{ts,tsx,mts,cts,astro,js,mjs,cjs}`, `tsconfig.json`, or `astro.config.mjs`, excluding `public/**`) change. Non-code commits (such as pure Markdown or CSS edits) skip `npm run check`.

### Install Git Hooks

`npm ci` installs Lefthook hooks automatically in local Git checkouts (skipped when `CI` is set). To manually re-sync hooks after editing `lefthook.yml` or resetting `.git/hooks`:

```sh
npx lefthook install
```

### Run Pre-Commit Hooks

```sh
npx lefthook run pre-commit
```

To auto-format files locally:

```sh
npm run format
```

## Local Verification (CI Parity)

Run the same checks locally that GitHub Actions enforces in `.github/workflows/ci.yml`:

```sh
npm ci
npm run check
npm run lint
npm run format:check
npm run build
npm test
```

### Dependency Security Audit

When adding or updating npm dependencies, run a local audit to check for high and critical advisories:

```sh
npm audit --audit-level=high
```

`npm audit --audit-level=high` reports all known high or critical vulnerabilities across the full dependency tree in `package-lock.json`. This complements the pull-request-only `dependency-review` job in `.github/workflows/ci.yml`, which is diff-scoped and fails CI when a pull request introduces any new high or critical advisory while allowing unrelated changes to pass.

### Verification Order

1. `npm ci` — installs dependencies from `package-lock.json` and activates local Git hooks outside CI.
2. `npm run check` — runs `astro check --minimumFailingSeverity warning` for Astro and TypeScript diagnostics (fails on warnings).
3. `npm run lint` — runs `eslint --max-warnings 0 .` across JS, TS, and Astro files (fails on warnings).
4. `npm run format:check` — verifies Prettier formatting and LF line endings.
5. `npm run build` — builds the static site into `dist/` and runs `scripts/postbuild.js` (including generating `dist/.well-known/checksums.sha256`).
6. `npm test` — runs `node --test tests/*.test.mjs` across all test files in `tests/`, including verifying `dist/.well-known/checksums.sha256`.

To verify the generated SHA-256 checksum manifest directly with `sha256sum` after `npm run build`:

```sh
(cd dist && sha256sum -c .well-known/checksums.sha256)
```

> **Note:** Always run `npm run build` before `npm test`, because `tests/contract.test.mjs` and `tests/checksums.test.mjs` validate built HTML, motion assets, and the checksum manifest in `dist/`.
