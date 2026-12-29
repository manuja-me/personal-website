import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function verifyContactEndpointHtml(html) {
  const formMatch = html.match(/<form\b[^>]*\bid=["']contact-form["'][^>]*>/i);
  if (!formMatch) {
    return {
      ok: false,
      endpoint: "",
      reason: 'Missing <form id="contact-form"> in built HTML.',
    };
  }

  const endpointMatch = formMatch[0].match(/\bdata-endpoint=["']([^"']+)["']/i);
  const endpoint = endpointMatch ? endpointMatch[1].trim() : "";
  if (!endpoint) {
    return {
      ok: false,
      endpoint: "",
      reason: 'Missing data-endpoint attribute on <form id="contact-form">.',
    };
  }

  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== "https:") {
      return {
        ok: false,
        endpoint,
        reason: `Contact form data-endpoint must use HTTPS, received: ${endpoint}`,
      };
    }
  } catch {
    return {
      ok: false,
      endpoint,
      reason: `Contact form data-endpoint is not a valid URL: ${endpoint}`,
    };
  }

  return { ok: true, endpoint, reason: "" };
}

export function verifyDistContactEndpoint(distDir = "dist") {
  const indexPath = path.join(distDir, "index.html");
  const html = readFileSync(indexPath, "utf8");
  return verifyContactEndpointHtml(html);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const result = verifyDistContactEndpoint();
  if (!result.ok) {
    console.error(
      `Production contact form check failed: ${result.reason} Configure PUBLIC_CONTACT_FORM_ENDPOINT in GitHub Actions repository variables or secrets.`
    );
    process.exit(1);
  }
  console.log(`Verified production contact form endpoint: ${new URL(result.endpoint).origin}`);
}
