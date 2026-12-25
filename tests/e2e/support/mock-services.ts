/**
 * Mock services for E2E: stands in for every external service the Next.js
 * server talks to, so E2E runs never touch Neon or Resend.
 *
 *   POST /sql                Neon serverless HTTP protocol, executed on PGlite
 *   POST /resend/emails      Resend "send email" API, captured in memory
 *   GET  /__e2e/health       readiness probe
 *   GET  /__e2e/emails       captured emails (?to=…&replyTo=…&subject=…)
 *   DELETE /__e2e/emails     clear the inbox
 *   POST /__e2e/email-failures   { match, message } – reject emails whose
 *                                `to` or `replyTo` equals `match`
 *   DELETE /__e2e/email-failures clear injected failures
 *   POST /__e2e/sql          { query, params } – run SQL, returns parsed rows
 *   GET  /fonts/*.woff2      font files for the build's mocked Google Fonts
 *                            (see google-fonts-mock.cjs)
 *   GET  /github/search/issues  GitHub's issue search, answered from
 *                            SEED_GITHUB (read by GET /api/open-source)
 *   GET  /resume.pdf         the resume, for the preview drawn by the build
 *
 * The Next server reaches `/sql` through `neon-fetch-shim.mjs`, and `/resend`
 * through RESEND_BASE_URL, and `/github` through GITHUB_API_URL.
 */
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import * as schema from "@/db/schema";
import { createTestDb } from "@/tests/helpers/test-db";
import { RESUME_PDF } from "@/tests/e2e/support/assets";
import {
  SEED_ADMINS,
  SEED_BLOGS,
  SEED_GITHUB,
  SEED_PROJECTS,
} from "@/tests/e2e/support/seed";

export interface CapturedEmail {
  id: string;
  from: string;
  to: string[];
  subject: string;
  text?: string;
  html?: string;
  replyTo?: string[];
  receivedAt: string;
}

interface NeonQuery {
  query: string;
  params?: unknown[];
}

/** Stand-in for every Google font: a small Latin woff2 that ships with Next. */
const FONT_FILE = readFileSync(
  resolve(
    process.cwd(),
    "node_modules/next/dist/next-devtools/server/font/geist-latin.woff2"
  )
);

/** Returns every value exactly as Postgres sends it as text, the way Neon does. */
const RAW_TEXT = new Proxy({}, { get: () => (value: unknown) => value });

