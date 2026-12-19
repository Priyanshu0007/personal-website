import { describe, it, expect, vi } from "vitest";
import {
  calendarTime,
  cleanUrl,
  cleanUrls,
  formatDate,
  formatMonthYear,
  parseCalendarDate,
} from "@/utils/formatters";

/**
 * Safari's Date parser: ISO strings only. `new Date("May 2026")` is
 * Invalid Date there, though Node and Chrome accept it.
 */
class SafariDate extends Date {
  constructor(value?: string | number | Date) {
    if (value === undefined) super();
    else if (typeof value === "string" && !/^\d{4}-\d{2}-\d{2}/.test(value))
      super(Number.NaN);
    else super(value);
  }
}

describe("utils/formatters", () => {
  describe("cleanUrl", () => {
    it.each([null, undefined, ""])("returns '' for %j", (input) => {
      expect(cleanUrl(input)).toBe("");
    });

    it("returns '' for whitespace-only input", () => {
      expect(cleanUrl("    ")).toBe("");
    });

    it("leaves an already clean URL untouched", () => {
      expect(cleanUrl("https://example.com/a.png")).toBe(
        "https://example.com/a.png"
      );
    });

    it("trims whitespace from both ends", () => {
      expect(cleanUrl("   https://example.com   ")).toBe("https://example.com");
      expect(cleanUrl("\n\thttps://example.com\t\n")).toBe(
        "https://example.com"
      );
    });

    it.each([
      ['"https://example.com"', "https://example.com"],
      ["'https://example.com'", "https://example.com"],
      ['  "https://example.com"  ', "https://example.com"],
      ['" https://example.com "', "https://example.com"],
      ['"https://example.com', "https://example.com"],
      ["https://example.com'", "https://example.com"],
    ])("strips wrapping quotes: %s → %s", (input, expected) => {
      expect(cleanUrl(input)).toBe(expected);
    });

    it("only strips ONE layer of quotes from each end", () => {
      expect(cleanUrl(`""https://example.com""`)).toBe('"https://example.com"');
    });

    it("preserves quotes, query strings and fragments inside the URL", () => {
      expect(cleanUrl("https://example.com/q?name='x'&b=1#top")).toBe(
        "https://example.com/q?name='x'&b=1#top"
      );
    });

    it("does not validate the URL (only sanitises it)", () => {
      expect(cleanUrl("not a url")).toBe("not a url");
    });
  });

  describe("cleanUrls", () => {
    it.each([null, undefined])("returns [] for %j", (input) => {
      expect(cleanUrls(input)).toEqual([]);
    });

    it("returns [] for an empty array", () => {
      expect(cleanUrls([])).toEqual([]);
    });

    it("cleans every URL and drops empty results", () => {
      const input = [
        ' "https://img1.png" ',
        "",
        "   ",
        null as unknown as string,
        "'https://img2.png'",
        '""',
      ];
      expect(cleanUrls(input)).toEqual([
        "https://img1.png",
        "https://img2.png",
      ]);
    });

    it("keeps the original order", () => {
      expect(cleanUrls(["c", "a", "b"])).toEqual(["c", "a", "b"]);
    });

    it("keeps duplicates (de-duplication is not its job)", () => {
      expect(cleanUrls(["x", '"x"'])).toEqual(["x", "x"]);
    });

    it("does not mutate the input array", () => {
      const input = ['"https://a.png"'];
      cleanUrls(input);
      expect(input).toEqual(['"https://a.png"']);
    });
  });

  describe("formatDate", () => {
    it.each([null, undefined, ""])("returns '' for %j", (input) => {
      expect(formatDate(input)).toBe("");
    });

    it.each(["not-a-valid-date", "2025-13-45", "yesterday"])(
      "returns '' for the invalid date string %j",
      (input) => {
        expect(formatDate(input)).toBe("");
      }
    );

    it("returns '' for an invalid Date object", () => {
      expect(formatDate(new Date("nope"))).toBe("");
    });

    it("formats an ISO date as 'MMM D, YYYY' in en-US", () => {
      expect(formatDate("2026-07-25T12:00:00")).toBe("Jul 25, 2026");
    });

    it("formats a date-only ISO string as that calendar day in any time zone", () => {
      expect(formatDate("2025-03-01")).toBe("Mar 1, 2025");
      expect(formatDate("2025-03-01", { month: "long", year: "numeric" })).toBe(
        "March 2025"
      );
    });

    it("reads a human date string in local time", () => {
      expect(formatDate("Mar 3, 2025")).toBe("Mar 3, 2025");
    });

    it("formats a Date object", () => {
      expect(formatDate(new Date(2025, 0, 15))).toBe("Jan 15, 2025");
    });

    it("accepts custom Intl options", () => {
      expect(
        formatDate(new Date(2025, 0, 15), { month: "long", year: "numeric" })
      ).toBe("January 2025");
      expect(formatDate(new Date(2025, 0, 15), { weekday: "long" })).toBe(
        "Wednesday"
      );
    });
  });

  describe("parseCalendarDate", () => {
    it.each([
      ["2026-07-13", Date.UTC(2026, 6, 13)],
      ["May 2026", Date.UTC(2026, 4, 1)],
      ["June 2026", Date.UTC(2026, 5, 1)],
      ["Sept 2023", Date.UTC(2023, 8, 1)],
      ["oct. 2023", Date.UTC(2023, 9, 1)],
      ["Mar 3, 2025", Date.UTC(2025, 2, 3)],
      [" December 25 2024 ", Date.UTC(2024, 11, 25)],
    ])("reads %j as a UTC calendar date", (input, expected) => {
      expect(parseCalendarDate(input)?.getTime()).toBe(expected);
    });

    it("reads the stored formats in Safari too", () => {
      vi.stubGlobal("Date", SafariDate);
      expect(new Date("May 2026").getTime()).toBeNaN();
      expect(parseCalendarDate("May 2026")?.getTime()).toBe(
        Date.UTC(2026, 4, 1)
      );
      expect(formatMonthYear("Oct 2023")).toBe("Oct 2023");
      expect(formatMonthYear("June 2026", "long")).toBe("June 2026");
    });

    it("falls back to the engine for full timestamps", () => {
      expect(parseCalendarDate("2026-07-25T12:00:00Z")?.toISOString()).toBe(
        "2026-07-25T12:00:00.000Z"
      );
    });

    it.each([null, undefined, "", "  ", "soon", "Ma 2026", "Smarch 2026"])(
      "returns null for %j",
      (input) => {
        expect(parseCalendarDate(input)).toBeNull();
      }
    );
  });

  describe("formatMonthYear", () => {
    it("formats month and year the same on every timezone", () => {
      expect(formatMonthYear("2026-07-01")).toBe("Jul 2026");
      expect(formatMonthYear("May 2026")).toBe("May 2026");
      expect(formatMonthYear("2025-03-03", "long")).toBe("March 2025");
    });

    it("shows the raw text when it isn't a date, never 'Invalid Date'", () => {
      expect(formatMonthYear("Coming soon")).toBe("Coming soon");
      expect(formatMonthYear(undefined)).toBe("");
    });
  });

  describe("calendarTime", () => {
    it("sorts mixed formats chronologically, undated last", () => {
      const dates = ["Oct 2023", "", "2026-07-13", "May 2026", "Sep 2023"];
      expect(
        [...dates].sort((a, b) => calendarTime(b) - calendarTime(a))
      ).toEqual(["2026-07-13", "May 2026", "Oct 2023", "Sep 2023", ""]);
    });
  });
});
