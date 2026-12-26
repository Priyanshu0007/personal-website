import { describe, it, expect } from "vitest";
import {
  categoryLabel,
  isMobileApp,
  isNativeIosApp,
  projectKind,
} from "@/utils/projects";
import { buildProject } from "@/tests/fixtures/projects";

const swift = buildProject({
  category: "other",
  techStack: ["Swift", "SwiftUI"],
});
const reactNative = buildProject({ category: "react-native" });
const web = buildProject({ category: "next-js" });
const other = buildProject({ category: "other", techStack: ["Rust"] });

describe("utils/projects", () => {
  it("recognises native iOS apps by their stack", () => {
    expect(isNativeIosApp(swift)).toBe(true);
    expect(isNativeIosApp(other)).toBe(false);
    expect(
      isNativeIosApp({ category: "react-native", techStack: ["SwiftUI"] })
    ).toBe(false);
  });

  it("counts React Native and native iOS apps as phone apps", () => {
    expect([swift, reactNative, web, other].map(isMobileApp)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  it("names the framework a project is filed under", () => {
    expect([swift, reactNative, web, other].map(categoryLabel)).toEqual([
      "Swift",
      "React Native",
      "Next.js",
      "Other",
    ]);
  });

  it("says what a project is in plain words", () => {
    expect([swift, reactNative, web, other].map(projectKind)).toEqual([
      "Mobile app",
      "Mobile app",
      "Web app",
      "Project",
    ]);
  });
});
