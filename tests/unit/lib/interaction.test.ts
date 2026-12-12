import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { onFirstInteraction } from "@/lib/interaction";

describe("onFirstInteraction", () => {
  it("does nothing on the server", () => {
    const callback = vi.fn();
    expect(() => onFirstInteraction(callback, 10)()).not.toThrow();
    expect(callback).not.toHaveBeenCalled();
  });

  describe("in the browser", () => {
    let target: EventTarget & {
      setTimeout: typeof setTimeout;
      clearTimeout: typeof clearTimeout;
    };

    beforeEach(() => {
      vi.useFakeTimers();
      target = Object.assign(new EventTarget(), {
        setTimeout: globalThis.setTimeout,
        clearTimeout: globalThis.clearTimeout,
      });
      vi.stubGlobal("window", target);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it.each([
      "pointerdown",
      "pointermove",
      "keydown",
      "touchstart",
      "wheel",
      "scroll",
    ])("runs once on the first %s", (type) => {
      const callback = vi.fn();
      onFirstInteraction(callback);
      target.dispatchEvent(new Event(type));
      target.dispatchEvent(new Event("pointerdown"));
      expect(callback).toHaveBeenCalledTimes(1);
    });

    it("falls back to the timeout when nobody interacts", () => {
      const callback = vi.fn();
      onFirstInteraction(callback, 5000);
      vi.advanceTimersByTime(4999);
      expect(callback).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(callback).toHaveBeenCalledTimes(1);
      target.dispatchEvent(new Event("keydown"));
      expect(callback).toHaveBeenCalledTimes(1);
    });

    it("waits indefinitely without a timeout", () => {
      const callback = vi.fn();
      onFirstInteraction(callback);
      vi.advanceTimersByTime(60_000);
      expect(callback).not.toHaveBeenCalled();
    });

    it("can be cancelled", () => {
      const callback = vi.fn();
      const cancel = onFirstInteraction(callback, 100);
      cancel();
      target.dispatchEvent(new Event("pointerdown"));
      vi.advanceTimersByTime(100);
      expect(callback).not.toHaveBeenCalled();
    });

    it("waits for an idle moment when the browser offers one", () => {
      let idleRun: (() => void) | undefined;
      const requestIdleCallback = vi.fn((cb: () => void) => {
        idleRun = cb;
        return 7;
      });
      Object.assign(target, { requestIdleCallback });
      const callback = vi.fn();
      onFirstInteraction(callback);
      target.dispatchEvent(new Event("pointerdown"));
      expect(requestIdleCallback).toHaveBeenCalledWith(expect.any(Function), {
        timeout: 2000,
      });
      expect(callback).not.toHaveBeenCalled();
      idleRun?.();
      expect(callback).toHaveBeenCalledTimes(1);
    });

    it("drops a pending idle run when cancelled", () => {
      let idleRun: (() => void) | undefined;
      const cancelIdleCallback = vi.fn();
      Object.assign(target, {
        requestIdleCallback: (cb: () => void) => {
          idleRun = cb;
          return 3;
        },
        cancelIdleCallback,
      });
      const callback = vi.fn();
      const cancel = onFirstInteraction(callback);
      target.dispatchEvent(new Event("keydown"));
      cancel();
      expect(cancelIdleCallback).toHaveBeenCalledWith(3);
      idleRun?.();
      expect(callback).not.toHaveBeenCalled();
    });
  });
});
