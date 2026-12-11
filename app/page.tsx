import Link from "next/link";
import { Suspense, type CSSProperties } from "react";
import { ArrowUpRight, Bike, Dumbbell, Gamepad2, Waves } from "lucide-react";
import { getAllBlogs, getFeaturedProjects, getLandingData } from "@/lib/data";
import IntroLoader from "@/components/landing/IntroLoader";
import HeroMosaic from "@/components/landing/HeroMosaic";
import RotatingWord from "@/components/landing/RotatingWord";
import ScrollRevealText from "@/components/landing/ScrollRevealText";
import QuestionsPanel from "@/components/landing/QuestionsPanel";
import LoopDial from "@/components/landing/LoopDial";
import WorkCard from "@/components/landing/WorkCard";
import WritingRow from "@/components/landing/WritingRow";
import ContactForm from "@/components/ui/ContactForm";
import { envConfig } from "@/utils/envConfig";
import { INTRO_BOOT_SCRIPT } from "@/lib/intro";
import type { HobbyIcon, LinkAction, PastelTone } from "@/types";

// Revalidate every hour (3600 seconds) - ISR for incremental updates
export const revalidate = 3600;

const PROFILE_FALLBACK =
  "https://cdn.statically.io/gh/Priyanshu0007/CDN@main/profile.png";

const HOBBY_ICONS: Record<HobbyIcon, typeof Waves> = {
  waves: Waves,
  bike: Bike,
  gamepad: Gamepad2,
  dumbbell: Dumbbell,
};

const TONE_BG: Record<PastelTone, string> = {
  sky: "bg-sky",
  sage: "bg-sage",
  apricot: "bg-apricot",
  coral: "bg-coral",
};

/** Shapes for the proof numbers, echoing the hero mosaic. */
const PROOF_SHAPES = [
  "bg-coral rounded-full",
  "bg-sky rounded-none",
  "bg-lime rounded-t-full",
  "bg-sage rounded-tr-full",
];

/** Where each folder's tab sits along the top edge. */
const TAB_OFFSETS = ["left-[6%]", "left-[34%]", "left-[58%]", "left-[18%]"];

const enter = (i: number) => ({ "--enter-i": i }) as CSSProperties;

function Cta({
  action,
  id,
  ghost = false,
}: {
  action: LinkAction;
  id?: string;
  ghost?: boolean;
}) {
  return (
    <Link
      href={action.href}
      id={id}
      className={`cta ${ghost ? "cta-ghost" : ""}`}
    >
      <span className="cta-blob" aria-hidden="true">
        <ArrowUpRight className="h-5 w-5" />
      </span>
      <span className="cta-pill">{action.label}</span>
    </Link>
  );
}

