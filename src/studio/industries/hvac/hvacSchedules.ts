import { isFittingKind } from "./hvacFittings.ts";
import { PDFDocument } from "pdf-lib";
import { textKit } from "../../architect/pdfFonts.ts";
import { advanceDelivery, deliveryRecordSchema, DELIVERY_RECORD_SCHEMA, type DeliveryRecord } from "../deliveryRecord.ts";
import { evaluateHvacNetwork, hvacNetworkSchema, isPipeNode } from "./hvacNetwork.ts";
import type { IndustrySourceBinding } from "../sourceBinding.ts";
import { calculateHvacPressureLoss } from "./hvacPressureLoss.ts";
import { HVAC_ESTIMATE_LABEL } from "./hvacPolicy.ts";

export type CommissioningIssue = { code: "tested-other-revision"; target: string; message: string };
export type SelectionIssue = { code: "selection-short" | "selection-unsourced"; target: string; message: string };
type SelectionParameter = "flow-ls" | "pressure-pa" | "cooling-kw" | "heating-kw";
const PARAMETER_TEXT: Record<SelectionParameter, [string, string]> = { "flow-ls": ["L/s", "flow"], "pressure-pa": ["Pa", "pressure"], "cooling-kw": ["kW", "cooling"], "heating-kw": ["kW", "heating"] };
const percentText = (value: number) => String(Number(Math.abs(value).toFixed(1)));
const stated = (value: string | undefined) => value === undefined || value.trim() === "" ? null : value.trim();

