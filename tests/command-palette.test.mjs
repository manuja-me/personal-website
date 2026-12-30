import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  filterCommands,
  getNextActiveIndex,
  groupCommands,
  isEditableElement,
} from "../src/lib/commandPalette.ts";
import { initProjectSearchShortcuts } from "../src/lib/projectFilter.ts";
import { initCommandPaletteTrigger } from "../src/scripts/runtime.ts";
import { createCommandPalette } from "../src/scripts/command-palette.ts";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(rootDir, "dist");

function createClassList(initial = []) {
  const set = new Set(initial);
  return {
    contains: (cls) => set.has(cls),
    add: (cls) => set.add(cls),
    remove: (cls) => set.delete(cls),
    toggle: (cls, force) => {
      const next = force === undefined ? !set.has(cls) : Boolean(force);
      if (next) set.add(cls);
      else set.delete(cls);
      return next;
    },
  };
}

function createFakeDom() {
  const docListeners = new Map();
  const elementsById = new Map();

  const createNode = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const node = {
      tagName: tag.toUpperCase(),
      id: "",
      className: "",
      classList: createClassList(),
      dataset: {},
      textContent: "",
      value: "",
      hidden: false,
      inert: false,
      open: false,
      isConnected: true,
      children,
      focusCount: 0,
      blurCount: 0,
      setAttribute(name, value) {
        attrs.set(name, String(value));
        if (name === "id") {
          node.id = String(value);
          elementsById.set(node.id, node);
        }
      },
      getAttribute(name) {
        return attrs.has(name) ? attrs.get(name) : null;
      },
      hasAttribute(name) {
        return attrs.has(name);
      },
      removeAttribute(name) {
        attrs.delete(name);
      },
      append(...nodes) {
        for (const child of nodes) {
          children.push(child);
          if (child?.id) elementsById.set(child.id, child);
        }
      },
      replaceChildren(...nodes) {
        children.length = 0;
        node.append(...nodes);
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      dispatchEvent(type, extra = {}) {
        const evt = {
          target: node,
          defaultPrevented: false,
          preventDefault() {
            this.defaultPrevented = true;
          },
          ...extra,
        };
        for (const fn of listeners.get(type) ?? []) fn(evt);
        return evt;
      },
      focus() {
        node.focusCount += 1;
        doc.activeElement = node;
      },
      blur() {
        node.blurCount += 1;
        if (doc.activeElement === node) doc.activeElement = doc.body;
      },
      getClientRects() {
        return node.hidden ? [] : [{ width: 100, height: 40 }];
      },
      scrollIntoView() {},
      showModal() {
        node.open = true;
      },
      close() {
        if (!node.open) return;
        node.open = false;
        node.dispatchEvent("close");
      },
    };
    return node;
  };

  const themeBtn = createNode("button");
  themeBtn.className = "theme";
  themeBtn.setAttribute("aria-pressed", "false");
  themeBtn.setAttribute("aria-label", "Switch to dark mode");

  const themeMeta = createNode("meta");
  themeMeta.setAttribute("name", "theme-color");
  themeMeta.setAttribute("content", "#ffffff");

  const triggerBtn = createNode("button");
  triggerBtn.className = "cmd-trigger";
  const kbd = createNode("kbd");
  kbd.className = "cmd-trigger__kbd";
  kbd.textContent = "⌘K";
  triggerBtn.querySelector = (sel) => (sel === ".cmd-trigger__kbd" ? kbd : null);

  const body = createNode("body");
  const documentElement = createNode("html");

  const doc = {
    body,
    documentElement,
    activeElement: triggerBtn,
    createElement: createNode,
    getElementById: (id) => elementsById.get(id) ?? null,
    querySelector(sel) {
      if (sel === ".theme") return themeBtn;
      if (sel === "meta[name=theme-color]") return themeMeta;
      if (sel === "[data-command-trigger]") return triggerBtn;
      return null;
    },
    querySelectorAll(sel) {
      if (sel === "[data-command-trigger]") return [triggerBtn];
      return [];
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = docListeners.get(type);
      if (!list) return;
      docListeners.set(
        type,
        list.filter((entry) => entry !== fn)
      );
    },
    dispatchKeydown(key, extra = {}) {
      const evt = {
        key,
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        ...extra,
      };
      for (const fn of docListeners.get("keydown") ?? []) fn(evt);
      return evt;
    },
  };

  const storage = new Map();
  const openedUrls = [];
  const assignedUrls = [];
  let copiedText = null;
  let clipboardShouldFail = false;

  const win = {
    navigator: {
      userAgent: "Mozilla/5.0 (X11; Linux x86_64)",
      clipboard: {
        async writeText(text) {
          if (clipboardShouldFail) throw new Error("Denied");
          copiedText = text;
        },
      },
    },
    localStorage: {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, String(v)),
    },
    location: {
      href: "https://manuja.dev/projects/",
      assign(url) {
        assignedUrls.push(url);
      },
    },
    open(url, target, features) {
      openedUrls.push({ url, target, features });
    },
  };

  return {
    doc,
    win,
    themeBtn,
    themeMeta,
    triggerBtn,
    kbd,
    storage,
    openedUrls,
    assignedUrls,
    getCopiedText: () => copiedText,
    setClipboardShouldFail: (v) => {
      clipboardShouldFail = v;
    },
  };
}

