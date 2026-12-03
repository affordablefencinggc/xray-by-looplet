import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { LANES, LAUNCH_SCOPE, categoryOf, checkRegisterExport, parseCsv, readRegister, summarise, toGo } from "./register-status.mjs";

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

const fixtureColumns = ["ID", "Requirement", "Acceptance test", "State", "Checked", "Assessment"];
const first = ["A-01", "Reviewed totals", 'Round-trip "A-1", 2.5 mm!', "partial", "no", "State: partial. Reviewed."];
const second = ["B-01", "Saved view", "Reopen the original page", "verified", "yes", "State: verified. Saved."];
const source = [
  '- [ ] **A-01 Reviewed totals** — Round-trip "A-1", 2.5 mm!. State: partial. Reviewed.',
  "- [x] **B-01 Saved view** - Reopen the original page. State: verified. Saved.",
].join("\r\n");
function fixtureCsv(rows) {
  return "\uFEFF" + [fixtureColumns, ...rows].map(cells => cells.map(value => '"' + value.replaceAll('"', '""') + '"').join(",")).join("\r\n");
}

test("register parity compares IDs in any order and permits the Markdown sentence delimiter", () => {
  for (const separator of ["-", "–", "—"]) {
    const result = checkRegisterExport(source.replace("** — ", `** ${separator} `), fixtureCsv([second, first]));
    assert.deepEqual(result, { registerRows: 2, csvRows: 2, differences: [] });
  }
});

test("register parity identifies every changed field and preserves punctuation inside an acceptance", () => {
  const changed = ["A-01", "Other", 'Round trip "A-1", 25 mm?', "gap", "yes", first[5] + " Extra."];
  const { differences } = checkRegisterExport(source, fixtureCsv([changed, second]));
  for (const field of fixtureColumns.slice(1)) assert.ok(differences.some(issue => issue.startsWith(`A-01 ${field}:`)), field);
  assert.equal(differences.length, 5);
  for (const criterion of ['Round-trip "A-1", 2.5 mm', 'Round-trip "A-1", 2.5 mm?']) {
    const result = checkRegisterExport(source, fixtureCsv([[...first.slice(0, 2), criterion, ...first.slice(3)], second]));
    assert.equal(result.differences.length, 1);
  }
  const ellipsis = source.replace('2.5 mm!.', '2.5 mm...');
  const shortEllipsis = first.map((value, i) => i === 2 ? value.replace("!", "..") : value);
  assert.equal(checkRegisterExport(ellipsis, fixtureCsv([shortEllipsis, second])).differences.length, 1);
});

test("register parity reports duplicate, missing, unexpected and malformed rows without a false empty pass", () => {
  const extra = ["C-01", ...second.slice(1)];
  const csv = fixtureCsv([first, first, extra]);
  const { differences } = checkRegisterExport(source + "\n" + source.split("\r\n")[0], csv);
  assert.match(differences.join("\n"), /A-01.*duplicate.*register/i);
  assert.match(differences.join("\n"), /A-01.*duplicate.*CSV/i);
  assert.match(differences.join("\n"), /B-01.*missing.*CSV/i);
  assert.match(differences.join("\n"), /C-01.*absent.*register/i);
  assert.ok(checkRegisterExport(source.replace("State: partial", "Missing assessment"), fixtureCsv([first, second])).differences.length > 0);
  assert.ok(checkRegisterExport("", fixtureCsv([])).differences.length > 0);
});
