import type { EngineeringDisciplineId } from "../engineering/EngineeringStudio3D";
import type { JurisdictionCode } from "../engineering/standardsLawPack";

export const DEMO_TOUR_ACTION_EVENT = "xray:demo-tour-action";
export const OPEN_TAKEOFF_PACK_EVENT = "xray:open-takeoff-pack";

export type DemoTourAction =
  | { type: "navigate-building"; buildingId: "crown-wharf" | "caroline" | "ruffles"; jurisdiction?: JurisdictionCode }
  | { type: "building-control"; wireframe?: boolean; cutaway?: boolean; explode?: boolean; roof?: boolean; selectCategory?: string; scrollTo?: "stage" | "takeoff" | "standards"; jurisdiction?: JurisdictionCode }
  | { type: "navigate-discipline"; discipline: EngineeringDisciplineId; jurisdiction?: JurisdictionCode; commercialSub?: "J" | "W" | "O" }
  | { type: "engineering-control"; style?: "solid" | "xray" | "wireframe"; camera?: "iso" | "plan" | "side"; highRiseStoreys?: number; highRiseCutawayPct?: number; highRiseSlice?: number; highRiseSprinklers?: boolean; jurisdiction?: JurisdictionCode; commercialSub?: "J" | "W" | "O"; scrollTo?: "stage" | "drawing" | "takeoff" | "standards" }
  | { type: "navigate-worksheet"; worksheet: "electrical" | "fire" | "structural" | "plumbing" | "hvac" | "roofing" | "quantity-surveying" }
  | { type: "open-takeoff-pack"; jurisdiction?: JurisdictionCode; section?: string };

export function isEngineerDemoMode(): boolean {
  if (import.meta.env.VITE_ENGINEER_DEMO === "1") return true;
  if (typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    if (params.get("demo") === "1") return true;
  }
  return false;
}

export function isUploadDisabled(): boolean {
  if (import.meta.env.VITE_DISABLE_UPLOADS === "1") return true;
  if (isEngineerDemoMode()) return true;
  if (typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    if (params.get("noUpload") === "1") return true;
  }
  return false;
}

export function dispatchDemoTourAction(action: DemoTourAction): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<DemoTourAction>(DEMO_TOUR_ACTION_EVENT, { detail: action }));
}

export function dispatchOpenTakeoffPack(jurisdiction?: JurisdictionCode, section?: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<{ jurisdiction?: JurisdictionCode; section?: string }>(OPEN_TAKEOFF_PACK_EVENT, {
      detail: { jurisdiction, section },
    }),
  );
}
