import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkFoundationInteraction, createEmptyFoundationInteractionDraft, foundationInteractionDraftSchema, type FoundationInteractionDraft } from "./foundationInteraction.ts";
import { bindFoundationInteraction, checkProjectFoundationInteraction } from "./foundationProjectBinding.ts";
import { createEmptyStructuralForm, type StructuralForm } from "./structuralForm.ts";
import { recordStructuralReview } from "./structuralReport.ts";

function spread(): FoundationInteractionDraft {
  return {
    ...createEmptyFoundationInteractionDraft(), foundationId: "SYN-F1", memberId: "C1", loadCase: "SVC",
    loadSource: { reference: "Loads L1 / 4", revision: "B" }, loadChecked: true, serviceLoadKn: "400",
    layoutSource: { reference: "Plan F2", revision: "1" }, groundCondition: "Layer G1 / groundwater W2",
    geotechReport: { reference: "SYN-GEO", revision: "C" }, reportFoundationId: "SYN-F1", reportLoadCase: "SVC",
    loadModel: "central vertical compression", reportModel: "central vertical compression", supportLocator: "Table 2",
    loadBasis: "gross", reportBasis: "gross", areaM2: "4", bearingLimitKpa: "120",
    settlementLocator: "Table 4", settlementLimitLocator: "Table 5", settlementMethod: "linear between listed loads",
    lowerLoadKn: "200", upperLoadKn: "600", lowerSettlementMm: "5", upperSettlementMm: "15", settlementLimitMm: "12",
  };
}

function piles(): FoundationInteractionDraft {
  return { ...spread(), family: "pile group", foundationId: "SYN-PG1", reportFoundationId: "SYN-PG1",
    loadModel: "equal axial compression", reportModel: "equal axial compression", supportLocator: "Table 7",
    pileCount: "4", layoutPileSpec: "P350 / toe G1", reportPileSpec: "P350 / toe G1", pileLimitKn: "110",
    settlementLocator: "Table 8 / whole group" };
}

function calculate(input: FoundationInteractionDraft) {
  const check = checkFoundationInteraction(input);
  assert.ok(check.ok, check.ok ? "" : check.error);
  return check.record;
}
function refused(input: unknown, message: RegExp) {
  const check = checkFoundationInteraction(input);
  assert.ok(!check.ok);
  assert.match(check.error, message);
  assert.ok(!("record" in check));
}

