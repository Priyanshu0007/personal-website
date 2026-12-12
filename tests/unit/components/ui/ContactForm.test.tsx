/**
 * Unit tests for <ContactForm />. The server action is mocked, so these cover
 * only the UI: fields, pending state, result banners and analytics.
 * The form + real action + validation flow is in
 * tests/integration/flows/contact-form.test.tsx.
 */
import { describe, it, expect, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import ContactForm from "@/components/ui/ContactForm";
import { AnalyticsEvents } from "@/lib/analytics";
import { trackUserAction } from "@/tests/mocks/analytics";
import { renderWithUser } from "@/tests/helpers/render";

type State = { success: boolean; error: string | null };

const actionMock = vi.hoisted(() => ({
  sendContactEmail: vi.fn(
    async (_prev: State, _formData: FormData): Promise<State> => ({
      success: true,
      error: null,
    })
  ),
}));

vi.mock("@/actions/contact", () => actionMock);
vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));

async function fillAndSubmit(user: ReturnType<typeof renderWithUser>["user"]) {
  await user.type(screen.getByLabelText("Name"), "Ada Lovelace");
  await user.type(screen.getByLabelText("Email"), "ada@example.com");
  await user.type(
    screen.getByLabelText("Message"),
    "Hello there, nice portfolio!"
  );
  await user.click(screen.getByRole("button", { name: /Send Message/ }));
}

describe("<ContactForm />", () => {
  describe("fields", () => {
    it("renders labelled, required name/email/message fields", () => {
      renderWithUser(<ContactForm />);

      const name = screen.getByLabelText("Name");
      const email = screen.getByLabelText("Email");
      const message = screen.getByLabelText("Message");

      expect(name).toHaveAttribute("name", "name");
      expect(name).toHaveAttribute("autocomplete", "name");
      expect(email).toHaveAttribute("type", "email");
      expect(email).toHaveAttribute("autocomplete", "email");
      expect(message.tagName).toBe("TEXTAREA");
      for (const field of [name, email, message]) {
        expect(field).toBeRequired();
      }
    });

    it("keeps the stable ids the E2E suite relies on", () => {
      renderWithUser(<ContactForm />);
      expect(document.getElementById("contact-name")).toBeInTheDocument();
      expect(
        document.getElementById("contact-email-input")
      ).toBeInTheDocument();
      expect(document.getElementById("contact-message")).toBeInTheDocument();
      expect(document.getElementById("contact-submit")).toBeInTheDocument();
    });

    it("shows no banner before the first submission", () => {
      renderWithUser(<ContactForm />);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  describe("submission", () => {
    it("passes the form data to the server action", async () => {
      const { user } = renderWithUser(<ContactForm />);
      await fillAndSubmit(user);

      await waitFor(() =>
        expect(actionMock.sendContactEmail).toHaveBeenCalledTimes(1)
      );
      const [prevState, formData] =
        actionMock.sendContactEmail.mock.calls[0] ?? [];
      expect(prevState).toEqual({ success: false, error: null });
      expect(formData?.get("name")).toBe("Ada Lovelace");
      expect(formData?.get("email")).toBe("ada@example.com");
      expect(formData?.get("message")).toBe("Hello there, nice portfolio!");
    });

    it("shows a pending state and disables the button while sending", async () => {
      let resolve: (state: State) => void = () => {};
      actionMock.sendContactEmail.mockImplementationOnce(
        () => new Promise<State>((r) => (resolve = r))
      );
      const { user } = renderWithUser(<ContactForm />);
      await fillAndSubmit(user);

      const button = await screen.findByRole("button", { name: /Sending/ });
      expect(button).toBeDisabled();

      resolve({ success: true, error: null });
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: /Send Message/ })
        ).toBeEnabled()
      );
    });

    it("shows a success banner and tracks CONTACT_FORM_SUBMIT", async () => {
      const { user } = renderWithUser(<ContactForm />);
      await fillAndSubmit(user);

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(
        "Success! Your message has been sent successfully."
      );
      expect(trackUserAction).toHaveBeenCalledWith(
        AnalyticsEvents.CONTACT_FORM_SUBMIT
      );
    });

    it("resets the form fields after a submission", async () => {
      const { user } = renderWithUser(<ContactForm />);
      await fillAndSubmit(user);
      await screen.findByRole("alert");

      expect(screen.getByLabelText("Name")).toHaveValue("");
      expect(screen.getByLabelText("Message")).toHaveValue("");
    });

    it("shows the error message and tracks CONTACT_FORM_ERROR", async () => {
      actionMock.sendContactEmail.mockResolvedValueOnce({
        success: false,
        error: "Too many requests",
      });
      const { user } = renderWithUser(<ContactForm />);
      await fillAndSubmit(user);

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent("Error! Too many requests");
      expect(trackUserAction).toHaveBeenCalledWith(
        AnalyticsEvents.CONTACT_FORM_ERROR,
        {
          error_message: "Too many requests",
        }
      );
      expect(trackUserAction).not.toHaveBeenCalledWith(
        AnalyticsEvents.CONTACT_FORM_SUBMIT
      );
    });

    it("does not call the action when required fields are empty", async () => {
      const { user } = renderWithUser(<ContactForm />);
      await user.click(screen.getByRole("button", { name: /Send Message/ }));
      expect(actionMock.sendContactEmail).not.toHaveBeenCalled();
    });

    it("does not call the action when the email is malformed", async () => {
      const { user } = renderWithUser(<ContactForm />);
      await user.type(screen.getByLabelText("Name"), "Ada");
      await user.type(screen.getByLabelText("Email"), "not-an-email");
      await user.type(
        screen.getByLabelText("Message"),
        "Hello there, nice portfolio!"
      );
      await user.click(screen.getByRole("button", { name: /Send Message/ }));

      expect(screen.getByLabelText("Email")).toBeInvalid();
      expect(actionMock.sendContactEmail).not.toHaveBeenCalled();
    });

    it("never tracks analytics before anything is submitted", () => {
      renderWithUser(<ContactForm />);
      expect(trackUserAction).not.toHaveBeenCalled();
    });
  });
});
