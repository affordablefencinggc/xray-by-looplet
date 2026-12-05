import test from "node:test";
import assert from "node:assert/strict";
import {
  applyMasterUpdateDecision,
  BAY_COUNT_TEMPLATE,
  evaluateCalculationTemplate,
  evaluateRedistributionPackage,
  insertDetailSymbol,
  instantiateAssembly,
  linkSpecificationClause,
  loadFavouritePalette,
  mapClassificationCode,
  resolveCatalogueProduct,
  roundTripPropertySet,
  saveFavouritePalette,
  searchKnowledgeLibrary,
  stageMasterLibraryUpdate,
  validateAndImportTemplateBundle,
  validateAssetName,
  type LibraryInstanceRecord,
  type LicensedLibraryItem,
  type MasterLibraryRecord,
  type OrgTemplateBundle,
} from "./knowledgeLibrary.ts";

test("K-01..K-10: knowledge library, naming, classification, templates, properties, search and palettes", () => {
  // K-01
  const inst = instantiateAssembly({ id: "asm-1", name: "Colorbond 1800 Bay", source: "AFGC Standard", unit: "m", revision: "R3" }, "inst-1");
  assert.equal(inst.source, "AFGC Standard");
  assert.equal(inst.unit, "m");
  assert.equal(inst.revision, "R3");

  // K-02
  const prod = resolveCatalogueProduct("LYS-NEET-1800");
  assert.ok(prod && prod.manufacturer === "Lysaght" && prod.revision === "2026-R1");

  // K-03
  const det = insertDetailSymbol({ id: "det-1", title: "Post Footing Detail", discipline: "fencing", attribution: "AFGC Drafting Std" }, "pl-1");
  assert.equal(det.attribution, "AFGC Drafting Std");
  assert.equal(det.discipline, "fencing");

  // K-04
  assert.equal(validateAssetName("ARC-A101-R01").ok, true);
  const badName = validateAssetName("plan final v2");
  assert.equal(badName.ok, false);
  if (!badName.ok) assert.match(badName.message, /DISCIPLINE-CODE-R##/);

  // K-05
  assert.equal(mapClassificationCode("FNC-POST-65", "Uniclass"), "Pr_20_85_32_30");
  assert.equal(mapClassificationCode("FNC-POST-65", "NATSPEC"), "0221-FENCING-POST");
  assert.equal(mapClassificationCode("UNKNOWN", "Uniclass"), null);

  // K-06
  const clause = linkSpecificationClause("wall-1", "NATSPEC 0221", "Metal fencing", "2026-A");
  assert.equal(clause.issuedRevision, "2026-A");

  // K-07
  const calc = evaluateCalculationTemplate(BAY_COUNT_TEMPLATE, 10, 2.4);
  assert.equal(calc.ok, true);
  if (calc.ok) {
    assert.equal(calc.result, 5);
    assert.equal(calc.formula, "ceil(lengthM / spacingM)");
  }
  assert.equal(evaluateCalculationTemplate(BAY_COUNT_TEMPLATE, -5, 2.4).ok, false);

  // K-08
  const props = roundTripPropertySet({ setId: "pset-1", properties: { fireRating: "FRL 60/60/60", heightMm: 1800, loadBearing: false } });
  assert.deepEqual(props.properties, { fireRating: "FRL 60/60/60", heightMm: 1800, loadBearing: false });

  // K-09
  const entries = [
    { id: "1", title: "Galvanised Post", tags: ["fencing", "steel"], requiredRole: "public" as const },
    { id: "2", title: "Internal Margin Steel Rate", tags: ["steel", "private"], requiredRole: "admin" as const },
  ];
  const pub = searchKnowledgeLibrary(entries, "steel", ["public"]);
  assert.deepEqual(pub.map((e) => e.id), ["1"]);

  // K-10
  const map = new Map<string, string>([["xray:fencing-job:v2", '{"id":"j1"}']]);
  const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); } };
  assert.equal(saveFavouritePalette(["Run", "Gate", "Post"], storage), true);
  assert.deepEqual(loadFavouritePalette(storage), ["Run", "Gate", "Post"]);
  assert.equal(map.get("xray:fencing-job:v2"), '{"id":"j1"}');
});

