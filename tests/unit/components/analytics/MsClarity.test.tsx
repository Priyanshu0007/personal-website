import { describe, it, expect, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";
import MsClarity from "@/components/MsClarity";

const env = vi.hoisted(() => ({ envConfig: { clarityProjectId: "" } }));
vi.mock("@/utils/envConfig", () => env);

vi.mock("next/script", () => ({
  default: ({
    id,
    strategy,
    dangerouslySetInnerHTML,
  }: {
    id: string;
    strategy: string;
    dangerouslySetInnerHTML: { __html: string };
  }) => (
    <script
      data-testid="next-script"
      id={id}
      data-strategy={strategy}
      dangerouslySetInnerHTML={dangerouslySetInnerHTML}
    />
  ),
}));

const script = () =>
  document.querySelector<HTMLScriptElement>("[data-testid='next-script']");

beforeEach(() => {
  env.envConfig.clarityProjectId = "";
});

describe("<MsClarity />", () => {
  it("renders nothing when no Clarity project id is configured", () => {
    const { container } = render(<MsClarity />);
    expect(container).toBeEmptyDOMElement();
  });

  it("injects the Clarity loader after the page is interactive", () => {
    env.envConfig.clarityProjectId = "abc123xyz";
    render(<MsClarity />);

    expect(script()).toHaveAttribute("id", "ms-clarity");
    expect(script()).toHaveAttribute("data-strategy", "afterInteractive");
  });

  it("loads the tag for the configured project id", () => {
    env.envConfig.clarityProjectId = "abc123xyz";
    render(<MsClarity />);

    const source = script()?.innerHTML ?? "";
    expect(source).toContain("https://www.clarity.ms/tag/");
    expect(source).toContain('"clarity", "script", "abc123xyz"');
  });
});
