"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import {
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { usePrefersReducedMotion } from "@/lib/hooks/usePrefersReducedMotion";
import type { QuestionsData } from "@/types";

interface QuestionsPanelProps {
  data: QuestionsData;
  photoUrl: string;
}

const DEPTHS = [14, -10, 22, -18, 8, -24, 18, -6, 26, -14];

const ramp = (p: number, from: number, to: number) =>
  Math.min(Math.max((p - from) / (to - from), 0), 1);

/** Scroll progress over which the brackets open and the pills come in. */
const OPEN_FROM = 0.14;
const OPEN_TO = 0.34;
const CHIPS_FROM = 0.2;
const CHIP_SPAN = 0.14;
const CHIP_STAGGER = 0.018;

function Chip({
  text,
  index,
  px,
  py,
  progress,
  reduce,
}: {
  text: string;
  index: number;
  px: MotionValue<number>;
  py: MotionValue<number>;
  progress: MotionValue<number>;
  reduce: boolean;
}) {
  const depth = DEPTHS[index % DEPTHS.length] ?? 10;
  const x = useTransform(px, (v) => v * depth);
  const y = useTransform(py, (v) => v * depth);
  // Each pill resolves out of a grey blur in turn, tied to the scroll, so
  // scrolling back folds them away again.
  const from = CHIPS_FROM + index * CHIP_STAGGER;
  const shown = useTransform(progress, (p) => ramp(p, from, from + CHIP_SPAN));
  const opacity = useTransform(shown, (v) => 0.15 + v * 0.85);
  const scale = useTransform(shown, (v) => 0.55 + v * 0.45);
  const rise = useTransform(shown, (v) => (1 - v) * (20 + (index % 3) * 10));
  const filter = useTransform(shown, (v) =>
    v >= 1 ? "none" : `blur(${((1 - v) * 10).toFixed(2)}px) grayscale(${1 - v})`
  );
  return (
    <motion.li style={reduce ? undefined : { x, y }}>
      <motion.span
        className="inline-flex"
        style={reduce ? undefined : { opacity, scale, y: rise, filter }}
      >
        <motion.span
          className="chip"
          whileHover={reduce ? undefined : { scale: 1.06, rotate: -2 }}
          transition={{ type: "spring", stiffness: 300, damping: 20 }}
        >
          {text}
        </motion.span>
      </motion.span>
    </motion.li>
  );
}

/**
 * Dark full-width panel over a blurred portrait: the questions that get
 * asked before anything ships. As the panel zooms in, the brackets open
 * from "( )" and the pills resolve out of a blur between them, all tied to
 * the scroll; the pills drift with the pointer.
 */
