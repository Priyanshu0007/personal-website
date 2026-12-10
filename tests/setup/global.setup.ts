/**
 * Runs before every test file in every Vitest project (Node and jsdom).
 *
 * Only framework boundaries that can never work outside the Next.js runtime
 * are mocked here. Everything else is mocked per test file so each test shows
 * exactly what it isolates.
 */
import { vi } from "vitest";

// `next/cache` needs Next's incremental cache, which does not exist under Vitest.
// The mock runs cached functions directly and records revalidation calls.
vi.mock("next/cache", () => import("@/tests/mocks/next-cache"));
