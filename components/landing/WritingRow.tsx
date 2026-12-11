"use client";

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

/** One article row; a lime fill rises behind it on hover. */
export default function WritingRow({
  blog,
  index,
}: {
  blog: Blog;
  index: number;
}) {
  return (
    <li className="border-line border-b">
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
        <span className="bp-mono row-meta text-text-muted text-sm">
          {String(index + 1).padStart(2, "0")}
        </span>
        <span className="min-w-0">
          <span className="block text-[clamp(1.25rem,2.4vw,2rem)] leading-tight font-semibold tracking-[-0.03em]">
            {blog.title}
          </span>
          <span className="row-meta text-text-muted mt-1.5 block text-sm">
            {blog.platform} · {formatDate(blog.date)}
          </span>
        </span>
        <span className="cta-blob transition-transform duration-500 group-hover:rotate-45">
          <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
        </span>
      </a>
    </li>
  );
}
