import "./modelCheck.css";
import { useEffect, useRef, useState } from "react";
import { useStudio } from "./store";
import { architectKey, loadArchitect } from "./architect/persistence";
import { checkModel, explainRefusedDesign, type ModelIssue, type RefusalFinding } from "./architect/modelCheck";
import type { ArchitectProject } from "./architect/model";
import { InformationRequirementsPanel } from "./InformationRequirementsPanel";

type State =
  | { kind: "none" }
  | { kind: "blocked"; findings: RefusalFinding[]; error: string | null }
  | { kind: "checked"; issues: ModelIssue[]; walls: number; rooms: number; slabs: number; roofs: number; design: ArchitectProject };

/**
 * Checks > Review issues: problems in the authored design that the app accepts but that make it wrong or misleading (Q-04), and, when the saved
 * design was refused by the loader, every problem found in its stored text, named by element. The design is re-read every two seconds, but the
 * check only runs again when the stored text has changed.
 */
export function ModelCheckPanel() {
  const projectId = useStudio(s => s.job.id);
  const [state, setState] = useState<State>({ kind: "none" });
  const [jurisdiction, setJurisdiction] = useState<"AU" | "NZ">("AU");
  const last = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    last.current = undefined;
    const read = () => {
      try {
        const stored = localStorage.getItem(architectKey(projectId));
        if (stored === last.current) return;
        last.current = stored;
        const session = loadArchitect(projectId, localStorage);
        if (session.blocked) return setState({ kind: "blocked", findings: explainRefusedDesign(session.raw), error: session.error });
        if (session.raw === null) return setState({ kind: "none" });
        const d = session.value;
        setState({ kind: "checked", issues: checkModel(d), walls: d.walls.length, rooms: d.roomTags.length, slabs: d.slabs.length, roofs: d.roofs.length, design: d });
      } catch { setState({ kind: "blocked", findings: [], error: null }); }
    };
    read();
    const timer = window.setInterval(read, 2000);
    return () => window.clearInterval(timer);
  }, [projectId]);
  return (
    <section className="model-check" aria-label="Design model check">
      <h2>Design model check</h2>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 12px", marginBottom: "8px" }}>
        <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px" }}>
          Jurisdiction reference
          <select
            aria-label="Design check jurisdiction reference"
            value={jurisdiction}
            onChange={(e) => setJurisdiction(e.target.value === "NZ" ? "NZ" : "AU")}
            style={{ minHeight: "36px" }}
          >
            <option value="AU">Australia (NCC 2022 / AS)</option>
            <option value="NZ">New Zealand (NZBC / NZS)</option>
          </select>
        </label>
        <p style={{ margin: 0, fontSize: "12px", color: "var(--color-muted, #6b6256)" }} data-model-check-jurisdiction-aid={jurisdiction}>
          {jurisdiction === "AU"
            ? "Reference aid only (Australia) — does not verify building-code compliance or statutory approval: NCC 2022 Vol 1 & Vol 2 (Amendment 1 May 2025 & Amendment 2, Australia), AS 1428.1:2021 (Australia), AS ISO 19650.1/.2:2019 (Australia); Local Council / Registered Building Surveyor / Private Certifier."
            : "Reference aid only (New Zealand) — does not verify building-code compliance or statutory consent: NZBC Clauses D1, E2/AS1 (4th Edition July 2025), G4, G7 & H1 (New Zealand), NZS 4121:2001 (New Zealand), NZS 4223 (New Zealand); Territorial Authority / BCA Building Consent & LBP Design AoP."}
        </p>
      </div>
      {state.kind === "none" && <p>No architectural design is saved for this project yet, so there is nothing to check. Open Design, then Architectural workspace, to draw one.</p>}
      {state.kind === "blocked" && <>
        <p role="alert">The saved design could not be read, so it was not checked. It is preserved.{state.findings.length ? ` ${state.findings.length} problem${state.findings.length === 1 ? "" : "s"} found in the stored design (the loader itself stops at the first):` : ""}</p>
        {state.findings.length > 0 && <ul>{state.findings.map((f, i) => <li key={f.code + i} data-model-refusal={f.code}>{f.message}</li>)}</ul>}
        {state.findings.length === 0 && state.error && <p>{state.error}</p>}
      </>}
      {state.kind === "checked" && <>
        <p>{state.issues.length ? `${state.issues.length} problem${state.issues.length === 1 ? "" : "s"} found in ${state.walls} walls and ${state.rooms} rooms.` : `No problems found in ${state.walls} walls and ${state.rooms} rooms.`} Also checked: {state.slabs} slab{state.slabs === 1 ? "" : "s"} and {state.roofs} roof{state.roofs === 1 ? "" : "s"}. This checks wall, room, slab and roof geometry in the saved design only; it does not check imported models, solids or building-code compliance.</p>
        {state.issues.length > 0 && <ul>{state.issues.map((issue, i) => <li key={issue.code + i} data-model-issue={issue.code}>{issue.message}</li>)}</ul>}
        {/* Q-05: the information requirements of the rule set chosen for this project, checked against the same saved design. */}
        <InformationRequirementsPanel projectId={projectId} design={state.design} />
      </>}
    </section>
  );
}
