import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const assistantPath = join(here, "LiveAssistant.tsx");
const assistantSource = readFileSync(assistantPath, "utf8");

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

type AssetSession = {
  projectId: string;
  pendingFiles: Array<{ id: string; projectId: string; name: string }>;
  attachments: Array<{ id: string; name: string; data: string }>;
  references: Array<{ id: string; name: string; data: string }>;
};

type AssetHarness = {
  emptyAssistantAttachmentSession(projectId: string): AssetSession;
  assistantAttachmentSessionForProject(session: AssetSession, projectId: string): AssetSession;
};

const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const compiledDir = mkdtempSync(join(cacheRoot, "live-assistant-assets-scope-test-"));
const compiledPath = join(compiledDir, "scope.cjs");
writeFileSync(
  compiledPath,
  ts.transpileModule(
    [
      exportedFunctionText(assistantPath, "emptyAssistantAttachmentSession"),
      exportedFunctionText(assistantPath, "assistantAttachmentSessionForProject"),
      "exports.emptyAssistantAttachmentSession = emptyAssistantAttachmentSession;",
      "exports.assistantAttachmentSessionForProject = assistantAttachmentSessionForProject;",
    ].join("\n"),
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  ).outputText,
);

const require = createRequire(import.meta.url);
let harness: AssetHarness;
before(() => { harness = require(compiledPath) as AssetHarness; });
after(() => rmSync(compiledDir, { recursive: true, force: true }));

test("Project B synchronously hides every Project A pending file, attachment, and reference", () => {
  const projectA = "synthetic-project-a";
  const projectB = "synthetic-project-b";
  const sessionA: AssetSession = {
    projectId: projectA,
    pendingFiles: [{ id: "file-a", projectId: projectA, name: "private-a.pdf" }],
    attachments: [{ id: "attachment-a", name: "private-a.png", data: "a-data" }],
    references: [{ id: "reference-a", name: "private-a-material.jpg", data: "a-reference" }],
  };

  assert.equal(harness.assistantAttachmentSessionForProject(sessionA, projectA), sessionA);
  assert.deepEqual(harness.assistantAttachmentSessionForProject(sessionA, projectB), {
    projectId: projectB,
    pendingFiles: [],
    attachments: [],
    references: [],
  });

  const firstProjectBView = harness.assistantAttachmentSessionForProject(sessionA, projectB);
  firstProjectBView.attachments.push({ id: "b-only", name: "b.png", data: "b-data" });
  assert.deepEqual(
    harness.assistantAttachmentSessionForProject(sessionA, projectB),
    { projectId: projectB, pendingFiles: [], attachments: [], references: [] },
    "the fail-closed B view must be fresh, so it cannot mutate A or leak into a later B render",
  );
  assert.deepEqual(sessionA.pendingFiles.map((file) => file.name), ["private-a.pdf"]);
  assert.deepEqual(sessionA.attachments.map((image) => image.name), ["private-a.png"]);
  assert.deepEqual(sessionA.references.map((image) => image.name), ["private-a-material.jpg"]);
});

test("the panel uses the scoped assets for first render, send payloads, and delayed upload callbacks", () => {
  assert.match(
    assistantSource,
    /const \{ pendingFiles, attachments, references \} = assistantAttachmentSessionForProject\(\s*attachmentSession,\s*jobId,\s*\);/,
    "all visible chips and reference cards must come from the synchronous project-scoped view",
  );
  assert.match(
    assistantSource,
    /const scopedAssets = assistantAttachmentSessionForProject\(attachmentSession, sendingJob\);[\s\S]*const scopedAttachments = scopedAssets\.attachments;[\s\S]*const scopedPendingFiles = scopedAssets\.pendingFiles;/,
    "a composer submission must use the same scoped view rather than an outgoing project's arrays",
  );
  assert.match(
    assistantSource,
    /const sending = fromDraft \? scopedAttachments : \[\];[\s\S]*const documents = fromDraft \? scopedPendingFiles : \[\];/,
    "the outgoing provider payload must contain only scoped attachments and files",
  );
  assert.match(
    assistantSource,
    /if \(!attachmentSessionIsCurrent\(ownerProjectId\)\) return;[\s\S]*setAttachmentSession\(\(previous\) => \{[\s\S]*if \(!attachmentSessionIsCurrent\(ownerProjectId\)\) return previous;/,
    "an event and React's later state updater must both recheck project identity",
  );
  assert.match(
    assistantSource,
    /const uploadProjectId = jobId;[\s\S]*if \(!attachmentSessionIsCurrent\(uploadProjectId\)\) return;[\s\S]*updateAttachmentSession\(uploadProjectId,/,
    "an asynchronous upload must retain and recheck its initiating project before it adds assets",
  );
  assert.match(
    assistantSource,
    /if \(!attachmentSessionIsCurrent\(jobId\) \|\| file\.projectId !== jobId\) return;/,
    "Project files may only enter the current project's pending-file selection",
  );
  assert.doesNotMatch(
    assistantSource,
    /setAttachments\(|setPendingFiles\(|setReferences\(/,
    "all mutations must route through the project-aware attachment-session updater",
  );
});
