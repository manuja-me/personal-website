import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_COPY_RESET_MS,
  createCopyResetTimer,
  getClipboard,
  writeClipboardText,
} from "../src/lib/clipboard.ts";

describe("clipboard helper", () => {
  it("exports the default 2500ms reset delay", () => {
    assert.equal(DEFAULT_COPY_RESET_MS, 2500);
  });

  describe("getClipboard", () => {
    it("returns the clipboard object when writeText is a function", () => {
      const clipboard = {
        async writeText() {},
      };
      assert.equal(getClipboard({ clipboard }), clipboard);
    });

    it("returns null when navigator or clipboard is missing or writeText is not a function", () => {
      assert.equal(getClipboard(null), null);
      assert.equal(getClipboard({}), null);
      assert.equal(getClipboard({ clipboard: null }), null);
      assert.equal(getClipboard({ clipboard: {} }), null);
      assert.equal(getClipboard({ clipboard: { writeText: "not-a-function" } }), null);
    });

    it("reads globalThis.navigator by default", (t) => {
      const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
      const mockClipboard = {
        async writeText() {},
      };
      Object.defineProperty(globalThis, "navigator", {
        configurable: true,
        value: { clipboard: mockClipboard },
      });
      t.after(() => {
        if (originalDescriptor) {
          Object.defineProperty(globalThis, "navigator", originalDescriptor);
        } else {
          delete globalThis.navigator;
        }
      });

      assert.equal(getClipboard(), mockClipboard);
    });
  });

  describe("writeClipboardText", () => {
    it("writes text and returns 'copied' on success", async () => {
      let written = null;
      const clipboard = {
        async writeText(text) {
          written = text;
        },
      };

      const result = await writeClipboardText("contact@manuja.dev", clipboard);
      assert.equal(result, "copied");
      assert.equal(written, "contact@manuja.dev");
    });

    it("returns 'unavailable' when clipboard is null or lacks writeText", async () => {
      assert.equal(await writeClipboardText("hello", null), "unavailable");
      assert.equal(await writeClipboardText("hello", {}), "unavailable");
    });

    it("returns 'failed' when writeText rejects", async () => {
      const clipboard = {
        async writeText() {
          throw new Error("Permission denied");
        },
      };

      const result = await writeClipboardText("hello", clipboard);
      assert.equal(result, "failed");
    });
  });

  describe("createCopyResetTimer", () => {
    it("invokes onReset after the configured delay", (t) => {
      t.mock.timers.enable({ apis: ["setTimeout"] });
      let resetCount = 0;
      const timer = createCopyResetTimer(() => {
        resetCount += 1;
      });

      timer.schedule();
      t.mock.timers.tick(DEFAULT_COPY_RESET_MS - 1);
      assert.equal(resetCount, 0);

      t.mock.timers.tick(1);
      assert.equal(resetCount, 1);
    });

    it("cancels the pending timer on rapid clicks so only the final reset fires", (t) => {
      t.mock.timers.enable({ apis: ["setTimeout"] });
      let resetCount = 0;
      const timer = createCopyResetTimer(() => {
        resetCount += 1;
      }, 2500);

      timer.schedule();
      t.mock.timers.tick(1500);
      assert.equal(resetCount, 0);

      // Rapid second click restarts the 2500ms window
      timer.schedule();
      t.mock.timers.tick(1500);
      assert.equal(resetCount, 0, "first timer should have been cancelled");

      t.mock.timers.tick(1000);
      assert.equal(resetCount, 1, "only the latest timer should fire");

      t.mock.timers.tick(5000);
      assert.equal(resetCount, 1);
    });

    it("cancels a scheduled reset when cancel() is called explicitly", (t) => {
      t.mock.timers.enable({ apis: ["setTimeout"] });
      let resetCount = 0;
      const timer = createCopyResetTimer(() => {
        resetCount += 1;
      }, 100);

      timer.schedule();
      t.mock.timers.tick(50);
      timer.cancel();
      t.mock.timers.tick(200);
      assert.equal(resetCount, 0);
    });
  });
});
