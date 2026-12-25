"use client";

import { useSearchParams, usePathname } from "next/navigation";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Star } from "lucide-react";
import type { ProjectCategory, SortOrder } from "@/types";

const categories: { value: ProjectCategory; label: string }[] = [
  { value: "all", label: "All" },
  { value: "react-js", label: "React JS" },
  { value: "react-native", label: "React Native" },
  { value: "next-js", label: "Next.js" },
];

/**
 * The filter bar: a segmented control for the category, then a favourites
 * toggle and the sort order. Everything lives in the URL; `ProjectGrid`
 * reads it from there, so a change never waits for the server.
 */
export default function ProjectFilters() {
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const activeCategory =
    (searchParams.get("category") as ProjectCategory) || "all";
  const activeSort = (searchParams.get("sort") as SortOrder) || "newest";
  const showFavorites = searchParams.get("favorites") === "true";

  function updateFilters(updates: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => {
      if (value === null || value === "") {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    });
    const query = params.toString();
    window.history.pushState(
      null,
      "",
      query ? `${pathname}?${query}` : pathname
    );
  }

  const SortIcon =
    activeSort === "newest" ? ArrowDownWideNarrow : ArrowUpNarrowWide;

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3"
      id="project-filters"
    >
      <div className="seg" role="group" aria-label="Filter by category">
        {categories.map((cat) => (
          <button
            key={cat.value}
            type="button"
            onClick={() =>
              updateFilters({
                category: cat.value === "all" ? null : cat.value,
              })
            }
            aria-pressed={activeCategory === cat.value}
            className="seg-btn"
            id={`filter-${cat.value}`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div
        className="flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Other filters"
      >
        <button
          type="button"
          onClick={() =>
            updateFilters({ favorites: showFavorites ? null : "true" })
          }
          aria-pressed={showFavorites}
          className={`btn btn-sm ${showFavorites ? "btn-primary" : "btn-ghost"}`}
          id="filter-favorites"
        >
          <Star
            aria-hidden="true"
            className={`h-4 w-4 ${showFavorites ? "fill-current" : ""}`}
          />
          Favorites
        </button>

        <button
          type="button"
          onClick={() =>
            updateFilters({
              sort: activeSort === "newest" ? "oldest" : "newest",
            })
          }
          className="btn btn-ghost btn-sm"
          id="filter-sort"
          aria-label={`Sort by ${activeSort === "newest" ? "oldest" : "newest"} first`}
        >
          <SortIcon aria-hidden="true" className="h-4 w-4" />
          {activeSort === "newest" ? "Newest first" : "Oldest first"}
        </button>
      </div>
    </div>
  );
}
