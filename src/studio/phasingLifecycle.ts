export interface StripOutItem {
  readonly id: string;
  readonly description: string;
  readonly workStream: "demolition" | "new-work";
  readonly category: "disposal" | "salvage" | "hazardous" | "new-supply";
  readonly netQuantity: number;
  readonly unit: "m2" | "m3" | "kg" | "ea";
  readonly bulkingFactor?: number;
  readonly hazmatType?: "asbestos" | "lead-paint" | "smf" | "none";
  readonly allowancePerUnitAud: number;
}

export interface UnitSubtotal {
  readonly category: StripOutItem["category"];
  readonly unit: StripOutItem["unit"];
  readonly netQuantity: number;
  readonly bulkedQuantity: number;
  readonly allowanceAud: number;
}

export interface DemolitionStripOutReport {
  readonly demolitionLines: readonly StripOutItem[];
  readonly newWorkLines: readonly StripOutItem[];
  readonly disposalLines: readonly StripOutItem[];
  readonly salvageLines: readonly StripOutItem[];
  readonly hazardousLines: readonly StripOutItem[];
  readonly unitSubtotals: readonly UnitSubtotal[];
  readonly totalsAud: {
    readonly disposal: number;
    readonly salvage: number;
    readonly hazardous: number;
    readonly totalDemolition: number;
    readonly newWork: number;
  };
  readonly warnings: readonly string[];
}

export interface LegacyInterfaceProfile {
  readonly tieInId: string;
  readonly location: string;
  readonly manufacturer: string;
  readonly profileCode: string;
  readonly heightMm: number;
  readonly thicknessMm: number;
  readonly finish: string;
  readonly status: "active" | "discontinued";
}

export interface CandidateReplacementProfile {
  readonly sku: string;
  readonly manufacturer: string;
  readonly profileCode: string;
  readonly heightMm: number;
  readonly thicknessMm: number;
  readonly finish: string;
  readonly adapterCode?: string;
}

