import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { split } from "../public/assets/moments/lib.js";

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
        contains: (name) => this._className.split(/\s+/).includes(name),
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
          if (s === "button") return this.tagName === "BUTTON";
          if (s === "a[href]") return this.tagName === "A" && this.attributes.has("href");
          return false;
        });
    }
    querySelectorAll(selector) {
      const out = [];
      const cls = selector.startsWith(".") ? selector.slice(1) : null;
      const walk = (node) => {
        for (const child of node.childNodes) {
          if (child.nodeType === 1) {
            if (cls && child.classList.contains(cls)) out.push(child);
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

describe("moments/lib.js split()", () => {
  it("keeps words accessible without aria-label or aria-hidden and preserves spaces and <strong>", () => {
    const prevDoc = globalThis.document;
    const doc = createFakeDocument();
    globalThis.document = doc;
    try {
      const p = doc.createElement("p");
      const strong = doc.createElement("strong");
      strong.append("Teskill");
      p.append("I build services at ", strong, " every day.");

      const inners = split(p, "words");

      assert.equal(p.getAttribute("aria-label"), null);
      const wordSpans = p.querySelectorAll(".mo-w");
      assert.equal(wordSpans.length, 7);
      assert.equal(inners.length, 7);
      for (const span of wordSpans) {
        assert.equal(span.getAttribute("aria-hidden"), null);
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

  it("hides .mo-w spans when unit is 'chars' without adding aria-label to generic container", () => {
    const prevDoc = globalThis.document;
    const doc = createFakeDocument();
    globalThis.document = doc;
    try {
      const p = doc.createElement("p");
      p.append("Hi");

      split(p, "chars");

      assert.equal(p.getAttribute("aria-label"), null);
      const wordSpans = p.querySelectorAll(".mo-w");
      assert.equal(wordSpans.length, 1);
      assert.equal(wordSpans[0].getAttribute("aria-hidden"), "true");
    } finally {
      globalThis.document = prevDoc;
    }
  });
});
