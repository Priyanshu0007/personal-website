/**
 * The WebGPU scenes take their colours from the Glacier CSS tokens, so the
 * canvas always matches the page (and follows the theme). Keep those tokens
 * plain hex in app/styles/tokens.css.
 */
export type Rgb = readonly [number, number, number];

export interface ScenePalette {
  /** Sky and ground. */
  world: Rgb;
  /** Clay white. */
  clay: Rgb;
  accent: Rgb;
  signal: Rgb;
  /** Ink for dots, shadows and lines. */
  shade: Rgb;
}

/** "#rgb" / "#rrggbb" → 0..1 channels; a soft glacier blue if unreadable. */
export function hexToRgb(hex: string): [number, number, number] {
  const value = hex.trim().replace("#", "");
  const full =
    value.length === 3
      ? value
          .split("")
          .map((c) => c + c)
          .join("")
      : value;
  const n = Number.parseInt(full.slice(0, 6), 16);
  if (!/^[0-9a-f]{6}$/i.test(full.slice(0, 6)) || Number.isNaN(n)) {
    return [0.8, 0.86, 0.9];
  }
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** The current theme's scene colours, read from the root element. */
export function readPalette(): ScenePalette {
  const css = getComputedStyle(document.documentElement);
  const read = (name: string) => hexToRgb(css.getPropertyValue(name));
  return {
    world: read("--color-world"),
    clay: read("--color-clay"),
    accent: read("--color-primary"),
    signal: read("--color-signal"),
    shade: read("--color-world-shade"),
  };
}

/**
 * A computed CSS colour ("rgb(r, g, b)" / "rgba(…)", or hex) → 0..1
 * channels, or null when it isn't one of those.
 */
export function cssColorToRgb(value: string): Rgb | null {
  const text = value.trim();
  if (text.startsWith("#")) return hexToRgb(text);
  const match = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(text);
  if (!match) return null;
  const channel = (n: string | undefined) =>
    Math.min(1, Math.max(0, Number(n) / 255));
  return [channel(match[1]), channel(match[2]), channel(match[3])];
}
