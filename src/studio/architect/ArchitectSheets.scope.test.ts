import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const componentPath = join(here, "ArchitectSheets.tsx");
const source = readFileSync(componentPath, "utf8");
const sourceFile = ts.createSourceFile(componentPath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const declarations = new Map<string, ts.FunctionDeclaration>();
const required = [
  "createArchitectSheetsScope",
  "architectSheetsScopedStateForProject",
  "architectSheetsScopeIsCurrent",
  "exportArchitectSheetsInScope",
];

function inspect(node: ts.Node) {
  if (ts.isFunctionDeclaration(node) && node.name && required.includes(node.name.text)) declarations.set(node.name.text, node);
  ts.forEachChild(node, inspect);
}
inspect(sourceFile);
for (const name of required)
  if (!declarations.has(name)) throw Error(`ArchitectSheets.tsx has no ${name} scope guard.`);

const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const compiledDir = mkdtempSync(join(cacheRoot, "architect-sheets-scope-test-"));
const compiledPath = join(compiledDir, "scope.cjs");
writeFileSync(
  compiledPath,
  ts.transpileModule(
    `${required.map(name => declarations.get(name)!.getText(sourceFile)).join("\n")}
module.exports = { ${required.join(", ")} };`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  ).outputText,
);

type Project = { id: string; revision: number };
type Scope = { projectId: string; revision: number; generation: number };
type Scoped<T> = { projectId: string; value: T };
type Harness = {
  createArchitectSheetsScope(project: Project, generation: number): Scope;
  architectSheetsScopedStateForProject<T extends { projectId: string }>(value: T | null, projectId: string): T | null;
  architectSheetsScopeIsCurrent(
    scope: Scope,
    currentProject: Project,
    activeProjectId: string,
    generation: number,
    mounted: boolean,
  ): boolean;
  exportArchitectSheetsInScope<T>(
    scope: Scope,
    isCurrent: (scope: Scope) => boolean,
    createExport: () => Promise<T>,
    downloadExport: (value: T) => void,
    recordIssue: (() => void) | undefined,
    writeSuccess: (() => void) | undefined,
    writeError: (error: unknown) => void,
  ): Promise<boolean>;
};

const require = createRequire(import.meta.url);
let harness: Harness;
before(() => { harness = require(compiledPath) as Harness; });
after(() => rmSync(compiledDir, { recursive: true, force: true }));

const nextTurn = () => new Promise<void>(resolve => queueMicrotask(resolve));
const projectA: Project = { id: "synthetic-sheets-project-a", revision: 7 };
const projectB: Project = { id: "synthetic-sheets-project-b", revision: 1 };

test("Project B synchronously hides Project A review, issue, history, and busy values", () => {
  const reviewA: Scoped<string> = { projectId: projectA.id, value: "Private Project A review" };
  const issueSelectionA: Scoped<string[]> = { projectId: projectA.id, value: ["A-001", "A-002"] };
  const issueHistoryA: Scoped<string> = { projectId: projectA.id, value: "issued-project-a" };
  const busyA: Scoped<boolean> = { projectId: projectA.id, value: true };

  assert.equal(harness.architectSheetsScopedStateForProject(reviewA, projectA.id)?.value, "Private Project A review");
  assert.deepEqual(harness.architectSheetsScopedStateForProject(issueSelectionA, projectA.id)?.value, ["A-001", "A-002"]);
  assert.equal(harness.architectSheetsScopedStateForProject(issueHistoryA, projectA.id)?.value, "issued-project-a");
  assert.equal(harness.architectSheetsScopedStateForProject(busyA, projectA.id)?.value, true);

  assert.equal(harness.architectSheetsScopedStateForProject(reviewA, projectB.id), null);
  assert.equal(harness.architectSheetsScopedStateForProject(issueSelectionA, projectB.id), null);
  assert.equal(harness.architectSheetsScopedStateForProject(issueHistoryA, projectB.id), null);
  assert.equal(harness.architectSheetsScopedStateForProject(busyA, projectB.id), null);
});

test("a deferred Project A issue PDF cannot download, record, notice, or error after Project B opens", async () => {
  const scope = harness.createArchitectSheetsScope(projectA, 4);
  let activeProjectId = projectA.id;
  let currentProject = projectA;
  let generation = 4;
  let release!: (value: string) => void;
  let downloads = 0;
  let records = 0;
  let notices = 0;
  let errors = 0;

  const pending = harness.exportArchitectSheetsInScope(
    scope,
    candidate => harness.architectSheetsScopeIsCurrent(candidate, currentProject, activeProjectId, generation, true),
    () => new Promise<string>(resolve => { release = resolve; }),
    () => { downloads += 1; },
    () => { records += 1; },
    () => { notices += 1; },
    () => { errors += 1; },
  );

  await nextTurn();
  // Simulates the authoritative Studio job changing before React has replaced
  // the old ArchitectSheets props.
  activeProjectId = projectB.id;
  generation += 1;
  release("synthetic Project A issue PDF");

  assert.equal(await pending, false);
  assert.equal(downloads, 0);
  assert.equal(records, 0);
  assert.equal(notices, 0);
  assert.equal(errors, 0);
});

test("a Project A revision change blocks a deferred vector export even while Project A remains active", async () => {
  const scope = harness.createArchitectSheetsScope(projectA, 8);
  let currentProject = projectA;
  let release!: (value: Uint8Array) => void;
  let downloads = 0;

  const pending = harness.exportArchitectSheetsInScope(
    scope,
    candidate => harness.architectSheetsScopeIsCurrent(candidate, currentProject, projectA.id, 8, true),
    () => new Promise<Uint8Array>(resolve => { release = resolve; }),
    () => { downloads += 1; },
    undefined,
    undefined,
    () => assert.fail("a stale vector export must not report an error"),
  );

  await nextTurn();
  currentProject = { ...projectA, revision: projectA.revision + 1 };
  release(new Uint8Array([1, 2, 3]));

  assert.equal(await pending, false);
  assert.equal(downloads, 0);
});

test("the matching project and revision can complete its own sheet export", async () => {
  const scope = harness.createArchitectSheetsScope(projectA, 11);
  const downloads: string[] = [];
  let records = 0;
  let notices = 0;
  let errors = 0;

  const delivered = await harness.exportArchitectSheetsInScope(
    scope,
    candidate => harness.architectSheetsScopeIsCurrent(candidate, projectA, projectA.id, 11, true),
    async () => "synthetic Project A PDF",
    value => { downloads.push(value); },
    () => { records += 1; },
    () => { notices += 1; },
    () => { errors += 1; },
  );

  assert.equal(delivered, true);
  assert.deepEqual(downloads, ["synthetic Project A PDF"]);
  assert.equal(records, 1);
  assert.equal(notices, 1);
  assert.equal(errors, 0);
});

test("ArchitectSheets scopes local state and rechecks each async issue and sheet export boundary", () => {
  for (const state of [
    "selected", "busy", "issueSelection", "issuePurpose", "issueReview",
    "selectedHistoricalIssueId", "inspectingIssueId", "historicalSheetId", "notice", "failure",
  ]) assert.match(source, new RegExp(`\\[${state}, set[A-Za-z]+\\] = useProjectScopedState`));
  assert.match(source, /latest\.current = p;/);
  assert.match(source, /useStudio\.getState\(\)\.job\.id/);
  assert.equal((source.match(/await exportArchitectSheetsInScope\(/g) ?? []).length, 3);
  assert.match(source, /recordDrawingIssue\(projectSnapshot, reviewSnapshot, issuedAt\)/);
  assert.match(source, /if \(!operationIsCurrent\(scope\)\) return;\s*const updated = recordDrawingIssue/);
  assert.match(source, /const issueSnapshot = inspectingIssue \? structuredClone\(inspectingIssue\) : null;/);
});

test("the prefilled Issue purpose is selected on focus, so typing replaces it instead of being added to it", () => {
  assert.match(source, /className="arch-issue-purpose-input"[^>]*value=\{issuePurpose\}[^>]*onFocus=\{event => event\.currentTarget\.select\(\)\}/s);
});
