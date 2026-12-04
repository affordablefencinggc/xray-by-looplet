import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { patchWorksheetSource, worksheetPatchPaths } from "./worksheet-preview.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const options = {
  strict: true, noEmit: true, skipLibCheck: true, target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
  allowImportingTsExtensions: true, types: ["node"], lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
};
const host = ts.createCompilerHost(options);
const read = host.readFile.bind(host);
const visited = new Set();
host.readFile = filename => {
  const source = read(filename);
  const relative = path.relative(root, filename).split(path.sep).join("/");
  if (source === undefined || !worksheetPatchPaths.includes(relative)) return source;
  visited.add(relative);
  return patchWorksheetSource(relative, source);
};
const inputs = ["src/studio/procurement/acceptedMatchPricing.test.ts", ...worksheetPatchPaths].map(name => path.join(root, name));
const program = ts.createProgram(inputs, options, host);
const diagnostics = ts.getPreEmitDiagnostics(program);
if (diagnostics.length) console.error(ts.formatDiagnostics(diagnostics, {
  getCurrentDirectory: () => root, getCanonicalFileName: name => name, getNewLine: () => "\n",
}));
assert.equal(diagnostics.length, 0, "Focused TypeScript diagnostics");
assert.deepEqual([...visited].sort(), [...worksheetPatchPaths].sort());
console.log("Strict TypeScript passed for the proposed worksheet schema, revision apply, pricing action, fixture and focused tests.");
