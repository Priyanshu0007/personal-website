/**
 * Test double for `next/cache`.
 *
 * - `unstable_cache(fn)` returns `fn` itself, so cached data functions read
 *   straight from the (mocked or in-memory) database on every call.
 * - `revalidatePath` / `revalidateTag` are spies, so tests can check which
 *   routes and tags a mutation invalidates.
 */
import { vi } from "vitest";

export const revalidatePath = vi.fn();
export const revalidateTag = vi.fn();
export const updateTag = vi.fn();
export const refresh = vi.fn();

export const unstable_cache = vi.fn(
  <T extends (...args: never[]) => unknown>(fn: T): T => fn
);

export const unstable_noStore = vi.fn();
export const cacheLife = vi.fn();
export const cacheTag = vi.fn();
