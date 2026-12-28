import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  getProjectBySlug,
  getProjectSlugs,
  getAdjacentProjects,
  getPersonalData,
} from "@/lib/data";
import BackButton from "@/components/ui/BackButton";
import PageHeader from "@/components/ui/PageHeader";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Code2,
  ShieldCheck,
  Star,
} from "lucide-react";
import dynamic from "next/dynamic";
import { IMAGE_BLUR_DATA_URL } from "@/utils/constants";
import {
  categoryLabel,
  isMobileApp,
  isNativeIosApp,
  PRIVACY_POLICIES,
  projectKind,
} from "@/utils/projects";

// Revalidate every hour (3600 seconds) - ISR for incremental updates
export const revalidate = 3600;

const MediaGallery = dynamic(() => import("@/components/ui/MediaGallery"), {
  loading: () => (
    <div className="skeleton-block aspect-video w-full rounded-[20px]" />
  ),
  ssr: true,
});

// Pre-generate all project pages at build time
export async function generateStaticParams() {
  const slugs = await getProjectSlugs();
  return slugs.map((slug) => ({ slug }));
}

// Dynamic metadata per project
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) return { title: "Project Not Found" };

  return {
    title: project.title,
    description: `${
      project.description
    } Built by Priyanshu Gupta with ${project.techStack
      .slice(0, 3)
      .join(", ")}.`,
    keywords: [
      project.title,
      ...project.techStack,
      "Priyanshu Gupta",
      "portfolio project",
    ],
    openGraph: {
      title: `${project.title} | Priyanshu Gupta`,
      description: project.description,
      type: "article",
      // No key at all without a screenshot: that's what lets Next use the
      // generated card (opengraph-image.tsx).
      ...(project.images[0] ? { images: [project.images[0]] } : {}),
    },
    alternates: {
      canonical: `/projects/${slug}`,
    },
  };
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);
  const personal = getPersonalData();

  if (!project) {
    notFound();
  }

  const { prev, next } = await getAdjacentProjects(slug);
  const isMobile = isMobileApp(project);
  const privacyPath = PRIVACY_POLICIES[slug];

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
      {
        "@type": "ListItem",
        position: 3,
        name: project.title,
        item: `${personal.seo.siteUrl}/projects/${slug}`,
      },
    ],
  };

  const isSoftwareApp =
    isMobile ||
    project.category === "react-js" ||
    project.category === "next-js";

  const projectJsonLd = {
    "@context": "https://schema.org",
    "@type": isSoftwareApp
      ? ["SoftwareApplication", "CreativeWork"]
      : "CreativeWork",
    name: project.title,
    description: project.description,
    applicationCategory: isMobile ? "MobileApplication" : "WebApplication",
    operatingSystem: isNativeIosApp(project)
      ? "iOS"
      : isMobile
        ? "iOS, Android"
        : "Web, Cross-platform",
    author: {
      "@type": "Person",
      name: personal.name,
      url: personal.seo.siteUrl,
    },
    creator: {
      "@type": "Person",
      name: personal.name,
      url: personal.seo.siteUrl,
    },
    datePublished: project.createdAt,
    image: project.thumbnail
      ? [project.thumbnail, ...project.images]
      : project.images,
    url: `${personal.seo.siteUrl}/projects/${slug}`,
    sameAs: [project.liveUrl, project.githubUrl].filter(Boolean) as string[],
    codeRepository: project.githubUrl || undefined,
    installUrl: project.liveUrl || undefined,
    keywords: project.techStack.join(", "),
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    featureList: project.highlights.join(", "),
  };

  const facts = [
    { label: "Type", value: categoryLabel(project) },
    { label: "Technologies", value: String(project.techStack.length) },
    { label: "Screenshots", value: String(project.images.length) },
  ];

  return (
    <article id="project-detail" className="pb-[var(--section-padding)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(projectJsonLd) }}
      />

      <PageHeader
        size="display-md"
        back={<BackButton />}
        meta={
          <>
            <span>{projectKind(project)}</span>
            {project.isFavorite && (
              <span className="tag tracking-normal normal-case">
                <Star aria-hidden="true" className="h-3 w-3 fill-current" />
                Favorite
              </span>
            )}
          </>
        }
        title={project.title}
        lede={project.description}
        actions={
          (project.liveUrl || project.githubUrl || privacyPath) && (
            <>
              {project.liveUrl && (
                <a
                  href={project.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  id="project-live-link"
                  aria-label={`View live demo of ${project.title}`}
                  className="btn btn-primary"
                >
                  Live site
                  <ArrowUpRight aria-hidden="true" className="btn-icon" />
                </a>
              )}
              {project.githubUrl && (
                <a
                  href={project.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  id="project-github-link"
                  aria-label={`View source code of ${project.title} on GitHub`}
                  className="btn btn-ghost"
                >
                  <Code2 aria-hidden="true" className="h-4 w-4" />
                  Source code
                </a>
              )}
              {privacyPath && (
                <Link
                  href={privacyPath}
                  id="project-privacy-link"
                  className="btn btn-ghost"
                >
                  <ShieldCheck aria-hidden="true" className="h-4 w-4" />
                  Privacy policy
                </Link>
              )}
            </>
          )
        }
      />

      {/* The product, framed on the world */}
      <div className="mt-14 px-3 md:mt-20 md:px-5" data-reveal="">
        <div className="shot-stage bg-world mx-auto max-w-[1240px] rounded-[32px] py-10 md:py-16">
          <div
            className={`shot-frame ${isMobile ? "max-w-[300px]" : "max-w-[1040px]"}`}
          >
            <div
              className={`shot-img ${isMobile ? "aspect-[9/16]" : "aspect-[16/10]"}`}
            >
              {project.thumbnail ? (
                <Image
                  src={project.thumbnail}
                  alt={`Main screenshot for ${project.title}`}
                  fill
                  className="object-cover object-top"
                  priority
                  // Phone apps have a 16:10 cover too: filling a 288×512 frame
                  // draws it 820px wide, and "300px" fetched a blurry copy.
                  sizes={
                    isMobile ? "820px" : "(max-width: 1200px) 100vw, 1040px"
                  }
                  placeholder="blur"
                  blurDataURL={IMAGE_BLUR_DATA_URL}
                />
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className="container mt-16 grid grid-cols-1 gap-14 md:mt-24 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-20">
        <div className="min-w-0 space-y-20">
          <section aria-labelledby="project-about">
            <h2
              id="project-about"
              className="text-[clamp(1.5rem,2.6vw,2.125rem)]"
            >
              About this project
            </h2>
            <div className="prose-lite mt-6">
              {project.longDescription.split("\n\n").map((paragraph, i) => (
                <p key={i}>{paragraph}</p>
              ))}
            </div>
          </section>

          {project.highlights.length > 0 && (
            <section aria-labelledby="project-features">
              <h2
                id="project-features"
                className="text-[clamp(1.5rem,2.6vw,2.125rem)]"
              >
                Key features
              </h2>
              <ul className="square-list border-line mt-6 max-w-[65ch] border-t">
                {project.highlights.map((highlight) => (
                  <li key={highlight} className="text-text text-lg">
                    {highlight}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {project.images.length > 0 && (
            <section aria-labelledby="project-screens">
              <h2
                id="project-screens"
                className="text-[clamp(1.5rem,2.6vw,2.125rem)]"
              >
                Screenshots
              </h2>
              <div className="mt-6">
                <MediaGallery
                  images={project.images}
                  title={project.title}
                  isMobile={isMobile}
                />
              </div>
            </section>
          )}
        </div>

        <aside className="self-start lg:sticky lg:top-28">
          <div className="panel p-6">
            <h2 className="text-lg font-semibold tracking-[-0.02em]">
              Project info
            </h2>
            <dl className="border-line mt-4 border-t">
              {facts.map((fact) => (
                <div
                  key={fact.label}
                  className="border-line flex items-baseline justify-between gap-4 border-b py-3"
                >
                  <dt className="text-text-muted font-mono text-xs tracking-[0.08em] uppercase">
                    {fact.label}
                  </dt>
                  <dd className="text-text font-semibold tabular-nums">
                    {fact.value}
                  </dd>
                </div>
              ))}
            </dl>
            <h3 className="text-text-muted mt-6 font-mono text-xs font-medium tracking-[0.08em] uppercase">
              Tech stack
            </h3>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {project.techStack.map((tech) => (
                <li key={tech} className="tag">
                  {tech}
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      {(prev || next) && (
        <nav aria-label="More projects" className="container mt-24 md:mt-32">
          <div className="border-line grid grid-cols-1 border-t sm:grid-cols-2">
            {prev ? (
              <Link
                href={`/projects/${prev.slug}`}
                transitionTypes={["nav-back"]}
                scroll={false}
                prefetch={true}
                className="pager-link group border-line border-b sm:border-r"
                id="project-prev"
              >
                <span className="meta">
                  <ArrowLeft
                    aria-hidden="true"
                    className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-x-0.5"
                  />
                  Previous project
                </span>
                <span className="text-[clamp(1.375rem,2.6vw,2rem)] leading-tight font-semibold tracking-[-0.03em]">
                  <span className="link-draw">{prev.title}</span>
                </span>
              </Link>
            ) : (
              <span className="border-line hidden border-r sm:block" />
            )}
            {next ? (
              <Link
                href={`/projects/${next.slug}`}
                transitionTypes={["nav-forward"]}
                scroll={false}
                prefetch={true}
                className="pager-link group border-line items-end border-b text-right"
                id="project-next"
              >
                <span className="meta">
                  Next project
                  <ArrowRight
                    aria-hidden="true"
                    className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5"
                  />
                </span>
                <span className="text-[clamp(1.375rem,2.6vw,2rem)] leading-tight font-semibold tracking-[-0.03em]">
                  <span className="link-draw">{next.title}</span>
                </span>
              </Link>
            ) : (
              <span />
            )}
          </div>
        </nav>
      )}
    </article>
  );
}
