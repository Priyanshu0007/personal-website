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

/** Apps with a privacy policy on this site, by slug. App stores and Google
 * keep these addresses, so don't move them. */
export const PRIVACY_POLICIES: Readonly<Record<string, string>> = {
  klame: "/projects/klame/privacy",
};

type Filed = Pick<Project, "category" | "techStack">;

/** A native iOS app. The database has no category for those, so they are
 * filed under "other" and recognised by their stack. */
export function isNativeIosApp({ category, techStack }: Filed): boolean {
  return category === "other" && techStack.includes("SwiftUI");
}

/** A phone app: its screenshots are portrait. */
export function isMobileApp(project: Filed): boolean {
  return project.category === "react-native" || isNativeIosApp(project);
}

/** `CATEGORY_LABELS` for one project, native iOS apps included. */
export function categoryLabel(project: Filed): string {
  return isNativeIosApp(project) ? "Swift" : CATEGORY_LABELS[project.category];
}

/** `PROJECT_KINDS` for one project, native iOS apps included. */
export function projectKind(project: Filed): string {
  return isMobileApp(project)
    ? PROJECT_KINDS["react-native"]
    : PROJECT_KINDS[project.category];
}
