import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { THEME_STORAGE_KEY, syncTheme, toggleTheme } from "../src/lib/theme.ts";

function createFakeNode(initialAttrs = {}) {
  const attrs = new Map(Object.entries(initialAttrs));
  return {
    setAttribute(name, value) {
      attrs.set(name, String(value));
    },
    getAttribute(name) {
      return attrs.has(name) ? attrs.get(name) : null;
    },
  };
}

function createThemeFixture({
  initialTheme,
  includeButton = true,
  includeMeta = true,
  storageBehavior = "normal",
} = {}) {
  const dataset = initialTheme === undefined ? {} : { theme: initialTheme };
  const themeBtn = includeButton
    ? createFakeNode({ "aria-pressed": "false", "aria-label": "Switch to dark mode" })
    : null;
  const themeMeta = includeMeta
    ? createFakeNode({ name: "theme-color", content: "#ffffff" })
    : null;

  const doc = {
    documentElement: { dataset },
    querySelector(selector) {
      if (selector === ".theme") return themeBtn;
      if (selector === "meta[name=theme-color]") return themeMeta;
      return null;
    },
  };

  const storage = new Map();
  let win;
  if (storageBehavior === "throw-getter") {
    win = {
      get localStorage() {
        throw new Error("SecurityError: storage disabled");
      },
    };
  } else if (storageBehavior === "throw-set") {
    win = {
      localStorage: {
        setItem() {
          throw new Error("QuotaExceededError");
        },
      },
    };
  } else if (storageBehavior === "missing") {
    win = {};
  } else {
    win = {
      localStorage: {
        setItem(key, value) {
          storage.set(key, String(value));
        },
        getItem(key) {
          return storage.has(key) ? storage.get(key) : null;
        },
      },
    };
  }

  return { doc, win, storage, themeBtn, themeMeta };
}

describe("Shared theme helpers (src/lib/theme.ts)", () => {
  it("syncs button ARIA attributes and meta[name=theme-color] for dark and light states", () => {
    const fx = createThemeFixture({ initialTheme: "dark" });

    syncTheme(fx.doc);
    assert.equal(fx.themeBtn.getAttribute("aria-pressed"), "true");
    assert.equal(fx.themeBtn.getAttribute("aria-label"), "Switch to light mode");
    assert.equal(fx.themeMeta.getAttribute("content"), "#141518");

    fx.doc.documentElement.dataset.theme = "light";
    syncTheme(fx.doc);
    assert.equal(fx.themeBtn.getAttribute("aria-pressed"), "false");
    assert.equal(fx.themeBtn.getAttribute("aria-label"), "Switch to dark mode");
    assert.equal(fx.themeMeta.getAttribute("content"), "#ffffff");

    delete fx.doc.documentElement.dataset.theme;
    syncTheme(fx.doc);
    assert.equal(fx.themeBtn.getAttribute("aria-pressed"), "false");
    assert.equal(fx.themeBtn.getAttribute("aria-label"), "Switch to dark mode");
    assert.equal(fx.themeMeta.getAttribute("content"), "#ffffff");
  });

  it("toggles between light/unset and dark, persists to localStorage, and returns the new theme", () => {
    const fx = createThemeFixture();

    const first = toggleTheme(fx.doc, fx.win);
    assert.equal(first, "dark");
    assert.equal(fx.doc.documentElement.dataset.theme, "dark");
    assert.equal(fx.storage.get(THEME_STORAGE_KEY), "dark");
    assert.equal(fx.themeBtn.getAttribute("aria-pressed"), "true");
    assert.equal(fx.themeBtn.getAttribute("aria-label"), "Switch to light mode");
    assert.equal(fx.themeMeta.getAttribute("content"), "#141518");

    const second = toggleTheme(fx.doc, fx.win);
    assert.equal(second, "light");
    assert.equal(fx.doc.documentElement.dataset.theme, "light");
    assert.equal(fx.storage.get(THEME_STORAGE_KEY), "light");
    assert.equal(fx.themeBtn.getAttribute("aria-pressed"), "false");
    assert.equal(fx.themeBtn.getAttribute("aria-label"), "Switch to dark mode");
    assert.equal(fx.themeMeta.getAttribute("content"), "#ffffff");

    const third = toggleTheme(fx.doc, fx.win);
    assert.equal(third, "dark");
    assert.equal(fx.doc.documentElement.dataset.theme, "dark");
    assert.equal(fx.storage.get(THEME_STORAGE_KEY), "dark");
  });

  it("handles restricted or missing localStorage without throwing", () => {
    for (const storageBehavior of ["throw-set", "throw-getter", "missing"]) {
      const fx = createThemeFixture({ storageBehavior });

      const next = toggleTheme(fx.doc, fx.win);
      assert.equal(next, "dark", `should return dark when storageBehavior=${storageBehavior}`);
      assert.equal(fx.doc.documentElement.dataset.theme, "dark");
      assert.equal(fx.themeBtn.getAttribute("aria-pressed"), "true");
      assert.equal(fx.themeBtn.getAttribute("aria-label"), "Switch to light mode");
      assert.equal(fx.themeMeta.getAttribute("content"), "#141518");
    }
  });

  it("handles missing .theme button and missing meta[name=theme-color] safely", () => {
    const missingBoth = createThemeFixture({ includeButton: false, includeMeta: false });
    assert.doesNotThrow(() => syncTheme(missingBoth.doc));
    assert.equal(toggleTheme(missingBoth.doc, missingBoth.win), "dark");
    assert.equal(missingBoth.doc.documentElement.dataset.theme, "dark");
    assert.equal(missingBoth.storage.get(THEME_STORAGE_KEY), "dark");

    const missingMeta = createThemeFixture({ includeButton: true, includeMeta: false });
    assert.equal(toggleTheme(missingMeta.doc, missingMeta.win), "dark");
    assert.equal(missingMeta.themeBtn.getAttribute("aria-pressed"), "true");
    assert.equal(missingMeta.themeBtn.getAttribute("aria-label"), "Switch to light mode");

    const missingButton = createThemeFixture({ includeButton: false, includeMeta: true });
    assert.equal(toggleTheme(missingButton.doc, missingButton.win), "dark");
    assert.equal(missingButton.themeMeta.getAttribute("content"), "#141518");
  });
});
