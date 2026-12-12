"use server";

import { db } from "@/db";
import { projects, blogs } from "@/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath, revalidateTag } from "next/cache";
import { cleanUrl, cleanUrls } from "@/utils/formatters";
import { projectSchema, blogSchema } from "@/lib/validations";

// ── Toggle visibility ───────────────────────────────────────────

export async function toggleProjectVisibility(
  id: number,
  currentHideStatus: boolean
) {
  await db
    .update(projects)
    .set({ hide: !currentHideStatus })
    .where(eq(projects.id, id));

  revalidateTag("projects", "default");
  revalidatePath("/admin");
  revalidatePath("/projects");
  revalidatePath("/");
}

export async function toggleBlogVisibility(
  id: string,
  currentHideStatus: boolean
) {
  await db
    .update(blogs)
    .set({ hide: !currentHideStatus })
    .where(eq(blogs.id, id));

  revalidateTag("blogs", "default");
  revalidatePath("/admin");
  revalidatePath("/blogs");
  revalidatePath("/");
}

// ── Create Project ──────────────────────────────────────────────

export async function createProject(formData: unknown) {
  const parsed = projectSchema.safeParse(formData);
  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors };
  }

  const data = parsed.data;

  await db.insert(projects).values({
    slug: data.slug,
    title: data.title,
    description: data.description,
    longDescription: data.longDescription,
    category: data.category,
    techStack: data.techStack,
    images: cleanUrls(data.images),
    thumbnail: cleanUrl(data.thumbnail),
    liveUrl: cleanUrl(data.liveUrl) || null,
    githubUrl: cleanUrl(data.githubUrl) || null,
    isFavorite: data.isFavorite,
    featured: data.featured,
    createdAt: data.createdAt,
    highlights: data.highlights,
    hide: data.hide,
  });

  revalidateTag("projects", "default");
  revalidatePath("/admin");
  revalidatePath("/projects");
  revalidatePath("/");
  return { success: true };
}

// ── Update Project ──────────────────────────────────────────────

export async function updateProject(id: number, formData: unknown) {
  const parsed = projectSchema.safeParse(formData);
  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors };
  }

  const data = parsed.data;

  await db
    .update(projects)
    .set({
      slug: data.slug,
      title: data.title,
      description: data.description,
      longDescription: data.longDescription,
      category: data.category,
      techStack: data.techStack,
      images: cleanUrls(data.images),
      thumbnail: cleanUrl(data.thumbnail),
      liveUrl: cleanUrl(data.liveUrl) || null,
      githubUrl: cleanUrl(data.githubUrl) || null,
      isFavorite: data.isFavorite,
      featured: data.featured,
      createdAt: data.createdAt,
      highlights: data.highlights,
      hide: data.hide,
    })
    .where(eq(projects.id, id));

  revalidateTag("projects", "default");
  revalidatePath("/admin");
  revalidatePath("/projects");
  revalidatePath(`/projects/${data.slug}`);
  revalidatePath("/");
  return { success: true };
}

// ── Delete Project ──────────────────────────────────────────────

export async function deleteProject(id: number) {
  await db.delete(projects).where(eq(projects.id, id));
  revalidateTag("projects", "default");
  revalidatePath("/admin");
  revalidatePath("/projects");
  revalidatePath("/");
  return { success: true };
}

// ── Create Blog ─────────────────────────────────────────────────

export async function createBlog(formData: unknown) {
  const parsed = blogSchema.safeParse(formData);
  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors };
  }

  const data = parsed.data;

  await db.insert(blogs).values({
    id: data.id,
    title: data.title,
    url: cleanUrl(data.url),
    platform: data.platform,
    date: data.date,
    description: data.description,
    thumbnail: data.thumbnail ? cleanUrl(data.thumbnail) : null,
    hide: data.hide,
  });

  revalidateTag("blogs", "default");
  revalidatePath("/admin");
  revalidatePath("/blogs");
  revalidatePath("/");
  return { success: true };
}

// ── Update Blog ─────────────────────────────────────────────────

export async function updateBlog(originalId: string, formData: unknown) {
  const parsed = blogSchema.safeParse(formData);
  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors };
  }

  const data = parsed.data;

  await db
    .update(blogs)
    .set({
      title: data.title,
      url: cleanUrl(data.url),
      platform: data.platform,
      date: data.date,
      description: data.description,
      thumbnail: data.thumbnail ? cleanUrl(data.thumbnail) : null,
      hide: data.hide,
    })
    .where(eq(blogs.id, originalId));

  revalidateTag("blogs", "default");
  revalidatePath("/admin");
  revalidatePath("/blogs");
  revalidatePath("/");
  return { success: true };
}

// ── Delete Blog ─────────────────────────────────────────────────

export async function deleteBlog(id: string) {
  await db.delete(blogs).where(eq(blogs.id, id));
  revalidateTag("blogs", "default");
  revalidatePath("/admin");
  revalidatePath("/blogs");
  revalidatePath("/");
  return { success: true };
}
