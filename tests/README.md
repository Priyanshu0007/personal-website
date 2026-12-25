# Tests

Three layers, each in its own folder:

| Layer           | Folder               | Runner                           | What it proves                                                                       |
| --------------- | -------------------- | -------------------------------- | ------------------------------------------------------------------------------------ |
| **Unit**        | `tests/unit/`        | Vitest (+ React Testing Library) | One module or component on its own. Every collaborator is mocked.                    |
| **Integration** | `tests/integration/` | Vitest (+ React Testing Library) | Several real modules together: UI → Server Action → Zod → Drizzle → a real Postgres. |
| **E2E**         | `tests/e2e/`         | Playwright                       | The built site in a real browser. Kept separate and not part of the Vitest suites.   |

## Commands

```bash
npm test                  # unit + integration (all Vitest projects)
npm run test:unit         # unit only
npm run test:integration  # integration only
npm run test:watch        # watch mode
npm run test:coverage     # v8 coverage → ./coverage (fails under the thresholds in vitest.config.mts)
npm run test:e2e          # Playwright (builds and starts the app itself; see tests/e2e/README.md)

# Narrow it down
npx vitest run tests/unit/components/ui/ProjectCard.test.tsx
npx vitest run --project unit:dom -t "MediaGallery"
```

## Folder structure

```
tests/
├── setup/                # Runs before every test file
│   ├── global.setup.ts   #   all projects: mocks next/cache
│   └── dom.setup.ts      #   jsdom projects: jest-dom, next/* doubles, browser polyfills, cleanup
├── mocks/                # Reusable test doubles for modules (vi.mock targets)
├── fixtures/             # Test data builders + canonical catalogs (projects, blogs), a small PDF
├── helpers/              # Render, HTTP, FormData, Next error and in-memory DB helpers
├── unit/                 # Mirrors the source tree
│   ├── actions/          #   → actions/
│   ├── app/              #   → app/ (route handlers, metadata routes, boundaries, page-level clients)
│   ├── components/       #   → components/{ui,layout,admin,analytics}
│   ├── lib/              #   → lib/
│   └── utils/            #   → utils/
├── integration/          # Grouped by the capability under test
│   ├── actions/          #   Server Actions against a real DB
│   ├── api/              #   Route Handlers against a real DB
│   ├── auth/             #   OTP request → email → NextAuth authorize()
│   ├── lib/              #   Data layer queries, filtering, ordering, caching
│   ├── pages/            #   Async Server Component pages rendered with real data
│   ├── seo/              #   sitemap / RSS built from DB content
│   └── flows/            #   User journeys through real components + actions + DB
└── e2e/                  # Playwright specs (not run by Vitest)
```

**Where does a new test go?**

- Testing one file with its collaborators mocked → `tests/unit/<same path as the source>`.
  `components/ui/Foo.tsx` → `tests/unit/components/ui/Foo.test.tsx`.
- Testing several real pieces working together → `tests/integration/<capability>/`.
- Testing a real browser against the running app → `tests/e2e/`.

## The `.ts` / `.tsx` rule

The file extension picks the environment. Each layer has two Vitest projects:

| Project            | Files                             | Environment |
| ------------------ | --------------------------------- | ----------- |
| `unit:node`        | `tests/unit/**/*.test.ts`         | `node`      |
| `unit:dom`         | `tests/unit/**/*.test.tsx`        | `jsdom`     |
| `integration:node` | `tests/integration/**/*.test.ts`  | `node`      |
| `integration:dom`  | `tests/integration/**/*.test.tsx` | `jsdom`     |

Server code (actions, route handlers, `lib/`) is written as `.ts` and runs in Node, like production.
Anything that renders JSX is written as `.tsx` and gets jsdom plus the DOM setup.

## Coverage

CI runs `npm run test:coverage`, which fails below the thresholds in `vitest.config.mts → coverage.thresholds`. Raise them when coverage goes up; don't lower them to land a change. The WebGPU scenes (`lib/gpu/*Scene.ts`) are excluded because jsdom has no GPU: test the component that boots a scene by mocking the scene module and `@/lib/gpu/support` (see `MergeGraph.test.tsx` or `ProjectShowcase.test.tsx`). Cover the boot, a failed boot (the fallback stays), a scene that arrives after unmount (it is destroyed), a hidden tab, a theme change and the pointer paths.

## Conventions

