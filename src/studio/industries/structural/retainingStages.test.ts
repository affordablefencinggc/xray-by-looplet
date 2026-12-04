import assert from "node:assert/strict";
import test from "node:test";
import {
  createEmptyRetainingStage, createEmptyRetainingStagesForm, evaluateRetainingStages, MAX_RETAINING_STAGES,
  retainingStagesFormSchema, waterSides, type RetainingStage, type StageWaterReading,
} from "./retainingStages.ts";

function stage(stageId = "Cut A", stageRevision = "R1", pointElevation = "-2", units: "Metric" | "Imperial" = "Metric"): RetainingStage {
  const common = { stageId, stageRevision, datum: "Synthetic benchmark", datumRevision: "BM-1", units };
  const water = (side: string, waterElevation: string, unitWeight: string): StageWaterReading => ({
    ...common, waterElevation, unitWeight, waterSource: stageId + " " + side + " observation", waterRevision: stageRevision + "-obs",
    weightSource: side + " synthetic fluid table", weightRevision: "Fluid-1",
  });
  return {
    ...common, stageSource: stageId + " synthetic stage plan", datumSource: "Synthetic survey control",
    pointId: "Wall P", pointElevation, pointSource: "Synthetic point elevation sheet", pointRevision: "Point-1",
    retained: water("retained", "1", "10"), excavation: water("excavation", "-1", "9"),
  };
}

function calculated(stages: RetainingStage[]) {
  const result = evaluateRetainingStages({ stages, calculated: true });
  assert.equal(result.status, "draft-unverified");
  return result;
}

function refused(input: unknown, reason?: RegExp) {
  const result = evaluateRetainingStages(input);
  assert.equal(result.status, "needs-input");
  assert.ok(result.issues.length > 0);
  assert.equal("stages" in result, false);
  if (reason) assert.match(result.issues.join("\n"), reason);
}

test("two sourced stages reproduce positive and reversed groundwater pressure and retain each stage's actual observations", () => {
  const a = stage();
  const b = stage("Cut B", "R2");
  b.retained.waterElevation = "-3";
  b.excavation.waterElevation = "0.5";
  b.excavation.unitWeight = "10";
  const original = JSON.stringify([a, b]);
  const result = calculated([a, b]);
  assert.deepEqual(result.stages.map(s => [s.retained.head, s.excavation.head]), [[3, 1], [0, 2.5]]);
  assert.deepEqual(result.stages.map(s => [s.retained.pressure, s.excavation.pressure, s.differential, s.higherSide]), [[30, 9, 21, "retained"], [0, 25, -25, "excavation"]]);
  assert.deepEqual(result.stages.map(s => s.physicalUnits.pressure), ["kPa", "kPa"]);
  for (const [index, source] of [a, b].entries()) {
    const output = result.stages[index];
    for (const key of ["stageId", "stageSource", "stageRevision", "pointId", "pointElevation", "pointSource", "pointRevision", "datum", "datumSource", "datumRevision", "units"] as const) {
      assert.equal(output[key], source[key]);
    }
    for (const side of waterSides) {
      for (const key of Object.keys(source[side]) as (keyof StageWaterReading)[]) assert.equal(output[side][key], source[side][key]);
    }
  }
  assert.equal(result.verifiedQuoteEligible, false);
  assert.match(result.estimateLabel, /not structural engineering sign-off/);
  assert.equal(JSON.stringify([a, b]), original);
});

test("imperial weights produce psf directly, using the independent weights supplied on each side", () => {
  const a = stage("Stage US", "B", "+5", "Imperial");
  Object.assign(a.retained, { waterElevation: "7", unitWeight: "60" });
  Object.assign(a.excavation, { waterElevation: "5.5", unitWeight: "50" });
  const result = calculated([a]).stages[0];
  assert.deepEqual(result.physicalUnits, { elevation: "ft", unitWeight: "lbf/ft³", pressure: "psf" });
  assert.deepEqual([result.retained.pressure, result.excavation.pressure, result.differential], [120, 25, 95]);
});

