import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { patchWorksheetSource, worksheetPatchPaths } from "./worksheet-preview.mjs";

const root = new URL("../../../", import.meta.url);
const targets = new Map(worksheetPatchPaths.map(path => [new URL(path, root).href, path]));
registerHooks({
  load(url, context, nextLoad) {
    const path = targets.get(url);
    if (!path) return nextLoad(url, context);
    return { format: "module-typescript", source: patchWorksheetSource(path, readFileSync(new URL(url), "utf8")), shortCircuit: true };
  },
});
