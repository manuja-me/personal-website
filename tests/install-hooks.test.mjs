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

function createTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function initTempGitRepo(dir) {
  execFileSync("git", ["init", "-q"], { cwd: dir });
  fs.copyFileSync(lefthookConfigPath, path.join(dir, "lefthook.yml"));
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
