import { spreadsheetSafeText } from "../../tabular.ts";
import type { ElectricalForm, ElectricalFormResult } from "./electricalForm.ts";

export const ELECTRICAL_SUMMARY_LIMITS = "a record of the figures typed on this worksheet, not a design or a compliance check";
export const ELECTRICAL_SUMMARY_NO_DIAGRAM_GUIDANCE = "No electrical diagram was generated. In Circuit identity, add at least one circuit with a circuit id, board, description and source reference, then calculate the draft.";

export type ElectricalSummaryCsvRecord = Record<string, string | number | boolean | null | readonly unknown[] | Record<string, unknown>> & { recordType: string };

export type ElectricalSummary = {
  schema: "xray-electrical-summary/v1";
  status: "draft-unverified";
  jobName: string;
  date: string;
  generatedAt: string;
  draftRevision: number;
  boards: Array<{
    boardId: string;
    feedType: "not stated" | "supply" | "board";
    feedFromBoardId: string | null;
    totalWays: number | null;
    usedWays: number | null;
    spareWays: number | null;
    spareWayNumbers: number[];
    circuitIds: string[];
    directConnectedKw: number | null;
    connectedKw: number | null;
    directDemandKw: number | null;
    demandKw: number | null;
    directPhaseConnectedKw: { L1: number | null; L2: number | null; L3: number | null };
    phaseConnectedKw: { L1: number | null; L2: number | null; L3: number | null };
    phaseBalance: { largestImbalancePercent: number | null; heaviestPhase: string | null; lightestPhase: string | null; thresholdPercent: number | null; thresholdSourceReference: string | null; withinThreshold: boolean | null } | null;
    sourceReferences: { wayCount: string | null; balanceLimit: string | null; feedDiversity: string | null; incomingSubmainDrop: string | null };
  }>;
  circuits: Array<{
    circuitId: string;
    boardIds: string[];
    descriptions: string[];
    phases: string[];
    wayNumbers: Array<{ boardId: string; wayNumber: number; phase: string; deviceId: string | null; equipmentRatingA: number | null; equipmentRevision: string | null; sourceReference: string | null }>;
    sourceReferences: string[];
  }>;
  loads: Array<{ circuitId: string; boardId: string; phase: string; connectedKw: number; diversityFactor: number | null; sourceReference: string; diversitySourceReference: string | null }>;
  total: { connectedKw: number | null; demandKw: number | null };
  phaseTotals: { L1: number | null; L2: number | null; L3: number | null };
  voltageDropRuns: Array<{
    circuitId: string;
    nominalVoltageV: number;
    loadCurrentA: number;
    routeLengthM: number;
    cableMvPerAmpM: number;
    dropV: number;
    dropPercent: number;
    upstreamSubmains: Array<{ boardId: string; dropV: number | null; sourceReference: string | null }>;
    totalDropV: number | null;
    totalDropPercent: number | null;
    maxDropPercent: number;
    withinSuppliedLimit: boolean | null;
    sourceReferences: { nominalVoltage: string; loadCurrent: string; routeLength: string; cableCoefficient: string; allowedDrop: string };
  }>;
  diagram: { status: "ready" | "unavailable"; message: string | null; svg: string | null };
  limitsStatement: string;
  csvRecords: ElectricalSummaryCsvRecord[];
};

export const ELECTRICAL_SUMMARY_CSV_COLUMNS = [
  "record_type", "job_name", "date", "draft_revision", "board_id", "circuit_id", "description", "feed_type", "fed_from", "total_ways", "used_ways", "spare_ways", "spare_way_numbers", "circuit_ids", "direct_connected_kw", "connected_kw", "demand_kw", "phase", "direct_l1_kw", "direct_l2_kw", "direct_l3_kw", "l1_kw", "l2_kw", "l3_kw", "way_numbers", "equipment_revisions", "sources", "nominal_voltage_v", "load_current_a", "route_length_m", "cable_mv_per_amp_m", "drop_v", "drop_percent", "upstream_submains", "total_drop_v", "total_drop_percent", "allowed_drop_percent", "within_supplied_limit", "diagram_status", "diagram_svg", "limits_statement",
] as const;

export type ElectricalSummaryWay = ElectricalSummary["circuits"][number]["wayNumbers"][number];

