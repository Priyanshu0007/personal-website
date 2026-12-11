"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { trackUserAction, AnalyticsEvents } from "@/lib/analytics";
import { IMAGE_BLUR_DATA_URL } from "@/utils/constants";
import type { Project } from "@/types";

const TONES = [
  "bg-steel",
  "bg-coral",
  "bg-sage",
  "bg-apricot",
  "bg-sky",
] as const;

interface WorkCardProps {
  project: Project;
  index: number;
  total: number;
}

/**
 * One card of the sticky "Selected work" stack: copy on a white half, the
 * screenshot framed on a pastel half. Cards pile onto each other as you scroll.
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
    <article className="border-border grid overflow-hidden rounded-[30px] border shadow-[0_-20px_50px_-30px_rgba(0,0,0,0.25)] md:min-h-[min(560px,72svh)] md:grid-cols-2">
      <div className="bg-surface flex flex-col p-7 md:p-12">
        <p className="font-hand text-text text-2xl" aria-hidden="true">
          {index + 1}/{total}
        </p>
        <h3 className="mt-3 text-[clamp(1.75rem,3vw,2.5rem)]">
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
        <p className="text-text mt-3 max-w-[46ch] font-medium">
          {project.description}
        </p>
        <ul className="square-list mt-6 max-w-md text-[0.9375rem]">
          {project.techStack.slice(0, 4).map((tech) => (
            <li key={tech}>{tech}</li>
          ))}
        </ul>
        <div className="mt-auto flex flex-wrap items-center gap-3 pt-8">
          <Link
            href={href}
            transitionTypes={["nav-forward"]}
            scroll={false}
            onClick={track}
            className="cta cta-sm"
            aria-label={`Read the case study: ${project.title}`}
          >
            <span className="cta-blob" aria-hidden="true">
              <ArrowUpRight className="h-4 w-4" />
            </span>
            <span className="cta-pill">Case study</span>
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
      <div className={`relative grid place-items-center p-6 md:p-10 ${tone}`}>
        <div className="w-full rotate-[-1.5deg] rounded-[18px] bg-white p-2 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.45)] transition-transform duration-500 hover:rotate-0">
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
