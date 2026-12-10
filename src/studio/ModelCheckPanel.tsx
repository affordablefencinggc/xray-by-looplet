import "./modelCheck.css";
import { useEffect, useRef, useState } from "react";
import { useStudio } from "./store";
import { loadArchitectSyncPreferred, subscribeCachedArchitect } from "./architect/architectIdb";
import { checkModel, explainRefusedDesign, type ModelIssue, type RefusalFinding } from "./architect/modelCheck";
import type { ArchitectProject } from "./architect/model";
import { InformationRequirementsPanel } from "./InformationRequirementsPanel";
import { auditPdfTitleBlocks, detectJurisdictionFromTexts, type DrawingSetAuditResult } from "./drawingTitleBlockAudit";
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
export function ModelCheckPanel({
  onTitleBlockIssuesCount,
}: {
  onTitleBlockIssuesCount?: (count: number) => void;
} = {}) {
  const projectId = useStudio(s => s.job.id);
  const projectName = useStudio(s => s.job.name);
  const activePlanBinary = useStudio(s => s.activePlanBinary);
  const documents = useStudio(s => s.job.documents);
  const activeDocumentId = useStudio(s => s.job.activeDocumentId);
  const [state, setState] = useState<State>({ kind: "none" });
  const [jurisdiction, setJurisdiction] = useState<AuStateOrNz>(() => readProjectNccSelection(projectId).jurisdiction);
  const [referenceDateIso, setReferenceDateIso] = useState<string>(() => readProjectNccSelection(projectId).referenceDateIso);
  const [drawingAudit, setDrawingAudit] = useState<DrawingSetAuditResult | null>(null);
  const [dismissedStateProposal, setDismissedStateProposal] = useState<string | null>(null);
  const last = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const saved = readProjectNccSelection(projectId);
    setJurisdiction(saved.jurisdiction);
    setReferenceDateIso(saved.referenceDateIso);
    setDismissedStateProposal(null);
  }, [projectId]);

  useEffect(() => {
    onTitleBlockIssuesCount?.(drawingAudit?.contradictions.length ?? 0);
  }, [drawingAudit, onTitleBlockIssuesCount]);

  // #181 & #182: Audit every sheet of the active PDF for title-block area contradictions and state/jurisdiction
  useEffect(() => {
    let cancelled = false;
    const activeDoc = documents.find((d) => d.id === activeDocumentId);
    const extraTexts = [projectName, activeDoc?.name ?? ""];
    if (activePlanBinary?.bytes && activePlanBinary.kind === "pdf") {
      void auditPdfTitleBlocks(activePlanBinary.bytes, activePlanBinary.sha256, extraTexts)
        .then((res) => {
          if (!cancelled) setDrawingAudit(res);
        })
        .catch(() => {
          if (!cancelled) setDrawingAudit(null);
        });
    } else {
      const detected = detectJurisdictionFromTexts(extraTexts);
      setDrawingAudit(
        detected
          ? { pageCount: 0, areas: [], contradictions: [], proposedJurisdiction: detected }
          : null,
      );
    }
    return () => {
      cancelled = true;
    };
  }, [projectId, projectName, activePlanBinary?.sha256, activePlanBinary?.kind, activeDocumentId, documents]);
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
        const session = loadArchitectSyncPreferred(projectId);
        const sig = session.blocked ? `blocked:${session.error ?? ""}` : session.raw;
        if (sig === last.current) return;
        last.current = sig;
        if (session.blocked) return setState({ kind: "blocked", findings: explainRefusedDesign(session.raw), error: session.error });
        if (session.raw === null) return setState({ kind: "none" });
        const d = session.value;
        setState({ kind: "checked", issues: checkModel(d, { includeAdvisories: true }), walls: d.walls.length, rooms: d.roomTags.length, slabs: d.slabs.length, roofs: d.roofs.length, design: d });
      } catch { setState({ kind: "blocked", findings: [], error: null }); }
    };
    read();
    const unsub = subscribeCachedArchitect((changedId) => { if (changedId === projectId) read(); });
    const timer = window.setInterval(read, 2000);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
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
        <p style={{ margin: 0, fontSize: "12px", color: "var(--color-muted, #4a443a)", flexBasis: "100%" }} data-model-check-jurisdiction-aid={jurisdiction}>
          {ncc.referenceAidSummary} {ncc.sourceNote}
        </p>
      </div>
      {/* #182: Propose detected Australian state/territory from drawing title block or project address */}
      {drawingAudit?.proposedJurisdiction &&
        drawingAudit.proposedJurisdiction.state !== jurisdiction &&
        dismissedStateProposal !== drawingAudit.proposedJurisdiction.state && (
          <div
            data-testid="jurisdiction-proposal-banner"
            role="status"
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "8px 12px",
              marginBottom: "10px",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid #b45309",
              background: "#fffbeb",
              color: "#78350f",
              fontSize: "13px",
            }}
          >
            <span>
              <strong>Detected {drawingAudit.proposedJurisdiction.label}</strong> from drawing title block (
              <code>{drawingAudit.proposedJurisdiction.evidence}</code>). Confirm jurisdiction?
            </span>
            <button
              type="button"
              className="pill on"
              data-testid="confirm-detected-jurisdiction"
              onClick={() => handleJurisdictionChange(drawingAudit.proposedJurisdiction!.state)}
            >
              Confirm {drawingAudit.proposedJurisdiction.label}
            </button>
            <button
              type="button"
              className="pill"
              onClick={() => setDismissedStateProposal(drawingAudit.proposedJurisdiction!.state)}
            >
              Keep {jurisdiction}
            </button>
          </div>
        )}
      {/* #181: Drawing-set title-block area contradictions (e.g. 0 m² on one sheet vs 158.7 m² on another) */}
      {drawingAudit && (drawingAudit.contradictions.length > 0 || drawingAudit.areas.length > 0) && (
        <div
          data-testid="drawing-set-contradictions"
          style={{
            marginBottom: "12px",
            padding: "10px 12px",
            borderRadius: "8px",
            border: drawingAudit.contradictions.length > 0 ? "1px solid #b91c1c" : "1px solid var(--color-line, #d4cbb8)",
            background: drawingAudit.contradictions.length > 0 ? "#fef2f2" : "var(--color-context-surface, #faf8f3)",
            fontSize: "13px",
          }}
        >
          <strong style={{ display: "block", marginBottom: "4px" }}>
            Drawing-set title block check ({drawingAudit.pageCount} sheet{drawingAudit.pageCount === 1 ? "" : "s"} scanned)
          </strong>
          {drawingAudit.contradictions.length > 0 ? (
            <ul style={{ margin: "4px 0 0", paddingLeft: "18px", color: "#7f1d1d" }}>
              {drawingAudit.contradictions.map((c) => (
                <li key={c.id} data-drawing-contradiction={c.metricKey}>
                  <strong>{c.summary}</strong> {c.detail}
                </li>
              ))}
            </ul>
          ) : (
            <p style={{ margin: 0, color: "var(--color-muted, #4a443a)" }}>
              No title-block area contradictions found across {drawingAudit.areas.length} printed area reading
              {drawingAudit.areas.length === 1 ? "" : "s"}.
            </p>
          )}
        </div>
      )}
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
