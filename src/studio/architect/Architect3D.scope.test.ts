import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const componentPath = join(here, "Architect3D.tsx");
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

const helperNames = [
  "createArchitect3DScope",
  "architect3DScopedStateForProject",
  "architect3DScopeIsCurrent",
  "navigateArchitect3DInScope",
];
const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const compiledDir = mkdtempSync(join(cacheRoot, "architect-3d-scope-test-"));
const compiledPath = join(compiledDir, "scope.cjs");
writeFileSync(
  compiledPath,
  ts.transpileModule(
    [
      ...helperNames.map((name) => exportedFunctionText(componentPath, name)),
      "exports.createArchitect3DScope = createArchitect3DScope;",
      "exports.architect3DScopedStateForProject = architect3DScopedStateForProject;",
      "exports.architect3DScopeIsCurrent = architect3DScopeIsCurrent;",
      "exports.navigateArchitect3DInScope = navigateArchitect3DInScope;",
    ].join("\n"),
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  ).outputText,
);

type Project = { id: string; revision: number };
type Scope = { projectId: string; revision: number; generation: number };
type Scoped<T> = { projectId: string; value: T };
type Harness = {
  createArchitect3DScope(project: Project, generation: number): Scope;
  architect3DScopedStateForProject<T extends { projectId: string }>(
    value: T | null,
    projectId: string,
  ): T | null;
  architect3DScopeIsCurrent(
    scope: Scope,
    currentProject: Project,
    activeProjectId: string,
    generation: number,
    mounted: boolean,
  ): boolean;
  navigateArchitect3DInScope(
    scope: Scope,
    isCurrent: (scope: Scope) => boolean,
    navigate: () => Promise<void>,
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
const projectA: Project = { id: "synthetic-3d-project-a", revision: 5 };
const projectB: Project = { id: "synthetic-3d-project-b", revision: 1 };

test("3D scope requires the current project, revision, generation, and mounted viewer", () => {
  const scope = harness.createArchitect3DScope(projectA, 3);
  assert.equal(harness.architect3DScopeIsCurrent(scope, projectA, projectA.id, 3, true), true);
  assert.equal(
    harness.architect3DScopeIsCurrent(scope, projectA, projectB.id, 3, true),
    false,
    "the authoritative store rejects A before React has rendered B props",
  );
  assert.equal(
    harness.architect3DScopeIsCurrent(
      scope,
      { ...projectA, revision: projectA.revision + 1 },
      projectA.id,
      3,
      true,
    ),
    false,
  );
  assert.equal(harness.architect3DScopeIsCurrent(scope, projectA, projectA.id, 4, true), false);
  assert.equal(harness.architect3DScopeIsCurrent(scope, projectA, projectA.id, 3, false), false);
});

test("Project B hides Project A scene, walkthrough picker, navigation state, and selected point", () => {
  const sceneA = harness.createArchitect3DScope(projectA, 7);
  const pickerA = harness.createArchitect3DScope(projectA, 8);
  const modeA: Scoped<"walk"> = { projectId: projectA.id, value: "walk" };
  const selectedPointA: Scoped<string> = { projectId: projectA.id, value: "wall-a-004" };

  assert.equal(harness.architect3DScopedStateForProject(sceneA, projectB.id), null);
  assert.equal(harness.architect3DScopedStateForProject(pickerA, projectB.id), null);
  assert.equal(harness.architect3DScopedStateForProject(modeA, projectB.id), null);
  assert.equal(harness.architect3DScopedStateForProject(selectedPointA, projectB.id), null);
});

test("a deferred Project A walk failure cannot display its error under Project B", async () => {
  const scope = harness.createArchitect3DScope(projectA, 11);
  let activeProjectId = projectA.id;
  let currentProject = projectA;
  let generation = 11;
  let reject!: (reason: Error) => void;
  let errors = 0;

  const pending = harness.navigateArchitect3DInScope(
    scope,
    (candidate) =>
      harness.architect3DScopeIsCurrent(
        candidate,
        currentProject,
        activeProjectId,
        generation,
        true,
      ),
    () =>
      new Promise<void>((_resolve, rejectPromise) => {
        reject = rejectPromise;
      }),
    () => {
      errors += 1;
    },
  );

  await nextTurn();
  activeProjectId = projectB.id;
  currentProject = projectB;
  generation += 1;
  reject(Error("synthetic Project A navigation failure"));

  assert.equal(await pending, false);
  assert.equal(errors, 0);
});

test("a deferred Project A walk completion stays unavailable after Project B becomes active", async () => {
  const scope = harness.createArchitect3DScope(projectA, 15);
  let activeProjectId = projectA.id;
  let generation = 15;
  let release!: () => void;

  const pending = harness.navigateArchitect3DInScope(
    scope,
    (candidate) =>
      harness.architect3DScopeIsCurrent(
        candidate,
        projectA,
        activeProjectId,
        generation,
        true,
      ),
    () =>
      new Promise<void>((resolvePromise) => {
        release = resolvePromise;
      }),
    () => assert.fail("a completed stale walk must not write an error"),
  );

  await nextTurn();
  activeProjectId = projectB.id;
  generation += 1;
  release();

  assert.equal(await pending, false);
});

test("the current project can complete a walk without a false error", async () => {
  const scope = harness.createArchitect3DScope(projectA, 19);
  let errors = 0;
  const completed = await harness.navigateArchitect3DInScope(
    scope,
    (candidate) =>
      harness.architect3DScopeIsCurrent(
        candidate,
        projectA,
        projectA.id,
        19,
        true,
      ),
    async () => undefined,
    () => {
      errors += 1;
    },
  );

  assert.equal(completed, true);
  assert.equal(errors, 0);
});

test("Architect3D hides stale canvas state and guards pointer, picker, and delayed navigation boundaries", () => {
  assert.match(source, /useStudio\.getState\(\)\.job\.id/);
  assert.match(source, /aria-hidden=\{!sceneReady\}/);
  assert.match(source, /if \(!currentSceneScope \|\| !scopeIsCurrentRef\.current\(currentSceneScope\)\) return;/);
  assert.match(source, /pick\.current\.projectId === scope\.projectId/);
  assert.match(source, /setWalkPickerState\(null\);\s*setNavigationErrorState\(null\);/);
  assert.match(source, /navigateArchitect3DInScope\(/);
  assert.match(source, /if \(scopeIsCurrentRef\.current\(walkPicker\)\) navigate\("walk", point\);/);
});

test("R-04: Architect3D applies lifecycle visibility filters and publishes visible entity identities", () => {
  assert.match(source, /ModelVisibilityControls/);
  assert.match(source, /alterationStageFacets\(/);
  assert.match(source, /m\.visible = visibleEntityIds\.has\(id\)/);
  assert.match(source, /candidate\.object\.visible/);
  assert.match(source, /dataset\.visibleObjectIds/);
});
