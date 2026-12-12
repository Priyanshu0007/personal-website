"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

export default function BackButton() {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => router.back()}
      className="btn btn-ghost btn-sm group"
      id="project-back"
      aria-label="Go back"
    >
      <ArrowLeft
        aria-hidden="true"
        className="h-4 w-4 transition-transform duration-300 group-hover:-translate-x-0.5"
      />
      Back
    </button>
  );
}
