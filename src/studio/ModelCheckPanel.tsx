import "./modelCheck.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { useStudio } from "./store";
import { loadArchitectFromIdb, loadArchitectSyncPreferred, subscribeCachedArchitect } from "./architect/architectIdb";
import { checkModel, explainRefusedDesign, type ModelIssue, type RefusalFinding } from "./architect/modelCheck";
import { isPierFootingSlab } from "./architect/ifc";
import { parseIfcSourceModelTag } from "./formats/ifcMaterialBridge";
import type { ArchitectProject } from "./architect/model";
import { InformationRequirementsPanel } from "./InformationRequirementsPanel";
import { auditPdfTitleBlocks, detectJurisdictionFromTexts, type DrawingSetAuditResult } from "./drawingTitleBlockAudit";
import { checkServicePoints } from "./architect/servicePoints";
import { checkStructuralElements } from "./architect/structuralElements";
import { loadSiteSurvey, SITE_SURVEY_CHANGED_EVENT, type SiteSurvey } from "./architect/siteSurvey";
import { evaluateSiteCompliance } from "./architect/siteComplianceCheck";
import {
  evaluateScopeChecklist,
  loadScopeChecklistState,
  saveScopeChecklistState,
  type PersistedScopeState,
  type ScopeJobType,
} from "./scopeChecklist";
import { readBrowserPriceBooks, resolvePricedLine } from "./pricing/priceBooks";
import { getCachedUniversalModel } from "./formats/UniversalModelImportPanel";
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
/**
 * #257: the overview uses the same saved design as the panel, including transfers stored in IndexedDB.
 */
export type ModelCheckOtherIssueCounts = { geometry: number; services: number; structural: number; informationRequirements: number; hasDesign?: boolean };

