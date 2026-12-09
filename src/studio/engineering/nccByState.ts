export type AuStateOrNz = "VIC" | "QLD" | "NSW" | "SA" | "TAS" | "WA" | "NT" | "ACT" | "NZ";

export type NccJurisdictionOption = Readonly<{
  code: AuStateOrNz;
  label: string;
  jurisdictionName: string;
  country: "Australia" | "New Zealand";
}>;

export const NCC_JURISDICTION_OPTIONS: readonly NccJurisdictionOption[] = [
  { code: "QLD", label: "Queensland (QLD)", jurisdictionName: "Queensland, Australia", country: "Australia" },
  { code: "NSW", label: "New South Wales (NSW)", jurisdictionName: "New South Wales, Australia", country: "Australia" },
  { code: "VIC", label: "Victoria (VIC)", jurisdictionName: "Victoria, Australia", country: "Australia" },
  { code: "SA", label: "South Australia (SA)", jurisdictionName: "South Australia, Australia", country: "Australia" },
  { code: "TAS", label: "Tasmania (TAS)", jurisdictionName: "Tasmania, Australia", country: "Australia" },
  { code: "WA", label: "Western Australia (WA)", jurisdictionName: "Western Australia, Australia", country: "Australia" },
  { code: "NT", label: "Northern Territory (NT)", jurisdictionName: "Northern Territory, Australia", country: "Australia" },
  { code: "ACT", label: "Australian Capital Territory (ACT)", jurisdictionName: "Australian Capital Territory, Australia", country: "Australia" },
  { code: "NZ", label: "New Zealand (NZBC)", jurisdictionName: "New Zealand", country: "New Zealand" },
];

export interface NccEditionResolution {
  readonly jurisdiction: AuStateOrNz;
  readonly jurisdictionLabel: string;
  readonly jurisdictionName: string;
  readonly country: "Australia" | "New Zealand";
  readonly referenceDateIso: string;
  readonly codeLabel: string;
  readonly editionYear: "2022" | "2025";
  readonly effectiveFromIso: string;
  readonly transitionDateIso: string | null;
  readonly transitionNote: string;
  readonly stateVariations: string;
  readonly authorityPathway: string;
  readonly sourceNote: string;
  readonly disclaimer: string;
  readonly referenceAidSummary: string;
}

export const NCC_REFERENCE_DISCLAIMER =
  "Reference aid only — does not verify compliance or statutory approval.";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeReferenceDateIso(referenceDateIso?: string | null): string {
  const trimmed = (referenceDateIso ?? "").trim();
  if (ISO_DATE_RE.test(trimmed)) return trimmed;
  return new Date().toISOString().slice(0, 10);
}

export function isAuStateOrNz(value: unknown): value is AuStateOrNz {
  return typeof value === "string" && NCC_JURISDICTION_OPTIONS.some((item) => item.code === value);
}

/**
 * Sourced, dated lookup returning the applicable NCC or NZBC edition reference for a given
 * Australian state/territory or New Zealand and project/approval reference date (YYYY-MM-DD).
 * Reference aid only — does not verify compliance or statutory approval.
 */