export function calculateHvacSchedules(input: unknown) {
  const checked = evaluateHvacNetwork(input);
  const commissioningIssues: CommissioningIssue[] = [];
  const selectionIssues: SelectionIssue[] = [];
  // H-05: each specified duty against the selected unit's rating. A rating counts only with a
  // source reference; a specified duty with no usable rating is incomplete, never met.
  const selections = checked.network.nodes.filter(n => n.kind === "equipment" || n.kind === "pump").map(n => {
    const unit = [stated(n.selectedManufacturer), stated(n.selectedModel)].filter(Boolean).join(" ");
    const reference = stated(n.selectionReference);
    if (!unit) return { id: n.id, tag: n.equipmentTag, unit: null, reference, parameters: [], status: "no-selection" as const };
    const ratings = [n.ratedFlowLs, n.ratedPressurePa, n.ratedCoolingKw, n.ratedHeatingKw];
    if (reference === null && ratings.some(value => value != null)) selectionIssues.push({ code: "selection-unsourced", target: n.id, message: `Ratings for ${unit} have no source reference, so they are not used.` });
    const pairs: [SelectionParameter, number | null, number | null][] = [
      ["flow-ls", (n.kind === "pump" ? n.designPipeFlowLs : n.designAirflowLs) ?? null, n.ratedFlowLs ?? null],
      ["pressure-pa", n.specifiedPressurePa ?? null, n.ratedPressurePa ?? null],
      ["cooling-kw", n.specifiedCoolingKw ?? null, n.ratedCoolingKw ?? null],
      ["heating-kw", n.specifiedHeatingKw ?? null, n.ratedHeatingKw ?? null]];
    const parameters = pairs.filter(([, specified, rated]) => specified !== null || rated !== null).map(([parameter, specified, ratedRaw]) => {
      const rated = reference === null ? null : ratedRaw;
      const marginPercent = specified === null || rated === null ? null : (rated * 100) / specified - 100;
      const status = specified === null ? "not-specified" as const : rated === null ? "rating-not-stated" as const : rated >= specified ? "meets" as const : "short" as const;
      if (status === "short") { const [units, name] = PARAMETER_TEXT[parameter]; selectionIssues.push({ code: "selection-short", target: n.id, message: `${unit} is rated ${rated} ${units} ${name} against ${specified} ${units} specified (${percentText(marginPercent!)}% short).` }); }
      return { parameter, specified, rated, marginPercent, status };
    });
    const status = parameters.some(p => p.status === "short") ? "short" as const : parameters.some(p => p.status === "rating-not-stated") ? "incomplete" as const : "reconciled" as const;
    return { id: n.id, tag: n.equipmentTag, unit, reference, parameters, status };
  });
  const limitMs = checked.network.occupancy === "residential" ? 6 : 8;
  const allowance = (run: typeof checked.runs[number]) => run.lengthM === null || run.pressureAllowancePaPerM === null ? null : run.lengthM * run.pressureAllowancePaPerM;
  return { ...checked, limitMs, pressureLoss: calculateHvacPressureLoss(checked),
    airflow: checked.runs.filter(run => run.service !== "pipe").map(run => {
      const velocityMs = run.airflowLs === null || run.areaM2 === null ? null : run.airflowLs / 1000 / run.areaM2;
      return { id: run.id, velocityMs, velocityStatus: velocityMs === null ? "unknown" : velocityMs > limitMs ? "review-noise" : "within-project-threshold", pressureAllowancePa: allowance(run) };
    }),
    pipeFlow: checked.runs.filter(run => run.service === "pipe").map(run => ({ id: run.id, outsideDiameterM: run.widthM, insideDiameterM: run.innerDiameterM ?? null,
      flowLs: run.pipeFlowLs ?? null, velocityMs: run.pipeFlowLs == null || run.areaM2 === null ? null : run.pipeFlowLs / 1000 / run.areaM2,
      status: "no-pipe-design-limit" as const, pressureAllowancePa: allowance(run) })),
    commissioning: checked.network.nodes.filter(n => n.kind !== "junction" && !isFittingKind(n.kind)).map(n => {
      const service = isPipeNode(n.kind) ? "pipe" : "duct";
      const designLs = service === "pipe" ? n.designPipeFlowLs ?? null : n.designAirflowLs;
      const minimumLs = designLs === null ? null : designLs * .9;
      const maximumLs = designLs === null ? null : designLs * 1.1;
      const measuredLs = n.measuredLs ?? null;
      const tolerance = 1e-6;
      // H-14: a measurement belongs to the equipment revision it was taken on. A result taken on
      // another revision says nothing about what is installed, so it is not passed; a result
      // with either revision unstated is shown as not linked rather than assumed to match.
      const installedRevision = stated(n.installedRevision), testedRevision = stated(n.testedRevision);
      const revisionLink = measuredLs === null ? "not-tested" as const
        : installedRevision === null || testedRevision === null ? "not-stated" as const
        : installedRevision === testedRevision ? "linked" as const : "other-revision" as const;
      if (revisionLink === "other-revision") commissioningIssues.push({ code: "tested-other-revision", target: n.id, message: `Measured on revision ${testedRevision} but revision ${installedRevision} is installed; retest the installed equipment.` });
      const status = measuredLs === null ? "not-tested" as const
        : revisionLink === "other-revision" ? "tested-other-revision" as const
        : designLs === null || minimumLs === null || maximumLs === null ? "unknown" as const
        : measuredLs >= minimumLs - tolerance && measuredLs <= maximumLs + tolerance ? "within-tolerance" as const : "outside-tolerance" as const;
      return { id: n.id, zone: n.zone, kind: n.kind, tag: n.equipmentTag, service, designLs, minimumLs, maximumLs, measuredLs, status,
        installedRevision, testedRevision, testedAt: stated(n.testedAt), testReference: stated(n.testReference), revisionLink };
    }),
    commissioningIssues,
    selections,
    selectionIssues,
  };
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") return `{${Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  return JSON.stringify(value);
}
async function digest(text: string) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map(v => v.toString(16).padStart(2, "0")).join(""); }
export async function createHvacPackage(input: unknown, projectId: string, binding: IndustrySourceBinding | null, createdAt = new Date().toISOString()) {
  const network = hvacNetworkSchema.parse(input);
  const content = { format: "xray.hvac-draft-package/v1" as const, projectId, sourceBinding: binding, network, schedules: calculateHvacSchedules(network) };
  const contentSha256 = await digest(canonical(content));
  const delivery = deliveryRecordSchema.parse({ format: DELIVERY_RECORD_SCHEMA, id: `hvac-${contentSha256.slice(0, 16)}`, kind: "hvac-commissioning", projectId,
    state: "draft-export", revision: 1, createdAt, sourceBinding: binding, contentSha256 });
  return { content, delivery };
}
export type HvacPackage = Awaited<ReturnType<typeof createHvacPackage>>;
export async function verifyHvacPackage(value: HvacPackage) {
  const delivery: DeliveryRecord = deliveryRecordSchema.parse(value.delivery);
  if (delivery.kind !== "hvac-commissioning" || value.content.format !== "xray.hvac-draft-package/v1" || delivery.projectId !== value.content.projectId || canonical(delivery.sourceBinding) !== canonical(value.content.sourceBinding)) throw Error("HVAC package delivery metadata does not match its content.");
  if (canonical(calculateHvacSchedules(value.content.network)) !== canonical(value.content.schedules)) throw Error("HVAC schedule no longer matches its inputs.");
  if (await digest(canonical(value.content)) !== delivery.contentSha256) throw Error("HVAC package SHA-256 mismatch.");
  if (delivery.id !== `hvac-${delivery.contentSha256.slice(0, 16)}`) throw Error("HVAC record identity does not match its content seal.");
  return { ...value, delivery };
}
async function advanceHvacPackage(value: HvacPackage, nextState: DeliveryRecord["state"], options: { reviewedAt?: string; issuedAt?: string } = {}) {
  const checked = await verifyHvacPackage(value);
  return verifyHvacPackage({ ...checked, delivery: advanceDelivery(checked.delivery, nextState, options) });
}
export function saveHvacDraft(value: HvacPackage) {
  return advanceHvacPackage(value, "saved-draft");
}
export function reviewHvacPackage(value: HvacPackage, reviewedAt: string) {
  return advanceHvacPackage(value, "reviewed-estimate", { reviewedAt });
}
export function issueHvacPackage(value: HvacPackage, issuedAt: string) {
  return advanceHvacPackage(value, "issued-deliverable", { issuedAt });
}

