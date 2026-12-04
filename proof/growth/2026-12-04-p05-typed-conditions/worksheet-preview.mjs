import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyPatch } from "diff";

export const worksheetDisplayPath = "src/studio/pricing/PriceBookPanel.tsx";
const patch = readFileSync(new URL("./chief-worksheet.patch", import.meta.url), "utf8");

export function patchTypedConditionDisplay(source) {
  const changed = applyPatch(source.replaceAll("\r\n", "\n"), patch, { fuzzFactor: 0 });
  assert.equal(typeof changed, "string", "Recheck the typed-rate display hook against the current price-book panel");
  return changed;
}
