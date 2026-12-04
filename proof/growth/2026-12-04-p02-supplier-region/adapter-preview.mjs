import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyPatch } from "diff";

const patch = readFileSync(new URL("./chief-adapter.patch", import.meta.url), "utf8");

// Replay the handoff diff on a module string. The pinned production file stays on disk.
export function patchSupplierAdapter(source) {
  const changed = applyPatch(source.replaceAll("\r\n", "\n"), patch, { fuzzFactor: 0 });
  assert.equal(typeof changed, "string", "The adapter changed. Review the X-14 hook against the new source before replay.");
  return changed;
}
