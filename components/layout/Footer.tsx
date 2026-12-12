"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { trackUserAction, AnalyticsEvents } from "@/lib/analytics";
import type { NavItem, Social } from "@/types";

interface FooterProps {
  name: string;
  socials: Pick<Social, "github" | "linkedin" | "medium" | "devto">;
  navigation?: NavItem[];
  location?: string;
}

const DEFAULT_NAV: NavItem[] = [
  { label: "Home", href: "/" },
  { label: "Projects", href: "/projects" },
  { label: "Blogs", href: "/blogs" },
  { label: "Uses", href: "/uses" },
  { label: "Resume", href: "/resume" },
];

const STACK = ["Plan.", "Build.", "Ship.", "Measure."];

export default function Footer({
  name,
  socials,
  navigation = DEFAULT_NAV,
  location,
}: FooterProps) {
  const year = new Date().getFullYear();
  const firstName = name.split(" ")[0] ?? name;

  const socialLinks = [
    { platform: "github", label: "GitHub", href: socials.github },
    { platform: "linkedin", label: "LinkedIn", href: socials.linkedin },
    { platform: "medium", label: "Medium", href: socials.medium },
    { platform: "devto", label: "Dev.to", href: socials.devto },
  ];

  return (
    <footer className="mt-10 overflow-hidden pb-[96px] md:pb-0">
      <div className="container grid gap-12 py-16 md:grid-cols-[1.4fr_1fr_1fr] md:py-24">
        <div>
          <p className="eyebrow">The loop, again</p>
          <ul className="mt-4" aria-label="How I work">
            {STACK.map((word, i) => (
              <li
                key={word}
                className="text-[clamp(2.5rem,6vw,4.5rem)] leading-[0.95] font-semibold tracking-[-0.05em]"
                style={{ paddingLeft: `${i * 0.6}em` }}
                data-accent={i === 2 ? "" : undefined}
              >
                {word}
              </li>
            ))}
          </ul>
        </div>

        <nav aria-label="Footer">
          <p className="eyebrow">Pages</p>
          <ul className="mt-5 flex flex-col gap-1">
            {navigation.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() =>
                    trackUserAction(AnalyticsEvents.FOOTER_LINK_CLICK, {
                      link_name: item.label,
                      destination: item.href,
                    })
                  }
                  className="link-draw inline-flex min-h-11 items-center text-lg font-medium"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="eyebrow">Elsewhere</p>
          <ul className="mt-5 flex flex-col gap-1">
            {socialLinks.map((social) => (
              <li key={social.platform}>
                <a
                  href={social.href}
                  id={`footer-${social.platform}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Visit ${social.label} Profile`}
                  onClick={() =>
                    trackUserAction(AnalyticsEvents.SOCIAL_LINK_CLICK, {
                      platform: social.platform,
                      location: "footer",
                    })
                  }
                  className="group inline-flex min-h-11 items-center gap-1.5 text-lg font-medium"
                >
                  <span className="link-draw">{social.label}</span>
                  <ArrowUpRight
                    className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </a>
              </li>
            ))}
          </ul>
          {location && (
            <p className="text-text-muted mt-8 font-mono text-xs tracking-[0.08em] uppercase">
              Based in {location}
            </p>
          )}
        </div>
      </div>

      <div className="bp-rule" aria-hidden="true" />
      <div className="text-text-muted container flex flex-wrap items-center justify-between gap-3 py-5 text-sm">
        <p className="!text-text-muted text-sm">
          © {year} {name}. All rights reserved.
        </p>
        <Link
          href="/"
          id="footer-logo"
          aria-label={`Home - ${name}`}
          className="link-draw text-text font-medium"
        >
          {name}
        </Link>
        <p className="!text-text-muted text-sm">
          Built with Next.js &amp; TypeGPU
        </p>
      </div>

      <div
        aria-hidden="true"
        className="wordmark text-text container -mb-[0.1em] whitespace-nowrap select-none"
      >
        {Array.from(firstName.toLowerCase()).map((letter, i) => (
          <span key={i} className="wordmark-letter">
            {letter}
          </span>
        ))}
      </div>
    </footer>
  );
}
