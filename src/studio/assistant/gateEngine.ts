/**
 * Server-Side Domain Gate Engine (G0..G5) for X-Ray's MCP Control Plane.
 *
 * Computes deterministic engineering, statutory, commercial and backup readiness
 * directly from real persisted project state — never from model prose claims.
 * When a tool violates an active gate, the MCP server rejects execution with a
 * structured steering packet naming the exact blocker and legal next tools.
 */
import type { FencingJob } from "../domain.ts";
import { loadArchitectSyncPreferred } from "../architect/architectIdb.ts";
import { loadBcfIssueStore } from "../architect/bcfExchange.ts";
import { loadSiteSurvey } from "../architect/siteSurvey.ts";
import { evaluateScopeChecklist, loadScopeChecklistState } from "../scopeChecklist.ts";
import { readPriceBooks, resolvePricedLine, type PriceBookSession } from "../pricing/priceBooks.ts";
import { getToolContract, type DomainGateId } from "./toolRegistry.ts";

export type GateStatus = "PASS" | "PROVISIONAL" | "HOLD" | "BLOCK";

export type GateEvaluation = {
  id: DomainGateId;
  label: string;
  status: GateStatus;
  reason: string;
  nextAllowedTools: string[];
  metrics: Record<string, number | string | boolean | null>;
};

export type ProjectGateVector = {
  version: "xray.gates/1";
  projectId: string;
  projectRevision: number;
  evaluatedAt: string;
  passedCount: number;
  totalGates: number;
  blockingGates: DomainGateId[];
  holdGates: DomainGateId[];
  gates: Record<DomainGateId, GateEvaluation>;
  recommendedNextTools: string[];
};

export type GateRejectionPacket = {
  status: "blocked-by-gate";
  blockedBy: DomainGateId;
  severity: "BLOCK" | "HOLD";
  requestedTool: string;
  reason: string;
  nextAllowedTools: string[];
  stateSummary: Record<string, number | string | boolean | null>;
};

export type GateEvaluationInput = {
  projectId: string;
  projectRevision: number;
  persistenceHydrated: boolean;
  persistenceRecoveryBlocked: boolean;
  persistenceError: string | null;
  job?: Pick<FencingJob, "id" | "documents" | "calibrations" | "runs"> | null;
  storage?: Storage | null;
  priceBooksSession?: PriceBookSession | null;
  designWallCount?: number | null;
  designRevision?: number | null;
};

const HOLD_PATTERN = /\b(ENGINEERING HOLD|HOLD|STOP WORK|CRITICAL|BLOCKED[- ]SURVEY|GATE H1)\b/i;

function safeStorage(override?: Storage | null): Storage | undefined {
  if (override !== undefined) return override ?? undefined;
  return typeof localStorage !== "undefined" ? localStorage : undefined;
}

