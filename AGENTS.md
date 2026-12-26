<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

---

# Personal Portfolio Website — Agent Rules

## Project Overview

A personal portfolio/developer website built with **Next.js 16.5** (App Router), **React 19**, **TypeScript 6**, and **Tailwind CSS 4**. The site showcases projects, blogs, a resume viewer, and includes an admin dashboard for content management. Uses a cool **Glacier** design system (pale steel-blue world, clay-white blocks, one electric-indigo accent, a coral signal colour); the landing hero is a scroll-driven isometric **WebGPU** factory production line rendered with **TypeGPU**, and the hobbies section has live TypeGPU windows.

---

## Technology Stack

| Layer            | Technology                                     |
| ---------------- | ---------------------------------------------- |
| Framework        | Next.js 16.5 (App Router)                      |
| UI Library       | React 19                                       |
| Language         | TypeScript 6 (strict mode)                     |
| Styling          | Tailwind CSS 4 via `@tailwindcss/postcss`      |
| Animations       | Framer Motion 15 + Lenis (smooth scroll)       |
| GPU graphics     | TypeGPU (WebGPU), landing hero only            |
| Database         | Neon PostgreSQL (serverless) via `drizzle-orm` |
| Auth             | NextAuth v4 (OTP-based email login)            |
| PDF Viewer       | `@embedpdf` (core, engines, plugins)           |
| Email            | Resend SDK                                     |
| Validation       | Zod 4                                          |
| Icons            | Lucide React                                   |
| Analytics        | Firebase Analytics + Microsoft Clarity         |
| Theme            | `next-themes` (light/dark, class-based)        |
| Fonts            | Inter Tight (text), JetBrains Mono (labels)    |
| Package Manager  | npm                                            |
| Linting          | ESLint 9 (flat config) + `eslint-config-next`  |
| Formatting       | Prettier 3 + `prettier-plugin-tailwindcss`     |
| Unit/Integration | Vitest 5 + React Testing Library + jsdom       |
| Test Database    | PGlite (in-memory Postgres) for integration    |
| E2E              | Playwright (`tests/e2e/`)                      |

---

## Project Architecture

```
├── app/                    # Next.js App Router pages & layouts
│   ├── layout.tsx          # Root layout (fonts, SEO, JSON-LD, providers)
│   ├── page.tsx            # Landing: intro, hero production line (with the loop stepper), statement, open source, questions, work stack, writing, hobbies (OffTheClock), contact
│   ├── globals.css         # Imports only: Tailwind, Lenis, then app/styles/ in cascade order
│   ├── styles/             # Global styles by area: tokens, base, layout, intro, controls, hero, landing, blogs, inner-pages, admin, uses, motion, chrome
│   ├── admin/              # Protected admin dashboard (NextAuth proxy)
│   │   ├── login/          # OTP-based login page
│   │   └── page.tsx        # Admin dashboard (CRUD for projects & blogs)
│   ├── api/                # API Route Handlers
│   │   ├── auth/           # NextAuth [...nextauth] + OTP send endpoint
│   │   ├── blogs/          # GET blogs endpoint
│   │   ├── home/           # GET landing page data
│   │   ├── open-source/    # GET GitHub open-source stats (decides what the landing shows)
│   │   └── projects/       # GET projects + GET project by slug
│   ├── blogs/              # Blog listing + [slug] detail pages
│   ├── projects/           # Projects listing + [slug] detail pages
│   ├── resume/             # Resume page: a picture of page one, the `@embedpdf` viewer on a click
│   │   ├── preview/[version]/  # The picture: a PNG drawn from the PDF at build time
│   │   ├── ResumeActions.tsx
│   │   ├── ResumeViewer.tsx
│   │   └── ResumeViewerWrapper.tsx
│   ├── uses/               # Uses/tools page
│   ├── robots.ts           # Dynamic robots.txt generation
│   ├── sitemap.ts          # Dynamic sitemap generation
│   └── manifest.ts         # PWA manifest
├── actions/                # Server Actions (mutations)
│   ├── admin.ts            # CRUD for projects & blogs (Zod-validated)
│   └── contact.ts          # Contact form submission via Resend
├── components/
│   ├── blogs/              # /blogs index: BlogIndex (the grid, boots the WebGPU covers) and CoverCard (one article)
│   ├── projects/           # /projects: ProjectShowcase (the WebGPU screen wall + live card screenshots) and ProjectGrid (filters the prerendered list in the browser; the page never reads searchParams, so it stays static, and the cards stay outside the Suspense boundary that reads the URL)
│   ├── uses/               # /uses: UsesShowcase (the sticky WebGPU pegboard + the shelves)
│   ├── landing/            # Landing sections: IntroLoader, HeroWorld, OpenSource, QuestionsPanel, WorkCard, OffTheClock…
│   ├── layout/             # Navbar (floating pill + mobile tab bar), Footer, SmoothScroll (Lenis), ClientEnhancements
│   ├── ui/                 # Reusable UI: PageHeader, StatusScreen, ErrorScreen, ContactPanel, LogoMark (the "PG" monogram, same as app/icon.svg), cards, MediaGallery, ContactForm, etc.
│   ├── admin/              # Admin-specific: dashboard, forms built from FormParts (FormModal, Field, SwitchField, RemoveButton)
│   ├── FirebaseAnalytics.tsx
│   └── MsClarity.tsx
├── data/                   # Static JSON data files
│   ├── landing.json        # Hero, statement, proof, questions, work, loop, offTheClock, writing, contact
│   ├── uses.json           # /uses shelves (id, title, icon key, picks)
│   └── personal.json       # Name, socials, navigation, SEO config
├── db/
│   ├── schema.ts           # Drizzle ORM schema (projects, blogs, allowedAdmins, otps)
│   └── index.ts            # Neon DB connection singleton
├── lib/
│   ├── auth.ts             # NextAuth configuration & options
│   ├── data.ts             # Data-fetching functions (DB queries + static data)
│   ├── analytics.ts        # Unified analytics helper (Firebase + Clarity)
│   ├── intro.ts            # Landing intro boot script + loader/hero signals
│   ├── gpu/                # TypeGPU: hero production line (worldScene.ts + worldLayout.ts), hobby windows (hobbyScene.ts), open-source merge graph (mergeScene.ts + mergeLayout.ts), blog cover cards (coverScene.ts + blogCovers.ts), projects wall + card screenshots (projectScene.ts + projectWall.ts), /uses pegboard stage (usesScene.ts + usesShapes.ts), CSS palette reader (palette.ts), canvas sharpness caps (resolution.ts), when a calm frame can be skipped (pacing.ts)
│   ├── hooks/              # Client hooks (usePrefersReducedMotion)
│   ├── pdf.ts, png.ts, resumePreview.ts  # Server only: draw the resume's first page (pdfium) and encode it for /resume/preview
│   ├── github.ts           # GitHub search client used by /api/open-source
│   └── firebase.ts         # Firebase client initialization
├── types/
│   └── index.ts            # All TypeScript interfaces & type aliases
├── utils/
│   ├── envConfig.ts        # Centralized environment variable access
│   ├── formatters.ts       # URL cleaning + formatDate (date-only strings format in UTC, so they don't slip a day)
│   └── projects.ts         # categoryLabel / projectKind: the one source for project category wording; isMobileApp also spots native iOS apps (category "other" with SwiftUI in the stack), which get phone-shaped frames
├── public/                 # Static assets (SVGs, custom cursors, service worker)
├── tests/                  # All tests — see tests/README.md
│   ├── setup/              # Global + DOM setup files (run before every test file)
│   ├── mocks/              # Reusable test doubles (next/*, db, resend, firebase, analytics)
│   ├── fixtures/           # Data builders (buildProject, buildBlog) + canonical catalogs
│   ├── helpers/            # render, HTTP, FormData, Next errors, in-memory test DB
│   ├── unit/               # Mirrors the source tree (actions/, app/, components/, lib/, utils/)
│   ├── integration/        # By capability: actions, api, auth, lib, pages, seo, flows
│   └── e2e/                # Playwright: specs/, fixtures/, pages/, support/ (never loaded by Vitest)
├── drizzle.config.ts       # Drizzle Kit configuration
├── vitest.config.mts       # Vitest projects (unit/integration × node/dom), env, coverage
├── playwright.config.ts    # Playwright E2E config (testDir: tests/e2e)
├── proxy.ts                # NextAuth route protection for /admin
└── next.config.ts          # Next.js config (image remote patterns)
```