describe("Command palette pure helpers", () => {
  const sampleItems = [
    {
      id: "page-uses",
      title: "Uses",
      category: "Pages",
      subtitle: "/uses/",
      href: "/uses/",
      keywords: ["workstation", "linux", "neovim"],
    },
    {
      id: "project-vulnradar",
      title: "VulnRadar",
      category: "Projects",
      subtitle: "Security",
      href: "/projects/vulnradar/",
      keywords: ["rust", "tauri", "tls"],
    },
    {
      id: "action-copy-email",
      title: "Copy email",
      category: "Actions",
      subtitle: "contact@manuja.dev",
      action: "copy-email",
      value: "contact@manuja.dev",
      keywords: ["mail", "clipboard"],
    },
  ];

  it("filters case-insensitively across title, category, subtitle, and keywords", () => {
    assert.equal(filterCommands(sampleItems, "").length, 3);
    assert.deepEqual(
      filterCommands(sampleItems, "neovim").map((i) => i.id),
      ["page-uses"]
    );
    assert.deepEqual(
      filterCommands(sampleItems, "rust security").map((i) => i.id),
      ["project-vulnradar"]
    );
    assert.deepEqual(
      filterCommands(sampleItems, "COPY EMAIL").map((i) => i.id),
      ["action-copy-email"]
    );
    assert.deepEqual(filterCommands(sampleItems, "nonexistent-xyz"), []);
  });

  it("groups items in canonical category order", () => {
    const groups = groupCommands([sampleItems[2], sampleItems[1], sampleItems[0]]);
    assert.deepEqual(
      groups.map((g) => g.category),
      ["Pages", "Projects", "Actions"]
    );
  });

  it("computes ArrowDown, ArrowUp, Home, and End active indices with wraparound", () => {
    assert.equal(getNextActiveIndex(0, 3, "ArrowDown"), 1);
    assert.equal(getNextActiveIndex(2, 3, "ArrowDown"), 0);
    assert.equal(getNextActiveIndex(0, 3, "ArrowUp"), 2);
    assert.equal(getNextActiveIndex(2, 3, "Home"), 0);
    assert.equal(getNextActiveIndex(0, 3, "End"), 2);
    assert.equal(getNextActiveIndex(0, 0, "ArrowDown"), -1);
  });

  it("detects editable form inputs and contenteditable elements", () => {
    assert.equal(isEditableElement({ tagName: "INPUT" }), true);
    assert.equal(isEditableElement({ tagName: "textarea" }), true);
    assert.equal(isEditableElement({ tagName: "SELECT" }), true);
    assert.equal(isEditableElement({ tagName: "DIV", isContentEditable: true }), true);
    assert.equal(
      isEditableElement({
        tagName: "DIV",
        getAttribute: (n) => (n === "contenteditable" ? "true" : null),
      }),
      true
    );
    assert.equal(isEditableElement({ tagName: "BUTTON" }), false);
    assert.equal(isEditableElement(null), false);
  });
});

