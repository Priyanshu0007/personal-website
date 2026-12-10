/**
 * Project fixtures.
 *
 * - `buildProject()` makes a valid project; override only the fields a test cares about.
 * - `projectCatalog` is a fixed, varied set (every category, favourites,
 *   featured, hidden, mixed dates) for filtering/sorting tests.
 */
import type { Project } from "@/types";

let sequence = 0;

export function buildProject(overrides: Partial<Project> = {}): Project {
  sequence += 1;
  const n = sequence;
  return {
    id: n,
    slug: `project-${n}`,
    title: `Project ${n}`,
    description: `Short description for project ${n}.`,
    longDescription: `A much longer description for project ${n}.`,
    category: "react-js",
    techStack: ["React", "TypeScript"],
    images: [`https://cdn.jsdelivr.net/gh/test/project-${n}/1.png`],
    thumbnail: `https://cdn.jsdelivr.net/gh/test/project-${n}/thumb.png`,
    liveUrl: `https://project-${n}.example.com`,
    githubUrl: `https://github.com/test/project-${n}`,
    isFavorite: false,
    featured: false,
    createdAt: "2025-01-15",
    highlights: ["Fast", "Accessible"],
    hide: false,
    ...overrides,
  };
}

/** Input accepted by `createProject` / `updateProject` (no id, nullable URLs). */
export function buildProjectInput(overrides: Record<string, unknown> = {}) {
  const { id: _id, ...project } = buildProject();
  return { ...project, ...overrides };
}

export const projectCatalog: Project[] = [
  buildProject({
    id: 101,
    slug: "portfolio-site",
    title: "Portfolio Site",
    category: "next-js",
    createdAt: "2025-06-01",
    isFavorite: true,
    featured: true,
    techStack: ["Next.js", "React", "Tailwind CSS", "Drizzle", "Neon"],
  }),
  buildProject({
    id: 102,
    slug: "fitness-tracker",
    title: "Fitness Tracker",
    category: "react-native",
    createdAt: "2024-03-10",
    featured: true,
    techStack: ["React Native", "Expo"],
  }),
  buildProject({
    id: 103,
    slug: "kanban-board",
    title: "Kanban Board",
    category: "react-js",
    createdAt: "2023-11-20",
    isFavorite: true,
  }),
  buildProject({
    id: 104,
    slug: "cli-toolkit",
    title: "CLI Toolkit",
    category: "other",
    createdAt: "2024-08-05",
  }),
  buildProject({
    id: 105,
    slug: "secret-prototype",
    title: "Secret Prototype",
    category: "react-js",
    createdAt: "2025-09-09",
    featured: true,
    hide: true,
  }),
];
