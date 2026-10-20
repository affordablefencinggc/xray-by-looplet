import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

// Compile just the ownership helpers from the real component. This keeps the
// race tests independent of media devices while proving the component's guards
// reject a delayed Project A voice operation after Project B becomes current.
const here = dirname(fileURLToPath(import.meta.url));
const sourcePath = join(here, "LiveAssistantVoice.tsx");
const source = readFileSync(sourcePath, "utf8");
const ast = ts.createSourceFile(sourcePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const declarations = new Map<string, ts.FunctionDeclaration>();

function collect(node: ts.Node): void {
  if (
    ts.isFunctionDeclaration(node) &&
    node.name &&
    ["voiceProjectScopeMatches", "voiceOperationScopeMatches"].includes(node.name.text)
  ) declarations.set(node.name.text, node);
  ts.forEachChild(node, collect);
}
collect(ast);

const required = ["voiceProjectScopeMatches", "voiceOperationScopeMatches"];
for (const name of required)
  if (!declarations.has(name)) throw Error(`LiveAssistantVoice.tsx has no ${name} project guard.`);

const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const compiledDir = mkdtempSync(join(cacheRoot, "live-assistant-voice-scope-test-"));
const emitted = ts.transpileModule(
  `${required.map((name) => declarations.get(name)!.getText(ast).replace(/^export\s+/, "")).join("\n")}
   export { voiceProjectScopeMatches, voiceOperationScopeMatches };`,
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
).outputText;
writeFileSync(join(compiledDir, "scope.cjs"), emitted);

type VoiceState = { job: { id: string } };
type Harness = {
  voiceProjectScopeMatches: (state: VoiceState, projectId: string | null | undefined) => boolean;
  voiceOperationScopeMatches: (
    state: VoiceState,
    projectId: string | null | undefined,
    operationGeneration: number,
    currentGeneration: number,
  ) => boolean;
};

const require = createRequire(import.meta.url);
let harness: Harness;
before(() => { harness = require(join(compiledDir, "scope.cjs")) as Harness; });
after(() => rmSync(compiledDir, { recursive: true, force: true }));

const projectA = (): VoiceState => ({ job: { id: "synthetic-project-a" } });
const projectB = (): VoiceState => ({ job: { id: "synthetic-project-b" } });

test("voice scope rejects Project A after a copied-source project switch to Project B", () => {
  // These states deliberately do not carry a document ID or SHA. Voice is
  // project UI, so only the project identity can keep A speech out of B.
  assert.equal(harness.voiceProjectScopeMatches(projectA(), "synthetic-project-a"), true);
  assert.equal(harness.voiceProjectScopeMatches(projectB(), "synthetic-project-a"), false);
  assert.equal(harness.voiceProjectScopeMatches(projectB(), ""), false);
});

test("a settled Project A voice request cannot update Project B, even before a new request starts", () => {
  const requestGeneration = 12;
  assert.equal(
    harness.voiceOperationScopeMatches(projectB(), "synthetic-project-a", requestGeneration, requestGeneration),
    false,
    "a project change alone blocks stale transcript, status and playback work",
  );
  assert.equal(
    harness.voiceOperationScopeMatches(projectA(), "synthetic-project-a", requestGeneration, requestGeneration + 1),
    false,
    "a cancelled operation stays blocked in its original project too",
  );
  assert.equal(harness.voiceOperationScopeMatches(projectA(), "synthetic-project-a", requestGeneration, requestGeneration), true);
});

test("the component captures project identity and checks it at asynchronous speech boundaries", () => {
  const captures = source.match(/const projectId = useStudio\.getState\(\)\.job\.id;/g) ?? [];
  assert.ok(captures.length >= 2, "record and read-aloud must each capture their initiating project");
  assert.match(
    source,
    /const result = await requestVoice\(\{ action: "speak", text: reply\.slice\(0, 3000\) \}, abort\.signal\);\s*if \(!operationIsCurrent\(id, projectId\)\) return;/,
    "a delayed voice response must be scoped before audio is decoded or played",
  );
  assert.match(
    source,
    /player\.onended = \(\) => \{ if \(operationIsCurrent\(id, projectId\)\) cancel\(projectId\); \};/,
    "completion must not reset voice status in another project",
  );
  assert.match(
    source,
    /player\.onerror = \(\) => \{\s*if \(!operationIsCurrent\(id, projectId\)\) return;/,
    "audio errors must not write into another project",
  );
});

test("a React project switch cancels active playback and resets only the new project’s controls", () => {
  assert.match(
    source,
    /if \(previousJobId\.current === jobId\) return;\s*previousJobId\.current = jobId;\s*generation\.current\+\+;\s*cleanup\.current\(\);\s*cleanup\.current = \(\) => \{\};\s*setState\("idle"\);/,
    "a project switch must abort playback before the new project becomes idle",
  );
});
