import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { evidenceHighlightForSource, type EvidenceHighlight } from "./evidenceHighlight.ts";

const hash = "a".repeat(64);
const a: EvidenceHighlight = {
  projectId: "synthetic-project-a",
  documentId: "synthetic-shared-document",
  sourceSha256: hash,
  label: "Project A quantity evidence",
  boxes: [{ bbox: [10, 20, 30, 40], raw: "A-only label" }],
};

test("CAD evidence highlight renders only for its exact project source", () => {
  assert.equal(
    evidenceHighlightForSource(a, {
      projectId: "synthetic-project-a",
      documentId: "synthetic-shared-document",
      sourceSha256: hash,
    }),
    a,
  );
  assert.equal(
    evidenceHighlightForSource(a, {
      projectId: "synthetic-project-a",
      documentId: "synthetic-shared-document",
      sourceSha256: "b".repeat(64),
    }),
    null,
  );
});

test("CAD evidence highlight fails closed for copied projects with the same source", () => {
  const before = structuredClone(a);
  assert.equal(
    evidenceHighlightForSource(a, {
      projectId: "synthetic-project-b",
      documentId: "synthetic-shared-document",
      sourceSha256: hash,
    }),
    null,
    "Project B must not render a transient selection made in Project A.",
  );
  assert.deepEqual(a, before, "Project B's failed read must not clear or alter Project A's selection.");
});

test("legacy or incomplete transient highlights fail closed", () => {
  assert.equal(
    evidenceHighlightForSource({ ...a, projectId: "" }, {
      projectId: "synthetic-project-a",
      documentId: "synthetic-shared-document",
      sourceSha256: hash,
    }),
    null,
  );
  assert.equal(
    evidenceHighlightForSource(a, {
      projectId: "synthetic-project-a",
      documentId: "synthetic-shared-document",
      sourceSha256: null,
    }),
    null,
  );
});

// Compile the two real CAD bindings against a deliberately tiny store harness.
// This exercises their project-transition behaviour without a browser, CAD
// engine, or a real customer drawing.
const here = dirname(fileURLToPath(import.meta.url));
const cacheRoot = resolve("node_modules/.cache");
mkdirSync(cacheRoot, { recursive: true });
const compiledDir = mkdtempSync(join(cacheRoot, "cad-project-scope-test-"));

function compileComponent(name: string) {
  const source = readFileSync(join(here, name), "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
    fileName: name,
  }).outputText.replace(/\.ts"\)/g, ".js\")");
  writeFileSync(join(compiledDir, name.replace(/\.tsx$/, ".cjs")), output);
}

compileComponent("CadEngineQuantities.tsx");
compileComponent("CadSheetProvider.tsx");

writeFileSync(join(compiledDir, "CadQuantitiesList.js"), `
let lastProps = null;
exports.CadQuantitiesList = (props) => { lastProps = props; return null; };
exports.lastProps = () => lastProps;
exports.reset = () => { lastProps = null; };
`);
writeFileSync(join(compiledDir, "takeoffResult.js"), `
exports.parseTakeoff = () => ({ synthetic: true });
exports.resolveEvidence = () => [{ bbox: [10, 20, 30, 40], raw: "synthetic evidence" }];
`);
writeFileSync(join(compiledDir, "useCadView.js"), `
let lastBinary = undefined;
exports.useCadViewFor = (binary) => {
  lastBinary = binary;
  return binary
    ? { status: "ready", view: { takeoff: {}, map: {} }, error: null }
    : { status: "none", view: null, error: null };
};
exports.lastBinary = () => lastBinary;
exports.reset = () => { lastBinary = undefined; };
`);
writeFileSync(join(compiledDir, "store.js"), `
let state = null;
function useStudio(selector) { return selector(state); }
useStudio.getState = () => state;
exports.useStudio = useStudio;
exports.setState = (next) => { state = next; };
`);
writeFileSync(join(compiledDir, "evidenceHighlight.js"), `
let store = { highlight: null, show: () => {} };
let lastSource = undefined;
exports.useEvidenceHighlight = (selector) => selector(store);
exports.setStore = (next) => { store = next; };
exports.lastSource = () => lastSource;
exports.evidenceHighlightForSource = (highlight, source) => {
  lastSource = source;
  if (!highlight || !source) return null;
  return highlight.projectId === source.projectId &&
    highlight.documentId === source.documentId &&
    highlight.sourceSha256 === source.sourceSha256
    ? highlight
    : null;
};
`);
writeFileSync(join(compiledDir, "DocumentPreview.js"), `
const React = require("react");
exports.CadSheetContext = React.createContext(null);
exports.EvidenceHighlightContext = React.createContext(null);
`);