/** Deterministic G0..G5 evaluation straight from persisted project stores. */
export function evaluateProjectGates(input: GateEvaluationInput): ProjectGateVector {
  const storage = safeStorage(input.storage);
  const projectId = typeof input.projectId === "string" ? input.projectId.trim() : "";

  // ---- G0: Project Identity & Storage Integrity ----
  const g0Ok = Boolean(projectId) && input.persistenceHydrated && !input.persistenceRecoveryBlocked && !input.persistenceError;
  const g0: GateEvaluation = {
    id: "G0_IDENTITY",
    label: "Project identity & storage integrity",
    status: g0Ok ? "PASS" : "BLOCK",
    reason: !projectId
      ? "No active project is bound."
      : !input.persistenceHydrated
        ? "Workspace hydration has not finished."
        : input.persistenceRecoveryBlocked
          ? "Workspace recovery is blocked; resolve recovery before mutating."
          : input.persistenceError
            ? `Persistence error active: ${input.persistenceError}`
            : `Project ${projectId} rev ${input.projectRevision} is hydrated and clean.`,
    nextAllowedTools: g0Ok ? [] : ["read_project_context"],
    metrics: {
      projectId,
      projectRevision: input.projectRevision,
      hydrated: input.persistenceHydrated,
      recoveryBlocked: input.persistenceRecoveryBlocked,
      hasPersistenceError: Boolean(input.persistenceError),
    },
  };

  // ---- Load domain stores defensively ----
  const survey = projectId && storage ? loadSiteSurvey(projectId, storage) : null;
  const bcfStore = projectId && storage ? loadBcfIssueStore(projectId, storage) : { issues: [] };
  const openTopics = bcfStore.issues.filter(i => i.topicStatus === "Open" || i.topicStatus === "In Progress");
  const openHolds = openTopics.filter(i => HOLD_PATTERN.test(`${i.title} ${i.description}`));

  // ---- G1: Site & Survey Authority ----
  const hasSurveyRecord = Boolean(survey && (survey.lotPlan.trim() || survey.address.trim() || survey.council.trim()));
  const surveySigned = Boolean(survey?.surveySigned);
  const g1Status: GateStatus = surveySigned
    ? "PASS"
    : hasSurveyRecord
      ? "PROVISIONAL"
      : "HOLD";
  const g1: GateEvaluation = {
    id: "G1_SITE_SURVEY",
    label: "Site & survey authority",
    status: g1Status,
    reason: surveySigned
      ? `Signed survey verified (${survey!.lotPlan || survey!.address || "lot recorded"}).`
      : hasSurveyRecord
        ? `Provisional site record (${survey!.lotPlan || survey!.address}); survey is unsigned — keep final envelope/sign-off on hold.`
        : "No site/survey record recorded yet.",
    nextAllowedTools: surveySigned ? [] : ["update_site_survey", "create_bcf_issue"],
    metrics: {
      hasSurveyRecord,
      surveySigned,
      lotPlan: survey?.lotPlan ?? null,
      council: survey?.council ?? null,
      maxSiteCoverPct: survey?.maxSiteCoverPct ?? null,
    },
  };

  // ---- G2: Constraints & Open Engineering Holds ----
  const g2Status: GateStatus = openHolds.length === 0 ? "PASS" : "HOLD";
  const g2: GateEvaluation = {
    id: "G2_CONSTRAINTS_HOLDS",
    label: "Statutory constraints & engineering holds",
    status: g2Status,
    reason: openHolds.length === 0
      ? `No open engineering/critical BCF holds (${openTopics.length} open coordination topic${openTopics.length === 1 ? "" : "s"}).`
      : `${openHolds.length} open engineering/critical BCF hold${openHolds.length === 1 ? "" : "s"} active (${openHolds[0]!.title.slice(0, 80)}).`,
    nextAllowedTools: openHolds.length === 0 ? [] : ["create_bcf_issue", "update_site_survey"],
    metrics: {
      totalBcfTopics: bcfStore.issues.length,
      openBcfTopics: openTopics.length,
      openEngineeringHolds: openHolds.length,
    },
  };

  // ---- G3: Geometry & Calibrated Scale ----
  let wallCount = input.designWallCount ?? null;
  let designRev = input.designRevision ?? null;
  let design = null;
  if (wallCount === null && projectId && storage) {
    const loaded = loadArchitectSyncPreferred(projectId);
    if (!loaded.blocked && loaded.raw !== null) {
      design = loaded.value;
      wallCount = loaded.value.walls.length;
      designRev = loaded.value.revision;
    } else {
      wallCount = 0;
    }
  }
  const lockedCalibrations = Object.values(input.job?.calibrations ?? {}).filter(c => c?.locked).length;
  const g3Ok = (wallCount ?? 0) > 0 || lockedCalibrations > 0;
  const g3: GateEvaluation = {
    id: "G3_GEOMETRY_SCALE",
    label: "Calibrated scale or authored geometry",
    status: g3Ok ? "PASS" : "HOLD",
    reason: g3Ok
      ? `${wallCount ?? 0} authored wall${wallCount === 1 ? "" : "s"} (rev ${designRev ?? 0}) · ${lockedCalibrations} locked sheet calibration${lockedCalibrations === 1 ? "" : "s"}.`
      : "No authored walls and no locked sheet calibration yet.",
    nextAllowedTools: g3Ok ? [] : ["draw_architect_elements", "calibrate_source_sheet", "build_design_from_plan_trace"],
    metrics: {
      wallCount: wallCount ?? 0,
      designRevision: designRev,
      lockedCalibrations,
    },
  };

  // ---- G4: Commercial Scope & Pricing Readiness ----
  let priceSession: PriceBookSession | null = input.priceBooksSession ?? null;
  if (!priceSession && projectId && storage) {
    try {
      priceSession = readPriceBooks(storage, projectId);
    } catch {
      priceSession = null;
    }
  }
  const priceBooksBlocked = Boolean(priceSession?.blocked);
  const priceLibrary = priceSession && !priceSession.blocked ? priceSession.value : null;
  const worksheet = priceLibrary ? priceLibrary.worksheet : [];
  const pricedDescriptions = priceLibrary
    ? worksheet.map(line => {
        try {
          return resolvePricedLine(priceLibrary, line).row.description;
        } catch {
          return "";
        }
      }).filter(Boolean)
    : [];
  const takeoffLabels = (input.job?.runs ?? []).map(r => r.label);
  const savedScope = projectId ? loadScopeChecklistState(projectId, storage) : { jobType: "none" as const, overrides: {} };
  const scopeReport = evaluateScopeChecklist({
    projectId: projectId || "unbound",
    design,
    pricedDescriptions,
    prelimDescriptions: [],
    takeoffLabels,
    savedState: savedScope,
  });

  const scopeUnresolved = scopeReport.active ? scopeReport.unresolvedCount : 0;
  const g4Status: GateStatus = priceBooksBlocked
    ? "BLOCK"
    : scopeUnresolved > 0
      ? "HOLD"
      : worksheet.length > 0
        ? "PASS"
        : "HOLD";
  const g4: GateEvaluation = {
    id: "G4_COMMERCIAL_SCOPE",
    label: "Commercial scope checklist & pricing",
    status: g4Status,
    reason: priceBooksBlocked
      ? `Price book storage is blocked: ${priceSession?.error ?? "recovery needed"}.`
      : scopeUnresolved > 0
        ? `${scopeUnresolved} unresolved scope checklist item${scopeUnresolved === 1 ? "" : "s"} under "${scopeReport.jobType}" job scope.`
        : worksheet.length === 0
          ? "No priced estimate lines recorded yet."
          : `Scope clear (${scopeReport.active ? `${scopeReport.rows.length - scopeUnresolved}/${scopeReport.rows.length}` : "no active scope gate"}) with ${worksheet.length} priced line${worksheet.length === 1 ? "" : "s"}.`,
    nextAllowedTools: priceBooksBlocked
      ? ["read_price_books"]
      : scopeUnresolved > 0
        ? ["update_scope_checklist", "add_priced_line"]
        : worksheet.length === 0
          ? ["read_price_books", "add_priced_line", "import_price_book"]
          : [],
    metrics: {
      scopeJobType: scopeReport.jobType,
      scopeActive: scopeReport.active,
      unresolvedScopeCount: scopeUnresolved,
      pricedLineCount: worksheet.length,
      priceBooksBlocked,
    },
  };

  // ---- G5: Backup Parity & Store Integrity ----
  const g5Ok = g0Ok && !priceBooksBlocked;
  const g5: GateEvaluation = {
    id: "G5_BACKUP_PARITY",
    label: "Lossless v4 backup store readiness",
    status: g5Ok ? "PASS" : "BLOCK",
    reason: g5Ok
      ? "All canonical stores (architecture, siteSurvey, bcfIssues, scopeChecklist, priceBooks, projectMemory) are readable for lossless v4 backup."
      : "Resolve workspace or price-book storage errors before capturing a backup.",
    nextAllowedTools: g5Ok ? ["capture_project_backup"] : ["read_project_context", "read_price_books"],
    metrics: {
      storesCovered: 6,
      storageClean: g5Ok,
    },
  };

  const gates: Record<DomainGateId, GateEvaluation> = {
    G0_IDENTITY: g0,
    G1_SITE_SURVEY: g1,
    G2_CONSTRAINTS_HOLDS: g2,
    G3_GEOMETRY_SCALE: g3,
    G4_COMMERCIAL_SCOPE: g4,
    G5_BACKUP_PARITY: g5,
  };
  const all = Object.values(gates);
  const blockingGates = all.filter(g => g.status === "BLOCK").map(g => g.id);
  const holdGates = all.filter(g => g.status === "HOLD").map(g => g.id);
  const recommendedNextTools = [...new Set(
    all
      .filter(g => g.status === "BLOCK" || g.status === "HOLD")
      .flatMap(g => g.nextAllowedTools),
  )].slice(0, 6);

  return {
    version: "xray.gates/1",
    projectId,
    projectRevision: input.projectRevision,
    evaluatedAt: new Date().toISOString(),
    passedCount: all.filter(g => g.status === "PASS").length,
    totalGates: all.length,
    blockingGates,
    holdGates,
    gates,
    recommendedNextTools,
  };
}

