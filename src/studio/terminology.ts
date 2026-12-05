export const TERMINOLOGY_STORAGE_KEY = "xray.terminology.v1";
export const TERMINOLOGY_CHANGED_EVENT = "xray.terminology.changed";

export type TerminologyProfileId =
  | "standard"
  | "quantity-surveying"
  | "site-builder"
  | "us-north-america";

export type TerminologyKey =
  | "drawings"
  | "takeoff"
  | "design"
  | "visualise"
  | "estimate"
  | "checks"
  | "run"
  | "priceBook"
  | "quote";

export interface TerminologyProfile {
  readonly id: TerminologyProfileId;
  readonly label: string;
  readonly region: string;
  readonly detail: string;
  readonly terms: Readonly<Record<TerminologyKey, string>>;
}

export const TERMINOLOGY_KEYS: readonly TerminologyKey[] = [
  "drawings",
  "takeoff",
  "design",
  "visualise",
  "estimate",
  "checks",
  "run",
  "priceBook",
  "quote",
];

export const TERMINOLOGY_PROFILES: readonly TerminologyProfile[] = [
  {
    id: "standard",
    label: "Standard (AU/NZ)",
    region: "Australia & New Zealand",
    detail: "Default X-Ray workspace terminology (Drawings, Takeoff, Estimate, Price books, Quote).",
    terms: {
      drawings: "Drawings",
      takeoff: "Takeoff",
      design: "Design",
      visualise: "Visualise",
      estimate: "Estimate",
      checks: "Checks",
      run: "Run",
      priceBook: "Price books",
      quote: "Quote",
    },
  },
  {
    id: "quantity-surveying",
    label: "Commercial QS",
    region: "AU / UK / NZ Commercial",
    detail: "Quantity surveying terminology (Tender drawings, Measurement & QTO, Cost plan & BOQ, Rate library).",
    terms: {
      drawings: "Tender drawings",
      takeoff: "Measurement & QTO",
      design: "Design",
      visualise: "3D Model",
      estimate: "Cost plan & BOQ",
      checks: "Audit & checks",
      run: "Linear measure",
      priceBook: "Rate library",
      quote: "Tender summary",
    },
  },
  {
    id: "site-builder",
    label: "Trade & Site",
    region: "Field & Trade Contractors",
    detail: "Plain trade terminology (Plans, Site measure, Materials & quote, Supplier rates).",
    terms: {
      drawings: "Plans",
      takeoff: "Site measure",
      design: "Layout",
      visualise: "3D View",
      estimate: "Materials & quote",
      checks: "Sign-off checks",
      run: "Fence / wall run",
      priceBook: "Supplier rates",
      quote: "Customer quote",
    },
  },
  {
    id: "us-north-america",
    label: "North America (US/CA)",
    region: "United States & Canada",
    detail: "North American estimating terminology (Blueprints, Visualize, Estimate & bid, Cost books, Bid proposal).",
    terms: {
      drawings: "Blueprints",
      takeoff: "Takeoff",
      design: "Design",
      visualise: "Visualize",
      estimate: "Estimate & bid",
      checks: "QA checks",
      run: "Linear run",
      priceBook: "Cost books",
      quote: "Bid proposal",
    },
  },
];

export function isTerminologyProfileId(value: unknown): value is TerminologyProfileId {
  return typeof value === "string" && TERMINOLOGY_PROFILES.some((p) => p.id === value);
}

export function getTerminologyProfile(id: TerminologyProfileId | string | null | undefined): TerminologyProfile {
  return TERMINOLOGY_PROFILES.find((p) => p.id === id) ?? TERMINOLOGY_PROFILES[0];
}

export function term(profileId: TerminologyProfileId, key: TerminologyKey): string {
  return getTerminologyProfile(profileId).terms[key];
}

export function loadTerminologyProfile(storage?: Pick<Storage, "getItem"> | null): TerminologyProfileId {
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
    const raw = store?.getItem(TERMINOLOGY_STORAGE_KEY);
    return isTerminologyProfileId(raw) ? raw : "standard";
  } catch {
    return "standard";
  }
}

export function saveTerminologyProfile(
  profileId: TerminologyProfileId,
  storage?: Pick<Storage, "setItem"> | null,
): boolean {
  if (!isTerminologyProfileId(profileId)) return false;
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
    if (!store) return false;
    store.setItem(TERMINOLOGY_STORAGE_KEY, profileId);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(TERMINOLOGY_CHANGED_EVENT, { detail: profileId }));
    }
    return true;
  } catch {
    return false;
  }
}
