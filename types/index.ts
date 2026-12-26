export interface Project {
  id: number;
  slug: string;
  title: string;
  description: string;
  longDescription: string;
  category: "react-js" | "react-native" | "next-js" | "other";
  techStack: string[];
  images: string[];
  thumbnail: string;
  liveUrl: string | null;
  githubUrl: string | null;
  isFavorite: boolean;
  featured: boolean;
  createdAt: string;
  highlights: string[];
  hide: boolean;
}

export interface Social {
  github: string;
  linkedin: string;
  portfolio: string;
  medium: string;
  devto: string;
}

export interface Blog {
  id: string;
  title: string;
  url: string;
  platform: string;
  date: string;
  description: string;
  thumbnail?: string;
  hide: boolean;
}

export interface NavItem {
  label: string;
  href: string;
}

export interface SEOConfig {
  title: string;
  titleTemplate: string;
  description: string;
  siteUrl: string;
  ogImage: string;
  twitterHandle: string;
  keywords: string[];
}

export interface PersonalData {
  name: string;
  shortName: string;
  title: string;
  email: string;
  location: string;
  resumeUrl: string;
  socials: Social;
  navigation: NavItem[];
  seo: SEOConfig;
}

export interface LinkAction {
  label: string;
  href: string;
}

export interface HeroData {
  eyebrow: string;
  /** The h1, one entry per line. */
  headline: string[];
  summary: string;
  ctaPrimary: LinkAction;
  ctaSecondary: LinkAction;
  /** Under the headline: what scrolling does. */
  scrollHint: string;
  /** Corner note: what clicking the city does. */
  interactHint: string;
  /** Legend over the story: what the moving blue block stands for. */
  storyHint: string;
}

export interface StatementData {
  eyebrow: string;
  text: string;
}

export interface QuestionsData {
  headingLead: string;
  headingTail: string;
  items: string[];
}

export interface SectionIntro {
  eyebrow: string;
  heading: string;
}

export interface WorkSectionData extends SectionIntro {
  /** Slugs in the order the cards stack. It only sorts: a project shows when
   * it is featured, and featured ones not listed here follow, newest first. */
  order: string[];
  cta: LinkAction;
}

export interface LoopStage {
  title: string;
  body: string;
  tools: string[];
}

export interface LoopSectionData extends SectionIntro {
  stages: LoopStage[];
}

/** One merged pull request to someone else's repository. */
export interface OpenSourcePr {
  title: string;
  /** owner/name */
  repo: string;
  url: string;
  /** ISO date the PR was merged (closed). */
  mergedAt: string;
}

/** One merged pull request on the timeline the merge graph draws. */
export interface OpenSourceMerge {
  /** owner/name */
  repo: string;
  /** ISO date the PR was opened, when GitHub says. */
  openedAt: string | null;
  /** ISO date the PR was merged (closed). */
  mergedAt: string;
}

export interface OpenSourceRepo {
  /** owner/name */
  repo: string;
  merged: number;
}

/** What GET /api/open-source answers with. */
export interface OpenSourceStats {
  /** The GitHub account the numbers belong to. */
  login: string;
  mergedPrs: number;
  openedPrs: number;
  /** Repositories with at least one merged PR, most merged first. */
  repos: OpenSourceRepo[];
  /** Latest merged PRs, newest first. */
  recent: OpenSourcePr[];
  /** Every merged PR GitHub returned, oldest first: the merge graph. */
  timeline: OpenSourceMerge[];
  /** ISO date the numbers were read. */
  asOf: string;
}

export type OpenSourceResponse = OpenSourceStats | { error: string };

/** Copy for the open-source section; the numbers come from the API. */
export interface OpenSourceData extends SectionIntro {
  subheading: string;
  /** One line under the merge graph that says how to read it. */
  graphHint: string;
}

export type HobbyIcon = "waves" | "bike" | "gamepad" | "dumbbell";

export interface Hobby {
  icon: HobbyIcon;
  title: string;
  description: string;
}

export interface OffTheClockData extends SectionIntro {
  hobbies: Hobby[];
}

export interface WritingSectionData extends SectionIntro {
  cta: LinkAction;
}

export interface ContactData extends SectionIntro {
  subheading: string;
  email: string;
}

export interface LandingData {
  hero: HeroData;
  statement: StatementData;
  openSource: OpenSourceData;
  questions: QuestionsData;
  work: WorkSectionData;
  loop: LoopSectionData;
  offTheClock: OffTheClockData;
  writing: WritingSectionData;
  contact: ContactData;
}

/** /uses: one shelf of picks. `icon` is a key the page maps to a Lucide icon
 * (see `components/uses/`). */
export type UsesIcon = "code" | "sparkles" | "pen" | "gamepad" | "dumbbell";

export interface UsesItem {
  name: string;
  description: string;
}

export interface UsesSection {
  id: string;
  title: string;
  icon: UsesIcon;
  items: UsesItem[];
}

export interface UsesData {
  title: string;
  lede: string;
  sections: UsesSection[];
}

export type ProjectCategory = "all" | "react-js" | "react-native" | "next-js";
export type SortOrder = "newest" | "oldest";
