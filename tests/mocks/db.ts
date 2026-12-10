/**
 * Chainable test double for the Drizzle `db` object (UNIT tests only).
 *
 * Integration tests use a real in-memory Postgres instead
 * (tests/helpers/test-db.ts).
 *
 * Every builder call (`db.select().from().where()...`) returns the same
 * chain. The chain is awaitable and resolves to the next queued result for
 * that operation, so tests can script what the database returns:
 *
 *   vi.mock("@/db", () => import("@/tests/mocks/db").then((m) => ({ db: m.dbMock.db })));
 *   import { dbMock } from "@/tests/mocks/db";
 *
 *   beforeEach(() => dbMock.reset());
 *   dbMock.queueResult("select", [row1, row2]);
 *   dbMock.queueError("insert", new Error("unique violation"));
 *
 *   expect(dbMock.lastChain("update").set).toHaveBeenCalledWith({ hide: true });
 */
import { vi, type Mock } from "vitest";

export type DbOperation = "select" | "insert" | "update" | "delete";

const CHAIN_METHODS = [
  "from",
  "where",
  "limit",
  "offset",
  "orderBy",
  "groupBy",
  "innerJoin",
  "leftJoin",
  "values",
  "set",
  "returning",
  "onConflictDoNothing",
  "onConflictDoUpdate",
] as const;

type ChainMethod = (typeof CHAIN_METHODS)[number];

export type QueryChain = { [K in ChainMethod]: Mock } & PromiseLike<unknown>;

type QueuedResult =
  | { kind: "value"; value: unknown }
  | { kind: "error"; error: unknown };

function createQueryChain(result: QueuedResult): QueryChain {
  const chain = {} as QueryChain;
  for (const method of CHAIN_METHODS) {
    chain[method] = vi.fn(() => chain);
  }
  const promise = () =>
    result.kind === "error"
      ? Promise.reject(result.error)
      : Promise.resolve(result.value);
  (chain as { then: PromiseLike<unknown>["then"] }).then = (
    onFulfilled,
    onRejected
  ) => promise().then(onFulfilled, onRejected);
  return chain;
}

function createMockDb() {
  const queues: Record<DbOperation, QueuedResult[]> = {
    select: [],
    insert: [],
    update: [],
    delete: [],
  };
  const chains: Record<DbOperation, QueryChain[]> = {
    select: [],
    insert: [],
    update: [],
    delete: [],
  };

  const defaultResult = (op: DbOperation): QueuedResult => ({
    kind: "value",
    value: op === "select" ? [] : undefined,
  });

  const operation = (op: DbOperation) =>
    vi.fn((..._args: unknown[]) => {
      const chain = createQueryChain(queues[op].shift() ?? defaultResult(op));
      chains[op].push(chain);
      return chain;
    });

  const db = {
    select: operation("select"),
    insert: operation("insert"),
    update: operation("update"),
    delete: operation("delete"),
  };

  return {
    db,
    /** Queue one result per call, in order, for the given operation. */
    queueResult(op: DbOperation, ...results: unknown[]) {
      queues[op].push(
        ...results.map((value): QueuedResult => ({ kind: "value", value }))
      );
    },
    /** Make the next call of the given operation reject with `error`. */
    queueError(op: DbOperation, error: unknown) {
      queues[op].push({ kind: "error", error });
    },
    /** All chains created for an operation, in call order. */
    chains,
    /** The most recent chain created for an operation. */
    lastChain(op: DbOperation): QueryChain {
      const chain = chains[op].at(-1);
      if (!chain) throw new Error(`db.${op}() was never called`);
      return chain;
    },
    reset() {
      for (const op of Object.keys(queues) as DbOperation[]) {
        queues[op] = [];
        chains[op] = [];
      }
    },
  };
}

/** Shared singleton: the `@/db` mock and the test file see the same instance. */
export const dbMock = createMockDb();

/**
 * Replaces Drizzle's SQL operators with plain objects so tests can assert on
 * WHERE clauses:
 *
 *   vi.mock("drizzle-orm", async (importOriginal) =>
 *     (await import("@/tests/mocks/db")).withInspectableOperators(await importOriginal())
 *   );
 *   expect(chain.where).toHaveBeenCalledWith({ op: "eq", column: projects.id, value: 7 });
 */
export function withInspectableOperators<T extends object>(actual: T) {
  return {
    ...actual,
    eq: vi.fn((column: unknown, value: unknown) => ({
      op: "eq",
      column,
      value,
    })),
    and: vi.fn((...conditions: unknown[]) => ({ op: "and", conditions })),
  };
}
