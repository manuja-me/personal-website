import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PROJECT_CATEGORY_STORAGE_KEY,
  PROJECT_QUERY_STORAGE_KEY,
  PROJECT_TECH_STORAGE_KEY,
  applyProjectFilter,
  readProjectFilters,
  readSelectedCategory,
  saveProjectFilters,
  saveSelectedCategory,
} from "../src/lib/projectFilter.ts";

function makeControl(filter) {
  const attrs = new Map();
  return {
    dataset: { filter },
    setAttribute(name, value) {
      attrs.set(name, value);
    },
    getAttribute(name) {
      return attrs.get(name);
    },
  };
}

function makeRow(category, { withAnimate = true } = {}) {
  const calls = [];
  const row = {
    dataset: { category },
    hidden: false,
    calls,
  };
  if (withAnimate) {
    row.animate = (keyframes, options) => {
      const handle = {
        cancelled: false,
        cancel() {
          this.cancelled = true;
        },
      };
      calls.push({ keyframes, options, handle });
      return handle;
    };
  }
  return row;
}

test("filters rows, updates aria-pressed, singular/plural status, falls back to first control", () => {
  const controls = [makeControl("all"), makeControl("linux"), makeControl("web")];
  const rows = [makeRow("linux"), makeRow("web"), makeRow("web")];
  const status = { textContent: "" };

  const res1 = applyProjectFilter({
    category: "linux",
    controls,
    rows,
    status,
    animate: false,
    reduced: false,
  });
  assert.deepEqual(res1, { selectedKey: "linux", visibleCount: 1, animatedCount: 0 });
  assert.deepEqual(
    controls.map((c) => c.getAttribute("aria-pressed")),
    ["false", "true", "false"]
  );
  assert.deepEqual(
    rows.map((r) => r.hidden),
    [false, true, true]
  );
  assert.equal(status.textContent, "1 project");

  const res2 = applyProjectFilter({
    category: "unknown",
    controls,
    rows,
    status,
    animate: false,
    reduced: false,
  });
  assert.deepEqual(res2, { selectedKey: "all", visibleCount: 3, animatedCount: 0 });
  assert.deepEqual(
    controls.map((c) => c.getAttribute("aria-pressed")),
    ["true", "false", "false"]
  );
  assert.deepEqual(
    rows.map((r) => r.hidden),
    [false, false, false]
  );
  assert.equal(status.textContent, "3 projects");

  const res3 = applyProjectFilter({
    category: null,
    controls: [],
    rows,
    status,
    animate: false,
    reduced: false,
  });
  assert.equal(res3.selectedKey, "all");
  assert.equal(res3.visibleCount, 3);
});

test("animates visible rows with capped stagger only when animate && !reduced", () => {
  const controls = [makeControl("all")];
  const rows = Array.from({ length: 8 }, (_, i) => makeRow("web", { withAnimate: i !== 7 }));
  const status = { textContent: "" };
  const activeAnimations = new Map();

  const off = applyProjectFilter({
    category: "all",
    controls,
    rows,
    status,
    animate: true,
    reduced: true,
    activeAnimations,
  });
  assert.equal(off.animatedCount, 0);
  assert.equal(activeAnimations.size, 0);
  assert.ok(rows.every((r) => r.calls.length === 0));

  const on = applyProjectFilter({
    category: "all",
    controls,
    rows,
    status,
    animate: true,
    reduced: false,
    staggerMs: 40,
    maxStagger: 6,
    activeAnimations,
  });
  assert.deepEqual(on, { selectedKey: "all", visibleCount: 8, animatedCount: 7 });
  assert.equal(activeAnimations.size, 7);

  assert.deepEqual(rows[0].calls[0].keyframes, [
    { opacity: 0, transform: "translateY(10px)" },
    { opacity: 1, transform: "none" },
  ]);
  assert.deepEqual(rows[0].calls[0].options, {
    duration: 240,
    delay: 0,
    easing: "cubic-bezier(.22, 1, .36, 1)",
    fill: "backwards",
  });
  assert.equal(rows[5].calls[0].options.delay, 200);
  assert.equal(rows[6].calls[0].options.delay, 240);
});

