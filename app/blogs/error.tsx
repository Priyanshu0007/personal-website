"use client";

import ErrorScreen from "@/components/ui/ErrorScreen";

export default function BlogsError({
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
      pagePath="/blogs"
      logLabel="Blogs page error:"
      title="Failed to load articles"
      body="The list of articles didn't load just now. Please try again."
      escape={{ href: "/", label: "Go home" }}
    />
  );
}
