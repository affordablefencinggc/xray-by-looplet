import assert from "node:assert/strict";
import { test } from "node:test";
import { federationAlignmentSummary, transformFederatedPoint, validateFederationMembers, type FederationMember } from "./modelFederation.ts";

const bounds = { min: [0, 0, 0] as [number, number, number], max: [2, 1, 4] as [number, number, number] };
function member(id: string, origin: [number, number, number], rotationDeg: [number, number, number] = [0, 0, 0]): FederationMember {
  return { id, name: id, version: "rev-A", discipline: "Architecture", units: "m", origin, rotationDeg, bounds };
}

test("federation transforms local points by explicit rotation then shared-coordinate origin", () => {
  const model = member("services", [10, 2, 20], [0, 90, 0]);
  assert.deepEqual(transformFederatedPoint([1, 0, 0], model).map(value => Math.round(value * 1e6) / 1e6), [10, 2, 19]);
});

test("federation summary shows origin, rotation and transformed bounds for both models", () => {
  const architecture = member("architecture", [0, 0, 0]);
  const services = member("services", [10, 1, 20], [0, 90, 0]);
  const summary = federationAlignmentSummary(architecture, services);
  assert.deepEqual(summary.originDelta, [10, 1, 20]);
  assert.deepEqual(summary.rotationDeltaDeg, [0, 90, 0]);
  assert.deepEqual(summary.members.map(item => item.id), ["architecture", "services"]);
  assert.deepEqual(summary.members[1]?.bounds.min, [10, 1, 18]);
  assert.deepEqual(summary.members[1]?.bounds.max, [14, 2, 20]);
});

test("federation requires two uniquely identified models with typed version and discipline", () => {
  assert.equal(validateFederationMembers([member("a", [0, 0, 0]), member("b", [0, 0, 0])]).length, 2);
  assert.throws(() => validateFederationMembers([member("a", [0, 0, 0])]), /exactly two/i);
  assert.throws(() => validateFederationMembers([member("a", [0, 0, 0]), member("a", [1, 0, 0])]), /different identities/i);
  assert.throws(() => validateFederationMembers([{ ...member("a", [0, 0, 0]), version: " " }, member("b", [0, 0, 0])]), /version/i);
  assert.throws(() => validateFederationMembers([{ ...member("a", [0, 0, 0]), discipline: " " }, member("b", [0, 0, 0])]), /discipline/i);
});

// R-12 (w-services, 2026-10-29): whole meshes placed in the shared frame, the relation of two placed extents, and a saved alignment that
// keeps each model's identity and reports when a loaded model is no longer the one that was aligned.
import { createFederationRecord, federationExtentRelation, federationMemberState, federationStorageKey, placeFederatedPositions, readFederationRecord, writeFederationRecord, FEDERATION_DISCIPLINES, type FederationRecordMember } from "./modelFederation.ts";
import { federatedMeshData } from "./federatedScene.ts";

test("R-12: a whole vertex array is placed exactly as each point is, including units", () => {
  const placed = member("structure", [40, 0, -5], [10, 90, 0]);
  const points: [number, number, number][] = [[0, 0, 0], [1, 2, 3], [-4.5, 0.25, 7]];
  const many = placeFederatedPositions(points.flat(), placed);
  points.forEach((point, index) => {
    const one = transformFederatedPoint(point, placed);
    for (let axis = 0; axis < 3; axis++) assert.ok(Math.abs(many[index * 3 + axis]! - one[axis]!) < 1e-5, `point ${index} axis ${axis}`);
  });
  const millimetres = placeFederatedPositions([1000, 0, 0], { ...member("mm-model", [1, 0, 0]), units: "mm" });
  assert.deepEqual([...millimetres], [2, 0, 0]);
  assert.throws(() => placeFederatedPositions([1, 2], placed), /whole x, y, z/);
});

