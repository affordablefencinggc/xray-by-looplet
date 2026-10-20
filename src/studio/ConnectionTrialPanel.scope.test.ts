import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { createTrial, type TrialSession } from "./construction/connectionTrial.ts";

const here = dirname(fileURLToPath(import.meta.url));
const panelPath = join(here, "ConnectionTrialPanel.tsx");
const panelSource = readFileSync(panelPath, "utf8");

function exportedFunctionText(path: string, name: string): string {
  const source = readFileSync(path, "utf8");
  const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let declaration: ts.FunctionDeclaration | undefined;
  const find = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) declaration = node;
    ts.forEachChild(node, find);
  };
  find(ast);
  if (!declaration) throw Error(`${path} has no ${name} function.`);
  return declaration.getText(ast).replace(/^export\s+/, "");
}

type CurrentHarness = { connectionTrialSessionIsCurrent(session: TrialSession | null, projectId: string): boolean };
const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const compiledDir = mkdtempSync(join(cacheRoot, "connection-trial-panel-scope-test-"));
const compiledPath = join(compiledDir, "scope.cjs");
writeFileSync(
  compiledPath,
  ts.transpileModule(
    `${exportedFunctionText(panelPath, "connectionTrialSessionIsCurrent")}\nexports.connectionTrialSessionIsCurrent = connectionTrialSessionIsCurrent;`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  ).outputText,
);

const require = createRequire(import.meta.url);
let harness: CurrentHarness;
before(() => { harness = require(compiledPath) as CurrentHarness; });
after(() => rmSync(compiledDir, { recursive: true, force: true }));

test("Project B never renders Project A's connection-review session while B restores", () => {
  const projectA = "synthetic-project-a";
  const projectB = "synthetic-project-b";
  const sessionA: TrialSession = { value: createTrial(projectA), raw: null, blocked: false, error: null };
  const sessionB: TrialSession = { value: createTrial(projectB), raw: null, blocked: false, error: null };

  assert.equal(harness.connectionTrialSessionIsCurrent(sessionA, projectA), true);
  assert.equal(
    harness.connectionTrialSessionIsCurrent(sessionA, projectB),
    false,
    "the incoming Project B render must block the outgoing Project A review before B's effect restores storage",
  );
  assert.equal(harness.connectionTrialSessionIsCurrent(sessionB, projectB), true);
  assert.equal(harness.connectionTrialSessionIsCurrent(null, projectB), false);
});

test("the panel resets and guards project-local review state before it derives review content", () => {
  assert.match(panelSource, /setSession\(null\);[\s\S]*setSelected\(TRIAL_CONNECTIONS\[0\]\.id\);[\s\S]*setNote\(""\);[\s\S]*setReviewed\(false\);[\s\S]*setView\(0\);[\s\S]*setMessage\(""\);/);
  assert.match(panelSource, /const sessionIsCurrent = connectionTrialSessionIsCurrent\(session, projectId\);/);
  assert.match(panelSource, /const saved = sessionIsCurrent && session \? session\.value\.reviews\.find/);
  assert.match(panelSource, /if \(!sessionIsCurrent \|\| !session \|\| !saved\) return <p role="status">Restoring connection review…<\/p>;/);
  assert.match(panelSource, /if \(!sessionIsCurrent \|\| !session \|\| !saved \|\| !sourceReady \|\| !sourceStillCurrent\(\)\)/);
});
