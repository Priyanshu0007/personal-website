/**
 * The "PG" monogram, built from square blocks on a 7×5 grid.
 * The intro loader animates the same blocks in; the navbar shows it still.
 */

const CELL = 10;
const PITCH = 12;
const COLS = 7;
const ROWS = 5;

/** [column, row] of every block. The G's crossbar tip is the accent block. */
const P_BLOCKS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [1, 0],
  [2, 0],
  [0, 1],
  [2, 1],
  [0, 2],
  [1, 2],
  [2, 2],
  [0, 3],
  [0, 4],
];
const G_BLOCKS: ReadonlyArray<readonly [number, number]> = [
  [5, 0],
  [6, 0],
  [4, 1],
  [4, 2],
  [6, 2],
  [4, 3],
  [6, 3],
  [5, 4],
  [6, 4],
];
const ACCENT: readonly [number, number] = [6, 2];

export const MARK_WIDTH = COLS * PITCH - (PITCH - CELL);
export const MARK_HEIGHT = ROWS * PITCH - (PITCH - CELL);

interface Block {
  x: number;
  y: number;
  accent: boolean;
  /** Unit vector from the mark's centre, for the fly-in direction. */
  dx: number;
  dy: number;
  order: number;
}

function buildBlocks(): Block[] {
  const all = [...P_BLOCKS, ...G_BLOCKS];
  const cx = MARK_WIDTH / 2;
  const cy = MARK_HEIGHT / 2;
  return all.map(([col, row], order) => {
    const x = col * PITCH;
    const y = row * PITCH;
    const vx = x + CELL / 2 - cx;
    const vy = y + CELL / 2 - cy;
    const len = Math.hypot(vx, vy) || 1;
    return {
      x,
      y,
      accent: col === ACCENT[0] && row === ACCENT[1],
      dx: vx / len,
      dy: vy / len,
      order,
    };
  });
}

const BLOCKS = buildBlocks();

interface BlockMarkProps {
  className?: string;
  /** Adds the per-block custom properties the intro animation reads. */
  animated?: boolean;
  title?: string;
}

export default function BlockMark({
  className,
  animated = false,
  title,
}: BlockMarkProps) {
  return (
    <svg
      viewBox={`0 0 ${MARK_WIDTH} ${MARK_HEIGHT}`}
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      overflow="visible"
    >
      {BLOCKS.map((block) => (
        <rect
          key={`${block.x}-${block.y}`}
          x={block.x}
          y={block.y}
          width={CELL}
          height={CELL}
          rx={1.5}
          className={block.accent ? "fill-primary" : "fill-current"}
          data-block={animated ? "" : undefined}
          style={
            animated
              ? ({
                  "--i": block.order,
                  "--dx": `${(block.dx * 14).toFixed(2)}px`,
                  "--dy": `${(block.dy * 14).toFixed(2)}px`,
                } as React.CSSProperties)
              : undefined
          }
        />
      ))}
    </svg>
  );
}