test("cancels in-flight animations on rapid re-filter and clears hidden/reduced entries", () => {
  const controls = [makeControl("all"), makeControl("linux"), makeControl("web")];
  const rows = [makeRow("linux"), makeRow("web"), makeRow("linux")];
  const status = { textContent: "" };
  const activeAnimations = new Map();

  applyProjectFilter({
    category: "all",
    controls,
    rows,
    status,
    animate: true,
    reduced: false,
    activeAnimations,
  });
  const firstHandles = rows.map((r) => activeAnimations.get(r));
  assert.equal(activeAnimations.size, 3);

  const res = applyProjectFilter({
    category: "linux",
    controls,
    rows,
    status,
    animate: true,
    reduced: false,
    activeAnimations,
  });
  assert.deepEqual(res, { selectedKey: "linux", visibleCount: 2, animatedCount: 2 });
  assert.ok(firstHandles.every((h) => h.cancelled === true));
  assert.equal(activeAnimations.size, 2);
  assert.equal(activeAnimations.has(rows[1]), false);
  assert.notEqual(activeAnimations.get(rows[0]), firstHandles[0]);
  assert.equal(rows[0].calls[1].options.delay, 0);
  assert.equal(rows[2].calls[1].options.delay, 40);

  const secondHandles = [activeAnimations.get(rows[0]), activeAnimations.get(rows[2])];
  applyProjectFilter({
    category: "linux",
    controls,
    rows,
    status,
    animate: false,
    reduced: false,
    activeAnimations,
  });
  assert.ok(secondHandles.every((h) => h.cancelled === true));
  assert.equal(activeAnimations.size, 0);
});

test("removes completed handles from activeAnimations when finished resolves", async () => {
  const controls = [makeControl("all")];
  const resolvers = [];
  const rows = [makeRow("linux", { withAnimate: false }), makeRow("web", { withAnimate: false })];
  for (const row of rows) {
    row.animate = () => {
      let resolveFinished;
      const finished = new Promise((resolve) => {
        resolveFinished = resolve;
      });
      resolvers.push(resolveFinished);
      return {
        cancel() {},
        finished,
      };
    };
  }
  const status = { textContent: "" };
  const activeAnimations = new Map();

  applyProjectFilter({
    category: "all",
    controls,
    rows,
    status,
    animate: true,
    reduced: false,
    activeAnimations,
  });
  assert.equal(activeAnimations.size, 2);

  resolvers[0]();
  await Promise.resolve();
  assert.equal(activeAnimations.has(rows[0]), false);
  assert.equal(activeAnimations.has(rows[1]), true);

  resolvers[1]();
  await Promise.resolve();
  assert.equal(activeAnimations.size, 0);
});

test("keeps newer handle when rapid re-filtering cancels an earlier animation", async () => {
  const controls = [makeControl("all"), makeControl("linux")];
  const row = makeRow("linux", { withAnimate: false });
  const deferreds = [];
  row.animate = () => {
    let resolveFinished;
    let rejectFinished;
    const finished = new Promise((resolve, reject) => {
      resolveFinished = resolve;
      rejectFinished = reject;
    });
    const handle = {
      cancelled: false,
      cancel() {
        this.cancelled = true;
        rejectFinished(new Error("AbortError"));
      },
      finished,
    };
    deferreds.push({ handle, resolveFinished, rejectFinished });
    return handle;
  };
  const status = { textContent: "" };
  const activeAnimations = new Map();

  applyProjectFilter({
    category: "all",
    controls,
    rows: [row],
    status,
    animate: true,
    reduced: false,
    activeAnimations,
  });
  const firstHandle = activeAnimations.get(row);

  applyProjectFilter({
    category: "linux",
    controls,
    rows: [row],
    status,
    animate: true,
    reduced: false,
    activeAnimations,
  });
  const secondHandle = activeAnimations.get(row);

  assert.equal(firstHandle.cancelled, true);
  assert.notEqual(secondHandle, firstHandle);

  // Flush microtasks so the canceled first animation's rejection handler runs
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(activeAnimations.get(row), secondHandle);
  assert.equal(activeAnimations.size, 1);

  deferreds[1].resolveFinished();
  await Promise.resolve();
  assert.equal(activeAnimations.size, 0);
});

function makeRichRow(category, { search = "", stack = "", withAnimate = true } = {}) {
  const row = makeRow(category, { withAnimate });
  row.dataset.search = search;
  row.dataset.stack = stack;
  return row;
}

