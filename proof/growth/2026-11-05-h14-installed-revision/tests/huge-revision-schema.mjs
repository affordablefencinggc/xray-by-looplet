// Self-walk "huge": the network schema refuses a revision text over 120 characters and trims blanks.
// Run: node --experimental-strip-types proof/growth/2026-11-05-h14-installed-revision/tests/huge-revision-schema.mjs
import { hvacNetworkSchema } from "../../../../src/studio/industries/hvac/hvacNetwork.ts";
import { calculateHvacSchedules } from "../../../../src/studio/industries/hvac/hvacSchedules.ts";
const base = { reference: "SAMPLE", evidence: "sample", occupancy: "residential", nodes: [
  { id: "AHU-1", zone: "Plant", kind: "equipment", equipmentTag: "AHU-1", x: 0, y: 2.8, z: 0, designAirflowLs: 900, measuredLs: 900 },
  { id: "GR-1", zone: "West", kind: "diffuser", equipmentTag: "GR-1", x: 4, y: 2.8, z: 3, designAirflowLs: 450 }],
  edges: [{ id: "S-1", from: "AHU-1", to: "GR-1", shape: "rectangular", widthM: .4, heightM: .3, insulationM: .025, availablePlenumM: .32, airflowLs: 900, pressureAllowancePaPerM: null }], beams: [] };
const withRev = (installedRevision, testedRevision) => ({ ...base, nodes: base.nodes.map((n, i) => i === 0 ? { ...n, installedRevision, testedRevision } : n) });
const out = [];
const r120 = hvacNetworkSchema.safeParse(withRev("X".repeat(120), "X".repeat(120)));
const r121 = hvacNetworkSchema.safeParse(withRev("X".repeat(121), "B"));
out.push(["120 characters accepted", r120.success]);
out.push(["121 characters refused", !r121.success, r121.success ? "" : r121.error.issues[0].message]);
const sched = calculateHvacSchedules(withRev("  B  ", "B"));
out.push(["padding trimmed, linked", sched.commissioning[0].installedRevision === "B" && sched.commissioning[0].revisionLink === "linked"]);
const blank = calculateHvacSchedules(withRev("   ", "B"));
out.push(["whitespace-only installed revision reads as unstated", blank.commissioning[0].installedRevision === null && blank.commissioning[0].revisionLink === "not-stated", `status ${blank.commissioning[0].status}`]);
const ok = out.every((r) => r[1]);
for (const r of out) console.log(r[1] ? "PASS" : "FAIL", r[0], r[2] ?? "");
process.exit(ok ? 0 : 1);
