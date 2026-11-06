import { test } from "node:test";
import assert from "node:assert/strict";
import { demonstration } from "./model.ts";
import { designQuantities } from "./geometry.ts";
import { designQuantitiesTable } from "./designTables.ts";
import { designRowAreaBasis } from "./designQuantityBasis.ts";
import { tableCsv } from "../tabular.ts";

// T-05: the exported Design quantities say what each area rests on. The roof's quantity is its sloped surface, and a file that
// lists 73.938 for it next to the walls' net face areas must also say that 68.310 m2 is the plan area and is not the quantity.

const PITCH = 22.5;
const SLOPE_FACTOR = 1 / Math.cos((PITCH * Math.PI) / 180);
// The demonstration roof: a 9000 x 6000 mm rectangle with 450 mm eaves all round, every edge at 22.5 degrees. Plain arithmetic, not the app's own area code.
const PLAN_M2 = ((9000 + 2 * 450) * (6000 + 2 * 450)) / 1e6;

const header = (table: ReturnType<typeof designQuantitiesTable>, name: string) => table.columns.findIndex((c) => c.header === name);

test("T-05: the roof covering's basis is the sloped surface, with the plan area stated and said not to be the quantity", () => {
  const p = demonstration("job");
  const roof = p.roofs[0]!;
  const row = designQuantities(p).rows.find((r) => r.id === roof.id)!;
  const basis = designRowAreaBasis(p, row);
  assert.match(basis.text, /^sloped roof surface at 22\.5 deg pitch \(this is the quantity; the plan area is smaller and is not the quantity\)$/);
  assert.ok(basis.planAreaM2 !== null && Math.abs(basis.planAreaM2 - PLAN_M2) < 1e-6, `the plan area is ${PLAN_M2} m2, not ${basis.planAreaM2}`);
  assert.ok(Math.abs(row.areaM2 - PLAN_M2 * SLOPE_FACTOR) < 1e-6, "the row's own quantity is the plan area over cos(22.5 deg)");
  assert.ok(Math.abs(row.areaM2 / basis.planAreaM2 - SLOPE_FACTOR) < 1e-9, "quantity over the stated plan area is 1 / cos(22.5 deg)");
});

test("T-05: a flat roof says its surface equals its plan area", () => {
  const p = demonstration("job");
  for (const edge of p.roofs[0]!.edges) edge.pitch = 0;
  const row = designQuantities(p).rows.find((r) => r.id === p.roofs[0]!.id)!;
  const basis = designRowAreaBasis(p, row);
  assert.equal(basis.text, "roof surface at 0 deg pitch, flat, so equal to the plan area (this is the quantity)");
  assert.ok(basis.planAreaM2 !== null && Math.abs(basis.planAreaM2 - row.areaM2) < 1e-9);
});

