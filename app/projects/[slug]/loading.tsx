"use client";

/** Mirrors the project page: header, framed hero, story and facts panel. */
export default function ProjectDetailLoading() {
  return (
    <div id="project-detail" className="pb-[var(--section-padding)]">
      <div className="page-head container" aria-hidden="true">
        <span className="skeleton-block h-10 w-24 animate-pulse rounded-full" />
        <span className="skeleton-block mt-14 h-3 w-40 animate-pulse" />
        <span className="skeleton-block mt-6 h-[clamp(2.25rem,5vw,4rem)] w-2/3 max-w-[620px] animate-pulse" />
        <span className="skeleton-block mt-6 h-6 w-full max-w-[520px] animate-pulse" />
        <div className="mt-9 flex gap-3">
          <span className="skeleton-block h-12 w-32 animate-pulse rounded-full" />
          <span className="skeleton-block h-12 w-36 animate-pulse rounded-full" />
        </div>
      </div>

      <div className="mt-14 px-3 md:mt-20 md:px-5" aria-hidden="true">
        <span className="skeleton-block mx-auto aspect-[16/9] max-h-[720px] w-full max-w-[1240px] animate-pulse rounded-[32px]" />
      </div>

      <div
        className="container mt-16 grid grid-cols-1 gap-14 md:mt-24 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-20"
        aria-hidden="true"
      >
        <div className="space-y-3">
          <span className="skeleton-block mb-6 h-8 w-56 animate-pulse" />
          <span className="skeleton-block h-4 w-full max-w-[640px] animate-pulse" />
          <span className="skeleton-block h-4 w-full max-w-[600px] animate-pulse" />
          <span className="skeleton-block h-4 w-3/4 max-w-[480px] animate-pulse" />
        </div>
        <span className="skeleton-block h-[320px] w-full animate-pulse rounded-[24px]" />
      </div>
    </div>
  );
}
