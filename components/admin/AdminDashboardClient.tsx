"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import ProjectForm from "@/components/admin/ProjectForm";
import BlogForm from "@/components/admin/BlogForm";
import {
  toggleProjectVisibility,
  toggleBlogVisibility,
  deleteProject,
  deleteBlog,
} from "@/actions/admin";
import { useRouter } from "next/navigation";
import { IMAGE_BLUR_DATA_URL } from "@/utils/constants";
import { Eye, EyeOff, Loader2, Pencil, Plus, Star, Trash2 } from "lucide-react";

interface ProjectRow {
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

interface BlogRow {
  id: string;
  title: string;
  url: string;
  platform: string;
  date: string;
  description: string;
  thumbnail?: string | null;
  hide: boolean;
}

interface Props {
  projects: ProjectRow[];
  blogs: BlogRow[];
}

export default function AdminDashboardClient({ projects, blogs }: Props) {
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectRow | null>(null);
  const [showBlogForm, setShowBlogForm] = useState(false);
  const [editingBlog, setEditingBlog] = useState<BlogRow | null>(null);
  const [deletingId, setDeletingId] = useState<string | number | null>(null);
  const router = useRouter();

  const isModalOpen = showProjectForm || showBlogForm;

  // Close any open modal
  const closeModals = useCallback(() => {
    setShowProjectForm(false);
    setShowBlogForm(false);
    setEditingProject(null);
    setEditingBlog(null);
  }, []);

  // Handle browser back button to close modals (mobile UX)
  useEffect(() => {
    if (!isModalOpen) return;

    // Push a sentinel state so pressing back pops it instead of navigating away
    window.history.pushState({ adminModal: true }, "");

    const onPopState = (e: PopStateEvent) => {
      // Only close if we're popping our sentinel
      if (e.state?.adminModal !== true) {
        closeModals();
      } else {
        closeModals();
      }
    };

    window.addEventListener("popstate", onPopState);

    return () => {
      window.removeEventListener("popstate", onPopState);
    };
  }, [isModalOpen, closeModals]);

  // When a modal is closed programmatically (not via back button), pop the sentinel
  const handleCloseModal = useCallback(() => {
    closeModals();
    // Pop the sentinel we pushed — only if it exists
    if (window.history.state?.adminModal) {
      window.history.back();
    }
  }, [closeModals]);

  const handleDeleteProject = async (id: number) => {
    if (!confirm("Are you sure you want to delete this project?")) return;
    setDeletingId(id);
    await deleteProject(id);
    setDeletingId(null);
    router.refresh();
  };

  const handleDeleteBlog = async (id: string) => {
    if (!confirm("Are you sure you want to delete this blog?")) return;
    setDeletingId(id);
    await deleteBlog(id);
    setDeletingId(null);
    router.refresh();
  };

  const handleToggleProject = async (id: number, hide: boolean) => {
    await toggleProjectVisibility(id, hide);
    router.refresh();
  };

  const handleToggleBlog = async (id: string, hide: boolean) => {
    await toggleBlogVisibility(id, hide);
    router.refresh();
  };

  const liveProjects = projects.filter((p) => !p.hide).length;
  const liveBlogs = blogs.filter((b) => !b.hide).length;

  return (
    <>
      {/* ── Projects ───────────────────────────────────────────── */}
      <section className="mt-14 md:mt-16" aria-labelledby="admin-projects">
        <SectionHead
          id="admin-projects"
          title={`Projects (${projects.length})`}
          live={liveProjects}
          hidden={projects.length - liveProjects}
          addLabel="Add project"
          onAdd={() => setShowProjectForm(true)}
        />

        {projects.length > 0 ? (
          <ul className="panel divide-line mt-6 divide-y overflow-hidden">
            {projects.map((project) => (
              <li key={project.id} className="admin-row">
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <span className="bg-world relative h-12 w-[72px] flex-none overflow-hidden rounded-[10px]">
                    {project.thumbnail ? (
                      <Image
                        src={project.thumbnail}
                        alt={project.title}
                        fill
                        className="object-cover object-top"
                        sizes="72px"
                        placeholder="blur"
                        blurDataURL={IMAGE_BLUR_DATA_URL}
                      />
                    ) : null}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-base font-semibold tracking-[-0.02em]">
                      {project.title}
                    </h3>
                    <p className="text-text-muted mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-xs">
                      <span className="truncate">/{project.slug}</span>
                      <span aria-hidden="true">·</span>
                      <span>{project.category}</span>
                      {project.featured && (
                        <span className="text-primary inline-flex items-center gap-1">
                          <Star
                            aria-hidden="true"
                            className="h-3 w-3 fill-current"
                          />
                          Featured
                        </span>
                      )}
                    </p>
                  </div>
                  <StatusChip hidden={project.hide} />
                </div>

                <RowActions
                  hidden={project.hide}
                  deleting={deletingId === project.id}
                  onToggle={() => handleToggleProject(project.id, project.hide)}
                  onEdit={() => {
                    setEditingProject(project);
                    setShowProjectForm(true);
                  }}
                  onDelete={() => handleDeleteProject(project.id)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyRow>No projects yet. Add one above!</EmptyRow>
        )}
      </section>

      {/* ── Blogs ──────────────────────────────────────────────── */}
      <section className="mt-16 md:mt-20" aria-labelledby="admin-blogs">
        <SectionHead
          id="admin-blogs"
          title={`Blogs (${blogs.length})`}
          live={liveBlogs}
          hidden={blogs.length - liveBlogs}
          addLabel="Add blog"
          onAdd={() => setShowBlogForm(true)}
        />

        {blogs.length > 0 ? (
          <ul className="panel divide-line mt-6 divide-y overflow-hidden">
            {blogs.map((blog) => (
              <li key={blog.id} className="admin-row">
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-base font-semibold tracking-[-0.02em]">
                      {blog.title}
                    </h3>
                    <p className="text-text-muted mt-0.5 truncate font-mono text-xs">
                      {blog.platform} · {blog.date}
                    </p>
                  </div>
                  <StatusChip hidden={blog.hide} />
                </div>

                <RowActions
                  hidden={blog.hide}
                  deleting={deletingId === blog.id}
                  onToggle={() => handleToggleBlog(blog.id, blog.hide)}
                  onEdit={() => {
                    setEditingBlog(blog);
                    setShowBlogForm(true);
                  }}
                  onDelete={() => handleDeleteBlog(blog.id)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyRow>No blogs yet. Add one above!</EmptyRow>
        )}
      </section>

      {/* ── Modals ─────────────────────────────────────────────── */}
      {showProjectForm && (
        <ProjectForm
          initialData={
            editingProject
              ? {
                  ...editingProject,
                  liveUrl: editingProject.liveUrl ?? "",
                  githubUrl: editingProject.githubUrl ?? "",
                }
              : undefined
          }
          onClose={handleCloseModal}
        />
      )}

      {showBlogForm && (
        <BlogForm
          initialData={
            editingBlog
              ? { ...editingBlog, thumbnail: editingBlog.thumbnail ?? "" }
              : undefined
          }
          isEditing={!!editingBlog}
          onClose={handleCloseModal}
        />
      )}
    </>
  );
}

// ── Pieces ───────────────────────────────────────────────────────

function SectionHead({
  id,
  title,
  live,
  hidden,
  addLabel,
  onAdd,
}: {
  id: string;
  title: string;
  live: number;
  hidden: number;
  addLabel: string;
  onAdd: () => void;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 id={id} className="text-[clamp(1.5rem,2.8vw,2.125rem)]">
          {title}
        </h2>
        <p className="text-text-muted mt-1.5 font-mono text-xs tracking-[0.08em] uppercase">
          {live} live · {hidden} hidden
        </p>
      </div>
      <button type="button" onClick={onAdd} className="btn btn-primary btn-sm">
        <Plus aria-hidden="true" className="h-4 w-4" />
        {addLabel}
      </button>
    </div>
  );
}

function StatusChip({ hidden }: { hidden: boolean }) {
  return (
    <span className={`status ${hidden ? "status-hidden" : "status-live"}`}>
      {hidden ? "Hidden" : "Live"}
    </span>
  );
}

function RowActions({
  hidden,
  deleting,
  onToggle,
  onEdit,
  onDelete,
}: {
  hidden: boolean;
  deleting: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const ToggleIcon = hidden ? Eye : EyeOff;
  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={onToggle}
        className="btn btn-ghost btn-sm flex-1 sm:flex-none"
      >
        <ToggleIcon aria-hidden="true" className="h-4 w-4" />
        {hidden ? "Show" : "Hide"}
      </button>
      <button
        type="button"
        onClick={onEdit}
        className="btn btn-ghost btn-sm flex-1 sm:flex-none"
      >
        <Pencil aria-hidden="true" className="h-4 w-4" />
        Edit
      </button>
      <button
        type="button"
        onClick={onDelete}
        disabled={deleting}
        className="btn btn-ghost btn-sm btn-danger flex-1 sm:flex-none"
      >
        {deleting ? (
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
        ) : (
          <Trash2 aria-hidden="true" className="h-4 w-4" />
        )}
        {deleting ? "Deleting" : "Delete"}
      </button>
    </div>
  );
}

function EmptyRow({ children }: { children: React.ReactNode }) {
  return (
    <p className="border-border-strong text-text-muted mt-6 rounded-[24px] border border-dashed px-6 py-10 text-center">
      {children}
    </p>
  );
}