---

## Critical Conventions & Rules

### 1. TypeScript Strictness

- **Strict mode is ON** with extra checks: `noUncheckedIndexedAccess`, `noImplicitReturns`, `noFallthroughCasesInSwitch`.
- Always handle `undefined` from indexed access (arrays, objects).
- Never use `any` — use `unknown` and narrow with type guards, or define proper types in `types/index.ts`.
- All shared types go in `types/index.ts`. Keep interfaces co-located only if they are truly component-private.

### 2. Path Aliases

- Use `@/*` for all imports (maps to project root). Example: `import { db } from "@/db"`.
- Never use relative paths like `../../`.

### 3. Styling — Tailwind CSS 4 + Glacier Design System

- This project uses **Tailwind CSS 4** with the `@tailwindcss/postcss` plugin — NOT `tailwind.config.js`. Configuration lives in `app/styles/tokens.css` via the `@theme` directive.
- The design language is **Glacier**: a cool off-white (`--color-bg`) and deep ink (`--color-text`) base, a pale steel-blue world (`--color-world`) with clay-white blocks (`--color-clay`, shaded toward `--color-world-shade`), one electric-indigo accent (`--color-primary`, tint `--color-primary-soft`) and a coral signal colour (`--color-signal`) for live things. Mono labels use JetBrains Mono (`.eyebrow`, `font-mono`). The old pastel names (`--color-sky`, `sage`, …) still exist but map to glacier tints. The WebGPU scene reads the world colours from CSS, so keep them plain hex.
- **Design tokens** are defined as CSS custom properties in `app/styles/tokens.css` under `@theme` and `:root`.
- `app/globals.css` only imports: put rules in the matching `app/styles/*.css` file. The import order is the cascade, so add a new area's file before `motion.css`.
- **Dark mode** is class-based (`.dark` class). Dark theme tokens override light tokens seamlessly.
- Custom cursors are used (SVG files in `/public`).
- Use existing design tokens rather than inventing ad-hoc values.
- Common classes: `.btn` (`.btn-primary`, `.btn-ghost`, `.btn-sm`, with `.btn-icon` for a trailing Lucide icon), `.eyebrow`, `.display`, `.display-md`, `.bp-rule`, `.link-draw`, `.square-list`, `.ink-panel`, `.chip`, `.stat-number`, `.hobby-card`, `.skeleton-block`. Text inputs use `.glass-input` / `.glass-textarea`. Check `app/styles/` before creating new utility classes.
- Put new component classes inside `@layer components` so Tailwind utilities (e.g. `hidden md:inline-flex`) can still override them.
- Anything `sr-only`/absolutely positioned inside a horizontal scroller needs a positioned ancestor inside that scroller, or it widens the page on phones.

### 4. Component Patterns