export function electricalWayEquipmentText(way: ElectricalSummaryWay): string {
  const rating = way.equipmentRatingA === null ? "not stated" : `${way.equipmentRatingA} A`;
  return `${way.boardId} way ${way.wayNumber}; device ${way.deviceId ?? "not stated"}; rating ${rating}; equipment revision ${way.equipmentRevision ?? "not stated"}; source ${way.sourceReference ?? "not stated"}`;
}

const optionalNumber = (raw: string | undefined): number | null => raw?.trim() ? Number(raw) : null;
const phaseTotalsOrUnknown = (value?: { L1: number | null; L2: number | null; L3: number | null } | null) => value ?? { L1: null, L2: null, L3: null };

function makeCsvRecords(summary: Omit<ElectricalSummary, "csvRecords">): ElectricalSummaryCsvRecord[] {
  const rows: ElectricalSummaryCsvRecord[] = [
    { recordType: "summary", job_name: summary.jobName, date: summary.date, draft_revision: summary.draftRevision, sources: { status: summary.status } },
    { recordType: "load-total", job_name: summary.jobName, date: summary.date, connected_kw: summary.total.connectedKw, demand_kw: summary.total.demandKw, l1_kw: summary.phaseTotals.L1, l2_kw: summary.phaseTotals.L2, l3_kw: summary.phaseTotals.L3 },
  ];
  for (const board of summary.boards) rows.push({
    recordType: "board", job_name: summary.jobName, date: summary.date, board_id: board.boardId, feed_type: board.feedType, fed_from: board.feedFromBoardId,
    total_ways: board.totalWays, used_ways: board.usedWays, spare_ways: board.spareWays, spare_way_numbers: board.spareWayNumbers,
    circuit_ids: board.circuitIds, direct_connected_kw: board.directConnectedKw, connected_kw: board.connectedKw, demand_kw: board.demandKw,
    direct_l1_kw: board.directPhaseConnectedKw.L1, direct_l2_kw: board.directPhaseConnectedKw.L2, direct_l3_kw: board.directPhaseConnectedKw.L3,
    l1_kw: board.phaseConnectedKw.L1, l2_kw: board.phaseConnectedKw.L2, l3_kw: board.phaseConnectedKw.L3, sources: board.sourceReferences,
  });
  for (const circuit of summary.circuits) rows.push({
    recordType: "circuit", job_name: summary.jobName, date: summary.date, circuit_id: circuit.circuitId, fed_from: circuit.boardIds,
    description: circuit.descriptions, phase: circuit.phases, way_numbers: circuit.wayNumbers,
    equipment_revisions: circuit.wayNumbers.map((way) => ({
      boardId: way.boardId,
      wayNumber: way.wayNumber,
      deviceId: way.deviceId,
      equipmentRatingA: way.equipmentRatingA,
      equipmentRevision: way.equipmentRevision,
      sourceReference: way.sourceReference,
    })),
    sources: circuit.sourceReferences,
  });
  for (const load of summary.loads) rows.push({
    recordType: "load", job_name: summary.jobName, date: summary.date, board_id: load.boardId, circuit_id: load.circuitId, connected_kw: load.connectedKw, phase: load.phase,
    sources: { connectedLoad: load.sourceReference, diversityFactor: load.diversityFactor, diversitySource: load.diversitySourceReference },
  });
  rows.push({ recordType: "phase-total", job_name: summary.jobName, date: summary.date, board_id: "all boards", connected_kw: summary.total.connectedKw, demand_kw: summary.total.demandKw, l1_kw: summary.phaseTotals.L1, l2_kw: summary.phaseTotals.L2, l3_kw: summary.phaseTotals.L3 });
  for (const board of summary.boards) rows.push({ recordType: "phase-total", job_name: summary.jobName, date: summary.date, board_id: board.boardId, l1_kw: board.phaseConnectedKw.L1, l2_kw: board.phaseConnectedKw.L2, l3_kw: board.phaseConnectedKw.L3 });
  for (const run of summary.voltageDropRuns) rows.push({
    recordType: "voltage-drop", job_name: summary.jobName, date: summary.date, circuit_id: run.circuitId,
    nominal_voltage_v: run.nominalVoltageV, load_current_a: run.loadCurrentA, route_length_m: run.routeLengthM, cable_mv_per_amp_m: run.cableMvPerAmpM,
    drop_v: run.dropV, drop_percent: run.dropPercent, upstream_submains: run.upstreamSubmains, total_drop_v: run.totalDropV, total_drop_percent: run.totalDropPercent,
    allowed_drop_percent: run.maxDropPercent, within_supplied_limit: run.withinSuppliedLimit, sources: run.sourceReferences,
  });
  rows.push({ recordType: "diagram-svg", job_name: summary.jobName, date: summary.date, diagram_status: summary.diagram.status, diagram_svg: summary.diagram.svg });
  rows.push({ recordType: "limits", job_name: summary.jobName, date: summary.date, limits_statement: summary.limitsStatement });
  return rows;
}

