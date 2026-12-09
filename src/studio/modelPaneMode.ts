export type ModelPaneMode = "source" | "building" | "engineering" | "universal";

/**
 * Which Visualise view opens first. Source-linked components exist only for CAD drawings, so a PDF
 * (or any drawing without them) opens on the building traced from its own plan instead of an empty
 * "No placed CAD components" page. A choice the user has made always wins.
 */
export function defaultModelPaneMode(
  drawingKind: string | null | undefined,
  userChoice: ModelPaneMode | null,
): ModelPaneMode {
  if (userChoice) return userChoice;
  return drawingKind === "dxf" ? "source" : "building";
}
