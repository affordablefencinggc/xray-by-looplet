import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { inspectPlanBytes } from "../documents.ts";
import { MAX_PLAN_BYTES, type PlanContentStore, type ProjectStoredPlanContent } from "../documentContract.ts";
import { emptyProject, validateProject, type ArchitectExternalReference } from "./model.ts";
import {
  assertArchitectExternalReferencesReady,
  checkArchitectExternalReferences,
  createArchitectExternalReferenceVerifier,
  linkArchitectExternalReference,
  relinkArchitectExternalReference,
} from "./externalReferences.ts";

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

test("I-10 external reference revisions persist in the architectural project", () => {
  const model = readFileSync(join(here, "model.ts"), "utf8");
  assert.match(model, /externalReferences:/);
  assert.match(model, /externalReferences:\s*\[\]/);
});

test("I-10 exposes link, relink and reload actions in CAD exchange", () => {
  assert.match(source, /<ArchitectExternalReferences\b/);
  const panel = readFileSync(join(here, "ArchitectExternalReferences.tsx"), "utf8");
  assert.match(panel, /linkArchitectExternalReference/);
  assert.match(panel, /relinkArchitectExternalReference/);
  assert.match(panel, /Remove reference/);
});

test("I-10 checks referenced source bytes before drawing and issue PDF exports", () => {
  const sheets = readFileSync(join(here, "ArchitectSheets.tsx"), "utf8");
  assert.match(sheets, /assertArchitectExternalReferencesReady/);
  assert.match(sheets, /await assertArchitectExternalReferencesReady\(projectSnapshot\)/);
});

function externalReference(id: string, overrides: Partial<ArchitectExternalReference> = {}): ArchitectExternalReference {
  return {
    id,
    revision: {
      id: `document-${id}`,
      name: `${id}.dxf`,
      kind: "dxf",
      importedAt: "2026-10-31T00:00:00.000Z",
      pageCount: 1,
      sha256: "a".repeat(64),
      source: "web",
    },
    sizeBytes: 12,
    linkedAt: "2026-10-31T00:00:00.000Z",
    ...overrides,
  };
}

test("I-10 architectural records retain exact external revision identity and accept legacy designs", () => {
  const legacy = emptyProject("external-ref-legacy");
  delete (legacy as Partial<typeof legacy>).externalReferences;
  assert.equal(validateProject(legacy).externalReferences, undefined);

  const project = emptyProject("external-ref-model");
  project.externalReferences = [externalReference("ref-1")];
  assert.equal(validateProject(project).externalReferences?.[0].revision.sha256, "a".repeat(64));
  assert.throws(() => validateProject({ ...project, externalReferences: [externalReference("bad", { revision: { ...externalReference("bad").revision, sha256: "short" } })] }));
  assert.throws(() => validateProject({ ...project, externalReferences: [externalReference("dup"), externalReference("dup")] }), /Duplicate external reference identity/);
});

test("I-10 preflight blocks missing, stale and unreadable sources but allows a current source", async () => {
  const project = emptyProject("external-ref-preflight");
  project.externalReferences = ["present", "missing", "stale", "unreadable"].map((id) => externalReference(id));
  const report = await checkArchitectExternalReferences(project, async (_projectId, reference) =>
    reference.id as "present" | "missing" | "stale" | "unreadable");
  assert.deepEqual(report.unavailable.map((item) => [item.name, item.status]), [
    ["missing.dxf", "missing"], ["stale.dxf", "stale"], ["unreadable.dxf", "unreadable"],
  ]);
  await assert.rejects(assertArchitectExternalReferencesReady(project, async (_projectId, reference) =>
    reference.id as "present" | "missing" | "stale" | "unreadable"), /Cannot export or issue/);
  const currentOnly = { ...project, externalReferences: [externalReference("present")] };
  assert.equal((await assertArchitectExternalReferencesReady(currentOnly, async () => "present")).unavailable.length, 0);
});

