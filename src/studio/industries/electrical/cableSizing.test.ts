import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateCableSizingSelection,
  parseCableSizingTableCsv,
  type CableSizingInputs,
} from "./cableSizing.ts";

const synthetic = "SYNTHETIC TEST TABLE - not a standard";
const header = "size_mm2,installation_method,capacity_a,mv_per_a_m,source,edition";
const csv = (...rows: string[]) => [header, ...rows].join("\n");
const row = (size: string, capacity: string, mv: string, method = "SIM-ROUTE", source = synthetic, edition = synthetic) =>
  `${size},${method},${capacity},${mv},${source},${edition}`;
const inputs = (over: Partial<CableSizingInputs> = {}): CableSizingInputs => ({
  installationMethod: "SIM-ROUTE",
  designCurrentA: { value: "19", sourceReference: "Synthetic current worksheet, revision A" },
  routeLengthM: { value: "30", sourceReference: "Synthetic route note, revision A" },
  supplyVoltageV: { value: "230", sourceReference: "Synthetic supply note, revision A" },
  phaseCount: "3",
  phaseCountSourceReference: "Synthetic phase note, revision A",
  maxDropPercent: { value: "0.3", sourceReference: "Synthetic allowed-drop note, revision A" },
  deratingFactor: { value: "0.75", sourceReference: "Synthetic installation note, revision A" },
  ...over,
});

test("the supplied CSV table is read through the shared bounded reader and retains row sources", () => {
  const parsed = parseCableSizingTableCsv(csv(row("1", "20", "5"), row("2", "30", "2")), "sample.csv");
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].sizeMm2, 1);
  assert.equal(parsed.rows[0].installationMethod, "SIM-ROUTE");
  assert.equal(parsed.rows[0].capacityA, 20);
  assert.equal(parsed.rows[0].mvPerAmpM, 5);
  assert.equal(parsed.rows[0].source, synthetic);
  assert.equal(parsed.rows[0].edition, synthetic);
  assert.equal(parsed.fileName, "sample.csv");
});

test("unknown, missing, repeated columns and header-only CSV are refused with line context", () => {
  const cases = [
    [header + ",vendor_code\n" + row("1", "20", "5"), /Line 1: column 7 is "vendor_code"/],
    ["size_mm2,installation_method,capacity_a,mv_per_a_m,source\n1,SIM-ROUTE,20,5,source", /Line 1: the header has no "edition" column/],
    ["size_mm2,installation_method,capacity_a,mv_per_a_m,source,edition,source\n1,SIM-ROUTE,20,5,source,edition,source", /Line 1: the "source" column appears twice/],
    [header, /header is there but no cable rows follow/],
  ] as const;
  for (const [text, message] of cases) {
    const parsed = parseCableSizingTableCsv(text);
    assert.equal(parsed.ok, false);
    if (!parsed.ok) assert.match(parsed.problems.join(" "), message);
  }
});

test("non-numeric, non-positive, missing source or edition, and wrong row lengths are refused all at once", () => {
  const cases = [
    [row("one", "20", "5"), /Line 2: size_mm2 must be a positive explicit decimal/],
    [row("1", "0", "5"), /Line 2: capacity_a must be greater than zero/],
    [row("1", "20", "-5"), /Line 2: mv_per_a_m must be a positive explicit decimal/],
    [row("1", "20", "5", "SIM-ROUTE", "", synthetic), /Line 2: source cannot be empty/],
    [row("1", "20", "5", "SIM-ROUTE", synthetic, " "), /Line 2: edition cannot be empty/],
    ["1,SIM-ROUTE,20,5,source" , /Line 2: the row has 5 fields but the header has 6/],
  ] as const;
  for (const [badRow, message] of cases) {
    const parsed = parseCableSizingTableCsv(csv(badRow));
    assert.equal(parsed.ok, false);
    if (!parsed.ok) assert.match(parsed.problems.join(" "), message);
  }
});

test("a repeated numeric size and installation method is rejected on its later line", () => {
  const parsed = parseCableSizingTableCsv(csv(row("1", "20", "5"), row("1.0", "22", "4")));
  assert.equal(parsed.ok, false);
  if (!parsed.ok) assert.match(parsed.problems.join(" "), /Line 3: size 1 mm2 and installation method SIM-ROUTE duplicate line 2/);
});

test("different installation methods can each have the same size", () => {
  const parsed = parseCableSizingTableCsv(csv(row("1", "20", "5", "SIM-ROUTE"), row("1", "30", "3", "SIM-TRAY")));
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.equal(parsed.rows.length, 2);
});

