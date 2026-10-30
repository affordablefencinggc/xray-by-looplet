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

// R-12 point check (w-services, 2026-10-30): a known point given in a model's own coordinates and units lands where the hand calculation
// says, and the drawn mesh has a vertex exactly there (the nearest drawn vertex is 0 m away), so what is drawn agrees with what is stated.
import { nearestPlacedVertex } from "./federatedScene.ts";

test("R-12: a known point lands where the hand calculation says, and the drawn mesh has a vertex exactly there", () => {
  // A slab corner at (7.3152, -0.254, 0) in a model turned 90 degrees in plan (Rotation Y) and placed at origin (30, 0.5, -8). The turn sends
  // (x, y, z) to (z, y, -x), so by hand the corner lands at (0 + 30, -0.254 + 0.5, -7.3152 - 8) = (30, 0.246, -15.3152).
  const placed = member("structure", [30, 0.5, -8], [0, 90, 0]);
  const round = (values: readonly number[]) => values.map(value => Math.round(value * 1e6) / 1e6);
  const landed = transformFederatedPoint([7.3152, -0.254, 0], placed);
  assert.deepEqual(round(landed), [30, 0.246, -15.3152]);
  // The same corner given in millimetres in a millimetre model lands in the same place.
  assert.deepEqual(round(transformFederatedPoint([7315.2, -254, 0], { ...placed, units: "mm" })), [30, 0.246, -15.3152]);
  const slab = { objects: [{ positions: [0, -0.254, 0, 7.3152, -0.254, 0, 7.3152, -0.254, 4.859867], indices: [0, 1, 2] }] };
  const drawn = federatedMeshData(slab, placed);
  const nearest = nearestPlacedVertex(drawn.positions, landed);
  assert.equal(nearest.index, 1, "the drawn vertex nearest the landed point is the slab corner itself");
  assert.ok(nearest.distance < 1e-5, `the drawn corner is where the point landed (${nearest.distance} m away)`);
  assert.deepEqual(round(nearest.vertex).map(value => Math.round(value * 1e4) / 1e4), [30, 0.246, -15.3152]);
  // A point 2 m above the corner is 2 m from the nearest drawn vertex.
  assert.ok(Math.abs(nearestPlacedVertex(drawn.positions, [30, 2.246, -15.3152]).distance - 2) < 1e-5);
  assert.throws(() => nearestPlacedVertex(new Float32Array(0), [0, 0, 0]), /no drawn vertices/);
  assert.throws(() => nearestPlacedVertex([1, 2], [0, 0, 0]), /whole x, y, z/);
});

// R-12 backup (w-services, 2026-10-30): the saved alignment goes into the project backup as it is stored (hashes, names, versions,
// disciplines, origins and rotations; never a model's bytes), is checked against the project it is restored into, and is refused when unreadable.
import { storedFederationForBackup, validateBackedUpFederation } from "./modelFederation.ts";

test("R-12 backup: the stored alignment is captured as saved, absence is null, and unreadable bytes stop the capture", () => {
  const record = createFederationRecord("job-1", [recordMember("designed", "1".repeat(64)), recordMember("caroline", "2".repeat(64), { origin: [30, 0.5, -8], rotationDeg: [0, 90, 0] })], "2026-10-30T10:00:00.000Z");
  const store = storage();
  assert.equal(storedFederationForBackup("job-1", store), null);
  assert.equal(storedFederationForBackup("job-1", null), null);
  assert.equal(writeFederationRecord(store, record), true);
  const raw = storedFederationForBackup("job-1", store)!;
  assert.equal(raw, store.map.get(federationStorageKey("job-1")), "the backup holds exactly the stored bytes");
  assert.equal(raw.includes("bytes"), false, "no model bytes");
  assert.deepEqual(validateBackedUpFederation(raw, "job-1"), record);
  const damaged = storage({ [federationStorageKey("job-1")]: "{not json" });
  assert.throws(() => storedFederationForBackup("job-1", damaged), /not valid JSON/);
});

test("R-12 backup: a backed-up alignment must belong to the project it is restored into and pass the same checks as a saved one", () => {
  const record = createFederationRecord("job-1", [recordMember("designed", "1".repeat(64)), recordMember("caroline", "2".repeat(64))], "2026-10-30T10:00:00.000Z");
  const raw = JSON.stringify(record);
  assert.equal(validateBackedUpFederation(null, "job-1"), null);
  assert.equal(validateBackedUpFederation(undefined, "job-1"), null);
  assert.throws(() => validateBackedUpFederation(raw, "job-2"), /different project/);
  assert.throws(() => validateBackedUpFederation("{not json", "job-1"), /not valid JSON/);
  assert.throws(() => validateBackedUpFederation(JSON.stringify({ ...record, members: [record.members[0], { ...record.members[1], sceneSha256: "nope" }] }), "job-1"));
  assert.throws(() => validateBackedUpFederation(JSON.stringify({ ...record, extra: true }), "job-1"));
  assert.throws(() => validateBackedUpFederation(" ".repeat(70 * 1024), "job-1"), /64 KB/);
});
