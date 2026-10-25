import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EVIDENCE_LAYERS_HINT, GLOSSARY, MODEL_VIEWS_HINT } from "./glossary.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const USED_IN: Record<string, string> = {
  mcp: "./McpConnectionButton.tsx", checks: "./WorkflowNavigation.tsx", scope: "./IsoCanvas.tsx", run: "./Studio.tsx", gate: "./Studio.tsx", marker: "./Studio.tsx",
  evidenceLayers: "./Studio.tsx", sourceLinked: "./Studio.tsx", existingBuilding: "./Studio.tsx", isometric: "./SourceModelViewer.tsx", regenerate: "./LiveWireframeViewer.tsx",
};

test("every word that needed a guess has one plain sentence, and the control that shows the word uses it", () => {
  assert.deepEqual(Object.keys(GLOSSARY).filter((k) => k !== "lineage").sort(), Object.keys(USED_IN).sort(), "each term is listed with the file that shows it");
  for (const [term, sentence] of Object.entries(GLOSSARY)) {
    assert.ok(sentence.length > 30 && sentence.endsWith("."), term + " is a sentence");
    if (term === "lineage") continue;
    assert.match(read(USED_IN[term]!), new RegExp(`GLOSSARY\\.${term}\\b`), term + " is used where the word is shown");
  }
});

test("the lineage sentence in the calibration panel is the glossary one (that panel is compiled on its own in its test, so it holds the text rather than importing it)", () => {
  assert.ok(read("./CalibrationPanel.tsx").includes(`title="${GLOSSARY.lineage}"`));
});

test("the two lines that sit in the way of a first look are on the page, not only on hover", () => {
  assert.match(MODEL_VIEWS_HINT, /Existing building visualisation is a 3D model traced from your plan/);
  assert.match(EVIDENCE_LAYERS_HINT, /recorded so far/);
  const studio = read("./Studio.tsx");
  assert.match(studio, /data-testid="model-views-hint">\{MODEL_VIEWS_HINT\}/);
  assert.match(studio, /data-testid="evidence-layers-hint">\{EVIDENCE_LAYERS_HINT\}/);
});