test("filters rows by keyword query, tech stack, and combined category + query", () => {
  const controls = [
    makeControl("all"),
    makeControl("linux"),
    makeControl("web"),
    makeControl("security"),
    makeControl("ai"),
  ];
  const rows = [
    makeRichRow("linux", {
      search: "g-helper linux native utility asus rust gtk4",
      stack: "rust|gtk4|libadwaita|cairo",
    }),
    makeRichRow("security", {
      search: "vulnradar desktop web security headers rust tauri svelte sqlite",
      stack: "rust|tauri|svelte|tailwind css|sqlite",
    }),
    makeRichRow("ai", {
      search: "synapse mcq studio pdf flashcards rust tauri react",
      stack: "rust|tauri|react|tailwind css",
    }),
    makeRichRow("web", {
      search: "kumana guest booking next.js react prisma postgresql",
      stack: "next.js|react|prisma|postgresql|tailwind css",
    }),
    makeRichRow("security", {
      search: "heckzar web inspector browser extension javascript manifest v3",
      stack: "javascript|manifest v3|web apis",
    }),
  ];
  const status = { textContent: "" };
  const emptyState = { hidden: true };

  // Case-insensitive keyword query
  const rustRes = applyProjectFilter({
    category: null,
    query: "Rust",
    controls,
    rows,
    status,
    emptyState,
  });
  assert.deepEqual(rustRes, { selectedKey: "all", visibleCount: 3, animatedCount: 0 });
  assert.deepEqual(
    rows.map((r) => r.hidden),
    [false, false, false, true, true]
  );
  assert.equal(status.textContent, "3 projects");
  assert.equal(emptyState.hidden, true);

  // Combined category + keyword query (Security + Tauri -> VulnRadar only)
  const securityTauri = applyProjectFilter({
    category: "security",
    query: "Tauri",
    controls,
    rows,
    status,
    emptyState,
  });
  assert.deepEqual(securityTauri, { selectedKey: "security", visibleCount: 1, animatedCount: 0 });
  assert.deepEqual(
    rows.map((r) => r.hidden),
    [true, false, true, true, true]
  );
  assert.equal(status.textContent, "1 project");
  assert.equal(emptyState.hidden, true);

  // Exact ?tech= matching (case-insensitive, does not partial-match Java -> JavaScript)
  const nextRes = applyProjectFilter({
    category: "all",
    tech: "Next.js",
    controls,
    rows,
    status,
    emptyState,
  });
  assert.deepEqual(nextRes, { selectedKey: "all", visibleCount: 1, animatedCount: 0 });
  assert.deepEqual(
    rows.map((r) => r.hidden),
    [true, true, true, false, true]
  );
  assert.equal(status.textContent, "1 project");

  const javaFalsePositive = applyProjectFilter({
    category: "all",
    tech: "Java",
    controls,
    rows,
    status,
    emptyState,
  });
  assert.equal(javaFalsePositive.visibleCount, 0);
  assert.equal(status.textContent, "0 projects");
  assert.equal(emptyState.hidden, false);
});

test("toggles empty state and respects reduced motion with active search filters", () => {
  const controls = [makeControl("all"), makeControl("web")];
  const rows = [
    makeRichRow("web", { search: "zenith habit tracker next.js", stack: "next.js|react" }),
    makeRichRow("web", { search: "personal portfolio astro", stack: "astro|typescript" }),
  ];
  const status = { textContent: "" };
  const emptyState = { hidden: true };
  const activeAnimations = new Map();

  // Animate all visible rows first
  applyProjectFilter({
    category: "all",
    query: null,
    controls,
    rows,
    status,
    emptyState,
    animate: true,
    reduced: false,
    activeAnimations,
  });
  assert.equal(activeAnimations.size, 2);
  const initialHandles = rows.map((r) => activeAnimations.get(r));

  // Non-matching query cancels in-flight animations and shows empty state
  const emptyRes = applyProjectFilter({
    category: "all",
    query: "nonexistent-framework",
    controls,
    rows,
    status,
    emptyState,
    animate: true,
    reduced: false,
    activeAnimations,
  });
  assert.deepEqual(emptyRes, { selectedKey: "all", visibleCount: 0, animatedCount: 0 });
  assert.ok(initialHandles.every((h) => h.cancelled === true));
  assert.equal(activeAnimations.size, 0);
  assert.equal(status.textContent, "0 projects");
  assert.equal(emptyState.hidden, false);

  // Reduced motion skips row animations when matching rows return
  const reducedRes = applyProjectFilter({
    category: "all",
    query: "astro",
    controls,
    rows,
    status,
    emptyState,
    animate: true,
    reduced: true,
    activeAnimations,
  });
  assert.deepEqual(reducedRes, { selectedKey: "all", visibleCount: 1, animatedCount: 0 });
  assert.equal(activeAnimations.size, 0);
  assert.equal(emptyState.hidden, true);
  assert.equal(status.textContent, "1 project");
});

