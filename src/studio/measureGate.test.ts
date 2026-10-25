import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MEASURING_TOOL_KEYS, measuringBlockedReason } from "./measureGate.ts";
import { handleStudioKeyDown } from "./shortcuts.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const PANES = [{ id: "measure" as const, label: "Measure" }];

test("measuring is blocked until the scale is locked and while the drawing lineage needs attention, and the reason is one sentence", () => {
  assert.match(measuringBlockedReason(false, null) ?? "", /^Set the scale first/);
  assert.match(measuringBlockedReason(false, "Lock a calibration tied to the drawing.") ?? "", /^Set the scale first/, "no scale wins over a lineage message");
  assert.equal(measuringBlockedReason(true, null), null);
  assert.equal(measuringBlockedReason(true, "   "), null);
  assert.equal(measuringBlockedReason(true, "Lock a calibration tied to the drawing."), "Measuring is paused: Lock a calibration tied to the drawing.");
});

test("a measuring letter picks no tool while blocked and does what it always did once measuring is allowed", () => {
  for (const key of "lacrebnkLACREBNK") {
    assert.ok(MEASURING_TOOL_KEYS.test(key), key);
    for (const blocked of [true, false]) {
      const calls: string[] = [];
      handleStudioKeyDown({ key, preventDefault: () => calls.push("prevent") },
        { setPane: (p) => calls.push("pane:" + p), setTool: (t) => calls.push("tool:" + t), projectId: "p", toggleSnapping: () => {}, cycleAngleLock: () => {}, clearPending: () => {}, commitPending: () => {}, pendingLength: 0, measuringBlocked: blocked ? "Set the scale first." : null }, PANES);
      if (blocked) assert.deepEqual(calls, ["prevent", "pane:measure", "tool:none"], `${key} blocked`);
      else assert.ok(calls.some((c) => c.startsWith("tool:") && c !== "tool:none"), `${key} free picks a tool: ${calls}`);
    }
  }
});

test("the other shortcuts are not gated: M, S, O, Escape and the digits still work while measuring is blocked", () => {
  for (const key of ["m", "s", "o", "Escape", "1"]) assert.ok(!MEASURING_TOOL_KEYS.test(key), key);
  const calls: string[] = [];
  handleStudioKeyDown({ key: "m", preventDefault: () => {} }, { setPane: (p) => calls.push("pane:" + p), setTool: (t) => calls.push("tool:" + t), projectId: "p", toggleSnapping: () => {}, cycleAngleLock: () => {}, clearPending: () => {}, commitPending: () => {}, pendingLength: 0, measuringBlocked: "x" }, PANES);
  assert.deepEqual(calls, ["pane:measure", "tool:none"]);
});

test("Studio wires the gate to the toolbar tooltip and to the shortcut handler, and the register button opens the Project dialog where the register is", () => {
  const studio = read("./Studio.tsx");
  assert.match(studio, /measuringBlocked: measuringBlockedReason\(s\.currentCalibration\.locked, calibrationLineageForSheet\(s\.job, s\.sheet\)\.measurementIssue\)/);
  assert.match(studio, /<fieldset className="measure-tools" aria-label="Measurement tools" title=\{measuringBlockedReason\(calibration\.locked, calibrationLineage\.measurementIssue\) \?\? undefined\} disabled=/);
  assert.equal((studio.match(/dispatchEvent\(new CustomEvent\("xray:open-project-menu"\)\)\}>Review drawing register/g) ?? []).length, 2, "the Measure notice and the Sketch alert");
  assert.doesNotMatch(studio, /setPane\("overview"\)\}>Review drawing register/);
  assert.match(studio, /window\.addEventListener\("xray:open-project-menu", open\)/);
  assert.match(studio, /<SourceDrawingRegister/, "the register is in the Project dialog");
});
