// T-14 probe: random batch operations against the real store, then walk the whole history back and forward.
// Run: node --experimental-strip-types proof/growth/2026-11-06-t14-batch-restore/probe/fuzz-batch-undo.mjs [seeds] [ops]
// Invariants, checked after EVERY step against an independent timeline of canonical snapshots (not the app's own totals):
//  1. a refused operation changes nothing at all (atomic refuse);
//  2. undo of step k gives exactly the state before step k (runs, gates, drawing items, takeoff items in order, assignments as a set);
//  3. redo gives exactly the state after step k.
import { createUnverifiedCalibration } from "../../../../src/studio/calibration.ts";
import { createDefaultJob } from "../../../../src/studio/domain.ts";
import { useStudio } from "../../../../src/studio/store.ts";
import { verifiedPlanRuntime } from "../../../../src/studio/testPlanRuntime.ts";
import { listTakeoffMeasurements } from "../../../../src/studio/takeoffItems.ts";

const SEEDS = Number(process.argv[2] ?? 30), OPS = Number(process.argv[3] ?? 60);
const SHA = "d".repeat(64);
const provenance = { method: "test", evidence: "Supplied for this test.", documentId: "doc-test", sourceSha256: SHA };
const S = () => useStudio.getState();

function fresh() {
  const job = createDefaultJob("2026-09-04T00:00:00.000Z");
  job.documents[0] = { ...job.documents[0], id: "doc-test", pageCount: 2, source: "web", sha256: SHA };
  job.activeDocumentId = "doc-test";
  job.calibrations = [0, 1].map((sheet) => ({ ...createUnverifiedCalibration(sheet), coordinateSpace: "source-page-v1" }));
  useStudio.setState({
    job, ...verifiedPlanRuntime(job), sheet: 0, currentCalibration: job.calibrations[0], scaleM: 1,
    calibrationCapture: null, calibrationError: null, traceError: null, takeoffItemError: null, historyNote: null,
    pending: [], markups: [], selectedRunId: null, selectedGateId: null, selectedAreaId: null,
    selectedVertexIndex: null, multiSelectedIds: [], tool: "none", traceUndoStack: [], traceRedoStack: [],
    projectWriteStale: false, persistenceRecoveryBlocked: false,
  });
  S().ingestCalibrationCandidate({ id: "declared", source: "declared", metresPerUnit: 0.5, confidence: 0.95, provenance });
  S().lockCurrentCalibration();
  const run = (points) => { S().setTool("length"); for (const [x, y] of points) S().addPoint({ x, y }); S().commitPending(); S().setTool("none"); };
  const marker = (x, y) => { S().setTool("marker"); S().addPoint({ x, y }); S().setTool("none"); };
  const area = (pts) => { S().setTool("area"); for (const [x, y] of pts) S().addPoint({ x, y }); S().commitPending(); S().setTool("none"); };
  run([[0, 0], [100, 0], [200, 0]]); run([[0, 50], [100, 50], [100, 120]]); run([[0, 200], [80, 200]]); run([[300, 0], [300, 90], [380, 90]]);
  marker(10, 300); marker(60, 300); marker(110, 300);
  area([[0, 400], [100, 400], [100, 500], [0, 500]]); area([[200, 400], [300, 400], [300, 450], [200, 450]]);
  S().selectRun(S().job.runs[0].id); S().setTool("count"); S().addPoint({ x: 50, y: 0 }); S().setTool("none");
  S().selectRun(S().job.runs[3].id); S().setTool("count"); S().addPoint({ x: 300, y: 40 }); S().setTool("none");
  S().clearSelection();
  S().addTakeoffItem({ name: "Fence", kind: "length" }); S().addTakeoffItem({ name: "Rail", kind: "length" });
  S().addTakeoffItem({ name: "Posts", kind: "count" }); S().addTakeoffItem({ name: "Slab", kind: "area" });
  useStudio.setState({ traceUndoStack: [], traceRedoStack: [], traceError: null, takeoffItemError: null });
}

