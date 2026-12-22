import { useMemo, useState } from "react";
import type { ArchitectProject } from "./model.ts";
import { roofSupportWarnings } from "./geometry.ts";
import { detectClashes } from "./clashCheck.ts";
import { projectToClashBoxes } from "./clashBoxes.ts";

export { projectToClashBoxes };

export function ClashCheckPanel({
  project,
  onSelectClash,
}: {
  project: ArchitectProject;
  onSelectClash?: (ids: string[]) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [clearanceText, setClearanceText] = useState("100");
  const clearanceMm = Number(clearanceText);
  const validClearance = Number.isFinite(clearanceMm) && clearanceMm >= 0;
  // #159: On large multi-storey designs (> 100 walls + columns), defer O(N^2) pairwise clash checks until the panel is opened so edits commit in < 150 ms.
  const clashElementCount = project.walls.length + (project.columns?.length ?? 0);
  const shouldComputeClashes = validClearance && (isOpen || clashElementCount <= 100);

  const report = useMemo(() => {
    if (!shouldComputeClashes) return null;
    return detectClashes(projectToClashBoxes(project), { hardToleranceMm: 1, clearanceMm });
  }, [project, clearanceMm, shouldComputeClashes]);

  const roofWarnings = useMemo(() => roofSupportWarnings(project), [project]);

  return (
    <details
      className="arch-clash-check"
      data-clash-check-panel="true"
      onToggle={(e) => setIsOpen(e.currentTarget.open)}
    >
      <summary>
        Clash &amp; clearance check
        {report
          ? ` (${report.hardCount} hard, ${report.clearanceCount} clearance${roofWarnings.length ? `, ${roofWarnings.length} roof support` : ""})`
          : !isOpen && clashElementCount > 100
            ? ` (${clashElementCount} elements · open to check${roofWarnings.length ? `, ${roofWarnings.length} roof support` : ""})`
            : ""}
      </summary>
      <div className="arch-clash-body">
        <p>
          Checks model walls and structural columns for true hard overlaps (&gt; 1 mm) and clearance violations without duplicating pairs. Valid L-corners, T-junctions, planned partition crossings, hosted openings, and slab-under-wall bearing contacts are excluded.
        </p>
        <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span>Clearance threshold (mm)</span>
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
        {roofWarnings.length > 0 && (
          <div role="alert" data-testid="clash-roof-warnings" style={{ margin: "8px 0", padding: "8px 10px", borderRadius: "8px", border: "1px solid #d97706", background: "#fffbeb", color: "#92400e" }}>
            {roofWarnings.map((rw) => (
              <p key={rw.roofId} style={{ margin: "2px 0" }}>
                <strong>Unsupported roof warning:</strong> {rw.message}{" "}
                {onSelectClash && (
                  <button type="button" onClick={() => onSelectClash([rw.roofId])}>
                    Select roof
                  </button>
                )}
              </p>
            ))}
          </div>
        )}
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
                    {onSelectClash && <th>Inspect</th>}
                  </tr>
                </thead>
                <tbody>
                  {report.findings.map((f) => (
                    <tr
                      key={f.pairKey}
                      data-clash-pair={f.pairKey}
                      data-clash-kind={f.kind}
                      style={{ cursor: onSelectClash ? "pointer" : undefined }}
                      onClick={() => onSelectClash?.([f.elementAId, f.elementBId])}
                    >
                      <td>{f.kind === "hard" ? "Hard clash" : "Clearance"}</td>
                      <td>{f.elementALabel}</td>
                      <td>{f.elementBLabel}</td>
                      <td>
                        {f.kind === "hard"
                          ? `${f.penetrationMm} mm overlap`
                          : `${f.clearanceGapMm} mm gap (< ${f.requiredClearanceMm} mm)`}
                      </td>
                      {onSelectClash && (
                        <td>
                          <button type="button" onClick={(e) => { e.stopPropagation(); onSelectClash([f.elementAId, f.elementBId]); }}>
                            Zoom to pair
                          </button>
                        </td>
                      )}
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
