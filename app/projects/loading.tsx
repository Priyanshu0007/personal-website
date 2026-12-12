"use client";

/**
 * Mirrors the projects index: header, the screen wall, the filter bar and a
 * grid of framed cards.
 */
export default function ProjectsLoading() {
  return (
    <div id="projects-page" className="pb-[var(--section-padding)]">
      <div className="page-head container" aria-hidden="true">
        <span className="skeleton-block h-[clamp(2.75rem,7.6vw,6.5rem)] w-3/4 max-w-[640px] animate-pulse" />
        <span className="skeleton-block mt-6 h-6 w-full max-w-[460px] animate-pulse" />
      </div>

      <div className="wall" aria-hidden="true">
        <div className="wall-stage flex items-center justify-center">
          <span className="skeleton-block h-[72%] w-[92%] animate-pulse rounded-[28px]" />
        </div>
      </div>

      <div className="container mt-14 md:mt-20" aria-hidden="true">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="skeleton-block h-12 w-[360px] max-w-full animate-pulse rounded-full" />
          <span className="skeleton-block h-10 w-[240px] animate-pulse rounded-full" />
        </div>

        <div className="mt-16 grid grid-cols-1 gap-x-6 gap-y-14 md:grid-cols-2 lg:grid-cols-3 lg:gap-x-8">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} data-skeleton-card="">
              <span className="skeleton-block aspect-[16/11] w-full animate-pulse rounded-[24px]" />
              <span className="skeleton-block mt-6 h-3 w-32 animate-pulse" />
              <span className="skeleton-block mt-4 h-7 w-2/3 animate-pulse" />
              <span className="skeleton-block mt-3 h-4 w-full animate-pulse" />
              <span className="skeleton-block mt-2 h-4 w-4/5 animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
