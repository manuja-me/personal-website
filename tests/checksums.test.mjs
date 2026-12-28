import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(rootDir, "dist");
const manifestRelPath = ".well-known/checksums.sha256";
const manifestPath = path.join(distDir, manifestRelPath);

function walkAllFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkAllFiles(full));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

function compareCodePoints(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

describe("SHA-256 checksum manifest contract (dist/.well-known/checksums.sha256)", () => {
  it("exists, uses valid sorted SHA-256 entries, excludes itself, and matches every file in dist/", () => {
    assert.ok(fs.existsSync(manifestPath), `Missing checksum manifest at ${manifestPath}`);

    const raw = fs.readFileSync(manifestPath, "utf8");
    assert.ok(raw.length > 0, "Checksum manifest must not be empty");
    assert.ok(!raw.includes("\r"), "Checksum manifest must use LF line endings");
    assert.ok(raw.endsWith("\n"), "Checksum manifest must end with a trailing newline");

    const lines = raw.slice(0, -1).split("\n");
    const entries = [];
    const seenPaths = new Set();

    for (const [index, line] of lines.entries()) {
      const match = line.match(/^([a-f0-9]{64}) {2}(.+)$/);
      assert.ok(
        match,
        `Line ${index + 1} in ${manifestRelPath} does not match '<64-hex-sha256>  <path>': ${JSON.stringify(line)}`
      );

      const [, digest, relPath] = match;
      assert.ok(
        !relPath.includes("\\"),
        `Line ${index + 1} must use POSIX path separators: ${relPath}`
      );
      assert.ok(
        !relPath.startsWith("/") && !relPath.startsWith("./"),
        `Line ${index + 1} must use a clean relative path: ${relPath}`
      );
      assert.notEqual(relPath, manifestRelPath, "Checksum manifest must not include itself");
      assert.ok(!seenPaths.has(relPath), `Duplicate entry in checksum manifest: ${relPath}`);

      seenPaths.add(relPath);
      entries.push({ digest, relPath });
    }

    const listedPaths = entries.map((entry) => entry.relPath);
    const sortedListedPaths = [...listedPaths].sort(compareCodePoints);
    assert.deepEqual(
      listedPaths,
      sortedListedPaths,
      "Checksum manifest entries must be sorted deterministically by POSIX relative path"
    );

    const actualPaths = walkAllFiles(distDir)
      .map((fullPath) => path.relative(distDir, fullPath).split(path.sep).join("/"))
      .filter((relPath) => relPath !== manifestRelPath)
      .sort(compareCodePoints);

    assert.ok(actualPaths.length > 0, "Expected generated files in dist/");
    assert.deepEqual(
      listedPaths,
      actualPaths,
      "Checksum manifest file list must exactly match all generated files in dist/"
    );

    for (const { digest, relPath } of entries) {
      const filePath = path.join(distDir, relPath);
      const actualDigest = createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
      assert.equal(digest, actualDigest, `SHA-256 digest mismatch for dist/${relPath}`);
    }
  });
});
