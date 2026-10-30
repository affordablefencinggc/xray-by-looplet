import type { ArchitectProject } from "./model";

/**
 * C-01, C-02: the polyline and spline editor was a section of the drawing column, under the Layers and Coordinates panels, while the inspector beside the plan said "Design settings" for a selected
 * polyline or spline. It is part of the right-hand inspector now (DraftingEditor, mounted by ArchitectInspector under a heading that names the curve), where every other selected object is edited.
 *
 * The workspace still mounts this component in the drawing column and it shows nothing. ArchitectWorkspace.tsx is listed by six ticked register rows (C-03, C-04, C-09, C-14, T-07 and T-12), so
 * taking the mount out would expire them for no change in behaviour: delete the mount, and this file, the next time the workspace is edited for another reason.
 */
export function DraftingInspector(_props: { project: ArchitectProject; selected: string | null; onChange: (next: ArchitectProject) => boolean; disabled?: boolean }): null {
  return null;
}
