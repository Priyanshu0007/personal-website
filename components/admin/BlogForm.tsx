"use client";

import { useState } from "react";
import { createBlog, updateBlog } from "@/actions/admin";
import { useRouter } from "next/navigation";
import { Field, FormModal, SwitchField } from "@/components/admin/FormParts";

interface BlogFormData {
  id: string;
  title: string;
  url: string;
  platform: string;
  date: string;
  description: string;
  hide: boolean;
}

const emptyBlog: BlogFormData = {
  id: "",
  title: "",
  url: "",
  platform: "Medium",
  date: new Date().toISOString().split("T")[0] || "",
  description: "",
  hide: false,
};

interface Props {
  initialData?: BlogFormData;
  isEditing?: boolean;
  onClose: () => void;
}

export default function BlogForm({
  initialData,
  isEditing = false,
  onClose,
}: Props) {
  const [form, setForm] = useState<BlogFormData>(initialData ?? emptyBlog);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const router = useRouter();

  const set = (key: keyof BlogFormData, value: unknown) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});

    const result = isEditing
      ? await updateBlog(initialData!.id, form)
      : await createBlog(form);

    if (result.error) {
      setErrors(result.error as Record<string, string[]>);
      setSaving(false);
      return;
    }

    setSaving(false);
    router.refresh();
    onClose();
  };

  return (
    <FormModal
      id="blog-form"
      title={isEditing ? "Edit Blog" : "New Blog"}
      onClose={onClose}
      onSubmit={handleSubmit}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn btn-ghost">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn btn-primary">
            {saving ? "Saving…" : isEditing ? "Update Blog" : "Create Blog"}
          </button>
        </>
      }
    >
      {!isEditing && (
        <Field label="ID (unique slug)" htmlFor="blog-id" error={errors.id}>
          <input
            id="blog-id"
            value={form.id}
            onChange={(e) =>
              set(
                "id",
                e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-")
              )
            }
            className="glass-input font-mono text-[0.9375rem]"
            placeholder="my-blog-post"
          />
        </Field>
      )}

      <Field label="Title" htmlFor="blog-title" error={errors.title}>
        <input
          id="blog-title"
          value={form.title}
          onChange={(e) => set("title", e.target.value)}
          className="glass-input"
          placeholder="Blog Post Title"
        />
      </Field>

      <Field label="Blog URL" htmlFor="blog-url" error={errors.url}>
        <input
          id="blog-url"
          value={form.url}
          onChange={(e) => set("url", e.target.value)}
          className="glass-input"
          placeholder="https://medium.com/@you/article"
        />
      </Field>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <Field label="Platform" htmlFor="blog-platform" error={errors.platform}>
          <select
            id="blog-platform"
            value={form.platform}
            onChange={(e) => set("platform", e.target.value)}
            className="glass-input"
          >
            <option value="Medium">Medium</option>
            <option value="Dev.to">Dev.to</option>
            <option value="Hashnode">Hashnode</option>
            <option value="Personal">Personal</option>
            <option value="Other">Other</option>
          </select>
        </Field>

        <Field label="Published date" htmlFor="blog-date" error={errors.date}>
          <input
            id="blog-date"
            type="date"
            value={form.date}
            onChange={(e) => set("date", e.target.value)}
            className="glass-input"
          />
        </Field>
      </div>

      <Field
        label="Description"
        htmlFor="blog-description"
        error={errors.description}
      >
        <textarea
          id="blog-description"
          value={form.description}
          onChange={(e) => set("description", e.target.value)}
          className="glass-input min-h-[110px]"
          placeholder="A short description of the blog post…"
        />
      </Field>

      <div className="flex sm:max-w-[50%]">
        <SwitchField
          label="Hidden"
          checked={form.hide}
          onChange={(v) => set("hide", v)}
        />
      </div>
    </FormModal>
  );
}