export function ModelCheckPanel({
  onTitleBlockIssuesCount,
  onOtherIssueCounts,
}: {
  onTitleBlockIssuesCount?: (count: number) => void;
  onOtherIssueCounts?: (counts: ModelCheckOtherIssueCounts) => void;
} = {}) {
  const projectId = useStudio(s => s.job.id);
  const projectName = useStudio(s => s.job.name);
  const activePlanBinary = useStudio(s => s.activePlanBinary);
  const documents = useStudio(s => s.job.documents);
  const activeDocumentId = useStudio(s => s.job.activeDocumentId);
  const runs = useStudio(s => s.job.runs);
  const takeoffItems = useStudio(s => s.job.takeoffItems);
  const [state, setState] = useState<State>({ kind: "none" });
  const [scopeState, setScopeState] = useState<PersistedScopeState>(() => loadScopeChecklistState(projectId));
  const [scopeTick, setScopeTick] = useState(0);
  const [siteSurvey, setSiteSurvey] = useState<SiteSurvey | null>(() => {
    try {
      return typeof window !== "undefined" ? loadSiteSurvey(projectId, window.localStorage) : null;
    } catch {
      return null;
    }
  });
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
    setScopeState(loadScopeChecklistState(projectId));
    try {
      setSiteSurvey(loadSiteSurvey(projectId, window.localStorage));
    } catch {
      setSiteSurvey(null);
    }
  }, [projectId]);
  useEffect(() => {
    const onScope = () => {
      setScopeState(loadScopeChecklistState(projectId));
      setScopeTick((n) => n + 1);
    };
    const onSiteSurvey = () => {
      try {
        setSiteSurvey(loadSiteSurvey(projectId, window.localStorage));
      } catch {
        setSiteSurvey(null);
      }
    };
    window.addEventListener("xray:scope-checklist-changed", onScope);
    window.addEventListener(SITE_SURVEY_CHANGED_EVENT, onSiteSurvey);
    return () => {
      window.removeEventListener("xray:scope-checklist-changed", onScope);
      window.removeEventListener(SITE_SURVEY_CHANGED_EVENT, onSiteSurvey);
    };
  }, [projectId]);

  useEffect(() => {
    onTitleBlockIssuesCount?.(drawingAudit?.contradictions.length ?? 0);
  }, [drawingAudit, onTitleBlockIssuesCount]);

  // #257: services, footings/trusses/columns and information-requirement findings are rendered here, so the
  // overview needs their counts. They are computed once per saved design instead of inside the render blocks.
  const [informationFindings, setInformationFindings] = useState(0);
  const checkedDesign = state.kind === "checked" ? state.design : null;
  // Some IFC slabs represent decks and paths. Separate pier footings without calling every other outline a floor.
  const ifcSource = checkedDesign ? parseIfcSourceModelTag(checkedDesign.notes) : null;
  const pierSlabCount = checkedDesign ? checkedDesign.slabs.filter(isPierFootingSlab).length : 0;
  const otherSlabCount = (checkedDesign?.slabs.length ?? 0) - pierSlabCount;
  const serviceChecks = useMemo(() => (checkedDesign ? checkServicePoints(checkedDesign) : []), [checkedDesign]);
  const siteCompliance = useMemo(
    () => (siteSurvey ? evaluateSiteCompliance(siteSurvey, checkedDesign) : null),
    [siteSurvey, checkedDesign],
  );
  const structuralChecks = useMemo(
    () =>
      checkedDesign
        ? checkStructuralElements(checkedDesign, {
            footings: getCachedUniversalModel(projectId)?.ifc?.elementCounts.footings ?? 0,
          })
        : [],
    [checkedDesign, projectId],
  );
  useEffect(() => {
    onOtherIssueCounts?.({
      geometry: (state.kind === "checked" ? state.issues.length : state.kind === "blocked" ? Math.max(1, state.findings.length) : 0) + (siteCompliance?.findings.length ?? 0),
      services: serviceChecks.length,
      structural: structuralChecks.length,
      informationRequirements: informationFindings,
      hasDesign: state.kind !== "none",
    });
  }, [state, serviceChecks, structuralChecks, informationFindings, siteCompliance, onOtherIssueCounts]);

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
    let active = true;
    last.current = undefined;
    const read = () => {
      if (!active) return;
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
    void loadArchitectFromIdb(projectId).then(() => { if (active) read(); }).catch(() => undefined);
    const timer = window.setInterval(read, 2000);
    return () => {
      active = false;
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
            <>
              <ul style={{ margin: "4px 0 0", paddingLeft: "18px", color: "#7f1d1d" }}>
                {drawingAudit.contradictions.map((c) => (
                  <li key={c.id} data-drawing-contradiction={c.metricKey}>
                    <strong>{c.summary}</strong> {c.detail}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="pill"
                style={{ marginTop: "8px" }}
                data-testid="fix-drawing-contradictions-btn"
                onClick={() => useStudio.getState().setPane("sheets")}
              >
                Fix: Review Drawings
              </button>
            </>
          ) : (
            <p style={{ margin: 0, color: "var(--color-muted, #4a443a)" }}>
              No title-block area contradictions found across {drawingAudit.areas.length} printed area reading
              {drawingAudit.areas.length === 1 ? "" : "s"}.
            </p>
          )}
        </div>
      )}
      {state.kind === "none" && (
        <p>
          No architectural design is saved for this project yet, so there is nothing to check. Open Design, then Architectural workspace, to draw one.{" "}
          <button type="button" className="pill" data-testid="model-check-open-design-btn" onClick={() => useStudio.getState().setPane("sketch")}>
            Fix: Open Design
          </button>
        </p>
      )}
      {state.kind === "blocked" && <>
        <p role="alert">
          The saved design could not be read, so it was not checked. It is preserved.{state.findings.length ? ` ${state.findings.length} problem${state.findings.length === 1 ? "" : "s"} found in the stored design (the loader itself stops at the first):` : ""}{" "}
          <button type="button" className="pill" data-testid="model-check-open-backups-btn" onClick={() => window.dispatchEvent(new CustomEvent("xray:open-project-menu"))}>
            Fix: Open Project backups
          </button>
        </p>
        {state.findings.length > 0 && <ul>{state.findings.map((f, i) => <li key={f.code + i} data-model-refusal={f.code}>{f.message}</li>)}</ul>}
        {state.findings.length === 0 && state.error && <p>{state.error}</p>}
      </>}
      {state.kind === "checked" && <>
        <p data-testid="checked-design-summary">{state.issues.length ? `${state.issues.length} problem${state.issues.length === 1 ? "" : "s"} found in ${state.walls} walls and ${state.rooms} rooms.` : `No problems found in ${state.walls} walls and ${state.rooms} rooms.`} Also checked: {pierSlabCount > 0
          ? `${pierSlabCount} pier footing slab${pierSlabCount === 1 ? "" : "s"}, ${otherSlabCount} other slab${otherSlabCount === 1 ? "" : "s"}`
          : `${state.slabs} slab${state.slabs === 1 ? "" : "s"}`} and {state.roofs} roof{state.roofs === 1 ? "" : "s"}.{" "}
          {ifcSource
            ? `This design was transferred from the imported model ${ifcSource.fileName}, so the check reads the transferred walls, rooms, slabs, roofs and openings as simplified outlines. It does not check the imported solids or verify building-code compliance.`
            : "This checks wall, room, slab, roof and opening geometry in the saved design only; it does not check imported models, solids or verify building-code compliance."}</p>
        {state.issues.length > 0 && <ul>{state.issues.map((issue, i) => <li key={issue.code + i} data-model-issue={issue.code}>{issue.message}</li>)}</ul>}
        {/* Q-05: the information requirements of the rule set chosen for this project, checked against the same saved design. */}
        <InformationRequirementsPanel projectId={projectId} design={state.design} onFindingsCount={setInformationFindings} />
        {/* S2: Service-point clashes (windows/doors) and gutter runs without downpipes */}
        {serviceChecks.length > 0 && (
          <div
            data-testid="service-point-checks"
            style={{
              marginTop: "12px",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid #b45309",
              background: "#fffbeb",
              fontSize: "13px",
            }}
          >
            <strong style={{ display: "block", marginBottom: "6px", color: "#92400e" }}>
              Services &amp; downpipe checks ({serviceChecks.length})
            </strong>
            <ul style={{ margin: 0, paddingLeft: "18px", display: "grid", gap: "4px" }}>
              {serviceChecks.map((f) => (
                <li key={f.id} data-service-check={f.kind} style={{ color: f.severity === "error" ? "#991b1b" : "#92400e" }}>
                  {f.message}
                </li>
              ))}
            </ul>
          </div>
        )}
        {/* S4: Structural footing & roof truss checks */}
        {structuralChecks.length > 0 && (
          <div
            data-testid="structural-element-checks"
            style={{
              marginTop: "10px",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid #b45309",
              background: "#fffbeb",
              fontSize: "13px",
            }}
          >
            <strong style={{ display: "block", marginBottom: "6px", color: "#92400e" }}>
              Footings, trusses &amp; columns checks ({structuralChecks.length})
            </strong>
            <ul style={{ margin: 0, paddingLeft: "18px", display: "grid", gap: "4px" }}>
              {structuralChecks.map((f) => (
                <li key={f.id} data-structural-check={f.kind} style={{ color: "#92400e" }}>
                  {f.message}
                </li>
              ))}
            </ul>
          </div>
        )}
      </>}
      {/* Site Survey, Site-Cover (with Eave Projection), TPZ, Easement & Covenant Gate */}
      <div
        data-testid="site-covenant-gate-card"
        style={{
          marginTop: "14px",
          padding: "12px 14px",
          borderRadius: "8px",
          border: "1px solid var(--color-line, #d4cbb8)",
          background: "var(--color-context-surface, #faf8f3)",
          fontSize: "13px",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "8px" }}>
          <div>
            <strong>Site survey, site-cover &amp; covenant gate</strong>
            {siteCompliance && (
              <span
                data-testid="site-covenant-gate-status"
                style={{
                  marginLeft: "8px",
                  padding: "2px 8px",
                  borderRadius: "999px",
                  fontSize: "11.5px",
                  fontWeight: 700,
                  border: "1px solid var(--color-line, #d4cbb8)",
                  background: siteCompliance.overallStatus === "fail" ? "#fdf4f3" : siteCompliance.overallStatus === "hold" ? "#fffbeb" : "var(--color-paper, #f2ede3)",
                  color: siteCompliance.overallStatus === "fail" ? "#8f352f" : siteCompliance.overallStatus === "hold" ? "#8a641f" : "var(--color-ink, #1c1812)",
                }}
              >
                {siteCompliance.overallStatus === "pass"
                  ? "PASS · Signed & Clear"
                  : siteCompliance.overallStatus === "hold"
                    ? "HOLD · Survey unsigned"
                    : `FAIL · ${siteCompliance.findings.length} finding(s)`}
              </span>
            )}
          </div>
          <button
            type="button"
            className="pill"
            data-testid="open-site-survey-from-checks"
            onClick={() => {
              useStudio.getState().setPane("sketch");
              requestAnimationFrame(() => {
                window.dispatchEvent(new CustomEvent("xray-focus-export", { detail: { target: "site" } }));
              });
            }}
          >
            Open Site &amp; survey
          </button>
        </div>
        {!siteCompliance ? (
          <p style={{ margin: 0, color: "var(--color-muted, #433c32)" }}>
            No site survey recorded for this project yet. Open <strong>Design → Site &amp; survey</strong> to enter
            registered lot bearings, 1 m AHD contours, site-cover % cap, TPZ exclusions, and service easements.
          </p>
        ) : (
          <>
            <p style={{ margin: "0 0 8px", color: "var(--color-muted, #433c32)" }}>
              <strong>{siteCompliance.lotPlan}</strong> · Lot {siteCompliance.lotAreaM2.toFixed(2)} m² · Cover{" "}
              <strong>{siteCompliance.effectiveCoverM2.toFixed(2)} m² ({siteCompliance.siteCoverPct.toFixed(1)}%)</strong>{" "}
              vs {siteCompliance.maxSiteCoverPct}% cap ({siteCompliance.maxAllowedCoverM2.toFixed(2)} m²) · Height{" "}
              {siteCompliance.maxBuildingHeightM.toFixed(2)} m / {siteCompliance.maxAllowedHeightM.toFixed(2)} m
            </p>
            {siteCompliance.findings.length > 0 ? (
              <ul style={{ margin: 0, paddingLeft: "18px", display: "grid", gap: "5px" }}>
                {siteCompliance.findings.map((f) => (
                  <li
                    key={f.id}
                    data-site-finding={f.id}
                    style={{ color: f.severity === "fail" ? "#8f352f" : "#8a641f" }}
                  >
                    <strong>{f.title}:</strong> {f.detail}
                  </li>
                ))}
              </ul>
            ) : (
              <p style={{ margin: 0, color: "var(--color-ink, #1c1812)" }}>
                All surveyed boundary, site-cover, height, TPZ, easement and setback gates pass.
              </p>
            )}
          </>
        )}
      </div>
      {/* S1: Trade-by-trade Scope Completeness Checklist (gates Quote PDF when active) */}
      {(() => {
        void scopeTick;
        const design = state.kind === "checked" ? state.design : null;
        const priceSession = readBrowserPriceBooks(projectId);
        const pricedDescriptions = priceSession.value.worksheet.map((line) => {
          try {
            return resolvePricedLine(priceSession.value, line).row.description;
          } catch {
            return line.bom?.key || line.id;
          }
        });
        const prelimDescriptions = (priceSession.value.preliminaries ?? []).map((item) => item.label);
        const takeoffLabels = [
          ...runs.map((r) => r.label || "").filter(Boolean),
          ...(takeoffItems ?? []).map((it) => it.name || "").filter(Boolean),
        ];
        const loadedIfc = getCachedUniversalModel(projectId)?.ifc ?? null;
        const ifcClasses = loadedIfc ? loadedIfc.classQuantities.map((c) => ({ ifcClass: c.ifcClass, category: c.category, count: c.count, areaM2: c.areaM2, lengthM: c.lengthM, volumeM3: c.volumeM3 })) : [];
        const ifcCategories = loadedIfc
          ? [
              ...loadedIfc.categorySummary.map((b) => b.category),
              ...loadedIfc.classQuantities.map((c) => c.ifcClass),
              ...loadedIfc.typeQuantities.map((t) => t.typeName),
            ]
          : [];
        const ifcElementCount = loadedIfc?.elementCounts?.totalBuildingElements ?? 0;
        const ifcGutterLengthM = loadedIfc
          ? loadedIfc.typeQuantities
              .filter((t) => /gutter/i.test(t.typeName) || /gutter/i.test(t.category))
              .reduce((s, t) => s + t.lengthM, 0)
          : 0;
        const report = evaluateScopeChecklist({
          projectId,
          design,
          pricedDescriptions,
          prelimDescriptions,
          takeoffLabels,
          ifcCategories,
          ifcElementCount,
          ifcGutterLengthM,
          ifcClasses,
          savedState: scopeState,
        });
        const updateScope = (next: PersistedScopeState) => {
          setScopeState(next);
          saveScopeChecklistState(projectId, next);
          window.dispatchEvent(new CustomEvent("xray:scope-checklist-changed"));
        };
        const toggleNa = (key: string, currentlyNa: boolean) => {
          const nextOverrides = { ...scopeState.overrides };
          if (currentlyNa) delete nextOverrides[key];
          else nextOverrides[key] = { status: "na", note: "N/A / by others", updatedAt: new Date().toISOString() };
          updateScope({ jobType: report.jobType === "none" ? "house" : report.jobType, overrides: nextOverrides });
        };
        const markAllUnresolvedNa = () => {
          const nextOverrides = { ...scopeState.overrides };
          const now = new Date().toISOString();
          for (const row of report.rows) {
            if (row.status === "unresolved") {
              nextOverrides[row.key] = { status: "na", note: "N/A / by others", updatedAt: now };
            }
          }
          updateScope({ jobType: report.jobType === "none" ? "house" : report.jobType, overrides: nextOverrides });
        };
        return (
          <div
            data-testid="scope-checklist-panel"
            style={{
              marginTop: "14px",
              padding: "12px",
              borderRadius: "8px",
              border: "1px solid var(--color-line, #d4cbb8)",
              background: "var(--color-context-surface, #faf8f3)",
              fontSize: "13px",
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "8px" }}>
              <div>
                <strong>Scope completeness checklist (builder quote gate)</strong>
                {report.active && (
                  <span style={{ marginLeft: "8px", fontWeight: 600, color: report.unresolvedCount > 0 ? "#991b1b" : "#166534" }} data-testid="scope-checklist-summary">
                    {report.unresolvedCount > 0
                      ? `${report.unresolvedCount} unresolved (Quote PDF blocked)`
                      : `All ${report.rows.length} trades resolved (Quote PDF unlocked)`}
                  </span>
                )}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  Job type
                  <select
                    aria-label="Scope checklist job type"
                    data-testid="scope-job-type-select"
                    value={report.jobType}
                    onChange={(e) => updateScope({ ...scopeState, jobType: e.target.value as ScopeJobType })}
                  >
                    <option value="none">Off (custom single lines)</option>
                    <option value="house">House / Residential</option>
                    <option value="fitout">Commercial Fit-out</option>
                    <option value="fence">Fence / External</option>
                  </select>
                </label>
                {report.active && report.unresolvedCount > 0 && (
                  <button type="button" className="pill" data-testid="scope-mark-all-na" onClick={markAllUnresolvedNa}>
                    Mark remaining N/A / by others
                  </button>
                )}
              </div>
            </div>
            {!report.active ? (
              <p style={{ margin: 0, color: "var(--color-muted, #4a443a)" }}>
                Select a job type (or load a house design / IFC model) to run the per-trade scope checklist before issuing a quote PDF.
              </p>
            ) : (
              <>
                <p style={{ margin: "0 0 8px", color: "var(--color-muted, #4a443a)" }}>
                  {report.measuredCount} measured · {report.pricedCount} priced · {report.naCount} N/A / by others · {report.unresolvedCount} unresolved
                </p>
                {report.prompts.length > 0 && (
                  <div
                    data-testid="scope-auto-prompts"
                    style={{ marginBottom: "10px", padding: "8px 10px", borderRadius: "6px", background: "#fef2f2", border: "1px solid #fca5a5" }}
                  >
                    <strong style={{ display: "block", marginBottom: "4px", color: "#991b1b" }}>Missing scope &amp; coordination prompts ({report.prompts.length})</strong>
                    <ul style={{ margin: 0, paddingLeft: "18px", display: "grid", gap: "3px" }}>
                      {report.prompts.map((pr) => (
                        <li key={pr.id} style={{ color: "#7f1d1d" }}>{pr.message}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div style={{ maxHeight: "300px", overflowY: "auto", border: "1px solid var(--color-line, #d4cbb8)", borderRadius: "6px", background: "#fff" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
                    <thead>
                      <tr style={{ textAlign: "left", borderBottom: "1px solid var(--color-line, #d4cbb8)" }}>
                        <th style={{ padding: "6px 8px" }}>Trade</th>
                        <th style={{ padding: "6px 8px" }}>Status</th>
                        <th style={{ padding: "6px 8px" }}>Evidence / detail</th>
                        <th style={{ padding: "6px 8px" }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.rows.map((row) => (
                        <tr key={row.key} data-scope-trade={row.key} data-scope-status={row.status} style={{ borderBottom: "1px solid #eee8db" }}>
                          <td style={{ padding: "5px 8px", fontWeight: 500 }}>{row.label}</td>
                          <td style={{ padding: "5px 8px", fontWeight: 600, color: row.status === "unresolved" ? "#991b1b" : row.status === "priced" || row.status === "measured" ? "#166534" : "#57534e" }}>
                            {row.status === "na" ? "N/A / by others" : row.status === "measured" ? "Measured" : row.status === "priced" ? "Priced" : "Unresolved"}
                          </td>
                          <td style={{ padding: "5px 8px", color: "#4a443a" }}>{row.detail}</td>
                          <td style={{ padding: "5px 8px", display: "flex", flexWrap: "wrap", gap: "6px" }}>
                            {row.status === "unresolved" && (
                              <button
                                type="button"
                                className="pill"
                                data-testid={`scope-fix-${row.key}`}
                                title={`Jump to Estimate to price ${row.label}`}
                                onClick={() => useStudio.getState().setPane("cost")}
                              >
                                Fix: Price in Estimate
                              </button>
                            )}
                            <button type="button" className="pill" onClick={() => toggleNa(row.key, row.status === "na")}>
                              {row.status === "na" ? "Clear N/A" : "Mark N/A"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        );
      })()}
    </section>
  );
}
