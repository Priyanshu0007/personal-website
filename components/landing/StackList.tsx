"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cancelFrame, frame } from "framer-motion";
import { usePrefersReducedMotion } from "@/lib/hooks/usePrefersReducedMotion";

const clamp01 = (value: number) => Math.min(Math.max(value, 0), 1);

/**
 * How far each card is buried under the ones after it: card `j` counts from
 * 0 (its top still at the bottom of the card before it) to 1 (stuck on top
 * of it), and a card's depth is the sum over every later card.
 */
export function stackDepths(
  cards: ReadonlyArray<{ top: number; stickTop: number; height: number }>
) {
  const covered = cards.map((card, j) => {
    const prev = cards[j - 1];
    if (!prev) return 0;
    const start = prev.stickTop + prev.height;
    const span = start - card.stickTop;
    return span > 0 ? clamp01((start - card.top) / span) : 0;
  });
  return cards.map((_, i) =>
    covered.slice(i + 1).reduce((sum, value) => sum + value, 0)
  );
}

/**
 * The "Selected work" pile. From md up the cards are sticky; as each card
 * slides over the one before, the cards underneath narrow and dim a little
 * (`--depth` on each `.stack-card`, read by `globals.css`), so the pile
 * shows as a fan of ever narrower edges above the card on top. Phones and
 * reduced motion get the plain stack.
 */
export default function StackList({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLOListElement>(null);
  const reduce = usePrefersReducedMotion();

  useEffect(() => {
    const list = ref.current;
    if (!list) return;
    const cards = () => Array.from(list.children) as HTMLElement[];
    const clear = () =>
      cards().forEach((card) => card.style.removeProperty("--depth"));
    if (reduce) {
      clear();
      return;
    }

    const wide = window.matchMedia("(min-width: 768px)");
    let stickTops: number[] = [];
    let depths: number[] = [];

    const measure = () => {
      stickTops = cards().map(
        (card) => parseFloat(getComputedStyle(card).top) || 0
      );
    };

    // Measured in Framer Motion's read phase and written in its render
    // phase, so the reads never land after another frame's style writes
    // (which forced a synchronous layout of the whole page on every scroll).
    const write = () =>
      cards().forEach((card, i) =>
        card.style.setProperty("--depth", (depths[i] ?? 0).toFixed(3))
      );
    /** Measures the pile; false on phones, which keep the plain stack. */
    const measureDepths = () => {
      if (!wide.matches) return false;
      depths = stackDepths(
        cards().map((card, i) => ({
          top: card.getBoundingClientRect().top,
          stickTop: stickTops[i] ?? 0,
          // Layout height: the card's own scale must not feed back.
          height: card.offsetHeight,
        }))
      );
      return true;
    };
    const read = () => {
      if (measureDepths()) frame.render(write);
      else clear();
    };
    const update = () => {
      if (measureDepths()) write();
      else clear();
    };
    const schedule = () => frame.read(read);
    const remeasure = () => {
      measure();
      schedule();
    };

    measure();
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", remeasure);
    wide.addEventListener("change", remeasure);
    return () => {
      cancelFrame(read);
      cancelFrame(write);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", remeasure);
      wide.removeEventListener("change", remeasure);
      clear();
    };
  }, [reduce]);

  return (
    <ol ref={ref} className="flex flex-col gap-6 md:gap-10">
      {children}
    </ol>
  );
}
