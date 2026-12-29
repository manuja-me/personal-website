import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { categories, projects } from "../src/data/projects.ts";
import {
  getProjectNavigationState,
  resolveActiveCategory,
  resolveActiveFilters,
} from "../src/lib/projectNavigation.ts";

describe("resolveActiveCategory", () => {
  const origin = "https://manuja.dev";

  it("returns valid ?category= query parameter", () => {
    const result = resolveActiveCategory({
      search: "?category=linux",
      referrer: "",
      origin,
      storedCategory: null,
      categories,
    });
    assert.equal(result, "linux");
  });

  it("ignores invalid ?category= query even when sessionStorage has a valid category", () => {
    const result = resolveActiveCategory({
      search: "?category=invalid",
      referrer: "https://manuja.dev/projects/",
      origin,
      storedCategory: "linux",
      categories,
    });
    assert.equal(result, null);
  });

  it("falls back to sessionStorage when referrer is /projects/ on same origin", () => {
    const result = resolveActiveCategory({
      search: "",
      referrer: "https://manuja.dev/projects/",
      origin,
      storedCategory: "security",
      categories,
    });
    assert.equal(result, "security");
  });

  it("does not use sessionStorage when referrer is homepage or another origin", () => {
    assert.equal(
      resolveActiveCategory({
        search: "",
        referrer: "https://manuja.dev/",
        origin,
        storedCategory: "linux",
        categories,
      }),
      null
    );
    assert.equal(
      resolveActiveCategory({
        search: "",
        referrer: "https://example.com/projects/",
        origin,
        storedCategory: "linux",
        categories,
      }),
      null
    );
  });

  it("ignores invalid storedCategory values", () => {
    const result = resolveActiveCategory({
      search: "",
      referrer: "https://manuja.dev/projects/",
      origin,
      storedCategory: "nonexistent",
      categories,
    });
    assert.equal(result, null);
  });
});

