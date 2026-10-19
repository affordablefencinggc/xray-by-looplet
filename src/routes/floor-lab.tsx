import { createFileRoute } from "@tanstack/react-router";
import { ProjectFloorLab } from "@/studio/ProjectFloorLab";

export const Route = createFileRoute("/floor-lab")({ component: ProjectFloorLab });
