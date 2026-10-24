import "./modelCheck.css";
import { useEffect, useState } from "react";
import { useStudio } from "./store";
import { loadArchitect } from "./architect/persistence";
import { checkModel, type ModelIssue } from "./architect/modelCheck";

/** Checks > Review issues: problems in the authored design that the app accepts but that make it wrong or misleading (Q-04). */
export function ModelCheckPanel() {
  const projectId = useStudio(s => s.job.id);
  const [state, setState] = useState<{ issues: ModelIssue[]; walls: number; rooms: number } | "blocked" | "none">("none");
  useEffect(() => {
    const read = () => {
      try {
        const session = loadArchitect(projectId, localStorage);
        if (session.blocked) return setState("blocked");
        if (session.raw === null) return setState("none");
        setState({ issues: checkModel(session.value), walls: session.value.walls.length, rooms: session.value.roomTags.length });
      } catch { setState("blocked"); }
    };
    read();
    const timer = window.setInterval(read, 2000);
    return () => window.clearInterval(timer);
  }, [projectId]);
  return (
    <section className="model-check" aria-label="Design model check">
      <h2>Design model check</h2>
      {state === "none" && <p>No architectural design is saved for this project yet, so there is nothing to check. Open Design, then Architectural workspace, to draw one.</p>}
      {state === "blocked" && <p role="alert">The saved design could not be read, so it was not checked. It is preserved.</p>}
      {typeof state === "object" && <>
        <p>{state.issues.length ? `${state.issues.length} problem${state.issues.length === 1 ? "" : "s"} found in ${state.walls} walls and ${state.rooms} rooms.` : `No problems found in ${state.walls} walls and ${state.rooms} rooms.`} This checks wall and room geometry only; it does not check solids or building-code compliance.</p>
        {state.issues.length > 0 && <ul>{state.issues.map((issue, i) => <li key={issue.code + i} data-model-issue={issue.code}>{issue.message}</li>)}</ul>}
      </>}
    </section>
  );
}
