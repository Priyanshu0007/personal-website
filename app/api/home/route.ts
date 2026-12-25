import { NextResponse } from "next/server";
import { db } from "@/db";
import { projects, blogs } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { cleanUrl, cleanUrls } from "@/utils/formatters";

export async function GET() {
  try {
    const featuredProjects = await db
      .select()
      .from(projects)
      .where(and(eq(projects.featured, true), eq(projects.hide, false)))
      .limit(6);

    const latestBlogs = await db
      .select()
      .from(blogs)
      .where(eq(blogs.hide, false))
      .limit(3);

    const cleanedProjects = featuredProjects.map((p) => ({
      ...p,
      thumbnail: cleanUrl(p.thumbnail),
      images: cleanUrls(p.images as string[]),
    }));

    const cleanedBlogs = latestBlogs.map((b) => ({
      ...b,
      url: cleanUrl(b.url),
    }));

    return NextResponse.json({
      projects: cleanedProjects,
      blogs: cleanedBlogs,
    });
  } catch (error) {
    console.error("Error fetching home data:", error);
    return NextResponse.json(
      { error: "Failed to fetch home data" },
      { status: 500 }
    );
  }
}
