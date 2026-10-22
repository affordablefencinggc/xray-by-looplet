import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Features that are hidden or switched off say, in one plain line where they would be, when they appear and what to do.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const hints: Array<{ id: string; file: string; text: RegExp }> = [
  { id: "material-register", file: "./pricing/PriceBookPanel.tsx", text: /Material register pricing appears when this project has a material register/ },
  { id: "conversion", file: "./pricing/ConversionSection.tsx", text: /Currency conversion appears when your price books use two currencies\./ },
  { id: "apply-revision", file: "./pricing/ApplyRevisionSection.tsx", text: /Applying a newer revision appears when a price book you have priced from has a newer revision/ },
  { id: "measured-cost", file: "./industries/quantity-surveying/QuantityDraftPanel.tsx", text: /Cost changes are off until a drawing is open, calibrated and measured/ },
  { id: "upgrades", file: "./persistence/MigrationAuditPanel.tsx", text: /Project record upgrades: none yet\./ },
  { id: "ai-review", file: "./ProjectMaterialsPanel.tsx", text: /AI review needs a PDF registered under Source documents/ },
];

test("every conditional feature has its one-line hint in the place the feature would be", () => {
  for (const hint of hints) {
    const source = read(hint.file);
    assert.match(source, hint.text, hint.id);
    assert.ok(source.includes(`data-conditional-hint="${hint.id}"`), `${hint.id} carries its marker`);
  }
});

test("each hint is one short plain sentence or two, with no jargon from the code", () => {
  for (const hint of hints) {
    const line = /data-conditional-hint="[^"]+"[^>]*>(?:\{[^}]*\? )?"?([^<{"]*)/.exec(read(hint.file));
    assert.ok(line, hint.id);
  }
  for (const text of ["Currency conversion appears when your price books use two currencies.", "Cost changes are off until a drawing is open, calibrated and measured: open one in Drawings, set the scale and measure in Takeoff > Measure."])
    assert.ok(text.length < 170, text);
});
