import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// U-10: the Layers and Blocks panels must not apply a bulk action from the button that asks for it. The browser journey (proof/growth/2026-11-07-u10-bulk-previews) is the proof that the preview shows and Apply works; these read the two
// panels' source so that a later edit cannot quietly go back to applying at once (the shape the code had until the preview was mounted).
const read = (name: string) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8");

test("Layers > Move selection opens the shared preview; the draft is committed from its Apply, not from the button", () => {
  const source = read("LayerPanel.tsx");
  assert.match(source, /previewMoveToLayer\(/, "the panel asks the preview module what the move would change");
  assert.match(source, /<BulkActionPreview/, "and shows it");
  assert.doesNotMatch(source, /else run\(`\$\{word\(moved\)\} moved to layer/, "the button no longer commits the move at once");
});

test("Blocks > Make block and Redefine from selection open the shared preview; the draft is committed from its Apply, not from the button", () => {
  const source = read("BlocksSection.tsx");
  assert.match(source, /previewMakeBlock\(/);
  assert.match(source, /previewRedefineBlock\(/);
  assert.match(source, /<BulkActionPreview/);
  assert.doesNotMatch(source, /run\(\(\) => \{ made = defineBlock\(/, "Make block no longer commits at once");
  assert.doesNotMatch(source, /run\(\(\) => redefineBlock\(/, "Redefine no longer commits at once");
});

test("the preview component is the shared AffectedItemsPreview with a pending state that goes when the design or the selection changes", () => {
  const source = read("BulkActionPreview.tsx");
  assert.match(source, /<AffectedItemsPreview/);
  assert.match(source, /export function usePending/);
  assert.match(source, /useEffect\(\(\) => setValue\(null\), \[resetKey\]\)/, "a preview describes one design and one selection: when either changes it is stale, so it goes");
});

test("batch edit, batch delete (MultiSelectionPanel) and Move, Rotate, Scale and Copy (TransformPanel) name the objects they list by where they are, through the one naming module", () => {
  for (const name of ["MultiSelectionPanel.tsx", "TransformPanel.tsx"]) {
    const source = read(name);
    assert.match(source, /import \{ namePreview \} from "\.\/affectedNames\.ts"/, `${name} imports the naming`);
    assert.match(source, /namePreview\(\s*project,\s*/, `${name} names the preview it shows`);
  }
});

test("the Layers and Blocks previews take their names from the same module, not from a copy of it", () => {
  const source = read("bulkActionPreviews.ts");
  assert.match(source, /import \{ placedLabel \} from "\.\/affectedNames\.ts"/);
  assert.doesNotMatch(source, /function labelOf/, "one set of words for one object, wherever it is listed");
});

test("the component hands the shared preview everything the preview module built: the title, the items, the notes, the design's refusal and the label of the button", () => {
  const source = read("BulkActionPreview.tsx");
  for (const prop of ["title={preview.title}", "items={preview.items}", "notes={preview.notes}", "refusal={preview.refusal}", "applyLabel={preview.applyLabel}", "onApply={onApply}", "onCancel={onCancel}"]) assert.ok(source.includes(prop), prop);
});
