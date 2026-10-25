import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ROLE_PRESETS, ROLE_PRESET_KEY, landingPane, loadRolePreset, readRolePreset, saveRolePreset } from "./rolePreset.ts";

// U-01: architect and estimator get useful tools without separate data copies. A preset only chooses where the app opens.
test("unknown or missing stored values read as everyone, and each preset opens on its own screen", () => {
  for (const junk of [null, "", "admin", "{}", "Architect", "__proto__"]) assert.equal(readRolePreset(junk), "everyone", String(junk));
  assert.equal(landingPane("everyone"), "sheets");
  assert.equal(landingPane("architect"), "sketch");
  assert.equal(landingPane("estimator"), "cost");
  assert.deepEqual(ROLE_PRESETS.map(p => p.id), ["everyone", "architect", "estimator"]);
});

test("saving and loading go through storage and survive a storage that throws", () => {
  const map = new Map<string, string>();
  const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
  assert.equal(saveRolePreset("estimator", storage), true);
  assert.equal(map.get(ROLE_PRESET_KEY), "estimator");
  assert.equal(loadRolePreset(storage), "estimator");
  const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("quota"); } };
  assert.equal(loadRolePreset(broken), "everyone");
  assert.equal(saveRolePreset("architect", broken), false);
});

test("a preset touches no project data: the module has no store or project imports and Studio only sets the pane", () => {
  const module = readFileSync(new URL("./rolePreset.ts", import.meta.url), "utf8");
  assert.ok(!/useStudio|architectKey|priceBooks|readBrowser/.test(module), "no project data access in the preset module");
  assert.match(module, /^import type \{ Pane \} from "\.\/store";/m, "the only import is a type");
  const studio = readFileSync(new URL("./Studio.tsx", import.meta.url), "utf8");
  assert.match(studio, /else \{ const preset = loadRolePreset\(\); if \(preset !== "everyone"\) s\.setPane\(landingPane\(preset\)\); \}/, "the preset decides where the app opens when no link and no remembered screen applies");
});
