import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const studioPath = join(here, "Studio.tsx");
const studioSource = readFileSync(studioPath, "utf8");
const sourceFile = ts.createSourceFile(studioPath, studioSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const dir = mkdtempSync(join(cacheRoot, "active-plan-identity-test-"));

let identityFunction: ts.FunctionDeclaration | undefined;
function inspect(node: ts.Node) {
  if (ts.isFunctionDeclaration(node) && node.name?.text === "hasVerifiedActivePlanIdentity") identityFunction = node;
  ts.forEachChild(node, inspect);
}
inspect(sourceFile);
if (!identityFunction) throw new Error("Studio.tsx has no active-plan identity guard.");
const emitted = ts.transpileModule(`export ${identityFunction.getText(sourceFile)}`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
writeFileSync(join(dir, "activePlanIdentity.js"), emitted);

const require = createRequire(import.meta.url);
let hasVerifiedActivePlanIdentity: (state: unknown) => boolean;

before(() => {
  hasVerifiedActivePlanIdentity = require(join(dir, "activePlanIdentity.js")).hasVerifiedActivePlanIdentity;
});
after(() => rmSync(dir, { recursive: true, force: true }));

function state(overrides: Record<string, unknown> = {}) {
  const document = { id: "synthetic-document", source: "web", sha256: "a".repeat(64) };
  return {
    persistenceHydrated: true,
    job: { id: "synthetic-project", activeDocumentId: document.id, documents: [document] },
    activePlanProjectId: "synthetic-project",
    activePlanBinary: { documentId: document.id, sha256: document.sha256 },
    assetReadiness: { document: { state: "ready" } },
    ...overrides,
  };
}

describe("Studio construction quantity identity guard", () => {
  it("requires the hydrated active project, document, and exact ready source hash", () => {
    assert.equal(hasVerifiedActivePlanIdentity(state()), true);
    assert.equal(hasVerifiedActivePlanIdentity(state({ activePlanProjectId: "other-project" })), false);
    assert.equal(hasVerifiedActivePlanIdentity(state({ activePlanBinary: { documentId: "other-document", sha256: "a".repeat(64) } })), false);
    assert.equal(hasVerifiedActivePlanIdentity(state({ activePlanBinary: { documentId: "synthetic-document", sha256: "b".repeat(64) } })), false);
    assert.equal(hasVerifiedActivePlanIdentity(state({ persistenceHydrated: false })), false);
    assert.equal(hasVerifiedActivePlanIdentity(state({ assetReadiness: { document: { state: "loading" } } })), false);
    assert.equal(hasVerifiedActivePlanIdentity(state({ job: { id: "synthetic-project", activeDocumentId: "synthetic-document", documents: [{ id: "synthetic-document", source: "sample", sha256: "a".repeat(64) }] } })), false);
  });

  it("gates both construction quantity views with the identity check", () => {
    const calls: ts.CallExpression[] = [];
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "constructionRunQuantity") calls.push(node);
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
    assert.equal(calls.length, 2);
    for (const call of calls) assert.equal(call.arguments[2]?.getText(sourceFile), "hasVerifiedActivePlanIdentity(s)");
  });
});
