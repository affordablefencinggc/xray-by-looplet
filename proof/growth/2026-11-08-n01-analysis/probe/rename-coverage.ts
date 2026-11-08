// N-01 analysis (2026-11-08), probe 1: "Circuit identity is consistent across drawings and schedules". When a circuit is renamed in the registry, does every record that names it follow? The row says a rename updates
// locally owned records and typed mentions, and that imported CSV mentions keep their source line and stay reportable as stale. This probe puts ONE circuit id into every record type the worksheet's schema can hold a
// circuit id in (found by reading electricalForm.ts: every field named circuitId or circuitIds), renames it through the application's own function (renameElectricalCircuit), and walks the whole form for what still
// holds the old id. Then it runs the application's own calculation (evaluateElectricalForm) before and after on a small form that uses a containment cable table, to see what a leftover does.
//
//   run from the repository root:  node --experimental-strip-types --no-warnings proof/growth/2026-11-08-n01-analysis/probe/rename-coverage.ts      writes rename-coverage.out.txt next to this file
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createEmptyElectricalEarthingCircuit, createEmptyElectricalForm, electricalFormSchema, evaluateElectricalForm, type ElectricalForm } from "../../../../src/studio/industries/electrical/electricalForm.ts";
import { electricalCircuitRenameError, renameElectricalCircuit } from "../../../../src/studio/industries/electrical/electricalCircuitRename.ts";

const here = dirname(fileURLToPath(import.meta.url));
const lines: string[] = [];
const say = (t = "") => { lines.push(t); console.log(t); };
const op = (value: string) => ({ value, sourceReference: "SYNTHETIC probe figure" });
const blank = () => ({ value: "", sourceReference: "" }); // an empty operand has no source either: a source with no value is itself refused
const OLD = "C1", NEW = "C9";

/** A form with the old id in every record type that can hold a circuit id. */
function everywhere(): ElectricalForm {
  const f = createEmptyElectricalForm();
  f.voltageRuns = [{ circuitId: OLD, nominalVoltageV: op("230"), loadCurrentA: op("10"), routeLengthM: op("20"), cableMvPerAmpM: op("4.4"), maxDropPercent: op("5"), powerFactor: op("1") }];
  f.boards = [{ boardId: "DB-1", totalWays: "12", sourceReference: "SYNTHETIC", phaseBalanceThreshold: blank(), feedType: "supply", feedFromBoardId: "", feedDiversityFactor: blank(), incomingSubmainDropV: blank() }];
  f.loads = [{ circuitId: OLD, boardId: "DB-1", phase: "L1", connectedKw: op("2"), diversityFactor: blank() }];
  f.assignments = [{ boardId: "DB-1", circuitId: OLD, wayNumber: "1", phase: "L1", deviceId: "MCB-1", equipmentRatingA: op("16"), equipmentRevision: "A", sourceReference: "SYNTHETIC" }];
  f.protectionCircuits = [{ circuitId: OLD, designCurrentA: op("10"), cableCapacityA: op("20"), prospectiveFaultKa: op("3") }];
  f.protectionDevices = [{ deviceId: "MCB-1", circuitId: OLD, upstreamDeviceId: "", ratingA: op("16"), breakingCapacityKa: op("6") }];
  f.earthingCircuits = [{ ...createEmptyElectricalEarthingCircuit(), circuitId: OLD, conductorId: "PE-1", criteriaDocumentId: "CRIT-1" }];
  f.testRequirements = [{ circuitId: OLD, testType: "insulation", direction: "at-least", limit: op("1"), unit: "MOhm" }];
  f.testResults = [{ resultId: "T1", circuitId: OLD, testType: "insulation", measured: "2", unit: "MOhm", testedOn: "2026-11-08", testedBy: "Synthetic Tester", instrumentId: "INS-1" }];
  f.identityCircuits = [{ circuitId: OLD, boardId: "DB-1", description: "Synthetic lights", sourceReference: "SYNTHETIC" }];
  f.identityDocuments = [{ kind: "drawing", documentId: "E-101", revision: "A" }, { kind: "schedule", documentId: "S-01", revision: "A" }];
  f.identityAliases = [{ documentId: "E-101", aliasId: "OLD-C1", circuitId: OLD, sourceReference: "SYNTHETIC alias note" }];
  f.identityReferences = [
    { documentId: "E-101", circuitId: OLD, boardId: "DB-1" }, // a typed drawing mention
    { documentId: "S-01", circuitId: OLD, boardId: "DB-1", sourceReference: "Imported from schedule.csv, line 2", importedFromCsv: true }, // an imported schedule mention
  ];
  f.containmentRoutes = [{ routeId: "R1", circuitIds: `${OLD}, C7`, allowanceM: op("1"), planBinding: null, usableAreaMm2: op("1000"), maximumFillPercent: op("40") }];
  f.containmentSegments = [{ routeId: "R1", segmentId: "S1", lengthM: op("10") }];
  f.containmentCableTable = { tableId: "SYNTHETIC-CABLES", revision: "1", sourceReference: "SYNTHETIC probe table", cables: [{ cableId: "CAB-1", circuitId: OLD, count: "2", diameterMm: op("12") }] };
  return electricalFormSchema.parse(f);
}

