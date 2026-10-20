import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { assistantReviewForProject, type AssistantReviewRequest } from "./liveAssistantState.ts";

const here = dirname(fileURLToPath(import.meta.url));
const sourcePath = join(here, "SourceComponents.tsx");
const source = readFileSync(sourcePath, "utf8");
const studio = readFileSync(join(here, "Studio.tsx"), "utf8");
const sourceFile = ts.createSourceFile(sourcePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const declarations = new Map<string, ts.FunctionDeclaration>();

function inspect(node: ts.Node) {
  if (
    ts.isFunctionDeclaration(node) &&
    node.name &&
    ["sourceComponentsScopeForState", "sourceComponentsScopeIsCurrent"].includes(node.name.text)
  ) {
    declarations.set(node.name.text, node);
  }
  ts.forEachChild(node, inspect);
}
inspect(sourceFile);

for (const name of ["sourceComponentsScopeForState", "sourceComponentsScopeIsCurrent"]) {
  if (!declarations.has(name)) throw Error(`SourceComponents.tsx has no ${name} guard.`);
}

const declarationText = (name: string) => declarations.get(name)!.getText(sourceFile).replace(/^export\s+/, "");
const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const compiledDir = mkdtempSync(join(cacheRoot, "source-components-scope-test-"));
const compiledPath = join(compiledDir, "SourceComponents.scope.cjs");
writeFileSync(
  compiledPath,
  ts.transpileModule(
    `
      ${declarationText("sourceComponentsScopeForState")}
      ${declarationText("sourceComponentsScopeIsCurrent")}
      exports.sourceComponentsScopeForState = sourceComponentsScopeForState;
      exports.sourceComponentsScopeIsCurrent = sourceComponentsScopeIsCurrent;
    `,
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  ).outputText,
);

type Scope = {
  projectId: string;
  documentId: string;
  sourceSha256: string;
  key: string;
};
type State = {
  job: { id: string };
  activePlanProjectId: string | null;
  activePlanBinary: { documentId: string; sha256: string } | null;
};
type Harness = {
  sourceComponentsScopeForState(state: State): Scope | null;
  sourceComponentsScopeIsCurrent(scope: Scope | null | undefined, state: State): boolean;
};
const harness = createRequire(import.meta.url)(compiledPath) as Harness;

after(() => rmSync(compiledDir, { recursive: true, force: true }));

const sharedDocumentId = "synthetic-copied-drawing";
const sharedSourceSha256 = "a".repeat(64);
const projectA = (): State => ({
  job: { id: "synthetic-project-a" },
  activePlanProjectId: "synthetic-project-a",
  activePlanBinary: { documentId: sharedDocumentId, sha256: sharedSourceSha256 },
});
const projectB = (): State => ({
  job: { id: "synthetic-project-b" },
  activePlanProjectId: "synthetic-project-b",
  activePlanBinary: { documentId: sharedDocumentId, sha256: sharedSourceSha256 },
});

describe("Source components project scope", () => {
  it("refuses outgoing bytes and a stale fetch result when a copied drawing switches projects", () => {
    const scopeA = harness.sourceComponentsScopeForState(projectA());
    const transitioningToB: State = {
      ...projectB(),
      activePlanProjectId: "synthetic-project-a",
    };
    const scopeB = harness.sourceComponentsScopeForState(projectB());

    assert.ok(scopeA);
    assert.equal(harness.sourceComponentsScopeForState(transitioningToB), null);
    assert.ok(scopeB);
    assert.equal(scopeA.documentId, scopeB.documentId);
    assert.equal(scopeA.sourceSha256, scopeB.sourceSha256);
    assert.notEqual(scopeA.projectId, scopeB.projectId);
    assert.equal(harness.sourceComponentsScopeIsCurrent(scopeA, projectB()), false);
    assert.equal(harness.sourceComponentsScopeIsCurrent(scopeB, projectB()), true);
    assert.match(
      source,
      /const binary = sourceScope \? activePlanBinary : null/,
      "the provider must never derive a catalog fetch from an outgoing binary",
    );
    assert.match(
      source,
      /const model = loaded\?\.scope\.key === sourceScopeKey \? loaded\.model : null/,
      "the rendered components list must hide an outgoing project's loaded model immediately",
    );
    assert.match(
      source,
      /sourceComponentsScopeIsCurrent\(requestedScope, useStudio\.getState\(\)\)/,
      "the provider must discard a fetch that completed after the project changed",
    );
  });

  it("uses the pending review only for the project that created it before opening materials", () => {
    const review: AssistantReviewRequest = {
      id: "synthetic-review-a",
      projectId: "synthetic-project-a",
      documentId: sharedDocumentId,
      sha256: sharedSourceSha256,
      page: 1,
      focus: "Synthetic review scope check",
    };
    assert.equal(assistantReviewForProject(review, "synthetic-project-b"), null);
    assert.equal(assistantReviewForProject(review, "synthetic-project-a"), review);
    assert.match(
      studio,
      /assistantReviewForProject\(state\.review,\s*projectId\)/,
      "ComponentsPane must not read the tab-wide review directly",
    );
  });
});
