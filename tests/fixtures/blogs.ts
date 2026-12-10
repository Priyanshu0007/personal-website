/**
 * Blog fixtures.
 *
 * - `buildBlog()` makes a valid blog; override only the fields a test cares about.
 * - `blogCatalog` is a fixed set with one hidden post.
 */
import type { Blog } from "@/types";

let sequence = 0;

export function buildBlog(overrides: Partial<Blog> = {}): Blog {
  sequence += 1;
  const n = sequence;
  return {
    id: `blog-${n}`,
    title: `Blog Post ${n}`,
    url: `https://medium.com/@test/blog-post-${n}`,
    platform: "Medium",
    date: "2025-02-10",
    description: `Description of blog post ${n}.`,
    hide: false,
    ...overrides,
  };
}

export const blogCatalog: Blog[] = [
  buildBlog({
    id: "server-actions-guide",
    title: "A Guide to Server Actions",
    platform: "Medium",
    date: "2025-05-01",
  }),
  buildBlog({
    id: "react-native-perf",
    title: "React Native Performance Tips",
    platform: "Dev.to",
    url: "https://dev.to/test/react-native-perf",
    date: "2025-03-15",
  }),
  buildBlog({
    id: "tailwind-v4",
    title: "What's New in Tailwind v4",
    platform: "Hashnode",
    url: "https://test.hashnode.dev/tailwind-v4",
    date: "2025-01-20",
  }),
  buildBlog({
    id: "draft-post",
    title: "Unpublished Draft",
    platform: "Personal",
    date: "2025-07-07",
    hide: true,
  }),
];
