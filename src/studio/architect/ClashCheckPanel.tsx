import { useMemo, useState } from "react";
import type { ArchitectProject } from "./model";
import { detectClashes, type ClashBoxElement } from "./clashCheck";

function wallThickness(wall: ArchitectProject["walls"][number]): number {
  const sum = wall.layers.reduce((acc, layer) => acc + layer.thickness, 0);
  return sum > 0 ? sum : 100;
}

function pointsNear(a: readonly [number, number], b: readonly [number, number], tol = 2): boolean {
  return Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol;
}

export function projectToClashBoxes(project: ArchitectProject): ClashBoxElement[] {
  const levelZ = new Map<string, number>();
  for (const level of project.levels) levelZ.set(level.id, level.elevation);

  const walls = project.walls;
  return walls.map((wall) => {
    const halfT = wallThickness(wall) / 2;
    const baseZ = levelZ.get(wall.levelId) ?? 0;
    const connectedIds: string[] = [];
    for (const other of walls) {
      if (other.id === wall.id || other.levelId !== wall.levelId) continue;
      if (
        pointsNear(wall.a, other.a) ||
        pointsNear(wall.a, other.b) ||
        pointsNear(wall.b, other.a) ||
        pointsNear(wall.b, other.b)
      ) {
        connectedIds.push(other.id);
      }
    }
    return {
      id: wall.id,
      label: wall.name,
      category: "wall",
      minX: Math.min(wall.a[0], wall.b[0]) - halfT,
      maxX: Math.max(wall.a[0], wall.b[0]) + halfT,
      minY: Math.min(wall.a[1], wall.b[1]) - halfT,
      maxY: Math.max(wall.a[1], wall.b[1]) + halfT,
      minZ: baseZ,
      maxZ: baseZ + wall.height,
      connectedIds,
    };
  });
}

export function ClashCheckPanel({ project }: { project: ArchitectProject }) {
  const [clearanceText, setClearanceText] = useState("100");
  const clearanceMm = Number(clearanceText);
  const validClearance = Number.isFinite(clearanceMm) && clearanceMm >= 0;

  const report = useMemo(() => {
    if (!validClearance) return null;
    return detectClashes(projectToClashBoxes(project), { hardToleranceMm: 1, clearanceMm });
  }, [project, clearanceMm, validClearance]);

  return (
    <details className="arch-clash-check" data-clash-check-panel="true">
      <summary>
        Clash &amp; clearance check
        {report && ` (${report.hardCount} hard, ${report.clearanceCount} clearance)`}
      </summary>
      <div className="arch-clash-body">
        <p>
          Checks model walls for hard overlaps (&gt; 1 mm) and clearance violations without duplicating pairs. Walls meeting at a shared corner endpoint are excluded.
        </p>
        <label>
          Clearance threshold (mm)
          <input
            type="number"
            min={0}
            step={10}
            aria-label="Clearance threshold (mm)"
            value={clearanceText}
            onChange={(e) => setClearanceText(e.target.value)}
          />
        </label>
        {!validClearance && <p role="alert">Enter a non-negative clearance threshold in millimetres.</p>}
        {report && (
          <div
            data-clash-report="true"
            data-clash-checked={report.checkedElements}
            data-clash-hard-count={report.hardCount}
            data-clash-clearance-count={report.clearanceCount}
          >
            <p role="status">
              Checked {report.checkedElements} element{report.checkedElements === 1 ? "" : "s"}: {report.hardCount} hard clash{report.hardCount === 1 ? "" : "es"}, {report.clearanceCount} clearance clash{report.clearanceCount === 1 ? "" : "es"}.
            </p>
            {report.findings.length > 0 && (
              <table>
                <thead>
                  <tr>
                    <th>Kind</th>
                    <th>Element A</th>
                    <th>Element B</th>
                    <th>Measure</th>
                  </tr>
                </thead>
                <tbody>
                  {report.findings.map((f) => (
                    <tr key={f.pairKey} data-clash-pair={f.pairKey} data-clash-kind={f.kind}>
                      <td>{f.kind === "hard" ? "Hard clash" : "Clearance"}</td>
                      <td>{f.elementALabel}</td>
                      <td>{f.elementBLabel}</td>
                      <td>
                        {f.kind === "hard"
                          ? `${f.penetrationMm} mm overlap`
                          : `${f.clearanceGapMm} mm gap (< ${f.requiredClearanceMm} mm)`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </details>
  );
}
