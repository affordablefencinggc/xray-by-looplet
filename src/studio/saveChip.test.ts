import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { headerSaveState, saveChipFocusProps, SaveChipDetails, SAVE_CHIP_DETAILS_ID } from "./saveChip.ts";
import { moduleFailureSentence, saveStateOf } from "./projectIdentity.ts";
import { moduleSaveFailuresFor, reportModuleSaveFailure, resetModuleSaveStatus } from "./persistence/moduleSaveStatus.ts";

// B-02 follow-up (2026-10-30): the header keeps to one row when more than one module record did not save; the names and sentences stay
// on hover and on focus; a sentence about a plural name agrees with it.
const base = { hydrated: true, error: false, savedRevision: 3, revision: 3 };
const bom = { label: "the bill of materials", message: "The bill of materials was not saved. This browser's storage is full.", plural: false };
const recipes = { label: "the fencing recipes", message: "The fencing recipes were not saved. This browser's storage is full.", plural: true };
const design = { label: "the design", message: "Design was not saved: this browser's storage is full." };

describe("the header save chip", () => {
  it("names one module record that did not save, as before", () => {
    const save = headerSaveState({ ...base, moduleFailures: [bom] });
    assert.equal(save.state, "error");
    assert.equal(save.label, "Not saved: needs attention (the bill of materials)");
    assert.equal(save.title, "The project record is saved, but the bill of materials was not: " + bom.message);
    assert.deepEqual(save.details, [save.title]);
  });

  it("says how many when two or three did not save, and keeps every name and sentence in the hover text and the details", () => {
    const two = headerSaveState({ ...base, moduleFailures: [bom, recipes] });
    assert.equal(two.state, "error");
    assert.equal(two.label, "Not saved: 2 parts need attention");
    assert.ok(two.label.length <= "Not saved: needs attention (the bill of materials)".length, "never longer than the one-module label");
    assert.equal(two.title, "The project record is saved, but the bill of materials was not: " + bom.message + " The project record is saved, but the fencing recipes were not: " + recipes.message);
    assert.deepEqual(two.details, [moduleFailureSentence(bom), moduleFailureSentence(recipes)]);
    const three = headerSaveState({ ...base, moduleFailures: [bom, design, recipes] });
    assert.equal(three.label, "Not saved: 3 parts need attention");
    assert.equal(three.details.length, 3);
    for (const name of ["the bill of materials", "the design", "the fencing recipes"]) assert.match(three.title, new RegExp("but " + name + " (was|were) not: "));
  });

  it("a sentence about a plural name agrees with it", () => {
    assert.equal(moduleFailureSentence(recipes), "The project record is saved, but the fencing recipes were not: " + recipes.message);
    assert.equal(moduleFailureSentence(design), "The project record is saved, but the design was not: " + design.message);
    assert.doesNotMatch(saveStateOf({ ...base, moduleFailures: [recipes] }).title, /recipes was not/);
    resetModuleSaveStatus();
    reportModuleSaveFailure("job-plural", "recipes", "x");
    reportModuleSaveFailure("job-plural", "bom", "y");
    reportModuleSaveFailure("job-plural", "design", "z");
    assert.deepEqual(moduleSaveFailuresFor("job-plural").map((f) => [f.module, f.plural]), [["bom", false], ["design", false], ["recipes", true]]);
    assert.match(headerSaveState({ ...base, moduleFailures: moduleSaveFailuresFor("job-plural") }).title, /the fencing recipes were not: z|the fencing recipes were not: x/);
    resetModuleSaveStatus();
  });

  it("a project record failure, a restore and a clean save are unchanged, with no details", () => {
    for (const input of [{ ...base, error: true, moduleFailures: [bom, recipes] }, { ...base, hydrated: false, moduleFailures: [bom, recipes] }, base, { ...base, savedRevision: 2 }]) {
      const save = headerSaveState(input), plain = saveStateOf(input);
      assert.deepEqual({ state: save.state, label: save.label, title: save.title }, plain);
      assert.deepEqual(save.details, []);
      assert.deepEqual(saveChipFocusProps(save), {});
      assert.equal(renderToStaticMarkup(createElement(SaveChipDetails, { save })), "");
    }
  });

  it("the chip takes focus and points at a details box that lists every sentence", () => {
    const save = headerSaveState({ ...base, moduleFailures: [bom, recipes] });
    assert.deepEqual(saveChipFocusProps(save), { tabIndex: 0, "aria-describedby": SAVE_CHIP_DETAILS_ID });
    const html = renderToStaticMarkup(createElement(SaveChipDetails, { save }));
    assert.match(html, new RegExp(`^<span id="${SAVE_CHIP_DETAILS_ID}" class="save-chip-details" role="tooltip"><strong>Not saved on this device</strong>`));
    assert.equal((html.match(/class="save-chip-details-line"/g) ?? []).length, 2);
    assert.ok(html.includes("the fencing recipes were not: The fencing recipes were not saved."));
    assert.ok(html.includes("the bill of materials was not: The bill of materials was not saved."));
  });

  it("the header uses it, keeps the chip markup in place, and shows the details only while the chip has focus", () => {
    const studio = readFileSync(new URL("./Studio.tsx", import.meta.url), "utf8");
    assert.match(studio, /const save = headerSaveState\(\{ hydrated: s\.persistenceHydrated, error: Boolean\(s\.persistenceError\), savedRevision: s\.lastSavedJobRevision, revision: s\.job\.revision, moduleFailures: moduleSaveFailures \}\)/);
    assert.match(studio, /<small className="save-chip" role="status" data-save-state=\{save\.state\} title=\{save\.title\} \{\.\.\.saveChipFocusProps\(save\)\}>\{save\.label\}<\/small><SaveChipDetails save=\{save\} \/>/);
    assert.match(studio, /import "\.\/saveChip\.css";/);
    const css = readFileSync(new URL("./saveChip.css", import.meta.url), "utf8");
    assert.match(css, /\.save-chip-details \{\s*display: none;/);
    assert.match(css, /\.save-chip:focus \+ \.save-chip-details \{ display: grid;/);
    assert.match(css, /\.project-identity \.save-chip \{ white-space: nowrap;/);
    assert.match(css, /@media \(max-width: 640px\) \{\s*\.project-identity \{ position: static; \}\s*\.save-chip-details \{ top: calc\(100% \+ 4px\); left: 16px; right: 16px;/, "on a phone the box stays inside the gutters");
  });
});
