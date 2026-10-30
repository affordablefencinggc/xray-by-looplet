import type { ArchitectProject, Point } from "./model";
import { cursorReadout } from "./coordinateSystems";

/**
 * The cursor position in the status bar (C-05): the design's own X and Y first, exactly as it has always read, then the world position when the project origin is set and the position in the
 * local origin picked for the readout. The same point is read in each system.
 */
export function CursorReadout({ project, cursor, localId }: { project: ArchitectProject; cursor: Point; localId?: string }) {
  return (
    <>
      {cursorReadout(project, cursor, localId).map((line) => (
        <span key={line.id} data-readout={line.id}>
          {line.id === "design" ? line.text : `${line.label}: ${line.text}`}
        </span>
      ))}
    </>
  );
}
