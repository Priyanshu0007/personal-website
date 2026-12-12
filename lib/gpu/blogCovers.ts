/**
 * The blog index's covers. Everything about a cover comes from its
 * article's id, so it looks random but is the same on every visit: the
 * seed (pattern and print texture) and the tone (colour set, and which of
 * its two main colours leads). The one rule on top: a card never shares a
 * colour set with the card beside it or above it. Pure: shared by the
 * WebGPU scene and the CSS gradient shown without it.
 */

/** "01", "02" … "10": the article's number on its card. */
export function plateIndex(position: number): string {
  return String(position + 1).padStart(2, "0");
}

/** FNV-1a: a stable 32-bit hash of any string. */
export function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** An article's cover seed, 0..1. */
export function coverSeed(id: string): number {
  return hashString(id) / 4294967296;
}

/**
 * The cover's angle (degrees) for the CSS gradient shown without WebGPU,
 * so each card still looks a little different.
 */
export function coverAngle(id: string): number {
  return Math.round(coverSeed(id) * 360);
}

export type CoverTone = readonly [string, string, string];

/**
 * Bright colour sets: two main colours and a pale accent each, the
 * electric indigo and coral of the site first. Either main colour can lead
 * (it fills most of the cover), so the twelve leads are spread round the
 * colour wheel. Plain hex: the scene parses them.
 */
export const COVER_TONES: readonly CoverTone[] = [
  ["#3d3dff", "#ff5a5f", "#ffc9a8"],
  ["#0a6cff", "#20d3ee", "#c9f6ff"],
  ["#ff6a1a", "#ffd60a", "#ff3d6e"],
  ["#0fb981", "#4f46e5", "#c4f7d6"],
  ["#6d28d9", "#f472b6", "#fbd0e9"],
  ["#0d9488", "#84cc16", "#ecfccb"],
];

/** How far apart (degrees of hue) neighbouring cards' lead colours keep. */
export const MIN_HUE_GAP = 45;

/** The hue of a "#rrggbb" colour, 0..360. */
export function hueOf(hex: string): number {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const span = max - Math.min(r, g, b);
  if (span === 0) return 0;
  const sector =
    max === r
      ? ((g - b) / span) % 6
      : max === g
        ? (b - r) / span + 2
        : (r - g) / span + 4;
  return (sector * 60 + 360) % 360;
}

/** Shortest distance between two hues, 0..180. */
function hueGap(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
}

/** Every set in both orders: the twelve looks a cover can have. */
const LOOKS: readonly CoverTone[] = COVER_TONES.flatMap(
  ([a, b, c]): CoverTone[] => [
    [a, b, c],
    [b, a, c],
  ]
);

/**
 * Each article's colours, in list order. The id picks one of the twelve
 * looks (from other bits of its hash than the seed uses). The two cards
 * before it (in two columns, the cards beside and above it; in one, the
 * card above) must not share its set or come within `MIN_HUE_GAP` of its
 * lead colour; if they do, it moves on to the next look that passes, so
 * neighbours never look alike.
 */
export function coverTones(ids: readonly string[]): CoverTone[] {
  const picked: number[] = [];
  return ids.map((id, i) => {
    const near = picked.slice(Math.max(0, i - 2), i);
    const start = hashString(`${id}:tone`) % LOOKS.length;
    let pick = start;
    let best = -1;
    for (let k = 0; k < LOOKS.length; k++) {
      const index = (start + k) % LOOKS.length;
      const hue = hueOf(LOOKS[index]![0]);
      // Looks 2n and 2n+1 are the same set.
      const sameSet = near.some((n) => n >> 1 === index >> 1);
      const gap = Math.min(
        180,
        ...near.map((n) => hueGap(hueOf(LOOKS[n]![0]), hue))
      );
      if (!sameSet && gap >= MIN_HUE_GAP) {
        pick = index;
        break;
      }
      // None passes (can't happen with these sets): the farthest other set.
      const score = sameSet ? -1 : gap;
      if (score > best) {
        best = score;
        pick = index;
      }
    }
    picked.push(pick);
    return LOOKS[pick]!;
  });
}
