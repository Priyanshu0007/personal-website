"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useSelectedLayoutSegment } from "next/navigation";
import {
  LayoutGroup,
  cancelFrame,
  frame,
  motion,
  useReducedMotion,
} from "framer-motion";
import {
  ArrowUpRight,
  Briefcase,
  FileBadge,
  FileText,
  Home,
  Laptop,
  type LucideIcon,
} from "lucide-react";
import ThemeToggle from "@/components/ui/ThemeToggle";
import LogoMark from "@/components/ui/LogoMark";
import { trackUserAction, AnalyticsEvents } from "@/lib/analytics";
import type { NavItem, Social } from "@/types";

interface NavbarProps {
  name: string;
  shortName: string;
  navigation: NavItem[];
  socials?: Pick<Social, "github" | "linkedin">;
}

const TAB_ICONS: Record<string, LucideIcon> = {
  Home,
  Projects: Briefcase,
  Blogs: FileText,
  Uses: Laptop,
  Resume: FileBadge,
};

/** One spring for everything that slides, so the bars move as one piece. */
const SLIDE = {
  type: "spring",
  stiffness: 520,
  damping: 42,
  mass: 0.7,
} as const;

const iconButton =
  "flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-text transition-[border-color,transform] duration-150 hover:border-border-strong active:scale-95";

/**
 * Active links come from the root layout's selected segment, not the URL: the
 * static 404 for an unmatched URL (e.g. /projects/x/y/z) is prerendered once,
 * so a URL-based match would differ between that HTML and hydration.
 */
function isActiveSegment(segment: string | null, href: string): boolean {
  return href === "/" ? segment === null : segment === href.slice(1);
}

/**
 * Scroll state for both bars: `scrolled` once the page leaves the top,
 * `compact` while the reader heads down (the tab bar narrows and its labels
 * fold away), cleared as soon as they scroll back up.
 */
function useScrollState() {
  const [scrolled, setScrolled] = useState(false);
  const [compact, setCompact] = useState(false);
  const last = useRef(0);

  useEffect(() => {
    // Read in Framer Motion's batched read phase, before any frame writes
    // styles: a read after them forced a full layout of the page per frame.
    const read = () => {
      const y = window.scrollY;
      const delta = y - last.current;
      setScrolled(y > 40);
      if (y < 80) setCompact(false);
      else if (delta > 6) setCompact(true);
      else if (delta < -6) setCompact(false);
      if (Math.abs(delta) > 6 || y < 80) last.current = y;
    };
    const onScroll = () => frame.read(read);
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelFrame(read);
    };
  }, []);

  return { scrolled, compact };
}

export default function Navbar({ name, navigation }: NavbarProps) {
  const pathname = usePathname();
  const segment = useSelectedLayoutSegment();
  const reduce = useReducedMotion();
  const { scrolled, compact } = useScrollState();

  // Inline links on desktop: everything except Home (the mark) and Resume
  // (the button).
  const inlineLinks = navigation.filter(
    (item) => item.href !== "/" && item.label !== "Resume"
  );
  const resume = navigation.find((item) => item.label === "Resume");

  const track = (item: NavItem, where: string) =>
    trackUserAction(AnalyticsEvents.NAV_LINK_CLICK, {
      link_name: item.label,
      destination: item.href,
      location: where,
    });

  return (
    <>
      <header className="fixed inset-x-0 top-3 z-50 md:top-4">
        <div className="container">
          <nav
            aria-label="Main"
            className={`border-border-strong bg-bg/75 mx-auto flex h-14 items-center justify-between gap-4 rounded-full border py-0 pr-1.5 pl-5 backdrop-blur-md backdrop-saturate-150 transition-[max-width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] md:h-[60px] ${
              scrolled ? "max-w-[820px]" : "max-w-full"
            }`}
          >
            <Link
              href="/"
              id="nav-logo"
              aria-label={`${name} — home`}
              className="group flex min-h-11 items-center gap-3 rounded-lg"
              onClick={() => track({ label: "Home", href: "/" }, "navbar")}
            >
              <LogoMark className="h-7 w-7 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-rotate-6" />
              <span className="text-[0.9375rem] font-semibold tracking-[-0.02em]">
                {name}
              </span>
            </Link>

            <ul className="hidden items-center gap-1 md:flex">
              {inlineLinks.map((item) => {
                const active = isActiveSegment(segment, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      id={`nav-${item.label.toLowerCase()}-desktop`}
                      aria-current={active ? "page" : undefined}
                      onClick={() => track(item, "navbar")}
                      className={`relative flex min-h-11 items-center rounded-lg px-3.5 font-mono text-[0.75rem] font-medium tracking-[0.08em] uppercase transition-colors ${
                        active
                          ? "text-text"
                          : "text-text-secondary hover:text-text"
                      }`}
                    >
                      {item.label}
                      {active && (
                        <motion.span
                          layoutId="nav-active"
                          className="bg-primary absolute inset-x-3.5 bottom-2 h-px"
                          transition={SLIDE}
                        />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>

            <div className="flex items-center gap-2">
              <ThemeToggle className={iconButton} />
              {resume && (
                <Link
                  href={resume.href}
                  id="nav-resume-desktop"
                  onClick={() => track(resume, "navbar")}
                  className="btn btn-primary btn-sm hidden md:inline-flex"
                >
                  Resume
                  <ArrowUpRight aria-hidden="true" className="btn-icon" />
                </Link>
              )}
            </div>
          </nav>
        </div>
      </header>

      {/* Phones: a floating tab bar. One ink pill slides between tabs. */}
      <div className="tabbar pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-[max(14px,env(safe-area-inset-bottom))] md:hidden">
        <nav
          aria-label="Tabs"
          data-compact={compact ? "" : undefined}
          className="tabbar-nav border-border-strong bg-bg/80 pointer-events-auto rounded-full border shadow-[0_18px_40px_-18px_rgba(10,11,31,0.45)] backdrop-blur-xl backdrop-saturate-150"
        >
          <LayoutGroup id="tabbar">
            <ul className="flex items-stretch">
              {navigation.map((item) => {
                const active = isActiveSegment(segment, item.href);
                const Icon = TAB_ICONS[item.label] ?? FileText;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      id={`nav-${item.label.toLowerCase()}-mobile`}
                      aria-current={active ? "page" : undefined}
                      onClick={() => track(item, "tabbar")}
                      className="tab relative flex flex-col items-center justify-center rounded-full active:scale-90"
                    >
                      {active && (
                        <motion.span
                          layoutId="tab-pill"
                          // Only re-measure on navigation; the fold below is
                          // CSS and the pill follows it through inset-0.
                          layoutDependency={pathname}
                          aria-hidden="true"
                          className="bg-text absolute inset-0 rounded-full"
                          transition={reduce ? { duration: 0 } : SLIDE}
                        />
                      )}
                      <Icon
                        aria-hidden="true"
                        strokeWidth={2.1}
                        className={`relative h-5 w-5 transition-colors duration-300 ${
                          active ? "text-bg" : "text-text-secondary"
                        }`}
                      />
                      <span
                        className={`tab-label relative text-[10px] font-semibold tracking-wide transition-colors duration-300 ${
                          active ? "text-bg" : "text-text-secondary"
                        }`}
                      >
                        <span className="overflow-hidden">{item.label}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </LayoutGroup>
        </nav>
      </div>
    </>
  );
}
