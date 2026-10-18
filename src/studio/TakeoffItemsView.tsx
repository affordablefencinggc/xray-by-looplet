import { useState, type FormEvent } from "react";
import type { QuantityOrigin, TakeoffItem } from "./domain.ts";
import type {
  MeasurementEntityType,
  MeasurementKind,
  TakeoffItemDraft,
  TakeoffMeasurement,
  TakeoffTotals,
} from "./takeoffItems.ts";
import type { TakeoffSourceTarget } from "./takeoffSourceLink.ts";

const KIND_LABEL: Record<MeasurementKind, string> = { length: "Length (m)", area: "Area (m²)", count: "Count (ea)" };
const ENTITY_LABEL: Record<MeasurementEntityType, string> = {
  run: "Run", sketch: "Trace", area: "Area", gate: "Gate", marker: "Marker", perimeter: "Perimeter",
};
const ORIGIN_LABEL: Record<QuantityOrigin, string> = {
  manual: "Manual",
  assistant: "AI assistant",
  model: "Model-linked",
  mixed: "Mixed origins",
  unrecorded: "Origin not recorded",
};
const ORIGIN_DETAIL: Record<QuantityOrigin, string> = {
  manual: "Created in Measure.",
  assistant: "Created by the assistant trace tool.",
  model: "Derived from an explicitly associated model part.",
  mixed: "Combined from different creation origins.",
  unrecorded: "Older record; origin was not saved. None is assumed.",
};

function format(quantity: number, unit: string): string {
  return unit === "ea" ? String(Math.round(quantity)) : quantity.toFixed(2);
}

export type TakeoffItemsViewProps = {
  items: readonly TakeoffItem[];
  totals: TakeoffTotals;
  measurements: readonly TakeoffMeasurement[];
  sourceLinks: ReadonlyMap<string, TakeoffSourceTarget>;
  drawingName: string;
  sourceNavigationStatus: string;
  error: string | null;
  onAdd: (draft: TakeoffItemDraft) => void;
  onUpdate: (id: string, patch: Partial<Pick<TakeoffItem, "name" | "wastePercent">>) => void;
  onRemove: (id: string) => void;
  onAssign: (entityType: MeasurementEntityType, entityId: string, itemId: string | null) => void;
  onOpenSource: (target: TakeoffSourceTarget) => void;
  onExport: () => void;
  onExportEvidence: () => void;
  onDismissError: () => void;
};

/**
 * Name what is being taken off, assign measurements to it, and read the totals by
 * sheet. Everything shown is derived by takeoffItems.ts from the same authority
 * as the rest of the studio; this view adds nothing of its own.
 */
