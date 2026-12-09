import "./modelCheck.css";
import { useEffect, useRef, useState } from "react";
import { useStudio } from "./store";
import { architectKey, loadArchitect } from "./architect/persistence";
import { checkModel, explainRefusedDesign, type ModelIssue, type RefusalFinding } from "./architect/modelCheck";
import type { ArchitectProject } from "./architect/model";
import { InformationRequirementsPanel } from "./InformationRequirementsPanel";
import {
  isAuStateOrNz,
  NCC_JURISDICTION_OPTIONS,
  normalizeReferenceDateIso,
  readProjectNccSelection,
  resolveNccEdition,
  writeProjectNccSelection,
  type AuStateOrNz,
} from "./engineering/nccByState";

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
  const [jurisdiction, setJurisdiction] = useState<AuStateOrNz>(() => readProjectNccSelection(projectId).jurisdiction);
  const [referenceDateIso, setReferenceDateIso] = useState<string>(() => readProjectNccSelection(projectId).referenceDateIso);
  const last = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const saved = readProjectNccSelection(projectId);
    setJurisdiction(saved.jurisdiction);
    setReferenceDateIso(saved.referenceDateIso);
  }, [projectId]);
  const ncc = resolveNccEdition(jurisdiction, referenceDateIso);
  const handleJurisdictionChange = (next: AuStateOrNz) => {
    setJurisdiction(next);
    writeProjectNccSelection(projectId, { jurisdiction: next, referenceDateIso });
  };
  const handleDateChange = (nextDate: string) => {
    const normalized = normalizeReferenceDateIso(nextDate);
    setReferenceDateIso(normalized);
    writeProjectNccSelection(projectId, { jurisdiction, referenceDateIso: normalized });
  };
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
        setState({ kind: "checked", issues: checkModel(d, { includeAdvisories: true }), walls: d.walls.length, rooms: d.roomTags.length, slabs: d.slabs.length, roofs: d.roofs.length, design: d });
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
          State / jurisdiction
          <select
            aria-label="Design check jurisdiction reference"
            value={jurisdiction}
            onChange={(e) => {
              if (isAuStateOrNz(e.target.value)) handleJurisdictionChange(e.target.value);
            }}
            style={{ minHeight: "36px" }}
          >
            {NCC_JURISDICTION_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>{opt.label}</option>
            ))}
          </select>
        </label>
        <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px" }}>
          Project / approval date
          <input
            type="date"
            aria-label="Design check code reference date"
            value={referenceDateIso}
            onChange={(e) => handleDateChange(e.target.value)}
            style={{ minHeight: "36px" }}
          />
        </label>
        <span style={{ fontSize: "12px", fontWeight: 600 }} data-model-check-ncc-edition={ncc.codeLabel}>
          {ncc.codeLabel}
        </span>
        <p style={{ margin: 0, fontSize: "12px", color: "var(--color-muted, #6b6256)", flexBasis: "100%" }} data-model-check-jurisdiction-aid={jurisdiction}>
          {ncc.referenceAidSummary} {ncc.sourceNote}
        </p>
      </div>
      {state.kind === "none" && <p>No architectural design is saved for this project yet, so there is nothing to check. Open Design, then Architectural workspace, to draw one.</p>}
      {state.kind === "blocked" && <>
        <p role="alert">The saved design could not be read, so it was not checked. It is preserved.{state.findings.length ? ` ${state.findings.length} problem${state.findings.length === 1 ? "" : "s"} found in the stored design (the loader itself stops at the first):` : ""}</p>
        {state.findings.length > 0 && <ul>{state.findings.map((f, i) => <li key={f.code + i} data-model-refusal={f.code}>{f.message}</li>)}</ul>}
        {state.findings.length === 0 && state.error && <p>{state.error}</p>}
      </>}
      {state.kind === "checked" && <>
        <p>{state.issues.length ? `${state.issues.length} problem${state.issues.length === 1 ? "" : "s"} found in ${state.walls} walls and ${state.rooms} rooms.` : `No problems found in ${state.walls} walls and ${state.rooms} rooms.`} Also checked: {state.slabs} slab{state.slabs === 1 ? "" : "s"} and {state.roofs} roof{state.roofs === 1 ? "" : "s"}. This checks wall, room, slab, roof and opening geometry in the saved design only; it does not check imported models, solids or verify building-code compliance.</p>
        {state.issues.length > 0 && <ul>{state.issues.map((issue, i) => <li key={issue.code + i} data-model-issue={issue.code}>{issue.message}</li>)}</ul>}
        {/* Q-05: the information requirements of the rule set chosen for this project, checked against the same saved design. */}
        <InformationRequirementsPanel projectId={projectId} design={state.design} />
      </>}
    </section>
  );
}
