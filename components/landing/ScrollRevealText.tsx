"use client";

import { useRef } from "react";
import {
  motion,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { usePrefersReducedMotion } from "@/lib/hooks/usePrefersReducedMotion";

interface ScrollRevealTextProps {
  text: string;
  className?: string;
}

function Word({
  word,
  index,
  total,
  progress,
}: {
  word: string;
  index: number;
  total: number;
  progress: MotionValue<number>;
}) {
  const start = index / total;
  const end = Math.min(1, start + 2.5 / total);
  // Opacity only: a scroll-driven blur() on every word repaints the whole
  // paragraph each frame and stutters on mid-range machines. A function
  // transform on purpose: Framer Motion hands range transforms of opacity to
  // a native ViewTimeline whose range doesn't match the offsets below, so
  // words lit up out of step with the scroll.
  const opacity = useTransform(progress, (p) => {
    const t = Math.min(Math.max((p - start) / (end - start), 0), 1);
    return 0.14 + 0.86 * t;
  });
  return (
    <motion.span style={{ opacity }} className="inline-block">
      {word}&nbsp;
    </motion.span>
  );
}

/**
 * A paragraph that fills in word by word as it scrolls through the viewport.
 * Reduced motion renders it plain. Screen readers always get the plain text.
 */
export default function ScrollRevealText({
  text,
  className,
}: ScrollRevealTextProps) {
  const ref = useRef<HTMLParagraphElement>(null);
  const reduce = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 0.9", "end 0.55"],
  });
  const words = text.split(" ");

  if (reduce) {
    return (
      <p ref={ref} className={className}>
        {text}
      </p>
    );
  }

  return (
    <p ref={ref} className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((word, i) => (
          <Word
            key={`${word}-${i}`}
            word={word}
            index={i}
            total={words.length}
            progress={scrollYProgress}
          />
        ))}
      </span>
    </p>
  );
}