test("I-10 verifies the stored bytes, not only their saved hash field", async () => {
  const bytes = new TextEncoder().encode("0\nSECTION\n0\nENDSEC\n0\nEOF\n");
  const imported = await inspectPlanBytes({ name: "site.dxf", bytes, source: "web" }, "2026-10-31T00:00:00.000Z");
  const content: ProjectStoredPlanContent = {
    projectId: "external-ref-bytes",
    documentId: imported.binary.documentId,
    name: imported.binary.name,
    kind: imported.binary.kind,
    mimeType: imported.binary.mimeType,
    sizeBytes: imported.binary.sizeBytes,
    sha256: imported.binary.sha256,
    bytes: imported.binary.bytes.buffer.slice(0) as ArrayBuffer,
  };
  let row: ProjectStoredPlanContent | null = content;
  let unreadable = false;
  const store = {
    async getReadOnly() {
      if (unreadable) throw Error("test storage failure");
      return row ? { ...row, bytes: row.bytes.slice(0) } : null;
    },
  } as unknown as PlanContentStore;
  const reference: ArchitectExternalReference = {
    id: "site-reference",
    revision: {
      id: imported.revision.id,
      name: imported.revision.name,
      kind: "dxf",
      importedAt: imported.revision.importedAt,
      pageCount: imported.revision.pageCount!,
      sha256: imported.revision.sha256!,
      source: "web",
    },
    sizeBytes: imported.binary.sizeBytes,
    linkedAt: "2026-10-31T00:00:00.000Z",
  };
  const verify = createArchitectExternalReferenceVerifier(store);
  assert.equal(await verify("external-ref-bytes", reference), "present");
  row = null;
  assert.equal(await verify("external-ref-bytes", reference), "missing");
  row = { ...content, bytes: content.bytes.slice(0) };
  new Uint8Array(row.bytes)[0] = 1;
  assert.equal(await verify("external-ref-bytes", reference), "stale");
  unreadable = true;
  assert.equal(await verify("external-ref-bytes", reference), "unreadable");
});

