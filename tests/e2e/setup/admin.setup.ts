/**
 * Signs the session admin in through the real OTP flow once and saves the
 * session cookie, so the admin specs start already logged in.
 */
import { test as setup, expect } from "@/tests/e2e/fixtures/test";
import { AdminLoginPage } from "@/tests/e2e/pages/admin";
import {
  ADMIN_STORAGE_STATE,
  SESSION_ADMIN,
} from "@/tests/e2e/support/constants";

setup("log the session admin in", async ({ page, services }) => {
  const login = new AdminLoginPage(page);
  await login.loginAs(SESSION_ADMIN.email, services);
  await expect(
    page.getByText(`Logged in as ${SESSION_ADMIN.name}`)
  ).toBeVisible();
  await page.context().storageState({ path: ADMIN_STORAGE_STATE });
});
