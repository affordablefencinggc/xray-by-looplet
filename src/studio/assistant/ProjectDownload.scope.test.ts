import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const assistantFilesPath = join(here, "AssistantFiles.tsx");
const workPacketPath = join(here, "WorkPacketPanel.tsx");
const assistantFilesSource = readFileSync(assistantFilesPath, "utf8");
const workPacketSource = readFileSync(workPacketPath, "utf8");

function exportedFunctionText(path: string, name: string): string {
  const source = readFileSync(path, "utf8");
  const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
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
const compiledDir = mkdtempSync(join(cacheRoot, "project-download-scope-test-"));
const compiledPath = join(compiledDir, "scope.cjs");
writeFileSync(
  compiledPath,
  ts.transpileModule(
    [
      exportedFunctionText(assistantFilesPath, "createAssistantFileOperationScope"),
      exportedFunctionText(assistantFilesPath, "downloadAssistantFileInScope"),
      exportedFunctionText(workPacketPath, "createWorkPacketOperationScope"),
      exportedFunctionText(workPacketPath, "exportWorkPacketInScope"),
      "exports.createAssistantFileOperationScope = createAssistantFileOperationScope;",
      "exports.downloadAssistantFileInScope = downloadAssistantFileInScope;",
      "exports.createWorkPacketOperationScope = createWorkPacketOperationScope;",
      "exports.exportWorkPacketInScope = exportWorkPacketInScope;",
    ].join("\n"),
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  ).outputText,
);

type Operation = { projectId: string; generation: number };
type Scope = {
  sync(projectId: string): void;
  cancel(): void;
  capture(): Operation;
  isCurrent(operation: Operation): boolean;
};
type Harness = {
  createAssistantFileOperationScope(projectId: string, readCurrentProjectId?: () => string): Scope;
  downloadAssistantFileInScope(
    scope: Scope,
    file: { id: string; name: string; projectId: string },
    readFile: (projectId: string, fileId: string) => Promise<{ blob: Blob }>,
    createObjectUrl: (blob: Blob) => string,
    clickDownload: (url: string, filename: string) => void,
    revokeObjectUrl: (url: string) => void,
    reportError: (error: unknown) => void,
  ): Promise<boolean>;
  createWorkPacketOperationScope(projectId: string, readCurrentProjectId?: () => string): Scope;
  exportWorkPacketInScope(
    scope: Scope,
    packet: { id: string; projectId: string; [key: string]: unknown },
    readEvents: (packetId: string) => Promise<unknown>,
    createObjectUrl: (blob: Blob) => string,
    clickDownload: (url: string, filename: string) => void,
    revokeObjectUrl: (url: string) => void,
    reportError: (error: unknown) => void,
  ): Promise<boolean>;
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

const require = createRequire(import.meta.url);
let harness: Harness;
before(() => { harness = require(compiledPath) as Harness; });
after(() => rmSync(compiledDir, { recursive: true, force: true }));

test("a delayed Project A attachment cannot create a URL, click a download, or report into Project B", async () => {
  let currentProject = "synthetic-project-a";
  const scope = harness.createAssistantFileOperationScope("synthetic-project-a", () => currentProject);
  const original = deferred<{ blob: Blob }>();
  let urls = 0, clicks = 0, errors = 0;
  const pending = harness.downloadAssistantFileInScope(
    scope,
    { id: "synthetic-file-a", name: "synthetic-a.pdf", projectId: "synthetic-project-a" },
    async (projectId, fileId) => {
      assert.equal(projectId, "synthetic-project-a");
      assert.equal(fileId, "synthetic-file-a");
      return original.promise;
    },
    () => { urls++; return "blob:synthetic-a"; },
    () => { clicks++; },
    () => {},
    () => { errors++; },
  );

  currentProject = "synthetic-project-b";
  original.resolve({ blob: new Blob(["synthetic attachment A"]) });

  assert.equal(await pending, false);
  assert.equal(urls, 0, "the outgoing project must never create an object URL");
  assert.equal(clicks, 0, "the outgoing project must never click a download anchor");
  assert.equal(errors, 0, "a stale completion must not write an error/status into Project B");
});

test("an A → B → A handoff still rejects the first attachment operation generation", async () => {
  const scope = harness.createAssistantFileOperationScope("synthetic-project-a");
  const original = deferred<{ blob: Blob }>();
  let urls = 0, clicks = 0;
  const pending = harness.downloadAssistantFileInScope(
    scope,
    { id: "synthetic-file-a", name: "synthetic-a.pdf", projectId: "synthetic-project-a" },
    async () => original.promise,
    () => { urls++; return "blob:synthetic-a"; },
    () => { clicks++; },
    () => {},
    () => { throw Error("an outgoing operation must not report an error"); },
  );
  scope.sync("synthetic-project-b");
  scope.sync("synthetic-project-a");
  original.resolve({ blob: new Blob(["synthetic attachment A"]) });
  assert.equal(await pending, false);
  assert.equal(urls, 0, "matching the old project ID again cannot revive a stale operation");
  assert.equal(clicks, 0);
});

test("an attachment download remains available while Project A stays current", async () => {
  const scope = harness.createAssistantFileOperationScope("synthetic-project-a");
  let urls = 0, clicks = 0, errors = 0, filename = "";
  const completed = await harness.downloadAssistantFileInScope(
    scope,
    { id: "synthetic-file-a", name: "synthetic-a.pdf", projectId: "synthetic-project-a" },
    async () => ({ blob: new Blob(["synthetic attachment A"]) }),
    () => { urls++; return "blob:synthetic-a"; },
    (_url, name) => { clicks++; filename = name; },
    () => {},
    () => { errors++; },
  );
  assert.equal(completed, true);
  assert.equal(urls, 1);
  assert.equal(clicks, 1);
  assert.equal(filename, "synthetic-a.pdf");
  assert.equal(errors, 0);
});

test("a delayed Project A work-packet export cannot download or report into Project B", async () => {
  let currentProject = "synthetic-project-a";
  const scope = harness.createWorkPacketOperationScope("synthetic-project-a", () => currentProject);
  const events = deferred<unknown>();
  let urls = 0, clicks = 0, errors = 0;
  const pending = harness.exportWorkPacketInScope(
    scope,
    { id: "synthetic-packet-a", projectId: "synthetic-project-a", objective: "Synthetic task" },
    async packetId => {
      assert.equal(packetId, "synthetic-packet-a");
      return events.promise;
    },
    () => { urls++; return "blob:synthetic-packet"; },
    () => { clicks++; },
    () => {},
    () => { errors++; },
  );

  currentProject = "synthetic-project-b";
  events.resolve([{ type: "synthetic-event" }]);

  assert.equal(await pending, false);
  assert.equal(urls, 0, "the outgoing packet must never create an object URL");
  assert.equal(clicks, 0, "the outgoing packet must never click a download anchor");
  assert.equal(errors, 0, "the outgoing packet must never write an error/status into Project B");
});

test("a work-packet export remains available while Project A stays current", async () => {
  const scope = harness.createWorkPacketOperationScope("synthetic-project-a");
  let urls = 0, clicks = 0, errors = 0, filename = "";
  const completed = await harness.exportWorkPacketInScope(
    scope,
    { id: "synthetic-packet-a", projectId: "synthetic-project-a", objective: "Synthetic task" },
    async () => [{ type: "synthetic-event" }],
    () => { urls++; return "blob:synthetic-packet"; },
    (_url, name) => { clicks++; filename = name; },
    () => {},
    () => { errors++; },
  );
  assert.equal(completed, true);
  assert.equal(urls, 1);
  assert.equal(clicks, 1);
  assert.equal(filename, "work-packet-synthetic-packet-a.json");
  assert.equal(errors, 0);
});

test("a rejected outgoing read cannot write an attachment or work-packet error into the new project", async () => {
  const fileScope = harness.createAssistantFileOperationScope("synthetic-project-a");
  const packetScope = harness.createWorkPacketOperationScope("synthetic-project-a");
  const fileRead = deferred<{ blob: Blob }>();
  const eventRead = deferred<unknown>();
  let errors = 0;
  const staleFile = harness.downloadAssistantFileInScope(
    fileScope,
    { id: "synthetic-file-a", name: "synthetic-a.pdf", projectId: "synthetic-project-a" },
    async () => fileRead.promise,
    () => "blob:unexpected",
    () => { throw Error("unexpected stale attachment download"); },
    () => {},
    () => { errors++; },
  );
  const stalePacket = harness.exportWorkPacketInScope(
    packetScope,
    { id: "synthetic-packet-a", projectId: "synthetic-project-a" },
    async () => eventRead.promise,
    () => "blob:unexpected",
    () => { throw Error("unexpected stale packet download"); },
    () => {},
    () => { errors++; },
  );
  fileScope.sync("synthetic-project-b");
  packetScope.sync("synthetic-project-b");
  fileRead.reject(Error("Synthetic attachment read failed"));
  eventRead.reject(Error("Synthetic event read failed"));
  assert.equal(await staleFile, false);
  assert.equal(await stalePacket, false);
  assert.equal(errors, 0);
});

test("the rendered panels use the guarded helpers and retain project-scoped visible state", () => {
  assert.match(assistantFilesSource, /void downloadAssistantFileInScope\(scope, file, getAssistantFile, URL\.createObjectURL/);
  assert.match(assistantFilesSource, /const visibleFiles = files\.filter\(file => file\.projectId === projectId\);/);
  assert.match(assistantFilesSource, /const visibleError = error\?\.projectId === projectId \? error\.message : '';/);
  assert.match(workPacketSource, /await exportWorkPacketInScope\(scope, packet, readWorkEvents, URL\.createObjectURL/);
  assert.match(workPacketSource, /const visibleError = error\?\.projectId === projectId \? error\.message : '';/);
});
