/**
 * Integration: a visitor fills in the contact form. The real <ContactForm />
 * runs the real `sendContactEmail` Server Action and the real Zod schema.
 * Only the Resend SDK (the network boundary) is mocked.
 */
import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import ContactForm from "@/components/ui/ContactForm";
import { AnalyticsEvents } from "@/lib/analytics";
import { trackUserAction } from "@/tests/mocks/analytics";
import { resendSend } from "@/tests/mocks/resend";
import { renderWithUser } from "@/tests/helpers/render";

vi.mock("resend", () => import("@/tests/mocks/resend"));
vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));

async function submit(
  user: ReturnType<typeof renderWithUser>["user"],
  values: { name: string; email: string; message: string }
) {
  for (const [label, value] of [
    ["Name", values.name],
    ["Email", values.email],
    ["Message", values.message],
  ] as const) {
    const field = screen.getByLabelText(label);
    await user.clear(field);
    await user.type(field, value);
  }
  await user.click(screen.getByRole("button", { name: /Send Message/ }));
}

describe("Contact form flow", () => {
  it("delivers a valid message to the site owner and confirms it", async () => {
    const { user } = renderWithUser(<ContactForm />);

    await submit(user, {
      name: "Linus",
      email: "linus@example.com",
      message: "Great portfolio, want to chat about a role?",
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(/Success!/);
    expect(resendSend).toHaveBeenCalledWith({
      from: "noreply@test.dev",
      to: "owner@test.dev",
      subject: "New Contact Form Submission from Linus",
      text: "Name: Linus\nEmail: linus@example.com\n\nMessage:\nGreat portfolio, want to chat about a role?",
      replyTo: "linus@example.com",
    });
    expect(trackUserAction).toHaveBeenCalledWith(
      AnalyticsEvents.CONTACT_FORM_SUBMIT
    );
  });

  it("rejects a too-short message on the server even if the browser allowed it", async () => {
    const { user } = renderWithUser(<ContactForm />);

    await submit(user, {
      name: "Linus",
      email: "linus@example.com",
      message: "Hi!",
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Error! Message must be at least 10 characters."
    );
    expect(resendSend).not.toHaveBeenCalled();
    expect(trackUserAction).toHaveBeenCalledWith(
      AnalyticsEvents.CONTACT_FORM_ERROR,
      {
        error_message: "Message must be at least 10 characters.",
      }
    );
  });

  it("rejects a one-letter name on the server", async () => {
    const { user } = renderWithUser(<ContactForm />);
    await submit(user, {
      name: "L",
      email: "l@example.com",
      message: "A long enough message.",
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Name must be at least 2 characters."
    );
  });

  it("shows the provider's error when the email cannot be sent", async () => {
    resendSend.mockResolvedValueOnce({
      data: null,
      error: { name: "validation_error", message: "Domain not verified" },
    });
    const { user } = renderWithUser(<ContactForm />);

    await submit(user, {
      name: "Linus",
      email: "linus@example.com",
      message: "Hello, is this working?",
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Error! Domain not verified"
    );
  });

  it("recovers: an error followed by a successful retry shows success", async () => {
    resendSend.mockRejectedValueOnce(new Error("Network unreachable"));
    const { user } = renderWithUser(<ContactForm />);

    await submit(user, {
      name: "Linus",
      email: "linus@example.com",
      message: "First attempt here.",
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Network unreachable"
    );

    await submit(user, {
      name: "Linus",
      email: "linus@example.com",
      message: "Second attempt here.",
    });

    expect(await screen.findByText(/Success!/)).toBeInTheDocument();
    expect(screen.queryByText(/Network unreachable/)).not.toBeInTheDocument();
    expect(resendSend).toHaveBeenCalledTimes(2);
    expect(resendSend).toHaveBeenLastCalledWith(
      expect.objectContaining({
        text: expect.stringContaining("Second attempt here."),
      })
    );
  });
});
