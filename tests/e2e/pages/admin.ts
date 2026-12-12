/**
 * Page objects for the admin area. Text fields are located by placeholder
 * (stable, and unique per form); the flags are real checkboxes, located by
 * their labels.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import type { ServicesClient } from "@/tests/e2e/support/services-client";

export class AdminLoginPage {
  readonly email: Locator;
  readonly otp: Locator;
  readonly requestOtp: Locator;
  readonly verify: Locator;
  readonly changeEmail: Locator;

  constructor(private readonly page: Page) {
    this.email = page.getByPlaceholder("admin@example.com");
    this.otp = page.getByPlaceholder("Enter 6-digit code");
    this.requestOtp = page.getByRole("button", { name: "Request OTP" });
    this.verify = page.getByRole("button", { name: "Verify & Login" });
    this.changeEmail = page.getByRole("button", { name: "Change email" });
  }

  async goto() {
    await this.page.goto("/admin/login");
    await expect(this.page.getByRole("heading", { level: 1 })).toBeVisible();
  }

  async requestCodeFor(email: string) {
    await this.email.fill(email);
    await this.requestOtp.click();
    await expect(this.otp).toBeVisible();
  }

  async submitCode(code: string) {
    await this.otp.fill(code);
    await this.verify.click();
  }

  /** Full sign-in: request a code, read it from the inbox, submit it. */
  async loginAs(email: string, services: ServicesClient) {
    const before = (await services.emails({ to: email, subject: "OTP" }))
      .length;
    await this.goto();
    await this.requestCodeFor(email);
    const code = await services.latestOtp(email, before + 1);
    await this.submitCode(code);
    await expect(this.page).toHaveURL(/\/admin$/);
    await expect(
      this.page.getByRole("heading", { name: "Admin", level: 1 })
    ).toBeVisible();
  }
}

export interface ProjectFormValues {
  title?: string;
  slug?: string;
  category?: "react-js" | "react-native" | "next-js" | "other";
  description?: string;
  longDescription?: string;
  thumbnail?: string;
  images?: string[];
  techStack?: string[];
  highlights?: string[];
  liveUrl?: string;
  githubUrl?: string;
  createdAt?: string;
  featured?: boolean;
  favorite?: boolean;
  hidden?: boolean;
}

export interface BlogFormValues {
  id?: string;
  title?: string;
  url?: string;
  platform?: "Medium" | "Dev.to" | "Hashnode" | "Personal" | "Other";
  date?: string;
  description?: string;
  hidden?: boolean;
}

export class AdminDashboardPage {
  constructor(readonly page: Page) {}

  async goto() {
    await this.page.goto("/admin");
    await expect(
      this.page.getByRole("heading", { name: "Admin", level: 1 })
    ).toBeVisible();
  }

  section(name: "Projects" | "Blogs"): Locator {
    return this.page.locator("section").filter({
      has: this.page.getByRole("heading", {
        level: 2,
        name: new RegExp(`^${name} \\(\\d+\\)$`),
      }),
    });
  }

  sectionHeading(name: "Projects" | "Blogs"): Locator {
    return this.section(name).getByRole("heading", { level: 2 });
  }

  /** The dashboard row whose title is exactly `title`. */
  card(title: string): Locator {
    return this.page.locator(".admin-row").filter({
      has: this.page.getByRole("heading", {
        level: 3,
        name: title,
        exact: true,
      }),
    });
  }

  /** The open create/edit modal. */
  get modal(): Locator {
    return this.page.locator("form").filter({
      has: this.page.getByRole("heading", {
        name: /^(New|Edit) (Project|Blog)$/,
      }),
    });
  }

  async openNew(kind: "Projects" | "Blogs") {
    const label = kind === "Projects" ? "Add project" : "Add blog";
    await this.section(kind).getByRole("button", { name: label }).click();
    await expect(this.modal).toBeVisible();
  }

