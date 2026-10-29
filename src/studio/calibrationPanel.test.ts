import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Calibration } from "./calibration";

const here = dirname(fileURLToPath(import.meta.url));
const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const compiledDir = mkdtempSync(join(cacheRoot, "calibration-panel-test-"));
const compiledPath = join(compiledDir, "CalibrationPanel.cjs");
const source = readFileSync(join(here, "CalibrationPanel.tsx"), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true,
  },
  fileName: "CalibrationPanel.tsx",
}).outputText;
// U-11: the panel reads feet and inches with units.ts, compiled beside it.
writeFileSync(join(compiledDir, "units.cjs"), ts.transpileModule(readFileSync(join(here, "units.ts"), "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  fileName: "units.ts",
}).outputText);
// T-02: the panel works out the separate-scales offer with calibrationAxes.ts (no runtime imports), compiled beside it.
writeFileSync(join(compiledDir, "calibrationAxes.cjs"), ts.transpileModule(readFileSync(join(here, "calibrationAxes.ts"), "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  fileName: "calibrationAxes.ts",
}).outputText);
writeFileSync(compiledPath, compiled.replaceAll('require("./units")', 'require("./units.cjs")').replaceAll('require("./calibrationAxes")', 'require("./calibrationAxes.cjs")'));
const require = createRequire(import.meta.url);
const { CalibrationPanel, deriveCalibrationPanelState, checkKnownDistance, MAX_KNOWN_DISTANCE } = require(compiledPath) as typeof import("./CalibrationPanel");

after(() => rmSync(compiledDir, { recursive: true, force: true }));

const firstCandidate = {
  id: "declared-a",
  pageRotationDeg: 0 as const,
  source: "declared" as const,
  metresPerUnit: 0.01,
  confidence: 0.82,
  inputDistance: null,
  knownDistanceM: null,
  points: null,
  provenance: { method: "PDF scale note", evidence: "Scale 1:100 on title block", documentId: "plan-1" },
};

const secondCandidate = {
  ...firstCandidate,
  id: "manual-b",
  source: "manual" as const,
  metresPerUnit: 0.012,
  confidence: 1,
  inputDistance: { value: 6, unit: "m" as const },
  knownDistanceM: 6,
  points: [{ x: 10, y: 10 }, { x: 510, y: 10 }] as [{ x: number; y: number }, { x: number; y: number }],
  provenance: { method: "Two-point measurement", evidence: "6 m boundary dimension", documentId: "plan-1" },
};

function calibration(overrides: Partial<Calibration> = {}): Calibration {
  return {
    sheet: 0,
    pageRotationDeg: 0,
    metresPerUnit: 1,
    source: "unverified",
    confidence: 0,
    locked: false,
    knownDistanceM: null,
    points: null,
    transform: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
    inputDistance: null,
    candidates: [],
    selectedCandidateId: null,
    conflict: null,
    ...overrides,
  };
}

const noop = () => {};

function render(value: Calibration | null, extras: Partial<React.ComponentProps<typeof CalibrationPanel>> = {}) {
  return renderToStaticMarkup(React.createElement(CalibrationPanel, {
    sheetNumber: 1,
    calibration: value,
    captureActive: false,
    capturedPoints: 0,
    distanceValue: "",
    unit: "m",
    onDistanceValueChange: noop,
    onUnitChange: noop,
    onStartCapture: noop,
    onCancelCapture: noop,
    onSelectCandidate: noop,
    onLock: noop,
    onUnlock: noop,
    ...extras,
  }));
}

