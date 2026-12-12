/**
 * The `test` and `expect` every spec imports:
 *
 *   import { test, expect } from "@/tests/e2e/fixtures/test";
 *
 * Fixtures:
 *   network      (auto)  keeps the browser off the internet: serves images,
 *                        the PDF engine, the resume and the Clarity script
 *                        locally, and blocks every other external request
 *   pageErrors   (auto)  fails the test on any uncaught exception in the page.
 *                        Opt out with `test.use({ allowPageErrors: true })`.
 *   skipIntro    (auto)  marks the session as having seen the landing intro,
 *                        so specs never wait on the loader. A spec about the
 *                        intro opts back in with `test.use({ playIntro: true })`.
 *   services             control API of the mock services (emails, SQL)
 *   clarity              reads the Clarity calls the page made
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  test as base,
  expect,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { PIXEL_PNG, RESUME_PDF } from "@/tests/e2e/support/assets";
import { RESUME_URL } from "@/tests/e2e/support/constants";
import { ServicesClient } from "@/tests/e2e/support/services-client";
import { INTRO_SESSION_KEY } from "@/lib/intro";

export type ClarityCall = [string, ...string[]];

export class ClaritySpy {
  constructor(private readonly page: Page) {}

  /** Every call made to `window.clarity`, in order (the snippet's queue). */
  async calls(): Promise<ClarityCall[]> {
    return this.page.evaluate(() => {
      const clarity = (
        window as unknown as { clarity?: { q?: ArrayLike<unknown>[] } }
      ).clarity;
      return (clarity?.q ?? []).map(
        (args) => Array.from(args).map(String) as ClarityCall
      );
    });
  }

  /** Names of the custom events sent with `clarity("event", name)`. */
  async events(): Promise<string[]> {
    return (await this.calls())
      .filter(([kind]) => kind === "event")
      .map(([, name]) => name!);
  }

  /** Custom tags set with `clarity("set", key, value)`, latest value wins. */
  async tags(): Promise<Record<string, string>> {
    return Object.fromEntries(
      (await this.calls())
        .filter(([kind]) => kind === "set")
        .map(([, key, value]) => [key, value])
    );
  }
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/** Maps `cdn.jsdelivr.net/npm/@embedpdf/<pkg>@<version>/<file>` to node_modules. */
function localEmbedPdfFile(url: URL): string | null {
  const match = url.pathname.match(/^\/npm\/@embedpdf\/([^@/]+)@[^/]+\/(.+)$/);
  if (!match) return null;
  const file = resolve(
    process.cwd(),
    "node_modules/@embedpdf",
    match[1]!,
    match[2]!
  );
  return existsSync(file) ? file : null;
}

async function installNetworkStubs(context: BrowserContext, blocked: string[]) {
  // Routes registered later take precedence, so the catch-all goes first.
  await context.route(
    (url) => !LOCAL_HOSTS.has(url.hostname),
    (route) => {
      blocked.push(route.request().url());
      return route.abort("blockedbyclient");
    }
  );

  await context.route("https://cdn.jsdelivr.net/npm/@embedpdf/**", (route) => {
    const file = localEmbedPdfFile(new URL(route.request().url()));
    return file
      ? route.fulfill({ path: file })
      : route.fulfill({ status: 404 });
  });

  await context.route("https://www.clarity.ms/**", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: "/* clarity stub */",
    })
  );

  await context.route(RESUME_URL, (route) =>
    route.fulfill({
      contentType: "application/pdf",
      headers: { "access-control-allow-origin": "*" },
      body: RESUME_PDF,
    })
  );

  await context.route(/\/_next\/image\?/, (route) =>
    route.fulfill({ contentType: "image/png", body: PIXEL_PNG })
  );
}

interface Fixtures {
  allowPageErrors: boolean;
  playIntro: boolean;
  skipIntro: void;
  network: string[];
  pageErrors: Error[];
  services: ServicesClient;
  clarity: ClaritySpy;
}

export const test = base.extend<Fixtures>({
  allowPageErrors: [false, { option: true }],
  playIntro: [false, { option: true }],

  skipIntro: [
    async ({ context, playIntro }, provide) => {
      if (!playIntro) {
        await context.addInitScript((key) => {
          try {
            sessionStorage.setItem(key, "1");
          } catch {}
        }, INTRO_SESSION_KEY);
      }
      await provide();
    },
    { auto: true },
  ],

  network: [
    async ({ context }, provide, testInfo) => {
      const blocked: string[] = [];
      await installNetworkStubs(context, blocked);
      await provide(blocked);
      if (blocked.length > 0) {
        testInfo.annotations.push({
          type: "blocked-external-requests",
          description: [...new Set(blocked)].join("\n"),
        });
      }
    },
    { auto: true },
  ],

  pageErrors: [
    async ({ page, allowPageErrors }, provide) => {
      const errors: Error[] = [];
      page.on("pageerror", (error) => errors.push(error));
      await provide(errors);
      if (!allowPageErrors) {
        expect(
          errors.map((e) => e.message),
          "uncaught errors in the page"
        ).toEqual([]);
      }
    },
    { auto: true },
  ],

  services: async ({ request }, provide) => {
    await provide(new ServicesClient(request));
  },

  clarity: async ({ page }, provide) => {
    await provide(new ClaritySpy(page));
  },
});

export { expect };

/**
 * Reloads `url` until `assertion` passes. Content updated through the admin
 * is revalidated stale-while-revalidate, so the first request after a change
 * can still serve the old page.
 */
export async function expectEventually(
  page: Page,
  url: string,
  assertion: () => Promise<void>,
  timeout = 20_000
) {
  await expect(async () => {
    await page.goto(url);
    await assertion();
  }).toPass({ timeout, intervals: [250, 500, 1000, 2000] });
}

/** A unique, URL-safe suffix for content a test creates. */
export function uniqueId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