test("K-11: library change control stages diffs without mutation and scopes selective accept vs keep-pinned", () => {
  const prevMaster: MasterLibraryRecord = {
    id: "asm-1",
    name: "Colorbond 1800 Bay",
    unit: "m",
    revision: "R1",
    payload: { panelHeightMm: 1800, finish: "Surfmist", postSpacingMm: 2400, legacyTag: "A" },
  };
  const nextMaster: MasterLibraryRecord = {
    id: "asm-1",
    name: "Colorbond 1800 Bay",
    unit: "ea",
    revision: "R2",
    payload: { panelHeightMm: 1800, finish: "Basalt", postSpacingMm: 2350, capProfile: "Trim" },
  };

  const instances: LibraryInstanceRecord[] = [
    {
      instanceId: "inst-1",
      masterId: "asm-1",
      pinnedRevision: "R1",
      snapshot: { panelHeightMm: 1800, finish: "Surfmist", postSpacingMm: 2400, legacyTag: "A" },
      status: "current",
    },
    {
      instanceId: "inst-2",
      masterId: "asm-1",
      pinnedRevision: "R1",
      snapshot: { panelHeightMm: 1800, finish: "Surfmist", postSpacingMm: 2400, legacyTag: "A" },
      status: "current",
    },
    {
      instanceId: "inst-already-r2",
      masterId: "asm-1",
      pinnedRevision: "R2",
      snapshot: { panelHeightMm: 1800, finish: "Basalt", postSpacingMm: 2350, capProfile: "Trim" },
      status: "current",
    },
    {
      instanceId: "inst-other",
      masterId: "asm-99",
      pinnedRevision: "R1",
      snapshot: { finish: "Woodland Grey" },
      status: "current",
    },
  ];

  assert.throws(
    () => stageMasterLibraryUpdate(prevMaster, { ...nextMaster, id: "asm-2" }, instances),
    /mismatched master IDs/,
  );
  assert.throws(
    () => stageMasterLibraryUpdate(prevMaster, { ...nextMaster, revision: "R1" }, instances),
    /must be non-empty and differ/,
  );

  const staged = stageMasterLibraryUpdate(prevMaster, nextMaster, instances);
  assert.equal(staged.masterId, "asm-1");
  assert.equal(staged.fromRevision, "R1");
  assert.equal(staged.toRevision, "R2");
  assert.deepEqual(
    staged.diffs.map((d) => d.field),
    ["capProfile", "finish", "legacyTag", "postSpacingMm", "unit"],
  );
  assert.deepEqual(
    staged.affectedInstances.map((i) => ({ id: i.instanceId, status: i.status, rev: i.pinnedRevision })),
    [
      { id: "inst-1", status: "pending-review", rev: "R1" },
      { id: "inst-2", status: "pending-review", rev: "R1" },
    ],
  );
  // Original instances remain completely untouched
  assert.equal(instances[0].status, "current");
  assert.equal(instances[0].pinnedRevision, "R1");
  assert.equal(instances[0].snapshot.finish, "Surfmist");

  const updated = applyMasterUpdateDecision(
    instances,
    staged,
    { "inst-1": "accept", "inst-2": "keep-pinned" },
    nextMaster,
  );
  const byId = new Map(updated.map((i) => [i.instanceId, i]));

  assert.equal(byId.get("inst-1")?.pinnedRevision, "R2");
  assert.equal(byId.get("inst-1")?.status, "current");
  assert.deepEqual(byId.get("inst-1")?.snapshot, nextMaster.payload);

  assert.equal(byId.get("inst-2")?.pinnedRevision, "R1");
  assert.equal(byId.get("inst-2")?.status, "pinned");
  assert.equal(byId.get("inst-2")?.snapshot.finish, "Surfmist");

  assert.equal(byId.get("inst-already-r2")?.pinnedRevision, "R2");
  assert.equal(byId.get("inst-already-r2")?.status, "current");

  assert.equal(byId.get("inst-other")?.masterId, "asm-99");
  assert.equal(byId.get("inst-other")?.pinnedRevision, "R1");
  assert.equal(byId.get("inst-other")?.status, "current");
  assert.deepEqual(byId.get("inst-other")?.snapshot, { finish: "Woodland Grey" });
});

