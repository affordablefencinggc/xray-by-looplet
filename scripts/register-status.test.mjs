import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { LANES, LAUNCH_SCOPE, categoryOf, parseCsv, readRegister, summarise, toGo } from "./register-status.mjs";

test("the generated CSV is read with its BOM, doubled quotes and newlines inside a cell", () => {
  const rows = parseCsv('\uFEFF"ID","Category","Requirement","State"\r\n"A-01","Admin ""accounts""","Two companies,\nnot one","gap"\r\n"A-02","Admin","x","verified"\r\n');
  assert.deepEqual(rows, [{ ID: "A-01", Category: 'Admin "accounts"', Requirement: "Two companies,\nnot one", State: "gap" }, { ID: "A-02", Category: "Admin", Requirement: "x", State: "verified" }]);
  assert.equal(categoryOf("SO-03"), "SO");
});

test("rows are summarised per category and the rows still to go exclude the verified ones", () => {
  const rows = [{ id: "N-01", category: "N", name: "Networks", state: "partial" }, { id: "N-02", category: "N", name: "Networks", state: "verified" }, { id: "B-01", category: "B", name: "Backups", state: "gap" }];
  assert.deepEqual(summarise(rows), [{ category: "N", name: "Networks", total: 2, states: { partial: 1, verified: 1 }, toGo: 1 }, { category: "B", name: "Backups", total: 1, states: { gap: 1 }, toGo: 1 }]);
  assert.deepEqual(toGo(rows, ["N"]).map((r) => r.id), ["N-01"]);
});

test("every category of the real register belongs to exactly one lane and the launch scope is a subset of them", () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const rows = readRegister(root);
  assert.ok(rows.length >= 375, "the whole register is read");
  const categories = [...new Set(rows.map((r) => r.category))];
  const lanes = Object.entries(LANES);
  for (const category of categories) assert.equal(lanes.filter(([, list]) => list.includes(category)).length, 1, `${category} is in exactly one lane`);
  for (const [, list] of lanes) for (const category of list) assert.ok(categories.includes(category), `${category} is a real category`);
  for (const category of LAUNCH_SCOPE) assert.ok(categories.includes(category));
});