function asList(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  return (Array.isArray(value) ? value : [value]).map(String);
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

/** Runs one query and shapes the result like Neon's HTTP response. */
async function runNeonQuery(
  pg: Pick<PGlite, "query">,
  { query, params = [] }: NeonQuery
) {
  const result = await pg.query(query, params, {
    rowMode: "array",
    parsers: RAW_TEXT as never,
    serializers: RAW_TEXT as never,
  });
  return {
    command: query.trim().split(/\s+/, 1)[0]?.toUpperCase() ?? "",
    fields: result.fields.map((f) => ({
      name: f.name,
      dataTypeID: f.dataTypeID,
    })),
    rows: result.rows,
    rowCount: result.affectedRows ?? result.rows.length,
    rowAsArray: true,
  };
}

/** Error body in the shape the Neon driver turns into a DatabaseError. */
function neonError(error: unknown) {
  const e = error as Record<string, unknown>;
  return {
    message: error instanceof Error ? error.message : String(error),
    code: e.code,
    detail: e.detail,
    constraint: e.constraint,
    table: e.table,
    column: e.column,
    severity: e.severity,
  };
}

export async function startMockServices(port: number) {
  const testDb = await createTestDb();
  const pg = testDb.client;

  await testDb.db.insert(schema.projects).values(SEED_PROJECTS);
  await testDb.db.insert(schema.blogs).values(SEED_BLOGS);
  await testDb.db.insert(schema.allowedAdmins).values(SEED_ADMINS);

  const inbox: CapturedEmail[] = [];
  const emailFailures = new Map<string, string>();
  let emailSeq = 0;

  async function handle(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? "/", "http://localhost");
    const route = `${req.method} ${url.pathname}`;

    if (req.method === "GET" && /^\/fonts\/[\w-]+\.woff2$/.test(url.pathname)) {
      res.writeHead(200, { "content-type": "font/woff2" });
      res.end(FONT_FILE);
      return;
    }

    if (route === "GET /resume.pdf") {
      res.writeHead(200, { "content-type": "application/pdf" });
      res.end(RESUME_PDF);
      return;
    }

    switch (route) {
      case "GET /github/search/issues": {
        const merged = (url.searchParams.get("q") ?? "").includes("is:merged");
        return send(res, 200, {
          total_count: merged
            ? SEED_GITHUB.merged.length
            : SEED_GITHUB.openedPrs,
          items: (merged ? SEED_GITHUB.merged : []).map((pr) => ({
            title: pr.title,
            html_url: `https://github.com/${pr.repo}/pull/${pr.number}`,
            repository_url: `https://api.github.com/repos/${pr.repo}`,
            closed_at: pr.closedAt,
          })),
        });
      }

      case "POST /sql": {
        const body = (await readBody(req)) as
          NeonQuery | { queries: NeonQuery[] };
        try {
          if ("queries" in body) {
            const results = await pg.transaction(async (tx) => {
              const out = [];
              for (const q of body.queries) out.push(await runNeonQuery(tx, q));
              return out;
            });
            return send(res, 200, { results });
          }
          return send(res, 200, await runNeonQuery(pg, body));
        } catch (error) {
          return send(res, 400, neonError(error));
        }
      }

      case "POST /resend/emails": {
        const body = (await readBody(req)) as Record<string, unknown>;
        const email: CapturedEmail = {
          id: `email_${++emailSeq}`,
          from: String(body.from ?? ""),
          to: asList(body.to),
          subject: String(body.subject ?? ""),
          text: body.text === undefined ? undefined : String(body.text),
          html: body.html === undefined ? undefined : String(body.html),
          replyTo: asList(body.reply_to ?? body.replyTo),
          receivedAt: new Date().toISOString(),
        };
        const failure = [...email.to, ...(email.replyTo ?? [])]
          .map((address) => emailFailures.get(address))
          .find(Boolean);
        if (failure) {
          return send(res, 422, {
            name: "validation_error",
            statusCode: 422,
            message: failure,
          });
        }
        inbox.push(email);
        return send(res, 200, { id: email.id });
      }

      case "GET /__e2e/health":
        return send(res, 200, { ok: true });

      case "GET /__e2e/emails": {
        const to = url.searchParams.get("to");
        const replyTo = url.searchParams.get("replyTo");
        const subject = url.searchParams.get("subject");
        return send(
          res,
          200,
          inbox.filter(
            (e) =>
              (!to || e.to.includes(to)) &&
              (!replyTo || e.replyTo?.includes(replyTo)) &&
              (!subject || e.subject.includes(subject))
          )
        );
      }

      case "DELETE /__e2e/emails":
        inbox.length = 0;
        return send(res, 200, { ok: true });

      case "POST /__e2e/email-failures": {
        const { match, message } = (await readBody(req)) as {
          match: string;
          message: string;
        };
        emailFailures.set(match, message);
        return send(res, 200, { ok: true });
      }

      case "DELETE /__e2e/email-failures":
        emailFailures.clear();
        return send(res, 200, { ok: true });

      case "POST /__e2e/sql": {
        const { query, params = [] } = (await readBody(req)) as NeonQuery;
        try {
          const result = await pg.query(query, params);
          return send(res, 200, {
            rows: result.rows,
            affectedRows: result.affectedRows,
          });
        } catch (error) {
          return send(res, 400, neonError(error));
        }
      }

      default:
        return send(res, 404, { error: `No mock for ${route}` });
    }
  }

  const server = createServer((req, res) => {
    handle(req, res).catch((error: unknown) => {
      console.error("[mock-services]", error);
      send(res, 500, { message: String(error) });
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });

  return {
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await testDb.close();
    },
  };
}
