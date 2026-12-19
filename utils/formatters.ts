/**
 * Cleans a URL string by removing leading/trailing spaces and quotes.
 * This is useful for fixing malformed data that might come from external sources or databases.
 */
export function cleanUrl(url: string | null | undefined): string {
  if (!url) return "";

  // Remove spaces and literal double/single quotes from start and end
  return url
    .trim()
    .replace(/^["']|["']$/g, "")
    .trim();
}

/**
 * Cleans an array of URL strings.
 */
export function cleanUrls(urls: string[] | null | undefined): string[] {
  if (!urls) return [];
  return urls.map(cleanUrl).filter(Boolean);
}

/**
 * Formats a date string or Date object into a localized human-readable string.
 * Defaults to "MMM D, YYYY" format in en-US locale.
 *
 * A date-only ISO string ("2025-03-03") is a calendar date: JavaScript reads
 * it as UTC midnight, so it is formatted in UTC too, or it would show the
 * day before anywhere west of Greenwich. Other strings ("Mar 3, 2025") are
 * read and formatted in local time.
 */
export function formatDate(
  dateInput: string | Date | null | undefined,
  options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "short",
    day: "numeric",
  }
): string {
  if (!dateInput) return "";

  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(date.getTime())) return "";

  const dateOnly =
    typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateInput);
  return date.toLocaleDateString(
    "en-US",
    dateOnly ? { timeZone: "UTC", ...options } : options
  );
}

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

function monthIndex(word: string): number {
  const name = word.toLowerCase();
  if (name.length < 3) return -1;
  return MONTHS.findIndex((month) => month.startsWith(name));
}

/**
 * Reads the loose dates stored for projects and blogs ("2026-07-13",
 * "May 2026", "Sept 2023", "Mar 3, 2025") the same way in every browser.
 * `new Date("May 2026")` works in Chrome and Node but is Invalid Date in
 * Safari, so a client component that relied on it showed "Invalid Date" on
 * every iPhone (and failed hydration).
 *
 * Calendar dates come back as UTC midnight: format them with
 * `timeZone: "UTC"` so the server and every visitor agree on the day.
 * Returns null when the text isn't a date.
 */
export function parseCalendarDate(
  input: string | null | undefined
): Date | null {
  const text = input?.trim() ?? "";
  if (!text) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (iso) {
    return new Date(
      Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]))
    );
  }

  const named = /^([a-z]+)\.?\s+(?:(\d{1,2}),?\s+)?(\d{4})$/i.exec(text);
  if (named) {
    const month = monthIndex(named[1] ?? "");
    // No engine fallback here: V8 would read "Smarch 2026" as a date.
    if (month < 0) return null;
    return new Date(
      Date.UTC(Number(named[3]), month, named[2] ? Number(named[2]) : 1)
    );
  }

  const date = new Date(text);
  return isNaN(date.getTime()) ? null : date;
}

/**
 * "May 2026" (or "September 2023" with `month: "long"`), the same in every
 * browser; the raw text when it isn't a date.
 */
export function formatMonthYear(
  input: string | null | undefined,
  month: "short" | "long" = "short"
): string {
  const date = parseCalendarDate(input);
  if (!date) return input?.trim() ?? "";
  return date.toLocaleDateString("en-US", {
    month,
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Milliseconds for sorting; undated entries sort as the oldest. */
export function calendarTime(input: string | null | undefined): number {
  return parseCalendarDate(input)?.getTime() ?? 0;
}