describe("Command palette built assets and HTML contract (dist/)", () => {
  it("generates dist/command-index.json with routes, projects, writing articles, and quick actions", () => {
    const indexPath = path.join(distDir, "command-index.json");
    assert.ok(fs.existsSync(indexPath), "dist/command-index.json must exist");

    const parsed = JSON.parse(fs.readFileSync(indexPath, "utf8"));
    assert.ok(Array.isArray(parsed.items), "command-index.json must have items array");

    const byId = new Map(parsed.items.map((item) => [item.id, item]));
    for (const id of [
      "page-home",
      "page-projects",
      "page-writing",
      "page-about",
      "page-contact",
      "page-uses",
      "page-resume",
      "action-toggle-theme",
      "action-copy-email",
      "action-copy-url",
      "action-open-github",
    ]) {
      assert.ok(byId.has(id), `command-index.json missing ${id}`);
    }

    assert.equal(byId.get("action-copy-email").value, "contact@manuja.dev");
    assert.equal(byId.get("page-uses").href, "/uses/");
    assert.equal(byId.get("page-resume").href, "/resume.pdf");

    const projectItems = parsed.items.filter((item) => item.category === "Projects");
    const writingItems = parsed.items.filter((item) => item.category === "Writing");
    assert.ok(projectItems.length >= 13, `Expected >= 13 projects, got ${projectItems.length}`);
    assert.ok(writingItems.length >= 3, `Expected >= 3 articles, got ${writingItems.length}`);
  });

  it("renders navbar command trigger across pages, hides it in noscript, and keeps palette chunk lazy", () => {
    for (const rel of [
      "index.html",
      "projects/index.html",
      "writing/index.html",
      "uses/index.html",
    ]) {
      const html = fs.readFileSync(path.join(distDir, rel), "utf8");
      assert.match(
        html,
        /<button\b[^>]*class="cmd-trigger"[^>]*data-command-trigger[^>]*aria-haspopup="dialog"/i,
        `dist/${rel} missing .cmd-trigger button`
      );
      assert.match(
        html,
        /<noscript>[\s\S]*?\.cmd-trigger[\s\S]*?<\/noscript>/i,
        `dist/${rel} <noscript> must hide .cmd-trigger`
      );
      assert.doesNotMatch(
        html,
        /<script\b[^>]*src="[^"]*command-palette[^"]*"/i,
        `dist/${rel} must not eagerly load command-palette script`
      );
    }

    const projectsHtml = fs.readFileSync(path.join(distDir, "projects/index.html"), "utf8");
    assert.match(
      projectsHtml,
      /<kbd\b[^>]*class="search-hint"[^>]*aria-hidden="true"[^>]*>\s*⌘\/\s*<\/kbd>/i,
      "dist/projects/index.html missing ⌘/ search hint inside .search-field"
    );
    assert.match(
      projectsHtml,
      /<input\b[^>]*id="project-search"[^>]*aria-keyshortcuts="Meta\+\/ Control\+\/"/i,
      "dist/projects/index.html #project-search missing aria-keyshortcuts='Meta+/ Control+/'"
    );
  });

  it("exposes visible shortcut text in .cmd-trigger accessible name across built pages", () => {
    for (const rel of [
      "index.html",
      "projects/index.html",
      "writing/index.html",
      "uses/index.html",
    ]) {
      const html = fs.readFileSync(path.join(distDir, rel), "utf8");
      const triggerMatch = html.match(/<button\b[^>]*class="cmd-trigger"[^>]*>[\s\S]*?<\/button>/i);
      assert.ok(triggerMatch, `dist/${rel} missing .cmd-trigger markup`);
      const triggerHtml = triggerMatch[0];
      assert.doesNotMatch(
        triggerHtml,
        /\baria-label=/i,
        `dist/${rel} .cmd-trigger must not override visible text with static aria-label`
      );
      assert.match(
        triggerHtml,
        /<span\b[^>]*class="sr-only"[^>]*>Open command palette <\/span>/i,
        `dist/${rel} .cmd-trigger missing sr-only label prefix`
      );
      assert.match(
        triggerHtml,
        /<kbd\b[^>]*class="cmd-trigger__kbd"[^>]*>⌘K<\/kbd>/i,
        `dist/${rel} .cmd-trigger__kbd missing visible shortcut text`
      );
      assert.doesNotMatch(
        triggerHtml,
        /<kbd\b[^>]*class="cmd-trigger__kbd"[^>]*aria-hidden=/i,
        `dist/${rel} .cmd-trigger__kbd must not have aria-hidden`
      );
    }
  });
});