describe("getProjectNavigationState", () => {
  it("scopes back, previous, and next links to the active category", () => {
    const state = getProjectNavigationState("g-helper-linux", "linux", projects, categories);
    assert.deepEqual(state, {
      activeCategory: "linux",
      backHref: "/projects/?category=linux",
      backLabel: "Back to Linux & systems",
      prev: {
        slug: "linux-configs",
        title: "Linux Hardening & Configs",
        href: "/projects/linux-configs/?category=linux",
      },
      next: {
        slug: "linux-configs",
        title: "Linux Hardening & Configs",
        href: "/projects/linux-configs/?category=linux",
      },
    });
  });

  it("traverses distinct previous and next items in a multi-project category", () => {
    const state = getProjectNavigationState("vpn-gate", "security", projects, categories);
    assert.deepEqual(state, {
      activeCategory: "security",
      backHref: "/projects/?category=security",
      backLabel: "Back to Security",
      prev: {
        slug: "vulnradar",
        title: "VulnRadar",
        href: "/projects/vulnradar/?category=security",
      },
      next: {
        slug: "heckzar",
        title: "Heckzar Web Inspector",
        href: "/projects/heckzar/?category=security",
      },
    });
  });

  it("uses full 13-project traversal and All projects back link when unfiltered", () => {
    const state = getProjectNavigationState("g-helper-linux", null, projects, categories);
    assert.deepEqual(state, {
      activeCategory: null,
      backHref: "/projects/",
      backLabel: "All projects",
      prev: {
        slug: "sinhala-explainer",
        title: "Sinhala Explainer AI Suite",
        href: "/projects/sinhala-explainer/",
      },
      next: {
        slug: "zenith",
        title: "Zenith Habit Tracker",
        href: "/projects/zenith/",
      },
    });
  });

  it("falls back to unfiltered navigation on invalid category or category mismatch", () => {
    const invalid = getProjectNavigationState("g-helper-linux", "invalid", projects, categories);
    assert.equal(invalid?.activeCategory, null);
    assert.equal(invalid?.backHref, "/projects/");
    assert.equal(invalid?.backLabel, "All projects");
    assert.equal(invalid?.next.href, "/projects/zenith/");

    const mismatch = getProjectNavigationState("zenith", "linux", projects, categories);
    assert.equal(mismatch?.activeCategory, null);
    assert.equal(mismatch?.backHref, "/projects/");
    assert.equal(mismatch?.backLabel, "All projects");
    assert.equal(mismatch?.prev.slug, "g-helper-linux");
    assert.equal(mismatch?.next.slug, "vulnradar");
  });

  it("scopes Back, Previous, and Next links to active ?q= and ?tech= filters and round-trips query params", () => {
    const rustTech = getProjectNavigationState(
      "vulnradar",
      { category: null, query: null, tech: "Rust" },
      projects,
      categories
    );
    assert.deepEqual(rustTech, {
      activeCategory: null,
      backHref: "/projects/?tech=Rust",
      backLabel: "Back to filtered projects",
      prev: {
        slug: "g-helper-linux",
        title: "G-Helper Linux",
        href: "/projects/g-helper-linux/?tech=Rust",
      },
      next: {
        slug: "vpn-gate",
        title: "VPN Gate Studio",
        href: "/projects/vpn-gate/?tech=Rust",
      },
    });

    const combined = getProjectNavigationState(
      "vulnradar",
      { category: "security", query: "Rust", tech: null },
      projects,
      categories
    );
    assert.deepEqual(combined, {
      activeCategory: "security",
      backHref: "/projects/?category=security&q=Rust",
      backLabel: "Back to filtered projects",
      prev: {
        slug: "vpn-gate",
        title: "VPN Gate Studio",
        href: "/projects/vpn-gate/?category=security&q=Rust",
      },
      next: {
        slug: "vpn-gate",
        title: "VPN Gate Studio",
        href: "/projects/vpn-gate/?category=security&q=Rust",
      },
    });
  });

  it("falls back to unfiltered navigation when ?q= or ?tech= yields zero matches or excludes current project", () => {
    const noMatch = getProjectNavigationState(
      "g-helper-linux",
      { category: null, query: "nonexistent-xyz", tech: null },
      projects,
      categories
    );
    assert.equal(noMatch?.backHref, "/projects/");
    assert.equal(noMatch?.backLabel, "All projects");
    assert.equal(noMatch?.prev.href, "/projects/sinhala-explainer/");
    assert.equal(noMatch?.next.href, "/projects/zenith/");

    const excluded = getProjectNavigationState(
      "zenith",
      { category: null, query: null, tech: "Rust" },
      projects,
      categories
    );
    assert.equal(excluded?.backHref, "/projects/");
    assert.equal(excluded?.backLabel, "All projects");
    assert.equal(excluded?.prev.slug, "g-helper-linux");
    assert.equal(excluded?.next.slug, "vulnradar");
  });
});

describe("resolveActiveFilters", () => {
  const origin = "https://manuja.dev";

  it("reads category, q, and tech from location.search without blending stored values", () => {
    assert.deepEqual(
      resolveActiveFilters({
        search: "?category=security&q=Rust",
        referrer: "https://manuja.dev/projects/",
        origin,
        storedFilter: { category: "web", query: null, tech: "Next.js" },
        categories,
      }),
      { category: "security", query: "Rust", tech: null }
    );

    assert.deepEqual(
      resolveActiveFilters({
        search: "?tech=Tailwind%20CSS",
        referrer: "",
        origin,
        storedFilter: { category: "linux", query: "fan", tech: null },
        categories,
      }),
      { category: null, query: null, tech: "Tailwind CSS" }
    );
  });

  it("restores stored filter state only when referrer is same-origin /projects/", () => {
    assert.deepEqual(
      resolveActiveFilters({
        search: "",
        referrer: "https://manuja.dev/projects/",
        origin,
        storedFilter: { category: "web", query: "Next.js", tech: null },
        categories,
      }),
      { category: "web", query: "Next.js", tech: null }
    );

    assert.deepEqual(
      resolveActiveFilters({
        search: "",
        referrer: "https://manuja.dev/",
        origin,
        storedFilter: { category: "web", query: "Next.js", tech: null },
        categories,
      }),
      { category: null, query: null, tech: null }
    );
  });
});
