"use client";

import { useState } from "react";
import { Download, Link2, Check } from "lucide-react";

interface ResumeActionsProps {
  resumeUrl: string;
}

export default function ResumeActions({ resumeUrl }: ResumeActionsProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyLink = async () => {
    if (!resumeUrl) return;
    try {
      await navigator.clipboard.writeText(resumeUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy!", err);
    }
  };

  const handleDownload = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!resumeUrl) return;

    // For cross-origin URLs, the `download` attribute is often ignored by browsers.
    // To force a direct download, we fetch the file as a blob and create a local URL.
    e.preventDefault();
    try {
      const response = await fetch(resumeUrl);
      if (!response.ok) throw new Error("Network response was not ok");
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = "Priyanshu_Gupta_Resume.pdf";
      document.body.appendChild(a);
      a.click();

      document.body.removeChild(a);
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error(
        "Failed to download via fetch, falling back to new tab",
        err
      );
      window.open(resumeUrl, "_blank");
    }
  };

  if (!resumeUrl) return null;

  return (
    <>
      <a href={resumeUrl} onClick={handleDownload} className="btn btn-primary">
        <Download aria-hidden="true" className="h-4 w-4" />
        Download resume
      </a>
      <button
        type="button"
        onClick={handleCopyLink}
        className="btn btn-ghost"
        aria-live="polite"
      >
        {copied ? (
          <>
            <Check aria-hidden="true" className="text-accent-green h-4 w-4" />
            Copied
          </>
        ) : (
          <>
            <Link2 aria-hidden="true" className="h-4 w-4" />
            Copy link
          </>
        )}
      </button>
    </>
  );
}
