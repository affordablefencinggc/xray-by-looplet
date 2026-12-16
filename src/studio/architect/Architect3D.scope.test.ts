import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { Box3, PerspectiveCamera, Vector3 } from "three";
import { createFirstPersonNavigation, walkHoldHandlers } from "../FirstPersonNavigation.ts";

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
  "architect3DGeometrySignature",
  "architect3DScopedStateForProject",
  "architect3DScopeIsCurrent",
  "navigateArchitect3DInScope",
  "architectWalkPoint",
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
      "exports.architect3DGeometrySignature = architect3DGeometrySignature;",
      "exports.architect3DScopedStateForProject = architect3DScopedStateForProject;",
      "exports.architect3DScopeIsCurrent = architect3DScopeIsCurrent;",
      "exports.navigateArchitect3DInScope = navigateArchitect3DInScope;",
      "exports.architectWalkPoint = architectWalkPoint;",
    ].join("\n"),
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  ).outputText,
);

type Project = { id: string; revision: number };
type GeometryProject = {
  levels: Array<{ id: string; elevation: number; height: number }>;
  walls: Array<{ id: string }>;
  slabs: Array<{ id: string }>;
  openings: Array<{ id: string }>;
  roofs: Array<{ id: string }>;
  stairs?: Array<{ id: string }>;
  columns?: Array<{ id: string }>;
  beams?: Array<{ id: string }>;
  balustrades?: Array<{ id: string }>;
  skylights?: Array<{ id: string }>;
  servicePoints?: Array<{ id: string }>;
  footings?: Array<{ id: string }>;
  trusses?: Array<{ id: string }>;
};
type Scope = { projectId: string; revision: number; generation: number };
type Scoped<T> = { projectId: string; value: T };
type Harness = {
  architectWalkPoint(point: { x: number; y: number; z: number }, floor: string | undefined, normalY: number, ray: { x: number; z: number }): { x: number; z: number; elevation: number; level: string; yaw: number } | null;
  createArchitect3DScope(project: Project, generation: number): Scope;
  architect3DGeometrySignature(project: GeometryProject): string;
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

test("the design canvas walks from the exact support in metres, rejecting sides, undersides and missing floors", () => {
  const point = { x: 4.25, y: 3.125, z: -9.5 }, ray = { x: -1, z: 0 };
  assert.deepEqual(harness.architectWalkPoint(point, "upper", 1, ray),
    { x: 4.25, elevation: 3.125, z: -9.5, level: "upper", yaw: Math.PI / 2 });
  assert.equal(harness.architectWalkPoint(point, undefined, 1, ray), null);
  assert.equal(harness.architectWalkPoint(point, "upper", 0, ray), null);
  assert.equal(harness.architectWalkPoint(point, "upper", -1, ray), null);
  assert.equal(harness.architectWalkPoint({ ...point, y: NaN }, "upper", 1, ray), null);
});

test("architectural walking buttons track holds until release, cancellation or lost focus", () => {
  let down = false, pointer = 0;
  const handlers = walkHoldHandlers(held => { down = held; });
  const press = { button: 0, pointerId: 4, currentTarget: { setPointerCapture(id: number) { pointer = id; } } };
  handlers.onPointerDown({ ...press, button: 2 });
  assert.equal(down, false);
  handlers.onPointerDown({ ...press, currentTarget: { setPointerCapture() { throw Error("Inactive pointer"); } } });
  assert.equal(down, false);
  for (const release of [handlers.onPointerUp, handlers.onPointerCancel, handlers.onLostPointerCapture, handlers.onBlur]) {
    handlers.onPointerDown(press);
    assert.equal(pointer, 4);
    assert.equal(down, true);
    release();
    assert.equal(down, false);
  }
  for (const key of [" ", "Enter"]) {
    handlers.onKeyDown({ key, preventDefault() {} });
    assert.equal(down, true);
    handlers.onKeyUp({ key: "Shift" });
    assert.equal(down, true);
    handlers.onKeyUp({ key });
    assert.equal(down, false);
  }
  assert.match(source, /if \(sceneIsCurrent\(scope\)\) navigation\?\.holdWalk\(direction, down\)/);
  assert.match(source, /mode === "walk" && capture === "drag" && sceneReady &&/);
});

test("Space activates a focused walking control, while the canvas still handles fly altitude", async t => {
  const doc = Object.assign(new EventTarget(), { activeElement: null as unknown, pointerLockElement: null });
  const canvas = Object.assign(new EventTarget(), {
    dataset: {}, tabIndex: 0, focus() { doc.activeElement = this; },
  });
  let now = 0;
  for (const [name, value] of Object.entries({ document: doc, window: new EventTarget(), matchMedia: () => ({ matches: true }), performance: { now: () => now } })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  const camera = new PerspectiveCamera();
  const nav = createFirstPersonNavigation({
    canvas: canvas as unknown as HTMLCanvasElement, camera,
    bounds: new Box3(new Vector3(-5, 0, -5), new Vector3(5, 5, 5)),
    floor: () => 0, onChange() {}, invalidate() {},
  });
  const space = () => doc.dispatchEvent(Object.assign(new Event("keydown", { cancelable: true }), { code: "Space" }));
  try {
    await nav.start("walk", { x: 0, elevation: 0, z: 0 });
    doc.activeElement = { closest: (selector: string) => selector.includes("button") ? {} : null };
    assert.equal(space(), true, "the document capture listener must let a button handle Space");
    const forward = walkHoldHandlers(held => nav.holdWalk("KeyW", held));
    forward.onKeyDown({ key: " ", preventDefault() {} });
    now += 50;
    nav.tick();
    assert.ok(camera.position.z < 0);
    nav.stop();
    await nav.start("walk", { x: 0, elevation: 0, z: 0 });
    now += 50;
    nav.tick();
    assert.equal(camera.position.z, 0, "leaving walk clears held input even without a release event");
    await nav.start("fly");
    assert.equal(space(), false, "Space on the flying canvas is consumed as altitude input");
  } finally {
    nav.dispose();
  }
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

test("Architect3D fullSig includes geometry fingerprint so progressive drafting on the same revision never stays blank", () => {
  const emptyFiltered: GeometryProject = {
    levels: [{ id: "lvl-0", elevation: 0, height: 2700 }],
    walls: [],
    slabs: [],
    openings: [],
    roofs: [],
  };
  const step1Wall: GeometryProject = {
    ...emptyFiltered,
    walls: [{ id: "w-1" }],
  };
  const step2Full: GeometryProject = {
    ...step1Wall,
    walls: [{ id: "w-1" }, { id: "w-2" }],
    slabs: [{ id: "s-1" }],
    roofs: [{ id: "r-1" }],
  };
  const sig0 = harness.architect3DGeometrySignature(emptyFiltered);
  const sig1 = harness.architect3DGeometrySignature(step1Wall);
  const sig2 = harness.architect3DGeometrySignature(step2Full);
  assert.notEqual(sig0, sig1, "revealing the first wall must change the 3D geometry signature");
  assert.notEqual(sig1, sig2, "revealing remaining walls, slabs, and roof must change the 3D geometry signature");
  assert.equal(
    harness.architect3DGeometrySignature({ ...step2Full }),
    sig2,
    "unchanged geometry keeps the same signature so secondary hydration still short-circuits",
  );
  assert.match(source, /const geomSig = architect3DGeometrySignature\(p\);/);
  assert.match(source, /const fullSig = `\$\{p\.id\}\|\$\{p\.revision\}\|\$\{geomSig\}\|/);
});
