import assert from "node:assert/strict";
import test from "node:test";
import {
  createEmptyMaterialMethodCheckForm, createEmptyMaterialMethodRecord, evaluateMaterialMethodCheck,
  materialMethodCheckFormSchema, type MaterialMethodCheckForm, type MaterialMethodRecord, type MemberMaterial,
} from "./materialMethodCheck.ts";

const duties: Record<MemberMaterial, Partial<MaterialMethodRecord>> = {
  Timber: { condition: "Synthetic grade A, dry condition", demand: "6", capacity: "12", demandUnit: "kN", capacityUnit: "kN", quantity: "Force", equation: "Capacity times supplied factor", factor: ".75", factorSource: "Timber worksheet T-1" },
  Masonry: { condition: "Synthetic unit M1 and mortar M2", demand: "7.5", capacity: "6", demandUnit: "MPa", capacityUnit: "MPa", quantity: "Stress", equation: "Direct supplied capacity" },
  Composite: { condition: "Synthetic assembly A, interface B", demand: "18", capacity: "15", demandUnit: "kip ft", capacityUnit: "kip ft", quantity: "Moment", equation: "Capacity times supplied factor", factor: "1.2", factorSource: "Composite worksheet C-3" },
};

function record(material: MemberMaterial): MaterialMethodRecord {
  return {
    ...createEmptyMaterialMethodRecord(), ...duties[material], memberId: "Member " + material,
    loadCase: "Synthetic case Z", method: material + " reference method", methodIssuer: "Synthetic test author",
    methodRevision: "R3", methodSource: "Synthetic " + material + " sheet 2",
    limitations: "Only this " + material + " assembly in the stated load case.",
    demandSource: "Synthetic load sheet", capacitySource: "Synthetic capacity record", calculated: true,
  };
}

function form(material: MemberMaterial, patch: Partial<MaterialMethodRecord> = {}): MaterialMethodCheckForm {
  return { material, records: { [material]: { ...record(material), ...patch } } };
}

function calculated(input: unknown) {
  const result = evaluateMaterialMethodCheck(input);
  assert.equal(result.status, "draft-unverified");
  return result;
}

function refused(input: unknown, reason?: RegExp) {
  const result = evaluateMaterialMethodCheck(input);
  assert.equal(result.status, "needs-input");
  assert.ok(result.issues.length > 0);
  assert.equal("utilization" in result, false);
  if (reason) assert.match(result.issues.join("\n"), reason);
}

for (const [material, effective, utilization, relation] of [
  ["Timber", 9, 2 / 3, "below"], ["Masonry", 6, 1.25, "above"], ["Composite", 18, 1, "at"],
] as const) {
  test(material + " reproduces its known answer with its method and limitations attached", () => {
    const input = form(material);
    const row = input.records[material]!;
    const snapshot = JSON.stringify(input);
    const result = calculated(input);
    assert.equal(result.effectiveCapacity, effective);
    assert.equal(result.utilization, utilization);
    assert.equal(result.relation, relation);
    assert.equal(result.material, material);
    for (const field of ["memberId", "loadCase", "condition", "method", "methodIssuer", "methodRevision", "methodSource", "limitations", "equation", "quantity"] as const) {
      assert.equal(result[field], row[field]);
    }
    assert.deepEqual(result.demand, { value: row.demand, unit: row.demandUnit, source: row.demandSource });
    assert.deepEqual(result.capacity, { value: row.capacity, unit: row.capacityUnit, source: row.capacitySource });
    assert.deepEqual(result.factor, row.factor ? { value: row.factor, source: row.factorSource } : null);
    assert.equal(result.verifiedQuoteEligible, false);
    assert.match(result.estimateLabel, /not structural engineering sign-off/);
    assert.equal(JSON.stringify(input), snapshot);
  });
}

test("the selected material gets only its own stored inputs, limits and result and retains other drafts", () => {
  const records = { Timber: record("Timber"), Masonry: record("Masonry") };
  const saved = JSON.parse(JSON.stringify({ material: "Timber", records }));
  const restored = materialMethodCheckFormSchema.parse(saved);
  assert.equal(calculated(restored).limitations, records.Timber.limitations);
  assert.equal(calculated({ ...restored, material: "Masonry" }).methodSource, records.Masonry.methodSource);
  refused({ ...restored, material: "Composite" }, /declared method/);
  assert.equal(calculated(restored).utilization, 2 / 3);
  assert.deepEqual(restored.records, records);
  assert.deepEqual(createEmptyMaterialMethodCheckForm(), { material: "", records: {} });
});

test("each material requires its own declared method, author, revision, source, limitations and condition", () => {
  for (const material of ["Timber", "Masonry", "Composite"] as const) {
    for (const field of ["memberId", "loadCase", "condition", "method", "methodIssuer", "methodRevision", "methodSource", "limitations", "equation", "quantity", "demandSource", "capacitySource"] as const) {
      refused(form(material, { [field]: " " }));
    }
  }
});

test("the direct equation refuses an unexplained factor and the scaled equation requires a positive sourced factor", () => {
  refused(form("Masonry", { factor: "0.5" }), /direct equation/);
  refused(form("Masonry", { factorSource: "Unused citation" }), /direct equation/);
  refused(form("Timber", { factorSource: "" }), /source of the capacity factor/);
  for (const factor of ["", "0", "-0.5", "1e3", "Infinity", "1,2"]) {
    refused(form("Composite", { factor }), /positive decimal/);
  }
});

test("unit and dimension mismatches withhold ratios and name the units as entered", () => {
  refused(form("Timber", { capacityUnit: "N" }), /Demand uses kN and capacity uses N/);
  refused(form("Masonry", { demandUnit: "ksi", capacityUnit: "MPa" }), /ksi.*MPa/);
  refused(form("Composite", { demandUnit: "N", capacityUnit: "N" }), /incompatible with moment/);
  refused(form("Timber", { quantity: "Stress" }), /incompatible with stress/);
});

test("zero demand, exact near-capacity comparisons and high-precision positive inputs remain bounded", () => {
  assert.equal(calculated(form("Timber", { demand: "0" })).utilization, 0);
  const close = calculated(form("Composite", { demand: "1.00000000000000001", capacity: "1", factor: "1" }));
  assert.equal(close.utilization, 1);
  assert.equal(close.relation, "above");
  const tiny = "." + "0".repeat(72) + "1";
  const large = calculated(form("Timber", { demand: "9".repeat(76), capacity: tiny, factor: tiny }));
  assert.ok(Number.isFinite(large.utilization) && large.utilization > 0);
  assert.ok(Number.isFinite(large.effectiveCapacity) && large.effectiveCapacity > 0);
});

test("blank drafts save as typed and invalid material, values, schema keys and oversized numbers are refused", () => {
  const draft = { material: "Composite", records: { Composite: createEmptyMaterialMethodRecord() } };
  assert.deepEqual(materialMethodCheckFormSchema.parse(draft), draft);
  refused(draft);
  refused(createEmptyMaterialMethodCheckForm(), /Choose a material/);
  refused({ ...draft, material: "Unknown material" });
  refused({ ...draft, records: { Glass: record("Composite") } });
  refused({ ...draft, extra: 1 });
  for (const value of ["", "-", "-1", "0xFF", "1.5 kN", "1e2", "NaN", "1".repeat(81)]) {
    refused(form("Masonry", { demand: value }));
  }
  refused(form("Masonry", { capacity: "0.000" }), /greater than zero/);
});