test("appends ?category=<key> to project links when filtered and strips it on all", () => {
  const controls = [makeControl("all"), makeControl("linux"), makeControl("web")];
  const makeLinkRow = (category, initialHref) => {
    let href = initialHref;
    const link = {
      getAttribute(name) {
        return name === "href" ? href : null;
      },
      setAttribute(name, value) {
        if (name === "href") href = value;
      },
    };
    return {
      ...makeRow(category, { withAnimate: false }),
      link,
      querySelector(selector) {
        return selector === "a.project-link" ? link : null;
      },
    };
  };

  const rows = [
    makeLinkRow("linux", "/projects/g-helper-linux/"),
    makeLinkRow("web", "/projects/zenith/"),
  ];
  const status = { textContent: "" };

  applyProjectFilter({ category: "linux", controls, rows, status });
  assert.equal(rows[0].link.getAttribute("href"), "/projects/g-helper-linux/?category=linux");
  assert.equal(rows[1].link.getAttribute("href"), "/projects/zenith/?category=linux");

  applyProjectFilter({ category: "web", controls, rows, status });
  assert.equal(rows[0].link.getAttribute("href"), "/projects/g-helper-linux/?category=web");
  assert.equal(rows[1].link.getAttribute("href"), "/projects/zenith/?category=web");

  applyProjectFilter({ category: "all", controls, rows, status });
  assert.equal(rows[0].link.getAttribute("href"), "/projects/g-helper-linux/");
  assert.equal(rows[1].link.getAttribute("href"), "/projects/zenith/");

  applyProjectFilter({ category: "invalid", controls, rows, status });
  assert.equal(rows[0].link.getAttribute("href"), "/projects/g-helper-linux/");
  assert.equal(rows[1].link.getAttribute("href"), "/projects/zenith/");
});

test("saves, clears, and reads selected category safely even when storage throws", () => {
  const map = new Map();
  const storage = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };

  saveSelectedCategory("linux", storage);
  assert.equal(map.get(PROJECT_CATEGORY_STORAGE_KEY), "linux");
  assert.equal(readSelectedCategory(storage), "linux");

  saveSelectedCategory("all", storage);
  assert.equal(map.has(PROJECT_CATEGORY_STORAGE_KEY), false);
  assert.equal(readSelectedCategory(storage), null);

  const throwingStorage = {
    getItem() {
      throw new Error("SecurityError");
    },
    setItem() {
      throw new Error("SecurityError");
    },
    removeItem() {
      throw new Error("SecurityError");
    },
  };
  assert.doesNotThrow(() => saveSelectedCategory("linux", throwingStorage));
  assert.doesNotThrow(() => saveSelectedCategory("all", throwingStorage));
  assert.equal(readSelectedCategory(throwingStorage), null);
});

test("updates live .filter-count badges, disables non-selected empty pills, and keeps selected zero-count pill interactive", () => {
  const makeCountControl = (filter) => {
    const countEl = { textContent: "0" };
    return {
      ...makeControl(filter),
      disabled: false,
      countEl,
      querySelector(selector) {
        return selector === ".filter-count" ? countEl : null;
      },
    };
  };

  const controls = [
    makeCountControl("all"),
    makeCountControl("linux"),
    makeCountControl("web"),
    makeCountControl("security"),
    makeCountControl("ai"),
  ];
  const rows = [
    makeRichRow("linux", { search: "g-helper linux rust gtk4", stack: "rust|gtk4" }),
    makeRichRow("web", { search: "zenith habit tracker next.js", stack: "next.js|react" }),
    makeRichRow("security", { search: "vulnradar rust tauri", stack: "rust|tauri" }),
    makeRichRow("security", { search: "vpn gate studio rust openvpn", stack: "rust|openvpn" }),
    makeRichRow("ai", { search: "synapse mcq studio rust tauri", stack: "rust|tauri" }),
    makeRichRow("ai", { search: "apex coding agent rust ratatui", stack: "rust|ratatui" }),
  ];
  const status = { textContent: "" };
  const emptyState = { hidden: true };

  // Active q=Rust updates counts and disables non-selected Web apps (0)
  applyProjectFilter({
    category: "all",
    query: "Rust",
    controls,
    rows,
    status,
    emptyState,
  });
  assert.deepEqual(
    controls.map((c) => c.countEl.textContent),
    ["5", "1", "0", "2", "2"]
  );
  assert.deepEqual(
    controls.map((c) => c.disabled),
    [false, false, true, false, false]
  );
  assert.equal(status.textContent, "5 projects");

  // Selected category pill stays interactive even when search reduces its count to 0
  applyProjectFilter({
    category: "web",
    query: "Rust",
    controls,
    rows,
    status,
    emptyState,
  });
  assert.deepEqual(
    controls.map((c) => c.countEl.textContent),
    ["5", "1", "0", "2", "2"]
  );
  assert.deepEqual(
    controls.map((c) => c.disabled),
    [false, false, false, false, false]
  );
  assert.equal(controls[2].getAttribute("aria-pressed"), "true");
  assert.equal(emptyState.hidden, false);

  // Clearing search restores full counts and re-enables Web apps
  applyProjectFilter({
    category: "all",
    query: null,
    controls,
    rows,
    status,
    emptyState,
  });
  assert.deepEqual(
    controls.map((c) => c.countEl.textContent),
    ["6", "1", "1", "2", "2"]
  );
  assert.deepEqual(
    controls.map((c) => c.disabled),
    [false, false, false, false, false]
  );
  assert.equal(status.textContent, "6 projects");
});

