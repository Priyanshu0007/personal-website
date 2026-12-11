/**
 * Mocked Google Fonts responses for the E2E build, loaded through Next's
 * NEXT_FONT_GOOGLE_MOCKED_RESPONSES hook (set in start-app.ts).
 *
 * With the hook, `next/font/google` never calls Google. This keeps the
 * E2E build offline and repeatable. It also avoids a Turbopack build failure
 * on GitHub runners, where Google can answer with font URLs that Turbopack
 * can't parse.
 *
 * Turbopack reads this file as plain data keyed by the exact stylesheet URL
 * Next requests. When the fonts in app/layout.tsx change, update
 * STYLESHEETS; the build fails with "url not found" until they match.
 * Turbopack still downloads the font files the CSS points at, so they point
 * at the local mock services (started before the build), which answer every
 * /fonts/*.woff2 with one stand-in font. The tests don't depend on how text
 * looks, only on the build and pages working.
 */

const SERVICES_URL = `http://127.0.0.1:${process.env.E2E_SERVICES_PORT ?? "4010"}`;

/** "Geist Mono" + "100..900" → http://127.0.0.1:4010/fonts/geist-mono-100-900.woff2 */
const fontFile = (family, weight) =>
  `${SERVICES_URL}/fonts/${family.replace(/\s+/g, "-").toLowerCase()}-${weight.replace("..", "-")}.woff2`;

/** "family=DM+Sans:wght@400;500;700" → [{ family: "DM Sans", weights: [...] }] */
function parseFamilies(url) {
  const { searchParams } = new URL(url);
  return searchParams.getAll("family").map((spec) => {
    const [name = "", axes = ""] = spec.split(":");
    const values = axes.includes("@") ? axes.split("@")[1] : "400";
    const weights = values.split(";").map((v) => v.split(",").pop());
    return { family: name.replace(/\+/g, " "), weights };
  });
}

function stylesheetFor(url) {
  const display = new URL(url).searchParams.get("display") ?? "swap";
  return parseFamilies(url)
    .flatMap(({ family, weights }) =>
      weights.map(
        (weight) => `/* latin */
@font-face {
  font-family: '${family}';
  font-style: normal;
  font-weight: ${weight.replace("..", " ")};
  font-display: ${display};
  src: url(${fontFile(family, weight)}) format('woff2');
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}
`
      )
    )
    .join("");
}

/** Must match the `next/font/google` calls in app/layout.tsx. */
const STYLESHEETS = [
  "https://fonts.googleapis.com/css2?family=Geist:wght@100..900&display=swap",
  "https://fonts.googleapis.com/css2?family=Geist+Mono:wght@100..900&display=swap",
  "https://fonts.googleapis.com/css2?family=Caveat:wght@500&display=swap",
];

module.exports = Object.fromEntries(
  STYLESHEETS.map((url) => [url, stylesheetFor(url)])
);
