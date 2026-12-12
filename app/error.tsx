"use client";

import ErrorScreen from "@/components/ui/ErrorScreen";

export default function Error({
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
      pagePath="global"
      title="Something went wrong"
      body="Something on this page broke while loading. Trying again usually fixes it; if it doesn't, head back home."
      escape={{ href: "/", label: "Go home" }}
    />
  );
}
