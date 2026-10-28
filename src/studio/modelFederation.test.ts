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
