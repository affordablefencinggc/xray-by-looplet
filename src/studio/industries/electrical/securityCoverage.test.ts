import assert from "node:assert/strict";
import test from "node:test";
import { checkSecurityCoverage } from "./securityCoverage.ts";

const entry = (overrides: Partial<{ deviceId: string; deviceType: string; area: string; coverageDescription: string; sourceReference: string }> = {}) => ({
  deviceId: "CAM-01",
  deviceType: "CCTV camera",
  area: "Entry",
  coverageDescription: "Doorway noted on supplied plan",
  sourceReference: "Synthetic plan, sheet 1",
  ...overrides,
});

test("security coverage keeps supplied rows as an unverified schedule and records no credential details", () => {
  const result = checkSecurityCoverage({
    entries: [entry()],
    restrictedCredentialRecordExistsElsewhere: true,
  });
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.equal(result.entries[0].sourceReference, "Synthetic plan, sheet 1");
  assert.equal(result.restrictedCredentialRecordExistsElsewhere, true);
  assert.deepEqual(result.issues, []);
  assert.equal("password" in result, false);
  assert.throws(() => checkSecurityCoverage({
    entries: [entry(), { ...entry(), password: "TEST-ONLY-DO-NOT-STORE" }],
    restrictedCredentialRecordExistsElsewhere: true,
  }));
});

test("security schedule reports incomplete supplied rows and duplicate device identifiers", () => {
  const result = checkSecurityCoverage({
    entries: [
      entry({ deviceId: "CAM-01", sourceReference: "Plan A, line 3" }),
      entry({ deviceId: "CAM-01", area: "", sourceReference: "Plan B, line 8" }),
    ],
    restrictedCredentialRecordExistsElsewhere: false,
  });
  assert.equal(result.consistent, false);
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["incomplete-security-coverage", "duplicate-security-device-id"]);
  assert.deepEqual(result.issues[0], {
    kind: "incomplete-security-coverage",
    deviceId: "CAM-01",
    missingFields: ["area"],
    sourceReference: "Plan B, line 8",
  });
  assert.deepEqual(result.issues[1], {
    kind: "duplicate-security-device-id",
    deviceId: "CAM-01",
    sourceReferences: ["Plan A, line 3", "Plan B, line 8"],
  });
});