describe("S-10 geotechnical record checks", () => {
  it("preserves incomplete drafts and holds back all output until a case can be checked", () => {
    const a = createEmptyFoundationInteractionDraft(), b = createEmptyFoundationInteractionDraft();
    a.geotechReport.reference = "draft";
    assert.equal(b.geotechReport.reference, "");
    assert.ok(foundationInteractionDraftSchema.safeParse({ ...a, areaM2: "-" }).success);
    refused(a, /foundation identifier/);
    refused({ ...spread(), loadChecked: false }, /[Cc]onfirm.*member/);
    refused({ ...spread(), unitSystem: "lbf, ft², psi, in" }, /unitSystem/);
    refused({ ...spread(), bearingLimitMpa: "100" }, /field/);
    refused(null, /record/);
  });

  it("reproduces spread bearing and whole-foundation settlement independently by hand", () => {
    const r = calculate(spread());
    assert.deepEqual([r.foundationId, r.memberId, r.loadCase, r.groundCondition], ["SYN-F1", "C1", "SVC", "Layer G1 / groundwater W2"]);
    assert.deepEqual([r.support.kind, r.support.unit, r.support.actual, r.support.maximum, r.support.margin, r.support.relation],
      ["spread", "kPa", "100", "120", "20", "below"]); // 400 / 4
    assert.deepEqual([r.settlement.actual, r.settlement.maximum, r.settlement.margin, r.settlement.unit, r.settlement.sourceOfValue],
      ["10", "12", "2", "mm", "linear interpolation"]); // 5 + (400 - 200) / (600 - 200) x (15 - 5)
    assert.deepEqual([r.loadSource, r.layoutSource, r.geotechReport], [spread().loadSource, spread().layoutSource, spread().geotechReport]);
    assert.deepEqual([r.support.reportLocator, r.settlement.tableLocator, r.settlement.limitLocator], ["Table 2", "Table 4", "Table 5"]);
  });

  it("keeps group settlement under total load when equal per-pile load changes", () => {
    const r = calculate(piles());
    assert.equal(r.support.kind, "pile group");
    if (r.support.kind !== "pile group") assert.fail("Expected pile calculation.");
    assert.deepEqual([r.support.unit, r.support.pileSpec, r.support.pileCount, r.support.actual, r.support.maximum, r.support.margin],
      ["kN", "P350 / toe G1", "4", "100", "110", "10"]);
    const three = calculate({ ...piles(), pileCount: "3" });
    assert.deepEqual([three.support.actual, three.support.margin, three.support.relation], ["400/3", "-70/3", "above"]);
    assert.deepEqual([r.settlement.actual, three.settlement.actual, r.settlement.tableLocator], ["10", "10", "Table 8 / whole group"]);
  });

  it("binds revisions, report scope and locations and refuses mismatched load cases and foundations", () => {
    const r = calculate({ ...spread(), foundationId: " SYN-F1 ", geotechReport: { reference: " GEO ", revision: " D " } });
    assert.deepEqual(r.geotechReport, { reference: "GEO", revision: "D" });
    for (const key of ["loadSource", "layoutSource", "geotechReport"] as const) {
      for (const part of ["reference", "revision"] as const) refused({ ...spread(), [key]: { ...spread()[key], [part]: " " } }, new RegExp(part));
    }
    for (const key of ["foundationId", "reportFoundationId", "loadCase", "reportLoadCase"] as const) {
      refused({ ...spread(), [key]: "different" }, /same foundation and service case/);
    }
    for (const key of ["groundCondition", "supportLocator", "settlementLocator", "settlementLimitLocator", "memberId"] as const) {
      refused({ ...spread(), [key]: "" }, /Enter/);
    }
  });

  it("requires both source records to cover the supported load distribution", () => {
    for (const base of [spread(), piles()]) {
      for (const key of ["loadModel", "reportModel"] as const) {
        refused({ ...base, [key]: "" }, /both declare/);
        refused({ ...base, [key]: "other" }, /both declare/);
      }
    }
    refused({ ...spread(), loadModel: "equal axial compression", reportModel: "equal axial compression" }, /central vertical/);
    refused({ ...piles(), loadModel: "central vertical compression", reportModel: "central vertical compression" }, /equal axial/);
  });

  it("refuses a missing or mismatched pressure basis, invalid contact area and unrecorded limit", () => {
    for (const [loadBasis, reportBasis] of [["gross", "net"], ["", ""], ["net", ""]] as const) {
      refused({ ...spread(), loadBasis, reportBasis }, /same gross or net/);
    }
    const support = calculate({ ...spread(), loadBasis: "net", reportBasis: "net" }).support;
    assert.ok(support.kind === "spread");
    assert.equal(support.basis, "net");
    for (const areaM2 of ["", "0", ".000", "-1", "4 ft²"]) refused({ ...spread(), areaM2 }, /plan area/);
    for (const bearingLimitKpa of ["", "0", "0.12 MPa"]) refused({ ...spread(), bearingLimitKpa }, /bearing limit/);
  });

  it("holds pile results back for a different pile condition, unsupported count or missing pile limit", () => {
    refused({ ...piles(), layoutPileSpec: "" }, /designation from the layout/);
    refused({ ...piles(), reportPileSpec: "" }, /designation from the report/);
    refused({ ...piles(), reportPileSpec: "P350 / toe G2" }, /designations.*match/);
    for (const pileCount of ["", "0", "-2", "2.5", "1000000000"]) refused({ ...piles(), pileCount }, /pile count/);
    for (const pileLimitKn of ["", "0", "10 t"]) refused({ ...piles(), pileLimitKn }, /service limit per pile/);
  });

  it("accepts both listed endpoints and requires explicit interpolation permission between them", () => {
    for (const [serviceLoadKn, expected] of [["200", "5"], ["600", "15"]]) {
      const r = calculate({ ...spread(), settlementMethod: "listed loads only", serviceLoadKn });
      assert.deepEqual([r.settlement.actual, r.settlement.sourceOfValue], [expected, "listed load"]);
    }
    refused({ ...spread(), settlementMethod: "listed loads only" }, /report must permit linear/);
    refused({ ...spread(), settlementMethod: "" }, /method supported/);
    assert.equal(calculate({ ...spread(), upperSettlementMm: "5" }).settlement.actual, "5");
  });

  it("rejects out-of-range loads, reversed or identical load points and declining settlement magnitudes", () => {
    for (const serviceLoadKn of ["199.999", "600.001"]) refused({ ...spread(), serviceLoadKn }, /outside the tabulated range/);
    for (const upperLoadKn of ["199", "200"]) refused({ ...spread(), upperLoadKn }, /distinct values in increasing order/);
    refused({ ...spread(), upperSettlementMm: "4.999" }, /nondecreasing/);
  });

  it("retains exact fractional results on opposite sides of a sub-millimetre limit", () => {
    const r = calculate({ ...spread(), serviceLoadKn: "1", areaM2: "3", bearingLimitKpa: ".333",
      lowerLoadKn: "0", upperLoadKn: "3", lowerSettlementMm: "0", upperSettlementMm: "1", settlementLimitMm: ".334" });
    assert.deepEqual([r.support.actual, r.support.margin, r.support.relation], ["1/3", "-1/3000", "above"]);
    assert.deepEqual([r.settlement.actual, r.settlement.margin, r.settlement.relation], ["1/3", "1/1500", "below"]);
  });

  it("uses explicit zero, equality and large ratios without overflow or rounding", () => {
    const zero = calculate({ ...spread(), serviceLoadKn: "0", lowerLoadKn: "0", lowerSettlementMm: "0", settlementLimitMm: "0" });
    assert.deepEqual([zero.support.actual, zero.settlement.actual, zero.settlement.margin, zero.settlement.relation], ["0", "0", "0", "equal to"]);
    const large = calculate({ ...spread(), serviceLoadKn: "999999999.999", areaM2: ".001", upperLoadKn: "999999999.999", settlementLimitMm: "15" });
    assert.deepEqual([large.support.actual, large.support.margin, large.settlement.actual, large.settlement.margin], ["999999999999", "-999999999879", "15", "0"]);
  });

  it("refuses malformed quantities and preserves a complete synthetic draft across JSON storage", () => {
    for (const serviceLoadKn of ["", "-1", "NaN", "1e3", "1.0001", "1000000000", "400 kN"]) {
      refused({ ...spread(), serviceLoadKn }, /service compression/);
    }
    refused({ ...spread(), lowerSettlementMm: "-1" }, /settlement at the lower load/);
    refused({ ...spread(), settlementLimitMm: "" }, /settlement limit/);
    const saved = piles();
    saved.calculated = true;
    const reloaded = foundationInteractionDraftSchema.parse(JSON.parse(JSON.stringify(saved)));
    assert.deepEqual(reloaded, saved);
    assert.deepEqual(calculate(reloaded), calculate(saved));
  });
});

