# AGENTS.md

## Local Checks and Pre-Commit Hooks

This repository uses [Lefthook](https://github.com/evilmartians/lefthook), Astro Check, ESLint (`eslint-plugin-astro`), and Prettier (`prettier-plugin-astro`) to enforce code quality and formatting before commit and in CI.

### Install Git Hooks

```bash
npm ci
npx lefthook install
```

### Run Pre-Commit Hooks

```bash
npx lefthook run pre-commit
```

### Lint, Format, Type-Check, and Build Commands (CI Parity)

Run these commands from the repository root before opening a pull request:

```bash
npm run check
npm run lint
npm run format:check
npm run build
```

To auto-format files locally:

```bash
npm run format
```