export function resolveNccEdition(
  jurisdiction: AuStateOrNz,
  referenceDateIso?: string | null,
): NccEditionResolution {
  const dateIso = normalizeReferenceDateIso(referenceDateIso);
  const option = NCC_JURISDICTION_OPTIONS.find((item) => item.code === jurisdiction) ?? NCC_JURISDICTION_OPTIONS[0];

  if (jurisdiction === "VIC") {
    const on2025 = dateIso >= "2026-05-01";
    const codeLabel = on2025 ? "NCC 2025" : "NCC 2022";
    const editionYear = on2025 ? "2025" : "2022";
    const effectiveFromIso = on2025 ? "2026-05-01" : "2023-05-01";
    const transitionNote = on2025
      ? "Victoria adopted NCC 2025 from 2026-05-01 (transitional building permit provisions may apply for earlier lodgements in Victoria, Australia)."
      : "Victoria used NCC 2022 Vol 1 & Vol 2 (Amendment 1 May 2025 & Amendment 2) prior to 2026-05-01, transitioning to NCC 2025 on 2026-05-01 in Victoria, Australia.";
    const stateVariations =
      "Victorian Building Authority (VBA) state variations, 7-star NatHERS / Whole-of-Home thermal provisions, and BESS sustainability requirements (Victoria, Australia).";
    const authorityPathway =
      "Registered Building Surveyor (Private or Municipal Council) Building Permit in Victoria, Australia.";
    const sourceNote =
      "Source: ABCB NCC 2025 adoption schedule & VBA / Building Regulations 2018 transition notices (Victoria, Australia; effective 2026-05-01).";
    return {
      jurisdiction,
      jurisdictionLabel: option.label,
      jurisdictionName: option.jurisdictionName,
      country: option.country,
      referenceDateIso: dateIso,
      codeLabel,
      editionYear,
      effectiveFromIso,
      transitionDateIso: "2026-05-01",
      transitionNote,
      stateVariations,
      authorityPathway,
      sourceNote,
      disclaimer: NCC_REFERENCE_DISCLAIMER,
      referenceAidSummary: `${NCC_REFERENCE_DISCLAIMER} ${codeLabel} (${option.jurisdictionName}, reference date ${dateIso}). ${transitionNote} ${stateVariations} Authority pathway: ${authorityPathway}`,
    };
  }

  if (jurisdiction === "QLD" || jurisdiction === "NSW" || jurisdiction === "SA" || jurisdiction === "TAS") {
    const on2025 = dateIso >= "2027-05-01";
    const codeLabel = on2025 ? "NCC 2025" : "NCC 2022";
    const editionYear = on2025 ? "2025" : "2022";
    const effectiveFromIso = on2025 ? "2027-05-01" : "2023-05-01";
    const stateNotes: Record<"QLD" | "NSW" | "SA" | "TAS", { variations: string; pathway: string; source: string }> = {
      QLD: {
        variations: "Queensland Development Code (QDC) mandatory parts & cyclonic wind-region overlays where applicable (Queensland, Australia).",
        pathway: "QBCC-licensed Building Certifier & Local Government referral in Queensland, Australia.",
        source: "Source: ABCB NCC 2025 adoption schedule & Queensland Department of Housing / Building Codes transition timetable (NCC 2022 until 2027-05-01, Queensland, Australia).",
      },
      NSW: {
        variations: "NSW BASIX (SEPP Sustainable Buildings 2022), NSW NCC 2022 state variations & Bush Fire Prone Land requirements (New South Wales, Australia).",
        pathway: "Registered Building Certifier (Construction / Development Approval) via NSW Planning Portal (New South Wales, Australia).",
        source: "Source: ABCB NCC 2025 adoption schedule & NSW Fair Trading / Department of Planning transition timetable (NCC 2022 until 2027-05-01, New South Wales, Australia).",
      },
      SA: {
        variations: "South Australia Minister's Specifications & PlanSA NCC 2022 state variations (South Australia, Australia).",
        pathway: "Accredited Professional (Building) / Local Council under the Planning, Development and Infrastructure Act 2016 (South Australia, Australia).",
        source: "Source: ABCB NCC 2025 adoption schedule & PlanSA building rules transition schedule (NCC 2022 until 2027-05-01, South Australia, Australia).",
      },
      TAS: {
        variations: "Tasmania Director's Determinations & CBOS NCC 2022 state variations (Tasmania, Australia).",
        pathway: "Licensed Building Surveyor & Permit Authority (Council) under the Building Act 2016 (Tasmania, Australia).",
        source: "Source: ABCB NCC 2025 adoption schedule & CBOS Tasmania building code transition schedule (NCC 2022 until 2027-05-01, Tasmania, Australia).",
      },
    };
    const detail = stateNotes[jurisdiction];
    const transitionNote = on2025
      ? `${option.jurisdictionName} scheduled transition from NCC 2022 to NCC 2025 effective 2027-05-01 (confirm state gazettal and transitional permit cut-off dates).`
      : `${option.jurisdictionName} remains on NCC 2022 Vol 1 & Vol 2 (Amendment 1 May 2025 & Amendment 2) until 2027-05-01, when NCC 2025 is scheduled.`;
    return {
      jurisdiction,
      jurisdictionLabel: option.label,
      jurisdictionName: option.jurisdictionName,
      country: option.country,
      referenceDateIso: dateIso,
      codeLabel,
      editionYear,
      effectiveFromIso,
      transitionDateIso: "2027-05-01",
      transitionNote,
      stateVariations: detail.variations,
      authorityPathway: detail.pathway,
      sourceNote: detail.source,
      disclaimer: NCC_REFERENCE_DISCLAIMER,
      referenceAidSummary: `${NCC_REFERENCE_DISCLAIMER} ${codeLabel} (${option.jurisdictionName}, reference date ${dateIso}). ${transitionNote} ${detail.variations} Authority pathway: ${detail.pathway}`,
    };
  }

  if (jurisdiction === "WA" || jurisdiction === "NT" || jurisdiction === "ACT") {
    const on2025 = dateIso >= "2027-05-01";
    const codeLabel = on2025 ? "NCC 2025" : "NCC 2022";
    const editionYear = on2025 ? "2025" : "2022";
    const effectiveFromIso = on2025 ? "2027-05-01" : "2023-05-01";
    const territoryNotes: Record<"WA" | "NT" | "ACT", { variations: string; pathway: string; source: string }> = {
      WA: {
        variations: "Western Australia Building Regulations 2012 transitional exemptions for selected NCC 2022 livable housing & 7-star provisions (Western Australia, Australia).",
        pathway: "Permit Authority (Local Government) & Registered Building Surveyor Design Sign-Off (Western Australia, Australia).",
        source: "Source: ABCB & WA DMIRS Building and Energy NCC 2022 / NCC 2025 adoption schedule (NCC 2022 until 2027-05-01, Western Australia, Australia).",
      },
      NT: {
        variations: "Northern Territory NCC 2022 Schedule 1 variations & cyclonic Region C wind provisions (Northern Territory, Australia).",
        pathway: "Northern Territory Registered Building Certifier under the Building Act 1993 (Northern Territory, Australia).",
        source: "Source: ABCB & NT Building Advisory Services NCC 2022 / NCC 2025 adoption schedule (NCC 2022 until 2027-05-01, Northern Territory, Australia).",
      },
      ACT: {
        variations: "Australian Capital Territory NCC 2022 Appendix variations under the Building Act 2004 (Australian Capital Territory, Australia).",
        pathway: "Licensed Building Certifier & Access Canberra building approval pathway (Australian Capital Territory, Australia).",
        source: "Source: ABCB & ACT Environment, Planning and Sustainable Development Directorate NCC 2022 / NCC 2025 schedule (NCC 2022 until 2027-05-01, Australian Capital Territory, Australia).",
      },
    };
    const detail = territoryNotes[jurisdiction];
    const transitionNote = on2025
      ? `${option.jurisdictionName} scheduled NCC 2025 transition from 2027-05-01 (confirm local Building Regulations gazettal before lodging).`
      : `${option.jurisdictionName} references NCC 2022 Vol 1 & Vol 2 (Amendment 1 May 2025 & Amendment 2) until 2027-05-01, subject to local transitional regulations.`;
    return {
      jurisdiction,
      jurisdictionLabel: option.label,
      jurisdictionName: option.jurisdictionName,
      country: option.country,
      referenceDateIso: dateIso,
      codeLabel,
      editionYear,
      effectiveFromIso,
      transitionDateIso: "2027-05-01",
      transitionNote,
      stateVariations: detail.variations,
      authorityPathway: detail.pathway,
      sourceNote: detail.source,
      disclaimer: NCC_REFERENCE_DISCLAIMER,
      referenceAidSummary: `${NCC_REFERENCE_DISCLAIMER} ${codeLabel} (${option.jurisdictionName}, reference date ${dateIso}). ${transitionNote} ${detail.variations} Authority pathway: ${detail.pathway}`,
    };
  }

  // New Zealand (NZBC)
  const transitionNote =
    "New Zealand Building Code (NZBC) Clauses B1, B2, D1, E2/AS1 (4th Edition July 2025), G4, G7 & H1 (5th Edition), with NZS 3604:2011, NZS 4121:2001 & NZS 4223 (New Zealand).";
  const stateVariations =
    "Earthquake zone, wind zone & H1 climate zone determinations under NZS 3604:2011 and NZBC Clause H1 (New Zealand).";
  const authorityPathway =
    "Territorial Authority / Building Consent Authority (BCA) Building Consent & LBP Design Record of Work (New Zealand).";
  const sourceNote =
    "Source: MBIE New Zealand Building Code (NZBC) Acceptable Solutions & Verification Methods (E2/AS1 4th Edition July 2025, New Zealand).";
  return {
    jurisdiction: "NZ",
    jurisdictionLabel: option.label,
    jurisdictionName: option.jurisdictionName,
    country: option.country,
    referenceDateIso: dateIso,
    codeLabel: "NZBC (E2/AS1 4th Ed July 2025)",
    editionYear: "2025",
    effectiveFromIso: "2025-07-01",
    transitionDateIso: null,
    transitionNote,
    stateVariations,
    authorityPathway,
    sourceNote,
    disclaimer: NCC_REFERENCE_DISCLAIMER,
    referenceAidSummary: `${NCC_REFERENCE_DISCLAIMER} New Zealand Building Code (NZBC, reference date ${dateIso}). ${transitionNote} Authority pathway: ${authorityPathway}`,
  };
}