/** Every path in a value whose string holds the id (an exact id, or an id inside a comma list), case ignored. */
function holders(value: unknown, id: string, path = "form", out: string[] = []): string[] {
  const key = id.trim().toUpperCase();
  if (typeof value === "string") { if (value.split(",").some((part) => part.trim().toUpperCase() === key)) out.push(path); }
  else if (Array.isArray(value)) value.forEach((v, i) => holders(v, id, `${path}[${i}]`, out));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) holders(v, id, `${path}.${k}`, out);
  return out;
}

say("N-01 probe 1: does a circuit rename reach every record that names the circuit?");
say(`The form holds ${OLD} in every record type the schema can hold a circuit id in; the registry row is renamed ${OLD} -> ${NEW} by renameElectricalCircuit (the application's own function).`);
const form = everywhere();
const refusal = electricalCircuitRenameError(form, 0, OLD, NEW);
say(`The rename is ${refusal ? "REFUSED: " + refusal : "accepted (no refusal)"}.`);
const before = holders(form, OLD), renamed = renameElectricalCircuit(form, 0, OLD, NEW), after = holders(renamed, OLD), newHolders = holders(renamed, NEW);
say();
say(`Paths that held ${OLD} before: ${before.length}.  Paths that hold ${OLD} AFTER the rename: ${after.length}.  Paths that hold ${NEW} after: ${newHolders.length}.`);
say();
say("record path                                        before   after   result");
const classify = (path: string) => {
  const stillOld = after.includes(path), nowNew = newHolders.includes(path);
  if (path.startsWith("form.identityReferences[1]")) return stillOld ? "kept as supplied: an imported CSV mention (the row's documented rule)" : "RENAMED (the row says it is kept)";
  if (path.startsWith("form.identityAliases")) return stillOld && !nowNew ? "LEFT" : "alias.circuitId follows the rename (alias.aliasId stays)";
  return nowNew && !stillOld ? "renamed" : stillOld ? "LEFT ON THE OLD ID: not renamed" : "(gone)";
};
for (const path of before) say(`${path.padEnd(50)} yes      ${after.includes(path) ? "yes " : "no  "}   ${classify(path)}`);
const left = before.filter((p) => after.includes(p) && !p.startsWith("form.identityReferences[1]") && !p.startsWith("form.identityAliases"));
say();
say(left.length ? `Not renamed, and not a documented exception: ${left.join("; ")}` : "Every record that held the old id was renamed, except the documented imported mention.");

// What a leftover does: the application's own calculation on a small form that uses a containment cable table.
say();
say("What the leftover does (evaluateElectricalForm, the application's own calculation, on a small synthetic form):");
function small(): ElectricalForm {
  const f = createEmptyElectricalForm();
  f.boards = [{ boardId: "DB-1", totalWays: "12", sourceReference: "SYNTHETIC", phaseBalanceThreshold: blank(), feedType: "not stated", feedFromBoardId: "", feedDiversityFactor: blank(), incomingSubmainDropV: blank() }];
  f.loads = [{ circuitId: OLD, boardId: "DB-1", phase: "L1", connectedKw: op("2"), diversityFactor: blank() }];
  f.identityCircuits = [{ circuitId: OLD, boardId: "DB-1", description: "Synthetic lights", sourceReference: "SYNTHETIC" }];
  f.containmentRoutes = [{ routeId: "R1", circuitIds: OLD, allowanceM: op("1"), planBinding: null, usableAreaMm2: op("1000"), maximumFillPercent: op("40") }];
  f.containmentSegments = [{ routeId: "R1", segmentId: "S1", lengthM: op("10") }];
  f.containmentCableTable = { tableId: "SYNTHETIC-CABLES", revision: "1", sourceReference: "SYNTHETIC probe table", cables: [{ cableId: "CAB-1", circuitId: OLD, count: "2", diameterMm: op("12") }] };
  return electricalFormSchema.parse(f);
}
const s0 = small(), r0 = evaluateElectricalForm(s0);
say(`  before the rename: error "${r0.error}"; containment ${r0.result ? "calculated" : "NOT calculated"}${r0.result?.containment ? ", fill " + JSON.stringify((r0.result.containment as any).routes?.[0]?.fill?.fillPercent?.toFixed?.(2) ?? "n/a") + " percent" : ""}`);
const s1 = renameElectricalCircuit(s0, 0, OLD, NEW), r1 = evaluateElectricalForm(s1);
say(`  after renaming ${OLD} -> ${NEW} in the registry: the route says "${s1.containmentRoutes[0]!.circuitIds}", the cable table row says "${s1.containmentCableTable.cables[0]!.circuitId}"`);
say(`  after the rename: error "${r1.error}"; containment ${r1.result ? "calculated" : "NOT calculated"}`);
say(`  the whole worksheet evaluation ${r1.result ? "still gives a result" : "gives NO result"} after a rename that the registry accepted without a word.`);
writeFileSync(join(here, "rename-coverage.out.txt"), lines.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