export function TakeoffItemsView(props: TakeoffItemsViewProps) {
  const { items, totals, measurements, sourceLinks, drawingName, sourceNavigationStatus, error } = props;
  const [name, setName] = useState("");
  const [kind, setKind] = useState<MeasurementKind>("length");
  const [waste, setWaste] = useState("0");

  function submit(event: FormEvent) {
    event.preventDefault();
    props.onAdd({ name, kind, wastePercent: Number(waste) });
    setName("");
  }

  const originCounts = (Object.keys(ORIGIN_LABEL) as QuantityOrigin[]).map((origin) => ({
    origin,
    count: measurements.filter((measurement) => (measurement.quantityOrigin ?? "unrecorded") === origin).length,
  }));

  return (
    <section className="takeoff-items" aria-label="Takeoff items">
      <header>
        <h2>Takeoff items</h2>
        <p>Name what you are taking off, then assign measurements to it. Totals are for {drawingName}.</p>
      </header>

      {error && (
        <div className="integrity-notice" role="alert">
          <strong>Not changed</strong>
          <span>{error}</span>
          <button type="button" className="pill" onClick={props.onDismissError}>Dismiss</button>
        </div>
      )}

      {sourceNavigationStatus && <p className="takeoff-source-status" role="status">{sourceNavigationStatus}</p>}

      <section className="takeoff-origin-summary" aria-label="Quantity origin key">
        <h3>Quantity origins</h3>
        <p>Each measurement shows how its geometry was first created. Origin is not approval. Model quantities are excluded until a verified model-part association exists.</p>
        <ul>{originCounts.map(({ origin, count }) => <li key={origin}><span>{ORIGIN_LABEL[origin]}</span><strong>{count}</strong></li>)}</ul>
      </section>

      <form className="takeoff-item-form" onSubmit={submit} aria-label="Add a takeoff item">
        <label>
          <span>Item name</span>
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} placeholder="e.g. Boundary fence" />
        </label>
        <label>
          <span>Measures</span>
          <select value={kind} onChange={(event) => setKind(event.target.value as MeasurementKind)}>
            {(Object.keys(KIND_LABEL) as MeasurementKind[]).map((option) => (
              <option key={option} value={option}>{KIND_LABEL[option]}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Waste %</span>
          <input type="number" min={0} max={100} step={0.5} value={waste} onChange={(event) => setWaste(event.target.value)} />
        </label>
        <button type="submit" className="pill-dark" disabled={!name.trim()}>Add item</button>
      </form>

      {items.length === 0 ? (
        <p className="takeoff-items-empty">No items yet. Add one, then assign measurements to see totals by sheet.</p>
      ) : (
        <table className="takeoff-items-table">
          <caption className="sr-only">Quantities by item</caption>
          <thead>
            <tr><th>Item</th><th>By sheet</th><th>Quantity</th><th>With waste</th><th><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            {totals.items.map((total) => (
              <tr key={total.item.id}>
                <td>
                  <ItemNameField item={total.item} onCommit={(value) => props.onUpdate(total.item.id, { name: value })} />
                  <small>{KIND_LABEL[total.item.kind]} · {total.measurements} {total.measurements === 1 ? "measurement" : "measurements"}</small>
                </td>
                <td>
                  {total.bySheet.length === 0
                    ? <span className="takeoff-muted">Nothing counted yet</span>
                    : total.bySheet.map((row) => (
                        <span key={row.sheet} className="takeoff-sheet-quantity">
                          Sheet {row.sheet + 1}: {format(row.quantity, total.unit)} {total.unit}
                        </span>
                      ))}
                  {total.uncounted > 0 && (
                    <span className="takeoff-warning">{total.uncounted} not counted yet (see below)</span>
                  )}
                </td>
                <td className="takeoff-number"><strong>{format(total.quantity, total.unit)}</strong> {total.unit}</td>
                <td className="takeoff-number">
                  <strong>{format(total.orderQuantity, total.unit)}</strong> {total.unit}
                  <label className="takeoff-waste">
                    <span className="sr-only">Waste percent for {total.item.name}</span>
                    <input
                      type="number" min={0} max={100} step={0.5} defaultValue={total.item.wastePercent}
                      key={`${total.item.id}:${total.item.wastePercent}`}
                      onBlur={(event) => {
                        const value = Number(event.target.value);
                        if (value !== total.item.wastePercent) props.onUpdate(total.item.id, { wastePercent: value });
                      }}
                    />%
                  </label>
                </td>
                <td>
                  <button type="button" className="pill" onClick={() => props.onRemove(total.item.id)} aria-label={`Remove ${total.item.name}`}>Remove</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {totals.uncounted.length > 0 && (
        <div className="integrity-notice" role="status">
          <strong>Assigned but not counted</strong>
          <span>
            {totals.uncounted.map((measurement) => `${measurement.label}: ${measurement.reason ?? "cannot be measured yet"}`).join(" · ")}
          </span>
        </div>
      )}

      <section aria-label="Measurements on this drawing">
        <h3>Measurements on this drawing</h3>
        {measurements.length === 0 ? (
          <p className="takeoff-items-empty">Nothing measured yet. Runs, traces, areas and gates appear here to assign.</p>
        ) : (
          <table className="takeoff-items-table">
            <thead><tr><th>Measurement</th><th>Sheet</th><th>Quantity</th><th>Item</th><th>Source</th></tr></thead>
            <tbody>
              {measurements.map((measurement) => {
                const compatible = items.filter((item) => item.kind === measurement.kind);
                const sourceTarget = sourceLinks.get(`${measurement.entityType}:${measurement.entityId}`);
                const origin = measurement.quantityOrigin ?? "unrecorded";
                return (
                  <tr key={`${measurement.entityType}:${measurement.entityId}`}>
                    <td>
                      {measurement.label} <small>{ENTITY_LABEL[measurement.entityType]}</small>
                      <span className={`takeoff-origin-badge takeoff-origin-${origin}`} aria-label={`Origin: ${ORIGIN_LABEL[origin]}`} title={ORIGIN_DETAIL[origin]}>
                        {ORIGIN_LABEL[origin]}
                      </span>
                      <small>{ORIGIN_DETAIL[origin]}</small>
                    </td>
                    <td>{measurement.sheet + 1}</td>
                    <td className="takeoff-number">
                      {measurement.quantity === null
                        ? <span className="takeoff-warning" title={measurement.reason ?? undefined}>not counted</span>
                        : <>{format(measurement.quantity, measurement.unit)} {measurement.unit}</>}
                    </td>
                    <td>
                      <select
                        aria-label={`Item for ${measurement.label}`}
                        value={measurement.itemId ?? ""}
                        onChange={(event) => props.onAssign(measurement.entityType, measurement.entityId, event.target.value || null)}
                      >
                        <option value="">Not assigned</option>
                        {compatible.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                      </select>
                    </td>
                    <td className="takeoff-source-cell">
                      {sourceTarget ? <>
                        <button
                          type="button"
                          className="takeoff-source-link"
                          aria-label={`Open source page ${sourceTarget.sheet + 1} region for ${measurement.label}`}
                          onClick={() => props.onOpenSource(sourceTarget)}
                        >Open region</button>
                        <small>Page {sourceTarget.sheet + 1} · current verified revision</small>
                      </> : <span className="takeoff-muted">Source revision unavailable</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {totals.unassigned.length > 0 && items.length > 0 && (
          <p className="takeoff-muted">
            {totals.unassigned.length} {totals.unassigned.length === 1 ? "measurement is" : "measurements are"} not assigned to an item yet.
          </p>
        )}
      </section>

      <footer>
        <button type="button" className="pill" onClick={props.onExport} disabled={items.length === 0 && measurements.length === 0}>
          Download summary CSV
        </button>
        <button type="button" className="pill" onClick={props.onExportEvidence} disabled={items.length === 0 && measurements.length === 0}>
          Download evidence CSV
        </button>
        <span className="takeoff-muted">
          Lengths are in metres, areas in square metres, counts in each; waste is added when ordering. The evidence export includes individual measurements and only verified source regions; model-part IDs are not inferred.
        </span>
      </footer>
    </section>
  );
}

/** Rename in place; commits when the field loses focus or Enter is pressed. */
function ItemNameField({ item, onCommit }: { item: TakeoffItem; onCommit: (value: string) => void }) {
  const [value, setValue] = useState(item.name);
  const commit = () => {
    if (value.trim() && value.trim() !== item.name) onCommit(value);
    else setValue(item.name);
  };
  return (
    <input
      className="takeoff-item-name"
      aria-label={`Name of ${item.name}`}
      value={value}
      maxLength={120}
      onChange={(event) => setValue(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => { if (event.key === "Enter") (event.target as HTMLInputElement).blur(); }}
    />
  );
}

