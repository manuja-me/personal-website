import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const scriptPath = path.join(rootDir, "scripts", "install-hooks.js");
const lefthookConfigPath = path.join(rootDir, "lefthook.yml");
const eslintConfigPath = path.join(rootDir, "eslint.config.mjs");
const prettierIgnorePath = path.join(rootDir, ".prettierignore");
const prettierConfigPath = path.join(rootDir, ".prettierrc");
const nodeModulesPath = path.join(rootDir, "node_modules");
const nodeBinPath = path.join(nodeModulesPath, ".bin");
const lefthookBinPath = path.join(
  nodeBinPath,
  process.platform === "win32" ? "lefthook.cmd" : "lefthook"
);

function createTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function initTempGitRepo(dir) {
  execFileSync("git", ["init", "-q"], { cwd: dir });
  fs.copyFileSync(lefthookConfigPath, path.join(dir, "lefthook.yml"));
}

function initPreCommitRepo(dir) {
  initTempGitRepo(dir);
  fs.copyFileSync(eslintConfigPath, path.join(dir, "eslint.config.mjs"));
  fs.copyFileSync(prettierIgnorePath, path.join(dir, ".prettierignore"));
  fs.copyFileSync(prettierConfigPath, path.join(dir, ".prettierrc"));
  fs.symlinkSync(nodeModulesPath, path.join(dir, "node_modules"), "junction");
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify(
      {
        name: "lefthook-test",
        type: "module",
        scripts: {
          check: 'node -e "process.exit(0)"',
        },
      },
      null,
      2
    ) + "\n",
    "utf8"
  );
}

function writeAndStage(dir, relativePath, content) {
  const fullPath = path.join(dir, relativePath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, "utf8");
  execFileSync("git", ["add", relativePath], { cwd: dir });
}

function runPreCommit(cwd) {
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: os.devNull,
    GIT_CONFIG_NOSYSTEM: "1",
    NO_COLOR: "1",
    PATH: `${nodeBinPath}${path.delimiter}${process.env.PATH ?? ""}`,
  };
  delete env.CI;
  delete env.LEFTHOOK;

  const args = ["run", "pre-commit", "--no-auto-install"];
  return process.platform === "win32"
    ? spawnSync("cmd.exe", ["/d", "/s", "/c", lefthookBinPath, ...args], {
        cwd,
        env,
        encoding: "utf8",
      })
    : spawnSync(lefthookBinPath, args, {
        cwd,
        env,
        encoding: "utf8",
      });
}

function runInstaller(cwd, envOverrides = {}) {
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: os.devNull,
    GIT_CONFIG_NOSYSTEM: "1",
  };
  delete env.CI;
  delete env.LEFTHOOK;
  Object.assign(env, envOverrides);

  return spawnSync(process.execPath, [scriptPath], {
    cwd,
    env,
    encoding: "utf8",
  });
}

describe("scripts/install-hooks.js", () => {
  it("skips hook installation when CI=true", (t) => {
    const tmpDir = createTempDir("install-hooks-ci-");
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
    initTempGitRepo(tmpDir);

    const result = runInstaller(tmpDir, { CI: "true" });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      fs.existsSync(path.join(tmpDir, ".git", "hooks", "pre-commit")),
      false,
      "pre-commit hook should not be installed when CI=true"
    );
  });

  it("skips hook installation in a non-Git directory", (t) => {
    const tmpDir = createTempDir("install-hooks-nongit-");
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

    const result = runInstaller(tmpDir);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.existsSync(path.join(tmpDir, ".git")), false);
  });

  it("installs .git/hooks/pre-commit in a clean temporary Git repo", (t) => {
    const tmpDir = createTempDir("install-hooks-git-");
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
    initTempGitRepo(tmpDir);

    const result = runInstaller(tmpDir);
    assert.equal(result.status, 0, result.stderr);

    const hookPath = path.join(tmpDir, ".git", "hooks", "pre-commit");
    assert.equal(fs.existsSync(hookPath), true, "pre-commit hook should be installed");
    const hookContent = fs.readFileSync(hookPath, "utf8");
    assert.match(hookContent, /lefthook/i, "pre-commit hook should invoke lefthook");
  });

  it("installs hooks when CI=true and LEFTHOOK=1", (t) => {
    const tmpDir = createTempDir("install-hooks-ci-override-");
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
    initTempGitRepo(tmpDir);

    const result = runInstaller(tmpDir, { CI: "true", LEFTHOOK: "1" });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      fs.existsSync(path.join(tmpDir, ".git", "hooks", "pre-commit")),
      true,
      "pre-commit hook should be installed when LEFTHOOK=1 overrides CI=true"
    );
  });

  it("propagates non-zero exit code when lefthook install fails", (t) => {
    const tmpDir = createTempDir("install-hooks-error-");
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
    initTempGitRepo(tmpDir);
    execFileSync("git", ["config", "core.hooksPath", "custom-hooks"], { cwd: tmpDir });

    const result = runInstaller(tmpDir);
    assert.notEqual(result.status, 0, "should propagate non-zero exit code on core.hooksPath");
  });
});

