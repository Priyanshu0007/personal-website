# Priyanshu Gupta — Personal Portfolio

A developer portfolio built with Next.js (App Router), React 19 and Tailwind CSS 4. The landing page opens on a scroll-driven factory line rendered with WebGPU; projects and blogs live in Postgres and are edited from an admin dashboard with email-code login.

| Environment | URL                                                          |
| ----------- | ------------------------------------------------------------ |
| Production  | [priyanshu0007.vercel.app](https://priyanshu0007.vercel.app) |
| Development | [priyanshu0099.vercel.app](https://priyanshu0099.vercel.app) |

- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [Routes](#routes)
- [Database](#database)
- [Admin](#admin)
- [Design system](#design-system)
- [Analytics](#analytics)
- [Testing and CI](#testing-and-ci)

## Tech stack

Exact versions are in [`package.json`](package.json).

| Area       | Technology                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------- |
| Framework  | [Next.js 16](https://nextjs.org) (App Router), React 19, TypeScript (strict)                |
| Styling    | [Tailwind CSS 4](https://tailwindcss.com), configured in CSS                                |
| Motion     | [Framer Motion](https://motion.dev), [Lenis](https://lenis.dev) smooth scroll               |
| Graphics   | WebGPU through [TypeGPU](https://docs.swmansion.com/TypeGPU/)                               |
| Database   | [Neon](https://neon.tech) Postgres with [Drizzle ORM](https://orm.drizzle.team)             |
| Auth       | [NextAuth v4](https://next-auth.js.org) with one-time email codes                           |
| Email      | [Resend](https://resend.com)                                                                |
| Validation | [Zod](https://zod.dev)                                                                      |
| PDF viewer | [EmbedPDF](https://www.embedpdf.com)                                                        |
| Icons      | [Lucide](https://lucide.dev)                                                                |
| Analytics  | Firebase Analytics and Microsoft Clarity                                                    |
| Tests      | [Vitest](https://vitest.dev), Testing Library, PGlite, [Playwright](https://playwright.dev) |

## Getting started

You need Node.js 22.12 or newer, npm, a [Neon](https://neon.tech) database and a [Resend](https://resend.com) API key.

```bash
npm install
cp .env.example .env   # then fill in your values
npm run db:push        # create the tables
npm run dev            # http://localhost:3000
```

To log in at `/admin`, add yourself as an admin in the Neon console or Drizzle Studio (`npm run db:studio`):

```sql
INSERT INTO allowed_admins (email, name)
VALUES ('you@example.com', 'Your Name');
```

A new database is empty: add projects and blogs from the dashboard.

## Environment variables

The app reads every variable through [`utils/envConfig.ts`](utils/envConfig.ts), which stops with a clear error when a required one is missing.

| Variable                         | Required | Description                                               |
| -------------------------------- | -------- | --------------------------------------------------------- |
| `DATABASE_URL`                   | Yes      | Neon Postgres connection string                           |
| `RESEND_API_KEY`                 | Yes      | Resend API key                                            |
| `NEXTAUTH_SECRET`                | Yes\*    | Random secret that signs admin sessions                   |
| `CONTACT_EMAIL_TO`               | Yes\*    | Where contact form messages are sent                      |
| `RESEND_FROM_EMAIL`              | No       | Verified sender; defaults to `onboarding@resend.dev`      |
| `NEXT_PUBLIC_PROFILE_PIC_URL`    | No       | Profile picture URL                                       |
| `NEXT_PUBLIC_RESUME_URL`         | No       | Resume PDF URL; replaces the one in `data/personal.json`  |
| `NEXT_PUBLIC_CLARITY_PROJECT_ID` | No       | Microsoft Clarity project ID                              |
| `NEXT_PUBLIC_FIREBASE_*`         | No       | The seven Firebase web config values (see `.env.example`) |
| `GITHUB_API_URL`                 | No       | Defaults to `https://api.github.com`                      |
| `GITHUB_TOKEN`                   | No       | Raises the GitHub rate limit for the open-source stats    |

\* Not checked at startup, but admin login or the contact form doesn't work without it.

## Scripts

| Command                 | Description                                     |
| ----------------------- | ----------------------------------------------- |
| `npm run dev`           | Start the development server                    |
| `npm run build`         | Create a production build                       |
| `npm run start`         | Serve the production build                      |
| `npm run check`         | Types, lint, formatting and tests with coverage |
| `npm run typecheck`     | Type-check the app and the tests                |
| `npm run lint`          | Run ESLint; warnings fail                       |
| `npm run format`        | Format with Prettier                            |
| `npm test`              | Run the unit and integration tests              |
| `npm run test:coverage` | The same, with coverage thresholds              |
| `npm run test:e2e`      | Build the app and run the Playwright tests      |
| `npm run db:push`       | Push the Drizzle schema to the database         |
| `npm run db:studio`     | Open Drizzle Studio                             |
| `npm run analyze`       | Build with the bundle analyzer                  |

## Project structure

```
app/            Pages, layouts and route handlers
  styles/       Global styles by area, imported by globals.css
actions/        Server Actions: admin CRUD and the contact form
components/     UI by area: landing, projects, blogs, uses, admin, layout, ui
data/           Static content as JSON (personal, landing, uses)
db/             Drizzle schema and the Neon connection
lib/            Data access, auth, analytics, GitHub client
  gpu/          WebGPU scenes and their layouts
types/          Shared TypeScript types
utils/          Environment config and formatters
tests/          Unit, integration and E2E tests
proxy.ts        Protects /admin
```

[`AGENTS.md`](AGENTS.md) has the full conventions and explains how each section and scene works.

## Routes

| Route              | Description                                     |
| ------------------ | ----------------------------------------------- |
| `/`                | Landing page                                    |
| `/projects`        | All projects, with category filters and sorting |
| `/projects/[slug]` | One project, with its gallery                   |
| `/blogs`           | Articles published on other platforms           |
| `/blogs/[slug]`    | One article's summary and link                  |
| `/uses`            | Tools and gear                                  |
| `/resume`          | Resume PDF viewer                               |
| `/admin`           | Content dashboard (login required)              |
| `/admin/login`     | Email-code login                                |
| `/rss.xml`         | RSS feed                                        |

`/sitemap.xml`, `/robots.txt` and `/manifest.webmanifest` are generated. Public pages are cached and refreshed hourly, and right after an edit in the dashboard.

## Database

The schema is in [`db/schema.ts`](db/schema.ts). Changes are applied with `npm run db:push`; there are no migration files.

| Table            | Holds                                                  |
| ---------------- | ------------------------------------------------------ |
| `projects`       | Projects, with their images, tech stack and visibility |
| `blogs`          | Links to published articles, with an optional cover    |
| `allowed_admins` | Emails that may log in to the dashboard                |
| `otps`           | Login codes, valid for five minutes                    |

Lists are shown newest first, by a project's "Created at" date and a blog's published date.

## Admin

At `/admin` you can create, edit, hide and delete projects and blogs. Hiding keeps an item in the database but takes it off the site's pages; deleting removes it for good.

Logging in needs no password: enter an email listed in `allowed_admins`, then the six-digit code sent to it.

## Design system

The look is called **Glacier**: a cool off-white base, a pale steel-blue world with clay-white blocks, one electric-indigo accent and a coral signal colour. Text is set in Inter Tight, labels and numbers in JetBrains Mono.

- Design tokens for both themes are in [`app/styles/tokens.css`](app/styles/tokens.css). The WebGPU scenes read their colours from them.
- Every WebGPU scene has a fallback for browsers without WebGPU, and holds still when the visitor prefers reduced motion.

## Analytics

Events go to Firebase Analytics and Microsoft Clarity through `trackUserAction()` in [`lib/analytics.ts`](lib/analytics.ts), where every event name is defined. Neither service loads with the page, so they don't slow the first view.

## Testing and CI

Tests never reach real services: integration tests run on an in-memory Postgres, and E2E tests run a production build against local mocks. See [`tests/README.md`](tests/README.md) and [`tests/e2e/README.md`](tests/e2e/README.md).

GitHub Actions checks types, lint, formatting, dependency advisories and all tests on every pull request. Dependabot proposes dependency updates every week.
