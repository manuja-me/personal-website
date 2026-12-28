---
title: "Auditing TLS and HTTP Security Headers in Rust"
description: "Designing VulnRadar to check certificate chains, HSTS, and email authentication from a single desktop binary."
publishedAt: 2026-10-22
category: "security"
featured: true
draft: false
readingTime: "6 min read"
relatedProject: "vulnradar"
---

Routine web security reviews usually mean juggling four separate tools: `openssl s_client` for certificate chains, `curl -I` for response headers, `dig` for SPF and DMARC records, and a spreadsheet to track whether a fix actually landed after deployment.

I built **VulnRadar** to collapse those checks into a single native desktop binary powered by an asynchronous Rust backend, a Svelte interface inside Tauri, and a local SQLite database for historical comparisons.

## Running network probes concurrently without blocking the UI

When a user audits a domain, VulnRadar needs to inspect three independent layers: the TLS handshake, the HTTP response chain across redirects, and DNS TXT records for email authentication. Running them sequentially adds unnecessary latency, especially when a target redirects from HTTP to HTTPS across multiple hops.

In the Rust backend, each audit spawns bounded Tokio tasks that collect structured evidence independently and merge into a single typed report:

- **TLS inspection**: establishes a handshake to record negotiated protocol version, cipher suite, certificate validity window, SAN coverage, and chain completeness.
- **HTTP header analysis**: follows redirects up to a strict hop cap while inspecting `Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy`.
- **Email authentication**: resolves TXT records on the apex domain and `_dmarc.<domain>` to verify SPF syntax, enforcement qualifiers (`-all` vs `~all`), and DMARC policy posture (`p=reject`, `p=quarantine`, or `p=none`).

```rust
pub struct AuditSummary {
    pub host: String,
    pub tls_grade: Severity,
    pub missing_headers: Vec<String>,
    pub spf_present: bool,
    pub dmarc_policy: Option<String>,
}
```

## Separating raw observations from severity scoring

One lesson from early prototypes was to avoid hardcoding opinionated pass/fail strings inside the network collectors. Security guidance evolves—for example, `X-XSS-Protection` is now deprecated in favor of a strong Content Security Policy, and `HSTS` preloading requires `includeSubDomains` plus a minimum `max-age`.

By storing the raw observed values (exact header values, certificate expiry timestamps, and verbatim TXT records) in SQLite alongside the evaluated findings, VulnRadar can:

1. Re-score historical scans when rule definitions improve without re-hitting production servers.
2. Show clear diffs between two scan dates so teams can confirm a header or DNS change took effect.
3. Export a structured remediation prompt grounded in the exact observed configuration rather than generic boilerplate advice.

## Guardrails for a desktop security scanner

Even passive scanners need defensive limits when talking to arbitrary third-party hosts:

- **Strict timeouts** on DNS resolution, TCP connect, TLS handshake, and response body reads so tarpitted hosts cannot wedge worker tasks.
- **Redirect and header size caps** to avoid infinite redirect loops or oversized responses.
- **Local-only storage** in SQLite so audit histories for internal or pre-release domains never leave the operator's workstation.

Combining Rust's type safety and async concurrency with a lightweight Tauri shell keeps the binary portable across Linux, macOS, and Windows while making repeatable security hygiene fast enough to run before every release.