- **Server Components by default** — use `"use client"` only when necessary (event handlers, hooks, browser APIs).
- Client components that need `"use client"` should be as small as possible, wrapping minimal interactivity.
- Use Framer Motion for animations — established patterns: the navbar pill narrowing on scroll, the mobile tab bar's shared `layoutId` pill (spring) with labels that fold while scrolling down, scroll-linked reveals (`useScroll`/`useTransform`), the questions panel's scroll zoom (its brackets open from "( )" and the pills resolve out of a blur, tied to the scroll) and the hero stepper (progress segments on phones).
- **Scroll reveals**: add `data-reveal` (and an inline `--reveal-i` to stagger siblings) to fade an element up as it enters the viewport. It is pure CSS (`animation-timeline: view()` in `app/styles/landing.css`): no JS, no DOM writes, so it is safe on streamed Suspense content (a JS observer that added attributes caused hydration mismatches). Browsers without view timelines, and reduced motion, just show the element. The keyframes animate `translate`, so they don't clash with `transform` hovers.
- **Scroll handlers**: read layout (`scrollY`, `getBoundingClientRect`) in Framer Motion's `frame.read` and write styles in `frame.render`, never in a bare `requestAnimationFrame` (a read after another callback's writes forces a layout of the whole page). Don't write to storage on every scroll event; debounce it.
- **Smooth scroll**: `components/layout/SmoothScroll.tsx` runs Lenis site-wide (off under reduced motion and on `/admin`). Nested scrollers (the PDF viewer) need nothing: `allowNestedScroll` lets them scroll natively while they have room and hands the wheel back to the page at their edges. Add `data-lenis-prevent` only to something that must keep the wheel to itself (modals, admin forms): Lenis's CSS gives it `overscroll-behavior: contain`, so the page won't scroll under the pointer (that froze `/resume`). `getLenis()` returns the instance.
- **WebGPU**: `lib/gpu/worldScene.ts` is written with TypeGPU using WGSL bodies (no `unplugin-typegpu`: it has no Turbopack integration). Import it dynamically from client code only, and only after `hasWebGPU()` (`lib/gpu/support.ts`) finds an adapter, so browsers without one never download TypeGPU; the SVG still from `lib/gpu/worldLayout.ts` (`buildStill`, which drops faces outside the picture) is the server-rendered, no-WebGPU and reduced-motion picture. It renders as one inner-HTML string (`stillMarkup`), not hundreds of React elements, and its animated arc sits in its own small SVG layer, paused when hidden or off screen (`data-idle`). WGSL reserves many everyday words (`active`, `cast`, `filter`, `target`, `type`, …): never use them as struct fields or locals, or the scene silently falls back to the still. Scroll fades in `HeroWorld` use function-form `useTransform`; the range form gets handed to a native ViewTimeline with the wrong range.
- **Hero production line**: the hero tells the loop (Plan, Build, Ship, Measure) as a factory, not a city: four stations on a zigzag joined by moving conveyor belts. Keep it literal, so a visitor reads it without explanation:
  - **The blue block is the project**, the only accent-coloured thing in the scene, and the story follows it (`projectAt`). It starts as a flat plan on the Plan blueprint table, turns into a block under the Build robot arm, fires release beams at the user houses around Ship (they turn blue), then reaches the Measure scanner, whose arc (`returnPoint`) leads back to Plan. Clay products ride the belts the whole time: flat plans before Build, blocks after it. Coral (`signal`) marks live machinery: the exhaust light, the scanner, the release beams, the top chart bar, the lighthouse stripes.
  - **The lighthouse is monitoring.** It stands on its own rock to the left of Measure (`beacon` boxes), clear of the platform and the chart. Its `lamp` lantern sends two warm lights round on `LIGHT_TRACK`; the beam shader turns them and follows the lamp's lift, so they stay attached when the tower lifts on hover. Measure's label ignores beacon parts and stays over the station.
  - Belts run `BELT_DROP` below the platform tops and tuck under them, and products sit on the belt surface: a belt level with the platforms z-fought at every joint. Products shrink out of the project block's way as it rides past.
  - Boxes are axis-aligned in world space and the camera sits at 45°, so belts run along the world x/z axes and show on screen as diagonals. Lay new belts out the same way.
  - Only machines, houses and pallets lift on hover (`hoverable`). The deck (platforms, belts, legs) stays put: a platform the camera flies past under a resting cursor would jump and swallow the project block.
  - Station labels are DOM pills placed each frame through `scene.setFrameListener`; the still draws them as SVG text. The legend copy is `hero.storyHint` in `data/landing.json`.
  - **Frame rate and sharpness.** The hero covers the whole screen, so both have a budget. While only the belts and the block move (`isCalm()` in `worldScene.ts`), `shouldDraw` (`lib/gpu/pacing.ts`) draws ~30 frames a second; scrolling, a moving pointer, a lift, a ripple or the entrance brings back the full rate at once. A pointer that rests on the scene still counts as calm. When you add motion that follows the visitor, add it to `isCalm()`, or it will stutter. `heroRatio` (`lib/gpu/resolution.ts`) caps the canvas at 6M pixels, so only windows of about 1920×1080 at 2x and up lose sharpness (1.75 → 1.70 there, 1.28 at 2560×1440), and never below one canvas pixel per CSS pixel.
  - Phones: a finger pokes the scene only on a tap (`click`), never on the `pointerdown` that starts a swipe; touch devices render `lite`; overlays above the live canvas use solid surfaces, because a `backdrop-filter` is redrawn every frame.
