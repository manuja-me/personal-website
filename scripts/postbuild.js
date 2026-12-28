import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const DIST_DIR = "dist";
const CHECKSUM_MANIFEST_REL = ".well-known/checksums.sha256";
const CSP_META_PLACEHOLDER = "__CSP_META_PLACEHOLDER__";
const CSP_HEADER_PLACEHOLDER = "__CSP_HEADER_PLACEHOLDER__";

const DEFAULT_CONTACT_FORM_ORIGIN = "https://formspree.io";

function resolveContactFormOrigin(endpoint = process.env.PUBLIC_CONTACT_FORM_ENDPOINT) {
  const trimmed = (endpoint ?? "").trim();
  if (!trimmed) return DEFAULT_CONTACT_FORM_ORIGIN;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:") {
      return parsed.origin;
    }
  } catch {
    // Fall back to default origin if env var is malformed
  }
  return DEFAULT_CONTACT_FORM_ORIGIN;
}

const CONTACT_FORM_ORIGIN = resolveContactFormOrigin();

// Single shared CSP policy definition used for both HTML <meta> tags and dist/_headers.
const CSP_BASE_DIRECTIVES = {
  "default-src": ["'self'"],
  "script-src-prefix": ["'self'"],
  "script-src-suffix": [
    "https://static.cloudflareinsights.com",
    "https://www.googletagmanager.com",
  ],
  "style-src": ["'self'", "'unsafe-inline'"],
  "font-src": ["'self'"],
  "img-src": ["'self'", "data:", "https:"],
  "connect-src": [
    "'self'",
    "https://cloudflareinsights.com",
    "https://*.google-analytics.com",
    "https://*.analytics.google.com",
    "https://*.googletagmanager.com",
    CONTACT_FORM_ORIGIN,
  ],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'", CONTACT_FORM_ORIGIN],
};

function buildCspPolicy({ scriptHashes = [], includeFrameAncestors = false }) {
  const directives = [
    `default-src ${CSP_BASE_DIRECTIVES["default-src"].join(" ")}`,
    `script-src ${[
      ...CSP_BASE_DIRECTIVES["script-src-prefix"],
      ...scriptHashes,
      ...CSP_BASE_DIRECTIVES["script-src-suffix"],
    ].join(" ")}`,
    `style-src ${CSP_BASE_DIRECTIVES["style-src"].join(" ")}`,
    `font-src ${CSP_BASE_DIRECTIVES["font-src"].join(" ")}`,
    `img-src ${CSP_BASE_DIRECTIVES["img-src"].join(" ")}`,
    `connect-src ${CSP_BASE_DIRECTIVES["connect-src"].join(" ")}`,
    `object-src ${CSP_BASE_DIRECTIVES["object-src"].join(" ")}`,
    `base-uri ${CSP_BASE_DIRECTIVES["base-uri"].join(" ")}`,
    `form-action ${CSP_BASE_DIRECTIVES["form-action"].join(" ")}`,
  ];

  if (includeFrameAncestors) {
    directives.push("frame-ancestors 'none'");
  }

  return `${directives.join("; ")};`;
}

function walkHtmlFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkHtmlFiles(fullPath));
    } else if (entry.name.endsWith(".html")) {
      files.push(fullPath);
    }
  }
  return files.sort();
}

function isExecutableScriptType(type) {
  if (!type) return true;
  const normalized = type.trim().toLowerCase();
  return (
    normalized === "module" ||
    /^(?:text|application)\/(?:x-)?(?:java|ecma)script\b/.test(normalized)
  );
}

function extractInlineScriptHashes(html) {
  const hashes = [];
  const seen = new Set();
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;

  while ((match = scriptRe.exec(html)) !== null) {
    const attrs = match[1];
    const content = match[2];

    if (/\bsrc\s*=/i.test(attrs)) continue;

    const typeMatch = attrs.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const type = typeMatch ? (typeMatch[1] ?? typeMatch[2] ?? typeMatch[3] ?? "") : "";
    if (!isExecutableScriptType(type)) continue;

    const hash = `'sha256-${createHash("sha256").update(content, "utf8").digest("base64")}'`;
    if (!seen.has(hash)) {
      seen.add(hash);
      hashes.push(hash);
    }
  }

  return hashes;
}

function updateMetaCsp(html, policy, filePath) {
  const metaRe = /(<meta\b[^>]*\bhttp-equiv=["']Content-Security-Policy["'][^>]*>)/i;
  if (!metaRe.test(html)) {
    throw new Error(`Missing Content-Security-Policy <meta> tag in ${filePath}`);
  }
  const placeholderAttrRe = new RegExp(`\\bcontent=["']${CSP_META_PLACEHOLDER}["']`, "i");
  return html.replace(metaRe, (tag) => {
    if (!placeholderAttrRe.test(tag)) {
      throw new Error(
        `Missing ${CSP_META_PLACEHOLDER} token in Content-Security-Policy <meta> tag in ${filePath}`
      );
    }
    return tag.replace(placeholderAttrRe, () => `content="${policy}"`);
  });
}

function syncCspHeaders() {
  const htmlFiles = walkHtmlFiles(DIST_DIR);
  const allHashes = new Set();

  for (const filePath of htmlFiles) {
    const html = readFileSync(filePath, "utf8");
    const pageHashes = extractInlineScriptHashes(html);
    for (const hash of pageHashes) {
      allHashes.add(hash);
    }

    const metaPolicy = buildCspPolicy({
      scriptHashes: pageHashes,
      includeFrameAncestors: false,
    });
    const updatedHtml = updateMetaCsp(html, metaPolicy, filePath);
    writeFileSync(filePath, updatedHtml, "utf8");
  }

  const headersPath = path.join(DIST_DIR, "_headers");
  const headersContent = readFileSync(headersPath, "utf8");
  const headerPolicy = buildCspPolicy({
    scriptHashes: [...allHashes],
    includeFrameAncestors: true,
  });
  const cspHeaderRe = new RegExp(
    `^([ \\t]*Content-Security-Policy:)[ \\t]*${CSP_HEADER_PLACEHOLDER}[ \\t]*$`,
    "m"
  );

  if (!cspHeaderRe.test(headersContent)) {
    throw new Error(
      `Missing Content-Security-Policy ${CSP_HEADER_PLACEHOLDER} token in ${headersPath}`
    );
  }

  const updatedHeaders = headersContent.replace(
    cspHeaderRe,
    (_, prefix) => `${prefix} ${headerPolicy}`
  );
  writeFileSync(headersPath, updatedHeaders, "utf8");
}

function walkAllFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkAllFiles(fullPath));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }
  return files;
}

function generateChecksumsManifest() {
  const manifestPath = path.join(DIST_DIR, CHECKSUM_MANIFEST_REL);
  mkdirSync(path.dirname(manifestPath), { recursive: true });

  const entries = walkAllFiles(DIST_DIR)
    .map((fullPath) => ({
      fullPath,
      relPath: path.relative(DIST_DIR, fullPath).split(path.sep).join("/"),
    }))
    .filter(({ relPath }) => relPath !== CHECKSUM_MANIFEST_REL)
    .sort((a, b) => (a.relPath < b.relPath ? -1 : a.relPath > b.relPath ? 1 : 0));

  const lines = entries.map(({ fullPath, relPath }) => {
    const digest = createHash("sha256").update(readFileSync(fullPath)).digest("hex");
    return `${digest}  ${relPath}`;
  });

  writeFileSync(manifestPath, `${lines.join("\n")}\n`, "utf8");
}

syncCspHeaders();
generateChecksumsManifest();
