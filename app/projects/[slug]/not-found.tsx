import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import StatusScreen from "@/components/ui/StatusScreen";

export default function ProjectNotFound() {
  return (
    <StatusScreen
      id="project-not-found"
      code="404"
      title="Project Not Found"
      body="The project you're looking for doesn't exist or has been removed."
    >
      <Link href="/projects" className="btn btn-primary" id="not-found-back">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        Browse all projects
      </Link>
    </StatusScreen>
  );
}
