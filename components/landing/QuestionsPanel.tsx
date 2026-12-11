"use client";

import Image from "next/image";
import { useRef } from "react";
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

function Chip({
  text,
  index,
  px,
  py,
  reduce,
}: {
  text: string;
  index: number;
  px: MotionValue<number>;
  py: MotionValue<number>;
  reduce: boolean;
}) {
  const depth = DEPTHS[index % DEPTHS.length] ?? 10;
  const x = useTransform(px, (v) => v * depth);
  const y = useTransform(py, (v) => v * depth);
  return (
    <motion.li style={reduce ? undefined : { x, y }}>
      <motion.span
        className="chip"
        variants={{
          hidden: { opacity: 0, y: 24 + (index % 3) * 12, scale: 0.6 },
          shown: { opacity: 1, y: 0, scale: 1 },
        }}
        transition={{ type: "spring", stiffness: 140, damping: 18 }}
        whileHover={reduce ? undefined : { scale: 1.06, rotate: -2 }}
      >
        {text}
      </motion.span>
    </motion.li>
  );
}

const ramp = (p: number, from: number, to: number) =>
  Math.min(Math.max((p - from) / (to - from), 0), 1);

/**
 * Dark full-width panel: the questions that get asked before anything ships,
 * as pills that resolve out of a blur and drift with the pointer.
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
          <Image
            src={photoUrl}
            alt=""
            fill
            sizes="100vw"
            className="scale-125 object-cover opacity-55 blur-[70px]"
          />
        </motion.div>
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-gradient-to-b from-black/30 via-transparent to-black/50"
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

        <motion.ul
          className="relative mx-auto flex max-w-[620px] flex-wrap items-center justify-center gap-2.5 self-center px-6 md:gap-3"
          initial={reduce ? "shown" : "hidden"}
          whileInView="shown"
          viewport={{ once: true, amount: 0.4 }}
          transition={{ staggerChildren: 0.07, delayChildren: 0.1 }}
          aria-label={data.headingLead}
        >
          <span
            aria-hidden="true"
            className="absolute top-0 -left-2 text-6xl font-light text-white/80 md:-left-8 md:text-8xl"
          >
            (
          </span>
          {data.items.map((item, i) => (
            <Chip
              key={item}
              text={item}
              index={i}
              px={px}
              py={py}
              reduce={reduce}
            />
          ))}
          <span
            aria-hidden="true"
            className="absolute -right-2 bottom-0 text-6xl font-light text-white/80 md:-right-8 md:text-8xl"
          >
            )
          </span>
        </motion.ul>

        <p className="display-md justify-self-end text-right !text-[#f2f2ee] md:max-w-[11ch]">
          {data.headingTail}
        </p>
      </div>
    </motion.div>
  );
}
