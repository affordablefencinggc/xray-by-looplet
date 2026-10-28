import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const livePath = join(here, "LiveWireframeViewer.tsx");
const sourceViewerPath = join(here, "SourceBuildingViewer.tsx");
const scopePath = join(here, "activePlanScope.ts");
const liveSource = readFileSync(livePath, "utf8");
const sourceViewer = readFileSync(sourceViewerPath, "utf8");

function exportedFunctionText(path: string, name: string, scriptKind: ts.ScriptKind): string {
  const source = readFileSync(path, "utf8");
  const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, scriptKind);
  let declaration: ts.FunctionDeclaration | undefined;
  const find = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) declaration = node;
    ts.forEachChild(node, find);
  };
  find(ast);
  if (!declaration) throw Error(path + " has no " + name + " function.");
  return declaration.getText(ast).replace(/^export\s+/, "");
}

const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const compiledDir = mkdtempSync(join(cacheRoot, "source-building-viewer-scope-test-"));
const compiledPath = join(compiledDir, "scope.cjs");
writeFileSync(
  compiledPath,
  ts.transpileModule(
    [
      exportedFunctionText(scopePath, "activePlanForCurrentProject", ts.ScriptKind.TS),
      exportedFunctionText(livePath, "liveWireframeSourceIsCurrent", ts.ScriptKind.TSX),
      "exports.liveWireframeSourceIsCurrent = liveWireframeSourceIsCurrent;",
    ].join("\n"),
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  ).outputText,
);

type State = {
  job: {
    id: string;
    activeDocumentId: string | null;
    documents: Array<{ id: string; sha256: string }>;
  };
  activePlanProjectId: string | null;
  activePlanBinary: {
    documentId: string;
    name: string;
    kind: "pdf";
    mimeType: string;
    sizeBytes: number;
    sha256: string;
    bytes: Uint8Array;
  } | null;
};
type Harness = {
  liveWireframeSourceIsCurrent(state: State, source: NonNullable<State["activePlanBinary"]>, jobId: string): boolean;
};

const require = createRequire(import.meta.url);
let harness: Harness;
before(() => { harness = require(compiledPath) as Harness; });
after(() => rmSync(compiledDir, { recursive: true, force: true }));

