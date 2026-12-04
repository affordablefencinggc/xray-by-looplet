// Q-05, independent check. The harness authors its own synthetic designs and its OWN list of what each rule set requires (RULES below, typed
// by hand from the rule sets' descriptions, never read back from the app's rule code). It then drives the real screen and compares what the screen
// reports (the status sentence, the count, and every finding with the object it names, by element id) with what its own list says must be missing.
//   Phase 0  no design saved: there is no rule-set panel to choose from.
//   Phase A  design F (written into the project's stored design, as the Q-04 harness damages a design): exactly N objects miss property P, for
//            four different properties of four rule sets. Each of the four rule sets is chosen in the UI with the keyboard; each must report
//            ITS OWN count and ITS OWN named objects, and a switch of rule set must change the result. The choice is kept on reload.
//   Phase B  a person types the Drawing revision in the Design inspector: the Design handover result changes by exactly that one finding and the
//            other three rule sets are unchanged.
//   Phase C  the complete design passes all four rule sets, with the counts of properties and elements the harness computes.
//   Phase D  one defect at a time on the complete design (a slab material, a wall status, a layer rate, a density, the roof status, a door status,
//            two identically named slabs): each of the four rule sets must fail with exactly its own finding or pass.
//   Phase E  an empty design (no walls, openings, slabs or roofs).
//   Phase H  a huge design: 400 walls and 300 slabs missing everything.
//   node q05-independent-requirements.mjs --base=http://127.0.0.1:8122/ [--expect-red --break=<name>]
// --expect-red --break=<name>: the harness itself applies ONE named deliberate break to the source (see BREAKS), waits until the dev server serves
// it, runs the journey at both sizes, restores the file byte for byte (and checks the blob hash against HEAD and `git diff -- src`), then requires
// that EXACTLY the checks the break must break failed at each size (the set is derived from each check's own meta, written before any run).
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWithDemonstration, repoRootOf, shotWriter, viewports } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
// Only the arguments before a bare "--" are this harness's own; after it (--wrap mode) is another command's.
const ownArgs = process.argv.slice(2, process.argv.includes("--") ? process.argv.indexOf("--") : undefined);
const arg = (name) => (ownArgs.find((a) => a.startsWith("--" + name + "=")) ?? "").slice(name.length + 3);
const red = ownArgs.includes("--expect-red"), breakName = arg("break"), base = arg("base");
if (!base && !process.argv.includes("--unit-only")) throw Error("--base=<url of the dev server this run owns> is required");
if (red && !breakName) throw Error("--expect-red needs --break=<name>");
const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const git = (...args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); } catch (e) { return "git failed: " + e.message; } };

// ---------------------------------------------------------------------------------------------------------------------------------
// My own list of what each rule set requires: [requirement id, element category, my property name, the label the screen must use].
// ---------------------------------------------------------------------------------------------------------------------------------
const RULES = [
  { id: "design-handover", label: "Design handover v1", reqs: [["IR-DH-01", "project", "address", "project address"], ["IR-DH-02", "project", "revision", "drawing revision"], ["IR-DH-03", "slab", "material", "slab material"]] },
  { id: "cost-estimate", label: "Cost estimate v1", reqs: [["IR-CE-01", "layer", "rate", "rate per m2"], ["IR-CE-02", "layer", "supplier", "supplier reference"], ["IR-CE-03", "layer", "revision", "rate revision"], ["IR-CE-04", "slab", "material", "slab material"]] },
  { id: "alteration-record", label: "Alteration record v1", reqs: [["IR-AR-01", "wall", "status", "existing/new status"], ["IR-AR-02", "opening", "status", "existing/new status"], ["IR-AR-03", "slab", "status", "existing/new status"], ["IR-AR-04", "roof", "status", "existing/new status"]] },
  { id: "structural-mass", label: "Structural mass v1", reqs: [["IR-SM-01", "layer", "density", "density (kg/m3)"], ["IR-SM-02", "slab", "material", "slab material"]] },
];
const RS = Object.fromEntries(RULES.map((r) => [r.id, r]));
const DH = RS["design-handover"], CE = RS["cost-estimate"], AR = RS["alteration-record"], SM = RS["structural-mass"];

