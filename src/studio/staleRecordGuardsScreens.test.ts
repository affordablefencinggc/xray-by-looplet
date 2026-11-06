import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

// B-12: the screens that save the BCF issue store, the capabilities checklist and a part's location details must save through the stale-record guards
// (staleRecordGuards.ts). A screen that goes back to a plain whole-record writer would silently replace a newer record from another window again.

const root = join(import.meta.dirname);
const source = (relative: string) => readFileSync(join(root, relative), "utf8");

test("the BCF issues panel saves through applyBcfChange and never writes the whole store itself", () => {
  const panel = source("architect/BcfIssuesPanel.tsx");
  assert.match(panel, /applyBcfChange\(window\.localStorage, project\.id, store, change\)/, "persist applies the change to the stored store");
  assert.match(panel, /applyBcfChange\(window\.localStorage, project\.id, store, \{ kind: "import", incoming \}\)/, "an import is merged into the stored store");
  assert.doesNotMatch(panel, /saveBcfIssueStore\(/, "no whole-store write from the screen");
  assert.doesNotMatch(panel, /addBcfComment\(/, "a comment is added to the stored topic, not to this window's copy");
  assert.match(panel, /BCF_KEPT_OTHERS/, "the person is told when another window's work is in the result");
});

test("the capabilities checklist sets a tick through applyCapabilityTick and never writes the whole checklist itself", () => {
  const checklist = source("CapabilitiesChecklist.tsx");
  assert.match(checklist, /applyCapabilityTick\(localStorage, projectId, checks, id, checked\)/);
  assert.doesNotMatch(checklist, /saveCapabilitiesChecklist\(/);
  assert.match(checklist, /CAPABILITIES_KEPT_OTHERS/);
});

test("the location details dialog remembers what it read and saves only through writeUnlessChangedElsewhere", () => {
  const maps = source("ComponentLocationMaps.tsx");
  assert.match(maps, /rememberRead\(localStorage, key\);\s*next = readLocation\(/, "the read that fills the form is remembered");
  assert.equal(maps.split("writeLocation(").length - 1, 1, "one write call");
  assert.match(maps, /writeUnlessChangedElsewhere\(localStorage, key, \(\) => \{\s*next = writeLocation\(/, "the only write is inside the guard");
  assert.match(maps, /LOCATION_NEWER_COPY/, "a refusal is said in words");
  assert.match(maps, /rememberRead\(localStorage, key\);\s*setLocation\(readLocation\(/, "after a refusal the newer details are read again, so the next save is built on them");
});

test("the federation panel remembers the alignment it read and saves only through writeUnlessChangedElsewhere", () => {
  const panel = source("ModelFederationControls.tsx");
  assert.match(panel, /rememberRead\(storage\(\), federationStorageKey\(projectId\)\); setSaved\(/, "the read that fills the saved-alignment card is remembered");
  assert.equal(panel.split("writeFederationRecord(").length - 1, 1, "one write call");
  assert.match(panel, /writeUnlessChangedElsewhere\(storage\(\), federationStorageKey\(projectId\), \(\) => writeFederationRecord\(storage\(\), record\)\)/, "the only write is inside the guard");
  assert.match(panel, /result\.newer\) \{ loadSaved\(\); setStatus\(null\); setError\(FEDERATION_NEWER_COPY\)/, "a refusal reads the newer alignment again and says so in words");
});
