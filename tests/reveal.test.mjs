import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { initReveals } from "../public/assets/motion/reveal.js";

function makeClassList() {
  const set = new Set();
  return {
    add: (...names) => names.forEach((n) => set.add(n)),
    remove: (...names) => names.forEach((n) => set.delete(n)),
    contains: (name) => set.has(name),
    get values() {
      return [...set];
    },
  };
}

function makeEl(parentElement = null, dataset = {}) {
  const styles = new Map();
  return {
    parentElement,
    dataset: { ...dataset },
    classList: makeClassList(),
    style: {
      setProperty: (k, v) => styles.set(k, v),
      getPropertyValue: (k) => styles.get(k) ?? "",
    },
  };
}

function makeRoot(els, rootDataset = {}) {
  const rootEl = { dataset: { ...rootDataset }, classList: makeClassList() };
  return {
    documentElement: rootEl,
    querySelectorAll: (sel) => (sel === "[data-reveal]" ? els : []),
    rootEl,
  };
}

function makeFakeObserver() {
  const instances = [];
  class FakeIO {
    constructor(cb, options) {
      this.cb = cb;
      this.options = options;
      this.observed = [];
      this.unobserved = [];
      this.disconnected = false;
      instances.push(this);
    }
    observe(el) {
      this.observed.push(el);
    }
    unobserve(el) {
      this.unobserved.push(el);
    }
    disconnect() {
      this.disconnected = true;
    }
    emit(entries) {
      this.cb(entries);
    }
  }
  return { FakeIO, instances };
}

