import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import StatusScreen from "@/components/ui/StatusScreen";

export default function NotFound() {
  return (
    <StatusScreen
      code="404"
      title="This page fell off the line"
      body="The link may be old, or the page has moved. Everything that still ships is a click away."
    >
      <Link
        href="/"
        scroll={false}
        aria-label="Return to the home page"
        className="btn btn-primary"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        Back to home
      </Link>
      <Link href="/projects" className="btn btn-ghost">
        See the projects
      </Link>
    </StatusScreen>
  );
}