// ---------------------------------------------------------------------------------------------------------------------------------
// My own designs. D is the design as I author it; toRecord() writes it into the project's stored record (ids of walls, openings and the roof come
// from the record the app saved for "Load demonstration"; layers and slabs get ids of mine).
// ---------------------------------------------------------------------------------------------------------------------------------
const clone = (x) => JSON.parse(JSON.stringify(x));
const SIDES = ["North wall", "East wall", "South wall", "West wall", "Partition"];
function completeDesign(baseRecord) {
  const L = (id, name, solid, rate, supplier, revision, density, thickness, hatch) => ({ id, name, solid, rate, supplier, revision, density, thickness, hatch });
  const brick = (n, rate, supplier, density) => [L(`q5-w${n}-brick`, "Face brick", true, rate, supplier, "R2026-10", density, 110, "brick"), L(`q5-w${n}-gap`, "Air gap", false, null, "", "", null, 50, "none")];
  const layers = [brick(1, 85.5, "SUP-A", 1800), brick(2, 0, "SUP-B", 1800), brick(3, 72, "SUP-C", 1800), brick(4, 72, "SUP-D", 1800),
    [L("q5-w5-lining", "Lining", true, 38.5, "SUP-E", "R2026-10", 600, 90, "timber"), L("q5-w5-board", "Plasterboard", true, 24, "SUP-F", "R2026-10", 850, 13, "none")]];
  const statuses = ["existing", "new", "existing", "new", "new"];
  const openingStatus = { D01: "existing", W01: "new", D02: "new" };
  return {
    projectId: baseRecord.id,
    project: { address: "7 Example Lane, Sampletown", revision: "C" },
    walls: baseRecord.walls.map((w, i) => ({ id: w.id, name: SIDES[i], status: statuses[i], a: w.a, b: w.b, layers: layers[i] })),
    openings: baseRecord.openings.map((o) => ({ id: o.id, tag: o.tag, kind: o.kind, status: openingStatus[o.tag] })),
    slabs: [0, 1, 2, 3].map((i) => ({ id: `q5-slab-${"abcd"[i]}`, name: `Slab ${"ABCD"[i]}`, material: i === 3 ? "Timber" : "Concrete", status: i === 0 ? "existing" : "new",
      points: [[i * 2250, 0], [(i + 1) * 2250, 0], [(i + 1) * 2250, 6000], [i * 2250, 6000]] })),
    roofs: baseRecord.roofs.map((r) => ({ id: r.id, name: "Main roof", status: "new" })),
    keepRooms: true,
  };
}
const layerOf = (D, wall, layer) => D.walls[wall].layers.find((l) => l.id === layer);
/** The mutations I use, each named for what it takes away. */
const M = {
  revisionBlank: (D) => { D.project.revision = ""; },
  slabBBlank: (D) => { D.slabs[1].material = ""; },
  slabCBlank: (D) => { D.slabs[2].material = "   "; },
  southRateNone: (D) => { layerOf(D, 2, "q5-w3-brick").rate = null; },
  westRateAndSupplier: (D) => { const l = layerOf(D, 3, "q5-w4-brick"); l.rate = null; l.supplier = "   "; },
  liningRateAndRevision: (D) => { const l = layerOf(D, 4, "q5-w5-lining"); l.rate = null; l.revision = ""; },
  boardNothing: (D) => { const l = layerOf(D, 4, "q5-w5-board"); l.rate = null; l.supplier = ""; l.revision = ""; },
  westDensityNone: (D) => { layerOf(D, 3, "q5-w4-brick").density = null; },
  boardDensityNone: (D) => { layerOf(D, 4, "q5-w5-board").density = null; },
  southWallStatus: (D) => { D.walls[2].status = null; },
  westWallStatus: (D) => { D.walls[3].status = null; },
  windowStatus: (D) => { D.openings.find((o) => o.tag === "W01").status = null; },
  doorD02Status: (D) => { D.openings.find((o) => o.tag === "D02").status = null; },
  slabCStatus: (D) => { D.slabs[2].status = null; },
  slabDStatus: (D) => { D.slabs[3].status = null; },
  roofStatus: (D) => { D.roofs[0].status = null; },
  boardRateNone: (D) => { layerOf(D, 4, "q5-w5-board").rate = null; },
  sameNameSlabs: (D) => { D.slabs[1].name = "Slab X"; D.slabs[2].name = "Slab X"; D.slabs[1].material = ""; D.slabs[2].material = ""; },
  revisionTyped: (D) => { D.project.revision = "C"; },
};
const apply = (D, ...names) => { const c = clone(D); for (const n of names) M[n](c); return c; };
const complete = (b) => completeDesign(b);
// Design F: exactly N objects miss property P, for four rule sets. (Slab B "" and Slab C "   " are blank; the loader accepts every one of these.)
const designF = (b) => apply(complete(b), "revisionBlank", "slabBBlank", "slabCBlank", "southRateNone", "westRateAndSupplier", "liningRateAndRevision", "boardNothing",
  "westDensityNone", "boardDensityNone", "southWallStatus", "westWallStatus", "windowStatus", "doorD02Status", "slabCStatus", "slabDStatus", "roofStatus");
const designEmpty = (b) => { const D = complete(b); D.walls = []; D.openings = []; D.slabs = []; D.roofs = []; D.keepRooms = false; return D; };
function designHuge(b) {
  const D = complete(b); D.openings = []; D.roofs = []; D.keepRooms = false;
  D.walls = Array.from({ length: 400 }, (_, i) => ({ id: `q5-hw-${String(i).padStart(3, "0")}`, name: `Huge wall ${String(i).padStart(3, "0")}`, status: null, a: [0, 7000 + i * 300], b: [1000, 7000 + i * 300],
    layers: [{ id: "q5-hl", name: "Huge layer", solid: true, rate: null, supplier: "", revision: "", density: null, thickness: 100, hatch: "none" }] }));
  D.slabs = Array.from({ length: 300 }, (_, i) => { const x = (i % 30) * 300, y = Math.floor(i / 30) * 300;
    return { id: `q5-hs-${String(i).padStart(3, "0")}`, name: `Huge slab ${String(i).padStart(3, "0")}`, material: "", status: null, points: [[x, y], [x + 200, y], [x + 200, y + 200], [x, y + 200]] }; });
  return D;
}

