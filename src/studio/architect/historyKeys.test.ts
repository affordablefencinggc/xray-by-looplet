import { test } from "node:test";
import assert from "node:assert/strict";
import { EXACT_ENTRY_LABEL, historyKeyAllowed } from "./historyKeys.ts";

test("C-14: undo and redo work anywhere in the workspace that is not a text field", () => {
  assert.equal(historyKeyAllowed({ isTextField: false, label: null, value: "" }), true);
});

test("C-14: an empty Exact entry field passes undo and redo through to the design history", () => {
  assert.equal(historyKeyAllowed({ isTextField: true, label: EXACT_ENTRY_LABEL, value: "" }), true);
});

test("C-14: once a length is typed in the Exact entry field, the field keeps its own undo", () => {
  assert.equal(historyKeyAllowed({ isTextField: true, label: EXACT_ENTRY_LABEL, value: "4500" }), false);
});

test("C-14: every other text field keeps its own undo, empty or not", () => {
  for (const value of ["", "text"]) assert.equal(historyKeyAllowed({ isTextField: true, label: "Wall name", value }), false);
  assert.equal(historyKeyAllowed({ isTextField: true, label: null, value: "" }), false);
});
