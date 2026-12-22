"use client";

import { useState } from "react";
import { createProject, updateProject } from "@/actions/admin";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { IMAGE_BLUR_DATA_URL } from "@/utils/constants";
import {
  Field,
  FormModal,
  RemoveButton,
  SwitchField,
} from "@/components/admin/FormParts";

type ProjectCategory = "react-js" | "react-native" | "next-js" | "other";

interface ProjectFormData {
  id?: number;
  slug: string;
  title: string;
  description: string;
  longDescription: string;
  category: ProjectCategory;
  techStack: string[];
  images: string[];
  thumbnail: string;
  liveUrl: string;
  githubUrl: string;
  isFavorite: boolean;
  featured: boolean;
  createdAt: string;
  highlights: string[];
  hide: boolean;
}

const emptyProject: ProjectFormData = {
  slug: "",
  title: "",
  description: "",
  longDescription: "",
  category: "react-js",
  techStack: [],
  images: [],
  thumbnail: "",
  liveUrl: "",
  githubUrl: "",
  isFavorite: false,
  featured: false,
  createdAt: new Date().toISOString().split("T")[0] || "",
  highlights: [],
  hide: false,
};

interface Props {
  initialData?: ProjectFormData;
  onClose: () => void;
}

export default function ProjectForm({ initialData, onClose }: Props) {
  const isEditing = !!initialData?.id;
  const [form, setForm] = useState<ProjectFormData>(
    initialData ?? emptyProject
  );
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const router = useRouter();

  // For adding tech stack items
  const [techInput, setTechInput] = useState("");
  // For adding image URLs
  const [imageInput, setImageInput] = useState("");
  // For adding highlights
  const [highlightInput, setHighlightInput] = useState("");

  const set = (key: keyof ProjectFormData, value: unknown) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setSaveError(null);

    const payload = {
      ...form,
      liveUrl: form.liveUrl || null,
      githubUrl: form.githubUrl || null,
    };

    try {
      const result = isEditing
        ? await updateProject(initialData!.id!, payload)
        : await createProject(payload);

      if (result.error) {
        setErrors(result.error as Record<string, string[]>);
        return;
      }

      router.refresh();
      onClose();
    } catch (error) {
      // A rejected action: the database refused the row, or the request
      // failed. Production hides the reason, so name the likely one.
      console.error("Save failed:", error);
      setSaveError(
        "The project couldn't be saved. Check that no other project uses this slug, then try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const addTech = () => {
    if (techInput.trim()) {
      set("techStack", [...form.techStack, techInput.trim()]);
      setTechInput("");
    }
  };
  const addImage = () => {
    if (imageInput.trim()) {
      set("images", [...form.images, imageInput.trim()]);
      setImageInput("");
    }
  };
  const addHighlight = () => {
    if (highlightInput.trim()) {
      set("highlights", [...form.highlights, highlightInput.trim()]);
      setHighlightInput("");
    }
  };
  const onEnter = (add: () => void) => (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      add();
    }
  };

  return (
    <FormModal
      id="project-form"
      title={isEditing ? "Edit Project" : "New Project"}
      onClose={onClose}
      onSubmit={handleSubmit}
      error={saveError}
      wide
      footer={
        <>
          <button type="button" onClick={onClose} className="btn btn-ghost">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn btn-primary">
            {saving
              ? "Saving…"
              : isEditing
                ? "Update Project"
                : "Create Project"}
          </button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <Field label="Title" htmlFor="project-title" error={errors.title}>
          <input
            id="project-title"
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
            className="glass-input"
            placeholder="My Awesome Project"
          />
        </Field>

        <Field label="Slug" htmlFor="project-slug" error={errors.slug}>
          <input
            id="project-slug"
            value={form.slug}
            onChange={(e) =>
              set(
                "slug",
                e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-")
              )
            }
            className="glass-input font-mono text-[0.9375rem]"
            placeholder="my-awesome-project"
          />
        </Field>

        <Field
          label="Category"
          htmlFor="project-category"
          error={errors.category}
        >
          <select
            id="project-category"
            value={form.category}
            onChange={(e) => set("category", e.target.value)}
            className="glass-input"
          >
            <option value="react-js">React.js</option>
            <option value="react-native">React Native</option>
            <option value="next-js">Next.js</option>
            <option value="other">Other</option>
          </select>
        </Field>

        <Field
          label="Created at"
          htmlFor="project-created"
          error={errors.createdAt}
        >
          <input
            id="project-created"
            type="date"
            value={form.createdAt}
            onChange={(e) => set("createdAt", e.target.value)}
            className="glass-input"
          />
        </Field>
      </div>

      <Field
        label="Short description"
        htmlFor="project-description"
        error={errors.description}
      >
        <textarea
          id="project-description"
          value={form.description}
          onChange={(e) => set("description", e.target.value)}
          className="glass-input min-h-[88px]"
          placeholder="Brief project description…"
        />
      </Field>

      <Field
        label="Long description"
        htmlFor="project-long-description"
        error={errors.longDescription}
      >
        <textarea
          id="project-long-description"
          value={form.longDescription}
          onChange={(e) => set("longDescription", e.target.value)}
          className="glass-input min-h-[140px]"
          placeholder="Detailed project description…"
        />
      </Field>

      <Field
        label="Thumbnail URL"
        htmlFor="project-thumbnail"
        error={errors.thumbnail}
      >
        <input
          id="project-thumbnail"
          value={form.thumbnail}
          onChange={(e) => set("thumbnail", e.target.value)}
          className="glass-input"
          placeholder="https://cdn.example.com/thumb.png"
        />
        {form.thumbnail ? (
          <div className="bg-world mt-3 inline-block rounded-[14px] p-1.5">
            <div className="relative h-24 w-40 overflow-hidden rounded-[10px] bg-white sm:h-32 sm:w-56">
              <Image
                src={form.thumbnail}
                alt="Thumbnail preview"
                fill
                className="object-cover object-top"
                sizes="224px"
                placeholder="blur"
                blurDataURL={IMAGE_BLUR_DATA_URL}
              />
            </div>
          </div>
        ) : null}
      </Field>

      <Field
        label="Screenshot URLs"
        htmlFor="project-image"
        error={errors.images}
      >
        <div className="flex gap-2">
          <input
            id="project-image"
            value={imageInput}
            onChange={(e) => setImageInput(e.target.value)}
            onKeyDown={onEnter(addImage)}
            className="glass-input min-w-0 flex-1"
            placeholder="Paste image URL…"
          />
          <button
            type="button"
            onClick={addImage}
            className="btn btn-ghost shrink-0"
          >
            Add
          </button>
        </div>
        {form.images.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {form.images.map((img, i) => (
              <div
                key={i}
                className="group bg-world relative rounded-[12px] p-1"
              >
                <div className="relative h-16 w-24 overflow-hidden rounded-[9px] bg-white sm:h-20 sm:w-32">
                  {img ? (
                    <Image
                      src={img}
                      alt={`Preview ${i + 1}`}
                      fill
                      className="object-cover object-top"
                      sizes="128px"
                      placeholder="blur"
                      blurDataURL={IMAGE_BLUR_DATA_URL}
                    />
                  ) : null}
                </div>
                <RemoveButton
                  label={`Remove screenshot ${i + 1}`}
                  onClick={() =>
                    set(
                      "images",
                      form.images.filter((_, idx) => idx !== i)
                    )
                  }
                  className="bg-surface absolute -top-2 -right-2 z-10 shadow-[0_4px_10px_-4px_rgba(10,11,31,0.5)]"
                />
              </div>
            ))}
          </div>
        )}
      </Field>

      <Field label="Tech stack" htmlFor="project-tech" error={errors.techStack}>
        <div className="flex gap-2">
          <input
            id="project-tech"
            value={techInput}
            onChange={(e) => setTechInput(e.target.value)}
            onKeyDown={onEnter(addTech)}
            className="glass-input min-w-0 flex-1"
            placeholder="React, TypeScript, …"
          />
          <button
            type="button"
            onClick={addTech}
            className="btn btn-ghost shrink-0"
          >
            Add
          </button>
        </div>
        {form.techStack.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {form.techStack.map((tech, i) => (
              <li key={i} className="tag pr-1">
                {tech}
                <RemoveButton
                  label={`Remove ${tech}`}
                  onClick={() =>
                    set(
                      "techStack",
                      form.techStack.filter((_, idx) => idx !== i)
                    )
                  }
                  className="h-5 w-5"
                />
              </li>
            ))}
          </ul>
        )}
      </Field>

      <Field
        label="Highlights"
        htmlFor="project-highlight"
        error={errors.highlights}
      >
        <div className="flex gap-2">
          <input
            id="project-highlight"
            value={highlightInput}
            onChange={(e) => setHighlightInput(e.target.value)}
            onKeyDown={onEnter(addHighlight)}
            className="glass-input min-w-0 flex-1"
            placeholder="Key achievement or feature…"
          />
          <button
            type="button"
            onClick={addHighlight}
            className="btn btn-ghost shrink-0"
          >
            Add
          </button>
        </div>
        {form.highlights.length > 0 && (
          <ul className="square-list mt-3">
            {form.highlights.map((h, i) => (
              <li key={i} className="items-center text-sm">
                <span className="text-text flex-1 break-words">{h}</span>
                <RemoveButton
                  label={`Remove highlight ${i + 1}`}
                  onClick={() =>
                    set(
                      "highlights",
                      form.highlights.filter((_, idx) => idx !== i)
                    )
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </Field>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <Field
          label="Live URL (optional)"
          htmlFor="project-live-url"
          error={errors.liveUrl}
        >
          <input
            id="project-live-url"
            value={form.liveUrl}
            onChange={(e) => set("liveUrl", e.target.value)}
            className="glass-input"
            placeholder="https://myproject.com"
          />
        </Field>
        <Field
          label="GitHub URL (optional)"
          htmlFor="project-github-url"
          error={errors.githubUrl}
        >
          <input
            id="project-github-url"
            value={form.githubUrl}
            onChange={(e) => set("githubUrl", e.target.value)}
            className="glass-input"
            placeholder="https://github.com/…"
          />
        </Field>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <SwitchField
          label="Featured"
          checked={form.featured}
          onChange={(v) => set("featured", v)}
        />
        <SwitchField
          label="Favorite"
          checked={form.isFavorite}
          onChange={(v) => set("isFavorite", v)}
        />
        <SwitchField
          label="Hidden"
          checked={form.hide}
          onChange={(v) => set("hide", v)}
        />
      </div>
    </FormModal>
  );
}
