import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { useStudio } from "../store.ts";

const here = dirname(fileURLToPath(import.meta.url));
const componentPath = join(here, "ArchitectInspector.tsx");
const source = readFileSync(componentPath, "utf8");

function exportedFunctionText(path: string, name: string): string {
  const input = readFileSync(path, "utf8");
  const ast = ts.createSourceFile(path, input, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let declaration: ts.FunctionDeclaration | undefined;
  const find = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) declaration = node;
    ts.forEachChild(node, find);
  };
  find(ast);
  if (!declaration) throw Error(path + " has no " + name + " scope helper.");
  return declaration.getText(ast).replace(/^export\s+/, "");
}

const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const compiledDir = mkdtempSync(join(cacheRoot, "architect-inspector-scope-test-"));
const compiledPath = join(compiledDir, "scope.cjs");
writeFileSync(
  compiledPath,
  ts.transpileModule(
    [
      exportedFunctionText(componentPath, "createArchitectInspectorDraftScope"),
      exportedFunctionText(componentPath, "architectInspectorDraftScopeIsCurrent"),
      exportedFunctionText(componentPath, "architectInspectorDraftTextForScope"),
      "exports.createArchitectInspectorDraftScope = createArchitectInspectorDraftScope;",
      "exports.architectInspectorDraftScopeIsCurrent = architectInspectorDraftScopeIsCurrent;",
      "exports.architectInspectorDraftTextForScope = architectInspectorDraftTextForScope;",
    ].join("\n"),
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  ).outputText,
);

type Scope = { projectId: string; entityId: string };
type Draft = { scope: Scope | null; text: string };
type Harness = {
  createArchitectInspectorDraftScope(projectId: string, entityId: string): Scope;
  architectInspectorDraftScopeIsCurrent(
    draftScope: Scope | null,
    currentScope: Scope | null,
    activeProjectId: string,
  ): boolean;
  architectInspectorDraftTextForScope(
    draft: Draft,
    value: string,
    currentScope: Scope | null,
    activeProjectId: string,
  ): string;
};

const require = createRequire(import.meta.url);
let harness: Harness;
before(() => {
  harness = require(compiledPath) as Harness;
});
after(() => {
  rmSync(compiledDir, { recursive: true, force: true });
});

test("a Project A typed inspector draft is hidden immediately when Project B renders before an effect resets it", () => {
  const scopeA = harness.createArchitectInspectorDraftScope("synthetic-project-a", "wall-a");
  const scopeB = harness.createArchitectInspectorDraftScope("synthetic-project-b", "wall-b");
  const typedA: Draft = { scope: scopeA, text: "Private Project A wall name" };

  assert.equal(
    harness.architectInspectorDraftTextForScope(
      typedA,
      "Project B wall name",
      scopeB,
      scopeB.projectId,
    ),
    "Project B wall name",
    "the controlled input must use B's prop value rather than A's retained local draft",
  );
  assert.equal(
    harness.architectInspectorDraftScopeIsCurrent(scopeA, scopeB, scopeB.projectId),
    false,
    "the outgoing A input handler cannot act after B becomes active",
  );
});

test("a same-project entity change also rejects an old focused inspector handler", () => {
  const wallScope = harness.createArchitectInspectorDraftScope("synthetic-project-a", "wall-a");
  const openingScope = harness.createArchitectInspectorDraftScope("synthetic-project-a", "opening-a");

  assert.equal(
    harness.architectInspectorDraftScopeIsCurrent(
      wallScope,
      openingScope,
      "synthetic-project-a",
    ),
    false,
  );
  assert.equal(
    harness.architectInspectorDraftTextForScope(
      { scope: wallScope, text: "typed wall width" },
      "Opening width",
      openingScope,
      "synthetic-project-a",
    ),
    "Opening width",
  );
});

test("the authoritative Studio project identity closes a stale A handler before React replaces its prop", () => {
  const originalJob = useStudio.getState().job;
  const scopeA = harness.createArchitectInspectorDraftScope(originalJob.id, "wall-a");

  try {
    useStudio.setState({
      job: { ...originalJob, id: "synthetic-project-b-before-react-prop-sync" },
    });
    assert.equal(
      harness.architectInspectorDraftScopeIsCurrent(
        scopeA,
        scopeA,
        useStudio.getState().job.id,
      ),
      false,
    );
  } finally {
    useStudio.setState({ job: originalJob });
  }
});

test("a focused field remains editable only for its current project and entity", () => {
  const scope = harness.createArchitectInspectorDraftScope("synthetic-project-a", "wall-a");
  const draft: Draft = { scope, text: "updated wall name" };

  assert.equal(
    harness.architectInspectorDraftScopeIsCurrent(scope, scope, scope.projectId),
    true,
  );
  assert.equal(
    harness.architectInspectorDraftTextForScope(
      draft,
      "original wall name",
      scope,
      scope.projectId,
    ),
    "updated wall name",
  );
});

test("ArchitectInspector binds every local text and number draft through its project/entity context", () => {
  assert.match(source, /const currentScope = useRef\(scope\);/);
  assert.match(source, /context\?\.currentScope\.current/);
  assert.match(source, /useStudio\.getState\(\)\.job\.id/);
  assert.match(source, /architectInspectorDraftTextForScope\(/);
  assert.match(
    source,
    /entity\?\.id \?\? room\?\.id \?\? "design-settings:" \+ level\.id/,
  );
  const staleHandlerGuards = source.match(/if \(!isHandlerCurrent\(\)\) return;/g) ?? [];
  assert.equal(staleHandlerGuards.length, 4, "text and number change/blur handlers must each fail closed");
});
