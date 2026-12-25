"use client";

import {
  createContext,
  Suspense,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { SearchX } from "lucide-react";
import ProjectCard from "@/components/ui/ProjectCard";
import ProjectFilters from "@/components/ui/ProjectFilters";
import { MAX_SHOTS } from "@/lib/gpu/projectWall";
import type { Project } from "@/types";
import { calendarTime } from "@/utils/formatters";

/** Tells the showcase which cards are on the page (see ProjectShowcase). */
export const CardsKeyContext = createContext<(key: string) => void>(() => {});

/** The projects a query string asks for, in the order it asks for. */
function selectProjects(all: Project[], query: string): Project[] {
  const params = new URLSearchParams(query);
  const category = params.get("category") || "all";
  const sort = params.get("sort") || "newest";
  const favorites = params.get("favorites") === "true";
  return all
    .filter((p) => category === "all" || p.category === category)
    .filter((p) => !favorites || p.isFavorite)
    .sort((a, b) => {
      const gap = calendarTime(b.createdAt) - calendarTime(a.createdAt);
      return sort === "newest" ? gap : -gap;
    });
}

function UrlQuery({ onChange }: { onChange: (query: string) => void }) {
  const query = useSearchParams().toString();
  useEffect(() => onChange(query), [query, onChange]);
  return null;
}

/**
 * The filters and the cards they pick. The page is static, so its HTML holds
 * every project and whatever reads the URL renders in the browser only. That
 * part stays alone in its Suspense boundary: with the cards inside it, they
 * were swapped for copies as the page woke up, and a click at that moment
 * was lost.
 */
export default function ProjectGrid({ all }: { all: Project[] }) {
  const [query, setQuery] = useState("");
  const setCardsKey = useContext(CardsKeyContext);
  const projects = useMemo(() => selectProjects(all, query), [all, query]);
  const key = projects.map((p) => p.id).join(",");
  useEffect(() => setCardsKey(key), [key, setCardsKey]);
  // Each project's screenshot layer in the WebGPU scene (wall + cards).
  const layers = new Map(all.slice(0, MAX_SHOTS).map((p, i) => [p.id, i]));

  return (
    <>
      <Suspense
        fallback={
          <div className="min-h-[102px] md:min-h-[50px]" aria-hidden="true" />
        }
      >
        <ProjectFilters />
        <UrlQuery onChange={setQuery} />
      </Suspense>
      <p
        role="status"
        className="text-text-muted mt-6 font-mono text-xs tracking-[0.08em] uppercase"
      >
        Showing {projects.length} project{projects.length !== 1 ? "s" : ""}
      </p>
      {projects.length > 0 ? (
        <ul className="mt-10 grid grid-cols-1 gap-x-6 gap-y-14 md:grid-cols-2 lg:grid-cols-3 lg:gap-x-8">
          {projects.map((project, i) => (
            <li key={project.id}>
              <ProjectCard
                project={project}
                index={i}
                as="h2"
                layer={layers.get(project.id)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <div className="contact-panel mt-10 flex flex-col items-start gap-5 rounded-[28px] p-8 md:p-12">
          <span className="bg-surface text-primary grid h-12 w-12 place-items-center rounded-2xl">
            <SearchX aria-hidden="true" className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-[clamp(1.5rem,2.6vw,2rem)]">
              No projects found
            </h2>
            <p className="text-text-secondary mt-2">
              Try adjusting your filters to see more projects.
            </p>
          </div>
          <Link href="/projects" scroll={false} className="btn btn-ghost">
            Show all projects
          </Link>
        </div>
      )}
    </>
  );
}
