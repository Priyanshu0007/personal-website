/**
 * Contact form, end to end: browser validation → Server Action → Zod →
 * Resend (mock inbox). Each test uses its own sender address so the inbox
 * can be filtered per test.
 */
import { test, expect, uniqueId } from "@/tests/e2e/fixtures/test";
import type { Page } from "@playwright/test";
import { FROM_EMAIL, OWNER_EMAIL } from "@/tests/e2e/support/constants";

function form(page: Page) {
  const root = page.locator("#contact form");
  return {
    root,
    name: root.getByLabel("Name"),
    email: root.getByLabel("Email"),
    message: root.getByLabel("Message"),
    submit: root.getByRole("button", { name: /Send Message|Sending/ }),
    alert: root.getByRole("alert"),
  };
}

const sender = () => `${uniqueId("visitor")}@example.com`;

test.beforeEach(async ({ page }) => {
  await page.goto("/#contact");
});

test("delivers a message to the site owner and confirms it", async ({
  page,
  services,
}) => {
  const f = form(page);
  const from = sender();
  const message = "Loved the portfolio — are you open to a chat next week?";

  await f.name.fill("Ada Lovelace");
  await f.email.fill(from);
  await f.message.fill(message);
  await f.submit.click();

  await expect(f.alert).toContainText("Success!");
  await expect(f.alert).toContainText(
    "Your message has been sent successfully."
  );

  const email = await services.waitForEmail({ replyTo: from });
  expect(email).toMatchObject({
    from: FROM_EMAIL,
    to: [OWNER_EMAIL],
    replyTo: [from],
    subject: "New Contact Form Submission from Ada Lovelace",
  });
  expect(email.text).toBe(
    `Name: Ada Lovelace\nEmail: ${from}\n\nMessage:\n${message}`
  );
});

test("the form is cleared after a successful submission", async ({
  page,
  services,
}) => {
  const f = form(page);
  const from = sender();
  await f.name.fill("Grace Hopper");
  await f.email.fill(from);
  await f.message.fill("Hello there, this is a long enough message.");
  await f.submit.click();

  await expect(f.alert).toContainText("Success!");
  await services.waitForEmail({ replyTo: from });
  await expect(f.name).toHaveValue("");
  await expect(f.email).toHaveValue("");
  await expect(f.message).toHaveValue("");
});

test("required fields are enforced by the browser before anything is sent", async ({
  page,
  services,
}) => {
  const f = form(page);
  const from = sender();
  await f.email.fill(from);
  await f.submit.click();

  expect(
    await f.name.evaluate((el: HTMLInputElement) => el.validity.valueMissing)
  ).toBe(true);
  await expect(f.alert).toHaveCount(0);
  expect(await services.emails({ replyTo: from })).toHaveLength(0);
});

test("an invalid email address is rejected by the browser", async ({
  page,
}) => {
  const f = form(page);
  await f.name.fill("Test");
  await f.email.fill("not-an-email");
  await f.message.fill("A message long enough to pass.");
  await f.submit.click();

  expect(
    await f.email.evaluate((el: HTMLInputElement) => el.validity.typeMismatch)
  ).toBe(true);
  await expect(f.alert).toHaveCount(0);
});

test("the server rejects a message that is too short", async ({
  page,
  services,
}) => {
  const f = form(page);
  const from = sender();
  await f.name.fill("Ada");
  await f.email.fill(from);
  await f.message.fill("Too short");
  await f.submit.click();

  await expect(f.alert).toHaveText(
    /Error!\s*Message must be at least 10 characters\./
  );
  expect(await services.emails({ replyTo: from })).toHaveLength(0);
});

test("the server rejects a one-letter name", async ({ page }) => {
  const f = form(page);
  await f.name.fill("A");
  await f.email.fill(sender());
  await f.message.fill("This message is long enough.");
  await f.submit.click();

  await expect(f.alert).toHaveText(/Name must be at least 2 characters\./);
});

test("shows the email provider's error, then succeeds on retry", async ({
  page,
  services,
}) => {
  const f = form(page);
  const from = sender();
  await services.failEmailsFor(from, "Daily sending quota exceeded");

  await f.name.fill("Ada");
  await f.email.fill(from);
  await f.message.fill("First attempt at sending this.");
  await f.submit.click();
  await expect(f.alert).toHaveText(/Error!\s*Daily sending quota exceeded/);

  // Same visitor, different address that is not set to fail.
  const retryFrom = sender();
  await f.name.fill("Ada");
  await f.email.fill(retryFrom);
  await f.message.fill("Second attempt at sending this.");
  await f.submit.click();

  await expect(f.alert).toContainText("Success!");
  await expect(page.getByText("Daily sending quota exceeded")).toHaveCount(0);
  expect((await services.waitForEmail({ replyTo: retryFrom })).text).toContain(
    "Second attempt"
  );
});

test("shows a pending state while sending", async ({ page }) => {
  const f = form(page);
  await f.name.fill("Ada");
  await f.email.fill(sender());
  await f.message.fill("Checking the pending state.");

  // Hold the Server Action request so the pending UI can be observed.
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/*", async (route) => {
    if (
      route.request().method() === "POST" &&
      route.request().headers()["next-action"]
    ) {
      await held;
    }
    await route.fallback();
  });

  await f.submit.click();
  await expect(page.getByRole("button", { name: "Sending..." })).toBeDisabled();
  release();
  await expect(f.alert).toContainText("Success!");
  await expect(
    page.getByRole("button", { name: "Send Message" })
  ).toBeEnabled();
});

test("the fields and button are reachable in order with the keyboard", async ({
  page,
}) => {
  const f = form(page);
  await f.name.focus();
  await page.keyboard.type("Keyboard User");
  await page.keyboard.press("Tab");
  await expect(f.email).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(f.message).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(f.submit).toBeFocused();
});
