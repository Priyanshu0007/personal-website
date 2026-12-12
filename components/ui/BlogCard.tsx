"use client";

import Image from "next/image";
import { ArrowUpRight, Newspaper } from "lucide-react";
import type { Blog } from "@/types";
import { trackUserAction, AnalyticsEvents } from "@/lib/analytics";
import { IMAGE_BLUR_DATA_URL } from "@/utils/constants";
import { formatDate } from "@/utils/formatters";

interface BlogCardProps {
  blog: Blog;
  index: number;
  as?: "h2" | "h3";
}

const TONES = ["bg-world", "bg-primary-soft", "bg-steel", "bg-signal-soft"];

/**
 * One article as a row, like the landing's writing list: a framed cover,
 * the facts, the title and the pitch, and an arrow that turns on hover.
 * Rendered inside an `<li>`; hovering one row dims the others.
 */
export default function BlogCard({
  blog,
  index,
  as: Tag = "h3",
}: BlogCardProps) {
  const tone = TONES[index % TONES.length];

  return (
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
      className="row-sweep group grid grid-cols-[1fr_auto] items-center gap-5 px-2 py-7 md:grid-cols-[200px_1fr_auto] md:gap-8 md:px-5 md:py-8"
      aria-label={`Read article: ${blog.title} on ${blog.platform}`}
    >
      <article className="contents">
        <span
          className={`hidden rounded-[16px] p-1.5 md:block ${tone}`}
          aria-hidden={blog.thumbnail ? undefined : true}
        >
          <span className="shot-img grid aspect-[16/10] place-items-center bg-white/60">
            {blog.thumbnail ? (
              <Image
                src={blog.thumbnail}
                alt={`Thumbnail for ${blog.title}`}
                fill
                className="object-cover"
                sizes="200px"
                loading="lazy"
                placeholder="blur"
                blurDataURL={IMAGE_BLUR_DATA_URL}
              />
            ) : (
              <Newspaper className="text-primary h-6 w-6" />
            )}
          </span>
        </span>

        <span className="min-w-0">
          <span className="row-meta meta">
            <span>{blog.platform}</span>
            <span aria-hidden="true" className="meta-sep" />
            <time dateTime={blog.date}>
              {formatDate(blog.date) || blog.date}
            </time>
          </span>
          <Tag className="row-title mt-2.5 text-[clamp(1.25rem,2.4vw,1.875rem)] leading-tight font-semibold tracking-[-0.03em]">
            <span className="row-title-text">{blog.title}</span>
          </Tag>
          {blog.description && (
            <span className="row-title text-text-secondary mt-2 line-clamp-2 block max-w-[62ch]">
              {blog.description}
            </span>
          )}
        </span>

        <span className="row-arrow" aria-hidden="true">
          <ArrowUpRight className="h-5 w-5" />
        </span>
      </article>
    </a>
  );
}