describe("calibration panel trust states", () => {
  it("derives only locked calibrations as trusted", () => {
    assert.equal(deriveCalibrationPanelState(null), "uncalibrated");
    assert.equal(deriveCalibrationPanelState(calibration({ candidates: [firstCandidate] })), "uncalibrated");
    assert.equal(deriveCalibrationPanelState(calibration({ candidates: [firstCandidate], selectedCandidateId: firstCandidate.id })), "ready");
    assert.equal(deriveCalibrationPanelState(calibration({
      candidates: [firstCandidate, secondCandidate],
      conflict: { candidateIds: [firstCandidate.id, secondCandidate.id], maxRelativeDifference: 1 / 6 },
    })), "needs-resolution");
    assert.equal(deriveCalibrationPanelState(calibration({
      candidates: [firstCandidate, secondCandidate],
      selectedCandidateId: secondCandidate.id,
      conflict: { candidateIds: [firstCandidate.id, secondCandidate.id], maxRelativeDifference: 1 / 6 },
    })), "ready");
    assert.equal(deriveCalibrationPanelState(calibration({
      locked: true,
      source: "manual",
      confidence: 1,
      candidates: [secondCandidate],
      selectedCandidateId: secondCandidate.id,
    })), "locked");
  });

  it("renders candidate comparison and explicit conflict guidance without implying trust", () => {
    const markup = render(calibration({
      candidates: [firstCandidate, secondCandidate],
      conflict: { candidateIds: [firstCandidate.id, secondCandidate.id], maxRelativeDifference: 1 / 6 },
    }));

    assert.match(markup, /Needs resolution/);
    assert.match(markup, /Scale evidence conflicts/);
    assert.match(markup, /PDF scale note/);
    assert.match(markup, /Two-point measurement/);
    assert.match(markup, /Confidence 82%/);
    assert.match(markup, /Select the evidence you trust before locking/);
    assert.match(markup, /Lock scale/);
    assert.match(markup, /disabled=""/);
    assert.doesNotMatch(markup, /Scale is locked for measurements/);
  });

  it("exposes capture progress and replaces lock controls after a trusted lock", () => {
    const captureMarkup = render(null, { captureActive: true, capturedPoints: 1, distanceValue: "6" });
    assert.match(captureMarkup, /1 of 2 points captured/);
    assert.match(captureMarkup, /Cancel/);

    const lockedMarkup = render(calibration({
      metresPerUnit: secondCandidate.metresPerUnit,
      source: "manual",
      confidence: 1,
      locked: true,
      candidates: [secondCandidate],
      selectedCandidateId: secondCandidate.id,
    }));
    assert.match(lockedMarkup, /Locked scale/);
    assert.match(lockedMarkup, /Unlock to change/);
    assert.doesNotMatch(lockedMarkup, /Pick two points/);
  });
});

