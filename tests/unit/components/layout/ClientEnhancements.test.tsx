import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import ClientEnhancements from "@/components/layout/ClientEnhancements";

vi.mock("@/components/ui/ScrollPreserver", () => ({
  default: () => <div data-testid="scroll-preserver" />,
}));

const register = vi.fn();
const unregister = vi.fn();
const getRegistrations = vi.fn();

beforeEach(() => {
  register.mockResolvedValue({ scope: "http://localhost/" });
  getRegistrations.mockResolvedValue([{ unregister }]);
  Object.defineProperty(navigator, "serviceWorker", {
    value: { register, getRegistrations },
    configurable: true,
  });
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("<ClientEnhancements />", () => {
  it("mounts the scroll preserver", () => {
    render(<ClientEnhancements />);
    expect(screen.getByTestId("scroll-preserver")).toBeInTheDocument();
  });

  it("does not register the service worker outside production", () => {
    render(<ClientEnhancements />);
    expect(register).not.toHaveBeenCalled();
  });

  it("unregisters a leftover production worker in development", async () => {
    render(<ClientEnhancements />);
    await waitFor(() => expect(unregister).toHaveBeenCalled());
  });

  describe("in production", () => {
    beforeEach(() => {
      vi.stubEnv("NODE_ENV", "production");
    });

    it("registers /sw.js", async () => {
      render(<ClientEnhancements />);
      expect(register).toHaveBeenCalledWith("/sw.js");
      expect(getRegistrations).not.toHaveBeenCalled();
      await waitFor(() =>
        expect(console.log).toHaveBeenCalledWith(
          "Service Worker registered:",
          "http://localhost/"
        )
      );
    });

    it("logs (but does not throw) when registration fails", async () => {
      register.mockRejectedValueOnce(new Error("insecure origin"));
      render(<ClientEnhancements />);
      await waitFor(() =>
        expect(console.error).toHaveBeenCalledWith(
          "Service Worker registration failed:",
          expect.any(Error)
        )
      );
    });

    it("skips registration in browsers without service workers", () => {
      Reflect.deleteProperty(navigator, "serviceWorker");
      expect(() => render(<ClientEnhancements />)).not.toThrow();
      expect(register).not.toHaveBeenCalled();
    });
  });
});
