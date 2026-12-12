"use client";

import { useState, type CSSProperties, type PointerEvent } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "framer-motion";
import { RotateCcw, Wrench } from "lucide-react";

/** Isometric projection, the hero camera's 45° view. */
const project = (x: number, y: number, z: number): [number, number] => [
  (x - z) * 0.866,
  (x + z) * 0.5 - y,
];

type Kind = "clay" | "belt" | "accent" | "signal";
type Vec = [number, number, number];

interface Box {
  kind: Kind;
  from: Vec;
  to: Vec;
}

const pts = (corners: Vec[]) =>
  corners
    .map(([x, y, z]) =>
      project(x, y, z)
        .map((n) => n.toFixed(2))
        .join(",")
    )
    .join(" ");

/** The three visible faces of a box: top, front-left (+z), front-right (+x). */
function Faces({ kind, from: [x0, y0, z0], to: [x1, y1, z1] }: Box) {
  return (
    <>
      <polygon
        className={`world-${kind}-left`}
        points={pts([
          [x0, y0, z1],
          [x1, y0, z1],
          [x1, y1, z1],
          [x0, y1, z1],
        ])}
      />
      <polygon
        className={`world-${kind}-right`}
        points={pts([
          [x1, y0, z0],
          [x1, y0, z1],
          [x1, y1, z1],
          [x1, y1, z0],
        ])}
      />
      <polygon
        className={`world-${kind}-top`}
        points={pts([
          [x0, y1, z0],
          [x1, y1, z0],
          [x1, y1, z1],
          [x0, y1, z1],
        ])}
      />
    </>
  );
}

const leg = (x: number): Box => ({
  kind: "clay",
  from: [x, -2, 0.75],
  to: [x + 0.35, -0.3, 1.25],
});

/*
 * A production line with a gap in its belt. Boxes are listed back to front,
 * so later ones paint over earlier ones: legs, belts, the alarm light, then
 * whatever rides on top.
 */
const LEGS = [0.4, 3.4, 6.6, 9.6].map(leg);
const BELT_LEFT: Box = { kind: "belt", from: [0, -0.3, 0], to: [4.2, 0.2, 2] };
const BRIDGE: Box = { kind: "belt", from: [4.2, -0.3, 0], to: [6.2, 0.2, 2] };
const BELT_RIGHT: Box = {
  kind: "belt",
  from: [6.2, -0.3, 0],
  to: [10.4, 0.2, 2],
};
const ALARM: Box = {
  kind: "signal",
  from: [3.65, 0.2, 0.05],
  to: [4.05, 0.75, 0.45],
};

/**
 * Every product sits at the head of the line and is carried `dx` along it
 * (the `.status-ride` translate), so a running line only has to animate that
 * one offset. The ride ends `RIDE_LENGTH` along, at the far end of the belt.
 */
const RIDE_START: Pick<Box, "from" | "to"> = {
  from: [0.2, 0.2, 0.5],
  to: [1.2, 1.2, 1.5],
};
export const RIDE_LENGTH = 9;
/** A third of the ride apart, so the running belt stays evenly spaced. */
const BLOCK_DX = RIDE_LENGTH / 2;
const RIDERS: { kind: Kind; dx: number }[] = [
  { kind: "clay", dx: BLOCK_DX - RIDE_LENGTH / 3 },
  { kind: "accent", dx: BLOCK_DX },
  { kind: "clay", dx: BLOCK_DX + RIDE_LENGTH / 3 },
];

/** Where the project block lies, fallen through the gap. */
const FALLEN: Box = {
  kind: "accent",
  from: [4.6, -2, 1.3],
  to: [5.6, -1, 2.3],
};
const FLOOR_SPOT = project(5.1, -2, 1.8);
/** The fallen block, as a screen offset from its place on the line. */
const FLOOR_OFFSET = project(
  FALLEN.from[0] - (RIDE_START.from[0] + BLOCK_DX),
  FALLEN.from[1] - RIDE_START.from[1],
  FALLEN.from[2] - RIDE_START.from[2]
);

const VIEW_BOX = (() => {
  const boxes: Box[] = [
    ...LEGS,
    BELT_LEFT,
    BRIDGE,
    BELT_RIGHT,
    ALARM,
    FALLEN,
    { kind: "clay", ...RIDE_START },
    {
      kind: "clay",
      from: [RIDE_START.from[0] + RIDE_LENGTH, 0.2, 0.5],
      to: [RIDE_START.to[0] + RIDE_LENGTH, 1.2, 1.5],
    },
  ];
  const corners = boxes.flatMap(({ from, to }) =>
    [from[0], to[0]].flatMap((x) =>
      [from[1], to[1]].flatMap((y) =>
        [from[2], to[2]].map((z) => project(x, y, z))
      )
    )
  );
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  const pad = 0.6;
  const minX = Math.min(...xs) - pad;
  const minY = Math.min(...ys) - pad;
  return `${minX} ${minY} ${Math.max(...xs) - minX + pad} ${Math.max(...ys) - minY + pad}`;
})();

