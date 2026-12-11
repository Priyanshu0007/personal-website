"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import type { LoopSectionData, LoopStage } from "@/types";

const TONES = ["bg-steel", "bg-apricot", "bg-sage", "bg-coral"] as const;
const RADIUS = 1150;
const STEP = 22;
const CARD_W = 340;
/** Server and client Math can differ in the last digits; round for hydration. */
const round2 = (n: number) => Math.round(n * 100) / 100;

function StageCard({ stage, index }: { stage: LoopStage; index: number }) {
  const tone = TONES[index % TONES.length];
  return (
    <article className="bg-surface text-text relative w-[300px] overflow-hidden rounded-[22px] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.35)] md:w-[340px]">
      <div
        className={`relative h-[190px] overflow-hidden md:h-[210px] ${tone}`}
      >
        <span
          aria-hidden="true"
          className="dial-numeral absolute -top-3 -left-3 select-none"
        >
          {String(index + 1).padStart(2, "0")}
        </span>
        <span className="absolute bottom-5 left-5 rounded-full bg-[#0d0d0c] px-3 py-1 text-xs font-semibold tracking-[0.06em] text-white uppercase">
          {stage.title}
        </span>
        <span className="font-hand absolute top-1/2 right-5 grid h-14 w-14 -translate-y-1/2 place-items-center rounded-full bg-white text-xl text-[#0d0d0c]">
          {stage.hand}
        </span>
      </div>
      <div className="p-6">
        <h3 className="sr-only">
          {String(index + 1).padStart(2, "0")} {stage.title}
        </h3>
        <p className="text-text text-[0.9375rem] leading-snug">{stage.body}</p>
        <ul className="square-list mt-4 text-sm">
          {stage.tools.slice(0, 4).map((tool) => (
            <li key={tool}>{tool}</li>
          ))}
        </ul>
      </div>
    </article>
  );
}

/**
 * "How I work": four stage cards sit on a wide arc of tick marks. On wide
 * screens the section pins and scrolling turns the dial, bringing each stage
 * to the top. Phones (and reduced motion) get a swipeable row instead.
 */
export default function LoopDial({ data }: { data: LoopSectionData }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });
  const last = data.stages.length - 1;
  const rotate = useTransform(scrollYProgress, [0.08, 0.92], [0, -last * STEP]);

  const header = (
    <div className="container text-center">
      <p className="hand">{data.eyebrow}</p>
      <h2 className="display-md mx-auto mt-3 max-w-[14ch]">{data.heading}</h2>
      <p className="font-hand text-text-secondary mt-4 text-xl">
        {data.note} ↓
      </p>
    </div>
  );

  return (
    <section id="how-i-work" className="paper">
      {/* Phones and reduced motion: a swipeable row */}
      <div className="section md:hidden md:motion-reduce:block">
        {header}
        <ol className="mt-12 flex snap-x snap-mandatory [scrollbar-width:none] gap-4 overflow-x-auto px-[var(--container-padding)] pb-6">
          {data.stages.map((stage, i) => (
            <li key={stage.title} className="snap-center">
              <StageCard stage={stage} index={i} />
            </li>
          ))}
        </ol>
      </div>

      {/* Wide screens: the pinned dial */}
      <div
        ref={ref}
        className="relative hidden md:block md:motion-reduce:hidden"
        style={{ height: `${100 + data.stages.length * 70}svh` }}
      >
        <div className="sticky top-0 h-svh overflow-hidden pt-[13svh]">
          {header}
          <motion.div
            className="absolute left-1/2"
            style={{
              width: RADIUS * 2,
              height: RADIUS * 2,
              marginLeft: -RADIUS,
              top: "max(44svh, 360px)",
              rotate,
            }}
          >
            <svg
              aria-hidden="true"
              className="dial-ticks absolute inset-0"
              viewBox={`0 0 ${RADIUS * 2} ${RADIUS * 2}`}
            >
              {Array.from({ length: 240 }, (_, i) => {
                const a = (i / 240) * Math.PI * 2;
                const r1 = RADIUS - 150;
                const r2 = RADIUS - 172;
                return (
                  <line
                    key={i}
                    x1={round2(RADIUS + Math.sin(a) * r1)}
                    y1={round2(RADIUS - Math.cos(a) * r1)}
                    x2={round2(RADIUS + Math.sin(a) * r2)}
                    y2={round2(RADIUS - Math.cos(a) * r2)}
                  />
                );
              })}
            </svg>
            <ol>
              {data.stages.map((stage, i) => (
                <li
                  key={stage.title}
                  className="absolute top-0"
                  style={{
                    left: RADIUS - CARD_W / 2,
                    transformOrigin: `${CARD_W / 2}px ${RADIUS}px`,
                    transform: `rotate(${i * STEP}deg)`,
                  }}
                >
                  <StageCard stage={stage} index={i} />
                </li>
              ))}
            </ol>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