export interface InterfaceMatchReport {
  readonly tieInId: string;
  readonly location: string;
  readonly matchStatus: "exact-match" | "substituted-with-disclosure";
  readonly legacyStatus: "active" | "discontinued";
  readonly mismatches: readonly string[];
  readonly disclosureMessage: string;
  readonly adapterRequired: string | null;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * PH-02: Demolition, salvage, hazardous strip-out, and new-work schedule builder.
 * Separates workstreams, preserves unit-keyed subtotals without cross-unit summation,
 * and enforces hazmat classification boundaries.
 */
export function buildDemolitionStripOutSchedule(
  items: readonly StripOutItem[],
): DemolitionStripOutReport {
  const demolitionLines: StripOutItem[] = [];
  const newWorkLines: StripOutItem[] = [];
  const disposalLines: StripOutItem[] = [];
  const salvageLines: StripOutItem[] = [];
  const hazardousLines: StripOutItem[] = [];

  const subtotalMap = new Map<
    string,
    {
      category: StripOutItem["category"];
      unit: StripOutItem["unit"];
      netQuantity: number;
      bulkedQuantity: number;
      allowanceAud: number;
    }
  >();

  let disposalTotal = 0;
  let salvageTotal = 0;
  let hazardousTotal = 0;
  let newWorkTotal = 0;

  for (const item of items) {
    if (!item.id.trim() || !item.description.trim()) {
      throw new Error("Strip-out item requires non-empty id and description.");
    }
    if (!Number.isFinite(item.netQuantity) || item.netQuantity <= 0) {
      throw new Error(
        `Strip-out item "${item.id}": netQuantity must be a positive finite number.`,
      );
    }
    if (!Number.isFinite(item.allowancePerUnitAud) || item.allowancePerUnitAud < 0) {
      throw new Error(
        `Strip-out item "${item.id}": allowancePerUnitAud must be a non-negative finite number.`,
      );
    }
    const bulking = item.bulkingFactor ?? 1;
    if (!Number.isFinite(bulking) || bulking < 1) {
      throw new Error(
        `Strip-out item "${item.id}": bulkingFactor must be finite and >= 1.`,
      );
    }

    if (item.workStream === "demolition" && item.category === "new-supply") {
      throw new Error(
        `Strip-out item "${item.id}": demolition workStream cannot use category "new-supply".`,
      );
    }
    if (
      item.workStream === "new-work" &&
      (item.category === "disposal" ||
        item.category === "salvage" ||
        item.category === "hazardous")
    ) {
      throw new Error(
        `Strip-out item "${item.id}": new-work workStream cannot use demolition category "${item.category}".`,
      );
    }

    const hasHazmat = Boolean(item.hazmatType && item.hazmatType !== "none");
    if (item.category === "hazardous" && !hasHazmat) {
      throw new Error(
        `Strip-out item "${item.id}": hazardous category requires hazmatType != "none".`,
      );
    }
    if ((item.category !== "hazardous" || item.workStream === "new-work") && hasHazmat) {
      throw new Error(
        `Strip-out item "${item.id}": non-hazardous or new-work item cannot specify hazmatType "${item.hazmatType}".`,
      );
    }

    const bulkedQuantity = round4(item.netQuantity * bulking);
    const allowanceAud = round2(item.netQuantity * item.allowancePerUnitAud);
    const cloned: StripOutItem = { ...item };

    if (item.workStream === "demolition") {
      demolitionLines.push(cloned);
    } else {
      newWorkLines.push(cloned);
    }

    if (item.category === "disposal") {
      disposalLines.push(cloned);
      disposalTotal = round2(disposalTotal + allowanceAud);
    } else if (item.category === "salvage") {
      salvageLines.push(cloned);
      salvageTotal = round2(salvageTotal + allowanceAud);
    } else if (item.category === "hazardous") {
      hazardousLines.push(cloned);
      hazardousTotal = round2(hazardousTotal + allowanceAud);
    } else {
      newWorkTotal = round2(newWorkTotal + allowanceAud);
    }

    const key = `${item.category}::${item.unit}`;
    const existing = subtotalMap.get(key);
    if (existing) {
      existing.netQuantity = round4(existing.netQuantity + item.netQuantity);
      existing.bulkedQuantity = round4(existing.bulkedQuantity + bulkedQuantity);
      existing.allowanceAud = round2(existing.allowanceAud + allowanceAud);
    } else {
      subtotalMap.set(key, {
        category: item.category,
        unit: item.unit,
        netQuantity: round4(item.netQuantity),
        bulkedQuantity,
        allowanceAud,
      });
    }
  }

  const unitSubtotals: UnitSubtotal[] = Array.from(subtotalMap.values());
  const warnings: string[] = [];

  if (items.length === 0) {
    warnings.push("No demolition strip-out or new-work items supplied.");
  }
  if (hazardousLines.length > 0) {
    warnings.push(
      "Hazardous material strip-out requires licensed removal and tracked disposal manifests.",
    );
  }

  const unitsPerCategory = new Map<string, Set<string>>();
  for (const sub of unitSubtotals) {
    const set = unitsPerCategory.get(sub.category) ?? new Set<string>();
    set.add(sub.unit);
    unitsPerCategory.set(sub.category, set);
  }
  for (const [category, units] of unitsPerCategory.entries()) {
    if (units.size > 1) {
      warnings.push(
        `Category "${category}" spans multiple units (${Array.from(units).join(", ")}); subtotals remain separated by unit.`,
      );
    }
  }

  return {
    demolitionLines,
    newWorkLines,
    disposalLines,
    salvageLines,
    hazardousLines,
    unitSubtotals,
    totalsAud: {
      disposal: disposalTotal,
      salvage: salvageTotal,
      hazardous: hazardousTotal,
      totalDemolition: round2(disposalTotal + salvageTotal + hazardousTotal),
      newWork: newWorkTotal,
    },
    warnings,
  };
}

/**
 * PH-03: Existing interface & tie-in matching against candidate replacement profiles.
 * Discloses discontinued legacy status, dimensional/finish mismatches, and adaptor needs.
 */
export function matchExistingInterface(
  legacy: LegacyInterfaceProfile,
  candidate: CandidateReplacementProfile,
): InterfaceMatchReport {
  if (
    !legacy.tieInId.trim() ||
    !legacy.location.trim() ||
    !legacy.manufacturer.trim() ||
    !legacy.profileCode.trim() ||
    !legacy.finish.trim()
  ) {
    throw new Error("Legacy interface profile requires non-empty identity and finish fields.");
  }
  if (
    !candidate.sku.trim() ||
    !candidate.manufacturer.trim() ||
    !candidate.profileCode.trim() ||
    !candidate.finish.trim()
  ) {
    throw new Error("Candidate replacement profile requires non-empty identity and finish fields.");
  }
  if (
    !Number.isFinite(legacy.heightMm) ||
    legacy.heightMm <= 0 ||
    !Number.isFinite(legacy.thicknessMm) ||
    legacy.thicknessMm <= 0
  ) {
    throw new Error("Legacy heightMm and thicknessMm must be positive finite numbers.");
  }
  if (
    !Number.isFinite(candidate.heightMm) ||
    candidate.heightMm <= 0 ||
    !Number.isFinite(candidate.thicknessMm) ||
    candidate.thicknessMm <= 0
  ) {
    throw new Error("Candidate heightMm and thicknessMm must be positive finite numbers.");
  }

  const mismatches: string[] = [];

  if (legacy.manufacturer.trim() !== candidate.manufacturer.trim()) {
    mismatches.push(
      `Manufacturer changed: ${legacy.manufacturer} -> ${candidate.manufacturer}`,
    );
  }
  if (legacy.profileCode.trim() !== candidate.profileCode.trim()) {
    mismatches.push(
      `Profile changed: ${legacy.profileCode} -> ${candidate.profileCode}`,
    );
  }
  if (Math.abs(legacy.heightMm - candidate.heightMm) > 1e-6) {
    const delta = round2(candidate.heightMm - legacy.heightMm);
    const sign = delta > 0 ? "+" : "";
    mismatches.push(
      `Height mismatch: ${legacy.heightMm} mm vs ${candidate.heightMm} mm (${sign}${delta} mm)`,
    );
  }
  if (Math.abs(legacy.thicknessMm - candidate.thicknessMm) > 1e-6) {
    mismatches.push(
      `Thickness mismatch: ${legacy.thicknessMm} mm vs ${candidate.thicknessMm} mm`,
    );
  }
  if (legacy.finish.trim() !== candidate.finish.trim()) {
    mismatches.push(`Finish changed: ${legacy.finish} -> ${candidate.finish}`);
  }

  if (legacy.status === "discontinued" || mismatches.length > 0) {
    const adapterRequired =
      candidate.adapterCode && candidate.adapterCode.trim().length > 0
        ? candidate.adapterCode.trim()
        : "Custom transition flashing / adaptor bracket required";

    const statusTag =
      legacy.status === "discontinued" ? "discontinued legacy profile" : "active legacy profile";
    const diffSummary =
      mismatches.length > 0
        ? mismatches.join("; ")
        : "Legacy tooling discontinued; replacement stock required.";

    return {
      tieInId: legacy.tieInId,
      location: legacy.location,
      matchStatus: "substituted-with-disclosure",
      legacyStatus: legacy.status,
      mismatches,
      disclosureMessage: `Substituted ${statusTag} "${legacy.manufacturer} ${legacy.profileCode}" at ${legacy.location} with "${candidate.sku}": ${diffSummary}. Adaptor: ${adapterRequired}.`,
      adapterRequired,
    };
  }

  return {
    tieInId: legacy.tieInId,
    location: legacy.location,
    matchStatus: "exact-match",
    legacyStatus: legacy.status,
    mismatches: [],
    disclosureMessage: `Exact active profile match for "${legacy.manufacturer} ${legacy.profileCode}" (${candidate.sku}) at ${legacy.location}.`,
    adapterRequired: null,
  };
}
