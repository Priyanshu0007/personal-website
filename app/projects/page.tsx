import type { Metadata } from "next";
import { getAllProjects, getPersonalData } from "@/lib/data";
import PageHeader from "@/components/ui/PageHeader";
import ProjectShowcase from "@/components/projects/ProjectShowcase";
import ProjectGrid from "@/components/projects/ProjectGrid";

// Revalidate every hour (3600 seconds) - ISR for incremental updates
export const revalidate = 3600;

const personal = getPersonalData();

export const metadata: Metadata = {
  title: "Projects",
  description:
    "Explore Priyanshu Gupta's portfolio of web and mobile projects built with React, Next.js, React Native, TypeScript, and more.",
  openGraph: {
    title: "Projects | Priyanshu Gupta",
    description:
      "Explore Priyanshu Gupta's portfolio of web and mobile projects built with React, Next.js, React Native, TypeScript, and more.",
    type: "website",
    images: [personal.seo.ogImage],
  },
  alternates: {
    canonical: "/projects",
  },
};

export default async function ProjectsPage() {
  const all = await getAllProjects();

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

      <ProjectShowcase all={all}>
        <div className="container mt-14 md:mt-20">
          <ProjectGrid all={all} />
        </div>
      </ProjectShowcase>
    </div>
  );
}
