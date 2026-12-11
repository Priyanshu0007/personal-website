"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

interface RotatingWordProps {
  words: string[];
  /** Milliseconds each word stays up. */
  interval?: number;
}

/**
 * Cycles through `words` in place. Screen readers get the whole list once
 * (the visible word is aria-hidden), and reduced motion shows the first word.
 */
export default function RotatingWord({
  words,
  interval = 2600,
}: RotatingWordProps) {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduce || words.length < 2) return;
    const id = window.setInterval(
      () => setIndex((i) => (i + 1) % words.length),
      interval
    );
    return () => window.clearInterval(id);
  }, [reduce, words.length, interval]);

  const word = words[index] ?? words[0] ?? "";

  return (
    <span className="rotating-word">
      <span className="sr-only">{words.join(", ")}</span>
      <span className="rotating-word-track" aria-hidden="true">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={word}
            className="rotating-word-item"
            initial={{ y: "70%", opacity: 0, filter: "blur(6px)" }}
            animate={{ y: "0%", opacity: 1, filter: "blur(0px)" }}
            exit={{ y: "-70%", opacity: 0, filter: "blur(6px)" }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            {word}
          </motion.span>
        </AnimatePresence>
      </span>
    </span>
  );
}
