import { createFileRoute } from "@tanstack/react-router";
import { Studio } from "@/studio/Studio";
import { WorkspaceStartup } from "@/studio/WorkspaceStartup";
import { CadSheetProvider } from "@/studio/CadSheetProvider";
import { LineworkProvider } from "@/studio/LineworkProvider";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <WorkspaceStartup><CadSheetProvider><LineworkProvider /><Studio /></CadSheetProvider></WorkspaceStartup>;
}
