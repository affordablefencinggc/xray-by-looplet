import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildCuttingSchedule, cuttingSchedulePage } from "./cuttingSchedule.ts";
import { calculateStockNesting, generateCutsFromRoofTakeoff, type NestedSheet } from "./stockNesting.ts";
import { calculateRoofTakeoff, generateStandardHipRoof } from "./roofGeometry.ts";

const fixture = () => calculateStockNesting(generateCutsFromRoofTakeoff(calculateRoofTakeoff(generateStandardHipRoof(14, 8, 22.5, 0.45)), 0.762));

describe("cutting schedule presentation", () => {
  it("groups repeated layouts without losing a sheet, cut identity or original quantity", () => {
    const result = fixture();
    const before = JSON.stringify(result);
    const groups = buildCuttingSchedule(result.sheets);
    assert.ok(groups.length < result.totalStockSheets / 2);
    const all = groups.flatMap(g => g.sheets);
    assert.deepEqual(all.map(s => s.sheetIndex).sort((a, b) => a - b), result.sheets.map(s => s.sheetIndex));
    assert.deepEqual(all.flatMap(s => s.cuts.map(c => c.cutId)).sort(), result.sheets.flatMap(s => s.cuts.map(c => c.cutId)).sort());
    assert.ok(Math.abs(groups.reduce((sum, g) => sum + g.netCost, 0) - result.netMaterialCost) < 0.01);
    assert.equal(JSON.stringify(result), before);
    for (const sheet of all) assert.equal(sheet, result.sheets[sheet.sheetIndex]);
  });

  it("does not group layouts differing in a value hidden by display rounding", () => {
    const sheet = fixture().sheets[0];
    for (const field of ["stockLengthM", "usedLengthM", "kerfLossM", "offcutLengthM", "grossCost", "salvageCredit", "netCost"] as const) {
      const changed = { ...sheet, sheetIndex: 999, [field]: sheet[field] + 0.00001 };
      assert.equal(buildCuttingSchedule([sheet, changed]).length, 2, field);
    }
    const changed: NestedSheet = structuredClone(sheet);
    changed.sheetIndex = 999;
    changed.cuts[0].startOffsetM += 0.00001;
    assert.equal(buildCuttingSchedule([sheet, changed]).length, 2);
  });

  it("filters actual sheets before grouping so matching labels are not lost", () => {
    const result = fixture();
    const cut = result.sheets[3].cuts[0];
    const search = buildCuttingSchedule(result.sheets, { query: `  ${cut.label.toUpperCase()}  ` });
    assert.ok(search.length);
    for (const sheet of search.flatMap(g => g.sheets)) assert.ok(sheet.cuts.some(c => c.label.toLowerCase().includes(cut.label.toLowerCase())));
    assert.equal(buildCuttingSchedule(result.sheets, { query: "absent roof face" }).length, 0);
    assert.equal(buildCuttingSchedule(result.sheets, { query: `Sheet #${result.totalStockSheets}` }).flatMap(g => g.sheets).length, 1);
  });

  it("supports reusable and scrap filters without mutating full totals", () => {
    const result = fixture();
    const before = JSON.stringify(result);
    for (const offcut of ["reusable", "scrap"] as const) {
      const sheets = buildCuttingSchedule(result.sheets, { offcut }).flatMap(g => g.sheets);
      assert.equal(sheets.length, result.sheets.filter(s => s.offcutClassification === offcut).length);
      assert.ok(sheets.every(s => s.offcutClassification === offcut));
    }
    assert.equal(JSON.stringify(result), before);
  });

  it("every-sheet view retains order and individual cost", () => {
    const result = fixture();
    const groups = buildCuttingSchedule(result.sheets, { grouped: false });
    assert.equal(groups.length, result.totalStockSheets);
    groups.forEach((g, index) => { assert.equal(g.sheets.length, 1); assert.equal(g.sheets[0], result.sheets[index]); assert.equal(g.netCost, result.sheets[index].netCost); });
  });

  it("paginates all sheets once and clamps after filtering or recalculation", () => {
    const groups = buildCuttingSchedule(fixture().sheets, { grouped: false });
    const all = [];
    for (let index = 0; index < Math.ceil(groups.length / 10); index++) {
      const page = cuttingSchedulePage(groups, index);
      assert.ok(page.groups.length <= 10);
      all.push(...page.groups);
    }
    assert.deepEqual(all, groups);
    assert.equal(cuttingSchedulePage(groups.slice(0, 2), 5).page, 0);
    assert.equal(cuttingSchedulePage(groups, -1).page, 0);
    assert.deepEqual(cuttingSchedulePage([], 8), { page: 0, pageCount: 1, groups: [] });
  });
});