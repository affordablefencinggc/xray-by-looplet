export const FAVOURITE_PALETTE_STORAGE_KEY = "xray.favourite-palette.v1";

// --- K-01: Component & assembly libraries ---
export interface AssemblyLibraryItem {
  readonly id: string;
  readonly name: string;
  readonly source: string;
  readonly unit: "mm" | "m" | "m2" | "ea";
  readonly revision: string;
}

export interface AssemblyInstance {
  readonly instanceId: string;
  readonly libraryId: string;
  readonly name: string;
  readonly source: string;
  readonly unit: AssemblyLibraryItem["unit"];
  readonly revision: string;
}

export function instantiateAssembly(item: AssemblyLibraryItem, instanceId: string): AssemblyInstance {
  return {
    instanceId,
    libraryId: item.id,
    name: item.name,
    source: item.source,
    unit: item.unit,
    revision: item.revision,
  };
}

// --- K-02: Manufacturer product catalogues ---
export interface CatalogueProduct {
  readonly sku: string;
  readonly manufacturer: string;
  readonly model: string;
  readonly specification: string;
  readonly revision: string;
}

export const DEFAULT_CATALOGUE: readonly CatalogueProduct[] = [
  { sku: "LYS-NEET-1800", manufacturer: "Lysaght", model: "Neetascreen 1800", specification: "0.42mm BMT Colorbond steel infill sheet", revision: "2026-R1" },
  { sku: "STR-POST-65", manufacturer: "Stramit", model: "65x65x2.5 SHS Post", specification: "C450 hot-dip galvanised steel post", revision: "2026-R2" },
];

export function resolveCatalogueProduct(sku: string, catalogue: readonly CatalogueProduct[] = DEFAULT_CATALOGUE): CatalogueProduct | null {
  return catalogue.find((p) => p.sku === sku.trim()) ?? null;
}

// --- K-03: Detail & symbol libraries ---
export interface DetailSymbolItem {
  readonly id: string;
  readonly title: string;
  readonly discipline: "architectural" | "structural" | "electrical" | "fencing";
  readonly attribution: string;
}

export function insertDetailSymbol(detail: DetailSymbolItem, placementId: string) {
  return {
    placementId,
    detailId: detail.id,
    title: detail.title,
    discipline: detail.discipline,
    attribution: detail.attribution,
  };
}

// --- K-04: Organization naming conventions ---
const STANDARD_NAMING_REGEX = /^[A-Z]{2,4}-[A-Z0-9]{2,6}-R\d{2}$/;

export function validateAssetName(name: string): { readonly ok: true; readonly normalized: string } | { readonly ok: false; readonly message: string } {
  const trimmed = name.trim();
  if (STANDARD_NAMING_REGEX.test(trimmed)) return { ok: true, normalized: trimmed };
  return {
    ok: false,
    message: `Invalid drawing/asset name "${trimmed}". Expected pattern DISCIPLINE-CODE-R## (e.g. ARC-A101-R01).`,
  };
}

// --- K-05: Classification mapping ---
export type ClassificationSystem = "Uniclass" | "Omniclass" | "NATSPEC";

const CLASSIFICATION_MAP: Readonly<Record<string, Readonly<Record<ClassificationSystem, string>>>> = {
  "FNC-POST-65": {
    Uniclass: "Pr_20_85_32_30",
    Omniclass: "23-13 35 11",
    NATSPEC: "0221-FENCING-POST",
  },
  "WALL-TIM-90": {
    Uniclass: "Ss_25_10_32_85",
    Omniclass: "21-02 20 10",
    NATSPEC: "0382-TIMBER-FRAME",
  },
};

export function mapClassificationCode(localCode: string, system: ClassificationSystem): string | null {
  return CLASSIFICATION_MAP[localCode.trim()]?.[system] ?? null;
}

// --- K-06: Specification clauses ---
export interface SpecClauseLink {
  readonly objectId: string;
  readonly clauseCode: string;
  readonly title: string;
  readonly issuedRevision: string;
}

export function linkSpecificationClause(objectId: string, clauseCode: string, title: string, issuedRevision: string): SpecClauseLink {
  if (!objectId.trim() || !clauseCode.trim() || !issuedRevision.trim()) {
    throw new Error("Object ID, clause code, and issued specification revision are required.");
  }
  return { objectId: objectId.trim(), clauseCode: clauseCode.trim(), title: title.trim(), issuedRevision: issuedRevision.trim() };
}