test("R-12: a model's mesh is placed as one array with its own index offsets, and its placed bounds are reported", () => {
  const model = { objects: [
    { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] },
    { positions: [0, 0, 2, 2, 0, 2, 0, 3, 2], indices: [2, 1, 0] },
  ] };
  const data = federatedMeshData(model, member("b", [10, 0, 0], [0, 90, 0]));
  assert.equal(data.vertexCount, 6);
  assert.deepEqual([...data.indices], [0, 1, 2, 5, 4, 3]);
  // A 90 degree turn about Y sends +X to -Z and +Z to +X; then the origin moves it 10 m along X.
  const round = (values: readonly number[]) => values.map(value => Math.round(value * 1e6) / 1e6);
  assert.deepEqual(round(data.bounds.min), [10, 0, -2]);
  assert.deepEqual(round(data.bounds.max), [12, 3, 0]);
  assert.throws(() => federatedMeshData({ objects: [{ positions: [0, 0, 0], indices: [1] }] }, member("bad", [0, 0, 0])), /index outside/);
});

test("R-12: two placed extents report their overlap, or the gap between them axis by axis", () => {
  const a = { min: [0, 0, 0] as [number, number, number], max: [10, 5, 8] as [number, number, number] };
  assert.deepEqual(federationExtentRelation(a, { min: [8, 0, 2], max: [20, 4, 6] }), { overlaps: true, overlap: [2, 4, 4], gap: [0, 0, 0] });
  assert.deepEqual(federationExtentRelation(a, { min: [13, 0, 0], max: [20, 5, 8] }), { overlaps: false, overlap: [0, 5, 8], gap: [3, 0, 0] });
});

const recordMember = (modelId: string, sceneSha256: string, over: Partial<FederationRecordMember> = {}): FederationRecordMember => ({
  modelId, title: modelId, sourceSha256: "a".repeat(64), sceneSha256, version: "rev-A", discipline: "Architecture", units: "m", origin: [0, 0, 0], rotationDeg: [0, 0, 0], ...over });
function storage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value), map };
}

test("R-12: a saved alignment keeps each model's identity, reads back for its project, and says which model changed", () => {
  const record = createFederationRecord("job-1", [recordMember("designed", "1".repeat(64)), recordMember("caroline", "2".repeat(64), { discipline: "Structure", origin: [40, 0, 0], rotationDeg: [0, 90, 0] })], "2026-10-29T10:00:00.000Z");
  const store = storage();
  assert.equal(readFederationRecord(store, "job-1"), null);
  assert.equal(writeFederationRecord(store, record), true);
  const back = readFederationRecord(store, "job-1")!;
  assert.deepEqual(back, record);
  assert.equal(federationMemberState(back.members[0], { modelId: "designed", sceneSha256: "1".repeat(64) }), "matches");
  assert.equal(federationMemberState(back.members[0], { modelId: "designed", sceneSha256: "9".repeat(64) }), "model-changed");
  assert.equal(federationMemberState(back.members[1], { modelId: "crown-wharf", sceneSha256: "2".repeat(64) }), "different-model");
  assert.ok(FEDERATION_DISCIPLINES.includes("Structure"));
});

test("R-12: the saved alignment is refused when it is unreadable or another project's, and is never overwritten then", () => {
  const record = createFederationRecord("job-1", [recordMember("designed", "1".repeat(64)), recordMember("caroline", "2".repeat(64))], "2026-10-29T10:00:00.000Z");
  const key = federationStorageKey("job-1");
  const damaged = storage({ [key]: "{not json" });
  assert.throws(() => readFederationRecord(damaged, "job-1"), /not valid JSON/);
  assert.equal(writeFederationRecord(damaged, record), false);
  assert.equal(damaged.map.get(key), "{not json");
  const foreign = storage({ [key]: JSON.stringify({ ...record, projectId: "job-2" }) });
  assert.throws(() => readFederationRecord(foreign, "job-1"), /different project/);
  assert.equal(writeFederationRecord(foreign, record), false);
  assert.throws(() => createFederationRecord("job-1", [recordMember("same", "1".repeat(64)), recordMember("same", "2".repeat(64))], "2026-10-29T10:00:00.000Z"), /different identities/);
  assert.throws(() => createFederationRecord("job-1", [recordMember("a", "not-a-sha"), recordMember("b", "2".repeat(64))], "2026-10-29T10:00:00.000Z"));
});