async function WorkStack() {
  const projects = await getFeaturedProjects();
  return (
    <ol className="flex flex-col gap-6 md:gap-10">
      {projects.map((project, i) => (
        <li
          key={project.id}
          className="stack-card"
          style={{ "--stack-i": i } as CSSProperties}
        >
          <WorkCard project={project} index={i} total={projects.length} />
        </li>
      ))}
    </ol>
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
          className="bg-surface border-border h-[480px] animate-pulse rounded-[30px] border"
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
  const { hero, statement, proof, questions, work, loop } = landing;
  const { offTheClock, writing, contact } = landing;
  const [labelA, labelB, labelC] = hero.meta;

  return (
    <>
      {/* Runs before paint: decides whether this visit plays the intro. */}
      <script dangerouslySetInnerHTML={{ __html: INTRO_BOOT_SCRIPT }} />
      <IntroLoader />

      {/* ===================== HERO ===================== */}
      <section id="hero" className="pt-28 md:pt-36">
        <div
          data-enter
          className="container grid items-end gap-8 md:grid-cols-[1.7fr_1fr] md:gap-12"
        >
          <div style={enter(0)}>
            <p className="hand">{hero.eyebrow}</p>
            <h1 className="display mt-4">
              {hero.headlineLead}
              <RotatingWord words={hero.rotatingWords} />
            </h1>
          </div>
          <div style={enter(2)} className="md:pb-3">
            <p className="text-text max-w-[34ch] text-lg leading-snug font-medium tracking-[-0.015em] md:text-xl">
              {hero.summary}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Cta action={hero.ctaPrimary} id="hero-cta-primary" />
              <Cta action={hero.ctaSecondary} id="hero-cta-secondary" ghost />
            </div>
          </div>
        </div>

        <div className="band mt-12 md:mt-16">
          <div className="band-inner">
            <span
              className="band-corner -top-1 -left-[3px]"
              aria-hidden="true"
            />
            <span
              className="band-corner -top-1 -right-[3px]"
              aria-hidden="true"
            />
            <span
              className="band-corner -bottom-1 -left-[3px]"
              aria-hidden="true"
            />
            <span
              className="band-corner -right-[3px] -bottom-1"
              aria-hidden="true"
            />
            <dl className="contents">
              {[labelA, labelB, labelC].map((item, i) =>
                item ? (
                  <div
                    key={item.label}
                    className={`band-label ${
                      i === 0
                        ? "bottom-[calc(100%+8px)] left-3"
                        : i === 1
                          ? "right-3 bottom-[calc(100%+8px)]"
                          : "top-[calc(100%+8px)] right-3"
                    }`}
                  >
                    <dt className="sr-only">{item.label}</dt>
                    <dd>{item.value}</dd>
                  </div>
                ) : null
              )}
            </dl>
            <HeroMosaic />
            <p className="mosaic-hint font-hand text-text-secondary absolute top-[calc(100%+4px)] left-3 hidden text-xl md:block">
              psst, click a tile
            </p>
          </div>
        </div>
      </section>

      {/* ===================== WHAT I DO + PROOF ===================== */}
      <section id="about" className="paper section mt-16 md:mt-24">
        <div className="container grid gap-6 md:grid-cols-[1fr_2.4fr]">
          <p className="hand">{statement.eyebrow}</p>
          <ScrollRevealText
            text={statement.text}
            className="!text-text text-[clamp(1.75rem,3.6vw,3.25rem)] leading-[1.1] font-medium tracking-[-0.04em]"
          />
        </div>

        <ul className="container mt-20 grid grid-cols-2 gap-x-4 gap-y-12 md:mt-28 md:grid-cols-4 md:gap-8">
          {proof.map((item, i) => (
            <li key={item.label} className="proof-item flex flex-col gap-4">
              <div
                className={`proof-shape text-on-pastel grid aspect-square w-full max-w-[240px] place-items-center ${
                  PROOF_SHAPES[i % PROOF_SHAPES.length]
                }`}
              >
                <span className="text-[clamp(2.75rem,6vw,4.75rem)] leading-none font-semibold tracking-[-0.06em]">
                  {item.value}
                </span>
              </div>
              <p className="text-text max-w-[22ch] text-[0.9375rem] leading-snug font-medium">
                {item.label}
              </p>
            </li>
          ))}
        </ul>
      </section>

      {/* ===================== QUESTIONS ===================== */}
      <section id="questions" className="px-3 py-10 md:px-5">
        <QuestionsPanel
          data={questions}
          photoUrl={envConfig.profilePicUrl || PROFILE_FALLBACK}
        />
      </section>

      {/* ===================== SELECTED WORK ===================== */}
      <section id="work" className="section">
        <div className="container text-center">
          <p className="hand">{work.eyebrow}</p>
          <h2 className="display-md mx-auto mt-3 max-w-[16ch]">
            {work.heading}
          </h2>
        </div>
        <div className="container mt-14 md:mt-20">
          <Suspense fallback={<StackSkeleton />}>
            <WorkStack />
          </Suspense>
          <div className="mt-14 flex justify-center">
            <Link
              href={work.cta.href}
              id="view-all-projects"
              className="cta cta-ghost"
            >
              <span className="cta-blob" aria-hidden="true">
                <ArrowUpRight className="h-5 w-5" />
              </span>
              <span className="cta-pill">{work.cta.label}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* ===================== HOW I WORK ===================== */}
      <LoopDial data={loop} />

      {/* ===================== OFF THE CLOCK ===================== */}
      <section id="off-the-clock" className="section">
        <div className="container grid gap-4 lg:grid-cols-2">
          <div className="bg-surface border-border flex flex-col justify-between gap-10 rounded-[30px] border p-8 md:p-12">
            <div>
              <p className="hand">{offTheClock.eyebrow}</p>
              <h2 className="display-md mt-3 max-w-[10ch]">
                {offTheClock.heading}
              </h2>
            </div>
            <p className="font-hand text-text-secondary text-2xl">
              (hover the folders)
            </p>
          </div>

          <ul className="flex flex-col pt-12">
            {offTheClock.hobbies.map((hobby, i) => {
              const Icon = HOBBY_ICONS[hobby.icon];
              return (
                <li
                  key={hobby.title}
                  tabIndex={0}
                  className={`folder text-on-pastel rounded-[22px] outline-offset-4 ${
                    TONE_BG[hobby.tone]
                  } ${i > 0 ? "-mt-16" : ""} ${
                    i === offTheClock.hobbies.length - 1
                      ? "min-h-[200px]"
                      : "min-h-[168px]"
                  }`}
                >
                  <span
                    className={`folder-tab grid place-items-center ${
                      TAB_OFFSETS[i % TAB_OFFSETS.length]
                    }`}
                  >
                    <span className="font-hand pt-1 text-2xl">
                      {hobby.title}
                    </span>
                  </span>
                  <div className="flex items-start gap-4 px-6 pt-5 md:px-8">
                    <Icon
                      className="mt-0.5 h-5 w-5 flex-none"
                      aria-hidden="true"
                    />
                    <p className="!text-on-pastel/85 max-w-[44ch] text-[0.9375rem] leading-snug">
                      <span className="sr-only">{hobby.title}: </span>
                      {hobby.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ===================== WRITING ===================== */}
      <section id="latest-blogs" className="section">
        <div className="container">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="hand">{writing.eyebrow}</p>
              <h2 className="display-md mt-3">{writing.heading}</h2>
            </div>
            <Link
              href={writing.cta.href}
              id="view-all-blogs"
              className="cta cta-ghost"
            >
              <span className="cta-blob" aria-hidden="true">
                <ArrowUpRight className="h-5 w-5" />
              </span>
              <span className="cta-pill">{writing.cta.label}</span>
            </Link>
          </div>
          <div className="mt-12">
            <Suspense fallback={<RowsSkeleton />}>
              <WritingList />
            </Suspense>
          </div>
        </div>
      </section>

      {/* ===================== CONTACT ===================== */}
      <section id="contact" className="px-3 pb-10 md:px-5">
        <div className="bg-lime text-on-pastel grid gap-10 rounded-[32px] p-7 md:p-14 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
          <div className="flex flex-col">
            <p className="hand !text-on-pastel">{contact.eyebrow}</p>
            <h2 className="display-md mt-4 max-w-[10ch]">{contact.heading}</h2>
            <p className="!text-on-pastel/80 mt-6 max-w-[36ch] text-lg">
              {contact.subheading}
            </p>
            <p className="font-hand !text-on-pastel mt-auto hidden pt-10 text-3xl lg:block">
              it lands straight in my inbox →
            </p>
          </div>
          <div className="bg-surface text-text rounded-[24px] p-6 md:p-8">
            <ContactForm />
          </div>
        </div>
      </section>
    </>
  );
}