const documentId = "synthetic-copied-source";
const sha256 = "a".repeat(64);
const source = {
  documentId,
  name: "Synthetic shared source.pdf",
  kind: "pdf" as const,
  mimeType: "application/pdf",
  sizeBytes: 1,
  sha256,
  bytes: new Uint8Array([0]),
};
const project = (id: string, owner: string): State => ({
  job: {
    id,
    activeDocumentId: documentId,
    documents: [{ id: documentId, sha256 }],
  },
  activePlanProjectId: owner,
  activePlanBinary: source,
});
test("source and live-wireframe viewers fail closed during a copied-project source handoff", () => {
  const projectA = project("synthetic-project-a", "synthetic-project-a");
  const projectBWithForeignBytes = project("synthetic-project-b", "synthetic-project-a");
  const projectBOwned = project("synthetic-project-b", "synthetic-project-b");

  assert.equal(harness.liveWireframeSourceIsCurrent(projectA, source, "synthetic-project-a"), true);
  assert.equal(
    harness.liveWireframeSourceIsCurrent(projectBWithForeignBytes, source, "synthetic-project-b"),
    false,
    "Project B must not trace Project A-owned bytes even when document ID and SHA-256 match",
  );
  assert.equal(
    harness.liveWireframeSourceIsCurrent(projectBOwned, source, "synthetic-project-a"),
    false,
    "an in-flight Project A trace must not settle after Project B becomes active",
  );
  assert.equal(harness.liveWireframeSourceIsCurrent(projectBOwned, source, "synthetic-project-b"), true);

  assert.match(
    sourceViewer,
    /const binary = activePlanForCurrentProject\(\{ job, activePlanProjectId, activePlanBinary \}\);/,
    "the top-level source viewer must gate the drawing before selecting a viewer",
  );
  assert.equal(
    sourceViewer.match(/const binary = activePlanForCurrentProject\(\{ job, activePlanProjectId, activePlanBinary \}\);/g)?.length,
    2,
    "the prepared-model viewer must apply the same guard before source-byte verification",
  );
  assert.match(
    sourceViewer,
    /current\.job\.id !== previousProjectId \|\|\s*activePlanForCurrentProject\(current\) !== previousBinary/,
    "an asynchronous prepared-source import must not write after the active project changes",
  );
  const noteFooterCall = sourceViewer.match(/const exported = recordedView \? withRecordedViewNote\([^;]+;/)?.[0] ?? "missing";
  assert.match(
    noteFooterCall,
    /withRecordedViewNote\(output,\s*recordedView\.annotation,\s*scale\)/,
    "a detached PNG footer uses the WebGL renderer's pixel ratio instead of a zero DOM canvas width",
  );
  assert.match(
    liveSource,
    /const sourceIsCurrent = useStudio\(\(state\) => liveWireframeSourceIsCurrent\(state, source, jobId\)\);/,
    "the live wireframe renderer must block unowned source props before starting the Python trace",
  );
  assert.match(
    liveSource,
    /data-testid="live-wireframe-source-not-owned"/,
    "an outgoing source must render only a project-transition status, never its trace",
  );
});

test("source reconstruction visibility controls sit outside the canvas stacking layer", () => {
  const ast = ts.createSourceFile(sourceViewerPath, sourceViewer, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let insideBuildingStage = false;
  const visit = (node: ts.Node, inStage: boolean) => {
    let nestedInStage = inStage;
    const opening = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null;
    if (opening) {
      const tag = opening.tagName.getText(ast);
      const className = opening.attributes.properties.find((attribute): attribute is ts.JsxAttribute =>
        ts.isJsxAttribute(attribute) && attribute.name.getText(ast) === "className",
      );
      if (tag === "div" && className?.initializer && ts.isStringLiteral(className.initializer) && className.initializer.text === "building-stage") nestedInStage = true;
      if (tag === "ModelVisibilityControls" && nestedInStage) insideBuildingStage = true;
    }
    ts.forEachChild(node, (child) => visit(child, nestedInStage));
  };
  visit(ast, false);
  assert.equal(insideBuildingStage, false, "the absolutely positioned WebGL canvas must not paint over visibility buttons");
});

test("a selected designed-scene part exposes its authored element parameters without presenting a fake source page", () => {
  assert.ok(/isDisplayable\s*&&\s*\(\s*<label\s+className="building-part-picker"/.test(sourceViewer), "authored and preview models expose a keyboard-accessible part selector");
  assert.ok(/data-testid="designed-element-parameters"/.test(sourceViewer), "the designed part has a dedicated evidence panel");
  assert.ok(/Category<\/dt><dd>\{part\.category\}/.test(sourceViewer), "the selected category is shown");
  assert.ok(/Display material<\/dt><dd>\{part\.material\}/.test(sourceViewer), "the display material is shown");
  assert.ok(/part\.note/.test(sourceViewer), "authored dimensions and notes are shown");
  assert.ok(/designed-scene-inferred/.test(sourceViewer), "the panel states that this is inferred authored geometry without a source drawing");
});

test("the reconstruction PNG publishes the active section before deciding whether its recorded note still matches", () => {
  const pngStart = sourceViewer.indexOf("png() {");
  const exportCheck = sourceViewer.indexOf("const recordedView = recordedViewForExport();", pngStart);
  assert.ok(pngStart >= 0 && exportCheck > pngStart, "the scene export API has a PNG method and recorded-view check");
  const pngMethod = sourceViewer.slice(pngStart, exportCheck);
  assert.match(pngMethod, /publishModelView\([\s\S]*?section:\s*options\.section\s*\?\?\s*createModelSection\(model\.bounds\)/,
    "export publication must preserve the same section state used by the live model before checking the saved-view note");
});
