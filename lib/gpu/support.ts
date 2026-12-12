/**
 * True when this browser can actually run WebGPU here. `navigator.gpu`
 * alone isn't enough: many browsers expose it with no usable adapter (a
 * blocklisted GPU, headless or software rendering). Checking first keeps
 * those visitors from downloading TypeGPU and the scene code for nothing.
 */
export async function hasWebGPU(): Promise<boolean> {
  if (typeof navigator === "undefined" || !("gpu" in navigator)) return false;
  try {
    const gpu = navigator.gpu as GPU | undefined;
    if (typeof gpu?.requestAdapter !== "function") return false;
    return (await gpu.requestAdapter()) !== null;
  } catch {
    return false;
  }
}
