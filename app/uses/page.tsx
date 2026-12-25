import type { Metadata } from "next";
import PageHeader from "@/components/ui/PageHeader";
import UsesShowcase from "@/components/uses/UsesShowcase";
import { getPersonalData, getUsesData } from "@/lib/data";

const personal = getPersonalData();

export const metadata: Metadata = {
  title: "Uses",
  description:
    "The tools, software, and hardware Priyanshu Gupta uses daily for development, design, and productivity — from VS Code to React Native.",
  openGraph: {
    title: "Uses | Priyanshu Gupta",
    description:
      "The tools, software, and hardware Priyanshu Gupta uses daily for development, design, and productivity.",
    type: "website",
    images: [personal.seo.ogImage],
  },
  alternates: {
    canonical: "/uses",
  },
};

export default function UsesPage() {
  const uses = getUsesData();
  const picks = uses.sections.reduce((sum, s) => sum + s.items.length, 0);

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
        name: "Uses",
        item: `${personal.seo.siteUrl}/uses`,
      },
    ],
  };

  return (
    <div id="uses-page" className="pb-[var(--section-padding)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <PageHeader
        title={uses.title}
        lede={uses.lede}
        meta={`${uses.sections.length} shelves · ${picks} picks`}
      />
      <UsesShowcase sections={uses.sections} />
    </div>
  );
}
