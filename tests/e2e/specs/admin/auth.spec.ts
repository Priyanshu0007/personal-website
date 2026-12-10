/**
 * Admin authentication: OTP login, the allow-list, code expiry and reuse,
 * route protection and logout. These tests start logged out.
 */
import { test, expect } from "@/tests/e2e/fixtures/test";
import { AdminDashboardPage, AdminLoginPage } from "@/tests/e2e/pages/admin";
import {
  ADMIN_STORAGE_STATE,
  FROM_EMAIL,
  LOGIN_ADMINS,
} from "@/tests/e2e/support/constants";

test.use({ storageState: { cookies: [], origins: [] } });

const [ADMIN_1, ADMIN_2, ADMIN_3, ADMIN_4, ADMIN_5, ADMIN_6, ADMIN_7] =
  LOGIN_ADMINS;

test.describe("route protection", () => {
  test("/admin redirects a logged-out visitor to the login page", async ({
    page,
  }) => {
    await page.goto("/admin");

    await expect(page).toHaveURL(/\/admin\/login/);
    const url = new URL(page.url());
    expect(url.searchParams.get("callbackUrl")).toContain("/admin");
    await expect(
      page.getByRole("button", { name: "Request OTP" })
    ).toBeVisible();
  });

  test("the session endpoint reports no session", async ({ request }) => {
    const res = await request.get("/api/auth/session");
    expect(res.ok()).toBe(true);
    expect(await res.json()).toEqual({});
  });
});

test.describe("OTP login", () => {
  test("signs in with the emailed code and lands on the dashboard", async ({
    page,
    services,
  }) => {
    const login = new AdminLoginPage(page);
    await login.goto();
    await login.requestCodeFor(ADMIN_1.email);

    const email = await services.waitForEmail({
      to: ADMIN_1.email,
      subject: "OTP",
    });
    expect(email.from).toBe(FROM_EMAIL);
    expect(email.subject).toBe("Your admin login OTP");
    expect(email.html).toMatch(/expires in 5 minutes/);

    await login.submitCode(await services.latestOtp(ADMIN_1.email));

    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByText(`Logged in as ${ADMIN_1.name}`)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /^Projects \(\d+\)$/ })
    ).toBeVisible();

    const session = await (await page.request.get("/api/auth/session")).json();
    expect(session.user).toMatchObject({
      email: ADMIN_1.email,
      name: ADMIN_1.name,
    });
  });

  test("refuses an email that is not on the allow-list and sends nothing", async ({
    page,
    services,
  }) => {
    const intruder = "intruder@evil.test";
    const login = new AdminLoginPage(page);
    await login.goto();
    await login.email.fill(intruder);
    await login.requestOtp.click();

    await expect(page.getByText("Email not authorized")).toBeVisible();
    await expect(login.otp).toBeHidden();
    expect(await services.emails({ to: intruder })).toHaveLength(0);
  });

  test("the browser blocks a malformed email before any request", async ({
    page,
  }) => {
    const login = new AdminLoginPage(page);
    await login.goto();
    let requested = false;
    page.on("request", (r) => {
      if (r.url().includes("/api/auth/send-otp")) requested = true;
    });

    await login.email.fill("not-an-email");
    await login.requestOtp.click();

    expect(
      await login.email.evaluate((el: HTMLInputElement) => el.validity.valid)
    ).toBe(false);
    await expect(login.otp).toBeHidden();
    expect(requested).toBe(false);
  });

  test("rejects a wrong code, then accepts the right one", async ({
    page,
    services,
  }) => {
    const login = new AdminLoginPage(page);
    await login.goto();
    await login.requestCodeFor(ADMIN_2.email);
    const code = await services.latestOtp(ADMIN_2.email);
    const wrong = code === "000000" ? "111111" : "000000";

    await login.submitCode(wrong);
    await expect(
      page.getByText("Invalid OTP or expired. Please try again.")
    ).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/login/);

    await login.submitCode(code);
    await expect(page).toHaveURL(/\/admin$/);
  });

  test("rejects an expired code", async ({ page, services }) => {
    const login = new AdminLoginPage(page);
    await login.goto();
    await login.requestCodeFor(ADMIN_3.email);
    const code = await services.latestOtp(ADMIN_3.email);
    await services.sql(
      "UPDATE otps SET expires_at = now() - interval '1 minute' WHERE email = $1",
      [ADMIN_3.email]
    );

    await login.submitCode(code);

    await expect(
      page.getByText("Invalid OTP or expired. Please try again.")
    ).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("requesting a new code invalidates the previous one", async ({
    page,
    services,
  }) => {
    const login = new AdminLoginPage(page);
    await login.goto();
    await login.requestCodeFor(ADMIN_4.email);
    const first = await services.latestOtp(ADMIN_4.email, 1);

    await login.changeEmail.click();
    await expect(login.email).toBeVisible();
    await expect(login.email).toHaveValue(ADMIN_4.email);
    await login.requestOtp.click();
    const second = await services.latestOtp(ADMIN_4.email, 2);
    test.skip(first === second, "both codes happened to be identical");

    await login.submitCode(first);
    await expect(page.getByText(/Invalid OTP/)).toBeVisible();

    await login.submitCode(second);
    await expect(page).toHaveURL(/\/admin$/);
  });

  test("a code works only once", async ({ page, services }) => {
    const login = new AdminLoginPage(page);
    await login.loginAs(ADMIN_5.email, services);
    const used = await services.latestOtp(ADMIN_5.email);
    expect(
      await services.sql("SELECT * FROM otps WHERE email = $1", [ADMIN_5.email])
    ).toHaveLength(0);

    await new AdminDashboardPage(page).logout();
    // Without requesting a new code, the old one must not sign in again.
    const res = await page.request.post("/api/auth/callback/credentials", {
      form: {
        email: ADMIN_5.email,
        otp: used,
        csrfToken: (await (await page.request.get("/api/auth/csrf")).json())
          .csrfToken,
        json: "true",
      },
    });
    expect(res.url()).not.toMatch(/\/admin$/);
    const session = await (await page.request.get("/api/auth/session")).json();
    expect(session).toEqual({});
  });
});

test.describe("logged-in session", () => {
  test("visiting the login page while signed in goes straight to /admin", async ({
    page,
    services,
  }) => {
    const login = new AdminLoginPage(page);
    await login.loginAs(ADMIN_6.email, services);

    await page.goto("/admin/login");

    await expect(page).toHaveURL(/\/admin$/);
  });

  test("logout ends the session and protects /admin again", async ({
    page,
    services,
  }) => {
    const login = new AdminLoginPage(page);
    await login.loginAs(ADMIN_7.email, services);

    await new AdminDashboardPage(page).logout();

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login/);
    expect(await (await page.request.get("/api/auth/session")).json()).toEqual(
      {}
    );
  });
});

test.describe("dashboard layout", () => {
  test.use({ storageState: ADMIN_STORAGE_STATE });

  test("the Logout button is not covered by the site navbar", async ({
    page,
  }) => {
    test.fail();
    test.info().annotations.push({
      type: "known-bug",
      description:
        "On desktop the fixed site navbar overlaps the admin header's Logout button",
    });
    const dashboard = new AdminDashboardPage(page);
    await dashboard.goto();
    await page.evaluate(() => window.scrollTo(0, 0));

    const box = (await dashboard.logoutButton.boundingBox())!;
    const hit = await page.evaluate(
      ([x, y]) =>
        document.elementFromPoint(x!, y!)?.closest("button")?.textContent ??
        null,
      [box.x + box.width / 2, box.y + box.height / 2]
    );
    expect(hit).toBe("Logout");
  });
});