describe("initReveals", () => {
  it("immediately reveals elements when reduced is true", () => {
    const p = {};
    const els = [makeEl(p), makeEl(p)];
    const root = makeRoot(els);
    const { FakeIO, instances } = makeFakeObserver();

    const res = initReveals(root, {
      reduced: true,
      shot: false,
      motionOff: false,
      Observer: FakeIO,
    });

    assert.equal(res.count, 2);
    assert.equal(res.immediate, true);
    assert.equal(instances.length, 0);
    assert.equal(root.rootEl.classList.contains("m-reveal-ready"), false);
    for (const el of els) {
      assert.equal(el.classList.contains("is-revealed"), true);
      assert.equal(el.dataset.revealInit, "1");
    }
    assert.doesNotThrow(() => res.destroy());
  });

  it("immediately reveals elements when shot, motionOff, or Observer is missing", () => {
    const { FakeIO } = makeFakeObserver();
    for (const opts of [
      { reduced: false, shot: true, motionOff: false, Observer: FakeIO },
      { reduced: false, shot: false, motionOff: true, Observer: FakeIO },
      { reduced: false, shot: false, motionOff: false, Observer: null },
    ]) {
      const el = makeEl({});
      const root = makeRoot([el]);
      const res = initReveals(root, opts);
      assert.equal(res.immediate, true);
      assert.equal(res.count, 1);
      assert.equal(el.classList.contains("is-revealed"), true);
      assert.equal(root.rootEl.classList.contains("m-reveal-ready"), false);
    }
  });

  it("observes elements with expected options, reveals on intersect, unobserves, and disconnects", () => {
    const p = {};
    const a = makeEl(p);
    const b = makeEl(p);
    const root = makeRoot([a, b]);
    const { FakeIO, instances } = makeFakeObserver();

    const res = initReveals(root, {
      reduced: false,
      shot: false,
      motionOff: false,
      Observer: FakeIO,
    });

    assert.equal(res.count, 2);
    assert.equal(res.immediate, false);
    assert.equal(root.rootEl.classList.contains("m-reveal-ready"), true);
    assert.equal(instances.length, 1);

    const io = instances[0];
    assert.deepEqual(io.options, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    assert.deepEqual(io.observed, [a, b]);
    assert.equal(a.classList.contains("is-revealed"), false);
    assert.equal(b.classList.contains("is-revealed"), false);

    io.emit([
      { target: a, isIntersecting: false },
      { target: b, isIntersecting: true },
    ]);
    assert.equal(a.classList.contains("is-revealed"), false);
    assert.equal(b.classList.contains("is-revealed"), true);
    assert.deepEqual(io.unobserved, [b]);

    res.destroy();
    assert.equal(io.disconnected, true);
  });

  it("staggers siblings per parent and caps at maxStagger", () => {
    const p1 = {};
    const p2 = {};
    const p1Els = Array.from({ length: 4 }, () => makeEl(p1));
    const p2Els = [makeEl(p2), makeEl(p2)];
    const root = makeRoot([...p1Els, ...p2Els]);
    const { FakeIO } = makeFakeObserver();

    initReveals(root, {
      reduced: false,
      shot: false,
      motionOff: false,
      Observer: FakeIO,
      staggerMs: 50,
      maxStagger: 2,
    });

    assert.deepEqual(
      p1Els.map((e) => e.style.getPropertyValue("--reveal-delay")),
      ["0ms", "50ms", "100ms", "100ms"]
    );
    assert.deepEqual(
      p2Els.map((e) => e.style.getPropertyValue("--reveal-delay")),
      ["0ms", "50ms"]
    );
  });

  it("honors explicit data-reveal-delay (numeric and with units) and ignores empty", () => {
    const p = {};
    const a = makeEl(p, { revealDelay: "180" });
    const b = makeEl(p, { revealDelay: "0.25s" });
    const c = makeEl(p, { revealDelay: "0" });
    const d = makeEl(p, { revealDelay: "" });
    const root = makeRoot([a, b, c, d]);

    initReveals(root, {
      reduced: true,
      shot: false,
      motionOff: false,
      staggerMs: 50,
      maxStagger: 6,
    });

    assert.equal(a.style.getPropertyValue("--reveal-delay"), "180ms");
    assert.equal(b.style.getPropertyValue("--reveal-delay"), "0.25s");
    assert.equal(c.style.getPropertyValue("--reveal-delay"), "0ms");
    assert.equal(d.style.getPropertyValue("--reveal-delay"), "150ms");
  });

  it("is idempotent and skips already initialized elements", () => {
    const p = {};
    const a = makeEl(p);
    const b = makeEl(p);
    const els = [a, b];
    const root = makeRoot(els);
    const { FakeIO, instances } = makeFakeObserver();

    const first = initReveals(root, {
      reduced: false,
      shot: false,
      motionOff: false,
      Observer: FakeIO,
    });
    assert.equal(first.count, 2);
    assert.equal(b.style.getPropertyValue("--reveal-delay"), "50ms");

    // Second call with no new elements
    const second = initReveals(root, {
      reduced: false,
      shot: false,
      motionOff: false,
      Observer: FakeIO,
    });
    assert.equal(second.count, 0);
    assert.equal(instances.length, 1);

    // Mutate delay check and add a new element
    a.style.setProperty("--reveal-delay", "999ms");
    const c = makeEl(p);
    els.push(c);
    const third = initReveals(root, {
      reduced: false,
      shot: false,
      motionOff: false,
      Observer: FakeIO,
    });
    assert.equal(third.count, 1);
    assert.equal(a.style.getPropertyValue("--reveal-delay"), "999ms");
    assert.equal(instances.length, 2);
    assert.deepEqual(instances[1].observed, [c]);
  });

  it("handles minimal fake DOM with default opts in Node without throwing", () => {
    const el = makeEl({});
    const root = makeRoot([el], { motion: "off" });
    const res = initReveals(root);
    assert.equal(res.count, 1);
    assert.equal(res.immediate, true);
    assert.equal(el.classList.contains("is-revealed"), true);
  });

  it("returns count 0 cleanly when no [data-reveal] elements exist", () => {
    const root = makeRoot([]);
    const { FakeIO, instances } = makeFakeObserver();
    const res = initReveals(root, {
      reduced: false,
      shot: false,
      motionOff: false,
      Observer: FakeIO,
    });
    assert.equal(res.count, 0);
    assert.equal(instances.length, 0);
    assert.equal(root.rootEl.classList.contains("m-reveal-ready"), false);
    assert.doesNotThrow(() => res.destroy());
  });

  it("reveals and unobserves [data-reveal] elements on focusin and cleans up listener on destroy", () => {
    const listeners = new Map();
    const container = makeEl(null);
    container.closest = (sel) => (sel === "[data-reveal]" ? container : null);
    const childButton = {
      parentElement: container,
      closest: (sel) => (sel === "[data-reveal]" ? container : null),
    };
    const directControl = makeEl(null);
    directControl.closest = (sel) => (sel === "[data-reveal]" ? directControl : null);

    const root = {
      ...makeRoot([container, directControl]),
      addEventListener(type, fn) {
        listeners.set(type, fn);
      },
      removeEventListener(type, fn) {
        if (listeners.get(type) === fn) listeners.delete(type);
      },
    };
    const { FakeIO, instances } = makeFakeObserver();

    const res = initReveals(root, {
      reduced: false,
      shot: false,
      motionOff: false,
      Observer: FakeIO,
    });

    assert.equal(listeners.has("focusin"), true);
    const onFocusIn = listeners.get("focusin");
    const io = instances[0];

    // Focus inside a [data-reveal] container
    onFocusIn({ target: childButton });
    assert.equal(container.classList.contains("is-revealed"), true);
    assert.deepEqual(io.unobserved, [container]);

    // Focus directly on a [data-reveal] control
    onFocusIn({ target: directControl });
    assert.equal(directControl.classList.contains("is-revealed"), true);
    assert.deepEqual(io.unobserved, [container, directControl]);

    // Subsequent focusin on already revealed element does not unobserve again
    onFocusIn({ target: childButton });
    assert.equal(io.unobserved.length, 2);

    res.destroy();
    assert.equal(listeners.has("focusin"), false);
  });
});
