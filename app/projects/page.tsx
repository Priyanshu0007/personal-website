import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SearchX } from "lucide-react";
import { getAllProjects, getPersonalData } from "@/lib/data";
import PageHeader from "@/components/ui/PageHeader";
import ProjectCard from "@/components/ui/ProjectCard";
import ProjectFilters from "@/components/ui/ProjectFilters";
import ProjectShowcase from "@/components/projects/ProjectShowcase";
import { MAX_SHOTS } from "@/lib/gpu/projectWall";
import type { ProjectCategory, SortOrder } from "@/types";
import { calendarTime } from "@/utils/formatters";

// Revalidate every hour (3600 seconds) - ISR for incremental updates
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Projects",
  description:
    "Explore Priyanshu Gupta's portfolio of web and mobile projects built with React, Next.js, React Native, TypeScript, and more.",
  openGraph: {
    title: "Projects | Priyanshu Gupta",
    description:
      "Explore Priyanshu Gupta's portfolio of web and mobile projects built with React, Next.js, React Native, TypeScript, and more.",
    type: "website",
  },
  alternates: {
    canonical: "/projects",
  },
};

interface ProjectsPageProps {
  searchParams: Promise<{
    category?: string;
    sort?: string;
    favorites?: string;
  }>;
}

export default async function ProjectsPage({
  searchParams,
}: ProjectsPageProps) {
  const personal = getPersonalData();
  const params = await searchParams;
  const category = (params.category as ProjectCategory) || "all";
  const sort = (params.sort as SortOrder) || "newest";
  const showFavorites = params.favorites === "true";

  const all = await getAllProjects();
  let projects = all;

  // Filter by category
  if (category !== "all") {
    projects = projects.filter((p) => p.category === category);
  }

  // Filter favorites
  if (showFavorites) {
    projects = projects.filter((p) => p.isFavorite);
  }

  // Sort
  projects = [...projects].sort((a, b) => {
    const dateA = calendarTime(a.createdAt);
    const dateB = calendarTime(b.createdAt);
    return sort === "newest" ? dateB - dateA : dateA - dateB;
  });

  // Each project's screenshot layer in the WebGPU scene (wall + cards).
  const layers = new Map(all.slice(0, MAX_SHOTS).map((p, i) => [p.id, i]));

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: personal.seo.siteUrl,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Projects",
        item: `${personal.seo.siteUrl}/projects`,
      },
    ],
  };

  return (
    <div id="projects-page" className="pb-[var(--section-padding)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <PageHeader
        title="All Projects"
        lede="Everything I've built — from side projects to production apps."
      />

      <ProjectShowcase all={all} cardsKey={projects.map((p) => p.id).join(",")}>
        <div className="container mt-14 md:mt-20">
          <Suspense fallback={null}>
            <ProjectFilters />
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
        </div>
      </ProjectShowcase>
    </div>
  );
}
