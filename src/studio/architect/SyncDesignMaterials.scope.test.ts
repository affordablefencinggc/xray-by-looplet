import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const componentPath = join(here, "SyncDesignMaterials.tsx");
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
const dir = mkdtempSync(join(cacheRoot, "sync-design-materials-scope-test-"));

let declaration: ts.FunctionDeclaration | undefined;
function inspect(node: ts.Node) {
  if (ts.isFunctionDeclaration(node) && node.name?.text === "designMaterialSyncScopeMatches")
    declaration = node;
  ts.forEachChild(node, inspect);
}
inspect(sourceFile);
if (!declaration) throw Error("SyncDesignMaterials.tsx has no designMaterialSyncScopeMatches guard.");

const emitted = ts.transpileModule(
  `${declaration.getText(sourceFile)}\nexport { designMaterialSyncScopeMatches };`,
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
).outputText;
writeFileSync(join(dir, "SyncDesignMaterials.scope.js"), emitted);

type Scope = {
  projectId: string;
  designRevision: number;
  documentId?: string;
  sourceSha256?: string;
};
type State = {
  job: { id: string; activeDocumentId: string | null };
  activePlanProjectId: string | null;
  activePlanBinary: { documentId: string; sha256: string } | null;
};
type Design = { id: string; revision: number };
type Harness = {
  designMaterialSyncScopeMatches(state: State, design: Design, scope: Scope): boolean;
};

const require = createRequire(import.meta.url);
let harness: Harness;
const sharedDocumentId = "synthetic-authored-material-snapshot";
const sharedSourceSha256 = "d".repeat(64);
const scope: Scope = {
  projectId: "synthetic-project-a",
  designRevision: 9,
  documentId: sharedDocumentId,
  sourceSha256: sharedSourceSha256,
};
const design = (): Design => ({ id: "synthetic-project-a", revision: 9 });
const projectA = (): State => ({
  job: { id: "synthetic-project-a", activeDocumentId: sharedDocumentId },
  activePlanProjectId: "synthetic-project-a",
  activePlanBinary: { documentId: sharedDocumentId, sha256: sharedSourceSha256 },
});
const copiedProjectB = (): State => ({
  job: { id: "synthetic-project-b", activeDocumentId: sharedDocumentId },
  activePlanProjectId: "synthetic-project-b",
  activePlanBinary: { documentId: sharedDocumentId, sha256: sharedSourceSha256 },
});

before(() => {
  harness = require(join(dir, "SyncDesignMaterials.scope.js")) as Harness;
});
after(() => rmSync(dir, { recursive: true, force: true }));

describe("Design material sync source scope", () => {
  it("requires the same project, design revision and generated source before persistence", () => {
    assert.equal(harness.designMaterialSyncScopeMatches(projectA(), design(), scope), true);
    assert.equal(
      harness.designMaterialSyncScopeMatches(projectA(), { ...design(), revision: 10 }, scope),
      false,
    );
    assert.equal(
      harness.designMaterialSyncScopeMatches(
        { ...projectA(), activePlanBinary: { documentId: "other", sha256: sharedSourceSha256 } },
        design(),
        scope,
      ),
      false,
    );
  });

  it("rejects a copied Project B even when it retains the same generated document ID and SHA-256", () => {
    assert.equal(
      harness.designMaterialSyncScopeMatches(copiedProjectB(), design(), scope),
      false,
    );
  });

  it("keeps the project/revision check before the source PDF is created", () => {
    const beforeSource: Scope = { projectId: "synthetic-project-a", designRevision: 9 };
    assert.equal(harness.designMaterialSyncScopeMatches(projectA(), design(), beforeSource), true);
    assert.equal(
      harness.designMaterialSyncScopeMatches(copiedProjectB(), design(), beforeSource),
      false,
    );
  });

  it("places source-aware checks directly before both source and material writes", () => {
    const importWrite = componentSource.indexOf("await useStudio.getState().importPlan(imported)");
    const materialWrite = componentSource.indexOf("const saved = await saveMaterialDatabase(session, next);");
    assert.ok(importWrite > 0, "the authored source write must remain explicit");
    assert.ok(materialWrite > importWrite, "material rows must only save after the source snapshot");
    const importGuard = componentSource.lastIndexOf("designMaterialSyncScopeMatches", importWrite);
    const materialGuard = componentSource.lastIndexOf("designMaterialSyncScopeMatches", materialWrite);
    assert.ok(importGuard > importWrite - 350, "the current project/revision must be rechecked before importing");
    assert.ok(materialGuard > materialWrite - 450, "the complete generated-source scope must be rechecked before saving rows");
  });
});