// --- K-07: Calculation templates ---
export interface CalculationTemplate {
  readonly id: string;
  readonly name: string;
  readonly formula: string;
  readonly minInput: number;
  readonly maxInput: number;
  readonly unit: string;
  readonly compute: (lengthM: number, spacingM: number) => number;
}

export const BAY_COUNT_TEMPLATE: CalculationTemplate = {
  id: "tpl-fence-bays",
  name: "Fence bay count",
  formula: "ceil(lengthM / spacingM)",
  minInput: 0.1,
  maxInput: 10000,
  unit: "bays",
  compute: (lengthM, spacingM) => Math.ceil(lengthM / spacingM),
};

export function evaluateCalculationTemplate(template: CalculationTemplate, lengthM: number, spacingM: number) {
  if (!Number.isFinite(lengthM) || lengthM < template.minInput || lengthM > template.maxInput) {
    return { ok: false as const, error: `lengthM (${lengthM}) outside validated range [${template.minInput}, ${template.maxInput}].` };
  }
  if (!Number.isFinite(spacingM) || spacingM <= 0 || spacingM > template.maxInput) {
    return { ok: false as const, error: `spacingM (${spacingM}) must be positive and <= ${template.maxInput}.` };
  }
  return {
    ok: true as const,
    templateId: template.id,
    formula: template.formula,
    validatedRange: `[${template.minInput}, ${template.maxInput}]`,
    inputs: { lengthM, spacingM },
    result: template.compute(lengthM, spacingM),
    unit: template.unit,
  };
}

// --- K-08: Custom property sets ---
export type PropertyValue = string | number | boolean;

export interface CustomPropertySet {
  readonly setId: string;
  readonly properties: Readonly<Record<string, PropertyValue>>;
}

export function roundTripPropertySet(input: CustomPropertySet): CustomPropertySet {
  for (const [k, v] of Object.entries(input.properties)) {
    if (!["string", "number", "boolean"].includes(typeof v)) {
      throw new Error(`Property "${k}" must be string, number, or boolean.`);
    }
    if (typeof v === "number" && !Number.isFinite(v)) {
      throw new Error(`Numeric property "${k}" must be finite.`);
    }
  }
  return JSON.parse(JSON.stringify(input)) as CustomPropertySet;
}

// --- K-09: Search & tags with permission filtering ---
export interface SearchableLibraryEntry {
  readonly id: string;
  readonly title: string;
  readonly tags: readonly string[];
  readonly requiredRole: "public" | "estimator" | "admin";
}

export function searchKnowledgeLibrary(
  entries: readonly SearchableLibraryEntry[],
  query: string,
  allowedRoles: readonly SearchableLibraryEntry["requiredRole"][],
): readonly SearchableLibraryEntry[] {
  const q = query.trim().toLowerCase();
  const allowed = new Set(allowedRoles);
  return entries.filter((entry) => {
    if (!allowed.has(entry.requiredRole)) return false;
    if (!q) return true;
    return entry.title.toLowerCase().includes(q) || entry.tags.some((t) => t.toLowerCase().includes(q));
  });
}

// --- K-10: Favourite tool palettes ---
export function loadFavouritePalette(storage?: Pick<Storage, "getItem"> | null): readonly string[] {
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
    const raw = store?.getItem(FAVOURITE_PALETTE_STORAGE_KEY);
    if (!raw) return ["Run", "Area", "Count"];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every((x) => typeof x === "string") ? parsed : ["Run", "Area", "Count"];
  } catch {
    return ["Run", "Area", "Count"];
  }
}

export function saveFavouritePalette(tools: readonly string[], storage?: Pick<Storage, "setItem"> | null): boolean {
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
    if (!store) return false;
    store.setItem(FAVOURITE_PALETTE_STORAGE_KEY, JSON.stringify([...tools]));
    return true;
  } catch {
    return false;
  }
}

// --- K-11: Library Change Control ---
export type LibraryPayloadValue = string | number | boolean;

export interface MasterLibraryRecord {
  readonly id: string;
  readonly name: string;
  readonly unit: AssemblyLibraryItem["unit"];
  readonly revision: string;
  readonly payload: Readonly<Record<string, LibraryPayloadValue>>;
}

export interface LibraryInstanceRecord {
  readonly instanceId: string;
  readonly masterId: string;
  readonly pinnedRevision: string;
  readonly snapshot: Readonly<Record<string, LibraryPayloadValue>>;
  readonly status: "current" | "pending-review" | "pinned";
}

export interface FieldDiff {
  readonly field: string;
  readonly before: LibraryPayloadValue | null;
  readonly after: LibraryPayloadValue | null;
}

