import { emptyProject, validateProject, type ArchitectProject, type Point } from "./model.ts";
import {
  extendSegment,
  fillet,
  mirrorPoint,
  offsetSegment,
  trimSegment,
} from "./precision.ts";

/**
 * Synthetic C-09 fixture: one connected reference-line session that has been
 * offset, extended, trimmed, mirrored and filleted in sequence.
 *
 * The coordinates are invented millimetres. No customer plan, address, model
 * or source document is involved. The chain is:
 *
 *   stem -> base-left -> corner-h -> fillet arc -> corner-v -> top -> return
 *                                                                    -> mirror-return
 *
 * and one parallel offset line runs above base-left.
 */
export function connectedPrecisionFixture(projectId: string): ArchitectProject {
  const project = emptyProject(projectId);
  const levelId = project.levels[0].id;
  const line = (id: string, a: Point, b: Point) => ({ id, revision: 1, levelId, a, b });

  const baseLeft = line("base-left", [-8000, 0], [-4000, 0]);
  const cornerH = line("corner-h", [-4000, 0], [0, 0]);
  const cornerV = line("corner-v", [0, 0], [0, 3000]);
  const top = line("top", [0, 3000], [4000, 3000]);
  const returnLeg = line("return", [4000, 3000], [6000, 3000]);
  const stem = line("stem", [-8000, -3000], [-8000, -1000]);
  project.lines.push(baseLeft, cornerH, cornerV, top, returnLeg, stem);

  const offset = offsetSegment(baseLeft.a, baseLeft.b, 500);
  project.lines.push(line("offset-base", offset.a, offset.b));

  Object.assign(
    stem,
    extendSegment(stem.a, stem.b, baseLeft.a, baseLeft.b),
  );
  Object.assign(
    returnLeg,
    trimSegment(returnLeg.a, returnLeg.b, [5500, 2000], [5500, 4000], returnLeg.a),
  );
  const mirrorBoundaryA: Point = [5500, 0];
  const mirrorBoundaryB: Point = [5500, 1000];
  project.lines.push(
    line(
      "mirror-return",
      mirrorPoint(returnLeg.a, mirrorBoundaryA, mirrorBoundaryB),
      mirrorPoint(returnLeg.b, mirrorBoundaryA, mirrorBoundaryB),
    ),
  );

  const f = fillet(cornerH.a, cornerH.b, cornerV.a, cornerV.b, 800);
  Object.assign(cornerH, { a: f.a, b: f.b });
  Object.assign(cornerV, { a: f.c, b: f.d });
  project.arcs.push({
    id: "corner-arc",
    revision: 1,
    levelId,
    center: f.center,
    radius: f.radius,
    startAngle: f.startAngle,
    endAngle: f.endAngle,
    clockwise: f.clockwise,
  });

  project.name = "C-09 connected precision fixture";
  project.address = "";
  return validateProject(project);
}