const requireCompiled = createRequire(join(compiledDir, "runner.cjs"));
const { CadEngineQuantities } = requireCompiled(join(compiledDir, "CadEngineQuantities.cjs")) as typeof import("./CadEngineQuantities");
const { CadSheetProvider } = requireCompiled(join(compiledDir, "CadSheetProvider.cjs")) as typeof import("./CadSheetProvider");
const compiledList = requireCompiled(join(compiledDir, "CadQuantitiesList.js")) as {
  lastProps: () => { onShowEvidence: (label: string, ids: string[]) => void } | null;
  reset: () => void;
};
const compiledCad = requireCompiled(join(compiledDir, "useCadView.js")) as {
  lastBinary: () => unknown;
  reset: () => void;
};
const compiledStore = requireCompiled(join(compiledDir, "store.js")) as {
  setState: (next: unknown) => void;
};
const compiledEvidence = requireCompiled(join(compiledDir, "evidenceHighlight.js")) as {
  setStore: (next: unknown) => void;
  lastSource: () => unknown;
};
const compiledPreview = requireCompiled(join(compiledDir, "DocumentPreview.js")) as {
  EvidenceHighlightContext: React.Context<unknown>;
};

after(() => rmSync(compiledDir, { recursive: true, force: true }));

const sharedBinary = {
  documentId: "synthetic-shared-document",
  sha256: hash,
  kind: "dxf",
  bytes: new Uint8Array([1, 2, 3]),
};

function transitionState(projectId: string, activePlanProjectId: string, onPane: (pane: string) => void) {
  return {
    job: { id: projectId },
    activePlanProjectId,
    activePlanBinary: sharedBinary,
    setPane: onPane,
  };
}

test("CAD quantity evidence cannot relabel Project A bytes while Project B is taking over", () => {
  const shown: unknown[] = [];
  const panes: string[] = [];
  compiledList.reset();
  compiledCad.reset();
  compiledEvidence.setStore({ highlight: null, show: (value: unknown) => shown.push(value) });
  compiledStore.setState(transitionState("synthetic-project-a", "synthetic-project-a", pane => panes.push(pane)));
  renderToStaticMarkup(React.createElement(CadEngineQuantities));
  const staleProjectACallback = compiledList.lastProps()?.onShowEvidence;
  assert.ok(staleProjectACallback, "Project A gets a CAD quantity action for its own bytes.");

  // Project B has a copied source with the same document ID and SHA, while the
  // active bytes still state that Project A owns them.
  compiledStore.setState(transitionState("synthetic-project-b", "synthetic-project-a", pane => panes.push(pane)));
  staleProjectACallback("Synthetic shared quantity", ["handle-a"]);
  assert.deepEqual(shown, [], "A delayed action must not stamp Project A bytes as Project B evidence.");
  assert.deepEqual(panes, [], "A delayed action must not navigate the new project.");

  compiledList.reset();
  compiledCad.reset();
  renderToStaticMarkup(React.createElement(CadEngineQuantities));
  assert.equal(compiledList.lastProps(), null, "Project B cannot offer quantities for Project A-owned bytes.");
  assert.equal(compiledCad.lastBinary(), null, "The CAD engine is not asked to read the outgoing project bytes.");
});

test("CAD sheet evidence read hides copied-project highlights before the canvas sees them", () => {
  let observedEvidence: unknown = undefined;
  function EvidenceProbe() {
    observedEvidence = React.useContext(compiledPreview.EvidenceHighlightContext);
    return null;
  }
  compiledCad.reset();
  compiledEvidence.setStore({ highlight: a, show: () => {} });
  compiledStore.setState(transitionState("synthetic-project-b", "synthetic-project-a", () => {}));
  renderToStaticMarkup(React.createElement(CadSheetProvider, null, React.createElement(EvidenceProbe)));
  assert.equal(observedEvidence, null, "Project B cannot draw Project A's same-document evidence boxes.");
  assert.equal(compiledCad.lastBinary(), null, "Project B does not open Project A's CAD sheet during the transition.");
  assert.equal(compiledEvidence.lastSource(), null, "The evidence selector receives no falsely relabelled Project B source.");
});
