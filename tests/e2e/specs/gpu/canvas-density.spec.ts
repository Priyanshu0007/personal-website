/**
 * The live WebGPU scenes stay sharp on every kind of screen.
 *
 * Phones used to render these canvases at 1× (the project wall) or even
 * 0.6× (the open-source graph) of their CSS size, so a 3× iPhone stretched
 * each canvas pixel over up to 25 screen pixels and the scenes looked
 * pixelated. The `gpu` project runs Chromium with SwiftShader, a software
 * WebGPU adapter, so the live path (not the SVG fallback) renders here, and
 * each scene's canvas is checked right after it goes live:
 *
 *   - at least ~the ratio `canvasRatio` promises a lite device, allowing
 *     one step of the frame-time governor, and never below 1× (the hero has
 *     its own `heroRatio` and no governor)
 *   - never above the screen's own density, nor past `MAX_PIXEL_RATIO`
 */
import { test, expect } from "@/tests/e2e/fixtures/test";
import { devices, type Page } from "@playwright/test";
import {
  MAX_PIXEL_RATIO,
  canvasRatio,
  heroRatio,
  type CanvasRatioInput,
} from "@/lib/gpu/resolution";

/** `test.use` can't switch browsers inside a file: Chromium for all. */
function chromiumDevice(name: string) {
  const { defaultBrowserType: _browser, ...device } = devices[name]!;
  return device;
}

const SCREENS = [
  { name: "iPhone 15 Pro (3×)", use: chromiumDevice("iPhone 15 Pro") },
  { name: "Pixel 7 (2.625×)", use: chromiumDevice("Pixel 7") },
  { name: "iPad Mini (2×)", use: chromiumDevice("iPad Mini") },
  {
    name: "Retina desktop (2×)",
    use: {
      ...chromiumDevice("Desktop Chrome HiDPI"),
      viewport: { width: 1440, height: 900 },
    },
  },
  {
    name: "Standard desktop (1×)",
    use: {
      ...chromiumDevice("Desktop Chrome"),
      viewport: { width: 1440, height: 900 },
    },
  },
];

/** What every scene but the hero promises. */
const governed = (screen: CanvasRatioInput) => {
  const promised = canvasRatio({ ...screen, lite: true });
  return Math.max(Math.min(1, promised), promised * 0.75);
};

const SCENES = [
  {
    name: "hero production line",
    path: "/",
    canvas: ".world-canvas",
    atLeast: (screen: CanvasRatioInput) => heroRatio({ ...screen, lite: true }),
  },
  {
    name: "project wall",
    path: "/projects",
    canvas: ".wall-canvas",
    // On Linux, SwiftShader's GPU process dies on the wall's first frame
    // ("A valid external Instance reference no longer exists" from
    // onSubmittedWorkDone), so it never goes live on the CI runner. It runs
    // on macOS SwiftShader and on real GPUs; its sizing is `canvasRatio`,
    // which the unit tests cover.
    skipOn: "linux",
  },
  { name: "open-source graph", path: "/", canvas: ".merge-canvas" },
  { name: "hobby windows", path: "/", canvas: ".hobby-canvas" },
  { name: "blog covers", path: "/blogs", canvas: ".cover-canvas" },
  { name: "uses pegboard", path: "/uses", canvas: ".uses-canvas" },
];

async function liveCanvas(page: Page, selector: string, logs: string[]) {
  const canvas = page.locator(selector).first();
  await canvas.scrollIntoViewIfNeeded();
  // `data-live` goes on once the scene has drawn its first frame.
  try {
    await expect(page.locator(`[data-live] ${selector}`).first()).toBeVisible({
      timeout: 20_000,
    });
  } catch (error) {
    // The scenes swallow their own failures (the still stays), so say why.
    const adapter = await page.evaluate(async () => {
      const info = (await navigator.gpu?.requestAdapter())?.info;
      return info
        ? `${info.vendor} ${info.architecture} ${info.description}`
        : "none";
    });
    throw new Error(
      `${selector} never went live (adapter: ${adapter}). Console:\n` +
        (logs.join("\n") || "(nothing)"),
      { cause: error }
    );
  }
  return canvas.evaluate((el: HTMLCanvasElement) => ({
    dpr: window.devicePixelRatio,
    width: el.clientWidth,
    height: el.clientHeight,
    ratio: el.width / Math.max(1, el.clientWidth),
  }));
}

for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test.use(screen.use);

    for (const scene of SCENES) {
      test(`renders the ${scene.name} at the screen's density`, async ({
        page,
      }) => {
        test.skip(
          "skipOn" in scene && process.platform === scene.skipOn,
          `SwiftShader can't run the ${scene.name} on ${process.platform}`
        );
        const logs: string[] = [];
        page.on("console", (message) => {
          const text = message.text();
          // TypeGPU's shader-resolution notes are noise here.
          if (text.includes("[external-omitted]")) return;
          if (message.type() === "warning" || message.type() === "error") {
            logs.push(`${message.type()}: ${text}`);
          }
        });
        await page.goto(scene.path);
        const hasAdapter = await page.evaluate(async () =>
          Boolean(await navigator.gpu?.requestAdapter())
        );
        test.skip(!hasAdapter, "this Chromium has no WebGPU adapter");

        const { dpr, width, height, ratio } = await liveCanvas(
          page,
          scene.canvas,
          logs
        );
        const { atLeast = governed } = scene;
        expect(ratio).toBeGreaterThanOrEqual(
          atLeast({ dpr, width, height }) - 0.01
        );
        expect(ratio).toBeLessThanOrEqual(
          Math.min(dpr, MAX_PIXEL_RATIO) + 0.01
        );
      });
    }
  });
}
