# E2E tests (Playwright)

The E2E suite drives a **production build** of the site (`next build` + `next start`) in real Chromium. Every outside service is replaced by a local fake, so tests never touch Neon, Resend, Firebase, Clarity or any CDN. The real `.env` is never read: the launcher sets every variable itself.

```bash
npm run test:e2e                          # build, start, run everything
E2E_SKIP_BUILD=1 npm run test:e2e         # reuse the last build (much faster)
npx playwright test --project=desktop     # one project
npx playwright test specs/public/contact  # one file
npm run test:e2e:ui                       # Playwright UI mode
npm run test:e2e:report                   # open the last HTML report
```

Rebuild without `E2E_SKIP_BUILD` after changing app code or the seed data.

## How it runs

```
playwright.config.ts → webServer: tsx tests/e2e/support/start-app.ts
  1. mock services   http://127.0.0.1:4010   (support/mock-services.ts)
       POST /sql              Neon serverless HTTP protocol, backed by PGlite + seed data
       POST /resend/emails    fake Resend; every email is captured
       /__e2e/*               control API for tests (emails, failures, raw SQL)
       GET /fonts/*.woff2     stand-in font files for the build
  2. next build      into .next/e2e (NEXT_DIST_DIR), so it never clobbers `npm run dev`
       NEXT_FONT_GOOGLE_MOCKED_RESPONSES=support/google-fonts-mock.cjs
       next/font/google never calls Google (keeps CI builds offline and stable)
  3. next start      http://localhost:3100
       NODE_OPTIONS=--import support/neon-fetch-shim.mjs
       sends the Neon driver's https://<host>/sql calls to the mock services
```

- **Seed data** lives in `support/seed.ts`. Static pages are prerendered from it at build time, so specs assert against `SEED_PROJECTS` and `SEED_BLOGS` and never hard-code copy.
- **Pristine state.** After a build, `start-app.ts` snapshots `.next/e2e/server` and `cache/fetch-cache` into `.next/e2e-pristine`. It restores them on every start, so content created by an earlier run can't leak into ISR pages.
- **Browser network** (the `network` fixture in `fixtures/test.ts`, auto-applied):
  - Any request that isn't to localhost is aborted and recorded in `network.blocked`.
  - The `@embedpdf` WASM is served from `node_modules`.
  - The resume URL returns a generated PDF (`support/assets.ts`).
  - `/_next/image` returns a 1×1 PNG.
  - The Clarity tag is a stub that records calls, read through the `clarity` fixture.
- **Service workers** are blocked everywhere except `specs/pwa/`, because they would bypass the stubs.

## Projects

| Project   | What                                             | Notes                                                                                                                                                                                                                                                                                                                                                                              |
| --------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setup`   | `setup/admin.setup.ts`                           | Logs `SESSION_ADMIN` in through the OTP flow and saves `tests/e2e/.auth/admin.json` (git-ignored).                                                                                                                                                                                                                                                                                 |
| `desktop` | everything except `admin/`, `mobile/` and `gpu/` | 1440×900 Chrome.                                                                                                                                                                                                                                                                                                                                                                   |
| `mobile`  | `specs/mobile/`                                  | Pixel 7.                                                                                                                                                                                                                                                                                                                                                                           |
| `gpu`     | `specs/gpu/`                                     | The live WebGPU scenes (not the SVG fallbacks), drawn by SwiftShader, a software adapter, so they run headless. Checks every scene's canvas density on phones, a tablet and desktops. Runs one page at a time, with retries: SwiftShader sometimes refuses a context under load. The project wall is skipped on Linux (CI), where SwiftShader drops the device on its first frame. |
| `admin`   | `specs/admin/`                                   | Uses the saved session. Runs after `desktop` and `mobile`, because it adds and removes content those projects read.                                                                                                                                                                                                                                                                |

## Layout

```
tests/e2e/
├── fixtures/test.ts     # import { test, expect } from here, never from @playwright/test
├── pages/admin.ts       # page objects: AdminLoginPage, AdminDashboardPage
├── setup/               # setup project (admin login → storage state)
├── specs/
│   ├── public/          # home, navigation, projects, project detail, blogs, contact, theme, resume, static pages, a11y
│   ├── admin/           # OTP auth, project CRUD, blog CRUD
│   ├── api/             # /api/* route handlers
│   ├── seo/             # metadata, JSON-LD, OG images, robots, sitemap, RSS, manifest
│   ├── analytics/       # Clarity events
│   ├── pwa/             # service worker
│   ├── mobile/          # phone layout and tab bar
│   ├── gpu/             # WebGPU canvases render sharp on every screen density
│   └── smoke.spec.ts
└── support/             # launcher, mock services, Neon shim, seed, constants, generated assets
```

## Fixtures and helpers (`fixtures/test.ts`)

| Name               | Use                                                                                                                                             |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `pageErrors`       | Auto. Fails the test on any uncaught error in the page. Opt out with `test.use({ allowPageErrors: true })` only when the test is about a crash. |
| `network`          | Auto. Stubs described above; `network.blocked` lists aborted external URLs (for example, to check where a link was going).                      |
| `services`         | `ServicesClient`: `waitForEmail`, `latestOtp`, `failEmailsFor` (make Resend reject an address), `sql` (read or adjust the database directly).   |
| `clarity`          | `ClaritySpy`: `events()`, `tags()` and `calls()` recorded by the stubbed Clarity tag.                                                           |
| `expectEventually` | Reloads a page until an assertion passes. Use it after an admin mutation, because `revalidateTag` serves stale content once before refreshing.  |
| `uniqueId`         | A unique suffix for content a test creates.                                                                                                     |

## Rules for writing specs

- **Tests run in parallel and share one database.** Never assert on totals that another test can change. Admin specs create content with `uniqueId()` titles and delete it **through the UI** in `afterEach`, so the caches are revalidated. A SQL delete is only a backstop.
- **One OTP admin per login test.** Requesting a code invalidates the previous one, so every test that logs in uses its own `LOGIN_ADMINS[n]`.
- Query by role, then label, then text. Use the page objects for the admin dashboard.
- **Known app bugs** are written as tests of the correct behaviour, marked `test.fail()` with a `known-bug` annotation. When a bug is fixed, the test starts "unexpectedly passing": remove the `test.fail()`.
- Don't add `waitForTimeout`. Wait on a URL, a locator, `expect.poll` or `expectEventually`.

## Known bugs encoded in the suite

| Area  | Bug                                                                                                                       |
| ----- | ------------------------------------------------------------------------------------------------------------------------- |
| API   | `/api/projects`, `/api/projects/[slug]`, `/api/blogs` and `/api/home` return hidden items.                                |
| SEO   | Project OG images (`app/projects/[slug]/opengraph-image.tsx`) fail to render: a multi-child `div` has no `display: flex`. |
| SEO   | The linked Apple touch icon `/apple-icon.svg` returns 404 (Next doesn't support SVG for `apple-icon`).                    |
| A11y  | `id="theme-toggle"` is duplicated (desktop + mobile).                                                                     |
| Admin | The fixed site navbar covers the dashboard's Logout button on desktop, so it can only be reached by keyboard.             |
| Admin | Saving a project with a duplicate slug throws and leaves the form stuck on "Saving…".                                     |

Other findings are noted next to the relevant tests (soft 404s on routes with `loading.tsx`, no `aria-current` on the mobile tabs, gallery thumbnails and admin toggles that can't be reached by keyboard).
