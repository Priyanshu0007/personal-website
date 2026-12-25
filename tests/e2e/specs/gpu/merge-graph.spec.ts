/**
 * The open-source merge graph once its replay is over.
 *
 * From then on only the packets move, so the scene keeps the rest of the
 * graph in a texture and copies it every frame. That picture has to look
 * like the graph, and has to be redrawn when the colours or the size change.
 *
 * SwiftShader can't present to a canvas when headless, so a screenshot shows
 * nothing. `watchGraph` hands the scene a texture of ours in place of the
 * canvas's own, and the specs read the pixels from that.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@/tests/e2e/fixtures/test";

test.use({ viewport: { width: 1440, height: 900 } });

type Rgb = [number, number, number];
/** A place on the graph, 0..1 from the top left. */
type Place = [left: number, top: number];

interface GraphWatch {
  /** Sizes of the resting pictures the scene has made, newest last. */
  pictures: string[];
  /** Colours of the last drawn frame. */
  read(places: Place[]): Promise<Rgb[]>;
}

const watchGraph = (page: Page) =>
  page.addInitScript(() => {
    if (!("gpu" in navigator)) return;
    let device: GPUDevice | null = null;
    let frame: GPUTexture | null = null;
    const watch: GraphWatch = {
      pictures: [],
      async read(places) {
        if (!device || !frame) return [];
        const { width, height, format } = frame;
        const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
        const buffer = device.createBuffer({
          size: bytesPerRow * height,
          usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
        });
        const encoder = device.createCommandEncoder();
        encoder.copyTextureToBuffer(
          { texture: frame },
          { buffer, bytesPerRow },
          [width, height]
        );
        device.queue.submit([encoder.finish()]);
        await buffer.mapAsync(GPUMapMode.READ);
        const bytes = new Uint8Array(buffer.getMappedRange());
        const colours = places.map(([left, top]): Rgb => {
          const x = Math.min(width - 1, Math.floor(left * width));
          const y = Math.min(height - 1, Math.floor(top * height));
          const at = y * bytesPerRow + x * 4;
          const [a, b, c] = [bytes[at]!, bytes[at + 1]!, bytes[at + 2]!];
          return format.startsWith("bgra") ? [c, b, a] : [a, b, c];
        });
        buffer.destroy();
        return colours;
      },
    };
    (window as unknown as { __graph: GraphWatch }).__graph = watch;

    const createTexture = GPUDevice.prototype.createTexture;
    GPUDevice.prototype.createTexture = function (descriptor) {
      // Drawn to and read: on this page only the resting picture is both.
      const both =
        GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING;
      const texture = createTexture.call(this, descriptor);
      if ((descriptor.usage & both) === both) {
        watch.pictures.push(`${texture.width}x${texture.height}`);
      }
      return texture;
    };

    const isGraph = (context: GPUCanvasContext) =>
      (context.canvas as HTMLCanvasElement).classList?.contains("merge-canvas");
    const configure = GPUCanvasContext.prototype.configure;
    GPUCanvasContext.prototype.configure = function (configuration) {
      if (isGraph(this)) device = configuration.device;
      return configure.call(this, configuration);
    };
    const getCurrentTexture = GPUCanvasContext.prototype.getCurrentTexture;
    GPUCanvasContext.prototype.getCurrentTexture = function () {
      if (!isGraph(this) || !device) return getCurrentTexture.call(this);
      const { width, height } = this.canvas;
      if (frame?.width !== width || frame.height !== height) {
        frame = createTexture.call(device, {
          size: [width, height],
          format: navigator.gpu.getPreferredCanvasFormat(),
          usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
        });
      }
      return frame;
    };
  });

/**
 * The centre of every merge node, a stretch of the owner's line and a spot
 * of open background, as drawn in the last frame.
 */
const graphColours = (page: Page) =>
  page.locator(".merge-plot").evaluate(async (plot) => {
    const { __graph } = window as unknown as { __graph: GraphWatch };
    const percent = (value: string) => parseFloat(value) / 100;
    const nodes = [...plot.querySelectorAll<HTMLElement>(".merge-node")].map(
      ({ style }): Place => [percent(style.left), percent(style.top)]
    );
    const you = plot.querySelector<HTMLElement>(".merge-you")!;
    const [line, background, ...centres] = await __graph.read([
      [0.1, percent(you.style.top)],
      [0.1, 0.97],
      ...nodes,
    ]);
    return { line, background, centres };
  });

/** Every merge has its bright dot, on an otherwise dark panel. */
const expectGraph = (page: Page) =>
  expect(async () => {
    const { background, centres } = await graphColours(page);
    expect(centres.length).toBeGreaterThan(0);
    for (const centre of centres) {
      expect(Math.min(...centre)).toBeGreaterThan(150);
    }
    expect(Math.max(...background!)).toBeLessThan(90);
  }).toPass({ timeout: 10_000 });

/** Waits until the graph is copied from a picture of its present size. */
const expectResting = (page: Page) =>
  // Compared together: the governor may change the size while we wait.
  expect
    .poll(
      () =>
        page.locator(".merge-canvas").evaluate((el: HTMLCanvasElement) => {
          const { __graph } = window as unknown as { __graph: GraphWatch };
          return __graph.pictures.at(-1) === `${el.width}x${el.height}`;
        }),
      { timeout: 60_000 }
    )
    .toBe(true);

test("keeps its look, colours and sharpness after the replay", async ({
  page,
}) => {
  // The replay runs on the scene's clock, which a slow GPU stretches.
  test.setTimeout(120_000);
  await watchGraph(page);
  await page.goto("/");
  const hasAdapter = await page.evaluate(async () =>
    Boolean(await navigator.gpu?.requestAdapter())
  );
  test.skip(!hasAdapter, "this Chromium has no WebGPU adapter");

  const canvas = page.locator(".merge-canvas");
  await canvas.scrollIntoViewIfNeeded();
  await expect(page.locator(".merge-plot[data-live]")).toBeVisible({
    timeout: 20_000,
  });

  await expectResting(page);
  await expectGraph(page);
  const { line } = await graphColours(page);

  // The theme brings another accent, so the owner's line changes colour.
  await page
    .locator("header")
    .getByRole("button", { name: "Toggle Theme" })
    .click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect
    .poll(async () => (await graphColours(page)).line)
    .not.toEqual(line);
  await expectGraph(page);

  // A new size needs a new picture, or the graph would be stretched.
  const width = await canvas.evaluate((el: HTMLCanvasElement) => el.width);
  await page.setViewportSize({ width: 1100, height: 900 });
  await expect
    .poll(() => canvas.evaluate((el: HTMLCanvasElement) => el.width))
    .not.toBe(width);
  await canvas.scrollIntoViewIfNeeded();
  await expectResting(page);
  await expectGraph(page);
});