  async edit(title: string) {
    await this.card(title).getByRole("button", { name: "Edit" }).click();
    await expect(this.modal).toBeVisible();
  }

  /** Hides a live row or shows a hidden one. */
  async toggle(title: string) {
    await this.card(title)
      .getByRole("button", { name: /^(Hide|Show)$/ })
      .click();
  }

  /** Deletes a card, accepting (or dismissing) the browser confirm dialog. */
  async delete(title: string, { confirm = true } = {}) {
    this.page.once("dialog", (dialog) =>
      confirm ? dialog.accept() : dialog.dismiss()
    );
    await this.card(title).getByRole("button", { name: "Delete" }).click();
  }

  private async setCheckbox(label: string, value: boolean | undefined) {
    if (value === undefined) return;
    await this.modal
      .getByRole("checkbox", { name: label, exact: true })
      .setChecked(value);
  }

  private async replace(placeholder: string, value: string | undefined) {
    if (value === undefined) return;
    await this.modal.getByPlaceholder(placeholder, { exact: true }).fill(value);
  }

  private async addEach(placeholder: string, values: string[] | undefined) {
    for (const value of values ?? []) {
      await this.modal
        .getByPlaceholder(placeholder, { exact: true })
        .fill(value);
      await this.modal
        .getByPlaceholder(placeholder, { exact: true })
        .press("Enter");
    }
  }

  async fillProject(v: ProjectFormValues) {
    await this.replace("My Awesome Project", v.title);
    await this.replace("my-awesome-project", v.slug);
    if (v.category)
      await this.modal.locator("select").first().selectOption(v.category);
    await this.replace("Brief project description…", v.description);
    await this.replace("Detailed project description…", v.longDescription);
    await this.replace("https://cdn.example.com/thumb.png", v.thumbnail);
    for (const image of v.images ?? []) {
      await this.modal.getByPlaceholder("Paste image URL…").fill(image);
      await this.modal
        .getByPlaceholder("Paste image URL…")
        .locator("xpath=following-sibling::button[1]")
        .click();
    }
    await this.addEach("React, TypeScript, …", v.techStack);
    await this.addEach("Key achievement or feature…", v.highlights);
    await this.replace("https://myproject.com", v.liveUrl);
    await this.replace("https://github.com/…", v.githubUrl);
    if (v.createdAt)
      await this.modal.locator('input[type="date"]').fill(v.createdAt);
    await this.setCheckbox("Featured", v.featured);
    await this.setCheckbox("Favorite", v.favorite);
    await this.setCheckbox("Hidden", v.hidden);
  }

  async fillBlog(v: BlogFormValues) {
    await this.replace("my-blog-post", v.id);
    await this.replace("Blog Post Title", v.title);
    await this.replace("https://medium.com/@you/article", v.url);
    if (v.platform) await this.modal.locator("select").selectOption(v.platform);
    if (v.date) await this.modal.locator('input[type="date"]').fill(v.date);
    await this.replace("A short description of the blog post…", v.description);
    await this.setCheckbox("Hidden", v.hidden);
  }

  get logoutButton(): Locator {
    return this.page.getByRole("button", { name: "Logout" });
  }

  async logout() {
    await this.logoutButton.click();
    await expect(this.page).toHaveURL(/\/admin\/login/);
  }

  /**
   * Deletes cards through the dashboard, so the app revalidates its caches
   * (deleting rows with SQL alone would leave cached pages showing them).
   */
  async deleteAllIfPresent(titles: string[]) {
    if (titles.length === 0) return;
    await this.goto();
    for (const title of titles) {
      if ((await this.card(title).count()) === 0) continue;
      await this.delete(title);
      await expect(this.card(title)).toHaveCount(0);
    }
  }

  async submit() {
    await this.modal.locator('button[type="submit"]').click();
  }

  async expectModalClosed() {
    await expect(this.modal).toBeHidden();
  }
}
