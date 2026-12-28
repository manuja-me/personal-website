import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isHeadlessCapture, isMotionOff, prefersReducedMotion } from "../src/scripts/motion.ts";

function withGlobal(name, value, fn) {
  const hadOwn = Object.prototype.hasOwnProperty.call(globalThis, name);
  const prevDesc = hadOwn ? Object.getOwnPropertyDescriptor(globalThis, name) : undefined;
  Object.defineProperty(globalThis, name, {
    value,
    configurable: true,
    writable: true,
    enumerable: true,
  });
  try {
    return fn();
  } finally {
    if (hadOwn && prevDesc) {
      Object.defineProperty(globalThis, name, prevDesc);
    } else {
      delete globalThis[name];
    }
  }
}

describe("motion.ts predicates", () => {
  describe("prefersReducedMotion", () => {
    it("returns false when matchMedia is missing or not a function", () => {
      withGlobal("matchMedia", undefined, () => {
        assert.equal(prefersReducedMotion(), false);
      });
      withGlobal("matchMedia", {}, () => {
        assert.equal(prefersReducedMotion(), false);
      });
    });

    it("queries prefers-reduced-motion: reduce and returns its matches value", () => {
      const queries = [];
      withGlobal(
        "matchMedia",
        (q) => {
          queries.push(q);
          return { matches: true };
        },
        () => {
          assert.equal(prefersReducedMotion(), true);
        }
      );
      withGlobal(
        "matchMedia",
        (q) => {
          queries.push(q);
          return { matches: false };
        },
        () => {
          assert.equal(prefersReducedMotion(), false);
        }
      );
      assert.deepEqual(queries, [
        "(prefers-reduced-motion: reduce)",
        "(prefers-reduced-motion: reduce)",
      ]);
    });
  });

  describe("isMotionOff", () => {
    it("returns false when document is missing and no rootEl is provided", () => {
      withGlobal("document", undefined, () => {
        assert.equal(isMotionOff(), false);
      });
    });

    it("checks explicit rootEl dataset.motion === 'off'", () => {
      assert.equal(isMotionOff({ dataset: { motion: "off" } }), true);
      assert.equal(isMotionOff({ dataset: { motion: "live" } }), false);
      assert.equal(isMotionOff({ dataset: { motion: "" } }), false);
      assert.equal(isMotionOff({ dataset: {} }), false);
      assert.equal(isMotionOff({}), false);
      assert.equal(isMotionOff(null), false);
    });

    it("defaults rootEl to globalThis.document?.documentElement", () => {
      withGlobal("document", { documentElement: { dataset: { motion: "off" } } }, () => {
        assert.equal(isMotionOff(), true);
      });
      withGlobal("document", { documentElement: { dataset: { motion: "live" } } }, () => {
        assert.equal(isMotionOff(), false);
      });
    });
  });

  describe("isHeadlessCapture", () => {
    it("returns false when navigator is missing", () => {
      withGlobal("navigator", undefined, () => {
        withGlobal("document", undefined, () => {
          assert.equal(isHeadlessCapture(), false);
        });
      });
    });

    it("returns false for non-headless user agents", () => {
      withGlobal("navigator", { userAgent: "Mozilla/5.0 Chrome/120.0.0.0" }, () => {
        assert.equal(isHeadlessCapture({ dataset: {} }), false);
      });
    });

    it("returns true for HeadlessChrome unless data-motion is 'live'", () => {
      const headlessNav = { userAgent: "Mozilla/5.0 HeadlessChrome/120.0.0.0" };
      withGlobal("navigator", headlessNav, () => {
        assert.equal(isHeadlessCapture({ dataset: {} }), true);
        assert.equal(isHeadlessCapture({ dataset: { motion: "" } }), true);
        assert.equal(isHeadlessCapture({ dataset: { motion: "off" } }), true);
        assert.equal(isHeadlessCapture({ dataset: { motion: "live" } }), false);
      });
    });

    it("defaults rootEl to globalThis.document?.documentElement", () => {
      const headlessNav = { userAgent: "Mozilla/5.0 HeadlessChrome/120.0.0.0" };
      withGlobal("navigator", headlessNav, () => {
        withGlobal("document", { documentElement: { dataset: {} } }, () => {
          assert.equal(isHeadlessCapture(), true);
        });
        withGlobal("document", { documentElement: { dataset: { motion: "live" } } }, () => {
          assert.equal(isHeadlessCapture(), false);
        });
        withGlobal("document", undefined, () => {
          assert.equal(isHeadlessCapture(), true);
        });
      });
    });
  });
});
