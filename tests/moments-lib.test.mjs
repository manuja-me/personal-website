import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mountWordHighlight, split } from "../src/scripts/word-highlight.ts";

function createFakeDocument() {
  class FakeNode {
    constructor(nodeType) {
      this.nodeType = nodeType;
      this.parentNode = null;
    }
    replaceWith(frag) {
      const parent = this.parentNode;
      const idx = parent.childNodes.indexOf(this);
      const inserted = frag.childNodes.slice();
      for (const child of inserted) child.parentNode = parent;
      parent.childNodes.splice(idx, 1, ...inserted);
      this.parentNode = null;
    }
  }

  class FakeText extends FakeNode {
    constructor(text) {
      super(3);
      this.textContent = text;
    }
  }

  class FakeFragment {
    constructor() {
      this.childNodes = [];
    }
    append(...items) {
      for (const item of items) {
        this.childNodes.push(typeof item === "string" ? new FakeText(item) : item);
      }
    }
  }

  class FakeElement extends FakeNode {
    constructor(tagName) {
      super(1);
      this.tagName = tagName.toUpperCase();
      this.childNodes = [];
      this.attributes = new Map();
      this.dataset = {};
      this._className = "";
    }
    get className() {
      return this._className;
    }
    set className(val) {
      this._className = val;
    }
    get classList() {
      return {
        contains: (name) => this._className.split(/\s+/).filter(Boolean).includes(name),
        add: (...names) => {
          const set = new Set(this._className.split(/\s+/).filter(Boolean));
          for (const name of names) set.add(name);
          this._className = [...set].join(" ");
        },
      };
    }
    get textContent() {
      return this.childNodes.map((n) => n.textContent).join("");
    }
    set textContent(val) {
      const t = new FakeText(String(val));
      t.parentNode = this;
      this.childNodes = [t];
    }
    append(...items) {
      for (const item of items) {
        const node = typeof item === "string" ? new FakeText(item) : item;
        node.parentNode = this;
        this.childNodes.push(node);
      }
    }
    getAttribute(name) {
      return this.attributes.has(name) ? this.attributes.get(name) : null;
    }
    setAttribute(name, val) {
      this.attributes.set(name, String(val));
    }
    matches(selector) {
      return selector
        .split(",")
        .map((s) => s.trim())
        .some((s) => {
          if (s.startsWith(".")) return this.classList.contains(s.slice(1));
          if (s === "button") return this.tagName === "BUTTON";
          if (s === "a[href]") return this.tagName === "A" && this.attributes.has("href");
          return this.tagName === s.toUpperCase();
        });
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] ?? null;
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const child of node.childNodes) {
          if (child.nodeType === 1) {
            if (child.matches(selector)) out.push(child);
            walk(child);
          }
        }
      };
      walk(this);
      return out;
    }
  }

  return {
    createElement: (tag) => new FakeElement(tag),
    createDocumentFragment: () => new FakeFragment(),
    FakeText,
  };
}

describe("word-highlight.ts split()", () => {
  it("keeps words accessible without aria-label or aria-hidden and preserves spaces and <strong>", () => {
    const prevDoc = globalThis.document;
    const doc = createFakeDocument();
    globalThis.document = doc;
    try {
      const p = doc.createElement("p");
      const strong = doc.createElement("strong");
      strong.append("Teskill");
      p.append("I build services at ", strong, " every day.");

      const words = split(p);

      assert.equal(p.getAttribute("aria-label"), null);
      const wordSpans = p.querySelectorAll(".mo-w");
      assert.equal(wordSpans.length, 7);
      assert.equal(words.length, 7);
      assert.equal(p.querySelectorAll(".mo-i").length, 0);
      for (const span of wordSpans) {
        assert.equal(span.getAttribute("aria-hidden"), null);
        assert.equal(span.childNodes.length, 1);
        assert.equal(span.childNodes[0].nodeType, 3);
      }

      // Preserves exact readable text with spaces between word spans
      assert.equal(p.textContent, "I build services at Teskill every day.");

      // Preserves <strong> semantic wrapper around Teskill
      const strongChild = p.childNodes.find((n) => n.nodeType === 1 && n.tagName === "STRONG");
      assert.ok(strongChild, "<strong> element should remain intact");
      assert.equal(strongChild.textContent, "Teskill");
    } finally {
      globalThis.document = prevDoc;
    }
  });
});

describe("word-highlight.ts mountWordHighlight()", () => {
  it("marks words .is-on under reduced motion without adding .is-done or data-moment-still", () => {
    const prevDoc = globalThis.document;
    const prevMatchMedia = globalThis.matchMedia;
    const doc = createFakeDocument();
    globalThis.document = doc;
    globalThis.matchMedia = (query) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
    });
    try {
      const section = doc.createElement("section");
      const p = doc.createElement("p");
      const strong = doc.createElement("strong");
      strong.append("Teskill");
      p.append("I build services at ", strong, " daily.");
      section.append(p);

      mountWordHighlight(section);

      assert.equal(section.classList.contains("mo-wh"), true);
      assert.equal(section.dataset.momentMounted, "1");
      assert.equal(section.classList.contains("is-done"), false);
      assert.equal(section.dataset.momentStill, undefined);
      assert.equal(section.getAttribute("data-moment-still"), null);

      const wordSpans = section.querySelectorAll(".mo-w");
      assert.equal(wordSpans.length, 6);
      assert.equal(section.querySelectorAll(".mo-i").length, 0);
      for (const span of wordSpans) {
        assert.equal(span.classList.contains("is-on"), true);
        assert.equal(span.childNodes.length, 1);
        assert.equal(span.childNodes[0].nodeType, 3);
      }
    } finally {
      globalThis.document = prevDoc;
      globalThis.matchMedia = prevMatchMedia;
    }
  });
});