test("K-12: content provenance & licensing blocks restricted/internal redistribution unless explicitly excluded or permitted", () => {
  const items: readonly LicensedLibraryItem[] = [
    {
      id: "open-1",
      title: "Open Post Detail",
      licenseClass: "open",
      attribution: "Community",
      originUri: "https://example.org/open-1",
    },
    {
      id: "restricted-1",
      title: "Vendor Proprietary Detail",
      licenseClass: "licensed-restricted",
      attribution: "BlueScope Lysaght",
      originUri: "https://vendor.example/lysaght-1",
    },
    {
      id: "internal-1",
      title: "Internal Margin Schedule",
      licenseClass: "internal-only",
      attribution: "Org Finance",
      originUri: "internal://finance/margin",
    },
  ];

  const blocked = evaluateRedistributionPackage(items);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.exported.length, 0);
  assert.equal(blocked.refused.length, 2);
  assert.ok(blocked.error);
  assert.match(blocked.error, /restricted-1/);
  assert.match(blocked.error, /licensed-restricted/);
  assert.match(blocked.error, /BlueScope Lysaght/);
  assert.match(blocked.error, /https:\/\/vendor\.example\/lysaght-1/);
  assert.match(blocked.error, /internal-1/);
  assert.match(blocked.error, /internal-only/);

  const excluded = evaluateRedistributionPackage(items, { excludeRestricted: true });
  assert.equal(excluded.ok, true);
  assert.equal(excluded.error, null);
  assert.deepEqual(excluded.exported.map((i) => i.id), ["open-1"]);
  assert.equal(excluded.refused.length, 2);
  assert.match(excluded.refused[0].reason, /licensed-restricted/);
  assert.match(excluded.refused[1].reason, /internal-only/);

  const partiallyPermitted = evaluateRedistributionPackage(items, {
    explicitPermitIds: ["restricted-1"],
  });
  assert.equal(partiallyPermitted.ok, false);
  assert.deepEqual(partiallyPermitted.refused.map((i) => i.id), ["internal-1"]);

  const allPermitted = evaluateRedistributionPackage(items, {
    explicitPermitIds: ["restricted-1", "internal-1"],
  });
  assert.equal(allPermitted.ok, true);
  assert.deepEqual(allPermitted.exported.map((i) => i.id), ["open-1", "restricted-1", "internal-1"]);
});