describe("Command palette runtime trigger and dialog behavior", () => {
  it("closes open mobile nav and lazily loads palette on Cmd+K, Ctrl+K, and trigger click", async () => {
    const fx = createFakeDom();
    let navClosedCount = 0;
    let loadCount = 0;
    const calls = [];

    initCommandPaletteTrigger(fx.doc, fx.win, {
      beforeOpen: () => {
        navClosedCount += 1;
      },
      loadPalette: async () => {
        loadCount += 1;
        return {
          openCommandPalette: async (opts) => calls.push(["open", opts?.trigger]),
          toggleCommandPalette: async (opts) => calls.push(["toggle", opts?.trigger]),
        };
      },
    });

    assert.equal(fx.kbd.textContent, "Ctrl K", "Linux userAgent should show Ctrl K hint");

    const evt = fx.doc.dispatchKeydown("k", { ctrlKey: true });
    assert.equal(evt.defaultPrevented, true);
    await new Promise((r) => setTimeout(r, 0));

    assert.equal(navClosedCount, 1);
    assert.equal(loadCount, 1);
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], "toggle");

    fx.triggerBtn.dispatchEvent("click");
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(navClosedCount, 2);
    assert.equal(loadCount, 1, "palette module should be cached after first dynamic import");
    assert.equal(calls.length, 2);
    assert.equal(calls[1][0], "open");
    assert.equal(calls[1][1], fx.triggerBtn);
  });

  it("renders native dialog, filters, navigates with keyboard, toggles theme, copies email, and restores focus", async () => {
    const fx = createFakeDom();
    const items = [
      { id: "page-uses", title: "Uses", category: "Pages", subtitle: "/uses/", href: "/uses/" },
      {
        id: "action-toggle-theme",
        title: "Toggle theme",
        category: "Actions",
        action: "toggle-theme",
      },
      {
        id: "action-copy-email",
        title: "Copy email",
        category: "Actions",
        action: "copy-email",
        value: "contact@manuja.dev",
      },
    ];

    const palette = createCommandPalette({
      doc: fx.doc,
      win: fx.win,
      loadIndex: async () => items,
    });

    await palette.open({ trigger: fx.triggerBtn });
    const dialog = palette.getDialog();
    assert.ok(dialog && dialog.open, "dialog should open via showModal()");

    const input = fx.doc.getElementById("cmd-search");
    const listbox = fx.doc.getElementById("cmd-listbox");
    assert.equal(input.getAttribute("role"), "combobox");
    assert.equal(listbox.getAttribute("role"), "listbox");
    assert.equal(input.getAttribute("aria-activedescendant"), "cmd-opt-0");

    // ArrowDown to Toggle theme and press Enter
    input.dispatchEvent("keydown", { key: "ArrowDown" });
    assert.equal(input.getAttribute("aria-activedescendant"), "cmd-opt-1");
    input.dispatchEvent("keydown", { key: "Enter" });
    await new Promise((r) => setTimeout(r, 0));

    assert.equal(fx.doc.documentElement.dataset.theme, "dark");
    assert.equal(fx.storage.get("theme"), "dark");
    assert.equal(fx.themeBtn.getAttribute("aria-pressed"), "true");
    assert.equal(fx.themeBtn.getAttribute("aria-label"), "Switch to light mode");
    assert.equal(fx.themeMeta.getAttribute("content"), "#141518");

    // Filter to "copy email" and execute success + fallback
    input.value = "copy email";
    input.dispatchEvent("input");
    assert.equal(input.getAttribute("aria-activedescendant"), "cmd-opt-0");
    input.dispatchEvent("keydown", { key: "Enter" });
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(fx.getCopiedText(), "contact@manuja.dev");

    fx.setClipboardShouldFail(true);
    input.dispatchEvent("keydown", { key: "Enter" });
    await new Promise((r) => setTimeout(r, 0));
    const footer = dialog.children[0].children[2];
    const statusEl = footer.children[0];
    assert.match(statusEl.textContent, /contact@manuja\.dev/);
    assert.equal(statusEl.getAttribute("data-state"), "error");

    // Close dialog restores focus to trigger
    palette.close();
    assert.equal(dialog.open, false);
    assert.equal(fx.doc.activeElement, fx.triggerBtn);
  });

  it("enforces ARIA listbox grouping, Esc close label, sibling empty/loading state, aria-expanded, and debounced results live region", async () => {
    const fx = createFakeDom();
    const items = [
      { id: "page-uses", title: "Uses", category: "Pages", subtitle: "/uses/", href: "/uses/" },
      {
        id: "action-toggle-theme",
        title: "Toggle theme",
        category: "Actions",
        action: "toggle-theme",
      },
      {
        id: "action-copy-email",
        title: "Copy email",
        category: "Actions",
        action: "copy-email",
        value: "contact@manuja.dev",
      },
    ];

    let resolveIndex;
    const indexPromise = new Promise((resolve) => {
      resolveIndex = resolve;
    });

    const palette = createCommandPalette({
      doc: fx.doc,
      win: fx.win,
      loadIndex: () => indexPromise,
    });

    const openPromise = palette.open({ trigger: fx.triggerBtn });
    const dialog = palette.getDialog();
    const panel = dialog.children[0];
    const header = panel.children[0];
    const body = panel.children[1];
    const footer = panel.children[2];
    const resultsStatusEl = panel.children[3];
    const closeBtn = header.children[2];
    const input = fx.doc.getElementById("cmd-search");
    const listbox = fx.doc.getElementById("cmd-listbox");
    const emptyEl = body.children[1];
    const statusEl = footer.children[0];

    // Close button accessible name includes visible "Esc" text
    assert.equal(closeBtn.textContent, "Esc");
    assert.equal(closeBtn.getAttribute("aria-label"), "Esc, close command palette");

    // Live region attributes
    assert.equal(resultsStatusEl.getAttribute("role"), "status");
    assert.equal(resultsStatusEl.getAttribute("aria-live"), "polite");
    assert.equal(resultsStatusEl.getAttribute("aria-atomic"), "true");
    assert.match(resultsStatusEl.className, /\bsr-only\b/);

    // Loading state hides listbox, shows sibling .cmd-empty, sets aria-expanded="false", and announces loading
    assert.equal(listbox.hidden, true);
    assert.equal(listbox.children.length, 0);
    assert.equal(emptyEl.hidden, false);
    assert.equal(emptyEl.textContent, "Loading commands...");
    assert.equal(input.getAttribute("aria-expanded"), "false");
    assert.equal(resultsStatusEl.textContent, "Loading commands...");

    // Resolve index and check role="group" + aria-labelledby structure
    resolveIndex(items);
    await openPromise;

    assert.equal(listbox.hidden, false);
    assert.equal(emptyEl.hidden, true);
    assert.equal(input.getAttribute("aria-expanded"), "true");
    assert.equal(listbox.children.length, 2, "Expected Pages and Actions groups");

    listbox.children.forEach((groupEl, idx) => {
      assert.equal(groupEl.getAttribute("role"), "group");
      const labelId = groupEl.getAttribute("aria-labelledby");
      assert.equal(labelId, `cmd-group-${idx}`);
      const heading = groupEl.children[0];
      assert.equal(heading.id, labelId);
      assert.equal(heading.getAttribute("role"), "presentation");
      assert.equal(heading.getAttribute("aria-hidden"), null);
      for (let i = 1; i < groupEl.children.length; i += 1) {
        assert.equal(groupEl.children[i].getAttribute("role"), "option");
      }
    });

    await new Promise((r) => setTimeout(r, 230));
    assert.equal(resultsStatusEl.textContent, "3 commands available");

    // Execute action to populate visible .cmd-status, then filter to 0 matches without wiping .cmd-status
    input.dispatchEvent("keydown", { key: "ArrowDown" });
    input.dispatchEvent("keydown", { key: "Enter" });
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(statusEl.textContent, "Switched to dark mode");

    input.value = "nonexistent-xyz";
    input.dispatchEvent("input");
    assert.equal(
      statusEl.textContent,
      "Switched to dark mode",
      "Typing a filter query must not prematurely clear explicit action status"
    );
    assert.equal(listbox.hidden, true);
    assert.equal(listbox.children.length, 0);
    assert.equal(emptyEl.hidden, false);
    assert.equal(emptyEl.textContent, 'No commands match "nonexistent-xyz".');
    assert.equal(input.getAttribute("aria-expanded"), "false");
    assert.equal(input.getAttribute("aria-activedescendant"), null);

    await new Promise((r) => setTimeout(r, 230));
    assert.equal(resultsStatusEl.textContent, 'No commands match "nonexistent-xyz".');

    // Filter to a single command announces singular count and re-expands listbox
    input.value = "uses";
    input.dispatchEvent("input");
    assert.equal(listbox.hidden, false);
    assert.equal(emptyEl.hidden, true);
    assert.equal(input.getAttribute("aria-expanded"), "true");

    await new Promise((r) => setTimeout(r, 230));
    assert.equal(resultsStatusEl.textContent, "1 command available");

    palette.close();
  });
});