test("I-10 links original bytes, verifies an exact re-link and reloads changed content as a new revision", async () => {
  const rows = new Map<string, ProjectStoredPlanContent>();
  const key = (projectId: string, documentId: string) => `${projectId}:${documentId}`;
  const memoryStore = {
    async get(projectId: string, revision: { id: string; name: string; kind: string; sha256: string | null }) {
      const row = rows.get(key(projectId, revision.id));
      return row && row.name === revision.name && row.kind === revision.kind && row.sha256 === revision.sha256
        ? { ...row, bytes: row.bytes.slice(0) }
        : null;
    },
    async getReadOnly(projectId: string, revision: { id: string; name: string; kind: string; sha256: string | null }) {
      const row = rows.get(key(projectId, revision.id));
      return row && row.name === revision.name && row.kind === revision.kind && row.sha256 === revision.sha256
        ? { ...row, bytes: row.bytes.slice(0) }
        : null;
    },
    async put(projectId: string, content: Omit<ProjectStoredPlanContent, "projectId">, beforeWrite?: () => void) {
      beforeWrite?.();
      const id = key(projectId, content.documentId);
      const previous = rows.get(id);
      if (previous) {
        const same = previous.name === content.name && previous.kind === content.kind && previous.sha256 === content.sha256 &&
          Buffer.compare(Buffer.from(previous.bytes), Buffer.from(content.bytes)) === 0;
        if (same) return;
        throw Error("A different plan source already uses this document ID in this project. The saved source was preserved.");
      }
      rows.set(id, { ...content, projectId, bytes: content.bytes.slice(0) });
    },
    async remove(projectId: string, documentId: string) { rows.delete(key(projectId, documentId)); },
  } as unknown as PlanContentStore;
  const file = (name: string, text: string) => {
    const bytes = new TextEncoder().encode(text);
    return { name, size: bytes.byteLength, async arrayBuffer() { return bytes.buffer.slice(0) as ArrayBuffer; } };
  };
  const original = "0\nSECTION\n0\nENDSEC\n0\nEOF\n";
  const projectId = "external-ref-ops";
  const linked = await linkArchitectExternalReference(projectId, file("site.dxf", original), memoryStore, undefined, "2026-10-31T00:00:00.000Z");
  assert.equal(linked.revision.name, "site.dxf");
  assert.equal(await createArchitectExternalReferenceVerifier(memoryStore)(projectId, linked), "present");

  const corruptedRow = rows.get(key(projectId, linked.revision.id))!;
  new Uint8Array(corruptedRow.bytes)[0] ^= 1;
  const verify = createArchitectExternalReferenceVerifier(memoryStore);
  assert.equal(await verify(projectId, linked), "stale");
  const repaired = await relinkArchitectExternalReference(projectId, linked, file("site.dxf", original), memoryStore, undefined, async () => true, "2026-10-31T00:01:00.000Z");
  assert.equal(repaired.outcome, "repaired");
  assert.notEqual(repaired.reference.revision.id, linked.revision.id);
  assert.equal(repaired.reference.revision.sha256, linked.revision.sha256);
  assert.equal(rows.size, 2, "the conflicting source record is preserved beside the verified repair");
  assert.equal(await verify(projectId, linked), "stale", "the conflicting source bytes remain unchanged");
  assert.equal(await verify(projectId, repaired.reference), "present");

  const verified = await relinkArchitectExternalReference(projectId, repaired.reference, file("site.dxf", original), memoryStore, undefined, async () => true, "2026-10-31T00:01:30.000Z");
  assert.equal(verified.outcome, "verified");
  assert.equal(verified.reference.revision.id, repaired.reference.revision.id);

  const changed = "0\nSECTION\n999\nnew source revision\n0\nENDSEC\n0\nEOF\n";
  const rejected = await relinkArchitectExternalReference(projectId, repaired.reference, file("site.dxf", changed), memoryStore, undefined, async () => false, "2026-10-31T00:02:00.000Z");
  assert.equal(rejected.outcome, "cancelled");
  assert.equal(rejected.reference.revision.sha256, repaired.reference.revision.sha256);
  assert.equal(rows.size, 2, "declining reload leaves existing source records as-is");

  const reloaded = await relinkArchitectExternalReference(projectId, repaired.reference, file("site.dxf", changed), memoryStore, undefined, async () => true, "2026-10-31T00:03:00.000Z");
  assert.equal(reloaded.outcome, "reloaded");
  assert.notEqual(reloaded.reference.revision.id, repaired.reference.revision.id);
  assert.notEqual(reloaded.reference.revision.sha256, repaired.reference.revision.sha256);
  assert.equal(rows.size, 3, "earlier revisions remain stored after reload");
  assert.equal(await createArchitectExternalReferenceVerifier(memoryStore)(projectId, reloaded.reference), "present");
});

test("I-10 refuses a hostile linked file before it can create a stored original", async () => {
  let writes = 0;
  const store = {
    async put() { writes += 1; },
  } as unknown as PlanContentStore;
  const bytes = new TextEncoder().encode("not a DXF source");
  await assert.rejects(
    linkArchitectExternalReference("external-ref-hostile", {
      name: "not-really-a-dxf.dxf",
      size: bytes.byteLength,
      async arrayBuffer() { return bytes.buffer.slice(0) as ArrayBuffer; },
    }, store),
    /contains|unrecognised|not supported/i,
  );
  assert.equal(writes, 0);
  let readOversized = false;
  await assert.rejects(
    linkArchitectExternalReference("external-ref-hostile", {
      name: "oversized.dxf",
      size: MAX_PLAN_BYTES + 1,
      async arrayBuffer() { readOversized = true; return new ArrayBuffer(1); },
    }, store),
    /no larger than 500 MB/i,
  );
  assert.equal(readOversized, false, "oversized external sources are refused before reading bytes");
  assert.equal(writes, 0);
});