test("K-14: organization template bundle import checks dependencies, revisions, and conflicts without silent overwrites", () => {
  const available = [
    { kind: "classification" as const, id: "FNC-POST-65", revision: "R1" },
    { kind: "assembly" as const, id: "asm-1", revision: "R3" },
    { kind: "property-set" as const, id: "pset-1", revision: "R1" },
  ];
  const existingIds = ["asm-1", "det-1"];

  const brokenBundle: OrgTemplateBundle = {
    schema: "xray.org-template-bundle/v1",
    templateId: "tpl-broken",
    templateName: "Broken Org Template",
    revision: "1.0",
    dependencies: [
      { kind: "classification", id: "FNC-POST-65", requiredRevision: "R1" },
      { kind: "assembly", id: "asm-missing", requiredRevision: "R1" },
      { kind: "property-set", id: "pset-1", requiredRevision: "R2" },
    ],
    entryIds: ["asm-1", "asm-unique-9"],
  };

  const blocked = validateAndImportTemplateBundle(brokenBundle, existingIds, available);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.importedCount, 0);
  assert.equal(blocked.missingDependencies.length, 2);
  assert.equal(blocked.missingDependencies[0].reason, "Missing dependency");
  assert.match(blocked.missingDependencies[1].reason, /Revision mismatch/);
  assert.deepEqual(blocked.conflictingIds, ["asm-1"]);
  assert.ok(blocked.error);

  const validBundle: OrgTemplateBundle = {
    schema: "xray.org-template-bundle/v1",
    templateId: "tpl-valid",
    templateName: "Valid Org Template",
    revision: "1.1",
    dependencies: [
      { kind: "classification", id: "FNC-POST-65", requiredRevision: "R1" },
      { kind: "assembly", id: "asm-1", requiredRevision: "R3" },
    ],
    entryIds: ["asm-unique-10", "asm-unique-11"],
  };

  const succeeded = validateAndImportTemplateBundle(validBundle, existingIds, available);
  assert.equal(succeeded.ok, true);
  assert.equal(succeeded.importedCount, 2);
  assert.equal(succeeded.missingDependencies.length, 0);
  assert.equal(succeeded.conflictingIds.length, 0);
  assert.equal(succeeded.error, null);

  const allowedOverwrite = validateAndImportTemplateBundle(
    { ...validBundle, entryIds: ["asm-1", "asm-unique-12"] },
    existingIds,
    available,
    { allowOverwriteIds: ["asm-1"] },
  );
  assert.equal(allowedOverwrite.ok, true);
  assert.equal(allowedOverwrite.importedCount, 2);
});

function deepFreezeValue<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreezeValue(child);
    }
  }
  return value;
}