type Phase = "stopped" | "lifting" | "running";

/**
 * The 404 and error drawing, and a small toy: the project block has fallen
 * through a gap in the line. Clicking it (or the button) raises a bridge,
 * puts the block back and starts the belt; every product that reaches the
 * end counts as shipped. "Knock it off again" starts over.
 */
export default function StatusLine({ className = "" }: { className?: string }) {
  const [phase, setPhase] = useState<Phase>("stopped");
  const [shipped, setShipped] = useState(0);
  /** Bumped to remount the drawing, so the block falls again. */
  const [round, setRound] = useState(0);
  const reduceMotion = useReducedMotion();

  const tiltX = useSpring(useMotionValue(0), { stiffness: 120, damping: 18 });
  const tiltY = useSpring(useMotionValue(0), { stiffness: 120, damping: 18 });

  const stopped = phase === "stopped";

  const fix = () => {
    if (!stopped) return;
    setPhase(reduceMotion ? "running" : "lifting");
  };
  const knockOff = () => {
    setPhase("stopped");
    setShipped(0);
    setRound((r) => r + 1);
  };

  const tilt = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || reduceMotion) return;
    const rect = event.currentTarget.getBoundingClientRect();
    tiltY.set(((event.clientX - rect.left) / rect.width - 0.5) * 12);
    tiltX.set(((event.clientY - rect.top) / rect.height - 0.5) * -9);
  };
  const untilt = () => {
    tiltX.set(0);
    tiltY.set(0);
  };

  return (
    <div className={`status-line ${className}`} data-phase={phase}>
      <motion.div
        onPointerMove={tilt}
        onPointerLeave={untilt}
        style={{ rotateX: tiltX, rotateY: tiltY, transformPerspective: 900 }}
      >
        <svg
          key={round}
          aria-hidden="true"
          viewBox={VIEW_BOX}
          className="status-art w-full"
          onAnimationIteration={(event) => {
            if (event.animationName === "status-ride") {
              setShipped((n) => n + 1);
            }
          }}
        >
          <g className="status-floor">
            <ellipse
              className="world-still-shadow"
              cx={FLOOR_SPOT[0]}
              cy={FLOOR_SPOT[1]}
              rx={1.1}
              ry={0.4}
            />
            <ellipse
              className="status-ping"
              cx={FLOOR_SPOT[0]}
              cy={FLOOR_SPOT[1]}
              rx={1.1}
              ry={0.4}
            />
          </g>
          {LEGS.map((box, i) => (
            <Faces key={i} {...box} />
          ))}
          <Faces {...BELT_LEFT} />
          <g className="status-bridge">
            <Faces {...BRIDGE} />
          </g>
          <Faces {...BELT_RIGHT} />
          <g className="status-alarm">
            <Faces {...ALARM} />
          </g>
          {RIDERS.map(({ kind, dx }) => {
            const ride = (
              <g
                className="status-ride"
                style={{ "--dx": dx } as CSSProperties}
              >
                {kind === "accent" ? (
                  <g
                    className="status-pick"
                    data-testid="status-block"
                    onClick={fix}
                  >
                    <g className="status-drop">
                      <Faces kind={kind} {...RIDE_START} />
                    </g>
                  </g>
                ) : (
                  <Faces kind={kind} {...RIDE_START} />
                )}
              </g>
            );
            if (kind !== "accent") return <g key={dx}>{ride}</g>;
            // The project block is lifted out of the gap by a spring; the
            // belt starts once it has landed.
            return (
              <motion.g
                key={dx}
                initial={false}
                animate={{
                  x: stopped ? FLOOR_OFFSET[0] : 0,
                  y: stopped ? FLOOR_OFFSET[1] : 0,
                }}
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 170, damping: 15 }
                }
                onAnimationComplete={() =>
                  setPhase((p) => (p === "lifting" ? "running" : p))
                }
              >
                {ride}
              </motion.g>
            );
          })}
        </svg>
      </motion.div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        <span
          role="status"
          className={`status ${stopped ? "status-stopped" : "status-live"}`}
        >
          {stopped ? "Line stopped" : "Line running"}
        </span>
        {shipped > 0 && (
          <span className="text-text-secondary font-mono text-xs tabular-nums">
            {shipped} shipped
          </span>
        )}
        <button
          type="button"
          onClick={stopped ? fix : knockOff}
          className="btn btn-ghost btn-sm"
        >
          {stopped ? (
            <Wrench aria-hidden="true" className="h-4 w-4" />
          ) : (
            <RotateCcw aria-hidden="true" className="h-4 w-4" />
          )}
          {stopped ? "Put it back on the line" : "Knock it off again"}
        </button>
      </div>
    </div>
  );
}
