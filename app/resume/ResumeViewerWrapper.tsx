"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { FileText } from "lucide-react";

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

interface ResumeViewerWrapperProps {
  resumeUrl: string;
  /** The first page as a picture (`lib/resumePreview`); null for none. */
  previewSrc: string | null;
}

/**
 * The resume on its sheet. It starts as a picture, which shows at once; the
 * PDF viewer has to download its engine first, so it only opens on request,
 * or when there is no picture to show.
 */
export default function ResumeViewerWrapper({
  resumeUrl,
  previewSrc,
}: ResumeViewerWrapperProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [viewer, setViewer] = useState(!previewSrc);

  const openViewer = () => {
    setViewer(true);
    // The button goes away: keep the keyboard at the resume.
    sheetRef.current?.focus({ preventScroll: true });
  };

  return (
    <>
      <div
        ref={sheetRef}
        tabIndex={-1}
        className="resume-sheet bg-surface relative aspect-[1/1.414] w-full max-w-[860px] overflow-hidden rounded-[14px] shadow-[0_40px_80px_-40px_rgba(10,11,31,0.55)] outline-none"
      >
        {viewer || !previewSrc ? (
          <ResumeViewer resumeUrl={resumeUrl} />
        ) : (
          <Image
            src={previewSrc}
            alt="First page of Priyanshu Gupta's resume"
            fill
            preload
            sizes="(min-width: 920px) 860px, 100vw"
            className="object-contain object-top"
            onError={() => setViewer(true)}
          />
        )}
      </div>
      {!viewer && (
        <button
          type="button"
          onClick={openViewer}
          className="btn btn-ghost btn-sm mt-6"
        >
          Open in the PDF viewer
          <FileText aria-hidden="true" className="btn-icon" />
        </button>
      )}
    </>
  );
}
