import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SECTION_PLANE_LIMIT, checkPlaneOffset } from "./sectionPlaneInput.ts";
import { normaliseModelSection } from "./modelSection.ts";

// Batch fix (b), 2026-11-07: typing a plane position above 1e12 into "Section plane position" raised an uncaught "Invalid model section plane" from the field's change handler
// (modelSection.ts refuses |offset| > 1e12). The field now checks first, says what is wrong in plain words and leaves the section as it was.
test("a position inside the limit is accepted unchanged, including the limit itself and zero", () => {
  for (const value of [0, -0.075, 1, 2.5, -2500, SECTION_PLANE_LIMIT, -SECTION_PLANE_LIMIT]) assert.deepEqual(checkPlaneOffset(value), { ok: true, offset: value });
});

test("a position the section cannot hold is refused with a sentence a person can read", () => {
  for (const value of [SECTION_PLANE_LIMIT * 10, -SECTION_PLANE_LIMIT * 10, 1e13, SECTION_PLANE_LIMIT + 1, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NaN]) {
    const result = checkPlaneOffset(value, "m");
    assert.equal(result.ok, false, String(value));
    if (result.ok) continue;
    assert.match(result.message, /plane position/i);
    assert.doesNotMatch(result.message, /error|invalid model section|undefined|NaN|Infinity|e\+?\d/i, "no raw error text and no exponent notation");
    assert.match(result.message, /unchanged|stays|kept/i, "it says the cut was left as it was");
  }
  assert.match(checkPlaneOffset(1e13, "m").ok === false ? (checkPlaneOffset(1e13, "m") as { message: string }).message : "", /1,000,000,000,000 m/, "the limit is written out, with the units the field shows");
});

test("every position the check accepts is one the section accepts", () => {
  const section = { box: { enabled: false, min: [0, 0, 0], max: [1, 1, 1] }, plane: { enabled: true, axis: "y", offset: 0, keep: "negative" } } as const;
  for (const value of [0, 1, -1e12, 1e12]) {
    const result = checkPlaneOffset(value);
    assert.ok(result.ok);
    assert.doesNotThrow(() => normaliseModelSection({ ...section, plane: { ...section.plane, offset: value } }));
  }
  assert.throws(() => normaliseModelSection({ ...section, plane: { ...section.plane, offset: 1e12 + 1 } }), /Invalid model section plane/, "the section itself still refuses what the check refuses");
});

const controls = readFileSync(new URL("./ModelSectionControls.tsx", import.meta.url), "utf8");
test("the plane position field checks before it changes the section", () => {
  assert.match(controls, /from ["']\.\/sectionPlaneInput\.ts["']/);
  assert.match(controls, /checkPlaneOffset\(/);
  assert.match(controls, /role="alert"[^>]*data-testid="model-section-plane-problem"|data-testid="model-section-plane-problem"[^>]*role="alert"/);
  assert.doesNotMatch(controls, /updatePlane\(\{ offset: Number\(event\.target\.value\) \}\)/, "the raw value no longer goes straight into the section");
});
