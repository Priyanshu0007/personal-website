/**
 * Test-side client for the mock services' control API (`/__e2e/*`).
 * Lets specs read captured emails, inject email failures and inspect or
 * prepare database rows.
 */
import { expect, type APIRequestContext } from "@playwright/test";
import { SERVICES_URL } from "@/tests/e2e/support/constants";
import type { CapturedEmail } from "@/tests/e2e/support/mock-services";

export interface EmailFilter {
  to?: string;
  replyTo?: string;
  subject?: string;
}

export class ServicesClient {
  constructor(private readonly request: APIRequestContext) {}

  async emails(filter: EmailFilter = {}): Promise<CapturedEmail[]> {
    const params = new URLSearchParams(
      Object.entries(filter).filter(
        (entry): entry is [string, string] => !!entry[1]
      )
    );
    const res = await this.request.get(
      `${SERVICES_URL}/__e2e/emails?${params}`
    );
    expect(res.ok()).toBe(true);
    return (await res.json()) as CapturedEmail[];
  }

  /** Waits until at least `count` emails match, then returns the latest one. */
  async waitForEmail(filter: EmailFilter, count = 1): Promise<CapturedEmail> {
    let matches: CapturedEmail[] = [];
    await expect
      .poll(async () => (matches = await this.emails(filter)).length, {
        message: `waiting for ${count} email(s) matching ${JSON.stringify(filter)}`,
      })
      .toBeGreaterThanOrEqual(count);
    return matches.at(-1)!;
  }

  /** Reads the code from the latest admin login email sent to `email`. */
  async latestOtp(email: string, count = 1): Promise<string> {
    const message = await this.waitForEmail(
      { to: email, subject: "OTP" },
      count
    );
    const code = message.html?.match(/\b(\d{6})\b/)?.[1];
    if (!code) throw new Error(`No 6-digit code in the email to ${email}`);
    return code;
  }

  /** Makes Resend reject every email sent to, or replying to, `address`. */
  async failEmailsFor(address: string, message: string) {
    const res = await this.request.post(
      `${SERVICES_URL}/__e2e/email-failures`,
      {
        data: { match: address, message },
      }
    );
    expect(res.ok()).toBe(true);
  }

  /** Runs SQL directly against the app's database (setup, checks, cleanup). */
  async sql<Row = Record<string, unknown>>(
    query: string,
    params: unknown[] = []
  ) {
    const res = await this.request.post(`${SERVICES_URL}/__e2e/sql`, {
      data: { query, params },
    });
    const body = (await res.json()) as { rows: Row[]; message?: string };
    if (!res.ok()) throw new Error(`SQL failed: ${body.message}\n${query}`);
    return body.rows;
  }
}
