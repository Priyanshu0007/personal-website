/**
 * Starts the E2E environment. Playwright runs this as its `webServer` command.
 *
 *   1. Starts the mock services (fake Neon on PGlite + fake Resend inbox) and
 *      seeds the fixed dataset.
 *   2. Runs `next build` into `.next/e2e` (pages are prerendered from the seed
 *      data). Set E2E_SKIP_BUILD=1 to reuse an existing E2E build.
 *   3. Restores the build's pristine runtime state (see below) and runs
 *      `next start` on APP_PORT.
 *
 * At runtime Next writes regenerated pages (ISR) into `<dist>/server` and data
 * cache entries into `<dist>/cache/fetch-cache`. Those survive a restart, so a
 * reused build would serve content left over from an earlier run while the
 * database starts fresh. Right after building, both are copied to
 * `.next/e2e-pristine`, and every start restores them from there.
 *
 * Every environment variable the app reads is set explicitly, so values from
 * a local `.env` (real database, real email key, real analytics) are never
 * used: Next does not override variables that are already set.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { cpSync, existsSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { startMockServices } from "@/tests/e2e/support/mock-services";
import {
  APP_PORT,
  APP_URL,
  CLARITY_PROJECT_ID,
  E2E_DIST_DIR,
  FROM_EMAIL,
  OWNER_EMAIL,
  RESUME_URL,
  SERVICES_PORT,
  SERVICES_URL,
} from "@/tests/e2e/support/constants";

const root = process.cwd();
const nextBin = resolve(root, "node_modules/.bin/next");
const shim = pathToFileURL(
  resolve(root, "tests/e2e/support/neon-fetch-shim.mjs")
).href;

const appEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: "production",
  NEXT_TELEMETRY_DISABLED: "1",
  NEXT_DIST_DIR: E2E_DIST_DIR,
  // next/font/google reads these instead of calling Google (see the file).
  NEXT_FONT_GOOGLE_MOCKED_RESPONSES: resolve(
    root,
    "tests/e2e/support/google-fonts-mock.cjs"
  ),
  NODE_OPTIONS: [process.env.NODE_OPTIONS, `--import=${shim}`]
    .filter(Boolean)
    .join(" "),
  E2E_NEON_ENDPOINT: `${SERVICES_URL}/sql`,
  E2E_RESUME_ENDPOINT: `${SERVICES_URL}/resume.pdf`,

  // Database: any well-formed Neon URL; the shim reroutes its traffic.
  DATABASE_URL: "postgresql://e2e:e2e@e2e-db.neon.test/e2e?sslmode=require",

  // Email: the Resend SDK sends to the mock inbox.
  RESEND_API_KEY: "re_e2e_test_key",
  RESEND_BASE_URL: `${SERVICES_URL}/resend`,
  RESEND_FROM_EMAIL: FROM_EMAIL,
  CONTACT_EMAIL_TO: OWNER_EMAIL,

  // GitHub: GET /api/open-source searches the mock instead.
  GITHUB_API_URL: `${SERVICES_URL}/github`,
  GITHUB_TOKEN: "",

  // Auth
  NEXTAUTH_URL: APP_URL,
  NEXTAUTH_SECRET: "e2e-nextauth-secret-not-for-production",

  // Public config (inlined into the client bundle at build time)
  NEXT_PUBLIC_RESUME_URL: RESUME_URL,
  NEXT_PUBLIC_PROFILE_PIC_URL: "",
  NEXT_PUBLIC_CLARITY_PROJECT_ID: CLARITY_PROJECT_ID,
  // Firebase stays off: an empty config disables it.
  NEXT_PUBLIC_FIREBASE_API_KEY: "",
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "",
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: "",
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "",
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "",
  NEXT_PUBLIC_FIREBASE_APP_ID: "",
  NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID: "",
};

const dist = resolve(root, E2E_DIST_DIR);
const pristine = resolve(root, `${E2E_DIST_DIR}-pristine`);
const RUNTIME_STATE = ["server", "cache/fetch-cache"];

function copyState(from: string, to: string) {
  for (const part of RUNTIME_STATE) {
    rmSync(resolve(to, part), { recursive: true, force: true });
    if (existsSync(resolve(from, part))) {
      cpSync(resolve(from, part), resolve(to, part), { recursive: true });
    }
  }
}

const children = new Set<ChildProcess>();

function run(args: string[]) {
  const child = spawn(nextBin, args, {
    cwd: root,
    env: appEnv,
    stdio: "inherit",
  });
  children.add(child);
  child.once("exit", () => children.delete(child));
  return child;
}

function waitForExit(child: ChildProcess) {
  return new Promise<number>((resolveExit) =>
    child.once("exit", (code) => resolveExit(code ?? 1))
  );
}

async function main() {
  const services = await startMockServices(SERVICES_PORT);
  console.log(`[e2e] mock services listening on ${SERVICES_URL}`);

  const shutdown = async (code: number) => {
    for (const child of children) child.kill("SIGTERM");
    await services.close().catch(() => {});
    process.exit(code);
  };
  process.on("SIGINT", () => void shutdown(0));
  process.on("SIGTERM", () => void shutdown(0));

  const skipBuild =
    process.env.E2E_SKIP_BUILD === "1" &&
    existsSync(resolve(root, E2E_DIST_DIR, "BUILD_ID"));

  if (skipBuild) {
    console.log(`[e2e] reusing existing build in ${E2E_DIST_DIR}`);
  } else {
    console.log(`[e2e] building the app into ${E2E_DIST_DIR}…`);
    // `next build` keeps an existing fetch cache, so entries written by the
    // last run's admin tests would land in the new pristine snapshot. Start
    // the build from empty runtime state.
    for (const part of RUNTIME_STATE) {
      rmSync(resolve(dist, part), { recursive: true, force: true });
    }
    const buildCode = await waitForExit(run(["build"]));
    if (buildCode !== 0) {
      console.error(`[e2e] next build failed with exit code ${buildCode}`);
      await shutdown(buildCode);
    }
    copyState(dist, pristine);
  }

  if (existsSync(pristine)) {
    copyState(pristine, dist);
  } else {
    console.warn(
      "[e2e] no pristine snapshot found; rebuild without E2E_SKIP_BUILD"
    );
  }

  console.log(`[e2e] starting the app on ${APP_URL}`);
  const server = run(["start", "--port", String(APP_PORT)]);
  const serverCode = await waitForExit(server);
  await shutdown(serverCode);
}

main().catch((error: unknown) => {
  console.error("[e2e] failed to start:", error);
  process.exit(1);
});
