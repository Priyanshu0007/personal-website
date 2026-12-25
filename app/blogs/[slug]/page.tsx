import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import { getBlogById, getAllBlogs, getPersonalData } from "@/lib/data";
import BackButton from "@/components/ui/BackButton";
import type { CSSProperties } from "react";
import BlogCard from "@/components/ui/BlogCard";
import PageHeader from "@/components/ui/PageHeader";
import { ArrowUpRight } from "lucide-react";
import { IMAGE_BLUR_DATA_URL } from "@/utils/constants";
import { formatDate } from "@/utils/formatters";

// Revalidate every hour (3600 seconds) - ISR for incremental updates
export const revalidate = 3600;

export async function generateStaticParams() {
  const blogs = await getAllBlogs();
  return blogs.map((blog) => ({ slug: blog.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const blog = await getBlogById(slug);
  if (!blog) return { title: "Blog Not Found" };

  const personal = getPersonalData();
  const canonicalUrl = `${personal.seo.siteUrl}/blogs/${slug}`;

  return {
    title: blog.title,
    description: blog.description,
    keywords: [
      blog.title,
      blog.platform,
      "Priyanshu Gupta",
      "software engineering blog",
    ],
    openGraph: {
      title: `${blog.title} | Priyanshu Gupta`,
      description: blog.description,
      type: "article",
      url: canonicalUrl,
      publishedTime: blog.date,
      // No key at all without a cover: that's what lets Next use the generated
      // card (opengraph-image.tsx). The Twitter card copies whichever it gets.
      ...(blog.thumbnail ? { images: [{ url: blog.thumbnail }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: `${blog.title} | Priyanshu Gupta`,
      description: blog.description,
    },
    alternates: {
      canonical: canonicalUrl,
    },
  };
}

export default async function BlogDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const blog = await getBlogById(slug);

  if (!blog) {
    notFound();
  }

  const personal = getPersonalData();
  const allBlogs = await getAllBlogs();
  const relatedBlogs = allBlogs.filter((b) => b.id !== blog.id).slice(0, 3);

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
      {
        "@type": "ListItem",
        position: 3,
        name: blog.title,
        item: `${personal.seo.siteUrl}/blogs/${slug}`,
      },
    ],
  };

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: blog.title,
    description: blog.description,
    image: blog.thumbnail ? [blog.thumbnail] : [personal.seo.ogImage],
    datePublished: blog.date,
    author: {
      "@type": "Person",
      name: personal.name,
      url: personal.seo.siteUrl,
    },
    publisher: {
      "@type": "Person",
      name: personal.name,
      url: personal.seo.siteUrl,
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": `${personal.seo.siteUrl}/blogs/${slug}`,
    },
    url: blog.url,
  };

  const dateLabel =
    formatDate(blog.date, {
      month: "long",
      day: "numeric",
      year: "numeric",
    }) || blog.date;

  return (
    <article id="blog-detail" className="pb-[var(--section-padding)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />

      <PageHeader
        size="display-md"
        back={<BackButton />}
        meta={
          <>
            <span>{blog.platform}</span>
            <span aria-hidden="true" className="meta-sep" />
            <time dateTime={blog.date}>{dateLabel}</time>
          </>
        }
        title={blog.title}
        lede={blog.description}
      />

      <div className="container mt-14 md:mt-20">
        {blog.thumbnail && (
          <div
            className="shot-stage bg-world mb-6 rounded-[32px]"
            data-reveal=""
          >
            <div className="shot-frame max-w-[960px]">
              <div className="shot-img aspect-video">
                <Image
                  src={blog.thumbnail}
                  alt={`Hero image for article: ${blog.title}`}
                  fill
                  className="object-cover"
                  sizes="(max-width: 1200px) 100vw, 960px"
                  priority
                  placeholder="blur"
                  blurDataURL={IMAGE_BLUR_DATA_URL}
                />
              </div>
            </div>
          </div>
        )}

        <div
          className="contact-panel grid items-end gap-8 rounded-[32px] p-7 md:grid-cols-[1fr_auto] md:p-12"
          data-reveal=""
        >
          <div>
            <h2 className="text-[clamp(1.625rem,3vw,2.5rem)]">
              Read Full Article on {blog.platform}
            </h2>
            <p className="text-text-secondary mt-4 max-w-[48ch] text-lg">
              This article was published on {blog.platform}. The full piece, its
              comments and the discussion live there.
            </p>
          </div>
          <a
            href={blog.url}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary self-start md:self-end"
            id="read-external-blog-btn"
          >
            <span>Read on {blog.platform}</span>
            <ArrowUpRight aria-hidden="true" className="btn-icon" />
          </a>
        </div>

        {relatedBlogs.length > 0 && (
          <section aria-labelledby="more-articles" className="mt-20 md:mt-28">
            <h2 id="more-articles" className="display-md" data-reveal="">
              More Articles
            </h2>
            <ul className="border-line mt-10 border-t">
              {relatedBlogs.map((b, idx) => (
                <li
                  key={b.id}
                  className="border-line border-b"
                  data-reveal=""
                  style={{ "--reveal-i": idx } as CSSProperties}
                >
                  <BlogCard blog={b} index={idx} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </article>
  );
}