- Imports use the `@/` alias, including test helpers: `@/tests/helpers/render`.
- Query the way a user would: `getByRole`, then `getByLabelText`, then `getByText`. Use `data-*` or class selectors only for purely visual state.
- Interact with `userEvent` through `renderWithUser()`, not `fireEvent`.
- `clearMocks`, `restoreMocks`, `unstubEnvs` and `unstubGlobals` are on globally. Every test starts clean, so don't reset mocks by hand.
- Fake env vars live in `vitest.config.mts → test.env`. No test talks to Neon, Resend or Firebase.
- `utils/envConfig.ts` reads the environment once, at import time. To change env for a module under test, use `vi.stubEnv` together with `vi.resetModules()` and a dynamic `import()`, or put the `vi.stubEnv` calls inside `vi.hoisted()`.

## Mocks (`tests/mocks/`)

| Module               | Double               | How to use                                                                                                    |
| -------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------- |
| `next/cache`         | `next-cache.ts`      | Global. `revalidatePath` etc. are `vi.fn()`. `unstable_cache` passes the function straight through.           |
| `next/navigation`    | `next-navigation.ts` | Global in jsdom. `mockRouter`, `setPathname`, `setSearchParams`, `getCurrentUrl`. Real `notFound`/`redirect`. |
| `next/image`         | `next-image.tsx`     | Global in jsdom. Plain `<img>`, with `data-fill`, `data-priority` and similar for assertions.                 |
| `next/link`          | `next-link.tsx`      | Global in jsdom. Plain `<a>`. A click calls `mockRouter.push`/`replace`.                                      |
| `@/db` (unit)        | `db.ts`              | `vi.mock("@/db", () => ({ db: dbMock.db }))`. Script results with `dbMock.queueResult("select", rows)`.       |
| `@/db` (integration) | `helpers/test-db.ts` | `vi.mock("@/db", () => import("@/tests/helpers/test-db").then((m) => m.mockDbModule()))`.                     |
| `resend`             | `resend.ts`          | `vi.mock("resend", () => import("@/tests/mocks/resend"))`. Assert on `resendSend`.                            |
| `@/lib/firebase`     | `firebase.ts`        | `vi.mock("@/lib/firebase", () => import("@/tests/mocks/firebase"))`.                                          |
| `@/lib/analytics`    | `analytics.ts`       | `vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"))`. Keeps the real `AnalyticsEvents`.      |

## Helpers (`tests/helpers/`)

- **`render.tsx`**
  - `renderWithUser(ui, { withTheme, defaultTheme })` returns `{ user, ...renderResult }`.
  - `renderServerComponent(Page(props))` awaits an async Server Component, then renders it.
  - `prerenderToDocument(await Page())` server-renders the page with React's `prerender`. Use it when the page has nested async components inside `<Suspense>` (for example the landing page). The output is static HTML, so it can be queried but not interacted with.
- **`test-db.ts`**: a real in-memory Postgres (PGlite) built from `db/schema.ts`.
  - `getTestDb()` gives one database per test file; call `reset()` in `beforeEach` to truncate it.
  - Seeders: `seedProjects`, `seedBlogs`, `seedAdmin`, `seedOtp`.
  - The schema is generated from `db/schema.ts`, so changes to it carry over automatically.
- **`http.ts`**: `jsonRequest`, `getRequest`, `routeParams` and `readJson`, for calling Route Handlers directly.
- **`form-data.ts`**: `toFormData({...})` builds input for Server Actions.
- **`next-errors.ts`**: `isNotFoundError(err)` and `isRedirectTo("/path")(err)` check the errors thrown by `notFound()` and `redirect()`.

## Fixtures (`tests/fixtures/`)

- `buildProject(overrides)`, `buildProjectInput(overrides)` and `buildBlog(overrides)` return valid objects with unique ids and slugs. Override only the fields your test cares about.
- `projectCatalog` and `blogCatalog` are fixed sets for ordering, filtering and visibility tests. They include hidden items, featured items and every category.
- `buildPdf(...)` (`pdf.ts`) returns the bytes of a small real PDF, for the resume picture's tests and the E2E mocks.

## E2E

`tests/e2e/` belongs to Playwright. Vitest never loads it. The suite runs a production build against local fakes for Neon, Resend, Clarity and the CDNs. Its architecture, fixtures and rules are in [`tests/e2e/README.md`](e2e/README.md).