function schedule(changes: Partial<StructuralForm["loadCases"][number]> = {}): StructuralForm {
  const form = createEmptyStructuralForm();
  form.sections = [{ sectionId: "SC1", description: "Synthetic column" }];
  form.members = [{ memberId: "C1", sectionId: "SC1", length: { value: "3", sourceReference: "SYN sections" } }];
  form.loadCases = [{ caseId: "SVC", description: "Compression at F1", unit: "kN", magnitude: "400",
    sourceReference: "Loads L1 / 4", massKg: "", gravityMPerS2: "", ...changes }];
  form.combinations = [{ combinationId: "C", description: "Synthetic supplied combination" }];
  form.combinationFactors = [{ combinationId: "C", caseId: "SVC", factor: { value: "1", sourceReference: "Synthetic factor" } }];
  return recordStructuralReview(form, "Synthetic checker", "2026-12-04");
}

function active(structuralForm: StructuralForm = schedule()) {
  return { projectId: "synthetic-project-A", structuralForm };
}
function bind(input = spread(), context = active()) {
  const result = bindFoundationInteraction(input, context);
  assert.ok(result.ok, result.ok ? "" : result.error);
  return result.value;
}
function blocked(result: { ok: true } | { ok: false; error: string }, why: RegExp) {
  assert.ok(!result.ok);
  assert.match(result.error, why);
  assert.ok(!("record" in result));
}

