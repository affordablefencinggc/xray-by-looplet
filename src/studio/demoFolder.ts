/**
 * Virtual "Demo" folder tab state (isolated from real customer projects & storage registries).
 *
 * Pre-made Engineering 3D examples and Reference 3D models live inside this sandboxed folder tab
 * so customer jobs stay clean and sample models never enter customer quotes, BOM, or exports.
 */

export const DEMO_FOLDER_DISMISSED_KEY = "xray:demo-folder-dismissed:v1";

export const DEMO_FOLDER_ISOLATION_NOTE =
  "Isolated from customer projects and excluded from customer quotes, BOM, and exports.";

export const DEMO_FOLDER_GATE_COPY =
  "Pre-made Engineering 3D and Reference 3D examples live in the Demo folder tab so customer jobs stay clean and isolated from sample data.";

export const DEMO_REFERENCE_MODELS = [
  { id: "crown-wharf", label: "Tower Demo" },
  { id: "caroline", label: "Caroline's Residence" },
  { id: "ruffles", label: "Ruffles house (prepared sample)" },
] as const;

type ReadableStorage = Pick<Storage, "getItem">;
type WritableStorage = Pick<Storage, "setItem" | "removeItem">;

export function readDemoFolderDismissed(storage?: ReadableStorage | null): boolean {
  try {
    return storage?.getItem(DEMO_FOLDER_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeDemoFolderDismissed(
  dismissed: boolean,
  storage?: WritableStorage | null,
): boolean {
  if (!storage) return false;
  try {
    if (dismissed) storage.setItem(DEMO_FOLDER_DISMISSED_KEY, "1");
    else storage.removeItem(DEMO_FOLDER_DISMISSED_KEY);
    return true;
  } catch {
    return false;
  }
}