- **Hero on small screens**: the copy and the scroll hint are rows of one grid (`.world-hero`), sized to `100svh` minus the two bars. Never position the hint (or anything else) absolutely over the copy: it printed across the buttons on most phones. A size container query (`world-hero`) tightens the copy and drops the hint when the space runs out. The pinned `.world-stage` is `100svh`, but the picture inside it (`.world-view`, which the canvas is measured from) is `100lvh`, so no strip of page shows when a phone's toolbar folds away; anything that must follow the toolbar uses `100svh - 100dvh`, as `.world-steps` does. Check phones at their size **with the browser's bars showing** (390×664, not 390×844).
- **Phones held sideways**: `SHORT_LANDSCAPE` (`lib/hooks/useMediaQuery.ts`, the same query as in `app/styles/`) unpins the hero and turns the hobby wheel into its grid, like reduced motion does: Safari leaves ~220px there, too little for a pinned screen. The tab bar keeps to its icons. Give any new pinned section the same way out.
- **Hobby wheel**: "Off the clock" pins while you scroll and its cards ride a big wheel. `wheelTurn` maps the scroll to a turn (each card settles upright at the top for a moment), a Framer spring smooths it, and each card's transform is written directly: `(index - turn) * --wheel-step` degrees about a point `--wheel-r` below its top (the step is read from CSS). Don't drive it through a CSS variable on the stage (restyles the whole section every frame). The ring of ticks is static and glows in the current hobby's tone (`data-active`): don't rotate it, it is a huge layer. Clicking a card turns the wheel to it. Keep `--wheel-r` large next to the card size, or neighbouring cards collide near their bottoms. Reduced motion gets the plain grid.
- **Hobby windows**: `lib/gpu/hobbyScene.ts` draws the four windows with one device and one pipeline, one canvas per window inside its card (the cards turn, so an overlay canvas can't follow them). It boots only when the section nears the viewport, draws only while visible and only the windows on screen (`setVisible`), and its governor steps resolution and frame rate down under slow frames (and back up), never stopping the loop. Pointer positions come from `offsetX/Y`, which already undo the card's turn. Without WebGPU the windows keep their CSS art; reduced motion gets one still frame.
- **Work stack**: from md up the project cards are sticky; `StackList` writes `--depth` (how many cards lie on top) on each `.stack-card`, and buried cards narrow from their top edge and dim.
- **Reduced motion in markup**: branch rendered markup on `usePrefersReducedMotion()` (`lib/hooks/`), not Framer's `useReducedMotion()`, which reads the media query during hydration and breaks it. `useReducedMotion` is fine for transition values only.
- **Open-source stats**: `GET /api/open-source` holds the rules (merged PRs in repositories the owner doesn't own, ranked repos, newest merges) and calls GitHub through `lib/github.ts`, cached for a day. `components/landing/OpenSource.tsx` reads that route from the browser and shows a skeleton, the numbers, or a "GitHub didn't answer" state. Nothing about the stats is hard-coded in `data/`.
- **Merge graph**: the open-source section draws its numbers as a `git log --graph` on an ink panel (`MergeGraph`): one trunk per repository (top `MAX_LANES`), the owner's line along the bottom, and one curve per merged PR from its opened date (on the owner's line) to its merged date (on the trunk). `lib/gpu/mergeLayout.ts` lays it out once (0..1 plot fractions; x blends date and rank so clustered merges still spread) for both the SVG still and `lib/gpu/mergeScene.ts`. The live scene replays the merges once, on its own clock (`play()`, ~5.5s, eased), when 40% of the graph is on screen: curves grow in date order, a coral ring goes off at each merge, the lane counts tick up, then packets idle along the curves. Don't tie it to the scroll or draw a scan line: a scroll-driven playhead raced across under fast scrolls and read as noise. Hovering a PR in the list or a lane label calls `focus(lane, branch)` and the rest dims. The data comes from `timeline` in `/api/open-source` (every merge, oldest first, `openedAt` from GitHub's `created_at`); an answer without it falls back to `recent`. Boots near the viewport only after `hasWebGPU()`; no WebGPU and reduced motion keep the still.
  - **Its cost must not grow with the number of merges.** One full-screen shader used to loop over every PR for every pixel (9ms a frame at 60 PRs). Now the panel is one full-screen pass, and each PR adds `PARTS` small quads that cover only its own curve, dot, glow and node.
  - **At rest it is a picture.** Once the replay is over and nothing is focused or hovered (`resting()`), the graph is drawn once into a texture and copied each frame, with only the packets drawn on top. Anything that changes how the resting graph looks must set `stale = true`, as `fit` and `setPalette` do, or the old picture stays.
  - The canvas is opaque, and its alpha channel is a mask that says where the nodes are: packets blend on `dst-alpha`, so they pass under them. Don't make the canvas transparent.
