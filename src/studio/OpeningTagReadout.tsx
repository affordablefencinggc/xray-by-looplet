import { openingTagLabel, type OpeningTagRow } from "./openingTagReadoutModel";
import "./openingTagReadout.css";

/** The tags the sheet prints, each beside the opening it sized, under the automatic 3D model. Nothing is shown when no tag sized an opening. */
export function OpeningTagReadout({ rows, onShowOnPlan }: { rows: readonly OpeningTagRow[]; onShowOnPlan: (row: OpeningTagRow) => void }) {
  if (rows.length === 0) return null;
  return (
    <div className="live-wireframe-notice opening-tag-readout" data-testid="live-trace-opening-tags">
      <p className="opening-tag-readout-head">
        <strong>Tags on this sheet and their openings</strong> ({rows.length}). Each tag is shown as the sheet prints it.
      </p>
      <ul>
        {rows.map((row) => (
          <li key={row.id} data-opening-id={row.id} data-opening-kind={row.kind}>
            <code className="opening-tag-text">{row.tag}</code>{" "}
            <span>{row.stated}</span> <span>{row.drawn}</span>{" "}
            <button type="button" className="pill" aria-label={`Show the opening tagged ${row.tag} on the plan`} onClick={() => onShowOnPlan(row)}>
              Show on plan
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The same tags on the 2D source outline, which draws no text of its own: each tag written where the sheet prints it, with a line to the opening it sized and that opening outlined.
 * Inside the outline's svg, in its page-point frame.
 */
export function OpeningTagPlanLabels({ rows, page, pageWidthPt }: { rows: readonly OpeningTagRow[]; page: number; pageWidthPt: number }) {
  const onPage = rows.filter((row) => row.page === page);
  if (onPage.length === 0) return null;
  return (
    <g className="opening-tag-plan-labels" data-testid="plan-opening-tags">
      {onPage.map((row) => {
        const label = openingTagLabel(row, pageWidthPt);
        const [x0, y0, x1, y1] = row.opening;
        return (
          <g key={row.id} data-opening-id={row.id}>
            <rect x={x0} y={y0} width={Math.max(x1 - x0, 1)} height={Math.max(y1 - y0, 1)} className="opening-tag-plan-opening" vectorEffect="non-scaling-stroke" />
            <line x1={label.line[0]} y1={label.line[1]} x2={label.line[2]} y2={label.line[3]} className="opening-tag-plan-leader" vectorEffect="non-scaling-stroke" />
            <text x={label.x} y={label.y} fontSize={label.size} textAnchor={label.anchor} className="opening-tag-plan-text">{row.tag}</text>
          </g>
        );
      })}
    </g>
  );
}
