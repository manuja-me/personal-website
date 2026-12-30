import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const distDir = path.join(rootDir, "dist");

export function readDist(rel) {
  return fs.readFileSync(path.join(distDir, rel), "utf8");
}

function matchesExt(name, ext) {
  if (!ext) return true;
  if (Array.isArray(ext)) {
    return ext.length === 0 || ext.some((suffix) => name.endsWith(suffix));
  }
  return name.endsWith(ext);
}

export function walkFiles(dir, ext = "") {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, ext));
    } else if (entry.isFile() && matchesExt(entry.name, ext)) {
      out.push(full);
    }
  }
  return out;
}

export function getNavLinks(html) {
  const links = new Map();
  const re = /<a\b[^>]*data-section="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const href = m[0].match(/\bhref="([^"]+)"/i)?.[1];
    const ariaCurrent = m[0].match(/\baria-current="([^"]+)"/i)?.[1];
    links.set(m[1], { href, ariaCurrent, label: m[2].replace(/<[^>]+>/g, "").trim() });
  }
  return links;
}
