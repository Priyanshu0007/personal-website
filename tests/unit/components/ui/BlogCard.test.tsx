import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import BlogCard from "@/components/ui/BlogCard";
import { AnalyticsEvents } from "@/lib/analytics";
import { trackUserAction } from "@/tests/mocks/analytics";
import { buildBlog } from "@/tests/fixtures/blogs";
import { renderWithUser } from "@/tests/helpers/render";

vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));

describe("<BlogCard />", () => {
  const blog = buildBlog({
    title: "Mastering React 19",
    platform: "Dev.to",
    date: "Mar 3, 2025",
    description: "Everything new in React 19.",
    url: "https://dev.to/test/react-19",
  });

  it("links to the external article in a new, safe tab", () => {
    renderWithUser(<BlogCard blog={blog} index={0} />);
    const link = screen.getByRole("link", {
      name: "Read article: Mastering React 19 on Dev.to",
    });
    expect(link).toHaveAttribute("href", "https://dev.to/test/react-19");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("renders title, platform badge, date and description", () => {
    renderWithUser(<BlogCard blog={blog} index={0} />);
    expect(
      screen.getByRole("heading", { name: "Mastering React 19" })
    ).toBeInTheDocument();
    expect(screen.getByText("Dev.to")).toBeInTheDocument();
    expect(screen.getByText("Mar 3, 2025")).toBeInTheDocument();
    expect(screen.getByText("Everything new in React 19.")).toBeInTheDocument();
  });

  it("uses an h3 by default and an h2 when `as='h2'`", () => {
    const { rerender } = renderWithUser(<BlogCard blog={blog} index={0} />);
    expect(screen.getByRole("heading", { level: 3 })).toBeInTheDocument();

    rerender(<BlogCard blog={blog} index={0} as="h2" />);
    expect(screen.getByRole("heading", { level: 2 })).toBeInTheDocument();
  });

  it.each([
    [0, "bg-world"],
    [1, "bg-primary-soft"],
    [2, "bg-steel"],
    [3, "bg-signal-soft"],
    [4, "bg-world"],
  ])("cycles the cover's tint by index (%i → %s)", (index, tone) => {
    const { container } = renderWithUser(
      <BlogCard blog={blog} index={index} />
    );
    expect(container.querySelector(`.${tone}`)).toBeInTheDocument();
  });

  it("renders the thumbnail only when the blog has one", () => {
    const { rerender } = renderWithUser(<BlogCard blog={blog} index={0} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();

    rerender(
      <BlogCard
        blog={{ ...blog, thumbnail: "https://cdn.jsdelivr.net/thumb.png" }}
        index={0}
      />
    );
    const img = screen.getByRole("img", {
      name: "Thumbnail for Mastering React 19",
    });
    expect(img).toHaveAttribute("src", "https://cdn.jsdelivr.net/thumb.png");
    expect(img).toHaveAttribute("loading", "lazy");
    expect(img).toHaveAttribute("data-placeholder", "blur");
  });

  it("tracks a BLOG_VIEW event with title and platform on click", async () => {
    const { user } = renderWithUser(<BlogCard blog={blog} index={0} />);
    await user.click(screen.getByRole("link"));

    expect(trackUserAction).toHaveBeenCalledTimes(1);
    expect(trackUserAction).toHaveBeenCalledWith(AnalyticsEvents.BLOG_VIEW, {
      blog_title: "Mastering React 19",
      platform: "Dev.to",
    });
  });
});
