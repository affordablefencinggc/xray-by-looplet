import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const panelPath = new URL("./QSCostPlanPackagePanel.tsx", import.meta.url);
const panelSource = readFileSync(panelPath, "utf8");
const sourceFile = ts.createSourceFile(panelPath.pathname, panelSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

function functionText(name: string): string {
  let declaration: ts.FunctionDeclaration | undefined;
  const find = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) declaration = node;
    ts.forEachChild(node, find);
  };
  find(sourceFile);
  if (!declaration) throw Error(`Missing ${name}.`);
  return declaration.getText(sourceFile).replace(/^export\s+/, "");
}

type Harness = { qsPackagePanelProjectMatches(capturedProjectId: string, projectId: string): boolean };
const module = { exports: {} as Harness };
vm.runInNewContext(
  ts.transpileModule(
    `${functionText("qsPackagePanelProjectMatches")}\nmodule.exports = { qsPackagePanelProjectMatches };`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  ).outputText,
  { module },
);
const harness = module.exports;

test("QS package panel hides outgoing imported material during an A to B transition", () => {
  assert.equal(harness.qsPackagePanelProjectMatches("synthetic-project-a", "synthetic-project-a"), true);
  assert.equal(
    harness.qsPackagePanelProjectMatches("synthetic-project-a", "synthetic-project-b"),
    false,
    "Project B must not paint Project A delivery fields or imported package metadata before its reset effect runs.",
  );
  assert.match(panelSource, /const visibleInputs = projectStateIsCurrent \? inputs : emptyQsPackagePanelInputs\(\);/);
  assert.match(panelSource, /const visibleSelected = projectStateIsCurrent \? selected : null;/);
  assert.match(panelSource, /setPrepared\(null\); setSelected\(null\); setConfirmed\(null\);/);
  assert.match(panelSource, /\{visibleSelected && <>/);
});