export function buildElectricalSummary(input: {
  jobName: string;
  date: string;
  generatedAt: string;
  draftRevision: number;
  form: ElectricalForm;
  result: ElectricalFormResult;
}): ElectricalSummary {
  const loadBoards = input.result.loadSchedule?.boards ?? [];
  const scheduleBoards = input.result.boardSchedule?.boards ?? [];
  const formBoards = input.form.boards.filter((board) => board.boardId.trim() !== "");
  const boardIds = [...new Set([...formBoards.map((board) => board.boardId.trim()), ...loadBoards.map((board) => board.boardId), ...scheduleBoards.map((board) => board.boardId)])];
  const boards = boardIds.map((boardId) => {
    const source = formBoards.find((board) => board.boardId.trim() === boardId);
    const load = loadBoards.find((board) => board.boardId === boardId);
    const schedule = scheduleBoards.find((board) => board.boardId === boardId);
    return {
      boardId,
      feedType: load?.feedType ?? source?.feedType ?? "not stated",
      feedFromBoardId: load?.feedFromBoardId ?? (source?.feedType === "board" ? source.feedFromBoardId.trim() || null : null),
      totalWays: schedule?.totalWays ?? optionalNumber(source?.totalWays),
      usedWays: schedule?.usedWays ?? null,
      spareWays: schedule?.spareWays ?? null,
      spareWayNumbers: schedule?.spareWayNumbers ?? [],
      circuitIds: load?.rolledUpCircuitIds ?? load?.circuitIds ?? [],
      directConnectedKw: load?.directConnectedKw ?? null,
      connectedKw: load?.connectedKw ?? null,
      directDemandKw: load?.directDemandKw ?? null,
      demandKw: load?.demandKw ?? null,
      directPhaseConnectedKw: phaseTotalsOrUnknown(load?.directPhaseConnectedKw),
      phaseConnectedKw: phaseTotalsOrUnknown(load?.phaseConnectedKw),
      phaseBalance: load ? {
        largestImbalancePercent: load.phaseBalance.largestImbalancePercent,
        heaviestPhase: load.phaseBalance.heaviestPhase,
        lightestPhase: load.phaseBalance.lightestPhase,
        thresholdPercent: load.phaseBalance.thresholdPercent,
        thresholdSourceReference: load.phaseBalance.thresholdSourceReference,
        withinThreshold: load.phaseBalance.withinThreshold,
      } : null,
      sourceReferences: {
        wayCount: source?.sourceReference.trim() || null,
        balanceLimit: source?.phaseBalanceThreshold.sourceReference.trim() || null,
        feedDiversity: load?.feedDiversitySourceReference ?? (source?.feedDiversityFactor.sourceReference.trim() || null),
        incomingSubmainDrop: load?.incomingSubmainDropSourceReference ?? (source?.incomingSubmainDropV.sourceReference.trim() || null),
      },
    };
  });
  const circuits = [...new Set([
    ...input.form.identityCircuits.map((row) => row.circuitId.trim()),
    ...input.form.loads.map((row) => row.circuitId.trim()),
    ...input.form.assignments.map((row) => row.circuitId.trim()),
    ...input.form.voltageRuns.map((row) => row.circuitId.trim()),
  ].filter(Boolean))].map((circuitId) => {
    const loads = input.form.loads.filter((row) => row.circuitId.trim() === circuitId);
    const assignments = input.form.assignments.filter((row) => row.circuitId.trim() === circuitId);
    const identities = input.form.identityCircuits.filter((row) => row.circuitId.trim() === circuitId);
    return {
      circuitId,
      boardIds: [...new Set([...loads.map((row) => row.boardId.trim()), ...assignments.map((row) => row.boardId.trim()), ...identities.map((row) => row.boardId.trim())].filter(Boolean))],
      descriptions: [...new Set(identities.map((row) => row.description.trim()).filter(Boolean))],
      phases: [...new Set([...loads.map((row) => row.phase), ...assignments.map((row) => row.phase)].filter((phase) => phase !== "not stated"))],
      wayNumbers: assignments.flatMap((row) => {
        const wayNumber = optionalNumber(row.wayNumber);
        return wayNumber === null ? [] : [{
          boardId: row.boardId.trim(), wayNumber, phase: row.phase, deviceId: row.deviceId.trim() || null,
          equipmentRatingA: optionalNumber(row.equipmentRatingA.value), equipmentRevision: row.equipmentRevision.trim() || null, sourceReference: row.sourceReference.trim() || null,
        }];
      }),
      sourceReferences: [...new Set(identities.map((row) => row.sourceReference.trim()).filter(Boolean))],
    };
  });
  const loads = input.form.loads.filter((row) => row.circuitId.trim() !== "").map((row) => ({
    circuitId: row.circuitId.trim(), boardId: row.boardId.trim(), phase: row.phase, connectedKw: Number(row.connectedKw.value),
    diversityFactor: optionalNumber(row.diversityFactor?.value), sourceReference: row.connectedKw.sourceReference.trim(), diversitySourceReference: row.diversityFactor?.sourceReference.trim() || null,
  }));
  const voltageDropRuns = (input.result.voltageDrop?.runs ?? []).map((run) => {
    const submains = run.supplyPath.status === "stated" ? run.supplyPath.submains : [];
    return {
      circuitId: run.circuitId,
      nominalVoltageV: run.inputs.nominalVoltageV.value,
      loadCurrentA: run.inputs.loadCurrentA.value,
      routeLengthM: run.inputs.routeLengthM.value,
      cableMvPerAmpM: run.inputs.cableMvPerAmpM.value,
      dropV: run.dropV,
      dropPercent: run.dropPercent,
      upstreamSubmains: submains.map((submain) => ({ boardId: submain.boardId, dropV: submain.dropV?.value ?? null, sourceReference: submain.dropV?.sourceReference ?? null })),
      totalDropV: run.totalDropV,
      totalDropPercent: run.totalDropPercent,
      maxDropPercent: run.inputs.maxDropPercent.value,
      withinSuppliedLimit: run.totalWithinSuppliedLimit,
      sourceReferences: {
        nominalVoltage: run.inputs.nominalVoltageV.sourceReference,
        loadCurrent: run.inputs.loadCurrentA.sourceReference,
        routeLength: run.inputs.routeLengthM.sourceReference,
        cableCoefficient: run.inputs.cableMvPerAmpM.sourceReference,
        allowedDrop: run.inputs.maxDropPercent.sourceReference,
      },
    };
  });
  const diagramResult = input.result.singleLineDiagram;
  const diagram = diagramResult?.status === "ready"
    ? { status: "ready" as const, message: null, svg: diagramResult.svg }
    : { status: "unavailable" as const, message: diagramResult?.message ?? ELECTRICAL_SUMMARY_NO_DIAGRAM_GUIDANCE, svg: null };
  const base = {
    schema: "xray-electrical-summary/v1" as const,
    status: "draft-unverified" as const,
    jobName: input.jobName.trim() || "Untitled project",
    date: input.date,
    generatedAt: input.generatedAt,
    draftRevision: input.draftRevision,
    boards,
    circuits,
    loads,
    total: { connectedKw: input.result.loadSchedule?.connectedKw ?? null, demandKw: input.result.loadSchedule?.demandKw ?? null },
    phaseTotals: phaseTotalsOrUnknown(input.result.loadSchedule?.phaseConnectedKw),
    voltageDropRuns,
    diagram,
    limitsStatement: ELECTRICAL_SUMMARY_LIMITS,
  };
  return { ...base, csvRecords: makeCsvRecords(base) };
}

