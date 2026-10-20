import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { useStudio } from "../store.ts";

const here = dirname(fileURLToPath(import.meta.url));
const componentPath = join(here, "AlterationIssueHistory.tsx");
const componentSource = readFileSync(componentPath, "utf8");
const sourceFile = ts.createSourceFile(componentPath, componentSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const dir = mkdtempSync(join(cacheRoot, "alteration-issue-history-scope-test-"));

const declarations = new Map<string, ts.FunctionDeclaration>();
function inspect(node: ts.Node) {
  if (
    ts.isFunctionDeclaration(node) && node.name && [
      "createAlterationIssueDownloadScope",
      "alterationIssueDownloadIsCurrent",
      "exportAlterationIssuePdfInScope",
    ].includes(node.name.text)
  ) declarations.set(node.name.text, node);
  ts.forEachChild(node, inspect);
}
inspect(sourceFile);

const required = [
  "createAlterationIssueDownloadScope",
  "alterationIssueDownloadIsCurrent",
  "exportAlterationIssuePdfInScope",
];
for (const name of required)
  if (!declarations.has(name)) throw Error(`AlterationIssueHistory.tsx has no ${name} scope guard.`);

const declarationText = (name: string) => declarations.get(name)!.getText(sourceFile);
const emitted = ts.transpileModule(
  `
  ${declarationText("createAlterationIssueDownloadScope")}
  ${declarationText("alterationIssueDownloadIsCurrent")}
  ${declarationText("exportAlterationIssuePdfInScope")}
  module.exports = {
    createAlterationIssueDownloadScope,
    alterationIssueDownloadIsCurrent,
    exportAlterationIssuePdfInScope,
  };
`,
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
).outputText;
writeFileSync(join(dir, "AlterationIssueHistory.scope.js"), emitted);

type Operation = { projectId: string; generation: number };
type Scope = {
  sync(projectId: string): void;
  cancel(): void;
  capture(): Operation;
  isCurrent(operation: Operation): boolean;
};
type Harness = {
  createAlterationIssueDownloadScope(projectId: string): Scope;
  alterationIssueDownloadIsCurrent(scope: Scope, operation: Operation, mounted: boolean, currentProjectId: string): boolean;
  exportAlterationIssuePdfInScope(
    scope: Scope,
    operation: Operation,
    isMounted: () => boolean,
    currentProjectId: () => string,
    project: { id: string },
    issueId: string,
    revision: string,
    generatePdf: (project: { id: string }, issueId: string) => Promise<Uint8Array>,
    createObjectUrl: (blob: Blob) => string,
    clickDownload: (url: string, filename: string) => void,
    revokeObjectUrl: (url: string) => void,
    reportError: (error: unknown) => void,
    scheduleRevoke: (callback: () => void) => void,
  ): Promise<boolean>;
};

const require = createRequire(import.meta.url);
let harness: Harness;
before(() => { harness = require(join(dir, "AlterationIssueHistory.scope.js")) as Harness; });
after(() => rmSync(dir, { recursive: true, force: true }));

const nextTurn = () => new Promise<void>(resolve => queueMicrotask(resolve));
const projectA = { id: "synthetic-project-a" };

describe("Alteration issue PDF project scope", () => {
  it("drops a deferred Project A PDF before any object URL or download when Project B opens", async () => {
    const scope = harness.createAlterationIssueDownloadScope(projectA.id);
    const operation = scope.capture();
    let activeProjectId = projectA.id;
    let releasePdf!: (value: Uint8Array) => void;
    let objectUrls = 0;
    let clicks = 0;
    let errors = 0;

    const pending = harness.exportAlterationIssuePdfInScope(
      scope, operation, () => true, () => activeProjectId, projectA, "issue-a", "A",
      () => new Promise<Uint8Array>(resolve => { releasePdf = resolve; }),
      () => { objectUrls += 1; return "blob:synthetic-a"; },
      () => { clicks += 1; },
      () => undefined,
      () => { errors += 1; },
      () => undefined,
    );

    await nextTurn();
    activeProjectId = "synthetic-project-b";
    scope.sync(activeProjectId);
    releasePdf(new Uint8Array([1, 2, 3]));

    assert.equal(await pending, false);
    assert.equal(objectUrls, 0, "Project B must never receive a blob URL for Project A's issued PDF");
    assert.equal(clicks, 0, "Project B must never receive a Project A download click");
    assert.equal(errors, 0, "Project B must not receive Project A's PDF error state");
  });

  it("reads the authoritative workspace identity after PDF generation even before React syncs the new project prop", async () => {
    const scope = harness.createAlterationIssueDownloadScope(projectA.id);
    const operation = scope.capture();
    let workspaceProjectId = projectA.id;
    let releasePdf!: (value: Uint8Array) => void;
    let objectUrls = 0;
    let clicks = 0;

    const pending = harness.exportAlterationIssuePdfInScope(
      scope, operation, () => true, () => workspaceProjectId, projectA, "issue-a", "A",
      () => new Promise<Uint8Array>(resolve => { releasePdf = resolve; }),
      () => { objectUrls += 1; return "blob:unexpected"; },
      () => { clicks += 1; },
      () => undefined,
      () => assert.fail("a stale workspace must not receive Project A's PDF error"),
      () => undefined,
    );

    await nextTurn();
    workspaceProjectId = "synthetic-project-b";
    // Deliberately do not call scope.sync(): this is the gap where React has
    // not committed Project B's replacement props yet.
    releasePdf(new Uint8Array([1, 2, 3]));

    assert.equal(await pending, false);
    assert.equal(objectUrls, 0);
    assert.equal(clicks, 0);
    assert.equal(scope.isCurrent(operation), true, "the rejection comes from the authoritative workspace identity");
  });

  it("rejects an actual Studio-store A to B switch before React can replace the old project prop", async () => {
    const originalJob = useStudio.getState().job;
    const scope = harness.createAlterationIssueDownloadScope(originalJob.id);
    const operation = scope.capture();
    const currentProject = { id: originalJob.id };
    let releasePdf!: (value: Uint8Array) => void;
    let objectUrls = 0;
    let clicks = 0;

    try {
      const pending = harness.exportAlterationIssuePdfInScope(
        scope, operation, () => true, () => useStudio.getState().job.id, currentProject, "issue-a", "A",
        () => new Promise<Uint8Array>(resolve => { releasePdf = resolve; }),
        () => { objectUrls += 1; return "blob:unexpected"; },
        () => { clicks += 1; },
        () => undefined,
        () => assert.fail("a successor project must not receive the outgoing PDF error"),
        () => undefined,
      );

      await nextTurn();
      useStudio.setState({ job: { ...originalJob, id: "synthetic-project-b-before-react-prop-sync" } });
      releasePdf(new Uint8Array([4, 5, 6]));

      assert.equal(await pending, false);
      assert.equal(objectUrls, 0);
      assert.equal(clicks, 0);
      assert.equal(scope.isCurrent(operation), true, "the local component scope intentionally remains stale in this race");
    } finally {
      useStudio.setState({ job: originalJob });
    }
  });

  it("drops a deferred PDF failure after a Project A to B switch without writing B's error state", async () => {
    const scope = harness.createAlterationIssueDownloadScope(projectA.id);
    const operation = scope.capture();
    let activeProjectId = projectA.id;
    let rejectPdf!: (reason: Error) => void;
    let errors = 0;

    const pending = harness.exportAlterationIssuePdfInScope(
      scope, operation, () => true, () => activeProjectId, projectA, "issue-a", "A",
      () => new Promise<Uint8Array>((_resolve, reject) => { rejectPdf = reject; }),
      () => "blob:unexpected", () => assert.fail("a stale PDF must not click"), () => undefined,
      () => { errors += 1; }, () => undefined,
    );

    await nextTurn();
    activeProjectId = "synthetic-project-b";
    scope.sync(activeProjectId);
    rejectPdf(Error("synthetic Project A failure"));

    assert.equal(await pending, false);
    assert.equal(errors, 0);
  });

  it("downloads a same-project issued PDF and revokes its object URL", async () => {
    const scope = harness.createAlterationIssueDownloadScope(projectA.id);
    const operation = scope.capture();
    let objectUrls = 0;
    let clicked: { url: string; filename: string } | null = null;
    const revoked: string[] = [];

    const result = await harness.exportAlterationIssuePdfInScope(
      scope, operation, () => true, () => projectA.id, projectA, "issue-a", "A",
      async () => new Uint8Array([1, 2, 3]),
      () => { objectUrls += 1; return "blob:synthetic-a"; },
      (url, filename) => { clicked = { url, filename }; },
      url => { revoked.push(url); },
      () => assert.fail("a successful same-project PDF must not report an error"),
      callback => callback(),
    );

    assert.equal(result, true);
    assert.equal(objectUrls, 1);
    assert.deepEqual(clicked, { url: "blob:synthetic-a", filename: "alteration-issue-rev-A-synthetic-project-a.pdf" });
    assert.deepEqual(revoked, ["blob:synthetic-a"]);
  });

  it("keeps mounted/project guards at the PDF status boundary in the component", () => {
    assert.match(componentSource, /await exportAlterationIssuePdfInScope\(/);
    assert.match(componentSource, /if \(current\(\)\) setDownloadingId\(null\);/);
    assert.match(componentSource, /mounted\.current = false;\s*scope\.cancel\(\);/);
    assert.match(componentSource, /\(\) => useStudio\.getState\(\)\.job\.id/);
  });
});
