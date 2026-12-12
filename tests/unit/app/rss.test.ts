/**
 * Unit tests for GET /rss.xml. The blog data is mocked.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET, revalidate } from "@/app/rss.xml/route";
import personalJson from "@/data/personal.json";
import { buildBlog } from "@/tests/fixtures/blogs";
import type { Blog } from "@/types";

const dataMock = vi.hoisted(() => ({
  getAllBlogs: vi.fn(async (): Promise<Blog[]> => []),
}));

vi.mock("@/lib/data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/data")>()),
  getAllBlogs: dataMock.getAllBlogs,
}));
vi.mock("@/db", () => ({ db: {} }));

const SITE = personalJson.seo.siteUrl;

async function feed(blogs: Blog[]) {
  dataMock.getAllBlogs.mockResolvedValue(blogs);
  const res = await GET();
  return { res, xml: await res.text() };
}

function items(xml: string) {
  return xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
}

/** Cheap well-formedness check: every element we emit is opened and closed. */
function expectBalancedTags(xml: string) {
  for (const tag of [
    "rss",
    "channel",
    "item",
    "title",
    "link",
    "description",
  ]) {
    const opened = xml.match(new RegExp(`<${tag}[\\s>]`, "g"))?.length ?? 0;
    const closed = xml.match(new RegExp(`</${tag}>`, "g"))?.length ?? 0;
    expect(closed, `<${tag}> open/close mismatch`).toBe(opened);
  }
  const cdataOpen = xml.match(/<!\[CDATA\[/g)?.length ?? 0;
  const cdataClose = xml.match(/\]\]>/g)?.length ?? 0;
  expect(cdataClose).toBe(cdataOpen);
}

beforeEach(() => {
  dataMock.getAllBlogs.mockResolvedValue([]);
});

describe("GET /rss.xml", () => {
  it("is revalidated hourly", () => {
    expect(revalidate).toBe(3600);
  });

  it("responds with XML and CDN cache headers", async () => {
    const { res } = await feed([]);
    expect(res.headers.get("Content-Type")).toBe(
      "application/xml; charset=utf-8"
    );
    expect(res.headers.get("Cache-Control")).toBe(
      "s-maxage=3600, stale-while-revalidate"
    );
  });

  it("produces a well-formed RSS 2.0 document with channel metadata", async () => {
    const { xml } = await feed([]);

    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<rss version="2.0"');
    expect(xml).toContain(
      `<title><![CDATA[${personalJson.name} — Blog Articles]]></title>`
    );
    expect(xml).toContain(`<link>${SITE}/blogs</link>`);
    expect(xml).toContain(`<atom:link href="${SITE}/rss.xml" rel="self"`);
    expect(xml).toContain("<language>en-us</language>");

    expectBalancedTags(xml);
  });

  it("renders one <item> per blog", async () => {
    const { xml } = await feed([buildBlog(), buildBlog(), buildBlog()]);
    expect(items(xml)).toHaveLength(3);
  });

  it("renders an empty channel when there are no blogs", async () => {
    const { xml } = await feed([]);
    expect(items(xml)).toHaveLength(0);
    expect(xml).toContain("</channel>");
  });

  it("links external articles directly", async () => {
    const { xml } = await feed([
      buildBlog({ id: "ext", url: "https://medium.com/@me/ext" }),
    ]);
    expect(items(xml)[0]).toContain("<link>https://medium.com/@me/ext</link>");
  });

  it("falls back to the on-site detail page for non-http URLs", async () => {
    const { xml } = await feed([
      buildBlog({ id: "local-post", url: "/drafts/local" }),
    ]);
    expect(items(xml)[0]).toContain(`<link>${SITE}/blogs/local-post</link>`);
  });

  it("uses a stable, non-permalink GUID per blog", async () => {
    const { xml } = await feed([buildBlog({ id: "stable-id" })]);
    expect(items(xml)[0]).toContain(
      `<guid isPermaLink="false">${SITE}/blogs/stable-id</guid>`
    );
  });

  it("formats pubDate as an RFC-822 (UTC) date", async () => {
    const { xml } = await feed([buildBlog({ date: "2025-03-15T00:00:00Z" })]);
    expect(items(xml)[0]).toContain(
      "<pubDate>Sat, 15 Mar 2025 00:00:00 GMT</pubDate>"
    );
  });

  it.each([
    ["an empty date", ""],
    ["an unparsable date", "sometime last spring"],
  ])("uses the current time for %s", async (_label, date) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-06-01T12:00:00Z"));

    const { xml } = await feed([buildBlog({ date })]);

    expect(items(xml)[0]).toContain(
      "<pubDate>Mon, 01 Jun 2026 12:00:00 GMT</pubDate>"
    );
    vi.useRealTimers();
  });

  it("wraps user content in CDATA so markup cannot break the feed", async () => {
    const { xml } = await feed([
      buildBlog({
        title: "Generics <T> & You",
        description: "Use <b>bold</b> & co.",
        platform: "Dev.to",
      }),
    ]);
    const item = items(xml)[0];

    expect(item).toContain("<title><![CDATA[Generics <T> & You]]></title>");
    expect(item).toContain(
      "<description><![CDATA[Use <b>bold</b> & co.]]></description>"
    );
    expect(item).toContain("<category><![CDATA[Dev.to]]></category>");
    expect(item).toContain(
      `<dc:creator><![CDATA[${personalJson.name}]]></dc:creator>`
    );
    expectBalancedTags(xml);
  });
});
