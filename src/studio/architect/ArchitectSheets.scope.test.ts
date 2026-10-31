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

// Execute the actual sheet-export producer with controlled I/O, so the combined
// I-10 readiness guard and I-14 issued-report behavior are exercised together.
function issuedPdfProducer(bindings: Record<string, unknown>): () => Promise<{ bytes: Uint8Array; filename: string; summary?: string }> {
  let producer: ts.ArrowFunction | undefined;
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "exportArchitectSheetsInScope") {
      const candidate = node.arguments[2];
      if (candidate && ts.isArrowFunction(candidate) && candidate.getText(sourceFile).includes("exportIssuedDrawingPdf")) producer = candidate;
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  assert.ok(producer, "the sheets export has an issued PDF producer");
  const compiled = ts.transpileModule(`(${producer.getText(sourceFile)})`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  return new Function(...Object.keys(bindings), `return ${compiled}`)(...Object.values(bindings));
}

test("an unready external reference refuses an issued sheet before any PDF or loss report is produced", async () => {
  const events: string[] = [];
  let rejectReadiness!: (reason: Error) => void;
  const readiness = new Promise<void>((_resolve, reject) => { rejectReadiness = reject; });
  const produce = issuedPdfProducer({
    projectSnapshot: projectA, issueSnapshot: { id: "synthetic-issued-revision" }, sheetId: "synthetic-sheet",
    assertArchitectExternalReferencesReady: async () => { events.push("reference check"); await readiness; },
    issuedCallouts: () => { events.push("callouts"); return []; },
    issuedDrawingPdfReport: () => { events.push("loss report"); return {}; },
    exportIssuedDrawingPdf: async () => { events.push("PDF"); return { bytes: new Uint8Array([37, 80, 68, 70]), filename: "issued.pdf" }; },
    lossSummary: () => { events.push("loss summary"); return "synthetic scope"; },
  });
  const pending = produce();
  await nextTurn();
  assert.deepEqual(events, ["reference check"], "readiness must finish before any PDF work");
  rejectReadiness(new Error("Referenced file is missing; relink it before exporting."));
  await assert.rejects(pending, /Referenced file is missing/);
  assert.deepEqual(events, ["reference check"]);
});

test("a ready external reference still exports the issued PDF with its I-14 loss summary", async () => {
  const events: string[] = [];
  const report = { kind: "issued-pdf", synthetic: true };
  const bytes = new Uint8Array([37, 80, 68, 70]);
  const produce = issuedPdfProducer({
    projectSnapshot: projectA, issueSnapshot: { id: "synthetic-issued-revision" }, sheetId: "synthetic-sheet",
    assertArchitectExternalReferencesReady: async (project: Project) => { assert.equal(project, projectA); events.push("reference check"); },
    issuedCallouts: () => { events.push("callouts"); return []; },
    issuedDrawingPdfReport: () => { events.push("loss report"); return report; },
    exportIssuedDrawingPdf: async () => { events.push("PDF"); return { bytes, filename: "issued.pdf" }; },
    lossSummary: (actual: unknown) => { assert.equal(actual, report); events.push("loss summary"); return "Some supplied objects are not carried by this PDF."; },
  });
  const result = await produce();
  assert.equal(result.bytes, bytes);
  assert.equal(result.filename, "issued.pdf");
  assert.equal(result.summary, "Exported issued.pdf. Some supplied objects are not carried by this PDF.");
  assert.deepEqual(events, ["reference check", "callouts", "loss report", "PDF", "loss summary"]);
});
