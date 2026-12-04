import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkConcreteMember, concreteMemberDraftSchema, createEmptyConcreteMemberDraft, type ConcreteMemberDraft } from "./concreteMemberCheck.ts";

const ref = (reference: string, revision: string) => ({ reference, revision });
function fixture(): ConcreteMemberDraft {
  return { ...createEmptyConcreteMemberDraft(), memberId: "SYN-B1", loadCase: "SYN-S1", stage: "service",
    method: "Synthetic worked case, sheet 1", reinforcementSource: ref("SYN bar schedule A1", "2"),
    serviceSource: ref("SYN calculation table 2", "3"), detailSource: ref("SYN drawing D4", "B"),
    criteriaSource: ref("SYN criteria table 5", "C"), barMark: "B3", barCount: "3", barAreaMm2: "125.125",
    requiredAreaMm2: "375.4", serviceValueMm: "4.125", serviceLimitMm: "5.125", detailMark: "Section D",
    detailValueMm: "31.25", detailLimitMm: "30" };
}
function prestressed(): ConcreteMemberDraft {
  return { ...fixture(), family: "prestressed", tendonMark: "T7", tendonCount: "3", initialPerTendonKn: "15.125", lossPerTendonKn: "2.375" };
}
function record(value: ConcreteMemberDraft) {
  const result = checkConcreteMember(value);
  assert.ok(result.ok, result.ok ? "" : result.error);
  return result.record;
}
function refused(value: unknown, message: RegExp) {
  const result = checkConcreteMember(value);
  assert.ok(!result.ok);
  assert.match(result.error, message);
  assert.ok(!("record" in result));
}