export type ProjectNccSelection = {
  jurisdiction: AuStateOrNz;
  referenceDateIso: string;
};

export function nccSelectionStorageKey(projectId: string): string {
  return `xray:ncc-jurisdiction:v1:${projectId}`;
}

export function readProjectNccSelection(
  projectId: string,
  storage: Pick<Storage, "getItem"> | null = typeof localStorage === "undefined" ? null : localStorage,
): ProjectNccSelection {
  const fallback: ProjectNccSelection = {
    jurisdiction: "QLD",
    referenceDateIso: normalizeReferenceDateIso(null),
  };
  if (!storage || !projectId) return fallback;
  try {
    const raw = storage.getItem(nccSelectionStorageKey(projectId));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ProjectNccSelection>;
    return {
      jurisdiction: isAuStateOrNz(parsed.jurisdiction) ? parsed.jurisdiction : fallback.jurisdiction,
      referenceDateIso: normalizeReferenceDateIso(parsed.referenceDateIso),
    };
  } catch {
    return fallback;
  }
}

export function writeProjectNccSelection(
  projectId: string,
  selection: ProjectNccSelection,
  storage: Pick<Storage, "setItem"> | null = typeof localStorage === "undefined" ? null : localStorage,
): boolean {
  if (!storage || !projectId) return false;
  try {
    storage.setItem(
      nccSelectionStorageKey(projectId),
      JSON.stringify({
        jurisdiction: selection.jurisdiction,
        referenceDateIso: normalizeReferenceDateIso(selection.referenceDateIso),
      }),
    );
    return true;
  } catch {
    return false;
  }
}