test("selection steps up to the smallest size that passes capacity and supplied voltage drop", () => {
  const parsed = parseCableSizingTableCsv(csv(row("1", "20", "5"), row("2", "30", "2"), row("4", "45", "1")));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const result = calculateCableSizingSelection(parsed.rows, inputs());
  assert.equal(result.status, "selected");
  if (result.status !== "selected") return;
  assert.equal(result.selected.row.sizeMm2, 4);
  assert.equal(result.selected.deratedCapacityA, 33.75);
  assert.equal(result.selected.currentMarginA, 14.75);
  assert.equal(result.selected.dropV, 0.57);
  assert.equal(result.selected.dropPercent, (0.57 / 230) * 100);
  assert.equal(result.selected.dropMarginPercentPoints, 0.3 - (0.57 / 230) * 100);
  assert.equal(result.selected.row.source, synthetic);
  assert.equal(result.selected.row.edition, synthetic);
  assert.equal(result.phaseCount, 3);
  assert.match(result.phaseNote, /no extra phase multiplier/);
  assert.equal(result.wording, "reproduces a calculation made with the table you supplied");
});

test("a smaller size is selected when it passes both stated tests", () => {
  const parsed = parseCableSizingTableCsv(csv(row("1", "20", "5"), row("2", "30", "2"), row("4", "45", "1")));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const result = calculateCableSizingSelection(parsed.rows, inputs({ maxDropPercent: { value: "0.6", sourceReference: "Synthetic allowed-drop note, revision A" } }));
  assert.equal(result.status, "selected");
  if (result.status === "selected") assert.equal(result.selected.row.sizeMm2, 2);
});

test("no row satisfying both reports nearest capacity and drop rows independently", () => {
  const parsed = parseCableSizingTableCsv(csv(
    row("1", "10", "5"),
    row("2", "40", "10"),
    row("4", "25", "1"),
  ));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const result = calculateCableSizingSelection(parsed.rows, inputs({
    designCurrentA: { value: "35", sourceReference: "Synthetic current worksheet, revision A" },
    maxDropPercent: { value: "0.3", sourceReference: "Synthetic allowed-drop note, revision A" },
    deratingFactor: { value: "1", sourceReference: "Synthetic installation note, revision A" },
  }));
  assert.equal(result.status, "no-match");
  if (result.status !== "no-match") return;
  assert.equal(result.sentence, "no cable in your table satisfies both");
  assert.equal(result.nearestCurrent?.row.sizeMm2, 2);
  assert.equal(result.nearestCurrent?.currentMarginA, 5);
  assert.equal(result.nearestDrop?.row.sizeMm2, 4);
  assert.equal(result.nearestDrop?.dropMarginPercentPoints, 0.3 - (1.05 / 230) * 100);
});

test("a table without the stated installation method has no candidate", () => {
  const parsed = parseCableSizingTableCsv(csv(row("1", "20", "5", "SIM-TRAY")));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const result = calculateCableSizingSelection(parsed.rows, inputs());
  assert.equal(result.status, "no-match");
  if (result.status === "no-match") {
    assert.match(result.reason, /no rows.*SIM-ROUTE/i);
    assert.equal(result.nearestCurrent, null);
    assert.equal(result.nearestDrop, null);
  }
});

test("missing sources, non-positive operands and unsupported phase counts refuse calculation", () => {
  const parsed = parseCableSizingTableCsv(csv(row("1", "20", "5")));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const cases = [
    [inputs({ designCurrentA: { value: "0", sourceReference: "Synthetic" } }), /Design current must be greater than zero/],
    [inputs({ routeLengthM: { value: "30", sourceReference: " " } }), /Route length needs source text/],
    [inputs({ maxDropPercent: { value: "101", sourceReference: "Synthetic" } }), /Allowed voltage drop must be greater than zero and at most 100 percent/],
    [inputs({ deratingFactor: { value: "0", sourceReference: "Synthetic" } }), /Installation derating factor must be greater than zero/],
    [inputs({ phaseCount: "2" as CableSizingInputs["phaseCount"] }), /Phase count must be 1 or 3/],
  ] as const;
  for (const [input, message] of cases) {
    const result = calculateCableSizingSelection(parsed.rows, input);
    assert.equal(result.status, "invalid");
    if (result.status === "invalid") assert.match(result.problems.join(" "), message);
  }
});

test("selection does not mutate its rows or user inputs", () => {
  const parsed = parseCableSizingTableCsv(csv(row("1", "20", "5"), row("2", "30", "2")));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const rowSnapshot = JSON.stringify(parsed.rows);
  const input = inputs({ maxDropPercent: { value: "0.6", sourceReference: "Synthetic allowed-drop note, revision A" } });
  const inputSnapshot = JSON.stringify(input);
  calculateCableSizingSelection(parsed.rows, input);
  assert.equal(JSON.stringify(parsed.rows), rowSnapshot);
  assert.equal(JSON.stringify(input), inputSnapshot);
});