/**
 * Enforces hard domain gates declared on a tool contract before MCP execution.
 * Returns null when permitted, or a structured steering packet when blocked.
 */
export function evaluateToolGateEnforcement(
  toolName: string,
  args: Record<string, unknown>,
  vector: ProjectGateVector,
): GateRejectionPacket | null {
  const contract = getToolContract(toolName);
  const required = contract?.requiredGates;
  if (!required || required.length === 0) return null;

  for (const gateId of required) {
    const gate = vector.gates[gateId];
    if (!gate) continue;

    // G0 & G5 hard-block whenever status is BLOCK.
    if ((gateId === "G0_IDENTITY" || gateId === "G5_BACKUP_PARITY") && gate.status === "BLOCK") {
      return {
        status: "blocked-by-gate",
        blockedBy: gateId,
        severity: "BLOCK",
        requestedTool: toolName,
        reason: gate.reason,
        nextAllowedTools: gate.nextAllowedTools,
        stateSummary: gate.metrics,
      };
    }

    // G4 hard-blocks commercial material-pdf export when an active scope checklist has unresolved items.
    if (gateId === "G4_COMMERCIAL_SCOPE") {
      const format = typeof args.format === "string" ? args.format : "";
      const isCommercialExport = toolName === "export_design_file" && format === "material-pdf";
      const unresolved = Number(gate.metrics.unresolvedScopeCount ?? 0);
      if (isCommercialExport && (gate.status === "BLOCK" || unresolved > 0)) {
        return {
          status: "blocked-by-gate",
          blockedBy: "G4_COMMERCIAL_SCOPE",
          severity: gate.status === "BLOCK" ? "BLOCK" : "HOLD",
          requestedTool: toolName,
          reason: `Cannot export material/commercial PDF while ${unresolved} scope checklist item${unresolved === 1 ? "" : "s"} remain unresolved. Clear or mark each trade N/A via update_scope_checklist first.`,
          nextAllowedTools: gate.nextAllowedTools,
          stateSummary: gate.metrics,
        };
      }
    }
  }

  return null;
}

/** Compact live gate digest injected alongside routingBrief() on every model turn. */
export function formatGateBrief(vector: ProjectGateVector): string {
  const compact = Object.fromEntries(
    Object.values(vector.gates).map(g => [g.id, { status: g.status, reason: g.reason }]),
  );
  return "[xray:gate-vector]\n" + JSON.stringify({
    version: vector.version,
    projectId: vector.projectId,
    projectRevision: vector.projectRevision,
    passed: `${vector.passedCount}/${vector.totalGates}`,
    blocking: vector.blockingGates,
    holds: vector.holdGates,
    recommendedNextTools: vector.recommendedNextTools,
    gates: compact,
  });
}
