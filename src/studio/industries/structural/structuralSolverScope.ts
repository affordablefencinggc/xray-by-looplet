/** Capability of the modal implementation, independent of what a saved draft calls its asset. */
export const MODAL_SOLVER_ID = "fixed-base-lumped-shear-v1";

export const structuralAssetOptions = [
  { value: "shear-building", label: "One- or two-storey shear building" },
  { value: "bridge", label: "Bridge" },
  { value: "tank", label: "Tank" },
  { value: "tower", label: "Tower" },
  { value: "other", label: "Other specialty asset" },
] as const;

type ModalAssetScope =
  | { supported: true; solverId: typeof MODAL_SOLVER_ID; assetType: "shear-building" }
  | { supported: false; solverId: typeof MODAL_SOLVER_ID; reason: string };

export function checkModalAssetScope(assetType: unknown): ModalAssetScope {
  if (assetType === "shear-building") {
    return { supported: true, solverId: MODAL_SOLVER_ID, assetType };
  }
  const asset = structuralAssetOptions.find(option => option.value === assetType);
  const reason = asset
    ? `${asset.label} is outside this solver's scope. It models lateral translation in a fixed-base, one- or two-storey shear building.`
    : "Select a recognised asset type before calculating a modal study.";
  return { supported: false, solverId: MODAL_SOLVER_ID, reason };
}