- **Cover cards (/blogs)**: `BlogIndex` shows the articles as a grid of cards (two columns from md), each with a cover (the title set on it over a dark fade, so it reads on any colour) above its platform, date and description. History: a sticky cover beside a list was tried twice (a particle "press", then marbled ink) and rejected: too slow, too distracting, too murky, and it repeated the list's titles. A card with a cover image (`blogs.thumbnail`) shows it; the others get a live cover from `lib/gpu/coverScene.ts` (one device and pipeline, one canvas per card, like the hobby windows): a liquid mesh gradient in the card's tone with a print texture (halftone, flow lines, rings or pinstripes). Both come from the article's id (`lib/gpu/blogCovers.ts`): `coverSeed` picks the texture and flow, `coverTones` picks the colour set and which main colour leads, so covers look random but never change between visits. The one rule on top: neither of the two cards before it (beside and above in two columns, above in one) may share its set or come within `MIN_HUE_GAP` of its lead colour's hue; the six sets' twelve leads are spread round the colour wheel so that always works. Comparing sets alone wasn't enough: three violet-led sets made a mostly purple page. The mesh uses a steep falloff (1/q³): a softer one averaged each tone into one muddy tint. Idle covers drift at 30fps; the hovered one flows faster, brightens and ripples from the pointer (`offsetX/Y`, so the tilt is undone), and the card turns a few degrees toward a mouse (Framer springs; never on touch or reduced motion). Boots near the viewport after `hasWebGPU()`, draws only covers on screen. Without WebGPU each cover keeps its CSS gradient from the same tone; reduced motion draws one still frame.
- **Projects wall (/projects)**: `ProjectShowcase` (`components/projects/`) wraps the filters and the grid and boots one TypeGPU scene for the page (`lib/gpu/projectScene.ts`, layout in `lib/gpu/projectWall.ts`): one device, one `texture_2d_array` holding every project's screenshot (`SHOT_WIDTH`×`SHOT_HEIGHT`, top-aligned cover crop, at most `MAX_SHOTS`), and two pipelines over it. The wall is a full-bleed concave arc of screenshot tiles under the header: rows drift opposite ways and loop (columns are a multiple of the shot count, so the seam never repeats a shot), mirrored on a floor; page scroll speed whips it (`whipFor`, followed slowly: a quick follow of the noisy scroll speed made tiles shake; faster drift, tiles turn like blinds in a ripple fixed in space, a chromatic smear), a drag grabs and flings it (`touch-action: pan-y`, so vertical swipes still scroll). The camera is fixed: it never follows the pointer. Hover is an exact hit test, not a glow by distance (that lit neighbours and sometimes the wrong tile): `hitTile` in `projectWall.ts` casts the camera ray onto the cylinder and finds the row and column, sharing `tileArc`/`rowY`/`bob` with the shader, so keep the two in step. The scene eases one hover level per tile (a storage buffer), the hovered tile comes toward the camera along its line of sight, the cursor turns to a pointer over a tile, and a click (a press that moves under 6px) opens that project. While the page scrolls (`data-scrolling` on the showcase, cleared 180ms after it stops) nothing lights under a resting pointer: wall hover is off and the cards take no pointer events, so they don't lift and drop as they slide under it. It moves for good, so it has a pause disc (`setPaused` freezes drift, clock and whip; the CSS marquee pauses too). Each card's `.shot-img` holds a `canvas.shot-canvas` (`ProjectCard`'s `layer` prop): at rest it matches the image; a mouse over it gets a liquid lens with a chromatic rim, and only cards a filter change brings in develop out of a pixel mosaic. Cards never animate on scroll and don't tilt: they lift 2px and the photo zooms ~1.02. Screenshots load through the image optimizer (`getImageProps`, same origin, so no CORS taint); a project without one (or a failed load) gets a titled blueprint placeholder drawn on an `OffscreenCanvas`. Boots near the viewport after `hasWebGPU()`; without WebGPU the wall is a CSS marquee of the screenshots (`WallStill`) and the cards keep their images; reduced motion gets still frames and no pause button.
- **Uses stage (/uses)**: `UsesShowcase` (`components/uses/`) puts a sticky stage beside the shelves from md up (the last shelf is at least a stage tall, or jumping to it pushes the pinned stage up); the dial jumps hand Lenis a computed number, not the shelf element (given an element, Lenis also subtracts its `scroll-margin-top`, and phone jumps landed at the top of the page); on phones the stage is a short strip pinned under the nav, title and dial on the left and the shape on the right (`boardLayout` switches to it past `STRIP_ASPECT`, with finer pegs). The shelves come from `data/uses.json` via `getUsesData()`. The stage is a pegboard in the Glacier world (`lib/gpu/usesScene.ts`): a grid of pegs sits flush on `--color-world` as dots, and the pegs under the current shape rise into indigo (`--color-primary`) tiles on a deeper side with a world-shade shadow. Shapes come from `lib/gpu/usesShapes.ts`: the stage's own hidden Lucide icons (`INDEX_ICON`, a toolbox, then one per shelf) rasterised by `rasterSvg` (text was tried and is unreadable at phone peg counts); `boardLayout` lays out the grid (room kept for the tag above and the title below) and `coverage` picks the raised pegs. A morph spreads out from the middle on per-peg delays and springs; a rising peg starts pale and deepens as it settles. The pointer lifts nearby pegs a little (not while over the tag, title or dial), a tap sends a small ripple, and a settled board stops drawing. Keep it calm: one accent (indigo for the tiles and the current shelf, coral only for the live dot), no per-shelf colours, no glow or dark panel; a first version with a glowing particle swarm on an ink panel was rejected as too flashy and off the design language. The shelf crossing a band at ~40% of the viewport picks the shape (`data-focus` on the shelf; the last one holds between shelves); above the first shelf the board plays through every shape every `IDLE_STEP_MS` while on screen and not under the pointer. Colours come from `readPalette()` and follow the theme. Boots near the viewport after `hasWebGPU()`; without WebGPU `.uses-still` shows the same shapes as indigo CSS pictures; reduced motion snaps each shape in as one still frame and skips the reel.
- **Landing intro**: `lib/intro.ts` holds the boot script (inlined in the root layout `<head>`, runs before paint on a hard load of `/`, once per session) and the hero/loader signals. E2E specs skip it via the `skipIntro` fixture; opt in with `test.use({ playIntro: true })`.
  - **It must never hold the visitor.** It used to lock scrolling for ~1.8s on every first visit (a 1.1s floor plus the whole exit), and that, not the shaders, was what made the site feel sluggish. The boot script turns `data-intro` from `play` to `out` on the first wheel, touch, key or press, and at `INTRO_MAX_MS`, with or without React. Scrolling (CSS `overflow` and Lenis) is locked during `play` only.
  - The boot script also calls `navigator.gpu.requestAdapter()` and drops the answer, so the GPU starts up while the page downloads. The scenes' pipelines already compile in parallel off the main thread (`initAsync`, ~100ms for the hero): measure before adding a shader warm-up.
- **Returning to the hero**: the buildings rise only if the intro loader still covers them when the scene is ready (`isIntroPlaying()`, false once it starts to leave); otherwise `scene.reveal(true)` stands them on the first frame. Once the live scene has drawn, `markWorldGpu(true)` stores a session flag that the boot script turns into `<html data-world-gpu>`, and the hero then holds its plain background for the canvas instead of flashing the SVG still first. Every path where the scene can't run calls `markWorldGpu(false)`, so the still comes back.
- **Inner pages** share the landing's language. Open every page with `PageHeader` (`display` for index pages, `display-md` for detail pages); error boundaries render `ErrorScreen` (retry + way out, logs and reports once, never shows the message); 404s render `StatusScreen`, whose drawing is the `StatusLine` toy (click the fallen block to bridge the gap and run the belt; products ride `--dx` along the line, and the `status-ride` keyframes end at `RIDE_LENGTH` projected, so change both together); the contact block is `ContactPanel` (landing and `/resume`). Admin forms compose `components/admin/FormParts.tsx`. Project category labels come from `utils/projects.ts`.
- Lucide React for icons — do NOT add other icon libraries.
- **`/resume` opens with a picture, not the PDF engine.** The engine is a 1.6 MB download that has to finish before anything shows, so the page first shows `/resume/preview/<version>`: page one, drawn at build time by `renderFirstPage` (`lib/pdf.ts`, pdfium in Node). "Open in the PDF viewer" loads the `@embedpdf` viewer. The version is a hash of `NEXT_PUBLIC_RESUME_URL`, so give a new resume a new URL (ours is pinned to a commit): that gets past every image cache. If the PDF can't be fetched while building, the build goes on, the picture answers 404 and the page falls back to the viewer.
- Use `next/image` for all images (with `remotePatterns` configured in `next.config.ts` for `cdn.jsdelivr.net`, `cdn.statically.io`, `images.unsplash.com`).
- Use `next/link` for all internal navigation.