function csvCell(value: unknown): string {
  // I-09: a number stays a plain number; text that a spreadsheet would run (= + - @ ', also after blanks or control characters) gets an apostrophe.
  const plain = value === null || value === undefined ? "" : typeof value === "object" ? JSON.stringify(value) : typeof value === "string" ? spreadsheetSafeText(value) : String(value);
  return /[",\r\n']/.test(plain) ? `"${plain.replace(/"/g, '""')}"` : plain;
}

export function electricalSummaryCsv(summary: ElectricalSummary): string {
  const header = ELECTRICAL_SUMMARY_CSV_COLUMNS.join(",");
  const rows = summary.csvRecords.map((record) => ELECTRICAL_SUMMARY_CSV_COLUMNS.map((column) => csvCell(column === "record_type" ? record.recordType : record[column])).join(","));
  return [header, ...rows].join("\r\n") + "\r\n";
}

export function electricalSummaryJson(summary: ElectricalSummary): string {
  return JSON.stringify(summary, null, 2);
}

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[character]!);
}

function display(value: number | null, digits = 3): string {
  return value === null ? "Unknown" : Number(value.toFixed(digits)).toString();
}

function sourcesText(record: Record<string, unknown>): string {
  return Object.entries(record).map(([key, value]) => `${key}: ${String(value ?? "not supplied")}`).join("; ");
}

export function electricalSummaryHtml(summary: ElectricalSummary): string {
  const boards = summary.boards.map((board) => `<tr><td>${escapeHtml(board.boardId)}</td><td>${escapeHtml(board.feedType === "board" ? `From ${board.feedFromBoardId ?? "not stated"}` : board.feedType === "supply" ? "Stated supply" : "No supply stated")}</td><td>${escapeHtml(display(board.directConnectedKw))} kW</td><td>${escapeHtml(display(board.connectedKw))} kW</td><td>${escapeHtml(display(board.demandKw))} kW</td><td>${escapeHtml(display(board.directPhaseConnectedKw.L1))} / ${escapeHtml(display(board.directPhaseConnectedKw.L2))} / ${escapeHtml(display(board.directPhaseConnectedKw.L3))}</td><td>${escapeHtml(display(board.phaseConnectedKw.L1))} / ${escapeHtml(display(board.phaseConnectedKw.L2))} / ${escapeHtml(display(board.phaseConnectedKw.L3))}</td><td>${escapeHtml(board.spareWays === null ? "Unknown" : board.spareWays)}</td></tr>`).join("");
  const circuits = summary.circuits.map((circuit) => {
    const matchingLoads = summary.loads.filter((load) => load.circuitId === circuit.circuitId);
    const loadText = matchingLoads.length ? matchingLoads.map((load) => `${display(load.connectedKw)} kW on ${load.boardId} (${load.phase})`).join("; ") : "No load row";
    const ways = circuit.wayNumbers.map(electricalWayEquipmentText).join("; ") || "No way or equipment revision listed";
    return `<tr><td>${escapeHtml(circuit.circuitId)}</td><td>${escapeHtml(circuit.boardIds.join(", ") || "Not stated")}</td><td>${escapeHtml(circuit.descriptions.join(", ") || "Not stated")}</td><td>${escapeHtml(loadText)}</td><td>${escapeHtml(ways)}</td></tr>`;
  }).join("");
  const voltageRuns = summary.voltageDropRuns.map((run) => `<tr><td>${escapeHtml(run.circuitId)}</td><td>${escapeHtml(String(run.nominalVoltageV))} V</td><td>${escapeHtml(String(run.loadCurrentA))} A</td><td>${escapeHtml(String(run.routeLengthM))} m</td><td>${escapeHtml(display(run.dropV, 4))} V; total ${escapeHtml(display(run.totalDropV, 4))} V (${escapeHtml(display(run.totalDropPercent, 4))}%)</td><td>${escapeHtml(sourcesText({ ...run.sourceReferences, upstreamSubmains: run.upstreamSubmains.map((part) => `${part.boardId}: ${part.sourceReference ?? "not supplied"}`).join("; ") }))}</td></tr>`).join("");
  const diagram = summary.diagram.status === "ready" && summary.diagram.svg ? summary.diagram.svg : `<p class="muted">${escapeHtml(summary.diagram.message)}</p>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Electrical summary - ${escapeHtml(summary.jobName)}</title><style>
*{box-sizing:border-box}html,body{margin:0;color:#172a28;font:9pt/1.3 Arial,sans-serif}body{max-width:1100px;margin:0 auto;padding:16px}.electrical-summary-sheet{display:grid;gap:7px}.summary-head{display:flex;justify-content:space-between;gap:16px;align-items:end;border-bottom:2px solid #254d46;padding-bottom:6px}.summary-head h1{font-size:18pt;margin:0}.summary-head p{margin:3px 0 0;color:#52645f}.summary-overview{display:grid;grid-template-columns:1.1fr 1fr;gap:7px}.summary-section{border:1px solid #b8c5bf;border-radius:4px;padding:6px;min-width:0;break-inside:avoid}.summary-section h2{font-size:10pt;margin:0 0 5px}.summary-section p{margin:3px 0}.summary-table{width:100%;border-collapse:collapse;font-size:7.5pt;table-layout:fixed}.summary-table th,.summary-table td{border-bottom:1px solid #d6ded8;padding:3px;vertical-align:top;overflow-wrap:anywhere}.summary-table th{text-align:left;background:#eef2ee}.summary-diagram svg{display:block;width:100%;max-height:38mm;height:auto}.summary-limits{font-size:8pt;background:#f3f4ef}.muted{color:#53655f}
@media screen{body{padding:16px}.electrical-summary-sheet{background:#fff;padding:12px;border:1px solid #b8c5bf;border-radius:6px}.summary-section{padding:8px}.summary-table{font-size:9pt}.summary-table th,.summary-table td{padding:6px}}
@media print{@page{size:A4 landscape;margin:7mm}html,body{width:auto;height:auto}body{max-width:none;padding:0;font-size:7pt}.electrical-summary-sheet{gap:4px}.summary-head{padding-bottom:3px}.summary-head h1{font-size:14pt}.summary-overview{gap:4px}.summary-section{padding:4px;border-radius:2px}.summary-section h2{font-size:8pt;margin-bottom:2px}.summary-table{font-size:6pt}.summary-table th,.summary-table td{padding:2px}.summary-diagram svg{max-height:32mm}.summary-limits{font-size:7pt}}
</style></head><body><main class="electrical-summary-sheet" data-electrical-summary="true">
<header class="summary-head"><div><h1>Electrical summary</h1><p>${escapeHtml(summary.jobName)}</p></div><p>Export date: ${escapeHtml(summary.date)} | Draft revision ${escapeHtml(summary.draftRevision)}</p></header>
<div class="summary-overview"><section class="summary-section"><h2>Boards and phase totals</h2><p>All listed boards: ${escapeHtml(display(summary.total.connectedKw))} kW connected; ${escapeHtml(display(summary.total.demandKw))} kW demand. Phases L1 / L2 / L3: ${escapeHtml(display(summary.phaseTotals.L1))} / ${escapeHtml(display(summary.phaseTotals.L2))} / ${escapeHtml(display(summary.phaseTotals.L3))} kW.</p><table class="summary-table"><thead><tr><th>Board</th><th>Supply</th><th>Direct</th><th>Incl. feeds</th><th>Demand</th><th>Direct L1/L2/L3</th><th>Incl. feeds L1/L2/L3</th><th>Spare ways</th></tr></thead><tbody>${boards || '<tr><td colspan="8">No board rows calculated.</td></tr>'}</tbody></table></section>
<section class="summary-section"><h2>Circuits and loads</h2><table class="summary-table"><thead><tr><th>Circuit</th><th>Board</th><th>Description</th><th>Load and phase</th><th>Ways, devices and equipment revisions</th></tr></thead><tbody>${circuits || '<tr><td colspan="5">No circuit rows calculated.</td></tr>'}</tbody></table></section></div>
<section class="summary-section"><h2>Voltage drop runs and sources</h2><table class="summary-table"><thead><tr><th>Circuit</th><th>Supply</th><th>Current</th><th>Route</th><th>Drop</th><th>Sources</th></tr></thead><tbody>${voltageRuns || '<tr><td colspan="6">No voltage-drop runs calculated.</td></tr>'}</tbody></table></section>
<section class="summary-section summary-diagram"><h2>Electrical diagram</h2>${diagram}</section>
<footer class="summary-section summary-limits">${escapeHtml(summary.limitsStatement)}</footer></main></body></html>`;
}

export function localElectricalSummaryDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
