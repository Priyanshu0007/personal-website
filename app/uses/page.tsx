import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { Code2, Dumbbell, Gamepad2, PenTool, Sparkles } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import { getPersonalData } from "@/lib/data";

export const metadata: Metadata = {
  title: "Uses",
  description:
    "The tools, software, and hardware Priyanshu Gupta uses daily for development, design, and productivity — from VS Code to React Native.",
  openGraph: {
    title: "Uses | Priyanshu Gupta",
    description:
      "The tools, software, and hardware Priyanshu Gupta uses daily for development, design, and productivity.",
    type: "website",
  },
  alternates: {
    canonical: "/uses",
  },
};

const usesData = {
  development: {
    title: "Development",
    icon: Code2,
    items: [
      {
        name: "React Native & Expo",
        description:
          "My primary stack for building robust cross-platform mobile applications with native performance.",
      },
      {
        name: "React & Next.js",
        description:
          "My go-to frameworks for web development. Server components, routing, and incredible DX.",
      },
      {
        name: "TypeScript & JavaScript",
        description:
          "The core languages I use daily. Type safety with TypeScript is non-negotiable for large projects.",
      },
      {
        name: "Sentry",
        description:
          "Essential for error tracking and performance monitoring. Instrumental in reducing production app crashes.",
      },
      {
        name: "GrowthBook",
        description:
          "For feature flagging and A/B testing, enabling safe and controlled feature rollouts.",
      },
      {
        name: "Tailwind CSS",
        description:
          "Utility-first CSS that makes styling fast and consistent across web projects.",
      },
      {
        name: "Redux & Context API",
        description:
          "For managing complex global state across large-scale frontend applications.",
      },
    ],
  },
  ai: {
    title: "AI Tools",
    icon: Sparkles,
    items: [
      {
        name: "Claude Code",
        description:
          "My favorite AI coding assistant. Incredible for reasoning through complex coding tasks directly in the terminal.",
      },
      {
        name: "Cursor",
        description:
          "AI-first code editor. Tab completion and chat make coding feel like pair programming.",
      },
      {
        name: "Antigravity",
        description:
          "Next-level agentic coding assistant that helps automate and accelerate feature delivery.",
      },
    ],
  },
  design: {
    title: "Design",
    icon: PenTool,
    items: [
      {
        name: "Figma",
        description:
          "For UI/UX design, prototyping, and design system management.",
      },
      {
        name: "Adobe Suite",
        description:
          "For advanced graphic design, photo manipulation, and creating high-quality visual assets.",
      },
      {
        name: "Claude Design",
        description:
          "Leveraging Claude Artifacts for rapid UI prototyping, component brainstorming, and AI-driven design iterations.",
      },
      {
        name: "Google Stitch",
        description:
          "AI-powered generative UI design tool for turning prompts and sketches into interactive high-fidelity prototypes.",
      },
    ],
  },
  gaming: {
    title: "Gaming",
    icon: Gamepad2,
    items: [
      {
        name: "BGMI",
        description:
          "Battle Royale on mobile. Nothing like a chicken dinner after a coding session.",
      },
      {
        name: "Genshin Impact",
        description:
          "Open world exploration and beautiful anime aesthetics. My comfort game.",
      },
      {
        name: "Brawl Stars",
        description:
          "Quick 3v3 matches when I need a short break between deployments.",
      },
      {
        name: "Clash of Clans",
        description: "Strategic base building. Been playing since forever.",
      },
    ],
  },
  fitness: {
    title: "Fitness",
    icon: Dumbbell,
    items: [
      {
        name: "HIIT",
        description:
          "HIIT classes that push limits. Workout and Strength are my favorites.",
      },
      {
        name: "Swimming",
        description:
          "The ultimate full-body workout. Also my go-to for stress relief.",
      },
      {
        name: "Cycling",
        description:
          "Urban exploration on two wheels. Great for cardio and clearing the mind.",
      },
    ],
  },
};

export default function UsesPage() {
  const sections = Object.values(usesData);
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
        title="What I Use"
        lede="The tools, apps, and gear that power my daily workflow — from code to cardio."
      />

      <div className="container mt-14 md:mt-20">
        {sections.map((section) => {
          const Icon = section.icon;
          return (
            <section
              key={section.title}
              aria-labelledby={`uses-${section.title}`}
              className="border-line grid gap-8 border-t py-12 md:grid-cols-[1fr_2.2fr] md:gap-12 md:py-16"
            >
              <div className="flex items-center gap-4 self-start md:sticky md:top-28 md:flex-col md:items-start">
                <span
                  role="img"
                  aria-label={`${section.title} icon`}
                  className="bg-primary-soft text-primary grid h-12 w-12 flex-none place-items-center rounded-2xl"
                >
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </span>
                <div>
                  <h2
                    id={`uses-${section.title}`}
                    className="text-[clamp(1.75rem,3vw,2.5rem)]"
                  >
                    {section.title}
                  </h2>
                  <p className="text-text-muted mt-1 font-mono text-xs tracking-[0.08em] uppercase">
                    {section.items.length} picks
                  </p>
                </div>
              </div>

              <ul className="grid gap-x-10 sm:grid-cols-2">
                {section.items.map((item, i) => (
                  <li
                    key={item.name}
                    className="border-line border-b py-5 first:pt-0 sm:[&:nth-child(2)]:pt-0"
                    data-reveal=""
                    style={{ "--reveal-i": i % 2 } as CSSProperties}
                  >
                    <h3 className="text-[1.1875rem] font-semibold tracking-[-0.02em]">
                      {item.name}
                    </h3>
                    <p className="text-text-secondary mt-1.5">
                      {item.description}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
