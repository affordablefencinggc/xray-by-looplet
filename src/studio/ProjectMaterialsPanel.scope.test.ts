import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const componentPath = join(here, "ProjectMaterialsPanel.tsx");
const componentSource = readFileSync(componentPath, "utf8");
const sourceFile = ts.createSourceFile(
  componentPath,
  componentSource,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const dir = mkdtempSync(join(cacheRoot, "project-materials-panel-scope-test-"));

const declarations = new Map<string, ts.FunctionDeclaration>();
function inspect(node: ts.Node) {
  if (
    ts.isFunctionDeclaration(node) &&
    node.name &&
    [
      "projectMaterialsSourceScope",
      "projectMaterialsSourceScopeMatches",
      "persistProjectMaterialsWriteInScope",
      "persistProjectMaterialsScanInScope",
    ].includes(node.name.text)
  )
    declarations.set(node.name.text, node);
  ts.forEachChild(node, inspect);
}
inspect(sourceFile);

const required = [
  "projectMaterialsSourceScope",
  "projectMaterialsSourceScopeMatches",
  "persistProjectMaterialsWriteInScope",
  "persistProjectMaterialsScanInScope",
];
for (const name of required)
  if (!declarations.has(name)) throw Error(`ProjectMaterialsPanel.tsx has no ${name} guard.`);

const declarationText = (name: string) => declarations.get(name)!.getText(sourceFile);
const emitted = ts.transpileModule(
  `
  ${declarationText("projectMaterialsSourceScope")}
  ${declarationText("projectMaterialsSourceScopeMatches")}
  ${declarationText("persistProjectMaterialsWriteInScope")}
  ${declarationText("persistProjectMaterialsScanInScope")}
  export {
    projectMaterialsSourceScope,
    projectMaterialsSourceScopeMatches,
    persistProjectMaterialsWriteInScope,
    persistProjectMaterialsScanInScope,
  };
`,
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
).outputText;
writeFileSync(join(dir, "ProjectMaterialsPanel.scope.js"), emitted);

type Scope = { projectId: string; documentId: string; sourceSha256: string };
type State = {
  job: {
    id: string;
    activeDocumentId: string | null;
    documents: Array<{ id: string; sha256?: string | null }>;
  };
  activePlanProjectId: string | null;
  activePlanBinary: { documentId: string; sha256: string } | null;
};
type Harness = {
  projectMaterialsSourceScope(state: State, projectId?: string): Scope | null;
  projectMaterialsSourceScopeMatches(state: State, expected: Scope): boolean;
  persistProjectMaterialsWriteInScope<T>(
    scope: Scope,
    getCurrentState: () => State,
    persist: () => Promise<T>,
  ): Promise<T | null>;
  persistProjectMaterialsScanInScope<T>(
    scope: Scope,
    getCurrentState: () => State,
    scan: () => Promise<unknown>,
    persist: (next: unknown) => Promise<T>,
  ): Promise<T | null>;
};

const require = createRequire(import.meta.url);
let harness: Harness;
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
const projectB = (owner = "synthetic-project-b"): State => ({
  job: {
    id: "synthetic-project-b",
    activeDocumentId: sharedDocumentId,
    documents: [{ id: sharedDocumentId, sha256: sharedSourceSha256 }],
  },
  activePlanProjectId: owner,
  activePlanBinary: { documentId: sharedDocumentId, sha256: sharedSourceSha256 },
});

before(() => {
  harness = require(join(dir, "ProjectMaterialsPanel.scope.js")) as Harness;
});
after(() => rmSync(dir, { recursive: true, force: true }));

describe("Project material scan source scope", () => {
  it("rejects Project A-owned bytes while Project B is active, even when document ID and SHA-256 match", () => {
    const outgoingABytes = projectB("synthetic-project-a");

    assert.equal(
      harness.projectMaterialsSourceScope(outgoingABytes, "synthetic-project-b"),
      null,
    );
  });

  it("does not start or persist a scan for Project B when its copied drawing is still owned by Project A", async () => {
    const transition = projectB("synthetic-project-a");
    const scope = harness.projectMaterialsSourceScope(transition, "synthetic-project-b");
    let scans = 0;
    let saves = 0;

    const result = scope
      ? await harness.persistProjectMaterialsScanInScope(
          scope,
          () => transition,
          async () => {
            scans += 1;
            return { findings: "synthetic" };
          },
          async () => {
            saves += 1;
            return { projectId: "synthetic-project-b" };
          },
        )
      : null;

    assert.equal(result, null);
    assert.equal(scans, 0);
    assert.equal(saves, 0);
    assert.match(
      componentSource,
      /sourceScope = projectMaterialsSourceScope\(s, projectId\)/,
      "the rendered panel must derive the loaded source from the project-scoped guard",
    );
    assert.match(
      componentSource,
      /if \(!binary \|\| !source \|\| !sourceScope \|\| disabled\) return;/,
      "the rendered panel must refuse a scan without a matching source owner",
    );
  });

  it("drops a completed Project A scan before persistence when the active project changes to copied Project B", async () => {
    let state = projectA();
    const scope = harness.projectMaterialsSourceScope(state, "synthetic-project-a");
    assert.ok(scope);
    let releaseScan!: (value: unknown) => void;
    let saves = 0;
    const pending = harness.persistProjectMaterialsScanInScope(
      scope,
      () => state,
      () =>
        new Promise<unknown>((resolve) => {
          releaseScan = resolve;
        }),
      async () => {
        saves += 1;
        return { projectId: "synthetic-project-a" };
      },
    );

    await new Promise<void>((resolve) => queueMicrotask(resolve));
    state = projectB();
    releaseScan({ findings: "from-project-a" });

    assert.equal(await pending, null);
    assert.equal(saves, 0, "Project B must never persist Project A scan findings");
  });

  it("rechecks the complete copied-source scope immediately at the material write boundary", async () => {
    const scope = harness.projectMaterialsSourceScope(projectA(), "synthetic-project-a");
    assert.ok(scope);
    let reads = 0;
    let saves = 0;
    const result = await harness.persistProjectMaterialsScanInScope(
      scope,
      () => {
        reads += 1;
        // The first two reads cover scan start and scan completion. Simulate the
        // project switch that lands immediately before the database write starts.
        return reads < 3 ? projectA() : projectB();
      },
      async () => ({ findings: "synthetic" }),
      async () => {
        saves += 1;
        return { projectId: "synthetic-project-a" };
      },
    );

    assert.equal(result, null);
    assert.equal(saves, 0, "a switch at the write boundary must prevent the write request");
    assert.equal(reads, 3, "the scan path must recheck again immediately before persistence");
  });

  it("checks the owner, active job, document and source SHA after persistence resolves", async () => {
    let state = projectA();
    const scope = harness.projectMaterialsSourceScope(state, "synthetic-project-a");
    assert.ok(scope);
    let persistedFor: string | null = null;

    const result = await harness.persistProjectMaterialsScanInScope(
      scope,
      () => state,
      async () => ({ findings: "synthetic" }),
      async () => {
        persistedFor = state.job.id;
        state = projectB();
        return { projectId: "synthetic-project-a" };
      },
    );

    assert.equal(persistedFor, "synthetic-project-a");
    assert.equal(result, null, "a stale completion must not update Project B's panel");
    assert.equal(harness.projectMaterialsSourceScopeMatches(state, scope), false);
  });

  it("requires exact project, document and SHA identity for every scan scope recheck", () => {
    const scope = harness.projectMaterialsSourceScope(projectA(), "synthetic-project-a");
    assert.ok(scope);
    assert.equal(harness.projectMaterialsSourceScopeMatches(projectA(), scope), true);
    assert.equal(harness.projectMaterialsSourceScopeMatches(projectB(), scope), false);
    assert.equal(
      harness.projectMaterialsSourceScopeMatches(
        { ...projectA(), activePlanBinary: { documentId: "other-document", sha256: sharedSourceSha256 } },
        scope,
      ),
      false,
    );
    assert.equal(
      harness.projectMaterialsSourceScopeMatches(
        { ...projectA(), activePlanBinary: { documentId: sharedDocumentId, sha256: "b".repeat(64) } },
        scope,
      ),
      false,
    );
  });
});
