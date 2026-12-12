"use client";

import ErrorScreen from "@/components/ui/ErrorScreen";

export default function ProjectsError({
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
      pagePath="/projects"
      logLabel="Projects page error:"
      id="projects-error"
      title="Failed to load projects"
      body="Unable to fetch projects at the moment. Please try again."
      escape={{ href: "/", label: "Go home" }}
    />
  );
}
