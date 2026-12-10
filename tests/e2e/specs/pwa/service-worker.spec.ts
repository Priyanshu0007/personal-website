/**
 * PWA: the production build registers the service worker, which precaches
 * the app shell. This file re-enables service workers, which the rest of the
 * suite blocks so that network stubs stay in control.
 */
import { test, expect } from "@/tests/e2e/fixtures/test";

test.use({ serviceWorkers: "allow" });

test("sw.js is served as JavaScript", async ({ request }) => {
  const res = await request.get("/sw.js");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("javascript");
  expect(await res.text()).toContain('addEventListener("install"');
});

test("the service worker registers and precaches the app shell", async ({
  page,
  context,
}) => {
  const workerPromise = context.waitForEvent("serviceworker");
  await page.goto("/");
  const worker = await workerPromise;
  expect(new URL(worker.url()).pathname).toBe("/sw.js");

  await expect
    .poll(() =>
      page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        return registration?.active?.state ?? null;
      })
    )
    .toBe("activated");

  const cached = await page.evaluate(async () => {
    const names = await caches.keys();
    const urls: string[] = [];
    for (const name of names) {
      const cache = await caches.open(name);
      urls.push(...(await cache.keys()).map((r) => new URL(r.url).pathname));
    }
    return urls;
  });
  expect(cached).toEqual(
    expect.arrayContaining(["/", "/icon.svg", "/manifest.webmanifest"])
  );
});
