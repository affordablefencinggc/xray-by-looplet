import test from "node:test";
import assert from "node:assert/strict";
import {
  NCC_JURISDICTION_OPTIONS,
  NCC_REFERENCE_DISCLAIMER,
  nccSelectionStorageKey,
  readProjectNccSelection,
  resolveNccEdition,
  writeProjectNccSelection,
} from "./nccByState.ts";

test("#101: resolves NCC 2025 for Victoria from 2026-05-01 and NCC 2022 before that date", () => {
  const before = resolveNccEdition("VIC", "2026-04-30");
  assert.equal(before.codeLabel, "NCC 2022");
  assert.equal(before.editionYear, "2022");
  assert.match(before.referenceAidSummary, /Victoria, Australia/);
  assert.ok(before.referenceAidSummary.includes(NCC_REFERENCE_DISCLAIMER));

  const onDate = resolveNccEdition("VIC", "2026-05-01");
  assert.equal(onDate.codeLabel, "NCC 2025");
  assert.equal(onDate.editionYear, "2025");
  assert.equal(onDate.effectiveFromIso, "2026-05-01");
});

test("#101: resolves NCC 2022 for QLD, NSW, SA, TAS until 2027-05-01 and NCC 2025 from 2027-05-01", () => {
  for (const state of ["QLD", "NSW", "SA", "TAS"] as const) {
    const current = resolveNccEdition(state, "2026-12-09");
    assert.equal(current.codeLabel, "NCC 2022", `${state} on 2026-12-09`);
    const dayBefore = resolveNccEdition(state, "2027-04-30");
    assert.equal(dayBefore.codeLabel, "NCC 2022", `${state} on 2027-04-30`);
    const transition = resolveNccEdition(state, "2027-05-01");
    assert.equal(transition.codeLabel, "NCC 2025", `${state} on 2027-05-01`);
    assert.ok(transition.referenceAidSummary.includes(NCC_REFERENCE_DISCLAIMER));
  }
});

test("#101: covers WA, NT, ACT and NZ with explicit dated entries and project storage persistence", () => {
  assert.equal(NCC_JURISDICTION_OPTIONS.length, 9);
  for (const state of ["WA", "NT", "ACT"] as const) {
    assert.equal(resolveNccEdition(state, "2026-12-09").codeLabel, "NCC 2022");
    assert.equal(resolveNccEdition(state, "2027-05-01").codeLabel, "NCC 2025");
  }
  const nz = resolveNccEdition("NZ", "2026-12-09");
  assert.match(nz.codeLabel, /NZBC/);
  assert.match(nz.jurisdictionName, /New Zealand/);
  assert.ok(nz.referenceAidSummary.includes(NCC_REFERENCE_DISCLAIMER));

  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
  };
  assert.equal(writeProjectNccSelection("proj-1", { jurisdiction: "VIC", referenceDateIso: "2026-06-01" }, storage), true);
  assert.deepEqual(readProjectNccSelection("proj-1", storage), { jurisdiction: "VIC", referenceDateIso: "2026-06-01" });
  assert.ok(map.has(nccSelectionStorageKey("proj-1")));
});