describe("known distance: a bad value is named, in words, and says how to fix it (U-09)", () => {
  const bad = (text: string, unit: "m" | "cm" | "mm" | "ft" | "in" = "m") => {
    const result = checkKnownDistance(text, unit);
    assert.equal(result.ok, false, `${JSON.stringify(text)} must not be accepted`);
    return result.ok ? "" : result.message ?? "";
  };

  it("accepts plain numbers, with or without a decimal point, and surrounding spaces", () => {
    for (const [text, value] of [["5.4", 5.4], ["5", 5], [".5", 0.5], ["5.", 5], [" 12.25 ", 12.25], ["1000000", 1000000], ["0.001", 0.001]] as const) {
      assert.deepEqual(checkKnownDistance(text, "m"), { ok: true, value }, text);
    }
  });

  it("says nothing while the box is empty or only a lone point has been typed", () => {
    assert.deepEqual(checkKnownDistance("", "m"), { ok: false, message: null });
    assert.deepEqual(checkKnownDistance("   ", "m"), { ok: false, message: null });
    assert.deepEqual(checkKnownDistance(".", "m"), { ok: false, message: null });
  });

  it("names a word that is not a number, and what to type instead", () => {
    assert.equal(bad("abc"), '"abc" is not a number. Type the length as digits, for example 5.4.');
    assert.doesNotMatch(bad("abc"), /greater than zero/);
  });

  it("names zero and negative values for what they are", () => {
    assert.equal(bad("0"), '"0" is not a distance. Type a length greater than zero, for example 5.4.');
    assert.equal(bad("0.00"), '"0.00" is not a distance. Type a length greater than zero, for example 5.4.');
    assert.equal(bad("-3"), '"-3" is below zero. Type the length as a positive number, for example 5.4.');
  });

  it("tells a decimal comma and a thousands comma to use a point and no comma", () => {
    assert.equal(bad("5,4"), '"5,4" has a comma. Use a point for decimals, for example 5.4, and no commas for thousands.');
    assert.match(bad("1,200"), /has a comma/);
  });

  it("tells a value typed with its unit to type the number only and use the Unit box", () => {
    assert.equal(bad("5 m"), '"5 m" includes a unit. Type only the number and choose the unit in the Unit box.');
    assert.match(bad("120mm"), /includes a unit/);
    assert.match(bad("5ft"), /includes a unit/);
  });

  it("refuses exponent, hexadecimal and infinite spellings that Number() would have let through", () => {
    for (const text of ["1e5", "0x10", "Infinity", "1e400"]) assert.match(bad(text), /is not a number/, text);
  });

  it("refuses a value above the one the assistant's own calibration tool allows, naming the unit", () => {
    assert.equal(MAX_KNOWN_DISTANCE, 1_000_000);
    assert.equal(bad("99999999999"), "99999999999 m is more than the 1,000,000 m limit. Check the number and the unit.");
    assert.equal(bad("1000001", "mm"), "1000001 mm is more than the 1,000,000 mm limit. Check the number and the unit.");
  });

  it("shortens a very long entry in the message instead of printing all of it", () => {
    const message = bad("x".repeat(200));
    assert.ok(message.length < 140, message.length + " characters");
    assert.match(message, /^"x{24}\.\.\."/);
  });

  it("renders the message under the box as an announced alert, ties it to the box, keeps what was typed and disables Pick two points", () => {
    const markup = render(null, { distanceValue: "abc" });
    assert.match(markup, /<p id="calibration-distance-problem" class="calibration-field-error" role="alert">&quot;abc&quot; is not a number\./);
    assert.match(markup, /aria-describedby="calibration-distance-problem"/);
    assert.match(markup, /aria-invalid="true"/);
    assert.match(markup, /value="abc"/);
    assert.match(markup, /<button[^>]*disabled=""[^>]*>Pick two points<\/button>/);
    // The message sits between the distance row and the button, not after the button.
    assert.ok(markup.indexOf("calibration-distance-problem") < markup.indexOf(">Pick two points</button>"), "message comes before the button");
  });

  it("renders nothing for a valid distance, and nothing for an empty box", () => {
    const fine = render(null, { distanceValue: "5.4" });
    assert.doesNotMatch(fine, /calibration-field-error|role="alert"/);
    assert.match(fine, /aria-invalid="false"/);
    assert.doesNotMatch(fine, /<button[^>]*disabled=""[^>]*>Pick two points<\/button>/);
    const empty = render(null, { distanceValue: "" });
    assert.doesNotMatch(empty, /calibration-field-error/);
    assert.match(empty, /<button[^>]*disabled=""[^>]*>Pick two points<\/button>/);
  });

  it("judges the limit against the unit that is chosen", () => {
    assert.match(render(null, { distanceValue: "2000000", unit: "mm" }), /2000000 mm is more than the 1,000,000 mm limit/);
  });
});

describe("known distance in feet and inches (U-11 delivery 3)", () => {
  it("reads feet and inches when the Unit box is ft or in, exactly", () => {
    // 13' 1 1/2" = 157.5 in = 13.125 ft.
    assert.deepEqual(checkKnownDistance("13' 1 1/2\"", "ft"), { ok: true, value: 13.125 });
    assert.deepEqual(checkKnownDistance("13' 1 1/2\"", "in"), { ok: true, value: 157.5 });
    assert.deepEqual(checkKnownDistance("6\"", "ft"), { ok: true, value: 0.5 });
    assert.deepEqual(checkKnownDistance("13.5", "ft"), { ok: true, value: 13.5 }, "a plain number is still read in the Unit box");
    assert.deepEqual(checkKnownDistance("13 ft 1.5 in", "ft"), { ok: true, value: 13.125 }, "written-out feet and inches too");
  });
  it("in a metric Unit box, feet and inches are still a unit typed in the box, and the message says to choose ft", () => {
    const result = checkKnownDistance("13' 6\"", "m");
    assert.equal(result.ok, false);
    assert.match(result.ok ? "" : result.message ?? "", /choose ft in the Unit box/);
  });
  it("refuses feet and inches that do not make a length", () => {
    for (const text of ["12' 13\"", "0'", "1/0\""]) assert.equal(checkKnownDistance(text, "ft").ok, false, text);
  });
  it("puts feet first in the Unit box when imperial is chosen, and shows a feet-and-inches example", () => {
    const units = require(join(compiledDir, "units.cjs"));
    let markup = "";
    try { units.chooseUnitSystem("imperial"); markup = render(null, { unit: "ft" }); } finally { units.chooseUnitSystem("metric"); }
    assert.match(markup, /<select[^>]*><option value="ft" selected="">ft<\/option><option value="in">in<\/option><option value="m">m<\/option>/);
    assert.match(markup, /placeholder="e.g. 13&#x27; 6&quot; or 13.5"/);
    const metric = render(null, { unit: "m" });
    assert.match(metric, /<option value="m" selected="">m<\/option><option value="cm">cm<\/option>/);
  });
});

