import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// The measurements table is laid out with table-layout: fixed, so a column without its own width gets only what the
// others leave. When the widths add up to the table's minimum width, a column without one is 0 px wide and its text
// wraps one character per line. This happened when the Calibration column was added after the widths were set.
const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const view = readFileSync(new URL("./TakeoffItemsView.tsx", import.meta.url), "utf8");

const header = view.match(/<thead><tr>(<th>Measurement<\/th>.*?)<\/tr><\/thead>/)?.[1] ?? "";
const columns = [...header.matchAll(/<th>([^<]+)<\/th>/g)].map((m) => m[1]);
const widths = new Map([...styles.matchAll(/\.takeoff-measurements-table th:nth-child\((\d+)\), \.takeoff-measurements-table td:nth-child\(\1\) \{ width: (\d+)px; \}/g)]
  .map((m) => [Number(m[1]), Number(m[2])] as const));
const table = styles.match(/\.takeoff-measurements-table \{([^}]*)\}/)?.[1] ?? "";
const minWidth = Number(table.match(/min-width: (\d+)px/)?.[1]);
const fluidWidth = Number(table.match(/width: max\(100%, (\d+)px\)/)?.[1]);

test("every measurements-table column has its own fixed width", () => {
  assert.deepEqual(columns, ["Measurement", "Sheet", "Calibration", "Quantity", "Item", "Source", "Model parts"]);
  assert.deepEqual([...widths.keys()].sort((a, b) => a - b), columns.map((_, i) => i + 1), "one width rule per column, none for a column that does not exist");
});

test("the widths make up the table's minimum width, so no column is squeezed to nothing", () => {
  const sum = [...widths.values()].reduce((a, b) => a + b, 0);
  assert.equal(minWidth, sum);
  assert.equal(fluidWidth, sum);
});

test("each column is wide enough for what it holds", () => {
  const at = (name: string) => widths.get(columns.indexOf(name) + 1) ?? 0;
  assert.ok(at("Calibration") >= 170, `Calibration ${at("Calibration")} px`);
  assert.ok(at("Item") >= 158, `Item ${at("Item")} px: the item choice`);
  assert.ok(at("Source") >= 158, `Source ${at("Source")} px: the Open region button and its note`);
  assert.ok(at("Model parts") >= 220, `Model parts ${at("Model parts")} px: the part choice and its note`);
});
