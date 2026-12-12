import type { Metadata } from "next";
import { ArrowUpRight, PenLine } from "lucide-react";
import { getPersonalData, getAllBlogs } from "@/lib/data";
import BlogIndex from "@/components/blogs/BlogIndex";
import PageHeader from "@/components/ui/PageHeader";

// Revalidate every hour (3600 seconds) - ISR for incremental updates
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Blogs",
  description:
    "Read my latest articles, tutorials, and thoughts on software engineering and design.",
  alternates: {
    canonical: "/blogs",
  },
  openGraph: {
    title: "Blogs | Priyanshu Gupta",
    description:
      "Read my latest articles, tutorials, and thoughts on software engineering and design.",
    type: "website",
    url: "https://priyanshugupta.in/blogs",
    images: [
      {
        url: "https://priyanshugupta.in/og-blogs.png",
        width: 1200,
        height: 630,
        alt: "Priyanshu Gupta's Blog Articles",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Blogs | Priyanshu Gupta",
    description:
      "Read my latest articles, tutorials, and thoughts on software engineering and design.",
    images: ["https://priyanshugupta.in/og-blogs.png"],
  },
};

export default async function BlogsPage() {
  const blogs = await getAllBlogs();
  const personal = getPersonalData();
  const platforms = Array.from(new Set(blogs.map((b) => b.platform)));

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
        name: "Blogs",
        item: `${personal.seo.siteUrl}/blogs`,
      },
    ],
  };

  const elsewhere = [
    { label: "Medium", href: personal.socials.medium },
    { label: "Dev.to", href: personal.socials.devto },
  ];

  return (
    <div id="blogs-page" className="pb-[var(--section-padding)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <PageHeader
        title="My Blogs"
        meta={
          blogs.length > 0 ? (
            <>
              <span>Writing</span>
              <span aria-hidden="true" className="meta-sep" />
              <span>
                {blogs.length} {blogs.length === 1 ? "article" : "articles"}
              </span>
              <span aria-hidden="true" className="meta-sep" />
              <span>{platforms.join(" · ")}</span>
            </>
          ) : undefined
        }
        lede="A collection of articles, tutorials, and my thoughts on front-end development, animations, and software engineering."
      />

      <div className="container mt-14 md:mt-20">
        {blogs.length > 0 ? (
          <BlogIndex blogs={blogs} />
        ) : (
          <div className="contact-panel flex flex-col items-start gap-5 rounded-[28px] p-8 md:p-12">
            <span className="bg-surface text-primary grid h-12 w-12 place-items-center rounded-2xl">
              <PenLine aria-hidden="true" className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-[clamp(1.5rem,2.6vw,2rem)]">
                No Articles Yet
              </h2>
              <p className="text-text-secondary mt-2">
                I&apos;m working on some exciting new content. Check back soon!
              </p>
            </div>
          </div>
        )}

        <div
          className="mt-16 flex flex-wrap items-center justify-between gap-6 md:mt-24"
          data-reveal=""
        >
          <p className="text-text max-w-[30ch] text-[clamp(1.25rem,2vw,1.625rem)] leading-snug font-semibold tracking-[-0.03em]">
            Find more of my writing on Medium and Dev.to.
          </p>
          <div className="flex flex-wrap gap-3">
            {elsewhere.map((site) => (
              <a
                key={site.label}
                href={site.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Visit my ${site.label} profile`}
                className="btn btn-ghost"
              >
                {site.label}
                <ArrowUpRight aria-hidden="true" className="btn-icon" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
