"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { trackUserAction, AnalyticsEvents } from "@/lib/analytics";
import { IMAGE_BLUR_DATA_URL } from "@/utils/constants";
import type { Project } from "@/types";

const TONES = [
  "bg-world",
  "bg-primary-soft",
  "bg-steel",
  "bg-signal-soft",
] as const;

const KINDS: Record<Project["category"], string> = {
  "react-native": "Mobile app",
  "next-js": "Web app",
  "react-js": "Web app",
  other: "Project",
};

/**
 * The idea behind a project in one sentence: the opening line of its long
 * description (which says what it is for), falling back to the short one.
 */
export function ideaOf(
  project: Pick<Project, "description" | "longDescription">
) {
  const long = project.longDescription.trim();
  if (!long) return project.description;
  const [first] = long.split(/(?<=[.!?])\s+(?=[A-Z"“])/);
  return first ?? long;
}

interface WorkCardProps {
  project: Project;
  index: number;
  total: number;
}

/**
 * One card of the "Selected work" stack: what the project is for on a
 * white half (the stack is only a footnote), the
 * screenshot framed on a tinted half. From md up the cards are sticky and
 * pile onto each other as you scroll; on phones they simply stack, with the
 * screenshot on top so the next card never covers it.
 */
export default function WorkCard({ project, index, total }: WorkCardProps) {
  const tone = TONES[index % TONES.length];
  const href = `/projects/${project.slug}`;
  const track = () =>
    trackUserAction(AnalyticsEvents.PROJECT_VIEW, {
      project_slug: project.slug,
      project_name: project.title,
    });

  return (
    <article
      data-reveal=""
      className="border-border grid overflow-hidden rounded-[28px] border shadow-[0_-20px_50px_-30px_rgba(10,11,31,0.25)] md:min-h-[min(560px,72svh)] md:grid-cols-2"
    >
      <div className="bg-surface flex flex-col p-7 md:p-12">
        <p className="text-text-muted flex items-center gap-3 font-mono text-xs tracking-[0.08em] uppercase">
          <span aria-hidden="true">
            {String(index + 1).padStart(2, "0")} /{" "}
            {String(total).padStart(2, "0")}
          </span>
          <span aria-hidden="true" className="bg-border-strong h-px w-6" />
          <span>{KINDS[project.category]}</span>
        </p>
        <h3 className="mt-4 text-[clamp(1.75rem,3vw,2.5rem)]">
          <Link
            href={href}
            id={`project-card-${project.slug}`}
            transitionTypes={["nav-forward"]}
            scroll={false}
            onClick={track}
            className="link-draw"
          >
            {project.title}
          </Link>
        </h3>
        <p className="text-text mt-4 line-clamp-5 max-w-[42ch] text-[clamp(1.0625rem,1.5vw,1.25rem)] leading-snug font-medium tracking-[-0.01em]">
          {ideaOf(project)}
        </p>
        {project.techStack.length > 0 && (
          <p className="text-text-muted mt-5 font-mono text-xs">
            <span className="sr-only">Built with </span>
            {project.techStack.slice(0, 3).join(" · ")}
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-3 pt-8">
          <Link
            href={href}
            transitionTypes={["nav-forward"]}
            scroll={false}
            onClick={track}
            className="btn btn-primary btn-sm"
            aria-label={`Read the case study: ${project.title}`}
          >
            Case study
            <ArrowUpRight aria-hidden="true" className="btn-icon" />
          </Link>
          {project.liveUrl && (
            <a
              href={project.liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackUserAction(AnalyticsEvents.PROJECT_DEMO_CLICK, {
                  project_slug: project.slug,
                })
              }
              className="text-text-secondary hover:text-text link-draw text-sm font-medium"
            >
              Live site ↗
            </a>
          )}
        </div>
      </div>
      <div
        className={`relative order-first grid place-items-center p-5 md:order-none md:p-10 ${tone}`}
      >
        <div className="w-full rounded-[16px] bg-white p-1.5 shadow-[0_24px_60px_-24px_rgba(10,11,31,0.45)] transition-transform duration-500 md:rotate-[-1.5deg] md:hover:rotate-0">
          <div className="relative aspect-[16/10] overflow-hidden rounded-[12px] bg-[#eee]">
            {project.thumbnail && (
              <Image
                src={project.thumbnail}
                alt={`Screenshot of ${project.title}`}
                fill
                sizes="(min-width: 768px) 560px, 90vw"
                placeholder="blur"
                blurDataURL={IMAGE_BLUR_DATA_URL}
                className="object-cover object-top"
              />
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
