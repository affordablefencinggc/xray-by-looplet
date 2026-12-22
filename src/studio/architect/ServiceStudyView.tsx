import { useState } from "react";
import { routeChanges, routeLength, type ServiceBook, type ServiceChange } from "./serviceBook.ts";
import { serviceColours } from "./serviceRouteGeometry.ts";
import { serviceTrades } from "./serviceRouting.ts";
import type { SavedStudy } from "./serviceStudy.ts";

const fmt = (n?: number) => n === undefined ? "—" : n.toLocaleString("en-AU");
const signed = (n: number) => (n > 0 ? "+" : "") + fmt(n);
export function RouteComparison({ before, after, apply, cancel, stale = false }: {
  before: SavedStudy | null; after: SavedStudy | null; apply: () => void; cancel: () => void; stale?: boolean;
}) {
  const delta = routeLength(after) - routeLength(before);
  return <div className="sr-comparison">
    <strong>{after ? "Review proposed routes" : "Remove the saved set?"}</strong>
    <p>{before ? `${fmt(routeLength(before))} mm → ${fmt(routeLength(after))} mm · ${signed(delta)} mm` :
      `${after?.routes.length} new routes · ${fmt(routeLength(after))} mm`}{stale && " · Previous routes refer to earlier geometry."}</p>
    <table aria-label="Changes in millimetres"><thead><tr><th>Route</th><th>Saved</th><th>Proposed</th><th>Δ mm</th></tr></thead>
      <tbody>{routeChanges(before, after).map(r => <tr key={r.id}><th>{r.id} · {r.state}</th>
        <td>{fmt(r.before)}</td><td>{fmt(r.after)}</td><td>{signed(r.delta)}</td></tr>)}</tbody></table>
    <p>{after ? "Save these draft paths with this project on this device. No quote or takeoff changes." :
      "This removes the routes from the project. Undo routes restores the set."} One route edit can be undone.</p>
    <div className="sr-actions"><button type="button" className="sr-calculate" onClick={apply}>{after ? "Save routes to project" : "Remove saved routes"}</button>
      <button type="button" onClick={cancel}>Cancel</button></div>
  </div>;
}

export function SavedRouteSet({ book, current, apply, restore, viewInDesign }: {
  book: ServiceBook;
  current: boolean;
  apply: (change: ServiceChange) => void;
  restore: () => void;
  viewInDesign: () => void;
}) {
  const [remove, setRemove] = useState(false);
  const study = book.current;
  return <section className="sr-saved" data-saved-routes={study ? current ? "current" : "review" : "none"}>
    <div className="sr-saved-header"><strong>{study
      ? `${current ? "Saved" : "Historical"} · ${study.routes.length} routes · ${fmt(routeLength(study))} mm`
      : book.copiedInputs ? "Copied inputs · calculate against this design" : "No saved routes"}</strong>
      {study && <span>Source design revision {study.sourceRevision}</span>}</div>
    {study && !current && <p role="alert">Design geometry changed. Historical paths are hidden in 3D. Check the input coordinates and calculate again.</p>}
    {study && <div className="sr-chips">{study.routes.map(r => <details key={r.id}>
      <summary><i style={{ background: serviceColours[r.trade] }} />{r.id} · {serviceTrades[r.trade]} · {fmt(r.lengthMm)} mm</summary>
      <div>Size {r.size.join(" × ")} mm · {r.bends} {r.bends === 1 ? "bend" : "bends"}</div>
      <ol>{r.points.map((p,i) => <li key={i}>{p.join(", ")} mm</li>)}</ol>
    </details>)}</div>}
    <div className="sr-actions">
      {study && current && <button type="button" onClick={viewInDesign}>Show in Design 3D</button>}
      {study && <button type="button" onClick={restore}>Reload saved inputs</button>}
      {book.next && <button type="button" onClick={() => apply({kind: book.next!})}>{book.next === "undo" ? "Undo routes" : "Redo routes"}</button>}
      {study && !remove && <button type="button" onClick={() => setRemove(true)}>Remove set…</button>}
    </div>
    {study && remove && <RouteComparison before={study} after={null} apply={() => apply({kind: "remove"})} cancel={() => setRemove(false)} />}
  </section>;
}
