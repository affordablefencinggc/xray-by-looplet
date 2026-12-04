import { useMemo, type ComponentProps } from "react";
import { useStudio } from "../../store";
import { industryProjectRecordsFrom } from "../projectRecords.ts";
import { BarDrawingComparisonPanel } from "./BarDrawingComparisonPanel.tsx";

/** Resolve the active project's drawing lineage when the bar comparison is open. */
export function StructuralBarDrawingHost(props: ComponentProps<typeof BarDrawingComparisonPanel>) {
  const register = useStudio(state => state.job.id === props.projectId ? state.job.sourceDrawingRegister : undefined);
  const documents = useStudio(state => state.job.id === props.projectId ? state.job.documents : undefined);
  const records = useMemo(() => {
    if (props.projectRecords) return props.projectRecords;
    if (register && documents) return industryProjectRecordsFrom({ sourceDrawingRegister: register, documents });
    return undefined;
  }, [props.projectRecords, register, documents]);
  return <BarDrawingComparisonPanel {...props} projectRecords={records} />;
}
