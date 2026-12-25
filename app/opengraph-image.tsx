import { ImageResponse } from "next/og";
import { getPersonalData } from "@/lib/data";
import {
  buildStill,
  buildWorld,
  type BoxKind,
  type FaceShade,
} from "@/lib/gpu/worldLayout";

/**
 * The link preview for every page without a picture of its own
 * (`seo.ogImage` in data/personal.json points here): the hero's production
 * line beside the name.
 */
const personal = getPersonalData();

export const alt = `${personal.name} — ${personal.title}`;
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

// The image renderer can't read CSS: these are the light theme's tokens
// (app/styles/tokens.css), mixed the way app/styles/hero.css mixes them.
const WORLD = "#cfe0ea";
const WORLD_SHADE = "#7f97ab";
const CLAY = "#f4f8fb";
const PRIMARY = "#2e3bff";
const SIGNAL = "#ff5a5f";
const TEXT = "#0a0b1f";
const TEXT_SECONDARY = "#3b4160";

/** CSS `color-mix(in srgb, a percent%, b)` for six-digit hex colours. */
function mix(a: string, percent: number, b: string): string {
  const channel = (hex: string, i: number) =>
    parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const mixed = [0, 1, 2].map((i) =>
    Math.round(
      (channel(a, i) * percent + channel(b, i) * (100 - percent)) / 100
    )
  );
  return `rgb(${mixed.join(",")})`;
}

const CLAY_SIDES = {
  left: mix(CLAY, 80, WORLD_SHADE),
  right: mix(CLAY, 64, WORLD_SHADE),
};
const LAMP = mix(SIGNAL, 38, "#fff8e6");

const FACES: Record<BoxKind, Record<FaceShade, string>> = {
  clay: { top: CLAY, ...CLAY_SIDES },
  tower: { top: CLAY, ...CLAY_SIDES },
  belt: { top: mix(CLAY, 50, WORLD_SHADE), ...CLAY_SIDES },
  accent: {
    top: PRIMARY,
    left: mix(PRIMARY, 82, "#000000"),
    right: mix(PRIMARY, 68, "#000000"),
  },
  signal: {
    top: SIGNAL,
    left: mix(SIGNAL, 84, "#000000"),
    right: mix(SIGNAL, 70, "#000000"),
  },
  lamp: { top: LAMP, left: LAMP, right: LAMP },
};

function productionLine(): string {
  const still = buildStill(buildWorld(), size.width, size.height);
  const shadows = still.shadows
    .map((points) => `<polygon points="${points}"/>`)
    .join("");
  const faces = still.faces
    .map(
      ({ points, kind, shade }) =>
        `<polygon points="${points}" fill="${FACES[kind][shade]}"/>`
    )
    .join("");
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}" viewBox="0 0 ${size.width} ${size.height}">` +
    `<g fill="${WORLD_SHADE}" opacity="0.3">${shadows}</g>${faces}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

export default function Image() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        backgroundColor: WORLD,
        color: TEXT,
      }}
    >
      <img
        src={productionLine()}
        alt=""
        width={size.width}
        height={size.height}
        style={{ position: "absolute", top: 0, left: 420 }}
      />
      {/* Clears the drawing from behind the text. */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: 640,
          height: "100%",
          backgroundImage: `linear-gradient(90deg, ${WORLD} 86%, rgba(207, 224, 234, 0) 100%)`,
        }}
      />
      <div
        style={{
          position: "relative",
          width: 600,
          height: "100%",
          padding: "64px 0 64px 72px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            width: 72,
            height: 72,
            borderRadius: 18,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: PRIMARY,
            color: "#ffffff",
            fontSize: 32,
            letterSpacing: -2,
          }}
        >
          {personal.shortName}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 88, lineHeight: 1, letterSpacing: -4 }}>
            {personal.name}
          </div>
          <div style={{ fontSize: 32, color: TEXT_SECONDARY }}>
            {personal.title}
          </div>
        </div>
        <div style={{ fontSize: 24, color: TEXT_SECONDARY }}>
          {new URL(personal.seo.siteUrl).host}
        </div>
      </div>
    </div>,
    size
  );
}