describe("T-02: a second reference and separate scales across and down", () => {
  const twoPoint = (id: string, points: [{ x: number; y: number }, { x: number; y: number }], metres: number, units: number) => ({
    ...secondCandidate, id, metresPerUnit: metres / units, inputDistance: { value: metres, unit: "m" as const }, knownDistanceM: metres, points,
    provenance: { method: id === "manual-sheet-0" ? "two-point" : "two-point (second reference)", evidence: "Sheet 1 manual known distance", documentId: "plan-1" },
  });
  // 500 units across are 5 m; 300 units down are 3.09 m.
  const across = twoPoint("manual-sheet-0", [{ x: 100, y: 100 }, { x: 600, y: 100 }], 5, 500);
  const down = twoPoint("manual-sheet-0-second", [{ x: 100, y: 100 }, { x: 100, y: 400 }], 3.09, 300);
  const conflicting = calibration({ candidates: [across, down], conflict: { candidateIds: [across.id, down.id], maxRelativeDifference: 0.03 } });

  it("offers a second reference once a two-point reference exists", () => {
    assert.doesNotMatch(render(calibration(), { distanceValue: "3.09" }), /Pick a second reference/);
    const one = render(calibration({ candidates: [across], selectedCandidateId: across.id }), { distanceValue: "3.09" });
    assert.match(one, /<button type="button" class="button button-secondary calibration-action calibration-second-reference">Pick a second reference<\/button>/);
    assert.match(one, /scanned sheet that may be stretched/);
  });

  it("when the two conflict, offers separate scales across and down beside choosing one, with the scales it would use", () => {
    const markup = render(conflicting, { onLockAxes: noop });
    assert.match(markup, /Scale evidence conflicts/);
    assert.match(markup, /If this is a scanned sheet stretched across or down, the two references give separate scales: across 1 unit = 0\.01 m, down 1 unit = 0\.0103 m \(3% apart\)\./);
    assert.match(markup, /<button type="button" class="button button-secondary calibration-action calibration-lock-axes">Lock with separate scales across and down<\/button>/);
    assert.doesNotMatch(render(conflicting), /Lock with separate scales/, "nothing is offered without the action");
  });

  it("says why separate scales cannot be used when the two references run the same way", () => {
    const along = twoPoint("manual-sheet-0-second", [{ x: 0, y: 500 }, { x: 300, y: 500 }], 3.09, 300);
    const markup = render(calibration({ candidates: [across, along], conflict: { candidateIds: [across.id, along.id], maxRelativeDifference: 0.03 } }), { onLockAxes: noop });
    assert.match(markup, /Separate scales across and down cannot be used: For separate scales, one reference must run mostly across the page and the other mostly down it\./);
    assert.doesNotMatch(markup, /Lock with separate scales/);
  });

  it("shows both locked scales and says which tools take one scale and are not given this sheet", () => {
    const locked = calibration({ locked: true, source: "manual", confidence: 1, metresPerUnit: 0.01, candidates: [across, down], selectedCandidateId: across.id,
      knownDistanceM: 5, points: across.points, inputDistance: across.inputDistance, axisScales: { x: 0.01, y: 0.0103, candidateIds: [across.id, down.id] } });
    const markup = render(locked, { onLockAxes: noop });
    assert.match(markup, /<span>Locked scales<\/span><strong>across 1 unit = 0\.01 m, down 1 unit = 0\.0103 m<\/strong>/);
    assert.match(markup, /data-stretched-sheet-note="true"[^>]*>Takeoff lengths, areas and perimeters on this sheet use both scales\. The automatic plan trace and the fencing bill of materials take one scale, so they are not given this sheet\. A circle or arc drawn here has no single diameter or radius\./);
  });
});
