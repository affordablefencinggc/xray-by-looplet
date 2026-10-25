import { useLineworkStore } from "./lineworkSource.ts";
import { useStudio } from "./store";

/** One quiet line saying what snapping can lock onto on the open sheet. */
export function LineworkStatus() {
  const status = useLineworkStore(state => state.status);
  const source = useLineworkStore(state => state.source);
  const segments = useLineworkStore(state => state.segments);
  const truncated = useLineworkStore(state => state.truncated);
  const snapping = useStudio(state => state.snappingEnabled);
  if (status === "none") return null;
  let text: string;
  if (!snapping) text = "Snap is off. Points land where you click.";
  else if (status === "loading") text = "Reading the lines of this drawing so you can snap to them…";
  else if (status === "ready") {
    const where = source === "cad" ? "the CAD drawing" : "this PDF";
    text = `Snapping to ${segments.toLocaleString()} lines from ${where}.${truncated ? " The drawing is very large, so only part of it can be snapped to." : ""}`;
  } else if (status === "empty") text = "This sheet has no stroked vector lines to snap to (its walls may be drawn as filled shapes, or it may be a scan). Snapping uses your own points only.";
  else text = "The lines of this sheet could not be read. Snapping uses your own points only.";
  return <p className="linework-status text-muted" role="status" data-state={status}>{text}</p>;
}
