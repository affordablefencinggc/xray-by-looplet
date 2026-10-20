import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const workspacePath = join(here, "ArchitectWorkspace.tsx");
const source = readFileSync(workspacePath, "utf8");

function exportedFunctionText(path: string, name: string): string {
  const input = readFileSync(path, "utf8");
  const ast = ts.createSourceFile(path, input, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let declaration: ts.FunctionDeclaration | undefined;
  const find = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) declaration = node;
    ts.forEachChild(node, find);
  };
  find(ast);
  if (!declaration) throw Error(`${path} has no ${name} function.`);
  return declaration.getText(ast).replace(/^export\s+/, "");
}

const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const compiledDir = mkdtempSync(join(cacheRoot, "architect-workspace-scope-test-"));
const compiledPath = join(compiledDir, "scope.cjs");
writeFileSync(
  compiledPath,
  ts.transpileModule(
    [
      exportedFunctionText(workspacePath, "architectSessionForJob"),
      "exports.architectSessionForJob = architectSessionForJob;",
    ].join("\n"),
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  ).outputText,
);

type Session = { value: { id: string; name: string } };
type Harness = { architectSessionForJob<T extends Session>(session: T | null | undefined, jobId: string): T | null };

const require = createRequire(import.meta.url);
let harness: Harness;
before(() => { harness = require(compiledPath) as Harness; });
after(() => rmSync(compiledDir, { recursive: true, force: true }));

test("a nested Project Library switch hides Project A's architectural session before Project B restores", () => {
  const projectA = "synthetic-design-project-a";
  const projectB = "synthetic-design-project-b";
  const sessionA: Session = { value: { id: projectA, name: "Private Project A design" } };
  const sessionB: Session = { value: { id: projectB, name: "Project B design" } };

  assert.equal(
    harness.architectSessionForJob(sessionA, projectA)?.value.name,
    "Private Project A design",
    "the active Project A can render its own design",
  );

  // React receives B's Studio job before the B-scoped browser session effect runs.
  // That frame must not expose A's model, selection, sheet, or saved design state.
  assert.equal(
    harness.architectSessionForJob(sessionA, projectB),
    null,
    "Project B has no visible or mutable Project A session during restoration",
  );
  assert.equal(
    harness.architectSessionForJob(sessionB, projectB)?.value.name,
    "Project B design",
    "Project B becomes visible only after its own matching session arrives",
  );
});

test("ArchitectWorkspace gates rendering, resets outgoing gestures, and rejects stale saves", () => {
  assert.match(
    source,
    /const activeSession = architectSessionForJob\(session, jobId\);/,
    "the rendered workspace must derive its session from the currently selected Studio project",
  );
  assert.match(
    source,
    /const p = activeSession\?\.value \?\? emptyProject\(jobId\);/,
    "pre-hydration calculations must use a new-project fallback rather than Project A",
  );
  assert.match(
    source,
    /if \(!ready \|\| !activeSession \|\| !levelId\)/,
    "the Design surface must stay behind its restoring boundary until Project B has a matching session",
  );
  for (const reset of [
    "setSelected(null);",
    "setError(null);",
    'setNotice("");',
    "setAnchor(null);",
    "setPoints([]);",
    "setBoundary(\"\");",
    "setTool(\"select\");",
    "setPanel(\"draw\");",
  ]) assert.match(source, new RegExp(reset.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(
    source,
    /const currentSession = architectSessionForJob\(sessionRef\.current, currentJobId\);/,
    "save checks the actual live session rather than a callback's stale render closure",
  );
  assert.match(source, /currentJobId !== jobId/);
  assert.match(source, /currentSession !== session/);
  assert.match(source, /draft\.id !== currentJobId/);
});
