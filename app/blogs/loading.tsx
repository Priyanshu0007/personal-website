"use client";

/** Mirrors the articles index: header and six article rows. */
export default function BlogsLoading() {
  return (
    <div id="blogs-page" className="pb-[var(--section-padding)]">
      <div className="page-head container" aria-hidden="true">
        <span className="skeleton-block h-[clamp(2.75rem,7.6vw,6.5rem)] w-2/3 max-w-[560px] animate-pulse" />
        <span className="skeleton-block mt-6 h-6 w-full max-w-[520px] animate-pulse" />
      </div>

      <div className="container mt-14 md:mt-20" aria-hidden="true">
        <div className="border-line border-t">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              data-skeleton-row=""
              className="border-line grid grid-cols-[1fr_auto] items-center gap-5 border-b px-2 py-7 md:grid-cols-[200px_1fr_auto] md:gap-8 md:px-5 md:py-8"
            >
              <span className="skeleton-block hidden aspect-[16/10] animate-pulse rounded-[16px] md:block" />
              <span>
                <span className="skeleton-block h-3 w-36 animate-pulse" />
                <span className="skeleton-block mt-4 h-7 w-4/5 animate-pulse" />
                <span className="skeleton-block mt-3 h-4 w-3/5 animate-pulse" />
              </span>
              <span className="skeleton-block h-12 w-12 animate-pulse rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