test("K-11, K-12, K-14 boundary regressions: deep-freeze immutability, empty/mixed licensing, wrong schema & partial conflict fail-closed", () => {
  // K-11: deep-freeze immutability + applyMasterUpdateDecision mismatch refusals + omitted decision defaults to pinned
  const frozenPrev = deepFreezeValue<MasterLibraryRecord>({
    id: "asm-1",
    name: "Colorbond 1800 Bay",
    unit: "m",
    revision: "R1",
    payload: { finish: "Surfmist", postSpacingMm: 2400 },
  });
  const frozenNext = deepFreezeValue<MasterLibraryRecord>({
    id: "asm-1",
    name: "Colorbond 1800 Bay",
    unit: "m",
    revision: "R2",
    payload: { finish: "Basalt", postSpacingMm: 2350 },
  });
  const frozenInstances = deepFreezeValue<readonly LibraryInstanceRecord[]>([
    {
      instanceId: "inst-accept",
      masterId: "asm-1",
      pinnedRevision: "R1",
      snapshot: { finish: "Surfmist", postSpacingMm: 2400 },
      status: "current",
    },
    {
      instanceId: "inst-omit",
      masterId: "asm-1",
      pinnedRevision: "R1",
      snapshot: { finish: "Surfmist", postSpacingMm: 2400 },
      status: "current",
    },
    {
      instanceId: "inst-r2",
      masterId: "asm-1",
      pinnedRevision: "R2",
      snapshot: { finish: "Basalt", postSpacingMm: 2350 },
      status: "current",
    },
    {
      instanceId: "inst-other",
      masterId: "asm-99",
      pinnedRevision: "R1",
      snapshot: { finish: "Monument" },
      status: "current",
    },
  ]);

  const staged = stageMasterLibraryUpdate(frozenPrev, frozenNext, frozenInstances);
  assert.deepEqual(staged.affectedInstances.map((i) => i.instanceId), ["inst-accept", "inst-omit"]);

  assert.throws(
    () => applyMasterUpdateDecision(frozenInstances, staged, {}, { ...frozenNext, id: "asm-wrong" }),
    /does not match nextMaster id/,
  );
  assert.throws(
    () => applyMasterUpdateDecision(frozenInstances, staged, {}, { ...frozenNext, revision: "R9" }),
    /does not match nextMaster revision/,
  );

  const applied = applyMasterUpdateDecision(
    frozenInstances,
    staged,
    { "inst-accept": "accept", "inst-r2": "keep-pinned", "inst-other": "accept" },
    frozenNext,
  );
  const byId = new Map(applied.map((i) => [i.instanceId, i]));
  assert.equal(byId.get("inst-accept")?.status, "current");
  assert.equal(byId.get("inst-accept")?.pinnedRevision, "R2");
  assert.equal(byId.get("inst-omit")?.status, "pinned");
  assert.equal(byId.get("inst-omit")?.pinnedRevision, "R1");
  assert.equal(byId.get("inst-r2")?.status, "current");
  assert.equal(byId.get("inst-r2")?.pinnedRevision, "R2");
  assert.equal(byId.get("inst-other")?.status, "current");
  assert.equal(byId.get("inst-other")?.pinnedRevision, "R1");

  // K-12: empty list + explicitPermitIds combined with excludeRestricted: true/false
  const emptyPkg = evaluateRedistributionPackage([]);
  assert.equal(emptyPkg.ok, true);
  assert.equal(emptyPkg.exported.length, 0);
  assert.equal(emptyPkg.refused.length, 0);
  assert.equal(emptyPkg.error, null);

  const mixedItems: readonly LicensedLibraryItem[] = [
    { id: "o-1", title: "Open", licenseClass: "open", attribution: "Community", originUri: "https://example.org/o1" },
    { id: "i-1", title: "Internal", licenseClass: "internal-only", attribution: "Org", originUri: "internal://i1" },
    { id: "r-1", title: "Restricted", licenseClass: "licensed-restricted", attribution: "Vendor", originUri: "https://vendor.example/r1" },
  ];
  const explicitBlocked = evaluateRedistributionPackage(mixedItems, {
    excludeRestricted: false,
    explicitPermitIds: ["i-1"],
  });
  assert.equal(explicitBlocked.ok, false);
  assert.equal(explicitBlocked.exported.length, 0);
  assert.deepEqual(explicitBlocked.refused.map((i) => i.id), ["r-1"]);

  const permitPlusExclude = evaluateRedistributionPackage(mixedItems, {
    excludeRestricted: true,
    explicitPermitIds: ["i-1"],
  });
  assert.equal(permitPlusExclude.ok, true);
  assert.deepEqual(permitPlusExclude.exported.map((i) => i.id), ["o-1", "i-1"]);
  assert.deepEqual(permitPlusExclude.refused.map((i) => i.id), ["r-1"]);

  // K-14: wrong schema rejection + partial valid+conflict mix (deps satisfied) fails closed with importedCount=0
  const available = [
    { kind: "classification" as const, id: "FNC-POST-65", revision: "R1" },
    { kind: "assembly" as const, id: "asm-1", revision: "R3" },
  ];
  const wrongSchemaBundle = {
    schema: "xray.org-template-bundle/v2",
    templateId: "tpl-wrong-schema",
    templateName: "Wrong Schema",
    revision: "1.0",
    dependencies: [],
    entryIds: ["asm-fresh-1"],
  } as unknown as OrgTemplateBundle;
  const wrongSchemaRes = validateAndImportTemplateBundle(wrongSchemaBundle, ["asm-1"], available);
  assert.equal(wrongSchemaRes.ok, false);
  assert.equal(wrongSchemaRes.importedCount, 0);
  assert.match(wrongSchemaRes.error ?? "", /Unsupported bundle schema/);

  const partialConflictBundle: OrgTemplateBundle = {
    schema: "xray.org-template-bundle/v1",
    templateId: "tpl-partial-conflict",
    templateName: "Partial Valid + Conflict",
    revision: "1.0",
    dependencies: [{ kind: "classification", id: "FNC-POST-65" }],
    entryIds: ["asm-new-a", "asm-1", "asm-new-b"],
  };
  const partialConflictRes = validateAndImportTemplateBundle(partialConflictBundle, ["asm-1"], available);
  assert.equal(partialConflictRes.ok, false);
  assert.equal(partialConflictRes.importedCount, 0);
  assert.equal(partialConflictRes.missingDependencies.length, 0);
  assert.deepEqual(partialConflictRes.conflictingIds, ["asm-1"]);
});
