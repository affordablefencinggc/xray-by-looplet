import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const componentPath = join(here, "ArchitectCadExchange.tsx");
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
const compiledDir = mkdtempSync(join(cacheRoot, "architect-cad-exchange-scope-test-"));
const compiledPath = join(compiledDir, "scope.cjs");
writeFileSync(
  compiledPath,
  ts.transpileModule(
    [
      exportedFunctionText(componentPath, "createArchitectCadExchangeScope"),
      exportedFunctionText(componentPath, "architectCadExchangeScopedStateForProject"),
      exportedFunctionText(componentPath, "architectCadExchangeScopeIsCurrent"),
      exportedFunctionText(componentPath, "exportArchitectCadInScope"),
      "exports.createArchitectCadExchangeScope = createArchitectCadExchangeScope;",
      "exports.architectCadExchangeScopedStateForProject = architectCadExchangeScopedStateForProject;",
      "exports.architectCadExchangeScopeIsCurrent = architectCadExchangeScopeIsCurrent;",
      "exports.exportArchitectCadInScope = exportArchitectCadInScope;",
    ].join("\n"),
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  ).outputText,
);

type Project = { id: string; revision: number };
type Scope = { projectId: string; revision: number; generation: number };
type Scoped<T> = { projectId: string; value: T };
type Harness = {
  createArchitectCadExchangeScope(project: Project, generation: number): Scope;
  architectCadExchangeScopedStateForProject<T extends { projectId: string }>(
    value: T | null,
    projectId: string,
  ): T | null;
  architectCadExchangeScopeIsCurrent(
    scope: Scope,
    currentProject: Project,
    activeProjectId: string,
    generation: number,
    mounted: boolean,
  ): boolean;
  exportArchitectCadInScope<T>(
    scope: Scope,
    isCurrent: (scope: Scope) => boolean,
    createExport: () => Promise<T>,
    downloadExport: (value: T) => void,
    writeNotice: (() => void) | undefined,
    writeError: (error: unknown) => void,
  ): Promise<boolean>;
};

const require = createRequire(import.meta.url);
let harness: Harness;
before(() => {
  harness = require(compiledPath) as Harness;
});
after(() => {
  rmSync(compiledDir, { recursive: true, force: true });
});

const nextTurn = () => new Promise<void>((resolve) => queueMicrotask(resolve));
const projectA: Project = { id: "synthetic-cad-project-a", revision: 7 };
const projectB: Project = { id: "synthetic-cad-project-b", revision: 1 };

test("CAD export scope requires the current project id, revision, generation, and mounted component", () => {
  const scope = harness.createArchitectCadExchangeScope(projectA, 4);

  assert.equal(
    harness.architectCadExchangeScopeIsCurrent(scope, projectA, projectA.id, 4, true),
    true,
  );
  assert.equal(
    harness.architectCadExchangeScopeIsCurrent(scope, projectA, projectB.id, 4, true),
    false,
    "the authoritative Studio project rejects a stale A callback before React has received B props",
  );
  assert.equal(
    harness.architectCadExchangeScopeIsCurrent(
      scope,
      { ...projectA, revision: projectA.revision + 1 },
      projectA.id,
      4,
      true,
    ),
    false,
    "a modified A design cannot receive an export generated from its prior revision",
  );
  assert.equal(
    harness.architectCadExchangeScopeIsCurrent(scope, projectA, projectA.id, 5, true),
    false,
  );
  assert.equal(
    harness.architectCadExchangeScopeIsCurrent(scope, projectA, projectA.id, 4, false),
    false,
  );
});

test("Project B never renders Project A CAD notice, diagnostics, or busy state", () => {
  const sourceNotice: Scoped<string> = {
    projectId: projectA.id,
    value: "Project A DWG export completed.",
  };
  const sourceDiagnostics: Scoped<string[]> = {
    projectId: projectA.id,
    value: ["Project A compatibility warning"],
  };
  const sourceBusy = harness.createArchitectCadExchangeScope(projectA, 2);

  assert.equal(
    harness.architectCadExchangeScopedStateForProject(sourceNotice, projectB.id),
    null,
  );
  assert.equal(
    harness.architectCadExchangeScopedStateForProject(sourceDiagnostics, projectB.id),
    null,
  );
  assert.equal(
    harness.architectCadExchangeScopedStateForProject(sourceBusy, projectB.id),
    null,
  );
});

