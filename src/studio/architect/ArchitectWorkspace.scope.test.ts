import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describeArchitectChange, roomBoundariesChanged, wallDeletionEffects } from "./editingFeedback.ts";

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

test("the current drawing tool is named on screen", () => {
  assert.ok(/Active tool: \{toolNames\[tool\]\}/.test(source));
});

test("Escape returns to Select before text-field filtering", () => {
  const escape = source.indexOf('if (e.key === "Escape")');
  const ignoredKeys = source.indexOf("if (!allowed) return;");
  assert.ok(escape >= 0 && ignoredKeys >= 0 && escape < ignoredKeys);
});

test("Undo names the action it will reverse", () => {
  assert.ok(/Undo: \{undoLabel\}/.test(source));
});

test("Redo names the action it will repeat", () => {
  assert.ok(/Redo: \{redoLabel\}/.test(source));
});

test("dependent wall deletion asks before it is saved", () => {
  assert.ok(/async function deleteSelected[\s\S]*?await confirmDesign\(/.test(source));
  assert.ok(/wallDeletionEffects\(p, id\)/.test(source));
});

function historyProject(
  walls: unknown[] = [],
  openings: unknown[] = [],
  dimensions: unknown[] = [],
  levels: unknown[] = [],
) {
  return {
    id: "synthetic-history-project",
    name: "Synthetic design",
    levels,
    walls,
    openings,
    slabs: [],
    roofs: [],
    lines: [],
    circles: [],
    arcs: [],
    grids: [],
    roomTags: [],
    dimensions,
  } as unknown as Parameters<typeof describeArchitectChange>[0];
}

test("history labels identify one added wall", () => {
  const before = historyProject();
  const after = historyProject([{ id: "wall-1", a: [0, 0], b: [6000, 0] }]);
  assert.equal(describeArchitectChange(before, after), "add wall");
});

test("history labels include dependent objects removed with a wall", () => {
  const before = historyProject(
    [{ id: "wall-1" }],
    [{ id: "window-1", kind: "window", wallId: "wall-1" }],
    [{ id: "dimension-1", wallId: "wall-1" }],
  );
  const after = historyProject();
  assert.equal(describeArchitectChange(after, before), "add wall, window and dimension");
  assert.equal(describeArchitectChange(before, after), "remove wall, window and dimension");
});

test("history labels summarize a whole-design replacement", () => {
  const before = historyProject([], [], [], [{ id: "level-old" }]);
  const after = historyProject(
    [{ id: "wall-1" }, { id: "wall-2" }],
    [{ id: "window-1", kind: "window" }],
    [{ id: "dimension-1" }],
    [{ id: "level-new" }],
  );
  assert.equal(describeArchitectChange(before, after), "replace design");
});

test("wall deletion feedback counts the hosted openings and dimensions", () => {
  const project = historyProject(
    [{ id: "wall-1", name: "North wall", levelId: "level-1" }],
    [
      { id: "window-1", kind: "window", wallId: "wall-1" },
      { id: "window-2", kind: "window", wallId: "wall-1" },
      { id: "door-1", kind: "door", wallId: "wall-1" },
    ],
    [{ id: "dimension-1", wallId: "wall-1" }],
  );
  assert.deepEqual(wallDeletionEffects(project, "wall-1"), {
    wallName: "North wall",
    doors: 1,
    windows: 2,
    dimensions: 1,
    levelId: "level-1",
  });
});

test("room boundary changes are detected when a tagged room keeps its id", () => {
  const before = [{ id: "room-tag-1", ring: [[0, 0], [6000, 0], [6000, 4000], [0, 4000]] as [number, number][] }];
  const after = [{ id: "room-tag-1", ring: [[0, 0], [6000, 0], [6000, 3800], [0, 3800]] as [number, number][] }];
  assert.equal(roomBoundariesChanged(before, after), true);
});

test("room boundary comparison ignores ring start and winding direction", () => {
  const before = [{ id: "room-tag-1", ring: [[0, 0], [6000, 0], [6000, 4000], [0, 4000]] as [number, number][] }];
  const after = [{ id: "room-tag-1", ring: [[6000, 4000], [6000, 0], [0, 0], [0, 4000]] as [number, number][] }];
  assert.equal(roomBoundariesChanged(before, after), false);
});

test("registerArchitectController forwards replace for parametric generators and structural auto-sizers", () => {
  assert.match(
    source,
    /registerArchitectController\(\{[\s\S]*?replace:\s*\(args\)\s*=>\s*architectControllerRef\.current\.replace!\(args\)/,
    "registerArchitectController must forward replace() so generate_parametric_tower and run_structural_analysis(autoSize) work in live desktop",
  );
});
