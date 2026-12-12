import type { Metadata } from "next";
import PageHeader from "@/components/ui/PageHeader";
import ContactPanel from "@/components/ui/ContactPanel";
import ResumeViewer from "./ResumeViewerWrapper";
import ResumeActions from "./ResumeActions";
import { envConfig } from "@/utils/envConfig";
import { getPersonalData } from "@/lib/data";

export const metadata: Metadata = {
  title: "Resume",
  description:
    "View Priyanshu Gupta's professional experience, skills, and resume.",
  openGraph: {
    title: "Resume | Priyanshu Gupta",
    description:
      "View Priyanshu Gupta's professional experience, skills, and resume.",
    type: "website",
  },
  alternates: {
    canonical: "/resume",
  },
};

export default function ResumePage() {
  const resumeUrl = envConfig.resumeUrl;
  const personal = getPersonalData();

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
        name: "Resume",
        item: `${personal.seo.siteUrl}/resume`,
      },
    ],
  };

  return (
    <div id="resume" className="pb-[var(--section-padding)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <PageHeader
        title="My Resume"
        lede="My professional experience and technical skills."
        actions={resumeUrl ? <ResumeActions resumeUrl={resumeUrl} /> : null}
      />

      <div className="mt-14 px-3 md:mt-20 md:px-5" data-reveal="">
        <div className="shot-stage bg-world mx-auto max-w-[1240px] rounded-[32px] py-8 md:py-14">
          <div
            className="resume-sheet bg-surface relative aspect-[1/1.414] w-full max-w-[860px] overflow-hidden rounded-[14px] shadow-[0_40px_80px_-40px_rgba(10,11,31,0.55)]"
            data-lenis-prevent=""
          >
            <ResumeViewer resumeUrl={resumeUrl} />
          </div>
        </div>
      </div>

      <div className="mt-20 md:mt-28">
        <ContactPanel
          id="resume-contact"
          heading="Get in Touch"
          subheading="Have a question or want to work together? Leave a message!"
        />
      </div>
    </div>
  );
}