/** Write D into a copy of the record the app saved. */
function toRecord(baseRecord, D, serial) {
  const r = clone(baseRecord);
  r.revision = baseRecord.revision + serial;
  r.address = D.project.address; r.designRevision = D.project.revision;
  const life = (status, id) => (status ? { status, reference: "Synthetic record " + id.slice(-6) } : undefined);
  const put = (o, lifecycle) => { if (lifecycle) o.lifecycle = lifecycle; else delete o.lifecycle; return o; };
  const wallTpl = baseRecord.walls[0];
  r.walls = D.walls.map((w, i) => put({ ...clone(baseRecord.walls[i] ?? wallTpl), id: w.id, name: w.name, a: w.a, b: w.b,
    layers: w.layers.map((l) => ({ id: l.id, name: l.name, thickness: l.thickness, kind: l.solid ? "solid" : "void", hatch: l.hatch, densityKgM3: l.density, rateM2: l.rate, supplierReference: l.supplier, rateRevision: l.revision, wastePercent: 0 })) }, life(w.status, w.id)));
  r.openings = D.openings.map((o) => put(clone(baseRecord.openings.find((b) => b.id === o.id)), life(o.status, o.id)));
  const slabTpl = baseRecord.slabs[0];
  r.slabs = D.slabs.map((s) => put({ ...clone(slabTpl), id: s.id, name: s.name, points: s.points, material: s.material }, life(s.status, s.id)));
  r.roofs = D.roofs.map((o) => put({ ...clone(baseRecord.roofs.find((b) => b.id === o.id)), name: o.name }, life(o.status, o.id)));
  if (!D.keepRooms) { r.roomTags = []; r.dimensions = []; }
  return JSON.stringify(r);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// My own evaluation of D against a rule set of MY list: what the screen must say.
// ---------------------------------------------------------------------------------------------------------------------------------
const kind = (type, v) => (type === "status" ? (v ? null : "undefined") : type === "number" ? (v === null ? "null" : null) : String(v).trim() === "" ? "blank" : null);
const CATS = {
  project: (D) => [{ id: D.projectId, name: "Project", p: { address: kind("text", D.project.address), revision: kind("text", D.project.revision) } }],
  wall: (D) => D.walls.map((w) => ({ id: w.id, name: w.name, p: { status: kind("status", w.status) } })),
  layer: (D) => D.walls.flatMap((w) => w.layers.filter((l) => l.solid).map((l) => ({ id: w.id + "/" + l.id, name: `${w.name}, layer ${l.name}`,
    p: { rate: kind("number", l.rate), supplier: kind("text", l.supplier), revision: kind("text", l.revision), density: kind("number", l.density) } }))),
  opening: (D) => D.openings.map((o) => ({ id: o.id, name: `${o.kind === "door" ? "Door" : "Window"} ${o.tag}`, p: { status: kind("status", o.status) } })),
  slab: (D) => D.slabs.map((s) => ({ id: s.id, name: s.name, p: { material: kind("text", s.material), status: kind("status", s.status) } })),
  roof: (D) => D.roofs.map((o) => ({ id: o.id, name: o.name, p: { status: kind("status", o.status) } })),
};
function expectFor(D, rs) {
  const lines = [], seen = new Set(), perRequirement = {}, needs = new Set(); let props = 0;
  for (const [rid, cat, prop, label] of rs.reqs) for (const o of CATS[cat](D)) {
    seen.add(cat + ":" + o.id); props += 1;
    const k = o.p[prop];
    if (k) { lines.push({ rid, cat, id: o.id, text: `${o.name}: ${label} is missing (${rid}, ${rs.label}).`, kind: k }); needs.add(k); perRequirement[rid] = (perRequirement[rid] ?? 0) + 1; }
  }
  const elementsWithFindings = new Set(lines.map((l) => l.cat + ":" + l.id)).size;
  const status = lines.length
    ? `Fails ${rs.label}: ${lines.length} required propert${lines.length === 1 ? "y is" : "ies are"} missing in ${elementsWithFindings} element${elementsWithFindings === 1 ? "" : "s"}.`
    : `Passes ${rs.label}: all ${props} required properties are present in ${seen.size} element${seen.size === 1 ? "" : "s"}.`;
  return { pass: lines.length === 0, status, lines, props, elements: seen.size, needs: [...needs], multi: Object.values(perRequirement).some((n) => n > 1), hasVoid: D.walls.some((w) => w.layers.some((l) => !l.solid)) };
}
const sigOf = (result, status, list) => `${result === "fail" ? Number((status.match(/(\d+) required propert/) ?? [])[1] ?? 0) : 0}|${list.join(",")}`;

// What I wrote down by hand for design F, to check my own evaluator against before anything is run.
const HAND_F = {
  "design-handover": { status: "Fails Design handover v1: 3 required properties are missing in 3 elements.", lines: [
    "Project: drawing revision is missing (IR-DH-02, Design handover v1).", "Slab B: slab material is missing (IR-DH-03, Design handover v1).", "Slab C: slab material is missing (IR-DH-03, Design handover v1)."] },
  "cost-estimate": { status: "Fails Cost estimate v1: 10 required properties are missing in 6 elements.", lines: [
    "South wall, layer Face brick: rate per m2 is missing (IR-CE-01, Cost estimate v1).", "West wall, layer Face brick: rate per m2 is missing (IR-CE-01, Cost estimate v1).",
    "Partition, layer Lining: rate per m2 is missing (IR-CE-01, Cost estimate v1).", "Partition, layer Plasterboard: rate per m2 is missing (IR-CE-01, Cost estimate v1).",
    "West wall, layer Face brick: supplier reference is missing (IR-CE-02, Cost estimate v1).", "Partition, layer Plasterboard: supplier reference is missing (IR-CE-02, Cost estimate v1).",
    "Partition, layer Lining: rate revision is missing (IR-CE-03, Cost estimate v1).", "Partition, layer Plasterboard: rate revision is missing (IR-CE-03, Cost estimate v1).",
    "Slab B: slab material is missing (IR-CE-04, Cost estimate v1).", "Slab C: slab material is missing (IR-CE-04, Cost estimate v1)."] },
  "alteration-record": { status: "Fails Alteration record v1: 7 required properties are missing in 7 elements.", lines: [
    "South wall: existing/new status is missing (IR-AR-01, Alteration record v1).", "West wall: existing/new status is missing (IR-AR-01, Alteration record v1).",
    "Window W01: existing/new status is missing (IR-AR-02, Alteration record v1).", "Door D02: existing/new status is missing (IR-AR-02, Alteration record v1).",
    "Slab C: existing/new status is missing (IR-AR-03, Alteration record v1).", "Slab D: existing/new status is missing (IR-AR-03, Alteration record v1).",
    "Main roof: existing/new status is missing (IR-AR-04, Alteration record v1)."] },
  "structural-mass": { status: "Fails Structural mass v1: 4 required properties are missing in 4 elements.", lines: [
    "West wall, layer Face brick: density (kg/m3) is missing (IR-SM-01, Structural mass v1).", "Partition, layer Plasterboard: density (kg/m3) is missing (IR-SM-01, Structural mass v1).",
    "Slab B: slab material is missing (IR-SM-02, Structural mass v1).", "Slab C: slab material is missing (IR-SM-02, Structural mass v1)."] },
};
const HAND_COMPLETE = { "design-handover": "Passes Design handover v1: all 6 required properties are present in 5 elements.", "cost-estimate": "Passes Cost estimate v1: all 22 required properties are present in 10 elements.",
  "alteration-record": "Passes Alteration record v1: all 13 required properties are present in 13 elements.", "structural-mass": "Passes Structural mass v1: all 10 required properties are present in 10 elements." };

// The oracle must agree with the list I wrote by hand, or the harness stops before it touches the browser.
const fakeBase = { id: "job-hand-check", walls: [0, 1, 2, 3, 4].map((i) => ({ id: "w" + i, a: [0, 0], b: [1, 1] })), openings: [{ id: "o1", tag: "D01", kind: "door" }, { id: "o2", tag: "W01", kind: "window" }, { id: "o3", tag: "D02", kind: "door" }], roofs: [{ id: "r1" }] };
for (const rs of RULES) {
  const got = expectFor(designF(fakeBase), rs), hand = HAND_F[rs.id];
  if (got.status !== hand.status || JSON.stringify(got.lines.map((l) => l.text)) !== JSON.stringify(hand.lines)) throw Error("my evaluator disagrees with my hand list for design F, " + rs.id + ": " + got.status + " | " + JSON.stringify(got.lines.map((l) => l.text)));
  if (expectFor(complete(fakeBase), rs).status !== HAND_COMPLETE[rs.id]) throw Error("my evaluator disagrees with my hand count for the complete design, " + rs.id);
}
const hugeCheck = [expectFor(designHuge(fakeBase), DH), expectFor(designHuge(fakeBase), CE)];
if (hugeCheck[0].lines.length !== 300 || hugeCheck[1].lines.length !== 1500) throw Error("my huge-design arithmetic is wrong");

// ---------------------------------------------------------------------------------------------------------------------------------
// The deliberate breaks (red mode). Each is a single-line source edit; `fails` says, from a check's own meta, which checks it must break.
// ---------------------------------------------------------------------------------------------------------------------------------
const R = "src/studio/architect/informationRequirements.ts", P = "src/studio/InformationRequirementsPanel.tsx";
const notDh = (s) => s.ruleSet !== undefined && s.ruleSet !== "design-handover";
// With evaluate() applying the first rule set to every selection, the sentence can still read right by coincidence (one slab missing a material is one finding in one element under three rule sets), so the status check fails only where the sentence differs; the list check fails wherever either list has an entry.
const statusDiffers = (s) => s.statusText !== s.dhAsLabelled;
const evalIgnores = (s) => notDh(s) && (s.part === "status" ? statusDiffers(s) : s.part === "findings" ? s.detect || s.dh > 0 : s.part === "both" ? statusDiffers(s) || s.detect || s.dh > 0 : false);
const BREAKS = {
  "missing-never": { file: R, old: '(typeof value === "string" && value.trim() === "")', neu: "false", also: [[R, "value === undefined || value === null || false", "false"]],
    what: "the missing-property rule never finds anything missing", fails: (s) => s.detect },
  "blank-string-present": { file: R, old: '(typeof value === "string" && value.trim() === "")', neu: "false",
    what: "an empty or blank string counts as present", fails: (s) => s.needs?.includes("blank") },
  "null-present": { file: R, old: "value === undefined || value === null || ", neu: "value === undefined || ",
    what: "a null (a rate or density never entered) counts as present", fails: (s) => s.needs?.includes("null") },
  "undefined-present": { file: R, old: "value === undefined || value === null || ", neu: "value === null || ",
    what: "an absent value (no existing/new status recorded) counts as present", fails: (s) => s.needs?.includes("undefined") },
  "first-finding-only": { file: R, old: "if (missing(e.props[r.property]))", neu: "if (missing(e.props[r.property]) && !findings.some((f) => f.requirement === r.id))",
    what: "only the first object missing a property is reported, the rest are dropped", fails: (s) => s.multi },
  "void-layers-checked": { file: R, old: 'w.layers.filter((l) => l.kind !== "void")', neu: "w.layers",
    what: "cavity layers are required to carry rates and densities too", fails: (s) => s.hasVoid && ["cost-estimate", "structural-mass"].includes(s.ruleSet) },
  "eval-ignores-rule-set": { file: R, old: "for (const r of ruleSet.requirements)", neu: "for (const r of RULE_SETS[0].requirements)",
    what: "evaluate() always applies the first rule set, whichever is selected", fails: (s) => evalIgnores(s) || s.switch },
  "choose-first": { file: P, old: "const next = RULE_SETS.find((r) => key(r) === value) ?? null;", neu: "const next = RULE_SETS[0];",
    what: "choosing any rule set selects the first one", fails: (s) => (notDh(s) && (s.part === "status" || s.part === "both" || s.detect || s.dh > 0)) || s.switch || ((s.choose || s.reload) && notDh(s)) },
  "selection-read-null": { file: R, old: "const raw = storage.getItem(IR_STORAGE_PREFIX + projectId);", neu: "const raw = null as string | null;",
    what: "the stored selection is never read back", fails: (s) => s.reload },
  "selection-write-noop": { file: R, old: "else storage.setItem(IR_STORAGE_PREFIX + projectId, JSON.stringify({ contract: IR_CONTRACT, projectId, ruleSet: ruleSet.id, version: ruleSet.version }));", neu: "else { /* no write */ }",
    what: "the chosen rule set is never stored", fails: (s) => s.reload || s.stored },
  "selection-stored-wrong": { file: R, old: "ruleSet: ruleSet.id, version: ruleSet.version", neu: "ruleSet: RULE_SETS[0].id, version: RULE_SETS[0].version",
    what: "the first rule set is stored whichever was chosen", fails: (s) => (s.reload || s.stored) && notDh(s) },
  "panel-says-pass": { file: P, old: "const result = selected ? evaluate(design, selected) : null;", neu: "const result = selected ? { ...evaluate(design, selected), passed: true } : null;",
    what: "the panel reports a pass although findings exist (the list is still rendered)", fails: (s) => (s.part === "status" || s.part === "both") && s.detect },
  "panel-hides-findings": { file: P, old: "{result.findings.length > 0 && <ul>", neu: "{false && <ul>",
    what: "the panel reports the count but does not list the findings", fails: (s) => (s.part === "findings" || s.part === "both") && s.detect },
};
if (breakName && !BREAKS[breakName]) throw Error("unknown break " + breakName + "; known: " + Object.keys(BREAKS).join(", "));
const B = breakName ? BREAKS[breakName] : null;

// --unit-only --break=<name>: the same break, run against the repository's own unit tests for this row (no browser): does the existing suite notice it?
if (process.argv.includes("--unit-only")) {
  const path = join(repoRoot, B.file), original = readFileSync(path), text = original.toString("utf8");
  let next = text; for (const [o, n] of [[B.old, B.neu], ...(B.also ?? []).filter(([f]) => f === B.file).map(([, o, n]) => [o, n])]) { if (next.split(o).length !== 2) throw Error("break pattern not found exactly once: " + o.slice(0, 80)); next = next.replace(o, n); }
  let result;
  try {
    writeFileSync(path, next);
    const r = execFileSync(process.execPath, ["--experimental-strip-types", "--test", "src/studio/architect/informationRequirements.test.ts"], { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).toString();
    result = { unitRed: false, said: (r.match(/# pass (\d+)/) ?? [])[0] ?? "" };
  } catch (e) { const out = String(e.stdout ?? "") + String(e.stderr ?? ""); result = { unitRed: true, said: (out.match(/^\u2716 (?!failing tests)(.+?) \(\d/m) ?? [])[1] ?? out.slice(0, 200) }; }
  finally { writeFileSync(path, original); }
  const restored = sha256(readFileSync(path)) === sha256(original) && git("hash-object", B.file) === git("rev-parse", "HEAD:" + B.file) && git("status", "--porcelain", "--", "src") === "";
  console.log(JSON.stringify({ break: breakName, what: B.what, ...result, restored }));
  process.exit(restored ? 0 : 2);
}

// --wrap=<name> -- <command...>: apply the break, wait until the dev server serves it, run the command (for example the earlier Q-05 journey with its own --expect-red), restore.
if (arg("wrap")) {
  const W = BREAKS[arg("wrap")]; if (!W) throw Error("unknown break for --wrap");
  const cmd = process.argv.slice(process.argv.indexOf("--") + 2) /* after "--" comes "node", then the script and its arguments */, path = join(repoRoot, W.file), original = readFileSync(path);
  const served = async () => (await fetch(base + W.file)).text();
  let next = original.toString("utf8"); for (const [o, n] of [[W.old, W.neu], ...(W.also ?? []).filter(([f]) => f === W.file).map(([, o, n]) => [o, n])]) { if (next.split(o).length !== 2) throw Error("break pattern not found exactly once: " + o.slice(0, 80)); next = next.replace(o, n); }
  const before = await served(); let broken = null, status = null;
  try {
    writeFileSync(path, next);
    for (let i = 0; i < 90; i++) { const b = await served(); if (b !== before) { broken = b; break; } await new Promise((r) => setTimeout(r, 500)); }
    if (broken === null) throw Error("the dev server did not serve the break");
    process.stdout.write(execFileSync(process.execPath, cmd, { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 })); status = 0;
  } catch (e) { status = e.status ?? 1; if (e.stdout) process.stdout.write(String(e.stdout)); if (e.stderr) process.stdout.write(String(e.stderr).slice(-600)); }
  finally {
    writeFileSync(path, original);
    for (let i = 0; i < 90; i++) { if ((await served()) !== broken) break; await new Promise((r) => setTimeout(r, 500)); }
  }
  const restored = sha256(readFileSync(path)) === sha256(original) && git("hash-object", W.file) === git("rev-parse", "HEAD:" + W.file) && git("status", "--porcelain", "--", "src") === "";
  console.log(JSON.stringify({ wrapped: arg("wrap"), what: W.what, command: cmd.join(" "), commandExit: status, restored }));
  process.exit(restored ? 0 : 2);
}

// ---------------------------------------------------------------------------------------------------------------------------------
const tag = red ? "-red-" + breakName : "";
const only = arg("only");
const resultPath = join(import.meta.dirname, `q05-independent-requirements${tag}.json`);
const sourcePaths = ["src/studio/architect/informationRequirements.ts", "src/studio/InformationRequirementsPanel.tsx", "src/studio/informationRequirements.css", "src/studio/ModelCheckPanel.tsx", "src/studio/architect/model.ts"];
const evidence = makeEvidence({ schema: "xray.q05.independent-requirements/v1", baseUrl: base, mode: red ? "red" : "green", repoRoot, sourcePaths });
evidence.oracle = { note: "the harness's own list of requirements and its own designs; nothing here is read back from the app's rule code", rules: RULES.map((r) => ({ id: r.id, label: r.label, requirements: r.reqs.map(([rid, cat, prop, label]) => ({ id: rid, category: cat, property: prop, label })) })),
  designF: Object.fromEntries(RULES.map((r) => [r.id, { status: HAND_F[r.id].status, missing: HAND_F[r.id].lines }])), completeDesign: HAND_COMPLETE };
const realShot = shotWriter({ packageDir, evidence, red, redDir: `runs-red-${breakName}` });
// A red run keeps only two captures per size (what the page showed under the break); a green run keeps them all.
const RED_KEEP = ["02-F-cost-estimate.png", "05-F-after-reload-alteration-record.png"];
const shot = (page, run, file, kind, locator) => (red && !RED_KEEP.includes(file) ? Promise.resolve() : realShot(page, run, file, kind, locator));

async function journey(browser, vp, baseUrl) {
  const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
  const step = (id, pass, text, meta = {}) => run.steps.push({ id, pass: !!pass, text: clean(text).slice(0, 900), meta });
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const section = page.locator('section[aria-label="Information requirements"]');
  const select = page.getByLabel("Information requirement rule set", { exact: true });
  const designKey = () => page.evaluate(() => Object.keys(localStorage).find((k) => /^xray:architect:v1:[^:]+$/.test(k)) ?? null);
  const stored = (key) => page.evaluate((k) => localStorage.getItem(k), key);
  const openChecks = async () => {
    await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(700);
    await page.getByRole("button", { name: "Review issues", exact: true }).first().click(); await page.waitForTimeout(2600);
    await section.waitFor({ timeout: 20000 });
    await section.scrollIntoViewIfNeeded();
  };
  const reload = async () => {
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200);
  };
  const choose = async (label) => {
    // As a person does it: click the list open, arrow keys to the option, Enter.
    const labels = await select.locator("option").allTextContents();
    const target = labels.indexOf(label), current = await select.evaluate((el) => el.selectedIndex);
    if (target < 0) return false;
    await select.click(); await page.waitForTimeout(250);
    for (let i = 0; i < Math.abs(target - current); i++) await page.keyboard.press(target > current ? "ArrowDown" : "ArrowUp");
    await page.keyboard.press("Enter"); await page.waitForTimeout(450);
    return (await select.evaluate((el) => el.selectedOptions[0]?.textContent)) === label;
  };
  const shown = () => section.evaluate((el) => ({
    chosen: el.querySelector("select")?.selectedOptions[0]?.textContent ?? "",
    result: el.querySelector("[data-ir-result]")?.getAttribute("data-ir-result") ?? null,
    status: (el.querySelector("[data-ir-result]")?.textContent ?? "").trim(),
    findings: [...el.querySelectorAll("li[data-ir-finding]")].map((li) => ({ requirement: li.dataset.irFinding, element: li.dataset.irElement, text: li.textContent })),
  }));
  const writeRecord = async (key, text) => { await page.evaluate(([k, t]) => localStorage.setItem(k, t), [key, text]); return (await stored(key)) === text; };
  let serial = 1;
  /** Choose rule set rs, read the screen, compare with my own evaluation of D. Returns what the screen said. */
  async function cell(id, rs, D, extraMeta = {}) {
    const chosen = await choose(rs.label), got = await shown(), e = expectFor(D, rs);
    const dh = expectFor(D, DH).lines.length;
    const meta = { cell: id, ruleSet: rs.id, detect: !e.pass, needs: e.needs, multi: e.multi, hasVoid: e.hasVoid, dh, statusText: e.status, dhAsLabelled: expectFor(D, DH).status.split(DH.label).join(rs.label), ...extraMeta };
    const wantList = e.lines.map((l) => `${l.rid}|${l.id}|${l.text}`), gotList = got.findings.map((f) => `${f.requirement}|${f.element}|${f.text}`);
    step(`${id}/status`, chosen && got.chosen === rs.label && got.result === (e.pass ? "pass" : "fail") && got.status === e.status,
      `chosen ${got.chosen}; screen: "${got.status}" [${got.result}]; my list: "${e.status}"`, { ...meta, part: "status" });
    const same = JSON.stringify(gotList) === JSON.stringify(wantList);
    const firstDiff = same ? "" : ` | first difference at ${gotList.findIndex((g, i) => g !== wantList[i])}: screen ${JSON.stringify(gotList.find((g, i) => g !== wantList[i]) ?? null)} against mine ${JSON.stringify(wantList.find((w, i) => w !== gotList[i]) ?? null)}`;
    step(`${id}/findings`, same, `${gotList.length} findings on screen, ${wantList.length} in my list${firstDiff}`, { ...meta, part: "findings" });
    return { got, e };
  }
  const section4 = async (id, D) => { const out = {}; for (const rs of RULES) out[rs.id] = await cell(`${id}/${rs.id}`, rs, D); return out; };
  const phase = async (name, fn) => { try { await fn(); step(`${name}/completed`, true, "the phase ran to its end", { phase: true }); } catch (error) { step(`${name}/completed`, false, "the phase stopped: " + error.message.split("\n")[0], { phase: true }); } };
  let baseRecord = null, key = null;

  // Phase 0: no design saved.
  await phase("phase-0", async () => {
    await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(700);
    await page.getByRole("button", { name: "Review issues", exact: true }).first().click(); await page.waitForTimeout(2600);
    const text = clean(await page.locator('section[aria-label="Design model check"]').innerText()).replace(/\s+/g, " ");
    step("0/no-design-no-rule-set-panel", /No architectural design is saved for this project yet, so there is nothing to check/.test(text) && (await section.count()) === 0, `model check: ${text.slice(0, 160)}; rule-set panels on the page: ${await section.count()}`);
  });

  // Setup: the demonstration design, as the app saved it.
  await phase("setup", async () => {
    await openDesignWithDemonstration(page);
    key = await designKey(); baseRecord = JSON.parse(await stored(key));
    step("setup/the-app-saved-the-demonstration-design", baseRecord.walls.length === 5 && baseRecord.openings.length === 3 && baseRecord.slabs.length === 1 && baseRecord.roofs.length === 1,
      `${baseRecord.walls.length} walls, ${baseRecord.openings.length} openings, ${baseRecord.slabs.length} slab, ${baseRecord.roofs.length} roof; id ${baseRecord.id}`);
  });
  if (!baseRecord) { await context.close(); return; }
  const selectionKey = "xray:information-requirements:v1:" + baseRecord.id;

  // Phase A: design F.
  const F = designF(baseRecord);
  await phase("A", async () => {
    const text = toRecord(baseRecord, F, serial++);
    await writeRecord(key, text); await reload();
    step("A/the-stored-design-is-the-one-I-wrote", (await stored(key)) === text, `stored ${(await stored(key))?.length} bytes against ${text.length} written`);
    await openChecks();
    const modelCheck = clean(await page.locator('section[aria-label="Design model check"] > p').first().innerText()).replace(/\s+/g, " ");
    step("A/the-geometry-check-is-quiet-about-my-design", /^No problems found in 5 walls and 2 rooms\. Also checked: 4 slabs and 1 roof\./.test(modelCheck), modelCheck.slice(0, 200));
    const first = await shown();
    step("A/no-rule-set-is-chosen-at-first", first.chosen === "None selected" && first.result === null && first.findings.length === 0, JSON.stringify(first));
    const sigs = [];
    for (const rs of RULES) {
      const { got } = await cell(`A/${rs.id}`, rs, F);
      const sel = JSON.parse((await stored(selectionKey)) ?? "null");
      step(`A/${rs.id}/choose-and-stored`, got.chosen === rs.label && sel?.ruleSet === rs.id && sel?.version === 1 && sel?.projectId === baseRecord.id,
        `screen chose ${got.chosen}; stored selection ${JSON.stringify(sel)}`, { ruleSet: rs.id, choose: true, stored: true });
      sigs.push(sigOf(got.result, got.status, got.findings.map((f) => f.requirement + "@" + f.element)));
      const file = { "design-handover": "01-F-design-handover.png", "cost-estimate": "02-F-cost-estimate.png", "alteration-record": "03-F-alteration-record.png", "structural-mass": "04-F-structural-mass.png" }[rs.id];
      await section.scrollIntoViewIfNeeded(); await shot(page, vp.name, file, `design F under ${rs.label}: the screen's own findings`);
    }
    step("A/switching-the-rule-set-changes-the-result", new Set(sigs).size === 4, `signatures (count|named objects) of the four switches: ${sigs.map((s) => s.slice(0, 40)).join(" // ")}`, { detect: true, switch: true });
  });
  // Reload keeps the selection (the last choice was Structural mass; then Alteration record).
  const afterReload = async (id, rs, D) => {
    await reload(); await openChecks();
    const kept = await shown();
    const e = expectFor(D, rs);
    step(`${id}/the-chosen-rule-set-is-kept-after-a-reload`, kept.chosen === rs.label, `after the reload the chooser reads "${kept.chosen}" (chosen before: ${rs.label})`, { reload: true, ruleSet: rs.id });
    step(`${id}/the-result-is-kept-after-a-reload`, kept.status === e.status && JSON.stringify(kept.findings.map((f) => f.element)) === JSON.stringify(e.lines.map((l) => l.id)),
      `screen: "${kept.status}" with ${kept.findings.length} findings; my list: "${e.status}"`, { reload: true, ruleSet: rs.id, part: "both", detect: !e.pass, needs: e.needs, multi: e.multi, hasVoid: e.hasVoid, dh: expectFor(D, DH).lines.length, statusText: e.status, dhAsLabelled: expectFor(D, DH).status.split(DH.label).join(rs.label) });
  };
  await phase("reload-1", async () => { await afterReload("reload-1", SM, F); });
  await phase("reload-2", async () => {
    await choose(AR.label); await afterReload("reload-2", AR, F);
    await section.scrollIntoViewIfNeeded(); await shot(page, vp.name, "05-F-after-reload-alteration-record.png", "after a reload: Alteration record v1 is still chosen and still names its seven objects");
  });

  // Phase B: type the Drawing revision in the Design inspector.
  await phase("B", async () => {
    await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
    const field = page.getByLabel("Drawing revision", { exact: true });
    await field.scrollIntoViewIfNeeded(); await field.click(); await page.keyboard.type("C"); await page.keyboard.press("Enter"); await page.waitForTimeout(1000);
    const rec = JSON.parse(await stored(key));
    step("B/the-typed-revision-is-saved", rec.designRevision === "C" && rec.slabs.length === 4 && rec.slabs[2].material === "   ", `stored designRevision "${rec.designRevision}", ${rec.slabs.length} slabs, slab C material "${rec.slabs[2].material}"`);
    await openChecks();
    const D = apply(F, "revisionTyped");
    const out = await section4("B", D);
    const dh = out["design-handover"];
    step("B/typing-the-revision-removes-exactly-that-one-finding", dh.got.findings.length === 2 && dh.got.findings.every((f) => /^Slab [BC]:/.test(f.text)) && !dh.got.findings.some((f) => /drawing revision/.test(f.text)),
      `Design handover now: "${dh.got.status}" naming ${dh.got.findings.map((f) => f.text.split(":")[0]).join(", ")}`, { detect: true, needs: ["blank"], ruleSet: "design-handover", multi: true, hasVoid: true, dh: 2, part: "findings" });
    await choose(DH.label); await section.scrollIntoViewIfNeeded(); await shot(page, vp.name, "06-B-typed-revision-design-handover.png", "after the Drawing revision was typed: Design handover v1 names only the two slabs");
    await choose(SM.label);
  });
  await phase("reload-3", async () => { await afterReload("reload-3", SM, apply(F, "revisionTyped")); });

  // Phase C: the complete design.
  const C = complete(baseRecord);
  await phase("C", async () => {
    const text = toRecord(baseRecord, C, serial++);
    step("C/the-complete-design-is-stored", await writeRecord(key, text), "written to the project's stored design");
    await page.waitForTimeout(2800);
    await section4("C", C);
    await choose(CE.label); await section.scrollIntoViewIfNeeded(); await shot(page, vp.name, "07-C-complete-cost-estimate-passes.png", "the complete design under Cost estimate v1: passes, 22 properties in 10 elements");
  });

  // Phase D: one defect at a time on the complete design.
  const DEFECTS = [
    ["slab-C-material-blank", ["slabCBlank"]], ["south-wall-status-removed", ["southWallStatus"]], ["board-rate-removed", ["boardRateNone"]], ["west-density-removed", ["westDensityNone"]],
    ["roof-status-removed", ["roofStatus"]], ["door-D02-status-removed", ["doorD02Status"]], ["two-slabs-same-name-no-material", ["sameNameSlabs"]],
  ];
  await phase("D", async () => {
    for (const [name, muts] of DEFECTS) {
      const D = apply(C, ...muts);
      await writeRecord(key, toRecord(baseRecord, D, serial++)); await page.waitForTimeout(2800);
      for (const rs of RULES) {
        await cell(`D/${name}/${rs.id}`, rs, D);
        if (name === "slab-C-material-blank" && rs === CE) { await section.scrollIntoViewIfNeeded(); await shot(page, vp.name, "08-D-slab-C-blank-cost-estimate.png", "one slab material blank: Cost estimate v1 names that one slab"); }
        if (name === "slab-C-material-blank" && rs === AR) { await section.scrollIntoViewIfNeeded(); await shot(page, vp.name, "09-D-slab-C-blank-alteration-record-passes.png", "the same defect under Alteration record v1: passes, which asks for no slab material"); }
        if (name === "two-slabs-same-name-no-material" && rs === DH) { await section.scrollIntoViewIfNeeded(); await shot(page, vp.name, "10-D-two-slabs-same-name.png", "two slabs both named Slab X: two findings, one for each"); }
      }
    }
  });

  // Phase E: an empty design.
  await phase("E", async () => {
    const D = designEmpty(baseRecord);
    await writeRecord(key, toRecord(baseRecord, D, serial++)); await page.waitForTimeout(2800);
    await section4("E", D);
  });

  // Phase H: a huge design.
  await phase("H", async () => {
    const D = designHuge(baseRecord);
    await writeRecord(key, toRecord(baseRecord, D, serial++));
    await page.waitForFunction(() => /Also checked: 300 slabs/.test(document.querySelector('section[aria-label="Design model check"] > p')?.textContent ?? ""), null, { timeout: 40000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const started = Date.now();
    await cell("H/design-handover", DH, D);
    const out = await cell("H/cost-estimate", CE, D);
    step("H/the-list-renders-in-a-few-seconds", Date.now() - started < 20000, `${out.got.findings.length} findings read in ${Date.now() - started} ms`, { huge: true });
    await section.scrollIntoViewIfNeeded(); await shot(page, vp.name, "11-H-huge-cost-estimate.png", "a design of 400 walls and 300 slabs under Cost estimate v1: the count and the start of 1,500 findings");
  });

  const unexpected = errors.filter((e) => !/Failed to load resource/.test(e));
  step("no-unexpected-browser-errors", unexpected.length === 0, unexpected.slice(0, 3).join(" | "));
  await context.close();
}

// ---------------------------------------------------------------------------------------------------------------------------------
let browser = null, failure = null, breakInfo = null, original = null, servedBroken = null;
const servedBody = async (file) => (await fetch(base + file)).text();
const waitServed = async (file, test, what) => { for (let i = 0; i < 90; i++) { if (test(await servedBody(file))) return; await new Promise((r) => setTimeout(r, 500)); } throw Error("the dev server did not serve " + what + " within 45 s"); };
try {
  if (B) {
    const path = join(repoRoot, B.file);
    original = readFileSync(path);
    const text = original.toString("utf8");
    const edits = [[B.old, B.neu], ...(B.also ?? []).filter(([f]) => f === B.file).map(([, o, n]) => [o, n])];
    let next = text;
    for (const [o, n] of edits) { if (next.split(o).length !== 2) throw Error("break pattern not found exactly once in " + B.file + ": " + o.slice(0, 80)); next = next.replace(o, n); }
    const before = await servedBody(B.file);
    breakInfo = { name: breakName, what: B.what, file: B.file, originalSha256: sha256(original), brokenSha256: sha256(Buffer.from(next, "utf8")), blobBefore: git("hash-object", B.file), headBlob: git("rev-parse", "HEAD:" + B.file) };
    if (breakInfo.blobBefore !== breakInfo.headBlob) throw Error("the file to break is not the committed one: " + JSON.stringify(breakInfo));
    writeFileSync(path, next);
    await waitServed(B.file, (body) => body !== before, "the broken " + B.file); servedBroken = await servedBody(B.file);
    evidence.break = breakInfo;
  }
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  const list = viewports.filter((v) => !only || v.name.startsWith(only));
  await Promise.all(list.map((vp) => journey(browser, vp, base).catch((error) => { evidence.runs.push({ name: vp.name, viewport: vp, steps: [{ id: "journey-crashed", pass: false, text: clean(error.message).slice(0, 500), meta: {} }] }); })));
  evidence.runs.sort((a, b) => a.name.localeCompare(b.name));
} catch (error) { failure = error; }
finally {
  await browser?.close();
  if (B && original) {
    writeFileSync(join(repoRoot, B.file), original);
    try { const restoredSha = sha256(readFileSync(join(repoRoot, B.file)));
      await waitServed(B.file, (body) => body !== servedBroken, "the restored " + B.file);
      evidence.break = { ...(breakInfo ?? {}), restoredSha256: restoredSha, restoredEqualsOriginal: restoredSha === sha256(original), blobAfter: git("hash-object", B.file), blobEqualsHead: git("hash-object", B.file) === git("rev-parse", "HEAD:" + B.file),
        gitDiffSrcEmpty: git("status", "--porcelain", "--", "src") === "" };
    } catch (e) { evidence.break = { ...(breakInfo ?? {}), restoreError: e.message }; }
  }
}
evidence.sourceAtEnd = git("status", "--porcelain", "--", ...sourcePaths);
const runsFlat = evidence.runs.map((r) => ({ name: r.name, steps: r.steps }));
const summary = runsFlat.map((r) => `${r.name}: ${r.steps.filter((s) => s.pass).length}/${r.steps.length} pass`).join("; ");
let ok;
if (!red) {
  const failed = runsFlat.flatMap((r) => r.steps.filter((s) => !s.pass).map((s) => `${r.name}: ${s.id}: ${s.text}`));
  ok = !failure && failed.length === 0 && evidence.source.changes === "" && evidence.sourceAtEnd === "";
  if (failed.length) failure = Error(failed.slice(0, 8).join(" || ") + (failed.length > 8 ? ` || and ${failed.length - 8} more` : ""));
  else if (!failure && !ok) failure = Error("the source changed during the green run: " + evidence.sourceAtEnd);
} else {
  const report = {};
  for (const r of runsFlat) {
    const expected = r.steps.filter((s) => B.fails(s.meta ?? {})).map((s) => s.id).sort(), failed = r.steps.filter((s) => !s.pass).map((s) => s.id).sort();
    report[r.name] = { checks: r.steps.length, expectedToFail: expected.length, failed: failed.length, missingFromFailed: expected.filter((x) => !failed.includes(x)), unexpectedFailed: failed.filter((x) => !expected.includes(x)) };
  }
  evidence.red = { break: breakName, what: B.what, perViewport: report };
  const restoredOk = evidence.break?.restoredEqualsOriginal === true && evidence.break?.blobEqualsHead === true && evidence.break?.gitDiffSrcEmpty === true;
  evidence.redValid = !failure && restoredOk && Object.values(report).length === (only ? 1 : viewports.length) && Object.values(report).every((v) => v.expectedToFail > 0 && v.missingFromFailed.length === 0 && v.unexpectedFailed.length === 0);
  ok = evidence.redValid;
  failure = Error(`${breakName}: ${Object.entries(report).map(([n, v]) => `${n}: ${v.failed} failed, ${v.expectedToFail} expected, missing ${v.missingFromFailed.length}, unexpected ${v.unexpectedFailed.length}`).join("; ")}; restored ${restoredOk}`);
}
finish(evidence, resultPath, failure);
if (red) {
  console.log(`${ok ? "RED AS EXPECTED" : "RED NOT AS EXPECTED"} ${failure.message}`);
  if (!ok) for (const [n, v] of Object.entries(evidence.red?.perViewport ?? {})) { console.log(n, "missing from failed:", v.missingFromFailed.slice(0, 12), "unexpected:", v.unexpectedFailed.slice(0, 12)); }
  process.exitCode = ok ? 0 : 1;
} else if (!ok) { console.error("FAIL " + summary + "\n" + evidence.failure); process.exitCode = 1; }
else console.log(`Q-05 independent PASS: ${summary}; ${evidence.screenshots.length} captures`);
