"use client";

import type { CSSProperties } from "react";
import { ArrowUpRight } from "lucide-react";
import { trackUserAction, AnalyticsEvents } from "@/lib/analytics";
import type { Blog } from "@/types";

function formatDate(date: string): string {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });
}

/**
 * One article row. On hover the row lights up in place (no slide), the title
 * steps right with an underline drawing beneath it, the arrow fills and
 * turns, and the other rows dim.
 */
export default function WritingRow({
  blog,
  index,
}: {
  blog: Blog;
  index: number;
}) {
  return (
    <li
      className="border-line border-b"
      data-reveal=""
      style={{ "--reveal-i": index } as CSSProperties}
    >
      <a
        href={blog.url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() =>
          trackUserAction(AnalyticsEvents.BLOG_VIEW, {
            blog_title: blog.title,
            platform: blog.platform,
          })
        }
        aria-label={`Read article: ${blog.title} on ${blog.platform}`}
        className="row-sweep group grid grid-cols-[auto_1fr_auto] items-center gap-4 px-2 py-6 md:gap-8 md:px-5 md:py-8"
      >
        <span className="row-meta text-text-muted font-mono text-sm">
          {String(index + 1).padStart(2, "0")}
        </span>
        <span className="min-w-0">
          <span className="row-title block text-[clamp(1.25rem,2.4vw,2rem)] leading-tight font-semibold tracking-[-0.03em]">
            <span className="row-title-text">{blog.title}</span>
          </span>
          <span className="row-meta row-title text-text-muted mt-1.5 block text-sm">
            {blog.platform} · {formatDate(blog.date)}
          </span>
        </span>
        <span className="row-arrow" aria-hidden="true">
          <ArrowUpRight className="h-5 w-5" />
        </span>
      </a>
    </li>
  );
}
