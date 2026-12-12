"use client";

import dynamic from "next/dynamic";

function ResumeViewerSkeleton() {
  return (
    <div
      role="status"
      className="flex h-full w-full flex-col items-center justify-center gap-4 p-8"
    >
      <span className="border-primary h-7 w-7 animate-spin rounded-full border-2 border-t-transparent" />
      <p className="!text-text-muted font-mono text-xs tracking-[0.08em] uppercase">
        Loading the viewer…
      </p>
    </div>
  );
}

const ResumeViewer = dynamic(() => import("./ResumeViewer"), {
  ssr: false,
  loading: () => <ResumeViewerSkeleton />,
});

export default function ResumeViewerWrapper({
  resumeUrl,
}: {
  resumeUrl: string;
}) {
  return <ResumeViewer resumeUrl={resumeUrl} />;
}