const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const key = (a) => `${a.entityType}:${a.entityId}`;
/** A restored run or gate gets a higher revision counter (the optimistic-concurrency number); its content is what must come back. */
const noRev = ({ revision: _revision, ...rest }) => rest;
/** Canonical view of everything a batch can touch. Revision counters and timestamps of the JOB are left out on purpose: undo appends a revision. */
function view() {
  const job = S().job;
  const live = new Set([...job.runs.map((r) => `run:${r.id}`), ...job.gates.map((g) => `gate:${g.id}`)]);
  for (const a of job.annotations ?? []) { live.add(`${a.kind === "area" ? "area" : a.kind === "marker" ? "marker" : "sketch"}:${a.id}`); if (a.kind === "area") live.add(`perimeter:${a.id}`); }
  const items = job.takeoffItems ?? [];
  const itemIds = new Set(items.map((i) => i.id));
  return JSON.stringify({
    runs: [...job.runs].map(noRev).sort(byId), gates: [...job.gates].map(noRev).sort(byId), annotations: [...(job.annotations ?? [])].map(noRev).sort(byId), items,
    // Only assignments that are in force (a live measurement and an existing item); an orphan left behind by a deletion is not "the state".
    assignments: (job.takeoffAssignments ?? []).filter((a) => live.has(key(a)) && itemIds.has(a.itemId)).sort((a, b) => (key(a) < key(b) ? -1 : 1)),
  });
}
/** The raw stored lists, orphans included. */
const raw = () => JSON.stringify({ a: [...(S().job.takeoffAssignments ?? [])].sort((a, b) => (key(a) < key(b) ? -1 : 1)), i: S().job.takeoffItems });

