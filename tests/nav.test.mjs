import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initNav } from "../src/scripts/runtime.ts";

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

function createFakeElement(tag, { id = "", classes = [], attrs = {}, visible = true } = {}, doc) {
  const attributes = new Map(Object.entries(attrs));
  const listeners = new Map();
  const el = {
    tagName: tag.toUpperCase(),
    id,
    classList: createClassList(classes),
    inert: false,
    hidden: false,
    innerHTML: "",
    focusCount: 0,
    blurCount: 0,
    visible,
    setAttribute(name, value) {
      attributes.set(name, String(value));
    },
    getAttribute(name) {
      return attributes.has(name) ? attributes.get(name) : null;
    },
    hasAttribute(name) {
      return attributes.has(name);
    },
    removeAttribute(name) {
      attributes.delete(name);
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(type, event = {}) {
      const evt = {
        target: el,
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        ...event,
      };
      for (const fn of listeners.get(type) ?? []) fn(evt);
      return evt;
    },
    closest(selector) {
      if (selector === "[inert], [hidden]") {
        return el.inert || el.hidden ? el : null;
      }
      if (selector === "a[href]" && el.tagName === "A" && attributes.has("href")) {
        return el;
      }
      return null;
    },
    getClientRects() {
      return el.visible ? [{ width: 100, height: 44 }] : [];
    },
    focus() {
      el.focusCount += 1;
      doc.activeElement = el;
    },
    blur() {
      el.blurCount += 1;
      if (doc.activeElement === el) doc.activeElement = doc.body;
    },
  };
  return el;
}

function createNavFixture() {
  const docListeners = new Map();
  const doc = {
    activeElement: null,
    body: { classList: createClassList() },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    dispatchKeydown(key, extra = {}) {
      const evt = {
        key,
        shiftKey: false,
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
  doc.activeElement = doc.body;

  const nav = createFakeElement("header", { classes: ["nav", "nav--centre"] }, doc);
  const bar = createFakeElement("div", { classes: ["wrap", "nav__bar"] }, doc);
  const skipLink = createFakeElement("a", { classes: ["skip-link"], attrs: { href: "#top" } }, doc);
  const logo = createFakeElement("a", { classes: ["nav__logo"], attrs: { href: "#top" } }, doc);
  const homeLink = createFakeElement(
    "a",
    { classes: ["nav__link"], attrs: { href: "#hero" } },
    doc
  );
  const projectsLink = createFakeElement(
    "a",
    { classes: ["nav__link"], attrs: { href: "#projects" } },
    doc
  );
  const contactLink = createFakeElement(
    "a",
    { classes: ["nav__link"], attrs: { href: "#contact" } },
    doc
  );
  const themeBtn = createFakeElement("button", { classes: ["theme"], visible: false }, doc);
  const resumeLink = createFakeElement(
    "a",
    { classes: ["btn", "resume"], attrs: { href: "/resume.pdf" } },
    doc
  );
  const toggle = createFakeElement(
    "button",
    {
      classes: ["nav__toggle"],
      attrs: { "aria-label": "Open menu", "aria-expanded": "false" },
    },
    doc
  );
  const main = createFakeElement("main", { id: "top" }, doc);
  const footer = createFakeElement("footer", { id: "contact" }, doc);
  const projectsSection = createFakeElement("section", { id: "projects" }, doc);

  const allFocusablesInNav = [
    skipLink,
    logo,
    homeLink,
    projectsLink,
    contactLink,
    themeBtn,
    resumeLink,
    toggle,
  ];

  nav.querySelector = (selector) => {
    if (selector === ".nav__toggle") return toggle;
    if (selector === ".nav__bar") return bar;
    return null;
  };
  nav.querySelectorAll = (selector) => {
    if (selector === ".skip-link, .nav__logo") return [skipLink, logo];
    if (selector.includes("a[href]")) return allFocusablesInNav;
    return [];
  };

  const byId = new Map([
    ["top", main],
    ["projects", projectsSection],
    ["contact", footer],
  ]);

  doc.querySelector = (selector) => (selector === ".nav" ? nav : null);
  doc.querySelectorAll = (selector) => (selector === "main, footer" ? [main, footer] : []);
  doc.getElementById = (id) => byId.get(id) ?? null;

  let mediaListener = null;
  const win = {
    getComputedStyle(el) {
      return { display: el.visible ? "flex" : "none", visibility: "visible" };
    },
    matchMedia() {
      return {
        addEventListener(type, fn) {
          if (type === "change") mediaListener = fn;
        },
      };
    },
  };

  initNav(doc, win);

  return {
    doc,
    nav,
    bar,
    skipLink,
    logo,
    homeLink,
    projectsLink,
    contactLink,
    themeBtn,
    resumeLink,
    toggle,
    main,
    footer,
    projectsSection,
    triggerDesktopMedia() {
      mediaListener?.({ matches: true });
    },
  };
}

describe("Navigation accessibility (initNav + built markup)", () => {
  it("renders aria-label='Open menu' on .nav__toggle in built dist/index.html", () => {
    const html = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
    const toggleMatch = html.match(/<button\b[^>]*class="[^"]*\bnav__toggle\b[^"]*"[^>]*>/i);
    assert.ok(toggleMatch, "dist/index.html missing .nav__toggle button");
    assert.match(toggleMatch[0], /\baria-label="Open menu"/);
    assert.match(toggleMatch[0], /\baria-expanded="false"/);
  });

  it("updates aria-label, dialog attributes, and inert state when toggling mobile menu", () => {
    const fx = createNavFixture();

    // Open via toggle click
    fx.toggle.dispatchEvent("click");
    assert.equal(fx.nav.classList.contains("is-open"), true);
    assert.equal(fx.doc.body.classList.contains("nav-locked"), true);
    assert.equal(fx.toggle.getAttribute("aria-expanded"), "true");
    assert.equal(fx.toggle.getAttribute("aria-label"), "Close menu");
    assert.equal(fx.bar.getAttribute("role"), "dialog");
    assert.equal(fx.bar.getAttribute("aria-modal"), "true");
    assert.equal(fx.bar.getAttribute("aria-label"), "Site navigation");
    assert.equal(fx.skipLink.inert, true);
    assert.equal(fx.logo.inert, true);
    assert.equal(fx.main.inert, true);
    assert.equal(fx.footer.inert, true);
    assert.equal(fx.doc.activeElement, fx.homeLink);

    // Close via toggle click returns focus to toggle
    fx.homeLink.focus();
    fx.toggle.dispatchEvent("click");
    assert.equal(fx.nav.classList.contains("is-open"), false);
    assert.equal(fx.toggle.getAttribute("aria-expanded"), "false");
    assert.equal(fx.toggle.getAttribute("aria-label"), "Open menu");
    assert.equal(fx.bar.hasAttribute("role"), false);
    assert.equal(fx.bar.hasAttribute("aria-modal"), false);
    assert.equal(fx.bar.hasAttribute("aria-label"), false);
    assert.equal(fx.skipLink.inert, false);
    assert.equal(fx.logo.inert, false);
    assert.equal(fx.main.inert, false);
    assert.equal(fx.footer.inert, false);
    assert.equal(fx.doc.activeElement, fx.toggle);
  });

  it("wraps Tab and Shift+Tab strictly within visible drawer controls and toggle", () => {
    const fx = createNavFixture();
    fx.toggle.dispatchEvent("click");

    // Shift+Tab from first item (homeLink) wraps to last visible item (toggle)
    fx.homeLink.focus();
    const backward = fx.doc.dispatchKeydown("Tab", { shiftKey: true });
    assert.equal(backward.defaultPrevented, true);
    assert.equal(fx.doc.activeElement, fx.toggle);

    // Forward Tab from last item (toggle) wraps to first visible item (homeLink)
    const forward = fx.doc.dispatchKeydown("Tab");
    assert.equal(forward.defaultPrevented, true);
    assert.equal(fx.doc.activeElement, fx.homeLink);

    // Tab from middle item does not preventDefault (normal sequential navigation)
    fx.projectsLink.focus();
    const mid = fx.doc.dispatchKeydown("Tab");
    assert.equal(mid.defaultPrevented, false);

    // If focus is somehow outside (e.g. body), Tab brings it to first item
    fx.doc.activeElement = fx.doc.body;
    const escapeRecover = fx.doc.dispatchKeydown("Tab");
    assert.equal(escapeRecover.defaultPrevented, true);
    assert.equal(fx.doc.activeElement, fx.homeLink);
  });

  it("closes open drawer on Escape and restores focus to toggle, without blurring desktop links", () => {
    const fx = createNavFixture();

    // Desktop / closed state: Escape must leave focused .nav__link unchanged
    fx.projectsLink.focus();
    fx.doc.dispatchKeydown("Escape");
    assert.equal(fx.doc.activeElement, fx.projectsLink);
    assert.equal(fx.projectsLink.blurCount, 0);

    // Mobile / open state: Escape closes drawer and returns focus to toggle
    fx.toggle.dispatchEvent("click");
    fx.homeLink.focus();
    fx.doc.dispatchKeydown("Escape");
    assert.equal(fx.nav.classList.contains("is-open"), false);
    assert.equal(fx.toggle.getAttribute("aria-label"), "Open menu");
    assert.equal(fx.main.inert, false);
    assert.equal(fx.footer.inert, false);
    assert.equal(fx.doc.activeElement, fx.toggle);
  });

  it("closes drawer and moves focus to target section when clicking an in-page anchor link", () => {
    const fx = createNavFixture();
    fx.toggle.dispatchEvent("click");
    fx.nav.dispatchEvent("click", { target: fx.projectsLink });

    assert.equal(fx.nav.classList.contains("is-open"), false);
    assert.equal(fx.main.inert, false);
    assert.equal(fx.projectsSection.getAttribute("tabindex"), "-1");
    assert.equal(fx.doc.activeElement, fx.projectsSection);
  });

  it("auto-closes the mobile drawer when resizing to desktop breakpoint", () => {
    const fx = createNavFixture();
    fx.toggle.dispatchEvent("click");
    assert.equal(fx.nav.classList.contains("is-open"), true);

    fx.triggerDesktopMedia();
    assert.equal(fx.nav.classList.contains("is-open"), false);
    assert.equal(fx.toggle.getAttribute("aria-label"), "Open menu");
    assert.equal(fx.main.inert, false);
  });

  it("does not throw when opening the drawer with no visible focusable controls", () => {
    const fx = createNavFixture();
    fx.homeLink.visible = false;
    fx.projectsLink.visible = false;
    fx.contactLink.visible = false;
    fx.themeBtn.visible = false;
    fx.resumeLink.visible = false;
    fx.toggle.visible = false;

    assert.doesNotThrow(() => fx.toggle.dispatchEvent("click"));
    assert.equal(fx.nav.classList.contains("is-open"), true);
    assert.equal(fx.doc.activeElement, fx.doc.body);
  });
});
