import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const componentPath = join(here, "ProjectPortableArchive.tsx");
const componentSource = readFileSync(componentPath, "utf8");
const sourceFile = ts.createSourceFile(componentPath, componentSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const dir = mkdtempSync(join(cacheRoot, "portable-archive-scope-test-"));

const declarations = new Map<string, ts.FunctionDeclaration>();
function inspect(node: ts.Node) {
  if (
    ts.isFunctionDeclaration(node) && node.name && [
      "createPortableArchiveOperationScope",
      "portableArchiveOperationIsCurrent",
      "releasePortableArchiveBusyInScope",
      "exportPortableArchiveInScope",
    ].includes(node.name.text)
  ) declarations.set(node.name.text, node);
  ts.forEachChild(node, inspect);
}
inspect(sourceFile);

const required = [
  "createPortableArchiveOperationScope",
  "portableArchiveOperationIsCurrent",
  "releasePortableArchiveBusyInScope",
  "exportPortableArchiveInScope",
];
for (const name of required)
  if (!declarations.has(name)) throw Error(`ProjectPortableArchive.tsx has no ${name} scope guard.`);

const declarationText = (name: string) => declarations.get(name)!.getText(sourceFile);
const emitted = ts.transpileModule(
  `
  ${declarationText("createPortableArchiveOperationScope")}
  ${declarationText("portableArchiveOperationIsCurrent")}
  ${declarationText("releasePortableArchiveBusyInScope")}
  ${declarationText("exportPortableArchiveInScope")}
  module.exports = {
    createPortableArchiveOperationScope,
    portableArchiveOperationIsCurrent,
    releasePortableArchiveBusyInScope,
    exportPortableArchiveInScope,
  };
`,
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
).outputText;
writeFileSync(join(dir, "ProjectPortableArchive.scope.js"), emitted);

type Operation = { projectId: string; generation: number };
type Scope = {
  sync(projectId: string): void;
  cancel(): void;
  capture(): Operation;
  isCurrent(operation: Operation): boolean;
};
type ProjectState = { job: { id: string } };
type Backup = { job: { id: string; name: string; revision: number } };
type Harness = {
  createPortableArchiveOperationScope(projectId: string): Scope;
  portableArchiveOperationIsCurrent(scope: Scope, operation: Operation, state: ProjectState): boolean;
  releasePortableArchiveBusyInScope(
    scope: Scope,
    operation: Operation,
    currentState: () => ProjectState,
    onBusyChange: (value: boolean) => void,
  ): boolean;
  exportPortableArchiveInScope(
    scope: Scope,
    operation: Operation,
    currentState: () => ProjectState,
    captureBackup: () => Promise<Backup>,
    buildArchive: (backup: Backup) => Promise<{ bytes: Uint8Array }>,
    createObjectUrl: (blob: Blob) => string,
    clickDownload: (url: string, filename: string) => void,
    revokeObjectUrl: (url: string) => void,
    reportNotice: (message: string) => void,
    scheduleRevoke: (callback: () => void) => void,
    stopped?: () => boolean,
    onStep?: (step: "collecting" | "packing") => void,
  ): Promise<boolean>;
};

const require = createRequire(import.meta.url);
let harness: Harness;
before(() => { harness = require(join(dir, "ProjectPortableArchive.scope.js")) as Harness; });
after(() => rmSync(dir, { recursive: true, force: true }));

const nextTurn = () => new Promise<void>(resolve => queueMicrotask(resolve));
const backupA: Backup = { job: { id: "synthetic-project-a", name: "Synthetic Project A", revision: 7 } };

describe("Portable archive project scope", () => {
  it("does not let a stale Project A completion release Project B's busy lease", () => {
    const scope = harness.createPortableArchiveOperationScope(backupA.job.id);
    const operation = scope.capture();
    let state: ProjectState = { job: { id: "synthetic-project-b" } };
    const transitions: boolean[] = [];

    assert.equal(
      harness.releasePortableArchiveBusyInScope(scope, operation, () => state, value => { transitions.push(value); }),
      false,
    );
    assert.equal(transitions.length, 0);

    state = { job: { id: backupA.job.id } };
    assert.equal(
      harness.releasePortableArchiveBusyInScope(scope, operation, () => state, value => { transitions.push(value); }),
      true,
    );
    assert.deepEqual(transitions, [false]);
  });

  it("drops a deferred Project A capture before object URL, click or notice when Project B opens", async () => {
    const scope = harness.createPortableArchiveOperationScope(backupA.job.id);
    const operation = scope.capture();
    let state: ProjectState = { job: { id: backupA.job.id } };
    let releaseCapture!: (backup: Backup) => void;
    let builds = 0;
    let urls = 0;
    let clicks = 0;
    let notices = 0;

    const pending = harness.exportPortableArchiveInScope(
      scope, operation, () => state,
      () => new Promise<Backup>(resolve => { releaseCapture = resolve; }),
      async () => { builds += 1; return { bytes: new Uint8Array([1]) }; },
      () => { urls += 1; return "blob:unexpected"; },
      () => { clicks += 1; },
      () => undefined,
      () => { notices += 1; },
      () => undefined,
    );

    await nextTurn();
    state = { job: { id: "synthetic-project-b" } };
    scope.sync(state.job.id);
    releaseCapture(backupA);

    assert.equal(await pending, false);
    assert.equal(builds, 0, "a Project A backup must not be zipped for Project B");
    assert.equal(urls, 0, "a Project A archive must not create a URL in Project B");
    assert.equal(clicks, 0, "a Project A archive must not trigger a download in Project B");
    assert.equal(notices, 0, "a Project A archive must not write Project B's confirmation state");
  });

  it("drops a deferred Project A ZIP build before object URL, click or notice when Project B opens", async () => {
    const scope = harness.createPortableArchiveOperationScope(backupA.job.id);
    const operation = scope.capture();
    let state: ProjectState = { job: { id: backupA.job.id } };
    let signalBuildStarted!: () => void;
    const buildStarted = new Promise<void>(resolve => { signalBuildStarted = resolve; });
    let releaseBuild!: (archive: { bytes: Uint8Array }) => void;
    let urls = 0;
    let clicks = 0;
    let notices = 0;

    const pending = harness.exportPortableArchiveInScope(
      scope, operation, () => state,
      async () => backupA,
      () => {
        signalBuildStarted();
        return new Promise<{ bytes: Uint8Array }>(resolve => { releaseBuild = resolve; });
      },
      () => { urls += 1; return "blob:unexpected"; },
      () => { clicks += 1; },
      () => undefined,
      () => { notices += 1; },
      () => undefined,
    );

    await buildStarted;
    state = { job: { id: "synthetic-project-b" } };
    scope.sync(state.job.id);
    releaseBuild({ bytes: new Uint8Array([1, 2, 3]) });

    assert.equal(await pending, false);
    assert.equal(urls, 0);
    assert.equal(clicks, 0);
    assert.equal(notices, 0);
  });

  it("revokes a URL and refuses its click if the project changes at the object URL boundary", async () => {
    const scope = harness.createPortableArchiveOperationScope(backupA.job.id);
    const operation = scope.capture();
    let state: ProjectState = { job: { id: backupA.job.id } };
    let clicks = 0;
    const revoked: string[] = [];

    const result = await harness.exportPortableArchiveInScope(
      scope, operation, () => state,
      async () => backupA,
      async () => ({ bytes: new Uint8Array([4, 5, 6]) }),
      () => {
        state = { job: { id: "synthetic-project-b" } };
        scope.sync(state.job.id);
        return "blob:synthetic-a";
      },
      () => { clicks += 1; },
      url => { revoked.push(url); },
      () => assert.fail("a changed project must not receive an archive notice"),
      () => undefined,
    );

    assert.equal(result, false);
    assert.equal(clicks, 0);
    assert.deepEqual(revoked, ["blob:synthetic-a"]);
  });

  it("downloads a same-project archive and reports its confirmation", async () => {
    const scope = harness.createPortableArchiveOperationScope(backupA.job.id);
    const operation = scope.capture();
    let clicked: { url: string; filename: string } | null = null;
    const revoked: string[] = [];
    const notices: string[] = [];

    const result = await harness.exportPortableArchiveInScope(
      scope, operation, () => ({ job: { id: backupA.job.id } }),
      async () => backupA,
      async () => ({ bytes: new Uint8Array([7, 8, 9]) }),
      () => "blob:synthetic-a",
      (url, filename) => { clicked = { url, filename }; },
      url => { revoked.push(url); },
      message => { notices.push(message); },
      callback => callback(),
    );

    assert.equal(result, true);
    assert.deepEqual(clicked, { url: "blob:synthetic-a", filename: "Synthetic Project A.xray" });
    assert.deepEqual(revoked, ["blob:synthetic-a"]);
    assert.equal(notices.length, 1);
    assert.match(notices[0], /Synthetic Project A/);
  });

  it("keeps the component's visible archive state bound to the current project", () => {
    assert.match(componentSource, /const projectId = useStudio\(state => state\.job\.id\);/);
    assert.match(componentSource, /const current = \(\) => portableArchiveOperationIsCurrent\(scope, operation, useStudio\.getState\(\)\);/);
    assert.match(componentSource, /const visiblePreview = preview\?\.projectId === projectId \? preview : null;/);
    assert.match(componentSource, /if \(!current\(\)\) return;\s*setPreview\(\{ projectId: operation\.projectId, \.\.\.parsed \}\);/);
    assert.match(componentSource, /await withProjectActivity\(async \(\) => \{/);
    assert.match(componentSource, /releasePortableArchiveBusyInScope\(scope, operation, useStudio\.getState, onBusyChange\);/);
  });

  // U-08 remainder (2026-10-29): with a 45 MB drawing the archive export took 2.9 s and offered no stop.
  it("names each step, and a stop during packing downloads nothing and says nothing was downloaded", async () => {
    const scope = harness.createPortableArchiveOperationScope(backupA.job.id);
    const operation = scope.capture();
    const steps: string[] = [];
    let stop = false, urls = 0, clicks = 0, notices = 0;
    const result = await harness.exportPortableArchiveInScope(
      scope, operation, () => ({ job: { id: backupA.job.id } }),
      async () => backupA,
      async () => { stop = true; return { bytes: new Uint8Array([1]) }; },
      () => { urls += 1; return "blob:unexpected"; },
      () => { clicks += 1; },
      () => undefined,
      () => { notices += 1; },
      () => undefined,
      () => stop,
      step => { steps.push(step); },
    );
    assert.equal(result, false);
    assert.deepEqual(steps, ["collecting", "packing"]);
    assert.equal(urls + clicks + notices, 0, "a stopped export creates no file, no download and no success notice");
  });

  it("a stop during collecting never starts packing", async () => {
    const scope = harness.createPortableArchiveOperationScope(backupA.job.id);
    const operation = scope.capture();
    let stop = false, builds = 0;
    const result = await harness.exportPortableArchiveInScope(
      scope, operation, () => ({ job: { id: backupA.job.id } }),
      async () => { stop = true; return backupA; },
      async () => { builds += 1; return { bytes: new Uint8Array([1]) }; },
      () => "blob:unexpected", () => undefined, () => undefined, () => undefined, () => undefined,
      () => stop,
    );
    assert.equal(result, false);
    assert.equal(builds, 0);
  });

  it("a Stop click queued while collecting held the page still counts before packing starts", async () => {
    const scope = harness.createPortableArchiveOperationScope(backupA.job.id);
    const operation = scope.capture();
    let stop = false, builds = 0;
    const result = await harness.exportPortableArchiveInScope(
      scope, operation, () => ({ job: { id: backupA.job.id } }),
      // The click arrives as a queued task: it runs only once the export gives the queue a turn.
      async () => { setTimeout(() => { stop = true; }, 0); return backupA; },
      async () => { builds += 1; return { bytes: new Uint8Array([1]) }; },
      () => "blob:unexpected", () => undefined, () => undefined, () => undefined, () => undefined,
      () => stop,
    );
    assert.equal(result, false);
    assert.equal(builds, 0, "the queued stop is seen before packing");
  });

  it("the panel shows the step and a Stop export button while exporting, and says when a stop downloaded nothing", () => {
    assert.match(componentSource, /aria-label="Stop archive export"/);
    assert.match(componentSource, /collecting saved records and original drawings/);
    assert.match(componentSource, /packing and checking the files/);
    assert.match(componentSource, /Archive export stopped\. No file was downloaded\./);
    assert.match(componentSource, /\(\) => stopRequested\.current === operation/);
  });
});
