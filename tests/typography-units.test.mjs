import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = path.join(rootDir, "src");

function walkFiles(dir, extensions) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath, extensions));
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function extractAstroStyles(source) {
  const blocks = [];
  const re = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let match;
  while ((match = re.exec(source)) !== null) {
    blocks.push(match[1]);
  }
  return blocks;
}

function extractClampCalls(value) {
  const calls = [];
  const lower = value.toLowerCase();
  let index = 0;

  while (index < value.length) {
    const start = lower.indexOf("clamp(", index);
    if (start === -1) break;

    let depth = 0;
    let end = -1;
    for (let i = start + 5; i < value.length; i++) {
      if (value[i] === "(") depth += 1;
      else if (value[i] === ")") {
        depth -= 1;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }

    if (end === -1) break;
    calls.push(value.slice(start + 6, end));
    index = end + 1;
  }

  return calls;
}

function splitTopLevelCommas(expr) {
  const parts = [];
  let depth = 0;
  let current = "";
  for (const ch of expr) {
    if (ch === "(") depth += 1;
    else if (ch === ")") depth -= 1;

    if (ch === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  parts.push(current.trim());
  return parts;
}

function findFontSizeViolations(css, fileLabel) {
  const stripped = stripCssComments(css);
  const violations = [];
  const declRe = /(?:^|[;{\s])(font-size|--t-[a-z0-9-]+)\s*:\s*([^;{}]+)/gi;

  let match;
  while ((match = declRe.exec(stripped)) !== null) {
    const prop = match[1].trim();
    const value = match[2].trim();

    if (/(?:^|[\s,(+-])\d*\.?\d+px\b/i.test(value)) {
      violations.push(`${fileLabel}: ${prop}: ${value} (uses px unit)`);
      continue;
    }

    for (const clampArgs of extractClampCalls(value)) {
      const args = splitTopLevelCommas(clampArgs);
      if (args.length !== 3) continue;
      const preferred = args[1];
      const hasVw = /(?:^|[\s,(+-])\d*\.?\d+vw\b/i.test(preferred);
      const hasRelativeFontUnit = /(?:^|[\s,(+-])\d*\.?\d+r?em\b/i.test(preferred);
      if (hasVw && !hasRelativeFontUnit) {
        violations.push(
          `${fileLabel}: ${prop}: ${value} (clamp() preferred value "${preferred}" uses vw without rem or em)`
        );
      }
    }
  }

  return violations;
}

describe("Typography unit guardrail (src/)", () => {
  it("contains zero px or vw-only clamp() font-size declarations across src/**/*.astro and src/**/*.css", () => {
    const files = walkFiles(srcDir, [".astro", ".css"]);
    assert.ok(files.length > 0, "expected source .astro and .css files in src/");

    const violations = [];
    for (const file of files) {
      const rel = path.relative(rootDir, file);
      const raw = fs.readFileSync(file, "utf8");
      if (file.endsWith(".astro")) {
        for (const block of extractAstroStyles(raw)) {
          violations.push(...findFontSizeViolations(block, rel));
        }
      } else {
        violations.push(...findFontSizeViolations(raw, rel));
      }
    }

    assert.deepEqual(
      violations,
      [],
      `Found non-scalable typography declarations in src/:\n${violations.join("\n")}`
    );
  });

  it("rejects px font-size declarations and vw-only clamp() rules", () => {
    const badCss = `
      .a { font-size: 16px; }
      .b { font-size: 14.5px; }
      .c { font-size: clamp(1rem, 3vw, 2rem); }
      .d { font-size: clamp(1rem, calc(2.5vw), 2rem); }
      .e { font-size: clamp(16px, 1rem + 2vw, 24px); }
      :root { --t-bad: 18px; --t-bad-fluid: clamp(1.25rem, 4vw, 2.5rem); }
    `;
    const violations = findFontSizeViolations(badCss, "fixture.css");
    assert.equal(violations.length, 7, `Expected 7 violations, got:\n${violations.join("\n")}`);
  });

  it("accepts rem, em, token references, and rem-anchored clamp() rules while ignoring comments", () => {
    const goodCss = `
      /* font-size: 16px; font-size: clamp(1rem, 3vw, 2rem); */
      :root {
        --t-body: 1rem;
        --t-heading: clamp(1.5rem, 1vw + 1.25rem, 2.5rem);
      }
      .a { font-size: var(--t-body); }
      .b { font-size: 0.88em; }
      .c { font-size: inherit; }
      .d { font-size: clamp(1rem, calc(2vw + 0.75rem), 2rem); }
      .e { font-size: min(clamp(3.25rem, 0.5rem + 6.8vw, 6.25rem), calc(2rem + 9.5svh)); }
    `;
    const violations = findFontSizeViolations(goodCss, "fixture.css");
    assert.deepEqual(violations, []);
  });
});
