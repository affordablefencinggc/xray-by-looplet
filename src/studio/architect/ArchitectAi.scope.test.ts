import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const componentPath = join(here, "ArchitectAi.tsx");
const source = readFileSync(componentPath, "utf8");
const sourceFile = ts.createSourceFile(componentPath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const declarations = new Map<string, ts.FunctionDeclaration>();

function inspect(node: ts.Node) {
  if (
    ts.isFunctionDeclaration(node) && node.name && [
      "architectAiScopedStateForProject",
      "architectAiOperationIsCurrent",
      "architectAiProposalCanApply",
    ].includes(node.name.text)
  )
    declarations.set(node.name.text, node);
  ts.forEachChild(node, inspect);
}
inspect(sourceFile);

const required = [
  "architectAiScopedStateForProject",
  "architectAiOperationIsCurrent",
  "architectAiProposalCanApply",
];
for (const name of required)
  if (!declarations.has(name)) throw Error(`ArchitectAi.tsx has no ${name} scope guard.`);

const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const compiledDir = mkdtempSync(join(cacheRoot, "architect-ai-scope-test-"));
const compiledPath = join(compiledDir, "scope.cjs");
writeFileSync(
  compiledPath,
  ts.transpileModule(
    `${required.map((name) => declarations.get(name)!.getText(sourceFile)).join("\n")}
module.exports = { architectAiScopedStateForProject, architectAiOperationIsCurrent, architectAiProposalCanApply };`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  ).outputText,
);

type Scope = { projectId: string; generation: number };
type Proposal = { projectId: string; request: { projectId: string }; label: string };
type Harness = {
  architectAiScopedStateForProject<T extends { projectId: string }>(value: T | null, projectId: string): T | null;
  architectAiOperationIsCurrent(operation: Scope, projectId: string, generation: number): boolean;
  architectAiProposalCanApply<T extends Proposal>(proposal: T | null, projectId: string): proposal is T;
};

const require = createRequire(import.meta.url);
let harness: Harness;
before(() => { harness = require(compiledPath) as Harness; });
after(() => rmSync(compiledDir, { recursive: true, force: true }));

const projectA = "synthetic-architect-project-a";
const projectB = "synthetic-architect-project-b";

test("Architect AI hides Project A proposal, error and busy state as soon as Project B renders", () => {
  const proposalA: Proposal = { projectId: projectA, request: { projectId: projectA }, label: "Project A layout" };
  const errorA = { projectId: projectA, value: "Project A request failed" };
  const busyA: Scope = { projectId: projectA, generation: 4 };

  assert.equal(harness.architectAiScopedStateForProject(proposalA, projectA)?.label, "Project A layout");
  assert.equal(harness.architectAiScopedStateForProject(errorA, projectA)?.value, "Project A request failed");
  assert.equal(harness.architectAiScopedStateForProject(busyA, projectA)?.generation, 4);

  assert.equal(harness.architectAiScopedStateForProject(proposalA, projectB), null);
  assert.equal(harness.architectAiScopedStateForProject(errorA, projectB), null);
  assert.equal(harness.architectAiScopedStateForProject(busyA, projectB), null);
});

test("a deferred Project A response is rejected after either a project switch or a newer request", () => {
  const operationA: Scope = { projectId: projectA, generation: 8 };
  assert.equal(harness.architectAiOperationIsCurrent(operationA, projectA, 8), true);
  assert.equal(harness.architectAiOperationIsCurrent(operationA, projectB, 8), false);
  assert.equal(harness.architectAiOperationIsCurrent(operationA, projectA, 9), false);
});

test("apply refuses a proposal that does not belong to the currently rendered project", () => {
  const proposalA: Proposal = { projectId: projectA, request: { projectId: projectA }, label: "Project A layout" };
  const malformed: Proposal = { projectId: projectA, request: { projectId: projectB }, label: "Mismatched response" };
  assert.equal(harness.architectAiProposalCanApply(proposalA, projectA), true);
  assert.equal(harness.architectAiProposalCanApply(proposalA, projectB), false);
  assert.equal(harness.architectAiProposalCanApply(malformed, projectA), false);
});

test("the component clears scoped state and checks scope at every async and apply boundary", () => {
  assert.match(source, /setProposal\(null\);\s*setError\(null\);\s*setActiveRun\(null\);/);
  assert.match(source, /if \(latest\.current\.id !== p\.id\) return;/);
  assert.match(source, /const activeProposal = architectAiScopedStateForProject\(proposal, p\.id\);/);
  assert.match(source, /const activeError = architectAiScopedStateForProject\(error, p\.id\);/);
  assert.match(source, /const activeOperation = architectAiScopedStateForProject\(activeRun, p\.id\);/);
  const firstAsyncGuard = source.indexOf("if (!architectAiOperationIsCurrent(operation, latest.current.id, operationGeneration.current)) return;");
  const proposalWrite = source.indexOf("setProposal({");
  assert.ok(firstAsyncGuard >= 0 && firstAsyncGuard < proposalWrite, "scope must be checked before a late response writes a proposal");
  assert.match(source, /architectAiProposalCanApply\(activeProposal, latest\.current\.id\)/);
});