export interface StagedMasterUpdate {
  readonly masterId: string;
  readonly fromRevision: string;
  readonly toRevision: string;
  readonly diffs: readonly FieldDiff[];
  readonly affectedInstances: readonly LibraryInstanceRecord[];
}

export function stageMasterLibraryUpdate(
  previousMaster: MasterLibraryRecord,
  nextMaster: MasterLibraryRecord,
  instances: readonly LibraryInstanceRecord[],
): StagedMasterUpdate {
  if (previousMaster.id !== nextMaster.id) {
    throw new Error(
      `Cannot stage master library update across mismatched master IDs ("${previousMaster.id}" vs "${nextMaster.id}").`,
    );
  }
  if (!nextMaster.revision.trim() || nextMaster.revision === previousMaster.revision) {
    throw new Error(
      `Master "${nextMaster.id}" next revision ("${nextMaster.revision}") must be non-empty and differ from "${previousMaster.revision}".`,
    );
  }

  const diffs: FieldDiff[] = [];
  if (previousMaster.unit !== nextMaster.unit) {
    diffs.push({
      field: "unit",
      before: previousMaster.unit,
      after: nextMaster.unit,
    });
  }

  const payloadKeys = new Set([
    ...Object.keys(previousMaster.payload),
    ...Object.keys(nextMaster.payload),
  ]);
  for (const key of payloadKeys) {
    const hasBefore = Object.prototype.hasOwnProperty.call(previousMaster.payload, key);
    const hasAfter = Object.prototype.hasOwnProperty.call(nextMaster.payload, key);
    const before = hasBefore ? previousMaster.payload[key] : null;
    const after = hasAfter ? nextMaster.payload[key] : null;
    if (!Object.is(before, after)) {
      diffs.push({ field: key, before, after });
    }
  }
  diffs.sort((a, b) => (a.field < b.field ? -1 : a.field > b.field ? 1 : 0));

  const affectedInstances: LibraryInstanceRecord[] = instances
    .filter((inst) => inst.masterId === nextMaster.id && inst.pinnedRevision !== nextMaster.revision)
    .map((inst) => ({
      instanceId: inst.instanceId,
      masterId: inst.masterId,
      pinnedRevision: inst.pinnedRevision,
      snapshot: structuredClone(inst.snapshot),
      status: "pending-review" as const,
    }));

  return {
    masterId: nextMaster.id,
    fromRevision: previousMaster.revision,
    toRevision: nextMaster.revision,
    diffs,
    affectedInstances,
  };
}

export function applyMasterUpdateDecision(
  instances: readonly LibraryInstanceRecord[],
  staged: StagedMasterUpdate,
  decisions: Readonly<Record<string, "accept" | "keep-pinned">>,
  nextMaster: MasterLibraryRecord,
): readonly LibraryInstanceRecord[] {
  if (staged.masterId !== nextMaster.id) {
    throw new Error(
      `Staged update masterId "${staged.masterId}" does not match nextMaster id "${nextMaster.id}".`,
    );
  }
  if (staged.toRevision !== nextMaster.revision) {
    throw new Error(
      `Staged update toRevision "${staged.toRevision}" does not match nextMaster revision "${nextMaster.revision}".`,
    );
  }

  return instances.map((inst) => {
    if (inst.masterId !== staged.masterId || inst.pinnedRevision === nextMaster.revision) {
      return {
        ...inst,
        snapshot: structuredClone(inst.snapshot),
      };
    }
    const decision = decisions[inst.instanceId];
    if (decision === "accept") {
      return {
        instanceId: inst.instanceId,
        masterId: inst.masterId,
        pinnedRevision: nextMaster.revision,
        snapshot: structuredClone(nextMaster.payload),
        status: "current" as const,
      };
    }
    return {
      instanceId: inst.instanceId,
      masterId: inst.masterId,
      pinnedRevision: inst.pinnedRevision,
      snapshot: structuredClone(inst.snapshot),
      status: "pinned" as const,
    };
  });
}

// --- K-12: Content Provenance & Licensing ---
export type LicenseClass = "open" | "internal-only" | "licensed-restricted";

export interface LicensedLibraryItem {
  readonly id: string;
  readonly title: string;
  readonly licenseClass: LicenseClass;
  readonly attribution: string;
  readonly originUri: string;
}

export interface RedistributionResult {
  readonly ok: boolean;
  readonly exported: readonly LicensedLibraryItem[];
  readonly refused: readonly (LicensedLibraryItem & { readonly reason: string })[];
  readonly error: string | null;
}

