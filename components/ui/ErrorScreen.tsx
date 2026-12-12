"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import StatusScreen from "@/components/ui/StatusScreen";
import { trackUserAction, AnalyticsEvents } from "@/lib/analytics";

interface ErrorScreenProps {
  error: Error & { digest?: string };
  reset: () => void;
  /** Reported to analytics; "global" for the root boundary. */
  pagePath: string;
  /** Prefix for the console log; omitted for the root boundary. */
  logLabel?: string;
  id?: string;
  title: string;
  body: string;
  escape: { href: string; label: string };
}

/**
 * What every error boundary renders: a retry and a way out, on the same
 * panel as the 404. The error is logged and reported once; its message is
 * never shown to the visitor.
 */
export default function ErrorScreen({
  error,
  reset,
  pagePath,
  logLabel,
  id,
  title,
  body,
  escape,
}: ErrorScreenProps) {
  useEffect(() => {
    if (logLabel) console.error(logLabel, error);
    else console.error(error);
    trackUserAction(AnalyticsEvents.ERROR_OCCURRED, {
      error_message: error.message,
      error_digest: error.digest || "none",
      page_path: pagePath,
      error_type: "page_error",
    });
  }, [error, logLabel, pagePath]);

  return (
    <StatusScreen id={id} code="Error" title={title} body={body}>
      <button type="button" onClick={() => reset()} className="btn btn-primary">
        <RotateCcw aria-hidden="true" className="h-4 w-4" />
        Try again
      </button>
      <Link href={escape.href} className="btn btn-ghost">
        {escape.label}
      </Link>
    </StatusScreen>
  );
}
