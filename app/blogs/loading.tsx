"use client";

/** Mirrors the articles index: header and four cover cards. */
export default function BlogsLoading() {
  return (
    <div id="blogs-page" className="pb-[var(--section-padding)]">
      <div className="page-head container" aria-hidden="true">
        <span className="skeleton-block mb-5 h-3 w-56 animate-pulse" />
        <span className="skeleton-block h-[clamp(2.75rem,7.6vw,6.5rem)] w-2/3 max-w-[560px] animate-pulse" />
        <span className="skeleton-block mt-6 h-6 w-full max-w-[520px] animate-pulse" />
      </div>

      <div className="container mt-14 md:mt-20" aria-hidden="true">
        <div className="cover-grid">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              data-skeleton-card=""
              className="border-line rounded-[30px] border p-2.5"
            >
              <span className="skeleton-block block aspect-[16/10] animate-pulse rounded-[22px]" />
              <span className="flex items-end gap-4 px-3.5 pt-5 pb-3">
                <span className="flex-1">
                  <span className="skeleton-block h-3 w-36 animate-pulse" />
                  <span className="skeleton-block mt-4 h-7 w-4/5 animate-pulse" />
                  <span className="skeleton-block mt-3 h-4 w-3/5 animate-pulse" />
                </span>
                <span className="skeleton-block h-12 w-12 animate-pulse rounded-full" />
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
