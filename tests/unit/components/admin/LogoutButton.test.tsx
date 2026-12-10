import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import LogoutButton from "@/components/admin/LogoutButton";
import { renderWithUser } from "@/tests/helpers/render";

const nextAuth = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock("next-auth/react", () => nextAuth);

describe("<LogoutButton />", () => {
  it("renders a Logout button", () => {
    renderWithUser(<LogoutButton />);
    expect(screen.getByRole("button", { name: "Logout" })).toBeInTheDocument();
  });

  it("signs out and returns to the admin login page", async () => {
    const { user } = renderWithUser(<LogoutButton />);
    await user.click(screen.getByRole("button", { name: "Logout" }));
    expect(nextAuth.signOut).toHaveBeenCalledWith({
      callbackUrl: "/admin/login",
    });
  });
});