describe("S-10 actual project schedule binding", () => {
  it("withholds calculated legacy drafts and unchecked, unreviewed or unscoped project records", () => {
    const form = { ...spread(), calculated: true }, ctx = active();
    assert.ok(checkFoundationInteraction(form).ok);
    blocked(checkProjectFoundationInteraction(form, ctx), /link it to this project/);
    blocked(bindFoundationInteraction(form, { structuralForm: ctx.structuralForm }), /active project/);
    blocked(bindFoundationInteraction(form, active({ ...ctx.structuralForm, review: null })), /named and dated review/);
    blocked(bindFoundationInteraction(form, { projectId: ctx.projectId, structuralForm: null }), /could not be read/);
    blocked(bindFoundationInteraction({ ...form, loadChecked: false }, ctx), /[Cc]onfirm/);
  });

  it("restores a pin for the same project, checked review, exact source and complete input snapshot", () => {
    const ctx = active(), draft = spread(), value = bind(draft, ctx);
    const after = checkProjectFoundationInteraction(JSON.parse(JSON.stringify(value)), ctx);
    assert.ok(after.ok);
    assert.deepEqual([after.record.support.actual, after.link.projectId, after.link.fingerprint, after.link.section, after.link.scheduledSource],
      ["100", ctx.projectId, ctx.structuralForm.review?.fingerprint, "SC1", "Loads L1 / 4"]);
    assert.notEqual(value.binding?.inputs.loadSource, draft.loadSource);
    blocked(checkProjectFoundationInteraction(value, { ...ctx, projectId: "synthetic-project-B" }), /another project/);
    blocked(checkProjectFoundationInteraction({ ...value, groundCondition: "Different" }, ctx), /inputs have changed/);
    blocked(checkProjectFoundationInteraction({ ...value, loadSource: { ...value.loadSource, revision: "R-else" } }, ctx), /inputs have changed/);
  });

  it("removes stale results when any reviewed schedule input changes and requires a new link after re-review", () => {
    const ctx = active(), value = bind(spread(), ctx);
    ctx.structuralForm.sections[0].description = "Changed section description";
    blocked(checkProjectFoundationInteraction(value, ctx), /review is out of date/);
    blocked(bindFoundationInteraction(value, ctx), /review is out of date/);
    const fresh = active(recordStructuralReview(ctx.structuralForm, "Next checker", "2026-12-05"));
    blocked(checkProjectFoundationInteraction(value, fresh), /review has changed/);
    assert.ok(checkProjectFoundationInteraction(bind(value, fresh), fresh).ok);
    const changedReviewer = active({ ...fresh.structuralForm, review: { ...fresh.structuralForm.review!, reviewer: "Another name" } });
    blocked(checkProjectFoundationInteraction(bind(value, fresh), changedReviewer), /review has changed/);
  });

  it("rejects unrelated, ambiguous and uncalculable members, load cases and sections", () => {
    const draft = spread();
    blocked(bindFoundationInteraction({ ...draft, memberId: "Other" }, active()), /exactly one matching member/);
    blocked(bindFoundationInteraction({ ...draft, loadCase: "Other", reportLoadCase: "Other" }, active()), /exactly one matching load case/);
    for (const key of ["members", "loadCases", "sections"] as const) {
      const form = schedule();
      if (key === "members") form.members.push({ ...form.members[0] });
      else if (key === "loadCases") form.loadCases.push({ ...form.loadCases[0] });
      else form.sections.push({ ...form.sections[0] });
      blocked(bindFoundationInteraction(draft, active(recordStructuralReview(form, "Checked", "2026-12-05"))), /exactly one matching/);
    }
    const inconsistent = schedule();
    inconsistent.combinations.push({ ...inconsistent.combinations[0] });
    blocked(bindFoundationInteraction(draft, active(recordStructuralReview(inconsistent, "Checked", "2026-12-05"))), /consistent member and load schedule/);
  });

  it("requires the exact cited case source and compression magnitude and refuses other dimensions", () => {
    for (const sourceReference of ["other", "Loads L1 / 4-b", "Loads L1 / 4 (rev A)"]) {
      blocked(bindFoundationInteraction(spread(), active(schedule({ sourceReference }))), /source must match/);
    }
    assert.ok(bindFoundationInteraction(spread(), active(schedule({ sourceReference: "Loads L1 / 4 (rev B)" }))).ok);
    const wrongRevision = { ...spread(), loadSource: { reference: "Loads L1 / 4 (rev A)", revision: "B" } };
    blocked(bindFoundationInteraction(wrongRevision, active(schedule({ sourceReference: wrongRevision.loadSource.reference }))), /revision conflicts/);
    for (const magnitude of ["399.999", "400.001"]) {
      blocked(bindFoundationInteraction(spread(), active(schedule({ magnitude }))), /must equal/);
    }
    blocked(bindFoundationInteraction(spread(), active(schedule({ magnitude: "-400" }))), /nonnegative decimal/);
    blocked(bindFoundationInteraction(spread(), active(schedule({ unit: "kN/m" }))), /N, kN or MN/);
  });

  it("matches exactly equivalent N, kN, MN and supplied mass-gravity force values", () => {
    for (const load of [{ magnitude: "400000", unit: "N" }, { magnitude: "400.000", unit: "kN" }, { magnitude: ".4", unit: "MN" },
      { magnitude: "", unit: "kN", massKg: "40000", gravityMPerS2: "10" }]) {
      const ctx = active(schedule(load));
      assert.ok(checkProjectFoundationInteraction(bind(spread(), ctx), ctx).ok);
    }
    blocked(bindFoundationInteraction(spread(), active(schedule({ magnitude: "400000.001", unit: "N" }))), /must equal/);
    blocked(bindFoundationInteraction(spread(), active(schedule({ magnitude: "", unit: "kN", massKg: "40000.001", gravityMPerS2: "10" }))), /must equal/);
  });
});
