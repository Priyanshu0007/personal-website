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
  headlineLead: string;
  rotatingWords: string[];
  summary: string;
  meta: { label: string; value: string }[];
  ctaPrimary: LinkAction;
  ctaSecondary: LinkAction;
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

export interface ProofItem {
  value: string;
  label: string;
}

export interface SectionIntro {
  eyebrow: string;
  heading: string;
}

export interface WorkSectionData extends SectionIntro {
  cta: LinkAction;
}

export interface LoopStage {
  title: string;
  /** One handwritten word on the stage card. */
  hand: string;
  body: string;
  tools: string[];
}

export interface LoopSectionData extends SectionIntro {
  note: string;
  stages: LoopStage[];
}

export type HobbyIcon = "waves" | "bike" | "gamepad" | "dumbbell";
export type PastelTone = "sky" | "sage" | "apricot" | "coral";

export interface Hobby {
  icon: HobbyIcon;
  title: string;
  description: string;
  tone: PastelTone;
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
  proof: ProofItem[];
  questions: QuestionsData;
  work: WorkSectionData;
  loop: LoopSectionData;
  offTheClock: OffTheClockData;
  writing: WritingSectionData;
  contact: ContactData;
}

export type ProjectCategory = "all" | "react-js" | "react-native" | "next-js";
export type SortOrder = "newest" | "oldest";
