import { describe, it, expect, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { SHORT_LANDSCAPE, useMediaQuery } from "@/lib/hooks/useMediaQuery";

describe("useMediaQuery", () => {
  it("follows the query and stops listening on unmount", () => {
    let matches = false;
    const listeners = new Set<() => void>();
    const matchMedia = vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          get matches() {
            return matches;
          },
          media: query,
          addEventListener: (_: string, fn: () => void) => listeners.add(fn),
          removeEventListener: (_: string, fn: () => void) =>
            listeners.delete(fn),
        }) as unknown as MediaQueryList
    );

    const { result, unmount } = renderHook(() =>
      useMediaQuery(SHORT_LANDSCAPE)
    );
    expect(matchMedia).toHaveBeenCalledWith(SHORT_LANDSCAPE);
    expect(result.current).toBe(false);

    matches = true;
    act(() => listeners.forEach((fn) => fn()));
    expect(result.current).toBe(true);

    unmount();
    expect(listeners.size).toBe(0);
  });

  it("is false on the server, whatever the browser will say", () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({
      matches: true,
    } as MediaQueryList);
    const Probe = () => <p>{String(useMediaQuery("(min-width: 1px)"))}</p>;
    expect(renderToString(<Probe />)).toBe("<p>false</p>");
  });
});
