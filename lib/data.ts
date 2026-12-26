import { cache } from "react";
import { unstable_cache } from "next/cache";
import { db } from "@/db";
import { projects, blogs } from "@/db/schema";
import { eq } from "drizzle-orm";
import type {
  LandingData,
  PersonalData,
  Project,
  Blog,
  UsesData,
} from "@/types";

import landingData from "@/data/landing.json";
import personalData from "@/data/personal.json";
import usesData from "@/data/uses.json";
import { envConfig } from "@/utils/envConfig";
import { calendarTime, cleanUrl, cleanUrls } from "@/utils/formatters";

/**
 * Helper to clean project data from the database
 */
function mapProject(p: Project): Project {
  return {
    ...p,
    thumbnail: cleanUrl(p.thumbnail),
    images: cleanUrls(p.images),
  };
}

/**
 * Newest first; the higher id wins a tie, so the order never changes between
 * reads. Sorted here, not in SQL: the dates are stored as loose text
 * ("2026-07-13", "May 2026").
 */
function newestProjectsFirst(a: Project, b: Project): number {
  return calendarTime(b.createdAt) - calendarTime(a.createdAt) || b.id - a.id;
}

function newestBlogsFirst(a: Blog, b: Blog): number {
  return calendarTime(b.date) - calendarTime(a.date) || (a.id < b.id ? -1 : 1);
}

export function getPersonalData(): PersonalData {
  const data = { ...personalData } as PersonalData;
  if (envConfig.resumeUrl) {
    data.resumeUrl = envConfig.resumeUrl;
  }
  return data;
}

export function getLandingData(): LandingData {
  return landingData as LandingData;
}

export function getUsesData(): UsesData {
  return usesData as UsesData;
}

export const getAllProjects = cache(
  unstable_cache(
    async (): Promise<Project[]> => {
      const result = await db
        .select()
        .from(projects)
        .where(eq(projects.hide, false));
      return result.map(mapProject).sort(newestProjectsFirst);
    },
    ["all-projects"],
    { tags: ["projects"], revalidate: 3600 }
  )
);

const readFeaturedProjects = unstable_cache(
  async (): Promise<Project[]> => {
    const result = await db
      .select()
      .from(projects)
      .where(eq(projects.featured, true));
    return result
      .filter((p) => !p.hide)
      .map(mapProject)
      .sort(newestProjectsFirst);
  },
  ["featured-projects"],
  { tags: ["projects"], revalidate: 3600 }
);

/**
 * The landing's projects, in the order `work.order` gives (the rest follow,
 * newest first). Ordered outside the cached read, so a new order shows with
 * the deploy that brings it.
 */
export const getFeaturedProjects = cache(async (): Promise<Project[]> => {
  const { order } = getLandingData().work;
  const place = ({ slug }: Project) => {
    const index = order.indexOf(slug);
    return index === -1 ? order.length : index;
  };
  return (await readFeaturedProjects()).toSorted((a, b) => place(a) - place(b));
});

export const getProjectBySlug = cache(
  (slug: string): Promise<Project | undefined> =>
    unstable_cache(
      async (s: string): Promise<Project | undefined> => {
        const result = await db
          .select()
          .from(projects)
          .where(eq(projects.slug, s))
          .limit(1);
        return result[0] && !result[0].hide ? mapProject(result[0]) : undefined;
      },
      [`project-${slug}`],
      { tags: ["projects"], revalidate: 3600 }
    )(slug)
);

export const getProjectSlugs = cache(
  unstable_cache(
    async (): Promise<string[]> => {
      const result = await db
        .select({ slug: projects.slug, hide: projects.hide })
        .from(projects);
      return result.filter((p) => !p.hide).map((p) => p.slug);
    },
    ["project-slugs"],
    { tags: ["projects"], revalidate: 3600 }
  )
);

export const getAdjacentProjects = cache(
  async (
    slug: string
  ): Promise<{ prev: Project | null; next: Project | null }> => {
    const allProjects = await getAllProjects();
    const index = allProjects.findIndex((p) => p.slug === slug);
    const prevProject = index > 0 ? (allProjects[index - 1] ?? null) : null;
    const nextProject =
      index < allProjects.length - 1 ? (allProjects[index + 1] ?? null) : null;
    return {
      prev: prevProject,
      next: nextProject,
    };
  }
);

/** A blog row as the pages use it: clean URLs, no cover when unset. */
function toBlog(row: typeof blogs.$inferSelect): Blog {
  const { thumbnail, ...rest } = row;
  const cover = cleanUrl(thumbnail);
  return {
    ...rest,
    url: cleanUrl(row.url),
    ...(cover ? { thumbnail: cover } : {}),
  };
}

export const getAllBlogs = cache(
  unstable_cache(
    async (): Promise<Blog[]> => {
      const result = await db.select().from(blogs).where(eq(blogs.hide, false));
      return result.map(toBlog).sort(newestBlogsFirst);
    },
    ["all-blogs"],
    { tags: ["blogs"], revalidate: 3600 }
  )
);

export const getBlogById = cache((id: string): Promise<Blog | undefined> =>
  unstable_cache(
    async (bId: string): Promise<Blog | undefined> => {
      const result = await db
        .select()
        .from(blogs)
        .where(eq(blogs.id, bId))
        .limit(1);
      return result[0] && !result[0].hide ? toBlog(result[0]) : undefined;
    },
    [`blog-${id}`],
    { tags: ["blogs"], revalidate: 3600 }
  )(id)
);