/** Frozen records live in the project draft store; every restored record is reverified. */
export async function readHvacHistory(raw: string | undefined, projectId: string): Promise<HvacPackage[]> {
  if (!raw) return [];
  if (raw.length > 1000000) throw Error("HVAC history exceeds the supported size.");
  const records: unknown = JSON.parse(raw);
  if (!Array.isArray(records) || records.length > 20) throw Error("HVAC history must contain at most 20 records.");
  const seen = new Set<string>();
  return Promise.all(records.map(async record => {
    const checked = await verifyHvacPackage(record);
    if (checked.delivery.projectId !== projectId || seen.has(checked.delivery.id)) throw Error("HVAC history has a duplicate or foreign project record.");
    seen.add(checked.delivery.id); return checked;
  }));
}
export async function recordHvacPackage(raw: string | undefined, value: HvacPackage): Promise<string> {
  const checked = await verifyHvacPackage(value), records = await readHvacHistory(raw, checked.delivery.projectId);
  const index = records.findIndex(record => record.delivery.id === checked.delivery.id), prior = records[index];
  if (prior && prior.delivery.state === "issued-deliverable" && canonical(prior) !== canonical(checked)) throw Error("An issued HVAC record is frozen. Prepare a new revision from changed inputs.");
  if (prior && checked.delivery.revision < prior.delivery.revision) throw Error("A saved HVAC record cannot move backwards.");
  if (index < 0) records.push(checked); else records[index] = checked;
  const next = JSON.stringify(records);
  await readHvacHistory(next, checked.delivery.projectId);
  return next;
}
// Text that starts like a formula is neutralised; a finite number cannot be a formula, so a
// negative margin stays a number a spreadsheet can read.
const csvCell = (v: unknown) => { const s = v === null ? "unknown" : String(v); const guard = !(typeof v === "number" && Number.isFinite(v)) && /^[\s]*[=+\-@]/.test(s); return `"${guard ? "'" : ""}${s.replaceAll('"', '""')}"`; };
export async function hvacPackageCsv(value: HvacPackage) {
  await verifyHvacPackage(value);
  const { schedules: s } = value.content;
  const rows: unknown[][] = [[value.delivery.state === "issued-deliverable" ? "HVAC issue - frozen declared record; not an independent commissioning certificate" : value.delivery.state === "reviewed-estimate" ? "HVAC review - frozen declared record; not an independent commissioning certificate" : "HVAC draft - unverified; not a commissioning certificate", value.delivery.contentSha256], ["Reference", s.network.reference], ["Evidence", s.network.evidence],
    [HVAC_ESTIMATE_LABEL],
    ["Node", "Zone", "Kind", "Equipment tag", "Service", "Design L/s", "Minimum L/s (-10%)", "Maximum L/s (+10%)", "Measured L/s", "Status", "Installed revision", "Tested revision", "Tested at", "Test reference", "Revision link"],
    ...s.commissioning.map(n => [n.id, n.zone, n.kind, n.tag, n.service, n.designLs, n.minimumLs, n.maximumLs, n.measuredLs, n.status, n.installedRevision, n.testedRevision, n.testedAt, n.testReference, n.revisionLink]),
    [], ["Maintenance clearance", "Equipment", "Purpose", "Source", "Min x y z m", "Max x y z m", "Status", "Entered by"], ...s.maintenance.zones.map(z => [z.id, z.equipmentId, z.purpose, z.reference, z.min.join(" "), z.max.join(" "), z.status, z.obstructions.map(o => `${o.kind} ${o.id}`).join("; ")]),
    ["Equipment with no declared maintenance clearance (not checked)", s.maintenance.undeclaredEquipment.join("; ")],
    [], ["Equipment selection", "Selected unit", "Parameter", "Specified", "Rated", "Margin %", "Result", "Source"],
    ...s.selections.flatMap(e => e.parameters.length ? e.parameters.map(p => [e.id, e.unit, p.parameter, p.specified, p.rated, p.marginPercent, p.status, e.reference]) : [[e.id, e.unit, "", null, null, null, e.status, e.reference]]),
    [], ["Run", "Velocity m/s", "Check", "Entered pressure allowance Pa"], ...s.airflow.map(r => [r.id, r.velocityMs, r.velocityStatus, r.pressureAllowancePa]),
    [], ["Pipe run", "Outside diameter m", "Inside diameter m", "Pipe flow L/s", "Velocity m/s", "Check", "Entered pressure allowance Pa"], ...s.pipeFlow.map(r => [r.id, r.outsideDiameterM, r.insideDiameterM, r.flowLs, r.velocityMs, r.status, r.pressureAllowancePa]),
    [], ["Fitting node", "Type", "Service", "Source reference", "Ports", "Conservative clearance"], ...s.fittings.map(f => [f.id, f.kind, f.service, f.reference, f.ports.length, f.clash ? "review-potential-clash" : "no-bounded-clash"]),
    [], ["Straight pressure loss estimate", "Service", "Trimmed length m", "Hydraulic diameter m", "Velocity m/s", "Fluid density kg/m3", "Darcy f", "Loss Pa", "Source", "Unknown reasons"],
    ...s.pressureLoss.straight.map(r => [r.id, r.service, r.straightLengthM, r.hydraulicDiameterM, r.velocityMs, r.densityKgM3, r.darcyFrictionFactor, r.lossPa, r.reference, r.reasons.join("; ")]),
    [], ["Fitting pressure loss estimate", "Incoming run", "Outgoing run", "Velocity basis run", "K", "Velocity m/s", "Fluid density kg/m3", "Loss Pa", "Source", "Unknown reasons"],
    ...s.pressureLoss.fittings.map(r => [r.nodeId, r.inletEdgeId, r.outletEdgeId, r.velocityEdgeId, r.coefficientK, r.velocityMs, r.densityKgM3, r.lossPa, r.reference, r.reasons.join("; ")]),
    [s.pressureLoss.limits],
    [], ["Checked calculation", "Figure", "Computed", "Checked", "Difference %", "Tolerance %", "Result", "Reference"],
    ...s.pressureLoss.designChecks.flatMap(c => [[c.id, "velocity m/s", c.velocity.computed, c.velocity.checked, c.velocity.differencePercent, c.tolerancePercent, c.velocity.status, c.reference], [c.id, "straight-run loss Pa", c.loss.computed, c.loss.checked, c.loss.differencePercent, c.tolerancePercent, c.loss.status, c.reference]]),
    [], ["Network issue", "Target", "Message"], ...s.issues.map(i => [i.code, i.target, i.message]), ...s.commissioningIssues.map(i => [i.code, i.target, i.message]), ...s.selectionIssues.map(i => [i.code, i.target, i.message]), ...s.pressureLoss.designCheckIssues.map(i => [i.code, i.target, i.message]),
    [], ["Network inputs (metres; flow L/s)", canonical(s.network)], ["Delivery metadata", canonical(value.delivery)]];
  return rows.map(row => row.map(csvCell).join(",")).join("\r\n");
}
export async function hvacPackagePdf(value: HvacPackage) {
  await verifyHvacPackage(value);
  // The font subset is named after the package it belongs to (see subsetTag in pdfFonts.ts).
  const pdf = await PDFDocument.create(), kit = await textKit(pdf, { key: `hvac|${value.delivery.contentSha256}` });
  let page = pdf.addPage([595, 842]), y = 796;
  const line = (text: string) => {
    // The PDF fonts have no arbitrary Unicode glyphs: a character neither has prints as a question mark. The JSON attachment retains the original text.
    const printable = kit.printable(text);
    for (let i = 0; i < Math.max(1, printable.length); i += 88) { if (y < 48) { page = pdf.addPage([595, 842]); y = 796; } kit.draw(page, printable.slice(i, i + 88), { x: 36, y, size: 10 }); y -= 16; }
  };
  const s = value.content.schedules;
  const issued = value.delivery.state === "issued-deliverable";
  const reviewed = value.delivery.state === "reviewed-estimate";
  const measured = s.commissioning.some(row => row.measuredLs !== null);
  line(issued ? "HVAC equipment and commissioning issue" : reviewed ? "HVAC equipment and commissioning review" : "HVAC equipment and commissioning draft");
  line(HVAC_ESTIMATE_LABEL.replace("—", "-"));
  line(measured ? "Declared measurements are compared with the +/-10% design range. This record does not certify independent commissioning." : "UNVERIFIED - no measured results, certification or verified quote eligibility.");
  line(`Project: ${value.content.projectId} | Source: ${s.network.reference} | ${s.network.evidence}`);
  line(`SHA-256: ${value.delivery.contentSha256}`); line("Integrity seal identifies content, not engineering approval."); line("");
  line("Equipment / terminal schedule: design L/s; allowable test range +/-10%");
  for (const n of s.commissioning) line(`${n.id} | ${n.zone} | ${n.kind} ${n.tag} | ${n.service} | ${n.designLs ?? "unknown"} | ${n.minimumLs?.toFixed(2) ?? "unknown"} to ${n.maximumLs?.toFixed(2) ?? "unknown"} | ${n.measuredLs ?? "unknown"} | ${n.status} | installed rev ${n.installedRevision ?? "not stated"} | tested rev ${n.testedRevision ?? "not stated"} ${n.testedAt ?? ""} ${n.testReference ?? ""} | ${n.revisionLink}`);
  if (s.selections.length) { line(""); line("Equipment selection - cited ratings against the specified duty");
    for (const e of s.selections) { line(`${e.id} | ${e.unit ?? "no unit selected"} | ${e.status} | ${e.reference ?? "no source"}`); for (const p of e.parameters) line(`  ${p.parameter} | specified ${p.specified ?? "not specified"} | rated ${p.rated ?? "not stated"} | ${p.marginPercent === null ? "" : `${p.marginPercent.toFixed(1)}% | `}${p.status}`); } }
  if (s.maintenance.zones.length || s.maintenance.undeclaredEquipment.length) { line(""); line("Maintenance clearances - declared boxes checked against runs, fittings, beams and other clearances");
    for (const z of s.maintenance.zones) line(`${z.id} | ${z.equipmentId} | ${z.purpose} | ${z.status}${z.obstructions.length ? ` by ${z.obstructions.map(o => `${o.kind} ${o.id}`).join(", ")}` : ""} | ${z.reference}`);
    if (s.maintenance.undeclaredEquipment.length) line(`Not checked (no clearance declared): ${s.maintenance.undeclaredEquipment.join(", ")}`); }
  line(""); line(`Airflow review (project threshold ${s.limitMs} m/s; not a code assessment)`);
  for (const r of s.airflow) line(`${r.id} | ${r.velocityMs?.toFixed(3) ?? "unknown"} m/s | ${r.velocityStatus} | Pressure allowance ${r.pressureAllowancePa?.toFixed(2) ?? "unknown"} Pa`);
  if (s.pipeFlow.length) { line(""); line("Pipe flow - inside diameter used for velocity; no design limit assessed"); for (const r of s.pipeFlow) line(`${r.id} | OD ${r.outsideDiameterM} m | ID ${r.insideDiameterM ?? "unknown"} m | ${r.flowLs ?? "unknown"} L/s | ${r.velocityMs?.toFixed(3) ?? "unknown"} m/s | Allowance ${r.pressureAllowancePa?.toFixed(2) ?? "unknown"} Pa`); }
  if (s.fittings.length) { line(""); line("Declared coordination fittings - conservative clearance; no fabrication quantities"); for (const f of s.fittings) line(`${f.id} | ${f.kind} | ${f.service} | ${f.reference} | ${f.ports.length} ports | ${f.clash ? "REVIEW POTENTIAL CLASH" : "no bounded clash"}`); }
  line(""); line("Straight pressure loss estimates - declared Darcy friction factor");
  for (const r of s.pressureLoss.straight) { line(`${r.id} | L ${r.straightLengthM ?? "unknown"} m | Dh ${r.hydraulicDiameterM ?? "unknown"} m | v ${r.velocityMs ?? "unknown"} m/s | density ${r.densityKgM3 ?? "unknown"} kg/m3 | Darcy f ${r.darcyFrictionFactor ?? "unknown"} | loss ${r.lossPa?.toFixed(3) ?? "unknown"} Pa`); line(`Source: ${r.reference || "unknown"}${r.reasons.length ? ` | ${r.reasons.join("; ")}` : ""}`); }
  line(""); line("Fitting pressure loss estimates - declared K and velocity basis");
  for (const r of s.pressureLoss.fittings) { line(`${r.nodeId} | ${r.inletEdgeId || "?"} -> ${r.outletEdgeId || "?"} | velocity basis ${r.velocityEdgeId || "?"} | K ${r.coefficientK ?? "unknown"} | loss ${r.lossPa?.toFixed(3) ?? "unknown"} Pa`); line(`Source: ${r.reference || "unknown"}${r.reasons.length ? ` | ${r.reasons.join("; ")}` : ""}`); }
  line(s.pressureLoss.limits);
  if (s.pressureLoss.designChecks.length) { line(""); line("Against the checked design calculation"); for (const c of s.pressureLoss.designChecks) line(`${c.id} | velocity ${c.velocity.computed?.toFixed(3) ?? "unknown"} vs ${c.velocity.checked ?? "not checked"} m/s ${c.velocity.status} | loss ${c.loss.computed?.toFixed(3) ?? "unknown"} vs ${c.loss.checked ?? "not checked"} Pa ${c.loss.status} | tolerance ${c.tolerancePercent ?? "not stated"}% | ${c.reference || "no reference"}`); }
  line(""); line("Network review");
  if (!s.issues.length) line("No issues detected by these bounded checks. Professional review still required.");
  for (const i of s.issues) line(`${i.target}: ${i.code} - ${i.message}`);
  line("Beam checks use conservative envelopes. Full source schedule is attached as JSON.");
  await pdf.attach(new TextEncoder().encode(JSON.stringify(value, null, 2)), "hvac-draft-package.json", { mimeType: "application/json", description: "Original inputs, schedules, provenance and SHA-256 delivery record" });
  await kit.finish();
  return pdf.save();
}