test("propagates active category, q, and tech params on project links and strips cleared params", () => {
  const controls = [makeControl("all"), makeControl("linux"), makeControl("security")];
  const makeLinkRow = (category, initialHref, search, stack) => {
    let href = initialHref;
    const link = {
      getAttribute(name) {
        return name === "href" ? href : null;
      },
      setAttribute(name, value) {
        if (name === "href") href = value;
      },
    };
    return {
      ...makeRichRow(category, { search, stack, withAnimate: false }),
      link,
      querySelector(selector) {
        return selector === "a.project-link" ? link : null;
      },
    };
  };

  const rows = [
    makeLinkRow("linux", "/projects/g-helper-linux/", "g-helper rust", "rust|gtk4"),
    makeLinkRow("security", "/projects/vulnradar/", "vulnradar rust", "rust|tauri"),
  ];
  const status = { textContent: "" };

  applyProjectFilter({ category: "all", query: "Rust", controls, rows, status });
  assert.equal(rows[0].link.getAttribute("href"), "/projects/g-helper-linux/?q=Rust");
  assert.equal(rows[1].link.getAttribute("href"), "/projects/vulnradar/?q=Rust");

  applyProjectFilter({
    category: "security",
    query: "Rust",
    tech: "Tauri",
    controls,
    rows,
    status,
  });
  assert.equal(
    rows[1].link.getAttribute("href"),
    "/projects/vulnradar/?category=security&q=Rust&tech=Tauri"
  );

  applyProjectFilter({ category: "all", query: null, tech: null, controls, rows, status });
  assert.equal(rows[0].link.getAttribute("href"), "/projects/g-helper-linux/");
  assert.equal(rows[1].link.getAttribute("href"), "/projects/vulnradar/");
});

test("saves, reads, and clears full project filter state safely", () => {
  const map = new Map();
  const storage = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };

  saveProjectFilters({ category: "security", query: " Rust ", tech: "Tauri" }, storage);
  assert.equal(map.get(PROJECT_CATEGORY_STORAGE_KEY), "security");
  assert.equal(map.get(PROJECT_QUERY_STORAGE_KEY), "Rust");
  assert.equal(map.get(PROJECT_TECH_STORAGE_KEY), "Tauri");
  assert.deepEqual(readProjectFilters(storage), {
    category: "security",
    query: "Rust",
    tech: "Tauri",
  });

  saveProjectFilters({ category: "all", query: "", tech: null }, storage);
  assert.deepEqual(readProjectFilters(storage), {
    category: null,
    query: null,
    tech: null,
  });

  const throwingStorage = {
    getItem() {
      throw new Error("SecurityError");
    },
    setItem() {
      throw new Error("SecurityError");
    },
    removeItem() {
      throw new Error("SecurityError");
    },
  };
  assert.doesNotThrow(() =>
    saveProjectFilters({ category: "linux", query: "Rust", tech: "GTK4" }, throwingStorage)
  );
  assert.deepEqual(readProjectFilters(throwingStorage), {
    category: null,
    query: null,
    tech: null,
  });
});
