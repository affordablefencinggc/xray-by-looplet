import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

// Compile only the real pure source-ownership guards. This keeps the test
// independent of React and the studio store while proving the functions used
// by the hook fail closed on a copied-project transition.
const here = dirname(fileURLToPath(import.meta.url));
const sourcePath = join(here, "useCadView.ts");
const source = readFileSync(sourcePath, "utf8");
const ast = ts.createSourceFile(sourcePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
const declarations = new Map<string, ts.FunctionDeclaration>();

function collect(node: ts.Node): void {
  if (
    ts.isFunctionDeclaration(node) &&
    node.name &&
    ["nonEmpty", "sourceHash", "cadViewSourceScope", "cadViewSourceScopeMatches"].includes(node.name.text)
  ) declarations.set(node.name.text, node);
  ts.forEachChild(node, collect);
}
collect(ast);

const required = ["nonEmpty", "sourceHash", "cadViewSourceScope", "cadViewSourceScopeMatches"];
for (const name of required) if (!declarations.has(name)) throw Error(`useCadView.ts has no ${name} ownership guard.`);

const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const compiledDir = mkdtempSync(join(cacheRoot, "cad-view-source-scope-test-"));
const emitted = ts.transpileModule(
  `${required.map((name) => declarations.get(name)!.getText(ast)).join("\n")}
   export { cadViewSourceScope, cadViewSourceScopeMatches };`,
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
).outputText;
writeFileSync(join(compiledDir, "scope.cjs"), emitted);

type State = {
  job: {
    id: string;
    activeDocumentId: string | null;
    documents: Array<{ id: string; sha256?: string | null; kind?: string }>;
  };
  activePlanProjectId: string | null;
  activePlanBinary: { documentId: string; sha256: string; kind?: string } | null;
};
type Scope = { projectId: string; documentId: string; sourceSha256: string };
type Harness = {
  cadViewSourceScope: (state: State, binary?: State["activePlanBinary"]) => Scope | null;
  cadViewSourceScopeMatches: (state: State, expected: Scope) => boolean;
};

const require = createRequire(import.meta.url);
let harness: Harness;
before(() => { harness = require(join(compiledDir, "scope.cjs")) as Harness; });
after(() => rmSync(compiledDir, { recursive: true, force: true }));

const documentId = "synthetic-shared-document";
const sourceSha256 = "a".repeat(64);
const binary = { documentId, sha256: sourceSha256, kind: "dxf" };
const projectA = (): State => ({
  job: {
    id: "synthetic-project-a",
    activeDocumentId: documentId,
    documents: [{ id: documentId, sha256: sourceSha256, kind: "dxf" }],
  },
  activePlanProjectId: "synthetic-project-a",
  activePlanBinary: binary,
});
const projectB = (owner = "synthetic-project-b"): State => ({
  job: {
    id: "synthetic-project-b",
    activeDocumentId: documentId,
    documents: [{ id: documentId, sha256: sourceSha256, kind: "dxf" }],
  },
  activePlanProjectId: owner,
  activePlanBinary: binary,
});

test("CAD view guard rejects Project A-owned bytes while copied Project B becomes active", () => {
  const scopeA = harness.cadViewSourceScope(projectA());
  assert.deepEqual(scopeA, { projectId: "synthetic-project-a", documentId, sourceSha256 });
  const transition = projectB("synthetic-project-a");
  assert.equal(harness.cadViewSourceScope(transition), null);
  assert.equal(harness.cadViewSourceScopeMatches(transition, scopeA!), false);
});

test("CAD view guard needs project, active document, document revision and loaded bytes to agree", () => {
  const a = projectA();
  const scopeA = harness.cadViewSourceScope(a)!;
  assert.equal(harness.cadViewSourceScopeMatches(a, scopeA), true);
  assert.equal(harness.cadViewSourceScopeMatches(projectB(), scopeA), false);
  assert.equal(
    harness.cadViewSourceScope({ ...a, job: { ...a.job, activeDocumentId: "other-document" } }),
    null,
  );
  assert.equal(
    harness.cadViewSourceScope({ ...a, activePlanBinary: { ...binary, sha256: "b".repeat(64) } }),
    null,
  );
});

test("the hook uses the project-scoped CAD cache and rechecks both settled paths", () => {
  assert.match(
    source,
    /cacheScope:\s*\{\s*projectId: sourceScope\.projectId, documentId: sourceScope\.documentId\s*\}/,
  );
  const settledScopeChecks = source.match(/cadViewSourceScopeMatches\(useStudio\.getState\(\), sourceScope\)/g) ?? [];
  assert.equal(settledScopeChecks.length, 2, "both success and error results must be rejected after a project switch");
});
