import type { ReactNode } from "react";

/** Isometric projection, the hero camera's 45° view. */
const project = (x: number, y: number, z: number): [number, number] => [
  (x - z) * 0.866,
  (x + z) * 0.5 - y,
];

type Kind = "clay" | "belt" | "accent" | "signal";

interface Box {
  kind: Kind;
  from: [number, number, number];
  to: [number, number, number];
  drop?: boolean;
}

const pts = (corners: [number, number, number][]) =>
  corners
    .map(([x, y, z]) =>
      project(x, y, z)
        .map((n) => n.toFixed(2))
        .join(",")
    )
    .join(" ");

/** The three visible faces of a box: top, front-left (+z), front-right (+x). */
function faces({ from: [x0, y0, z0], to: [x1, y1, z1] }: Box) {
  return {
    top: pts([
      [x0, y1, z0],
      [x1, y1, z0],
      [x1, y1, z1],
      [x0, y1, z1],
    ]),
    left: pts([
      [x0, y0, z1],
      [x1, y0, z1],
      [x1, y1, z1],
      [x0, y1, z1],
    ]),
    right: pts([
      [x1, y0, z0],
      [x1, y0, z1],
      [x1, y1, z1],
      [x1, y1, z0],
    ]),
  };
}

const leg = (x: number): Box => ({
  kind: "clay",
  from: [x, -2, 0.75],
  to: [x + 0.35, -0.3, 1.25],
});

/**
 * A short production line with a gap in its belt: one clay product rides
 * each side, and the blue project block lies on the floor below the gap.
 * Listed back to front, so later boxes paint over earlier ones.
 */
const SCENE: Box[] = [
  leg(0.4),
  leg(3.4),
  { kind: "belt", from: [0, -0.3, 0], to: [4.2, 0.2, 2] },
  { kind: "clay", from: [1, 0.2, 0.5], to: [2, 1.2, 1.5] },
  { kind: "signal", from: [3.65, 0.2, 0.15], to: [4.05, 0.75, 0.55] },
  { kind: "accent", from: [4.6, -2, 1.3], to: [5.6, -1, 2.3], drop: true },
  leg(6.6),
  leg(9.6),
  { kind: "belt", from: [6.2, -0.3, 0], to: [10.4, 0.2, 2] },
  { kind: "clay", from: [8.2, 0.2, 0.5], to: [9.2, 1.2, 1.5] },
];

function LineArt({ className = "" }: { className?: string }) {
  const all = SCENE.flatMap(({ from, to }) =>
    [from[0], to[0]].flatMap((x) =>
      [from[1], to[1]].flatMap((y) =>
        [from[2], to[2]].map((z) => project(x, y, z))
      )
    )
  );
  const xs = all.map(([x]) => x);
  const ys = all.map(([, y]) => y);
  const pad = 0.6;
  const minX = Math.min(...xs) - pad;
  const minY = Math.min(...ys) - pad;
  const width = Math.max(...xs) - minX + pad;
  const height = Math.max(...ys) - minY + pad;
  const [sx, sy] = project(5.1, -2, 1.8);

  return (
    <svg
      aria-hidden="true"
      viewBox={`${minX} ${minY} ${width} ${height}`}
      className={`status-art ${className}`}
    >
      <ellipse
        className="world-still-shadow"
        cx={sx}
        cy={sy}
        rx={1.1}
        ry={0.4}
      />
      {SCENE.map((box, i) => {
        const f = faces(box);
        return (
          <g key={i} className={box.drop ? "status-drop" : undefined}>
            <polygon className={`world-${box.kind}-left`} points={f.left} />
            <polygon className={`world-${box.kind}-right`} points={f.right} />
            <polygon className={`world-${box.kind}-top`} points={f.top} />
          </g>
        );
      })}
    </svg>
  );
}

interface StatusScreenProps {
  id?: string;
  /** A short code shown above the title, e.g. "404". */
  code: string;
  title: string;
  body: string;
  /** The way out: buttons or links. */
  children: ReactNode;
}

/**
 * 404 and error pages: a world-tinted panel with the explanation and the way
 * out on one side and the broken line on the other.
 */
export default function StatusScreen({
  id,
  code,
  title,
  body,
  children,
}: StatusScreenProps) {
  return (
    <section id={id} className="page-head px-3 pb-16 md:px-5">
      <div
        data-enter=""
        className="contact-panel mx-auto grid max-w-[1240px] items-center gap-10 overflow-hidden rounded-[32px] p-7 md:p-14 lg:grid-cols-[1fr_1.05fr]"
      >
        <div>
          <p className="meta">
            <span>{code}</span>
          </p>
          <h1 className="display-md mt-5 max-w-[13ch]">{title}</h1>
          <p className="text-text-secondary mt-6 max-w-[40ch] text-lg">
            {body}
          </p>
          <div className="mt-9 flex flex-wrap gap-3">{children}</div>
        </div>
        <LineArt className="mx-auto w-full max-w-[520px]" />
      </div>
    </section>
  );
}
