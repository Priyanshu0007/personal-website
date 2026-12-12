import Link from "next/link";
import { Suspense, type CSSProperties } from "react";
import { ArrowUpRight } from "lucide-react";
import {
  getAllBlogs,
  getFeaturedProjects,
  getLandingData,
  getPersonalData,
} from "@/lib/data";
import IntroLoader from "@/components/landing/IntroLoader";
import HeroWorld from "@/components/landing/HeroWorld";
import ScrollRevealText from "@/components/landing/ScrollRevealText";
import OpenSource from "@/components/landing/OpenSource";
import QuestionsPanel from "@/components/landing/QuestionsPanel";
import WorkCard from "@/components/landing/WorkCard";
import StackList from "@/components/landing/StackList";
import WritingRow from "@/components/landing/WritingRow";
import OffTheClock from "@/components/landing/OffTheClock";
import ContactPanel from "@/components/ui/ContactPanel";
import { envConfig } from "@/utils/envConfig";

// Revalidate every hour (3600 seconds) - ISR for incremental updates
export const revalidate = 3600;

const PROFILE_FALLBACK =
  "https://cdn.statically.io/gh/Priyanshu0007/CDN@main/profile.png";

async function WorkStack() {
  const projects = await getFeaturedProjects();
  return (
    <StackList>
      {projects.map((project, i) => (
        <li
          key={project.id}
          className="stack-card"
          style={{ "--stack-i": i } as CSSProperties}
        >
          <WorkCard project={project} index={i} total={projects.length} />
        </li>
      ))}
    </StackList>
  );
}

async function WritingList() {
  const blogs = (await getAllBlogs()).slice(0, 4);
  return (
    <ul className="border-line border-t">
      {blogs.map((blog, i) => (
        <WritingRow key={blog.id} blog={blog} index={i} />
      ))}
    </ul>
  );
}

function StackSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      {[0, 1].map((i) => (
        <div
          key={i}
          className="bg-surface border-border h-[480px] animate-pulse rounded-[28px] border"
        />
      ))}
    </div>
  );
}

function RowsSkeleton() {
  return (
    <div className="border-line border-t" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="border-line h-28 animate-pulse border-b" />
      ))}
    </div>
  );
}

export default function Home() {
  const landing = getLandingData();
  const { hero, statement, openSource, questions, work, loop } = landing;
  const { offTheClock, writing, contact } = landing;
  const { socials } = getPersonalData();

  return (
    <>
      <IntroLoader />

      {/* ===================== HERO: the scroll-driven world ===================== */}
      <HeroWorld hero={hero} stages={loop.stages} stepsLabel={loop.eyebrow} />

      {/* ===================== WHAT I DO ===================== */}
      <section id="about" className="section">
        <div className="container grid gap-6 md:grid-cols-[1fr_2.4fr]">
          <p className="eyebrow" data-reveal="">
            {statement.eyebrow}
          </p>
          <ScrollRevealText
            text={statement.text}
            className="!text-text text-[clamp(1.75rem,3.6vw,3.25rem)] leading-[1.1] font-medium tracking-[-0.035em]"
          />
        </div>
      </section>

      {/* ===================== OPEN SOURCE ===================== */}
      <OpenSource data={openSource} githubUrl={socials.github} />

      {/* ===================== QUESTIONS ===================== */}
      <section id="questions" className="px-3 py-10 md:px-5">
        <QuestionsPanel
          data={questions}
          photoUrl={envConfig.profilePicUrl || PROFILE_FALLBACK}
        />
      </section>

      {/* ===================== SELECTED WORK ===================== */}
      <section id="work" className="section">
        <div className="container text-center" data-reveal="">
          <p className="eyebrow">{work.eyebrow}</p>
          <h2 className="display-md mx-auto mt-4 max-w-[16ch]">
            {work.heading}
          </h2>
        </div>
        <div className="container mt-14 md:mt-20">
          <Suspense fallback={<StackSkeleton />}>
            <WorkStack />
          </Suspense>
          <div className="mt-14 flex justify-center" data-reveal="">
            <Link
              href={work.cta.href}
              id="view-all-projects"
              className="btn btn-ghost"
            >
              {work.cta.label}
              <ArrowUpRight aria-hidden="true" className="btn-icon" />
            </Link>
          </div>
        </div>
      </section>

      {/* ===================== WRITING ===================== */}
      <section id="latest-blogs" className="section">
        <div className="container">
          <div
            className="flex flex-wrap items-end justify-between gap-6"
            data-reveal=""
          >
            <div>
              <p className="eyebrow">{writing.eyebrow}</p>
              <h2 className="display-md mt-4">{writing.heading}</h2>
            </div>
            <Link
              href={writing.cta.href}
              id="view-all-blogs"
              className="btn btn-ghost"
            >
              {writing.cta.label}
              <ArrowUpRight aria-hidden="true" className="btn-icon" />
            </Link>
          </div>
          <div className="mt-12">
            <Suspense fallback={<RowsSkeleton />}>
              <WritingList />
            </Suspense>
          </div>
        </div>
      </section>

      {/* ===================== OFF THE CLOCK ===================== */}
      <OffTheClock data={offTheClock} />

      {/* ===================== CONTACT ===================== */}
      <ContactPanel
        eyebrow={contact.eyebrow}
        heading={contact.heading}
        subheading={contact.subheading}
      />
    </>
  );
}