### 5. Data Flow

- **Static data** (personal info, landing page content) → JSON files in `data/` → accessed via `lib/data.ts` helper functions (`getPersonalData()`, `getLandingData()`).
- **Dynamic data** (projects, blogs) → Neon PostgreSQL → Drizzle ORM queries in `lib/data.ts`. Lists come back newest first (sorted there with `calendarTime`, since dates are stored as loose text). The landing shows the projects marked `featured`, in the order of `work.order` in `data/landing.json`; featured ones not listed there follow, newest first.
- **Mutations** → Server Actions in `actions/` directory (validated with Zod schemas).
- Always call `revalidatePath()` after mutations to bust the cache for affected routes, and `updateTag()` for the data itself. Not `revalidateTag()`: it serves the old copy once more, so a project you just hid stayed public for one more visitor.
- Anything public that queries `projects` or `blogs` directly (the `app/api/` routes) must filter `hide = false`; the functions in `lib/data.ts` already do.
- All environment variables are accessed through `utils/envConfig.ts` — never read `process.env` directly in components.

### 6. Server Actions

- All server actions are in the `actions/` directory with `"use server"` directive.
- Every action must validate inputs with **Zod** before processing.
- Return structured results: `{ success: boolean; error: string | null }` or `{ error: fieldErrors }`.
- Contact form uses `sendContactEmail` with `useActionState` pattern (prev state + FormData).
- Admin CRUD operations: `createProject`, `updateProject`, `deleteProject`, `createBlog`, `updateBlog`, `deleteBlog`, `toggleProjectVisibility`, `toggleBlogVisibility`.

### 7. Database (Drizzle ORM + Neon)

- Schema is defined in `db/schema.ts` using Drizzle's PostgreSQL helpers.
- Tables: `projects`, `blogs`, `allowedAdmins`, `otps`.
- The `projects.category` field uses a PostgreSQL enum: `"react-js" | "react-native" | "next-js" | "other"`.
- JSON arrays (`techStack`, `images`, `highlights`) are stored as `jsonb` columns typed with `.$type<string[]>()`.
- DB connection singleton is in `db/index.ts`.
- Use `drizzle-kit push` (`npm run db:push`) to sync schema changes — no migration files.
- For the `images` and `thumbnail` fields, always clean URLs with `cleanUrl()`/`cleanUrls()` from `utils/formatters.ts`.

### 8. Authentication

- NextAuth v4 with a custom OTP (One-Time Password) email flow.
- `proxy.ts` protects `/admin` routes via `withAuth`.
- Admin access is restricted to emails in the `allowedAdmins` database table.
- OTPs are stored in the `otps` table with expiration timestamps.

### 9. Analytics

- **Dual tracking**: Firebase Analytics + Microsoft Clarity.
- All analytics events are defined in `lib/analytics.ts` → `AnalyticsEvents` const object.
- Use `trackUserAction(eventName, params)` for all tracking — never call Firebase/Clarity APIs directly.
- Analytics components (`FirebaseAnalytics`, `MsClarity`) are client components loaded in the root layout.
- Analytics never loads with the page: the Firebase SDK is imported on demand (`loadFirebase()` in `lib/analytics.ts`; never import `@/lib/firebase` statically from client code), page views wait for `onFirstInteraction` (`lib/interaction.ts`, with an 8s fallback), and the Clarity tag loads on the first interaction only (its `window.clarity` queue exists from the start). This keeps gtag/Clarity out of hydration and their third-party cookies out of Lighthouse.

### 10. SEO

- Comprehensive metadata is configured in `app/layout.tsx` (Open Graph, Twitter Cards, robots, canonical URLs).
- JSON-LD structured data (`Person`, `WebSite`) is embedded in the root layout `<head>`.
- Dynamic `robots.ts` and `sitemap.ts` are present — update the sitemap when adding new routes.
- `manifest.ts` provides PWA metadata.
- Every new page must export proper `metadata` with title and description.
- Link previews: `app/opengraph-image.tsx` draws the default card (`seo.ogImage`). Next replaces a parent's `openGraph` whole, so a page that sets its own must list `images: [personal.seo.ogImage]` again. A route with its own `opengraph-image.tsx` must leave `images` out unless it has a picture: even `images: []` turns the generated card off.
- The `[slug]/opengraph-image.tsx` cards are prerendered (`generateStaticParams`) and cached for an hour like their pages. Drawing one takes ~170ms of CPU, so don't make them dynamic again. Admin edits redraw them through the data tags.

### 11. Error Handling

- `app/error.tsx` provides a global error boundary — maintain this pattern; every boundary renders `ErrorScreen`.
- `app/not-found.tsx` provides a custom 404 page, built on `StatusScreen`.
- Individual route segments (e.g., `blogs/`, `projects/`) have their own `error.tsx` and `loading.tsx`.
- Always provide `loading.tsx` skeletons for new route segments that fetch data.

### 12. Testing

Full guide: `tests/README.md`. Key rules:

- **Layers**: `tests/unit/` (one module, collaborators mocked), `tests/integration/` (real modules together: UI → Server Action → Zod → Drizzle → real Postgres), `tests/e2e/` (Playwright only).
- **Placement**: unit tests mirror the source path — `components/ui/Foo.tsx` → `tests/unit/components/ui/Foo.test.tsx`. Integration tests go in the capability folder (`actions/`, `api/`, `auth/`, `lib/`, `pages/`, `seo/`, `flows/`).
- **Environment by extension**: `*.test.ts` runs in `node` (server code), `*.test.tsx` runs in `jsdom` (anything rendering JSX). Projects: `unit:node`, `unit:dom`, `integration:node`, `integration:dom`.
- **Never hit real services**: fake env vars live in `vitest.config.mts → test.env`. Mock Resend/Firebase/Clarity with the doubles in `tests/mocks/`.
- **Database**:
  - Unit tests mock `@/db` with `dbMock` from `tests/mocks/db.ts` (`queueResult`, `lastChain`).
  - Integration tests swap in PGlite: `vi.mock("@/db", () => import("@/tests/helpers/test-db").then((m) => m.mockDbModule()))`, then `getTestDb()` in `beforeAll` and `reset()` in `beforeEach`. The schema is generated from `db/schema.ts` automatically.