let seed = 1; const next = (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
const pick = (list) => list[next(list.length)];
const refs = () => listTakeoffMeasurements(S().job, { sourceReady: true }).map((m) => ({ entityType: m.entityType, entityId: m.entityId, kind: m.kind }));
const plain = ({ entityType, entityId }) => ({ entityType, entityId });
const classification = () => pick([null, { nodeKey: "k-b2", hierarchyId: "H", pathAtBinding: "B > B.2", boundAt: "2026-10-29T00:00:00.000Z" }, { nodeKey: "k-b3", hierarchyId: "H", pathAtBinding: "B > B.3", boundAt: "2026-10-29T00:00:00.000Z" }]);

const OPS_LIST = {
  bulkAssignSameKind() { const items = S().job.takeoffItems ?? []; if (!items.length) return null; const item = pick(items); const t = refs().filter((r) => r.kind === item.kind).filter(() => next(2)); if (!t.length) return null; return () => S().bulkAssignTakeoff(t.map(plain), item.id); },
  bulkAssignMixedMaybeRefused() { const items = S().job.takeoffItems ?? []; if (!items.length) return null; const t = refs().filter(() => next(3) === 0); if (!t.length) return null; const item = pick(items); return () => S().bulkAssignTakeoff(t.map(plain), item.id); },
  bulkUnassign() { const t = refs().filter(() => next(3) === 0); if (!t.length) return null; return () => S().bulkAssignTakeoff(t.map(plain), null); },
  bulkAssignDuplicate() { const r = refs(); if (!r.length) return null; const one = r[0]; const item = (S().job.takeoffItems ?? []).find((i) => i.kind === one.kind); if (!item) return null; return () => S().bulkAssignTakeoff([plain(one), plain(one)], item.id); },
  bulkClassify() { const ids = (S().job.takeoffItems ?? []).filter(() => next(2)).map((i) => i.id); if (!ids.length) return null; const c = classification(); return () => S().bulkClassifyTakeoffItems(ids, c); },
  reclassify() { const ids = (S().job.takeoffItems ?? []).filter(() => next(2)).map((i) => i.id); if (!ids.length) return null; const field = pick(["trade", "workPackage"]); const to = pick([null, "Carpentry", "carpentry", "Roofing", "WP-1"]); return () => S().reclassifyTakeoffItems(ids, { field, to }); },
  renameGroup() { const items = S().job.takeoffItems ?? []; const withTrade = items.filter((i) => i.trade); if (!withTrade.length) return null; const t = pick(withTrade).trade; const ids = items.filter((i) => i.trade === t).map((i) => i.id); const to = pick(["Joinery", "Fencing", "Roofing"]); return () => S().reclassifyTakeoffItems(ids, { field: "trade", to }); },
  removeItem() { const items = S().job.takeoffItems ?? []; if (!items.length) return null; const it = pick(items); return () => S().removeTakeoffItem(it.id); },
  addItem() { const n = (S().job.takeoffItems ?? []).length; const kind = pick(["length", "count", "area"]); return () => (S().addTakeoffItem({ name: `Item ${n}-${next(1000)}`, kind }) !== null); },
  singleAssign() { const items = S().job.takeoffItems ?? []; const r = refs(); if (!items.length || !r.length) return null; const m = pick(r); const it = items.filter((i) => i.kind === m.kind); const to = it.length && next(4) ? pick(it).id : null; return () => S().assignTakeoffItem(m.entityType, m.entityId, to); },
  editItem() { const items = S().job.takeoffItems ?? []; if (!items.length) return null; const it = pick(items); const patch = pick([{ wastePercent: next(20) }, { name: `Renamed ${next(1000)}` }, { note: "n" + next(9) }]); return () => S().updateTakeoffItem(it.id, patch); },
  deleteGroup() { const job = S().job; const ids = [...job.runs.map((r) => r.id), ...job.gates.map((g) => g.id), ...(job.annotations ?? []).map((a) => a.id)].filter(() => next(4) === 0); if (!ids.length) return null; return () => { S().clearSelection(); ids.forEach((id) => S().toggleMultiSelect(id)); const before = S().traceUndoStack.length; S().removeSelection(); return S().traceUndoStack.length > before; }; },
  splitRun() { const r = S().job.runs.find((x) => x.points.length >= 3); if (!r) return null; return () => { const before = S().traceUndoStack.length; S().splitRun(r.id, 1); return S().traceUndoStack.length > before && S().traceError === null; }; },
};

let totalSteps = 0; const failures = [];
const diff = (a, b) => { const x = JSON.parse(a), y = JSON.parse(b); const out = []; for (const k of Object.keys(x)) { const sx = JSON.stringify(x[k]), sy = JSON.stringify(y[k]); if (sx !== sy) { if (Array.isArray(x[k]) && k !== "items") { const ids = (v) => new Map(v.map((e) => [e.id ?? `${e.entityType}:${e.entityId}`, JSON.stringify(e)])); const A = ids(x[k]), B = ids(y[k]); const onlyA = [...A.keys()].filter((i) => !B.has(i)), onlyB = [...B.keys()].filter((i) => !A.has(i)), changed = [...A.keys()].filter((i) => B.has(i) && A.get(i) !== B.get(i)); out.push({ part: k, onlyInFirst: onlyA, onlyInSecond: onlyB, changed: changed.map((i) => ({ id: i, first: A.get(i), second: B.get(i) })) }); } else out.push({ part: k, first: sx.slice(0, 600), second: sy.slice(0, 600) }); } } return out; };
let lastDiff = null;
const note = (seedN, step, what, extra) => failures.push({ seed: seedN, step, what, extra, ...(process.env.DEBUG && lastDiff ? { diff: lastDiff } : {}) });

for (let s = 1; s <= SEEDS; s += 1) {
  seed = s * 7919; fresh();
  const timeline = [view()]; let pos = 0; const names = [];
  for (let step = 0; step < OPS; step += 1) {
    const roll = next(10);
    if (roll === 0 && pos > 0) { S().undoTrace(); pos -= 1; if (view() !== timeline[pos]) { lastDiff = diff(timeline[pos], view()); note(s, step, "undo does not restore the state before its step", names[pos]); } continue; }
    if (roll === 1 && pos < timeline.length - 1) { S().redoTrace(); pos += 1; if (view() !== timeline[pos]) { lastDiff = diff(timeline[pos], view()); note(s, step, "redo does not give the state after its step", names[pos - 1]); } continue; }
    const name = pick(Object.keys(OPS_LIST)); const op = OPS_LIST[name](); if (!op) continue;
    const beforeView = view(), beforeRaw = raw(), depth = S().traceUndoStack.length, jobBefore = S().job;
    useStudio.setState({ takeoffItemError: null, traceError: null });
    try { op(); } catch (e) { note(s, step, "operation threw", `${name}: ${e}`); }
    const grew = S().traceUndoStack.length > depth;
    if (!grew) {
      if (view() !== beforeView) note(s, step, "a refused or empty operation changed the state", name);
      if (S().job !== jobBefore && raw() !== beforeRaw) note(s, step, "a refused or empty operation changed the stored lists", name);
      continue;
    }
    totalSteps += 1;
    timeline.length = pos + 1; names.length = pos; names[pos] = name;
    timeline.push(view()); pos += 1;
  }
  const end = pos; let p = pos;
  while (S().traceUndoStack.length) { S().undoTrace(); p -= 1; if (p >= 0 && view() !== timeline[p]) { lastDiff = diff(timeline[p], view()); note(s, "walk-back", `undo to ${p}`, names[p]); break; } }
  while (S().traceRedoStack.length) { S().redoTrace(); p += 1; if (p <= end && view() !== timeline[p]) { lastDiff = diff(timeline[p], view()); note(s, "walk-forward", `redo to ${p}`, names[p - 1]); break; } }
}
const groups = {};
for (const f of failures) { const g = `${f.extra} / ${f.what} / ${(f.diff ?? []).map((d) => d.part).join("+") || "?"}`; groups[g] = (groups[g] ?? 0) + 1; }
console.log(JSON.stringify({ seeds: SEEDS, opsPerSeed: OPS, stepsRecorded: totalSteps, failures: failures.length, groups, first: process.env.DEBUG ? failures.slice(0, Number(process.env.DEBUG) || 3) : undefined }, null, 1));
process.exitCode = failures.length ? 1 : 0;