export function evaluateRedistributionPackage(
  items: readonly LicensedLibraryItem[],
  options?: {
    readonly excludeRestricted?: boolean;
    readonly explicitPermitIds?: readonly string[];
  },
): RedistributionResult {
  const permitSet = new Set(options?.explicitPermitIds ?? []);
  const excludeRestricted = options?.excludeRestricted === true;

  const exported: LicensedLibraryItem[] = [];
  const refused: (LicensedLibraryItem & { readonly reason: string })[] = [];

  for (const item of items) {
    const isPermitted = item.licenseClass === "open" || permitSet.has(item.id);
    if (isPermitted) {
      exported.push(item);
    } else {
      refused.push({
        ...item,
        reason: `License class "${item.licenseClass}" prohibits external redistribution without explicit permit (attribution: ${item.attribution}; origin: ${item.originUri}).`,
      });
    }
  }

  if (refused.length > 0 && !excludeRestricted) {
    const summary = refused
      .map(
        (r) =>
          `${r.id} (${r.licenseClass}; attribution: ${r.attribution}; origin: ${r.originUri})`,
      )
      .join("; ");
    return {
      ok: false,
      exported: [],
      refused,
      error: `Redistribution blocked: ${summary}.`,
    };
  }

  return {
    ok: true,
    exported,
    refused,
    error: null,
  };
}

// --- K-14: Organization Template Portability ---
export interface TemplateDependency {
  readonly kind: "classification" | "property-set" | "assembly";
  readonly id: string;
  readonly requiredRevision?: string;
}

export interface AvailableDependency {
  readonly kind: TemplateDependency["kind"];
  readonly id: string;
  readonly revision: string;
}

export interface OrgTemplateBundle {
  readonly schema: "xray.org-template-bundle/v1";
  readonly templateId: string;
  readonly templateName: string;
  readonly revision: string;
  readonly dependencies: readonly TemplateDependency[];
  readonly entryIds: readonly string[];
}

export interface TemplateImportReport {
  readonly ok: boolean;
  readonly missingDependencies: readonly (TemplateDependency & { readonly reason: string })[];
  readonly conflictingIds: readonly string[];
  readonly importedCount: number;
  readonly error: string | null;
}

export function validateAndImportTemplateBundle(
  bundle: OrgTemplateBundle,
  existingIds: Iterable<string>,
  availableDependencies: readonly AvailableDependency[],
  options?: { readonly allowOverwriteIds?: readonly string[] },
): TemplateImportReport {
  if (bundle.schema !== "xray.org-template-bundle/v1") {
    return {
      ok: false,
      missingDependencies: [],
      conflictingIds: [],
      importedCount: 0,
      error: `Unsupported bundle schema "${String((bundle as { schema?: unknown }).schema)}". Expected "xray.org-template-bundle/v1".`,
    };
  }

  const availableMap = new Map<string, AvailableDependency>();
  for (const dep of availableDependencies) {
    availableMap.set(`${dep.kind}::${dep.id}`, dep);
  }

  const missingDependencies: (TemplateDependency & { readonly reason: string })[] = [];
  for (const dep of bundle.dependencies) {
    const match = availableMap.get(`${dep.kind}::${dep.id}`);
    if (!match) {
      missingDependencies.push({
        ...dep,
        reason: "Missing dependency",
      });
    } else if (dep.requiredRevision !== undefined && match.revision !== dep.requiredRevision) {
      missingDependencies.push({
        ...dep,
        reason: `Revision mismatch (required ${dep.requiredRevision}, available ${match.revision})`,
      });
    }
  }

  const existingSet = new Set(existingIds);
  const overwriteSet = new Set(options?.allowOverwriteIds ?? []);
  const conflictingIds: string[] = [];
  for (const id of bundle.entryIds) {
    if (existingSet.has(id) && !overwriteSet.has(id)) {
      conflictingIds.push(id);
    }
  }

  if (missingDependencies.length > 0 || conflictingIds.length > 0) {
    const parts: string[] = [];
    if (missingDependencies.length > 0) {
      parts.push(
        `dependencies failed (${missingDependencies.map((d) => `${d.kind}:${d.id} - ${d.reason}`).join("; ")})`,
      );
    }
    if (conflictingIds.length > 0) {
      parts.push(`conflicting IDs already exist (${conflictingIds.join(", ")})`);
    }
    return {
      ok: false,
      missingDependencies,
      conflictingIds,
      importedCount: 0,
      error: `Template bundle import blocked: ${parts.join("; ")}.`,
    };
  }

  return {
    ok: true,
    missingDependencies: [],
    conflictingIds: [],
    importedCount: bundle.entryIds.length,
    error: null,
  };
}
