import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const componentPath = join(here, "CanvasContextMenu.tsx");
const componentSource = readFileSync(componentPath, "utf8");
const sourceFile = ts.createSourceFile(componentPath, componentSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const dir = mkdtempSync(join(cacheRoot, "canvas-context-menu-scope-test-"));

const declarations = new Map<string, ts.FunctionDeclaration>();
function inspect(node: ts.Node) {
  if (ts.isFunctionDeclaration(node) && node.name && [
    "activeCanvasDraftsmanScope",
    "sameCanvasDraftsmanScope",
    "mountedBuilding",
  ].includes(node.name.text)) declarations.set(node.name.text, node);
  ts.forEachChild(node, inspect);
}
inspect(sourceFile);

const required = ["activeCanvasDraftsmanScope", "sameCanvasDraftsmanScope", "mountedBuilding"];
for (const name of required) {
  if (!declarations.has(name)) throw Error(`CanvasContextMenu.tsx has no ${name} guard.`);
}

const declarationText = (name: string) => declarations.get(name)!.getText(sourceFile).replace(/^export\s+/, "");
const emitted = ts.transpileModule(`
  const { hasDraftsmanController, requestDraftsmanTool, BUILDING_CATALOG, useStudio } = globalThis.__canvasContextMenuScopeDeps;
  ${declarationText("activeCanvasDraftsmanScope")}
  ${declarationText("sameCanvasDraftsmanScope")}
  ${declarationText("mountedBuilding")}
  export { activeCanvasDraftsmanScope, sameCanvasDraftsmanScope, mountedBuilding };
`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
writeFileSync(join(dir, "CanvasContextMenu.scope.js"), emitted);

type Scope = { projectId: string; documentId: string | null; sourceSha256: string | null };
type State = {
  job: { id: string; activeDocumentId: string | null; documents: Array<{ id: string; sha256: string }> };
  activePlanProjectId: string | null;
  activePlanBinary: { documentId: string; sha256: string } | null;
};
type ScopeHarness = {
  activeCanvasDraftsmanScope(state: State): Scope;
  sameCanvasDraftsmanScope(left: Scope, right: Scope): boolean;
  mountedBuilding(): Promise<{ id: string; title: string } | null>;
};

const require = createRequire(import.meta.url);
let harness: ScopeHarness;
let state: State;
let controllerScope: Scope;
let controllerChecks: Array<Scope | null>;
let statusCalls: Scope[];
let getStatus: () => Promise<unknown>;

const sharedDocumentId = "synthetic-copied-drawing";
const sharedSourceSha256 = "a".repeat(64);
const projectA = (): State => ({
  job: {
    id: "synthetic-project-a",
    activeDocumentId: sharedDocumentId,
    documents: [{ id: sharedDocumentId, sha256: sharedSourceSha256 }],
  },
  activePlanProjectId: "synthetic-project-a",
  activePlanBinary: { documentId: sharedDocumentId, sha256: sharedSourceSha256 },
});
const projectB = (): State => ({
  job: {
    id: "synthetic-project-b",
    activeDocumentId: sharedDocumentId,
    documents: [{ id: sharedDocumentId, sha256: sharedSourceSha256 }],
  },
  activePlanProjectId: "synthetic-project-b",
  activePlanBinary: { documentId: sharedDocumentId, sha256: sharedSourceSha256 },
});
const sameScope = (left: Scope, right: Scope) => left.projectId === right.projectId &&
  left.documentId === right.documentId && left.sourceSha256 === right.sourceSha256;

before(() => {
  (globalThis as typeof globalThis & { __canvasContextMenuScopeDeps: unknown }).__canvasContextMenuScopeDeps = {
    hasDraftsmanController: (expected?: Scope) => {
      controllerChecks.push(expected ?? null);
      return expected ? sameScope(expected, controllerScope) : true;
    },
    requestDraftsmanTool: (_action: string, _input: unknown, expected?: Scope) => {
      if (!expected) throw Error("Canvas menu made an unscoped Magic Pencil request.");
      statusCalls.push(expected);
      return getStatus();
    },
    BUILDING_CATALOG: [{
      id: "synthetic-model-a",
      title: "Synthetic Project A model",
      sha256: sharedSourceSha256,
    }],
    useStudio: { getState: () => state },
  };
  harness = require(join(dir, "CanvasContextMenu.scope.js")) as ScopeHarness;
});

after(() => {
  delete (globalThis as typeof globalThis & { __canvasContextMenuScopeDeps?: unknown }).__canvasContextMenuScopeDeps;
  rmSync(dir, { recursive: true, force: true });
});

function reset() {
  state = projectA();
  controllerScope = harness.activeCanvasDraftsmanScope(state);
  controllerChecks = [];
  statusCalls = [];
  getStatus = async () => ({ model: { id: "synthetic-model-a" } });
}

describe("Canvas context menu Magic Pencil scope", () => {
  it("includes project ID even when copied projects share the same drawing ID and SHA-256", () => {
    const scopeA = harness.activeCanvasDraftsmanScope(projectA());
    const scopeB = harness.activeCanvasDraftsmanScope(projectB());
    assert.equal(scopeA.documentId, scopeB.documentId);
    assert.equal(scopeA.sourceSha256, scopeB.sourceSha256);
    assert.notEqual(scopeA.projectId, scopeB.projectId);
    assert.equal(harness.sameCanvasDraftsmanScope(scopeA, scopeB), false);
  });

  it("fails closed when the active project record no longer confirms the loaded source hash", () => {
    const stale = projectA();
    stale.job.documents = [{ id: sharedDocumentId, sha256: "b".repeat(64) }];
    const scope = harness.activeCanvasDraftsmanScope(stale);
    assert.equal(scope.projectId, "synthetic-project-a");
    assert.equal(scope.documentId, sharedDocumentId);
    assert.equal(scope.sourceSha256, null);
  });

  it("does not query or use Project A's controller while Project B owns the copied drawing", async () => {
    reset();
    state = projectB();

    const building = await harness.mountedBuilding();

    assert.equal(building, null);
    assert.deepEqual(statusCalls, [], "Project B must not query Project A's Magic Pencil controller");
    assert.deepEqual(controllerChecks, [harness.activeCanvasDraftsmanScope(projectB()), null]);
  });

  it("drops a status response when the project changes while the scoped query is pending", async () => {
    reset();
    let release!: (value: unknown) => void;
    getStatus = () => new Promise(resolve => { release = resolve; });

    const pending = harness.mountedBuilding();
    await new Promise<void>(resolve => queueMicrotask(resolve));
    state = projectB();
    release({ model: { id: "synthetic-model-a" } });

    assert.equal(await pending, null);
    assert.deepEqual(statusCalls, [harness.activeCanvasDraftsmanScope(projectA())]);
  });
});