describe("S-07 supplied concrete member records", () => {
  it("retains incomplete drafts but withholds their numerical outputs", () => {
    const a = createEmptyConcreteMemberDraft(), b = createEmptyConcreteMemberDraft();
    a.reinforcementSource.reference = "draft";
    assert.equal(b.reinforcementSource.reference, "");
    assert.ok(concreteMemberDraftSchema.safeParse({ ...a, serviceValueMm: "-" }).success);
    refused(a, /member identifier/);
    refused({ ...fixture(), serviceValueMm: "" }, /service deflection magnitude/);
  });

  it("reproduces a reinforced case by hand and binds each operand to the proper revision", () => {
    const input = fixture(), r = record(input);
    assert.deepEqual([r.memberId, r.loadCase, r.stage, r.method], ["SYN-B1", "SYN-S1", "service", "Synthetic worked case, sheet 1"]);
    const [bar, service, detail] = r.comparisons;
    // 3 x 125.125 = 375.375. The required area exceeds that by exactly 0.025.
    assert.deepEqual([bar.mark, bar.unit, bar.actual, bar.bound, bar.margin, bar.relation], ["B3", "mm²", "375.375", "375.4", "-0.025", "below"]);
    assert.deepEqual(bar.actualSource, input.reinforcementSource);
    assert.deepEqual([service.label, service.unit, service.mark, service.actual, service.bound, service.margin], ["Service deflection", "mm", "service", "4.125", "5.125", "1"]);
    assert.deepEqual(service.actualSource, input.serviceSource);
    assert.deepEqual([detail.label, detail.mark, detail.direction, detail.margin], ["Detail cover", "Section D", "minimum", "1.25"]);
    assert.deepEqual(detail.actualSource, input.detailSource);
    for (const row of r.comparisons) assert.deepEqual(row.boundSource, input.criteriaSource);
    assert.equal(r.prestress, null);
  });

  it("shows maximum-bound exceedance and keeps crack width separate from deflection", () => {
    const r = record({ ...fixture(), serviceMeasure: "crack width", serviceValueMm: ".305", serviceLimitMm: ".300",
      detailMeasure: "spacing", detailDirection: "maximum", detailValueMm: "151", detailLimitMm: "150" });
    assert.deepEqual([r.comparisons[1].label, r.comparisons[1].relation, r.comparisons[1].margin], ["Service crack width", "above", "-0.005"]);
    assert.deepEqual([r.comparisons[2].label, r.comparisons[2].direction, r.comparisons[2].margin], ["Detail spacing", "maximum", "-1"]);
  });

  it("represents exact equality and an explicit zero observation or limit", () => {
    const [, service, detail] = record({ ...fixture(), serviceValueMm: "0", serviceLimitMm: "0.0",
      detailMeasure: "lap", detailValueMm: "44.", detailLimitMm: "44" }).comparisons;
    for (const row of [service, detail]) assert.deepEqual([row.relation, row.margin], ["equal to", "0"]);
    const bar = record({ ...fixture(), barAreaMm2: ".1", requiredAreaMm2: "0.3" }).comparisons[0];
    assert.deepEqual([bar.actual, bar.margin, bar.relation], ["0.3", "0", "equal to"]);
  });

  it("keeps large count-times-area totals exact even beyond Number safe integer precision", () => {
    const bar = record({ ...fixture(), barCount: "999999999", barAreaMm2: "999999999.999", requiredAreaMm2: "0" }).comparisons[0];
    assert.equal(bar.actual, "999999998999000000.001");
    assert.equal(bar.margin, bar.actual);
  });

  it("calculates effective force from supplied count and explicit absolute loss and preserves both references", () => {
    const input = prestressed(), p = record(input).prestress;
    assert.ok(p);
    // 15.125 - 2.375 = 12.750 kN per tendon. Three tendons retain 38.250 kN.
    assert.deepEqual([p.mark, p.count, p.initialPerTendonKn, p.lossPerTendonKn, p.effectivePerTendonKn, p.effectiveTotalKn],
      ["T7", "3", "15.125", "2.375", "12.75", "38.25"]);
    assert.deepEqual(p.scheduleSource, input.reinforcementSource);
    assert.deepEqual(p.lossSource, input.serviceSource);
  });

  it("requires an explicit tendon-only choice and gives hidden inputs no effect", () => {
    const tendonOnly = { ...prestressed(), barCount: "", includePassiveBars: false };
    assert.deepEqual(record(tendonOnly).comparisons.map(row => row.label), ["Service deflection", "Detail cover"]);
    assert.equal(record(tendonOnly).prestress?.effectiveTotalKn, "38.25");
    refused({ ...tendonOnly, includePassiveBars: true }, /Bar count/);
    refused({ ...tendonOnly, family: "reinforced" }, /Bar count/);
    assert.equal(record({ ...fixture(), lossPerTendonKn: "-invalid" }).prestress, null);
  });

  it("handles zero and complete tendon loss and refuses loss exceeding initial force", () => {
    assert.equal(record({ ...prestressed(), lossPerTendonKn: "0" }).prestress?.effectiveTotalKn, "45.375");
    assert.equal(record({ ...prestressed(), lossPerTendonKn: "15.125" }).prestress?.effectiveTotalKn, "0");
    refused({ ...prestressed(), lossPerTendonKn: "15.126" }, /exceeds the initial force/);
    refused({ ...prestressed(), lossPerTendonKn: "" }, /loss per tendon/);
    refused({ ...prestressed(), tendonCount: "2.5" }, /Tendon count/);
  });

  it("requires locations, method, member, case and the revision of every active source", () => {
    for (const key of ["memberId", "loadCase", "stage", "method", "barMark", "detailMark"] as const) refused({ ...fixture(), [key]: "   " }, /Enter /);
    for (const key of ["reinforcementSource", "serviceSource", "detailSource", "criteriaSource"] as const) {
      refused({ ...fixture(), [key]: ref("SYN", " ") }, /revision/);
      refused({ ...fixture(), [key]: ref("", "A") }, /reference/);
    }
    refused({ ...prestressed(), tendonMark: "" }, /tendon mark/);
    assert.equal(record({ ...fixture(), criteriaSource: ref(" SYN criteria table 5 ", " D ") }).comparisons[1].boundSource.revision, "D");
  });

  it("rejects unsupported numbers or units and invalid record shapes, with no partial result", () => {
    for (const value of ["NaN", "Infinity", "1e3", "-1", "1 mm", "1,000", ".0001", "1000000000", "1.2.3"])
      refused({ ...fixture(), serviceValueMm: value }, /nonnegative decimal/);
    for (const value of ["0", "1.1", "-1", "1000000000"]) refused({ ...fixture(), barCount: value }, /Bar count/);
    refused({ ...fixture(), barAreaMm2: "0" }, /greater than zero/);
    refused({ ...fixture(), family: "steel" }, /family/);
    refused({ ...fixture(), stage: "s".repeat(241) }, /stage/);
    refused({ ...fixture(), extra: true }, /draft field/);
    refused(null, /draft field/);
  });
});
