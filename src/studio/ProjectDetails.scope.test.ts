import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const detailsPath = join(here, "ProjectDetails.tsx");
const source = readFileSync(detailsPath, "utf8");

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
const compiledDir = mkdtempSync(join(cacheRoot, "project-details-scope-test-"));
const compiledPath = join(compiledDir, "scope.cjs");
writeFileSync(
  compiledPath,
  ts.transpileModule(
    [
      exportedFunctionText(detailsPath, "projectRenameEditForProject"),
      exportedFunctionText(detailsPath, "projectScopedTextForProject"),
      "exports.projectRenameEditForProject = projectRenameEditForProject;",
      "exports.projectScopedTextForProject = projectScopedTextForProject;",
    ].join("\n"),
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  ).outputText,
);

type RenameEdit = { projectId: string; name: string; jobText: string; stored: string | null };
type ScopedText = { projectId: string; text: string };
type Harness = {
  projectRenameEditForProject(edit: RenameEdit | null, projectId: string): RenameEdit | null;
  projectScopedTextForProject(value: ScopedText | null, projectId: string): string;
};

const require = createRequire(import.meta.url);
let harness: Harness;
before(() => { harness = require(compiledPath) as Harness; });
after(() => rmSync(compiledDir, { recursive: true, force: true }));

test("a Project A rename is suppressed before Project B can render through a nested project-library switch", () => {
  const projectA = "synthetic-project-a";
  const projectB = "synthetic-project-b";
  const openedInA: RenameEdit = {
    projectId: projectA,
    name: "Synthetic Project A renamed",
    jobText: '{"id":"synthetic-project-a","name":"Synthetic Project A"}',
    stored: "synthetic-project-a-storage",
  };
  const noticeFromA: ScopedText = { projectId: projectA, text: "Synthetic A name saved" };
  const errorFromA: ScopedText = { projectId: projectA, text: "Synthetic A storage error" };

  assert.equal(
    harness.projectRenameEditForProject(openedInA, projectA)?.name,
    "Synthetic Project A renamed",
    "the edit remains usable while the owning project is open",
  );

  // Project Library changes the current job without unmounting ProjectDetails. The Project B
  // render must fail closed before React's cleanup effect runs.
  const visibleEditInB = harness.projectRenameEditForProject(openedInA, projectB);
  const canSaveInB = Boolean(harness.projectRenameEditForProject(openedInA, projectB)?.name.trim());
  assert.equal(visibleEditInB, null, "Project B cannot render Project A's rename input or its name");
  assert.equal(
    canSaveInB,
    false,
    "the Project B save control has no Project A edit to submit",
  );
  assert.equal(harness.projectScopedTextForProject(noticeFromA, projectB), "");
  assert.equal(harness.projectScopedTextForProject(errorFromA, projectB), "");
});

test("ProjectDetails derives visible state from the current job and rechecks ownership before save", () => {
  assert.match(
    source,
    /const visibleEdit = projectRenameEditForProject\(edit, job\.id\);/,
    "the form must be gated by the job currently rendered",
  );
  assert.match(
    source,
    /\{visibleEdit && <form/,
    "the raw Project A editor must never directly render in Project B",
  );
  assert.match(
    source,
    /const currentEdit = projectRenameEditForProject\(edit, useStudio\.getState\(\)\.job\.id\);/,
    "save must use the actual current store job rather than a stale render closure",
  );
  assert.match(
    source,
    /currentEdit\.projectId !== beforeSave\.id/,
    "the existing compare-and-save check must also confirm project ownership",
  );
  assert.match(
    source,
    /setEdit\(current => projectRenameEditForProject\(current, job\.id\)\);/,
    "outgoing edit state is cleared after the switch while derived state protects the first B frame",
  );
  assert.match(source, /const visibleMessage = projectScopedTextForProject\(message, job\.id\);/);
  assert.match(source, /const visibleError = projectScopedTextForProject\(error, job\.id\);/);
});
