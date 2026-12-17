import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  executeAddPricedLine,
  executeAddProjectMemoryNote,
  executeCreateBcfIssue,
  executeUpdateScopeChecklist,
  executeUpdateSiteSurvey,
} from "./formTools.ts";
import { buildFormStepsForTool } from "./assistantPointer.ts";
import { emptyPriceBookLibrary, type PriceBookSession } from "../pricing/priceBooks.ts";
import type { ContextProfile } from "./contextLogStore.ts";
import { emptyProject } from "../architect/model.ts";

class MemStorage {
  private map = new Map<string, string>();
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, v); }
  removeItem(k: string) { this.map.delete(k); }
}

describe("Native Live Assistant form-filling tools + AI mouse choreography", () => {
  it("update_site_survey loads Lot 412 draft, preserves Gate H1 hold by default, and updates rules cleanly", () => {
    const storage = new MemStorage();
    const res1 = executeUpdateSiteSurvey(
      "job-c1",
      { expectedJobId: "job-c1", loadPreset: "lot412-draft" },
      storage,
    );
    assert.equal(res1.saved, true);
    assert.equal(res1.lotPlan, "Lot 412 RP214890");
    assert.equal(res1.lotAreaM2, 812);
    assert.equal(res1.surveySigned, false);
    assert.equal(res1.gateH1Status, "HOLD_UNSIGNED");

    const res2 = executeUpdateSiteSurvey(
      "job-c1",
      { expectedJobId: "job-c1", surveyorRef: "IND-11 #QLD-4120", surveySigned: true, maxSiteCoverPct: 35 },
      storage,
    );
    assert.equal(res2.surveySigned, true);
    assert.equal(res2.gateH1Status, "SIGNED");
    assert.equal(res2.surveyorRef, "IND-11 #QLD-4120");

    const steps = buildFormStepsForTool("update_site_survey", { loadPreset: "lot412-draft", surveySigned: true });
    assert.deepEqual(steps.map((s) => s.kind), ["click", "type", "check"]);
  });

  it("create_bcf_issue persists a valid BCF 2.1 issue with IFC reference and optional comment", () => {
    const storage = new MemStorage();
    const design = emptyProject("job-c1");
    const res = executeCreateBcfIssue(
      "job-c1",
      {
        expectedJobId: "job-c1",
        title: "C1-MON-04 ENGINEERING HOLD — Class P piers",
        description: "Zero works inside 6.4m Tallowwood TPZ.",
        topicType: "Issue",
        topicStatus: "Open",
        comment: "Await RPEQ Form 15.",
      },
      { storage, design },
    );
    assert.equal(res.saved, true);
    assert.equal(res.totalTopics, 1);
    assert.ok(res.guid.length > 10);
    assert.ok(res.referencedParts >= 1);

    const steps = buildFormStepsForTool("create_bcf_issue", { title: "Hold", description: "TPZ" });
    assert.deepEqual(steps.map((s) => s.kind), ["type", "type", "check", "submit"]);
  });

  it("add_priced_line appends both 10% GST and 0% GST-free draft lines cleanly", async () => {
    let lib = emptyPriceBookLibrary("job-c1");
    const readSession = (): PriceBookSession => ({ value: lib, raw: JSON.stringify(lib), blocked: false, error: null });
    const saveSession = async (_s: PriceBookSession, next: PriceBookSession["value"]): Promise<PriceBookSession> => {
      lib = next;
      return { value: lib, raw: JSON.stringify(lib), blocked: false, error: null };
    };
    const notified: string[] = [];

    const r1 = await executeAddPricedLine(
      "job-c1",
      {
        expectedJobId: "job-c1",
        description: "Class P bored piers",
        quantity: 16,
        unit: "ea",
        rate: 1420,
        taxBasis: "exclusive",
        taxPercent: 10,
        currency: "AUD",
      },
      { readSession, saveSession, notifyChanged: (k) => notified.push(k) },
    );
    const r2 = await executeAddPricedLine(
      "job-c1",
      {
        expectedJobId: "job-c1",
        description: "Council BA & QBCC statutory fees (GST-Free)",
        quantity: 1,
        unit: "item",
        rate: 6450,
        taxBasis: "exclusive",
        taxPercent: 0,
        currency: "AUD",
      },
      { readSession, saveSession, notifyChanged: (k) => notified.push(k) },
    );
    assert.equal(r1.worksheetLines, 1);
    assert.equal(r2.worksheetLines, 2);
    assert.equal(r2.taxPercent, "0");
    assert.equal(notified.length, 2);

    const steps = buildFormStepsForTool("add_priced_line", { description: "Piers", quantity: 16, rate: 1420, taxPercent: 10 });
    assert.deepEqual(steps.map((s) => s.kind), ["type", "type", "type", "type", "submit"]);
  });

  it("update_scope_checklist sets jobType, marks trades N/A with reason, and rejects unknown trade keys", () => {
    const storage = new MemStorage();
    const res = executeUpdateScopeChecklist(
      "job-c1",
      {
        expectedJobId: "job-c1",
        jobType: "house",
        markNa: [{ tradeKey: "gas", note: "All-electric home" }],
      },
      storage,
    );
    assert.equal(res.jobType, "house");
    assert.deepEqual(res.naTrades, ["gas"]);

    assert.throws(
      () => executeUpdateScopeChecklist("job-c1", { expectedJobId: "job-c1", markNa: [{ tradeKey: "fake_trade" }] }, storage),
      /Unknown scope checklist trade key/i,
    );
  });

  it("add_project_memory_note appends single & batch notes cleanly and preserves order", async () => {
    const state: { prof: ContextProfile | null } = { prof: null };
    const readProfile = async () => state.prof;
    const writeProfile = async (next: ContextProfile) => {
      state.prof = next;
      return next;
    };

    const r1 = await executeAddProjectMemoryNote(
      "job-c1",
      { expectedJobId: "job-c1", note: "M01 Lot 412 RP214890 (812.00 m2)" },
      { readProfile, writeProfile },
    );
    const r2 = await executeAddProjectMemoryNote(
      "job-c1",
      { expectedJobId: "job-c1", notes: ["M02 Max site cover 35%", "M03 TPZ 6.4m"] },
      { readProfile, writeProfile },
    );
    assert.equal(r1.totalProjectNotes, 1);
    assert.equal(r2.totalProjectNotes, 3);
    assert.equal(r2.addedCount, 2);
    assert.deepEqual(state.prof?.projectNotes, [
      "M01 Lot 412 RP214890 (812.00 m2)",
      "M02 Max site cover 35%",
      "M03 TPZ 6.4m",
    ]);
  });
});