export default function QuestionsPanel({
  data,
  photoUrl,
}: QuestionsPanelProps) {
  const reduce = usePrefersReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const px = useSpring(rawX, { stiffness: 80, damping: 20 });
  const py = useSpring(rawY, { stiffness: 80, damping: 20 });

  // Zoom: the panel grows from an inset card to full width as it reaches the
  // middle of the viewport, holds, then eases back a little on the way out.
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const scale = useTransform(scrollYProgress, (p) =>
    p < 0.5 ? 0.84 + 0.16 * ramp(p, 0.05, 0.42) : 1 - 0.06 * ramp(p, 0.7, 1)
  );
  const innerScale = useTransform(scale, (s) => 1 + (1 - s) * 0.6);

  // Brackets: closed together in the middle of the list, open as you
  // scroll in. Their closed offsets are measured from the laid-out list.
  const listRef = useRef<HTMLUListElement>(null);
  const leftRef = useRef<HTMLSpanElement>(null);
  const rightRef = useRef<HTMLSpanElement>(null);
  const leftDx = useMotionValue(0);
  const leftDy = useMotionValue(0);
  const rightDx = useMotionValue(0);
  const rightDy = useMotionValue(0);
  const open = useTransform(scrollYProgress, (p) =>
    ramp(p, OPEN_FROM, OPEN_TO)
  );
  const closed = (o: number, d: number) => (1 - o) * d;
  const leftX = useTransform(() => closed(open.get(), leftDx.get()));
  const leftY = useTransform(() => closed(open.get(), leftDy.get()));
  const rightX = useTransform(() => closed(open.get(), rightDx.get()));
  const rightY = useTransform(() => closed(open.get(), rightDy.get()));

  useEffect(() => {
    const list = listRef.current;
    const left = leftRef.current;
    const right = rightRef.current;
    if (!list || !left || !right) return;
    const measure = () => {
      const gap = left.offsetWidth * 0.5;
      const midX = list.clientWidth / 2;
      const midY = list.clientHeight / 2;
      leftDx.set(midX - gap / 2 - left.offsetWidth - left.offsetLeft);
      leftDy.set(midY - left.offsetHeight / 2 - left.offsetTop);
      rightDx.set(midX + gap / 2 - right.offsetLeft);
      rightDy.set(midY - right.offsetHeight / 2 - right.offsetTop);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, [leftDx, leftDy, rightDx, rightDy]);

  const onMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (reduce || event.pointerType !== "mouse" || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    rawX.set((event.clientX - rect.left) / rect.width - 0.5);
    rawY.set((event.clientY - rect.top) / rect.height - 0.5);
  };

  return (
    <motion.div
      ref={ref}
      className="ink-panel"
      style={reduce ? undefined : { scale }}
      onPointerMove={onMove}
      onPointerLeave={() => {
        rawX.set(0);
        rawY.set(0);
      }}
    >
      {photoUrl && (
        <motion.div
          aria-hidden="true"
          className="ink-panel-photo"
          style={reduce ? undefined : { scale: innerScale }}
        >
          <div className="ink-panel-portrait">
            <Image
              src={photoUrl}
              alt=""
              fill
              // Only ever seen under a 16–20px blur, so a tiny copy
              // looks the same as a full-size one.
              sizes="128px"
              className="object-cover"
            />
          </div>
        </motion.div>
      )}
      <div
        aria-hidden="true"
        className="ink-panel-shade absolute inset-0 -z-10"
      />

      {/* Hairline frame with square corners */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-[12%] h-px bg-white/15"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-[12%] h-px bg-white/15"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-[5%] w-px bg-white/15"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-[5%] w-px bg-white/15"
      />
      {[
        "top-[12%] left-[5%]",
        "top-[12%] right-[5%]",
        "bottom-[12%] left-[5%]",
        "bottom-[12%] right-[5%]",
      ].map((pos) => (
        <span
          key={pos}
          aria-hidden="true"
          className={`pointer-events-none absolute h-[7px] w-[7px] bg-white ${pos} ${
            pos.includes("left") ? "-translate-x-[3px]" : "translate-x-[3px]"
          } ${pos.includes("top") ? "-translate-y-[3px]" : "translate-y-[3px]"}`}
        />
      ))}

      <div className="relative grid min-h-[min(86svh,820px)] grid-rows-[auto_1fr_auto] gap-10 px-[8%] py-[16%] md:py-[9%]">
        <h2 className="display-md max-w-[9ch] text-[#f2f2ee]">
          {data.headingLead}
        </h2>

        <ul
          ref={listRef}
          className="relative mx-auto flex max-w-[620px] flex-wrap items-center justify-center gap-2.5 self-center px-6 md:gap-3"
          aria-label={data.headingLead}
        >
          <motion.span
            ref={leftRef}
            aria-hidden="true"
            className="absolute top-0 -left-2 text-6xl font-light text-white/80 md:-left-8 md:text-8xl"
            style={reduce ? undefined : { x: leftX, y: leftY }}
          >
            (
          </motion.span>
          {data.items.map((item, i) => (
            <Chip
              key={item}
              text={item}
              index={i}
              px={px}
              py={py}
              progress={scrollYProgress}
              reduce={reduce}
            />
          ))}
          <motion.span
            ref={rightRef}
            aria-hidden="true"
            className="absolute -right-2 bottom-0 text-6xl font-light text-white/80 md:-right-8 md:text-8xl"
            style={reduce ? undefined : { x: rightX, y: rightY }}
          >
            )
          </motion.span>
        </ul>

        <p className="display-md justify-self-end text-right !text-[#f2f2ee] md:max-w-[11ch]">
          {data.headingTail}
        </p>
      </div>
    </motion.div>
  );
}
