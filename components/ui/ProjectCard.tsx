"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Star } from "lucide-react";
import { trackUserAction, AnalyticsEvents } from "@/lib/analytics";
import type { Project } from "@/types";
import { IMAGE_BLUR_DATA_URL } from "@/utils/constants";
import { CATEGORY_LABELS } from "@/utils/projects";

interface ProjectCardProps {
  project: Project;
  index?: number;
  as?: "h2" | "h3";
  /**
   * The screenshot's layer in the /projects WebGPU scene: the card then
   * carries a canvas over its image, drawn by `ProjectShowcase`.
   */
  layer?: number;
}

/** The same tinted stages the landing's work cards sit on, in turn. */
const TONES = [
  "bg-world",
  "bg-primary-soft",
  "bg-steel",
  "bg-signal-soft",
] as const;

/**
 * A project in the index: its screenshot framed on a tinted stage, then the
 * facts and the pitch. On hover the card lifts 2px, the screenshot zooms a
 * touch inside its frame and the title underlines; the whole card is one
 * link.
 */
export default function ProjectCard({
  project,
  index = 0,
  as: Tag = "h3",
  layer,
}: ProjectCardProps) {
  const tone = TONES[index % TONES.length];
  const date = new Date(project.createdAt).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });

  return (
    <Link
      href={`/projects/${project.slug}`}
      transitionTypes={["nav-forward"]}
      scroll={false}
      prefetch={true}
      onClick={() =>
        trackUserAction(AnalyticsEvents.PROJECT_VIEW, {
          project_slug: project.slug,
          project_name: project.title,
        })
      }
      className="card-lift group block h-full rounded-[24px]"
      id={`project-card-${project.slug}`}
      aria-label={`View project: ${project.title}`}
    >
      <article className="flex h-full flex-col">
        <div className={`shot-stage ${tone}`}>
          {project.isFavorite && (
            <span
              role="img"
              aria-label="Favorite project"
              className="bg-surface text-primary absolute top-3 right-3 z-10 grid h-9 w-9 place-items-center rounded-full shadow-[0_8px_20px_-10px_rgba(10,11,31,0.5)]"
            >
              <Star aria-hidden="true" className="h-4 w-4 fill-current" />
            </span>
          )}
          <div className="shot-frame">
            <div className="shot-img aspect-[16/10]">
              {project.thumbnail ? (
                <Image
                  src={project.thumbnail}
                  alt={`Thumbnail for ${project.title}`}
                  fill
                  className="object-cover object-top"
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 400px"
                  loading="lazy"
                  placeholder="blur"
                  blurDataURL={IMAGE_BLUR_DATA_URL}
                />
              ) : null}
              {layer !== undefined && (
                <canvas
                  className="shot-canvas"
                  data-layer={layer}
                  aria-hidden="true"
                />
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-1 flex-col px-1 pt-6">
          <p className="meta">
            <span>{CATEGORY_LABELS[project.category]}</span>
            <span aria-hidden="true" className="meta-sep" />
            <span>{date}</span>
          </p>
          <Tag className="mt-3 text-[clamp(1.375rem,2.2vw,1.75rem)] leading-tight font-semibold tracking-[-0.03em]">
            <span className="link-draw">{project.title}</span>
          </Tag>
          <p className="text-text-secondary mt-3 line-clamp-2">
            {project.description}
          </p>

          <ul className="mt-5 flex flex-wrap gap-1.5" aria-label="Built with">
            {project.techStack.slice(0, 4).map((tech) => (
              <li key={tech} className="tag tag-quiet">
                {tech}
              </li>
            ))}
            {project.techStack.length > 4 && (
              <li className="tag tag-quiet">+{project.techStack.length - 4}</li>
            )}
          </ul>

          <span className="text-text mt-auto inline-flex items-center gap-1.5 pt-6 text-sm font-semibold">
            View details
            <ArrowUpRight
              aria-hidden="true"
              className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            />
          </span>
        </div>
      </article>
    </Link>
  );
}