test("observed water at or below the point gives zero gauge pressure without a negative suction value", () => {
  const a = stage("Dry reading", "A", "-3");
  a.retained.waterElevation = "-3.000";
  a.excavation.waterElevation = "-5";
  const result = calculated([a]).stages[0];
  assert.deepEqual([result.retained.head, result.retained.pressure, result.excavation.head, result.excavation.pressure, result.differential], [0, 0, 0, 0, 0]);
  assert.equal(result.higherSide, "equal");
  a.retained.waterElevation = "";
  refused({ stages: [a], calculated: true }, /Retained side.*water level/);
});

test("each observation's stage ID, stage revision, datum, datum revision and units must all match its stage", () => {
  for (const side of waterSides) {
    for (const key of ["stageId", "stageRevision", "datum", "datumRevision", "units"] as const) {
      const a = stage();
      a[side] = { ...a[side], [key]: key === "units" ? "Imperial" : "Some other source" };
      refused({ stages: [a], calculated: true }, /must match the declared stage/);
    }
  }
  const a = stage();
  const b = stage("Cut B", "R2");
  b.excavation = a.excavation;
  refused({ stages: [a, b], calculated: true }, /Stage 2\. Excavation side.*stage ID/);
});

test("duplicate stage and revision pairs are refused; separately bound revisions remain distinguishable", () => {
  const a = stage();
  refused({ stages: [a, stage("Cut A ", " R1")], calculated: true }, /already present/);
  const b = stage("Cut A", "R2");
  b.retained.waterElevation = "2";
  const res = calculated([b, a]).stages;
  assert.deepEqual(res.map(row => [row.stageRevision, row.differential]), [["R2", 31], ["R1", 21]]);
});

test("stage, point, datum and both water and weight sources and revisions are mandatory", () => {
  for (const key of ["stageId", "stageRevision", "stageSource", "datum", "datumRevision", "datumSource", "pointId", "pointSource", "pointRevision", "units"] as const) {
    refused({ stages: [{ ...stage(), [key]: "" }], calculated: true });
  }
  for (const side of waterSides) {
    for (const key of ["stageId", "stageRevision", "datum", "datumRevision", "units", "waterSource", "waterRevision", "weightSource", "weightRevision"] as const) {
      const a = stage();
      a[side] = { ...a[side], [key]: "" };
      refused({ stages: [a], calculated: true });
    }
  }
});

test("almost equal large reference elevations retain the measured head and sign of the pressure difference", () => {
  const a = stage("Precise", "R1", "123456789012345678901.0001");
  a.retained.waterElevation = "123456789012345678901.0002";
  a.excavation.waterElevation = "123456789012345678901.0003";
  a.retained.unitWeight = "2";
  a.excavation.unitWeight = "1.0000000000000001";
  const result = calculated([a]).stages[0];
  assert.equal(result.retained.head, 0.0001);
  assert.equal(result.excavation.head, 0.0002);
  assert.ok(Math.abs(result.differential + 2e-20) < 1e-35);
  assert.equal(result.higherSide, "excavation");
});

test("missing fields save as entered; zero or invalid weights, malformed elevations, foreign keys and oversized inputs withhold the result", () => {
  const draft = createEmptyRetainingStagesForm();
  assert.deepEqual(retainingStagesFormSchema.parse(draft), draft);
  assert.deepEqual(draft.stages, [createEmptyRetainingStage()]);
  assert.notEqual(draft.stages[0].retained, draft.stages[0].excavation);
  refused(draft);
  for (const unitWeight of ["", "0", "-1", "Infinity", "1e1", "10 kN", "1".repeat(41)]) {
    const a = stage();
    a.excavation.unitWeight = unitWeight;
    refused({ stages: [a], calculated: true }, /unit weight/i);
  }
  for (const pointElevation of ["", "1e2", "--2", ".", "5 ft", "NaN"]) refused({ stages: [stage("A","1",pointElevation)], calculated: true });
  refused({ stages: [], calculated: true }, /Add a stage/);
  refused({ stages: Array.from({ length: MAX_RETAINING_STAGES + 1 }, (_, i) => stage(String(i))), calculated: true });
  refused({ stages: [{ ...stage(), extra: "" }], calculated: true });
});