describe("lefthook pre-commit exclusions", () => {
  it("skips eslint, prettier, and astro-check when only public/ files and package-lock.json are staged", (t) => {
    const tmpDir = createTempDir("lefthook-exclude-ignored-");
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
    initPreCommitRepo(tmpDir);

    writeAndStage(tmpDir, "public/legacy.js", "var unused=1\n");
    writeAndStage(tmpDir, "public/nested/script.js", "var nested=2\n");
    writeAndStage(tmpDir, "package-lock.json", '{"name":"test","lockfileVersion":3}\n');

    const result = runPreCommit(tmpDir);
    const output = `${result.stdout}\n${result.stderr}`;
    assert.equal(result.status, 0, output);
    assert.match(output, /3 skipped/i, `expected all three commands to be skipped:\n${output}`);
    assert.match(
      output,
      /eslint\s+·\s+no matching files/i,
      `expected eslint to be skipped:\n${output}`
    );
    assert.match(
      output,
      /prettier\s+·\s+no matching files/i,
      `expected prettier to be skipped:\n${output}`
    );
    assert.match(
      output,
      /astro-check\s+·\s+no matching staged files/i,
      `expected astro-check to be skipped:\n${output}`
    );
  });

  it("runs eslint, prettier, and astro-check when a valid src/ file is staged", (t) => {
    const tmpDir = createTempDir("lefthook-check-src-");
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
    initPreCommitRepo(tmpDir);

    writeAndStage(tmpDir, "src/valid.js", 'export const greeting = "hello";\n');

    const result = runPreCommit(tmpDir);
    const output = `${result.stdout}\n${result.stderr}`;
    assert.equal(result.status, 0, output);
    assert.match(output, /3 passed/i, `expected all three commands to pass:\n${output}`);
    assert.match(output, /✓\s+eslint/i, `expected eslint to pass:\n${output}`);
    assert.match(output, /✓\s+prettier/i, `expected prettier to pass:\n${output}`);
    assert.match(output, /✓\s+astro-check/i, `expected astro-check to pass:\n${output}`);
  });

  it("skips public/ and package-lock.json while checking staged src/ files in a mixed commit", (t) => {
    const tmpDir = createTempDir("lefthook-mixed-");
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
    initPreCommitRepo(tmpDir);

    writeAndStage(tmpDir, "public/legacy.js", "var unused=1\n");
    writeAndStage(tmpDir, "public/nested/script.js", "var nested=2\n");
    writeAndStage(tmpDir, "package-lock.json", '{"name":"test","lockfileVersion":3}\n');
    writeAndStage(tmpDir, "src/valid.js", 'export const greeting = "hello";\n');

    const result = runPreCommit(tmpDir);
    const output = `${result.stdout}\n${result.stderr}`;
    assert.equal(result.status, 0, output);
    assert.match(output, /3 passed/i, `expected all three commands to pass:\n${output}`);
    assert.match(output, /✓\s+eslint/i, `expected eslint to pass on src/valid.js:\n${output}`);
    assert.match(output, /✓\s+prettier/i, `expected prettier to pass on src/valid.js:\n${output}`);
    assert.match(
      output,
      /✓\s+astro-check/i,
      `expected astro-check to pass on src/valid.js:\n${output}`
    );
  });

  it("fails when a staged src/ file violates lint or formatting rules", (t) => {
    const tmpDir = createTempDir("lefthook-invalid-src-");
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
    initPreCommitRepo(tmpDir);

    writeAndStage(tmpDir, "src/invalid.js", "const unused = 1\n");

    const result = runPreCommit(tmpDir);
    assert.notEqual(result.status, 0, "expected pre-commit to fail on invalid src/ file");
  });

  it("skips eslint and astro-check when only non-code files are staged", (t) => {
    const tmpDir = createTempDir("lefthook-non-code-");
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
    initPreCommitRepo(tmpDir);

    writeAndStage(tmpDir, "README.md", "# Test\n");

    const result = runPreCommit(tmpDir);
    const output = `${result.stdout}\n${result.stderr}`;
    assert.equal(result.status, 0, output);
    assert.match(output, /1 passed/i, `expected prettier to pass:\n${output}`);
    assert.match(output, /2 skipped/i, `expected eslint and astro-check to skip:\n${output}`);
    assert.match(output, /✓\s+prettier/i, `expected prettier to pass:\n${output}`);
    assert.match(
      output,
      /eslint\s+·\s+no matching files/i,
      `expected eslint to be skipped:\n${output}`
    );
    assert.match(
      output,
      /astro-check\s+·\s+no matching staged files/i,
      `expected astro-check to be skipped:\n${output}`
    );
  });
});
