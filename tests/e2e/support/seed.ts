/**
 * The fixed dataset the E2E app is built and served with.
 *
 * Pages are statically prerendered from this data at build time, so specs
 * that only read data can rely on it exactly. Specs that write data (the admin
 * CRUD specs) create their own uniquely named rows and delete them again; they
 * never change these rows.
 */
import type { InferInsertModel } from "drizzle-orm";
import type { blogs, projects } from "@/db/schema";
import { LOGIN_ADMINS, SESSION_ADMIN } from "@/tests/e2e/support/constants";

type ProjectSeed = InferInsertModel<typeof projects>;
type BlogSeed = InferInsertModel<typeof blogs>;

const img = (name: string) =>
  `https://cdn.jsdelivr.net/gh/e2e/assets/${name}.png`;

export const SEED_PROJECTS = [
  {
    slug: "orbit-analytics",
    title: "Orbit Analytics",
    description: "Real-time product analytics dashboard.",
    longDescription:
      "Orbit ingests millions of events per day.\n\nDashboards update live over server-sent events.",
    category: "next-js",
    techStack: ["Next.js", "TypeScript", "Drizzle", "Postgres", "Tailwind"],
    images: [img("orbit-1"), img("orbit-2"), img("orbit-3")],
    thumbnail: img("orbit-thumb"),
    liveUrl: "https://orbit.e2e.test",
    githubUrl: "https://github.com/e2e/orbit",
    isFavorite: true,
    featured: true,
    createdAt: "2025-08-01",
    highlights: ["Sub-second dashboards", "SOC2-ready audit log"],
    hide: false,
  },
  {
    slug: "pulse-fitness",
    title: "Pulse Fitness",
    description: "Workout tracker for iOS and Android.",
    longDescription: "Track sets, reps and streaks with offline sync.",
    category: "react-native",
    techStack: ["React Native", "Expo", "Reanimated"],
    images: [img("pulse-1"), img("pulse-2")],
    thumbnail: img("pulse-thumb"),
    liveUrl: null,
    githubUrl: "https://github.com/e2e/pulse",
    isFavorite: false,
    featured: true,
    createdAt: "2025-03-12",
    highlights: ["60fps animations"],
    hide: false,
  },
  {
    slug: "kanban-flow",
    title: "Kanban Flow",
    description: "Drag-and-drop kanban board.",
    longDescription: "Boards, columns and cards with keyboard support.",
    category: "react-js",
    techStack: ["React", "dnd-kit"],
    images: [],
    thumbnail: img("kanban-thumb"),
    liveUrl: null,
    githubUrl: null,
    isFavorite: true,
    featured: false,
    createdAt: "2024-11-02",
    highlights: [],
    hide: false,
  },
  {
    slug: "shell-toolkit",
    title: "Shell Toolkit",
    description: "A collection of CLI productivity scripts.",
    longDescription: "Small scripts that automate daily chores.",
    category: "other",
    techStack: ["Node.js", "Bash"],
    images: [img("shell-1")],
    thumbnail: img("shell-thumb"),
    liveUrl: null,
    githubUrl: "https://github.com/e2e/shell",
    isFavorite: false,
    featured: false,
    createdAt: "2024-06-20",
    highlights: [],
    hide: false,
  },
  {
    slug: "atlas-maps",
    title: "Atlas Maps",
    description: "Interactive map explorer.",
    longDescription: "Vector tiles, clustering and offline caching.",
    category: "react-js",
    techStack: ["React", "MapLibre", "Vite"],
    images: [img("atlas-1")],
    thumbnail: img("atlas-thumb"),
    liveUrl: "https://atlas.e2e.test",
    githubUrl: null,
    isFavorite: false,
    featured: false,
    createdAt: "2023-09-15",
    highlights: ["Works offline"],
    hide: false,
  },
  {
    slug: "stealth-prototype",
    title: "Stealth Prototype",
    description: "Not ready for the public yet.",
    longDescription: "Hidden from every public page.",
    category: "next-js",
    techStack: ["Next.js"],
    images: [],
    thumbnail: img("stealth-thumb"),
    liveUrl: null,
    githubUrl: null,
    isFavorite: true,
    featured: true,
    createdAt: "2025-09-01",
    highlights: [],
    hide: true,
  },
] satisfies ProjectSeed[];

export const SEED_BLOGS = [
  {
    id: "server-actions-deep-dive",
    title: "Server Actions Deep Dive",
    url: "https://medium.com/@e2e/server-actions-deep-dive",
    platform: "Medium",
    date: "2025-07-10",
    description: "How Server Actions replace API routes for mutations.",
    hide: false,
  },
  {
    id: "rn-performance",
    title: "React Native Performance Tips",
    url: "https://dev.to/e2e/rn-performance",
    platform: "Dev.to",
    date: "2025-05-02",
    description: "Profiling and fixing jank in React Native apps.",
    hide: false,
  },
  {
    id: "tailwind-v4-migration",
    title: "Migrating to Tailwind v4",
    url: "https://e2e.hashnode.dev/tailwind-v4",
    platform: "Hashnode",
    date: "2025-02-18",
    description: "What changed and how to move a real project over.",
    hide: false,
  },
  {
    id: "design-tokens",
    title: "Design Tokens in Practice",
    url: "https://e2e.test/blog/design-tokens",
    platform: "Personal",
    date: "2024-12-01",
    description: "Theming a glassmorphism UI with CSS variables.",
    hide: false,
  },
  {
    id: "hidden-draft",
    title: "Unpublished Draft",
    url: "https://e2e.test/blog/draft",
    platform: "Personal",
    date: "2025-09-09",
    description: "Should never appear publicly.",
    hide: true,
  },
] satisfies BlogSeed[];

export const SEED_ADMINS = [SESSION_ADMIN, ...LOGIN_ADMINS];

// ── Derived views used by specs ──────────────────────────────────

export const visibleProjects = SEED_PROJECTS.filter((p) => !p.hide);
export const hiddenProject = SEED_PROJECTS.find((p) => p.hide)!;
export const visibleBlogs = SEED_BLOGS.filter((b) => !b.hide);
export const hiddenBlog = SEED_BLOGS.find((b) => b.hide)!;

/** Visible projects, newest first (the default order on /projects). */
export const projectsNewestFirst = [...visibleProjects].sort((a, b) =>
  b.createdAt.localeCompare(a.createdAt)
);

export function seedProject(slug: string) {
  const project = SEED_PROJECTS.find((p) => p.slug === slug);
  if (!project) throw new Error(`No seed project "${slug}"`);
  return project;
}

/**
 * GitHub's issue search, as the mock services answer it for
 * GET /api/open-source: merged pull requests in other people's repositories,
 * and how many were opened in all.
 */
export const SEED_GITHUB = {
  openedPrs: 7,
  merged: [
    {
      title: "fix: keep the ripple inside rounded buttons",
      repo: "acme/ui-kit",
      number: 41,
      closedAt: "2026-11-20T10:00:00Z",
    },
    {
      title: "docs: explain the theme provider",
      repo: "acme/ui-kit",
      number: 38,
      closedAt: "2026-10-02T10:00:00Z",
    },
    {
      title: "feat: typed uniform buffers",
      repo: "shaders/gpu-kit",
      number: 112,
      closedAt: "2026-11-28T10:00:00Z",
    },
  ],
} as const;
