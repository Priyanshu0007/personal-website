import type { Project } from "@/types";

/** The framework a project is filed under, as the filters name it. */
export const CATEGORY_LABELS: Record<Project["category"], string> = {
  "react-js": "React JS",
  "react-native": "React Native",
  "next-js": "Next.js",
  other: "Other",
};

/** What a project is, in plain words, for meta lines. */
export const PROJECT_KINDS: Record<Project["category"], string> = {
  "react-native": "Mobile app",
  "next-js": "Web app",
  "react-js": "Web app",
  other: "Project",
};
