import { industryDraftIds, type IndustryDraftId } from "./draftStorage.ts";

/**
 * The industry worksheets, by the names a person types. The Estimate screen keeps them in one closed section; the command list finds each by name, and the section
 * opens on the worksheet the person last used or asked for.
 */
export const INDUSTRY_WORKSHEETS: readonly { id: IndustryDraftId; label: string; keywords: string }[] = [
  { id: "roofing", label: "Roofing", keywords: "roof roofing areas pitch sheeting gutters" },
  { id: "hvac", label: "HVAC duct material", keywords: "hvac duct ductwork air conditioning mechanical ventilation" },
  { id: "quantity-surveying", label: "Quantity classification", keywords: "quantity surveying qs classification bill of quantities" },
  { id: "residential-building", label: "Residential building", keywords: "residential building house site survey excavation underground services stages" },
  { id: "plumbing", label: "Plumbing and drainage", keywords: "plumbing drainage hydraulic water stormwater gas sewer" },
  { id: "electrical", label: "Electrical", keywords: "electrical electrician voltage drop load schedule switchboard board lighting circuit earthing solar charging" },
  { id: "structural", label: "Structural", keywords: "structural structure member schedule steel timber beam" },
  { id: "construction", label: "Construction", keywords: "construction rfi submittal inspection daily report punch list permits" },
  { id: "fire", label: "Fire", keywords: "fire sprinkler hydrant protection" },
];

export const INDUSTRY_CHOICE_KEY = "xray:industry-worksheet:v1";
export const OPEN_WORKSHEET_EVENT = "xray:open-worksheet";
export type IndustryChoice = { industry: IndustryDraftId; open: boolean };
type StorageLike = Pick<Storage, "getItem" | "setItem">;

const isIndustry = (value: unknown): value is IndustryDraftId => typeof value === "string" && (industryDraftIds as readonly string[]).includes(value);

/** The worksheet last used and whether its section was open; anything damaged or unknown is ignored. */
export function readIndustryChoice(storage: Pick<Storage, "getItem"> | undefined): IndustryChoice | null {
  try {
    const raw = storage?.getItem(INDUSTRY_CHOICE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as { industry?: unknown; open?: unknown };
    return value && isIndustry(value.industry) ? { industry: value.industry, open: value.open === true } : null;
  } catch { return null; }
}

/** False when the choice could not be saved; the section still works for this visit. */
export function writeIndustryChoice(storage: StorageLike | undefined, choice: IndustryChoice): boolean {
  try {
    if (!storage || !isIndustry(choice.industry)) return false;
    storage.setItem(INDUSTRY_CHOICE_KEY, JSON.stringify({ industry: choice.industry, open: choice.open }));
    return true;
  } catch { return false; }
}

/**
 * Asks for a worksheet to be shown: the choice is saved (so a section that is not on screen yet opens on it when it appears) and an event tells a section that is.
 */
export function requestWorksheet(industry: IndustryDraftId, storage: StorageLike | undefined, target: Pick<EventTarget, "dispatchEvent"> | undefined): void {
  writeIndustryChoice(storage, { industry, open: true });
  try { target?.dispatchEvent(new CustomEvent(OPEN_WORKSHEET_EVENT, { detail: { industry } })); } catch { /* the saved choice still applies */ }
}
