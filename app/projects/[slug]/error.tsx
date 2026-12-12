"use client";

import ErrorScreen from "@/components/ui/ErrorScreen";

export default function ProjectDetailError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorScreen
      error={error}
      reset={reset}
      pagePath="/projects/[slug]"
      logLabel="Project detail error:"
      id="project-error"
      title="Something went wrong"
      body="Unable to load this project. Please try again."
      escape={{ href: "/projects", label: "Back to projects" }}
    />
  );
}
