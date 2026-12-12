import { db } from "@/db";
import { projects, blogs } from "@/db/schema";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import AdminDashboardClient from "@/components/admin/AdminDashboardClient";
import LogoutButton from "@/components/admin/LogoutButton";
import { cleanUrl, cleanUrls } from "@/utils/formatters";

export default async function AdminDashboard() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/admin/login");
  }

  const rawProjects = await db.select().from(projects).orderBy(projects.id);
  const rawBlogs = await db.select().from(blogs);

  // Clean data for the admin components
  const allProjects = rawProjects.map((p) => ({
    ...p,
    thumbnail: cleanUrl(p.thumbnail),
    images: cleanUrls(p.images),
  }));

  const allBlogs = rawBlogs.map((b) => ({
    ...b,
    url: cleanUrl(b.url),
    thumbnail: cleanUrl(b.thumbnail),
  }));

  return (
    <div className="page-head container pb-24">
      <header
        className="border-line flex flex-wrap items-end justify-between gap-6 border-b pb-8"
        data-enter=""
      >
        <div>
          <p className="text-text-secondary">
            Logged in as{" "}
            <span className="text-text font-semibold">
              {session.user?.name ?? session.user?.email}
            </span>
          </p>
          <h1 className="display-md mt-3">Admin</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/" className="btn btn-ghost btn-sm">
            View site
            <ArrowUpRight aria-hidden="true" className="btn-icon" />
          </Link>
          <LogoutButton />
        </div>
      </header>

      <AdminDashboardClient projects={allProjects} blogs={allBlogs} />
    </div>
  );
}
