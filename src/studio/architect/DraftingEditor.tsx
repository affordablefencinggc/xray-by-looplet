import { useEffect, useState } from "react";
import type { ArchitectProject, Point } from "./model";
import {
  MAX_SPLINE_TOLERANCE, MIN_SPLINE_TOLERANCE, curveOf, insertPolylinePoint, insertSplinePoint, movePolylinePoint, moveSplinePoint, polylineLength, removePolylinePoint, removeSplinePoint, setPolylineClosed,
  setSplineTolerance, splineLength,
} from "./draftingCurves";
import "./draftingEditor.css";

const PAGE = 40;
const typed = (text: string) => (text.trim() === "" ? Number.NaN : Number(text));
const shown = (n: number) => String(Math.round(n * 1e6) / 1e6);
const millimetres = (n: number) => `${(Math.round(n * 10) / 10).toLocaleString("en-AU")} mm`;

/** One point: its two coordinates are typed in millimetres and taken when the field is left or Enter is pressed. */
function PointRow({ label, point, disabled, onMove, onInsert, onRemove, insertWord }: { label: string; point: Point; disabled: boolean; onMove: (to: Point) => void; onInsert: () => void; onRemove: () => void; insertWord: string }) {
  const [x, setX] = useState(shown(point[0])), [y, setY] = useState(shown(point[1]));
  useEffect(() => { setX(shown(point[0])); setY(shown(point[1])); }, [point[0], point[1]]);
  const take = () => { if (typed(x) !== point[0] || typed(y) !== point[1]) onMove([typed(x), typed(y)]); };
  const onKey = (event: React.KeyboardEvent) => { if (event.key === "Enter") { event.preventDefault(); take(); } };
  return (
    <li>
      <span className="arch-drafting-index">{label}</span>
      <label className="arch-field">X mm<input value={x} inputMode="decimal" disabled={disabled} aria-label={`${label} X mm`} onChange={(event) => setX(event.target.value)} onBlur={take} onKeyDown={onKey} /></label>
      <label className="arch-field">Y mm<input value={y} inputMode="decimal" disabled={disabled} aria-label={`${label} Y mm`} onChange={(event) => setY(event.target.value)} onBlur={take} onKeyDown={onKey} /></label>
      <button type="button" disabled={disabled} aria-label={`${insertWord} after ${label}`} onClick={onInsert}>Add after</button>
      <button type="button" disabled={disabled} aria-label={`Remove ${label}`} onClick={onRemove}>Remove</button>
    </li>
  );
}

/**
 * The selected polyline or spline (C-01, C-02): its points typed in millimetres, added after a point and taken out, a polyline closed or opened, a spline's tolerance. It shows nothing for any
 * other object. Every change is one undo step. It is part of the right-hand inspector, where every other selected object is edited (ArchitectInspector mounts it under the heading that names the
 * curve), so it has no heading of its own.
 */
export function DraftingEditor({ project, selected, onChange, disabled = false }: { project: ArchitectProject; selected: string | null; onChange: (next: ArchitectProject) => boolean; disabled?: boolean }) {
  const curve = curveOf(project, selected), poly = curve?.kind === "polyline" ? curve.object : undefined, spline = curve?.kind === "spline" ? curve.object : undefined;
  // The refusal is shown only while the design is the revision it was made against: an Undo, an import or an edit made elsewhere clears it.
  const [page, setPage] = useState(0), [message, setMessage] = useState<{ text: string; revision: number } | null>(null), [tolerance, setTolerance] = useState("");
  useEffect(() => { setPage(0); setMessage(null); }, [selected]);
  useEffect(() => { if (spline) setTolerance(shown(spline.tolerance)); }, [spline?.tolerance, selected]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!poly && !spline) return null;
  const id = (poly ?? spline)!.id, points = poly ? poly.points : spline!.controlPoints, noun = poly ? "polyline" : "spline", word = poly ? "Point" : "Control point";
  const from = Math.min(page * PAGE, Math.max(0, Math.floor((points.length - 1) / PAGE) * PAGE)), rows = points.slice(from, from + PAGE);

  /** Make the draft and commit it. A refusal by the rules (a point out of range, the least a polyline can have) is shown here; one by the workspace is shown where its errors are. */
  function run(make: () => ArchitectProject) {
    let next: ArchitectProject;
    try {
      next = make();
    } catch (failure) {
      setMessage({ text: failure instanceof Error ? failure.message : String(failure), revision: project.revision });
      return;
    }
    setMessage(onChange(next) ? null : { text: "The change was not made. The reason is shown with the drawing.", revision: project.revision });
  }

  return (
    <section className="arch-drafting" aria-label={`Selected ${noun}`} data-testid="drafting-inspector" data-kind={noun}>
      <p>
        {points.length} {poly ? "points" : "control points"} · {millimetres(poly ? polylineLength(poly) : splineLength(spline!))} long
        {poly ? (poly.closed ? " · closed" : " · open") : ` · cubic, within ${shown(spline!.tolerance)} mm`}
      </p>
      {message && message.revision === project.revision && <p role="alert" className="arch-drafting-message">{message.text}</p>}
      {poly && (
        <label className="arch-drafting-closed">
          <input type="checkbox" checked={poly.closed} disabled={disabled} onChange={(event) => run(() => setPolylineClosed(project, id, event.target.checked))} />
          Closed (the last point joins the first)
        </label>
      )}
      {spline && (
        <form className="arch-drafting-tolerance" onSubmit={(event) => { event.preventDefault(); run(() => setSplineTolerance(project, id, typed(tolerance))); }}>
          <label className="arch-field">
            Tolerance mm ({MIN_SPLINE_TOLERANCE} to {MAX_SPLINE_TOLERANCE})
            <input value={tolerance} inputMode="decimal" disabled={disabled} onChange={(event) => setTolerance(event.target.value)} />
          </label>
          <button type="submit" disabled={disabled}>Set tolerance</button>
        </form>
      )}
      <ol start={from + 1} className="arch-drafting-points">
        {rows.map((point, i) => {
          const index = from + i, label = `${word} ${index + 1}`;
          return (
            <PointRow
              key={`${id}-${index}`}
              label={label}
              point={point}
              disabled={disabled}
              insertWord={poly ? "Add a point" : "Add a control point"}
              onMove={(to) => run(() => (poly ? movePolylinePoint(project, id, index, to) : moveSplinePoint(project, id, index, to)))}
              onInsert={() => run(() => (poly ? insertPolylinePoint(project, id, index) : insertSplinePoint(project, id, index)))}
              onRemove={() => run(() => (poly ? removePolylinePoint(project, id, index) : removeSplinePoint(project, id, index)))}
            />
          );
        })}
      </ol>
      {points.length > PAGE && (
        <p className="arch-drafting-pager">
          <button type="button" disabled={from === 0} onClick={() => setPage(Math.max(0, from / PAGE - 1))}>Earlier points</button>
          <span>
            {word}s {from + 1} to {from + rows.length} of {points.length}
          </span>
          <button type="button" disabled={from + PAGE >= points.length} onClick={() => setPage(from / PAGE + 1)}>Later points</button>
        </p>
      )}
    </section>
  );
}