test("a deferred Project A DXF export cannot download or report success when Project B becomes active", async () => {
  const scope = harness.createArchitectCadExchangeScope(projectA, 8);
  let activeProjectId = projectA.id;
  let currentProject = projectA;
  let generation = 8;
  let release!: (value: string) => void;
  let downloads = 0;
  let notices = 0;
  let errors = 0;

  const pending = harness.exportArchitectCadInScope(
    scope,
    (candidate) =>
      harness.architectCadExchangeScopeIsCurrent(
        candidate,
        currentProject,
        activeProjectId,
        generation,
        true,
      ),
    () =>
      new Promise<string>((resolve) => {
        release = resolve;
      }),
    () => {
      downloads += 1;
    },
    () => {
      notices += 1;
    },
    () => {
      errors += 1;
    },
  );

  await nextTurn();
  activeProjectId = projectB.id;
  generation += 1;
  // Deliberately retain Project A's prop snapshot: the store identity guard
  // must still reject the completion before React replaces the rendered prop.
  release("synthetic project A DXF");

  assert.equal(await pending, false);
  assert.equal(downloads, 0);
  assert.equal(notices, 0);
  assert.equal(errors, 0);
});

test("a deferred Project A DWG export failure cannot report an error in Project B", async () => {
  const scope = harness.createArchitectCadExchangeScope(projectA, 11);
  let activeProjectId = projectA.id;
  let generation = 11;
  let reject!: (reason: Error) => void;
  let errors = 0;

  const pending = harness.exportArchitectCadInScope(
    scope,
    (candidate) =>
      harness.architectCadExchangeScopeIsCurrent(
        candidate,
        projectA,
        activeProjectId,
        generation,
        true,
      ),
    () =>
      new Promise<string>((_resolve, rejectPromise) => {
        reject = rejectPromise;
      }),
    () => assert.fail("a failed stale export must not download"),
    () => assert.fail("a failed stale export must not show a success notice"),
    () => {
      errors += 1;
    },
  );

  await nextTurn();
  activeProjectId = projectB.id;
  generation += 1;
  reject(Error("synthetic Project A conversion failure"));

  assert.equal(await pending, false);
  assert.equal(errors, 0);
});

test("a Project A revision change blocks a deferred DXF download even though A remains open", async () => {
  const scope = harness.createArchitectCadExchangeScope(projectA, 14);
  let currentProject = projectA;
  let release!: (value: string) => void;
  let downloads = 0;

  const pending = harness.exportArchitectCadInScope(
    scope,
    (candidate) =>
      harness.architectCadExchangeScopeIsCurrent(
        candidate,
        currentProject,
        projectA.id,
        14,
        true,
      ),
    () =>
      new Promise<string>((resolve) => {
        release = resolve;
      }),
    () => {
      downloads += 1;
    },
    () => assert.fail("a stale revision must not show success"),
    () => assert.fail("a stale revision must not show an error"),
  );

  await nextTurn();
  currentProject = { ...projectA, revision: projectA.revision + 1 };
  release("synthetic old revision DXF");

  assert.equal(await pending, false);
  assert.equal(downloads, 0);
});

test("the current project can download and report its own completed CAD export", async () => {
  const scope = harness.createArchitectCadExchangeScope(projectA, 19);
  const downloads: string[] = [];
  let notices = 0;
  let errors = 0;

  const delivered = await harness.exportArchitectCadInScope(
    scope,
    (candidate) =>
      harness.architectCadExchangeScopeIsCurrent(
        candidate,
        projectA,
        projectA.id,
        19,
        true,
      ),
    async () => "synthetic current DXF",
    (value) => {
      downloads.push(value);
    },
    () => {
      notices += 1;
    },
    () => {
      errors += 1;
    },
  );

  assert.equal(delivered, true);
  assert.deepEqual(downloads, ["synthetic current DXF"]);
  assert.equal(notices, 1);
  assert.equal(errors, 0);
});

test("ArchitectCadExchange uses the scoped boundary for delayed exports and local UI state", () => {
  assert.match(source, /useStudio\.getState\(\)\.job\.id/);
  assert.match(
    source,
    /const activeNotice = architectCadExchangeScopedStateForProject\(noticeState, project\.id\);/,
  );
  assert.match(
    source,
    /const activeImportDiagnostics = architectCadExchangeScopedStateForProject\(/,
  );
  assert.match(source, /setNoticeState\(null\);\s*setImportDiagnosticsState\(null\);/);
  assert.match(source, /await exportArchitectCadInScope\(/);
  assert.match(
    source,
    /if \(!isCurrent\(scope\)\) return false;\s*downloadExport\(value\);\s*if \(!isCurrent\(scope\)\) return false;\s*writeNotice\?\.\(\);/,
  );
  assert.match(source, /assertOperationCurrent\(scope, signal\);/);
});