test("T-05: edges at different pitches state the range", () => {
  const p = demonstration("job");
  p.roofs[0]!.edges.forEach((edge, i) => { edge.pitch = i === 0 ? 20 : 35; });
  const row = designQuantities(p).rows.find((r) => r.id === p.roofs[0]!.id)!;
  const basis = designRowAreaBasis(p, row);
  assert.match(basis.text, /^sloped roof surface at 20 to 35 deg pitch \(this is the quantity/);
  assert.ok(basis.planAreaM2 !== null && basis.planAreaM2 < row.areaM2, "the plan area is smaller than the sloped quantity");
});

test("T-05: walls, the flat slab and the roof trims each say what their area is, and none claims a roof surface", () => {
  const p = demonstration("job");
  const rows = designQuantities(p).rows;
  const slab = rows.find((r) => r.layerId === "slab")!;
  const slabBasis = designRowAreaBasis(p, slab);
  assert.equal(slabBasis.text, "plan area of a flat slab (the slab has no slope, so this is also its surface)");
  assert.ok(slabBasis.planAreaM2 !== null && Math.abs(slabBasis.planAreaM2 - slab.areaM2) < 1e-12, "a flat slab's plan area is its quantity");
  const wallRows = rows.filter((r) => p.walls.some((w) => w.id === r.wallId));
  assert.ok(wallRows.length >= 5);
  for (const row of wallRows) {
    const basis = designRowAreaBasis(p, row);
    assert.equal(basis.text, "wall face, net of openings (a vertical surface)");
    assert.equal(basis.planAreaM2, null, "a wall face has no plan area");
  }
  const trims = rows.filter((r) => r.layerId === "fascia" || r.layerId === "gutter");
  assert.equal(trims.length, 2);
  for (const row of trims) {
    const basis = designRowAreaBasis(p, row);
    assert.equal(basis.text, "trim face area from the authored profile (not the roof surface)");
    assert.equal(basis.planAreaM2, null);
  }
});

test("T-05: a row whose element is not in the design says its basis is not established, and gives no plan area", () => {
  const p = demonstration("job");
  const lost = designRowAreaBasis(p, { wallId: "no-such-element", layerId: "roof" });
  assert.deepEqual(lost, { text: "basis not established", planAreaM2: null });
});

test("T-05: the quantities table keeps its nine columns and values and adds the basis after them", () => {
  const p = demonstration("job");
  const table = designQuantitiesTable(p);
  assert.deepEqual(table.columns.slice(0, 9).map((c) => c.header), ["Design material", "Net area", "Material volume", "Weight", "Order area", "Waste", "Cost", "Rate reference", "Rate revision"]);
  assert.deepEqual(table.columns.slice(9).map((c) => [c.header, c.type, c.unit ?? null]), [["Area basis", "text", null], ["Plan (projected) area", "number", "m2"]]);
  const quantities = designQuantities(p);
  assert.equal(table.rows.length, quantities.rows.length);
  table.rows.forEach((cells, i) => {
    const r = quantities.rows[i]!;
    assert.deepEqual(cells.slice(0, 9), [r.name, r.areaM2, r.materialVolumeM3, r.weightKg, r.orderAreaM2, r.allowancePercent, r.cost, r.supplierReference, r.rateRevision]);
    assert.deepEqual(cells.slice(9), (({ text, planAreaM2 }) => [text, planAreaM2])(designRowAreaBasis(p, r)));
    assert.ok(typeof cells[9] === "string" && cells[9].length > 0, "every row states a basis");
  });
});

test("T-05: the CSV of the quantities carries the roof's basis and its plan area as a plain number", () => {
  const p = demonstration("job");
  const csv = tableCsv(designQuantitiesTable(p));
  const lines = csv.trim().split("\r\n");
  assert.match(lines[0]!, /"Area basis","Plan \(projected\) area \(m2\)"$/);
  const roofLine = lines.find((line) => line.startsWith('"Main roof / covering build-up unspecified"'))!;
  assert.ok(roofLine.includes('"sloped roof surface at 22.5 deg pitch (this is the quantity; the plan area is smaller and is not the quantity)"'));
  assert.ok(Math.abs(Number(roofLine.slice(roofLine.lastIndexOf(",") + 1)) - PLAN_M2) < 1e-6, "the last cell is the plan area, an unquoted number: " + roofLine);
  const wallLine = lines.find((line) => line.startsWith('"Wall 1 / Brickwork"'))!;
  assert.ok(wallLine.endsWith('"wall face, net of openings (a vertical surface)",'), "a wall's plan area cell is empty");
});

test("T-05: the table's plan-area and basis cells follow the design: a pitch change moves them", () => {
  const p = demonstration("job");
  const before = designQuantitiesTable(p);
  for (const edge of p.roofs[0]!.edges) edge.pitch = 30;
  const after = designQuantitiesTable(p);
  const roofIndex = before.rows.findIndex((cells) => String(cells[0]).startsWith("Main roof / covering"));
  assert.notEqual(before.rows[roofIndex]![1], after.rows[roofIndex]![1], "the sloped quantity moves with the pitch");
  assert.equal(before.rows[roofIndex]![10], after.rows[roofIndex]![10], "the plan area does not move with the pitch");
  assert.match(String(after.rows[roofIndex]![9]), /at 30 deg pitch/);
  assert.match(String(before.rows[roofIndex]![9]), /at 22\.5 deg pitch/);
  assert.equal(header(after, "Area basis"), 9);
});
