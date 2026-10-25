import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Design > Architectural workspace: the plan and the 3D model started at y 634 at 1280x800 (121 px of them on the first screen) under a
// 114 px header, a 70 px preview bar and two tool rows.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("the sketch header and the tool rows are collapsible rows, in page order, and the rest of the workspace is untouched", () => {
  const workspace = read("./architect/ArchitectWorkspace.tsx");
  const header = workspace.indexOf('<AdjustableTopRow id="design-header" label="Design header" minHeight={48}>');
  const tabs = workspace.indexOf('<nav className="arch-tabs"');
  const tools = workspace.indexOf('<AdjustableTopRow id="design-tools" label="Drawing tools" minHeight={48}>');
  assert.ok(header > 0 && tabs > header && tools > tabs, "header row, then the tabs, then the tool rows: " + [header, tabs, tools].join(" < "));
  const toolsBlock = workspace.slice(tools, workspace.indexOf("</AdjustableTopRow>", tools));
  assert.match(toolsBlock, /className="arch-toolbar"/);
  assert.match(toolsBlock, /className="arch-precision"/);
  const headerBlock = workspace.slice(header, workspace.indexOf("</AdjustableTopRow>", header));
  assert.match(headerBlock, /Load demonstration/);
  assert.match(headerBlock, /Backup/);
  assert.match(headerBlock, /Restore/);
  assert.match(workspace, /import \{ AdjustableTopRow \} from "\.\.\/AdjustableTopRow";/);
  assert.match(workspace, /<AlterationStagePreview project=\{p\} onChange=\{commit\} \/>/, "the preview bar is still there");
});

test("the header is one compact block and the closed preview is a slim bar", () => {
  const css = read("./architect/architect.css");
  assert.match(css, /\.architect-header \{ padding: 8px 14px; \}/);
  assert.match(css, /\.architect-header > div:first-child \{ display: flex; flex: 1 1 320px; flex-wrap: wrap;/);
  const preview = read("./architect/alterationStagePreview.css");
  assert.match(preview, /\.alteration-stage-preview:not\(\[open\]\) \{ padding-block: 0; margin-block: 4px; \}/, "closed only: an opened preview keeps its padding");
});
