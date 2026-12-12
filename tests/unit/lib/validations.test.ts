import { describe, it, expect } from "vitest";
import { contactSchema, projectSchema, blogSchema } from "@/lib/validations";
import { buildProjectInput } from "@/tests/fixtures/projects";
import { buildBlog } from "@/tests/fixtures/blogs";

/** Returns the error messages zod reports for one field. */
function fieldErrors(
  result: {
    success: boolean;
    error?: { issues: { path: PropertyKey[]; message: string }[] };
  },
  field: string
) {
  return (result.error?.issues ?? [])
    .filter((issue) => issue.path[0] === field)
    .map((issue) => issue.message);
}

describe("lib/validations", () => {
  // ── contactSchema ──────────────────────────────────────────────
  describe("contactSchema", () => {
    const valid = {
      name: "Ada Lovelace",
      email: "ada@example.com",
      message: "I would love to collaborate on a project with you.",
    };

    it("accepts a valid payload", () => {
      expect(contactSchema.safeParse(valid).success).toBe(true);
    });

    it("accepts names and messages exactly at the minimum length", () => {
      const result = contactSchema.safeParse({
        ...valid,
        name: "Al",
        message: "0123456789",
      });
      expect(result.success).toBe(true);
    });

    it("rejects a name shorter than 2 characters", () => {
      const result = contactSchema.safeParse({ ...valid, name: "A" });
      expect(fieldErrors(result, "name")).toEqual([
        "Name must be at least 2 characters.",
      ]);
    });

    it.each(["not-an-email", "a@", "@b.com", "a b@c.com", ""])(
      "rejects the invalid email %j",
      (email) => {
        const result = contactSchema.safeParse({ ...valid, email });
        expect(fieldErrors(result, "email")).toEqual([
          "Invalid email address.",
        ]);
      }
    );

    it("rejects a message shorter than 10 characters", () => {
      const result = contactSchema.safeParse({
        ...valid,
        message: "Too short",
      });
      expect(fieldErrors(result, "message")).toEqual([
        "Message must be at least 10 characters.",
      ]);
    });

    it("reports every invalid field at once", () => {
      const result = contactSchema.safeParse({
        name: "",
        email: "x",
        message: "",
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.map((i) => i.path[0]).sort()).toEqual([
        "email",
        "message",
        "name",
      ]);
    });

    it.each(["name", "email", "message"])(
      "rejects a payload missing %s",
      (field) => {
        const payload: Record<string, string> = { ...valid };
        delete payload[field];
        expect(contactSchema.safeParse(payload).success).toBe(false);
      }
    );

    it("rejects null values (FormData.get returns null for missing fields)", () => {
      expect(
        contactSchema.safeParse({ name: null, email: null, message: null })
          .success
      ).toBe(false);
    });

    it("strips unknown keys from the parsed output", () => {
      const result = contactSchema.safeParse({ ...valid, admin: true });
      expect(result.success && result.data).toEqual(valid);
    });
  });

  // ── projectSchema ──────────────────────────────────────────────
  describe("projectSchema", () => {
    const valid = buildProjectInput({
      slug: "my-cool-project",
      category: "react-js",
    });

    it("accepts a valid project", () => {
      expect(projectSchema.safeParse(valid).success).toBe(true);
    });

    it.each(["react-js", "react-native", "next-js", "other"])(
      "accepts the category %s",
      (category) => {
        expect(projectSchema.safeParse({ ...valid, category }).success).toBe(
          true
        );
      }
    );

    it.each(["vue", "all", "", "React-JS"])(
      "rejects the category %j",
      (category) => {
        expect(projectSchema.safeParse({ ...valid, category }).success).toBe(
          false
        );
      }
    );

    it.each(["my-project", "project2", "a", "123", "a-b-c-1"])(
      "accepts the slug %j",
      (slug) => {
        expect(projectSchema.safeParse({ ...valid, slug }).success).toBe(true);
      }
    );

    it.each([
      "My Project",
      "UPPER",
      "under_score",
      "dots.dots",
      "space ",
      "emoji-🚀",
    ])("rejects the slug %j", (slug) => {
      const result = projectSchema.safeParse({ ...valid, slug });
      expect(fieldErrors(result, "slug")).toContain(
        "Slug must be lowercase with hyphens only"
      );
    });

    it("rejects an empty slug with a 'required' message", () => {
      const result = projectSchema.safeParse({ ...valid, slug: "" });
      expect(fieldErrors(result, "slug")).toContain("Slug is required");
    });

    it.each([
      ["title", "Title is required"],
      ["description", "Description is required"],
      ["longDescription", "Long description is required"],
      ["createdAt", "Date is required"],
    ])("requires a non-empty %s", (field, message) => {
      const result = projectSchema.safeParse({ ...valid, [field]: "" });
      expect(fieldErrors(result, field)).toEqual([message]);
    });

    it("requires at least one tech in the tech stack", () => {
      const result = projectSchema.safeParse({ ...valid, techStack: [] });
      expect(fieldErrors(result, "techStack")).toEqual([
        "At least one tech is required",
      ]);
    });

    it("allows empty images and highlights arrays", () => {
      const result = projectSchema.safeParse({
        ...valid,
        images: [],
        highlights: [],
      });
      expect(result.success).toBe(true);
    });

    it("rejects an images array with a non-URL entry", () => {
      const result = projectSchema.safeParse({
        ...valid,
        images: ["https://ok.png", "not-a-url"],
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(["images", 1]);
      expect(result.error?.issues[0]?.message).toBe("Must be a valid URL");
    });

    it("rejects an invalid thumbnail URL", () => {
      const result = projectSchema.safeParse({
        ...valid,
        thumbnail: "thumb.png",
      });
      expect(fieldErrors(result, "thumbnail")).toEqual(["Must be a valid URL"]);
    });

    it.each([
      ["empty string", ""],
      ["null", null],
      ["a valid URL", "https://example.com"],
    ])("accepts %s for liveUrl and githubUrl", (_label, value) => {
      const result = projectSchema.safeParse({
        ...valid,
        liveUrl: value,
        githubUrl: value,
      });
      expect(result.success).toBe(true);
    });

    it("rejects malformed liveUrl / githubUrl values", () => {
      const result = projectSchema.safeParse({
        ...valid,
        liveUrl: "myproject.com",
        githubUrl: "github/repo",
      });
      expect(result.success).toBe(false);
      expect(fieldErrors(result, "liveUrl").length).toBeGreaterThan(0);
      expect(fieldErrors(result, "githubUrl").length).toBeGreaterThan(0);
    });

    it.each(["isFavorite", "featured", "hide"])(
      "requires %s to be a real boolean (no string coercion)",
      (field) => {
        expect(
          projectSchema.safeParse({ ...valid, [field]: "true" }).success
        ).toBe(false);
      }
    );

    it("produces field errors that the admin form can render", () => {
      const result = projectSchema.safeParse({
        ...valid,
        title: "",
        techStack: [],
      });
      expect(result.success).toBe(false);
      const flattened = result.error?.flatten().fieldErrors;
      expect(flattened).toMatchObject({
        title: ["Title is required"],
        techStack: ["At least one tech is required"],
      });
    });
  });

  // ── blogSchema ─────────────────────────────────────────────────
  describe("blogSchema", () => {
    const { thumbnail: _thumbnail, ...valid } = buildBlog({ id: "blog-1" });

    it("accepts a valid blog", () => {
      expect(blogSchema.safeParse(valid).success).toBe(true);
    });

    it.each([
      ["id", "ID is required"],
      ["title", "Title is required"],
      ["platform", "Platform is required"],
      ["date", "Date is required"],
      ["description", "Description is required"],
    ])("requires a non-empty %s", (field, message) => {
      const result = blogSchema.safeParse({ ...valid, [field]: "" });
      expect(fieldErrors(result, field)).toEqual([message]);
    });

    it.each(["invalid-url", "medium.com/post", ""])(
      "rejects the URL %j",
      (url) => {
        const result = blogSchema.safeParse({ ...valid, url });
        expect(fieldErrors(result, "url")).toEqual(["Must be a valid URL"]);
      }
    );

    it("requires hide to be a boolean", () => {
      expect(blogSchema.safeParse({ ...valid, hide: undefined }).success).toBe(
        false
      );
    });

    it.each([
      ["missing", undefined],
      ["empty", ""],
      ["null", null],
      ["a URL", "https://miro.medium.com/cover.png"],
    ])("accepts a cover image that is %s", (_label, thumbnail) => {
      expect(blogSchema.safeParse({ ...valid, thumbnail }).success).toBe(true);
    });

    it("rejects a cover image that isn't a URL", () => {
      const result = blogSchema.safeParse({ ...valid, thumbnail: "cover.png" });
      expect(result.success).toBe(false);
    });
  });
});
