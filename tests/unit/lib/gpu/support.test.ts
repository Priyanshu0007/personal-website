import { describe, it, expect, vi } from "vitest";
import { hasWebGPU } from "@/lib/gpu/support";

const withGpu = (gpu: unknown) => vi.stubGlobal("navigator", { gpu });

describe("hasWebGPU", () => {
  it("is false without a navigator (server render)", async () => {
    vi.stubGlobal("navigator", undefined);
    await expect(hasWebGPU()).resolves.toBe(false);
  });

  it("is false when the browser has no navigator.gpu", async () => {
    vi.stubGlobal("navigator", {});
    await expect(hasWebGPU()).resolves.toBe(false);
  });

  it("is false when navigator.gpu has no requestAdapter", async () => {
    withGpu({});
    await expect(hasWebGPU()).resolves.toBe(false);
    withGpu(undefined);
    await expect(hasWebGPU()).resolves.toBe(false);
  });

  it("is false when the browser offers no adapter (blocklisted GPU)", async () => {
    const requestAdapter = vi.fn(async () => null);
    withGpu({ requestAdapter });
    await expect(hasWebGPU()).resolves.toBe(false);
    expect(requestAdapter).toHaveBeenCalledOnce();
  });

  it("is false when asking for an adapter throws or rejects", async () => {
    withGpu({
      requestAdapter: () => {
        throw new Error("denied");
      },
    });
    await expect(hasWebGPU()).resolves.toBe(false);

    withGpu({ requestAdapter: async () => Promise.reject(new Error("lost")) });
    await expect(hasWebGPU()).resolves.toBe(false);
  });

  it("is true once a real adapter comes back", async () => {
    withGpu({ requestAdapter: async () => ({ features: new Set() }) });
    await expect(hasWebGPU()).resolves.toBe(true);
  });
});
