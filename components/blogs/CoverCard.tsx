"use client";

import type { CSSProperties, PointerEvent } from "react";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { motion, useMotionValue, useSpring } from "framer-motion";
import type { Blog } from "@/types";
import { trackUserAction, AnalyticsEvents } from "@/lib/analytics";
import { coverAngle, plateIndex, type CoverTone } from "@/lib/gpu/blogCovers";
import { usePrefersReducedMotion } from "@/lib/hooks/usePrefersReducedMotion";
import { formatDate } from "@/utils/formatters";
import { IMAGE_BLUR_DATA_URL } from "@/utils/constants";

/** Most the card turns toward the pointer, degrees. */
const TILT = 5;
const SPRING = { stiffness: 220, damping: 22, mass: 0.6 };

interface CoverCardProps {
  blog: Blog;
  position: number;
  /** The card's colours, from `coverTones`. */
  tone: CoverTone;
}

/**
 * One article: its cover (a live WebGPU gradient in the card's tone, drawn
 * by `BlogIndex`, or the article's cover image) with the title set on it
 * over a dark fade, then its platform, date and description.
 * The card turns a little toward a mouse pointer; touch and reduced motion
 * keep it flat.
 */
export default function CoverCard({ blog, position, tone }: CoverCardProps) {
  const reduced = usePrefersReducedMotion();
  const tiltX = useMotionValue(0);
  const tiltY = useMotionValue(0);
  const rotateX = useSpring(tiltX, SPRING);
  const rotateY = useSpring(tiltY, SPRING);
  const [toneA, toneB, toneC] = tone;
  const date = formatDate(blog.date) || blog.date;

  const onMove = (event: PointerEvent<HTMLAnchorElement>) => {
    if (reduced || event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    tiltX.set(-y * TILT);
    tiltY.set(x * TILT);
  };
  const onLeave = () => {
    tiltX.set(0);
    tiltY.set(0);
  };

  return (
    <li
      className="cover-card"
      data-reveal=""
      style={
        {
          "--reveal-i": position % 2,
          "--tone-a": toneA,
          "--tone-b": toneB,
          "--tone-c": toneC,
          "--cover-angle": `${coverAngle(blog.id)}deg`,
        } as CSSProperties
      }
    >
      <motion.a
        href={blog.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Read article: ${blog.title} on ${blog.platform}`}
        className="cover-card-link"
        style={{ rotateX, rotateY, transformPerspective: 1100 }}
        onPointerMove={onMove}
        onPointerLeave={onLeave}
        onClick={() =>
          trackUserAction(AnalyticsEvents.BLOG_VIEW, {
            blog_title: blog.title,
            platform: blog.platform,
          })
        }
      >
        <div className="cover-art">
          {blog.thumbnail ? (
            <span className="cover-photo" aria-hidden="true">
              <Image
                src={blog.thumbnail}
                alt=""
                fill
                sizes="(min-width: 768px) 50vw, 100vw"
                className="object-cover"
                placeholder="blur"
                blurDataURL={IMAGE_BLUR_DATA_URL}
              />
            </span>
          ) : (
            <canvas
              className="cover-canvas"
              data-cover={position}
              aria-hidden="true"
            />
          )}
          <span className="cover-scrim" aria-hidden="true" />
          <span className="cover-tag" aria-hidden="true">
            {plateIndex(position)}
          </span>
          <h2 className="cover-title">
            <span className="row-title-text">{blog.title}</span>
          </h2>
        </div>

        <div className="cover-body">
          <div className="min-w-0">
            <span className="row-meta meta">
              <span>{blog.platform}</span>
              <span aria-hidden="true" className="meta-sep" />
              <time dateTime={blog.date}>{date}</time>
            </span>
            {blog.description && (
              <span className="cover-desc">{blog.description}</span>
            )}
          </div>
          <span className="row-arrow" aria-hidden="true">
            <ArrowUpRight className="h-5 w-5" />
          </span>
        </div>
      </motion.a>
    </li>
  );
}