- **Components**: use `renderWithUser()` from `tests/helpers/render.tsx` and `userEvent` (not `fireEvent`). Query by role → label → text.
- **Server Components**: `await renderServerComponent(Page(props))`; for pages with nested async components inside `<Suspense>`, use `await prerenderToDocument(await Page())`.
- **`notFound()` / `redirect()`** are the real Next implementations; assert with `isNotFoundError` / `isRedirectTo` from `tests/helpers/next-errors.ts`.
- **Mocks reset automatically** (`clearMocks`, `restoreMocks`, `unstubEnvs`, `unstubGlobals`) — don't reset by hand.
- `envConfig` reads env at import time: use `vi.stubEnv` + `vi.resetModules()` + dynamic `import()`, or `vi.stubEnv` inside `vi.hoisted()`.
- **E2E** (full guide: `tests/e2e/README.md`):
  - It runs `next build` into `.next/e2e` + `next start` on port 3100, with mock services on port 4010 (a PGlite-backed Neon HTTP endpoint and a fake Resend). It never reads `.env`.
  - `E2E_SKIP_BUILD=1` reuses the last build.
  - Import `test`/`expect` from `@/tests/e2e/fixtures/test`, not `@playwright/test`. External requests are blocked and uncaught page errors fail the test.
  - Assert against `tests/e2e/support/seed.ts`, not hard-coded copy. When you change the seed or app code, rebuild.
  - Tests share one database and run in parallel:
    - Create content with `uniqueId()` and delete it through the admin UI.
    - Never assert on totals.
    - Give every login test its own `LOGIN_ADMINS[n]`.
  - **Measure a settled page.** CI runners are slow, so an animation your machine finishes in time is still moving there. Before reading a position or size, stop the animation (`settleHero()` in `mobile.spec.ts` for the hero's entrance), and compare elements read in the same instant: two `boundingBox()` calls are two moments. The hero's buttons share a row, yet read 9–16px apart on CI and turned #18 red after passing locally every time.
  - Write known app bugs as `test.fail()` + a `known-bug` annotation; remove it once the bug is fixed.
- Test files are type-checked by `tsc` and `next build` — the strict TypeScript rules apply to them too. `_`-prefixed unused params are allowed in `tests/`.

---

## Code Style & Formatting

### Prettier Configuration

```json
{
  "semi": true,
  "trailingComma": "es5",
  "singleQuote": false,
  "tabWidth": 2,
  "useTabs": false,
  "plugins": ["prettier-plugin-tailwindcss"]
}
```

- **Double quotes** for strings (not single quotes).
- **Semicolons** required.
- **Trailing commas** in ES5 positions (objects, arrays).
- **2-space indentation**, no tabs.
- Tailwind classes are auto-sorted by the Prettier plugin.

### ESLint

- Flat config format (`eslint.config.mjs`).
- Extends `eslint-config-next/core-web-vitals` and `eslint-config-next/typescript`.
- Run `npm run lint` to check. Fix all lint errors before committing.

---

## Commands Reference

| Command                    | Purpose                                                                          |
| -------------------------- | -------------------------------------------------------------------------------- |
| `npm run dev`              | Start development server                                                         |
| `npm run build`            | Production build                                                                 |
| `npm run start`            | Start production server                                                          |
| `npm run check`            | Everything CI checks except E2E and audit: types, lint, format, tests + coverage |
| `npm run typecheck`        | `next typegen` + `tsc --noEmit` (app and tests)                                  |
| `npm run lint`             | Run ESLint; any warning fails                                                    |
| `npm run format`           | Run Prettier on all files                                                        |
| `npm run format:check`     | Check formatting without writing (CI)                                            |
| `npm run audit:prod`       | `npm audit` of production deps; any advisory fails                               |
| `npm run audit:all`        | `npm audit` of all deps; high or critical fails                                  |
| `npm run db:push`          | Push Drizzle schema to Neon DB                                                   |
| `npm run db:studio`        | Open Drizzle Studio (DB GUI)                                                     |
| `npm run analyze`          | Build with bundle analyzer                                                       |
| `npm test`                 | Run all Vitest tests (unit + integration)                                        |
| `npm run test:unit`        | Run unit tests only                                                              |
| `npm run test:integration` | Run integration tests only                                                       |
| `npm run test:watch`       | Vitest watch mode                                                                |
| `npm run test:coverage`    | Vitest with v8 coverage (`./coverage`); fails under the thresholds               |
| `npm run test:e2e`         | Build + run Playwright E2E tests                                                 |
| `npm run test:e2e:ui`      | Playwright UI mode                                                               |
| `npm run test:e2e:report`  | Open the last Playwright HTML report                                             |

### Before committing

Finish each step that applies before you commit:

1. **Every change:** `npm run check` exits 0.
2. **Changes to app code, styles or E2E specs:** `CI=1 npm run test:e2e` exits 0. `check` leaves E2E out. `CI=1` gives it CI's retries and worker count; when port 3100 or 4010 is taken, set `E2E_APP_PORT` and `E2E_SERVICES_PORT`.
3. **New or changed E2E specs:** every measurement follows "Measure a settled page" (section 12), and the spec passes with `--repeat-each=10`. Repeating on a fast machine doesn't expose slow-runner races, so re-read the measurements too.
4. **A test that failed or was flaky:** repeat it on `main` as well. Report it as an existing flake only if it fails there too; otherwise treat it as yours.

After pushing, a PR is ready to merge once its E2E job is green: when a spec fails there, the admin specs don't run at all.

### CI

`.github/workflows/ci.yml` runs on pushes and PRs to `main` and `development`, as parallel jobs: **Types** (`npm run typecheck`), **Lint & format** (`npm run lint`, `npm run format:check`), **Dependency audit** (`audit:prod`, `audit:all`, `npm audit signatures`; also every Monday on a schedule), **Dependency review** (PRs only: fails on a newly added package with a moderate+ advisory), **Unit & integration tests** (`npm run test:coverage`, with thresholds) and **E2E tests**. Shared setup lives in `.github/actions/setup`.

- A dev-only advisory that can't be fixed without a breaking upgrade (today: esbuild under `drizzle-kit`, moderate) is tolerated by `audit:all`. Anything reaching production is not.
- Coverage thresholds live in `vitest.config.mts`. Raise them as coverage grows; never lower them to get a change through. The WebGPU scene files (`lib/gpu/*Scene.ts`) are excluded: their components are tested against mocked scenes, and the scenes run in `tests/e2e/specs/gpu`.

---

## Environment Variables

All env vars are accessed via `utils/envConfig.ts`. See `.env.example` for the full list:

- **Email**: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `CONTACT_EMAIL_TO`
- **Public URLs**: `NEXT_PUBLIC_PROFILE_PIC_URL`, `NEXT_PUBLIC_RESUME_URL`, `NEXT_PUBLIC_CLARITY_PROJECT_ID`
- **Database**: `DATABASE_URL` (Neon PostgreSQL connection string)
- **Firebase**: `NEXT_PUBLIC_FIREBASE_*` (7 config values)
- **Auth**: `NEXTAUTH_SECRET`
- **GitHub** (open-source stats): `GITHUB_API_URL` (defaults to `https://api.github.com`; E2E points it at the mock services), `GITHUB_TOKEN` (optional, raises the search rate limit)

> **IMPORTANT**: Never hardcode secrets. Never commit `.env`. Always add new env vars to both `utils/envConfig.ts` AND `.env.example`.

---

## Do's and Don'ts

### ✅ Do

- Read `node_modules/next/dist/docs/` before using any Next.js API you're unsure about.
- Use the `@/*` path alias for all imports.
- Add types to `types/index.ts` for any shared data shapes.
- Use `envConfig` from `utils/envConfig.ts` for all environment variables.
- Use `trackUserAction()` for analytics events; add new event keys to `AnalyticsEvents`.
- Use Framer Motion `motion` components for animations.
- Validate all user input with Zod schemas in server actions.
- Call `revalidatePath()` after any data mutation.
- Provide `loading.tsx` and `error.tsx` for new route segments.
- Export `metadata` from every page for SEO.
- Use `cleanUrl()`/`cleanUrls()` when processing user-submitted URLs.
- Test with `npm run build` — it must pass without errors.
- Add or update tests alongside every change, and go through [Before committing](#before-committing).

### ❌ Don't

- Don't use `tailwind.config.js` — this project uses Tailwind CSS 4 with `@theme` in CSS.
- Don't read `process.env` directly — use `utils/envConfig.ts`.
- Don't add new icon libraries — use `lucide-react`.
- Don't add new font families — use Inter Tight (UI and headings) and JetBrains Mono (labels and numbers), loaded with `next/font/google` in `app/layout.tsx`. When fonts change, update `tests/e2e/support/google-fonts-mock.cjs` too.
- Don't use inline styles for theming — use the design tokens from `app/styles/tokens.css`.
- Don't create API routes for operations that should be Server Actions (mutations).
- Don't use `pages/` directory — this is an App Router project only.
- Don't skip Zod validation on server-side inputs.
- Don't use `useEffect` for data fetching — use Server Components or Server Actions.
- Don't commit `.env` files or hardcode secrets.
- Don't add dependencies without a strong reason — this project keeps deps minimal.
- Don't let tests call real external services (Neon, Resend, Firebase) — use the doubles in `tests/mocks/` and PGlite.
- Don't put Playwright specs outside `tests/e2e/` or Vitest tests inside it.

---

## Adding New Features Checklist

1. **New Page**: Create under `app/`, open it with `PageHeader`, export `metadata`, add `loading.tsx` + `error.tsx` (rendering `ErrorScreen`), update `sitemap.ts`.
2. **New Component**: Place in `components/ui/` (reusable) or `components/layout/` (structural). Prefer Server Components.
3. **New Data Model**: Add schema to `db/schema.ts`, create types in `types/index.ts`, add queries to `lib/data.ts`, run `npm run db:push`.
4. **New Server Action**: Create in `actions/`, add Zod schema, call `revalidatePath()`, return structured result.
5. **New API Route**: Create `route.ts` in `app/api/`, handle errors properly, return `NextResponse.json()`.
6. **New Env Var**: Add to `.env`, `.env.example`, and `utils/envConfig.ts`.
7. **New Analytics Event**: Add event key to `AnalyticsEvents` in `lib/analytics.ts`, call via `trackUserAction()`.
8. **Tests for every change**: add a unit test under `tests/unit/` mirroring the source path; add an integration test under `tests/integration/` when the change crosses layers (UI ↔ action ↔ DB). New pages get a test in `tests/integration/pages/`, new actions in `tests/integration/actions/`, new routes in `tests/integration/api/`.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
