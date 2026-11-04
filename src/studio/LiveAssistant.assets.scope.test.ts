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

// The onChange of the one JSX input labelled "Attach files to assistant", as source text.
function attachInputOnChangeText(path: string): string {
  const source = readFileSync(path, "utf8");
  const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
      const attributes = node.attributes.properties.filter(ts.isJsxAttribute);
      const named = (name: string) => attributes.find((attribute) => attribute.name.getText(ast) === name)?.initializer;
      const label = named("aria-label");
      const handler = named("onChange");
      if (label && ts.isStringLiteral(label) && label.text === "Attach files to assistant" && handler && ts.isJsxExpression(handler) && handler.expression) {
        found.push(handler.expression.getText(ast));
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(ast);
  if (found.length !== 1) throw Error(`${path} must have exactly one onChange on the "Attach files to assistant" input; found ${found.length}.`);
  return found[0];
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

type UploadRef<T> = { current: T };
type ChooserAttach = (files: unknown, kind: string, libraryOnly: boolean) => unknown;
type ChooserHarness = {
  makeHandler(attachImages: ChooserAttach, uploadKind: UploadRef<string>, uploadLibrary: UploadRef<boolean>): (event: { target: unknown }) => void;
};
const chooserPath = join(compiledDir, "chooser.cjs");
writeFileSync(
  chooserPath,
  ts.transpileModule(
    `exports.makeHandler = (attachImages, uploadKind, uploadLibrary) => (${attachInputOnChangeText(assistantPath)});`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  ).outputText,
);

const require = createRequire(import.meta.url);
let harness: AssetHarness;
let chooser: ChooserHarness;
before(() => {
  harness = require(compiledPath) as AssetHarness;
  chooser = require(chooserPath) as ChooserHarness;
});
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

// Chromium's FileList is live: setting the input's value to "" empties the very list `event.target.files` returned.
class LiveFileList {
  private items: Array<{ name: string; size: number }>;
  constructor(items: Array<{ name: string; size: number }>) { this.items = [...items]; }
  get length() { return this.items.length; }
  [Symbol.iterator]() { return this.items[Symbol.iterator](); }
  clear() { this.items = []; }
}

function chosenInput(items: Array<{ name: string; size: number }>) {
  const files = new LiveFileList(items);
  let value = items.length ? `C:\fakepath\${items[0].name}` : "";
  return {
    files,
    get value() { return value; },
    set value(next: string) { value = next; if (next === "") files.clear(); },
  };
}

const later = (ms: number) => new Promise((done) => setTimeout(done, ms));

test("the file chooser hands attachImages the chosen files even though it empties the input before attachImages reads them", async () => {
  const chosen = [{ name: "plan-notes.txt", size: 40 }, { name: "rates.csv", size: 80 }];
  const input = chosenInput(chosen);
  const received: Array<{ names: string[]; kind: string; libraryOnly: boolean }> = [];
  // The real attachImages reads its files only after `await withProjectActivity(...)`, which awaits a Web Lock.
  const attachImages: ChooserAttach = async (files, kind, libraryOnly) => {
    await Promise.resolve();
    await later(0);
    received.push({ names: Array.from((files ?? []) as Iterable<{ name: string }>).map((file) => file.name), kind, libraryOnly });
  };
  chooser.makeHandler(attachImages, { current: "Inspiration" }, { current: true })({ target: input });
  await later(10);
  assert.deepEqual(
    received,
    [{ names: ["plan-notes.txt", "rates.csv"], kind: "Inspiration", libraryOnly: true }],
    "the chooser must copy the chosen files before it resets the input: the reset empties the live FileList and attachImages reads it only after awaiting the project lock, so every file was lost while the panel said Files saved.",
  );
  assert.equal(input.value, "", "the input is still reset, so choosing the same file again fires a change event");
  assert.equal(input.files.length, 0, "the reset empties the live list, which is why the handler must hold a copy");
});

test("the file chooser passes attachImages a copy, not the input's live list", () => {
  const input = chosenInput([{ name: "one.txt", size: 1 }]);
  let passed: unknown;
  chooser.makeHandler((files) => { passed = files; }, { current: "Reference" }, { current: false })({ target: input });
  assert.notEqual(passed, input.files, "a live FileList handed over is emptied by the input reset");
  assert.ok(Array.isArray(passed), "a plain array keeps its files after the input is reset");
});

test("an empty selection or a cancelled chooser reaches attachImages as an empty list without throwing", async () => {
  const received: unknown[] = [];
  const handler = chooser.makeHandler((files) => { received.push(Array.from((files ?? []) as Iterable<unknown>)); }, { current: "Reference" }, { current: false });
  handler({ target: chosenInput([]) });
  handler({ target: { files: null, value: "x" } });
  await later(0);
  assert.deepEqual(received, [[], []]);
});