describe("Projects archive search shortcuts (Cmd/Ctrl+/ and Escape)", () => {
  it("focuses #project-search on Cmd+/ and Ctrl+/, ignores unmodified / and editable inputs, swaps hint by platform, and clears or blurs on Escape", () => {
    const docListeners = new Map();
    const inputListeners = new Map();
    let openDialog = false;
    let clearCount = 0;

    const doc = {
      addEventListener(type, fn) {
        if (!docListeners.has(type)) docListeners.set(type, []);
        docListeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        docListeners.set(
          type,
          (docListeners.get(type) ?? []).filter((f) => f !== fn)
        );
      },
      querySelector(sel) {
        if (sel === "dialog[open]") return openDialog ? {} : null;
        return null;
      },
    };

    const searchInput = {
      value: "",
      focusCount: 0,
      selectCount: 0,
      blurCount: 0,
      focus() {
        this.focusCount += 1;
      },
      select() {
        this.selectCount += 1;
      },
      blur() {
        this.blurCount += 1;
      },
      addEventListener(type, fn) {
        if (!inputListeners.has(type)) inputListeners.set(type, []);
        inputListeners.get(type).push(fn);
      },
    };

    const linuxHint = { textContent: "⌘/" };
    const cleanup = initProjectSearchShortcuts({
      doc,
      win: { navigator: { userAgent: "Mozilla/5.0 (X11; Linux x86_64)" } },
      searchInput,
      searchHint: linuxHint,
      isEditable: isEditableElement,
      onClear: () => {
        clearCount += 1;
        searchInput.value = "";
      },
    });
    assert.equal(linuxHint.textContent, "Ctrl /", "non-Apple userAgent should show Ctrl / hint");

    const macHint = { textContent: "⌘/" };
    const cleanupMac = initProjectSearchShortcuts({
      doc: { addEventListener() {}, removeEventListener() {}, querySelector: () => null },
      win: { navigator: { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" } },
      searchInput: {
        value: "",
        focus() {},
        blur() {},
        addEventListener() {},
      },
      searchHint: macHint,
      onClear() {},
    });
    assert.equal(macHint.textContent, "⌘/", "Apple userAgent should keep ⌘/ hint");
    cleanupMac();

    const fireDocKey = (key, extra = {}) => {
      const evt = {
        key,
        target: { tagName: "BODY" },
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        ...extra,
      };
      for (const fn of docListeners.get("keydown") ?? []) fn(evt);
      return evt;
    };

    const fireInputKey = (key) => {
      const evt = {
        key,
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
      };
      for (const fn of inputListeners.get("keydown") ?? []) fn(evt);
      return evt;
    };

    // Unmodified / is ignored (WCAG 2.2 SC 2.1.4)
    const bareSlashEvt = fireDocKey("/");
    assert.equal(bareSlashEvt.defaultPrevented, false);
    assert.equal(searchInput.focusCount, 0);
    assert.equal(searchInput.selectCount, 0);

    // Pressing Ctrl+/ outside inputs focuses #project-search
    const ctrlSlashEvt = fireDocKey("/", { ctrlKey: true });
    assert.equal(ctrlSlashEvt.defaultPrevented, true);
    assert.equal(searchInput.focusCount, 1);
    assert.equal(searchInput.selectCount, 1);

    // Pressing Meta+/ (including with Shift for non-US layouts) focuses #project-search
    const metaSlashEvt = fireDocKey("/", { metaKey: true, shiftKey: true });
    assert.equal(metaSlashEvt.defaultPrevented, true);
    assert.equal(searchInput.focusCount, 2);
    assert.equal(searchInput.selectCount, 2);

    // Pressing Alt+/ or Meta+Alt+/ is ignored
    const altSlashEvt = fireDocKey("/", { metaKey: true, altKey: true });
    assert.equal(altSlashEvt.defaultPrevented, false);
    assert.equal(searchInput.focusCount, 2);

    // Pressing Ctrl+/ or Meta+/ inside an input or textarea is ignored
    const inInput = fireDocKey("/", { ctrlKey: true, target: { tagName: "INPUT" } });
    assert.equal(inInput.defaultPrevented, false);
    assert.equal(searchInput.focusCount, 2);

    const inTextarea = fireDocKey("/", { metaKey: true, target: { tagName: "TEXTAREA" } });
    assert.equal(inTextarea.defaultPrevented, false);
    assert.equal(searchInput.focusCount, 2);

    // Pressing Ctrl+/ while a dialog is open is ignored
    openDialog = true;
    const withDialog = fireDocKey("/", { ctrlKey: true });
    assert.equal(withDialog.defaultPrevented, false);
    assert.equal(searchInput.focusCount, 2);
    openDialog = false;

    // Escape with non-empty query clears first without blurring
    searchInput.value = "rust";
    const escClear = fireInputKey("Escape");
    assert.equal(escClear.defaultPrevented, true);
    assert.equal(clearCount, 1);
    assert.equal(searchInput.value, "");
    assert.equal(searchInput.blurCount, 0);

    // Escape when already empty blurs the input
    const escBlur = fireInputKey("Escape");
    assert.equal(escBlur.defaultPrevented, true);
    assert.equal(searchInput.blurCount, 1);

    cleanup();
  });

  it("defaults isEditable to isEditableElement (including nested contenteditable ancestors) while allowing custom overrides", () => {
    const docListeners = new Map();
    const doc = {
      addEventListener(type, fn) {
        if (!docListeners.has(type)) docListeners.set(type, []);
        docListeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        docListeners.set(
          type,
          (docListeners.get(type) ?? []).filter((f) => f !== fn)
        );
      },
      querySelector: () => null,
    };

    const searchInput = {
      value: "",
      focusCount: 0,
      selectCount: 0,
      focus() {
        this.focusCount += 1;
      },
      select() {
        this.selectCount += 1;
      },
      blur() {},
      addEventListener() {},
      removeEventListener() {},
    };

    const fireSlash = (target, modifier = { ctrlKey: true }) => {
      const evt = {
        key: "/",
        target,
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        ...modifier,
      };
      for (const fn of docListeners.get("keydown") ?? []) fn(evt);
      return evt;
    };

    const cleanupDefault = initProjectSearchShortcuts({
      doc,
      searchInput,
      onClear() {},
    });

    // Descendant inside a contenteditable ancestor is ignored by the default guard
    const nestedEditableTarget = {
      tagName: "SPAN",
      isContentEditable: false,
      getAttribute: () => null,
      closest(selector) {
        return selector.includes("contenteditable") ? {} : null;
      },
    };
    const inNestedEditable = fireSlash(nestedEditableTarget, { ctrlKey: true });
    assert.equal(inNestedEditable.defaultPrevented, false);
    assert.equal(searchInput.focusCount, 0);

    const inNestedEditableMeta = fireSlash(nestedEditableTarget, { metaKey: true });
    assert.equal(inNestedEditableMeta.defaultPrevented, false);
    assert.equal(searchInput.focusCount, 0);

    // Non-editable target still focuses the search input
    const onBody = fireSlash({ tagName: "BODY", closest: () => null }, { ctrlKey: true });
    assert.equal(onBody.defaultPrevented, true);
    assert.equal(searchInput.focusCount, 1);
    assert.equal(searchInput.selectCount, 1);

    cleanupDefault();

    // Custom isEditable callback overrides the default guard
    const seenTargets = [];
    const cleanupCustom = initProjectSearchShortcuts({
      doc,
      searchInput,
      isEditable(target) {
        seenTargets.push(target);
        return target?.tagName === "CUSTOM-EDITOR";
      },
      onClear() {},
    });

    const customEditorTarget = { tagName: "CUSTOM-EDITOR" };
    const inCustomEditor = fireSlash(customEditorTarget, { ctrlKey: true });
    assert.equal(inCustomEditor.defaultPrevented, false);
    assert.equal(searchInput.focusCount, 1);
    assert.deepEqual(seenTargets, [customEditorTarget]);

    const onDiv = fireSlash({ tagName: "DIV" }, { ctrlKey: true });
    assert.equal(onDiv.defaultPrevented, true);
    assert.equal(searchInput.focusCount, 2);

    cleanupCustom();
  });

  it("uses var(--control-border) for .cmd-trigger and .cmd-close borders in built CSS", () => {
    const astroAssetsDir = path.join(distDir, "_astro");
    const allCss = fs
      .readdirSync(astroAssetsDir)
      .filter((name) => name.endsWith(".css"))
      .map((name) => fs.readFileSync(path.join(astroAssetsDir, name), "utf8"))
      .join("\n");

    for (const cls of [".cmd-trigger", ".cmd-close"]) {
      const escaped = cls.replace(".", "\\.");
      const re = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, "g");
      const bodies = [...allCss.matchAll(re)].map((m) => m[1]);
      assert.ok(bodies.length > 0, `missing built CSS rule for ${cls}`);
      assert.ok(
        bodies.some((body) => /border\s*:[^;]*var\(\s*--control-border\s*\)/i.test(body)),
        `${cls} must use var(--control-border) for its border`
      );
    }
  });
});
