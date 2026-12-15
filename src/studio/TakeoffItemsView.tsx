import { useRef, useState, type FormEvent } from "react";
import { ScrollableTable } from "./ScrollableTable.tsx";
import { SQUARE_FOOT_M2, formatLength, formatQuantityWithUnit, parseArea, parseLength, useUnitSystem, type UnitSystem } from "./units.ts";
import type { QuantityOrigin, TakeoffItem, TakeoffModelPartAssociation } from "./domain.ts";
import type { PublishedSourceModel, SourceModelPartOption } from "./SourceModelPartsContext.tsx";
import type {
  MeasurementEntityType,
  MeasurementKind,
  TakeoffAreaBasis,
  TakeoffItemDraft,
  TakeoffMeasurement,
  TakeoffTotals,
} from "./takeoffItems.ts";
import { MARKER_DUPLICATE_DISTANCE, takeoffOverlapDisposition, type TakeoffOverlapDisposition } from "./takeoffOverlapReview.ts";
import type { TakeoffOverlapDecision } from "./domain.ts";
import type { TakeoffSourceTarget } from "./takeoffSourceLink.ts";
import type { ModelPartAssociationState } from "./takeoffModelPartAssociation.ts";
import type { CalibrationLineage } from "./calibrationRevision.ts";
import type { ClassificationRead, ClassificationReport, ItemClassificationState, TreeNode, UnitQuantity } from "./takeoffClassification.ts";
import type { BulkAssignPreview, BulkClassifyRow, MeasurementRef } from "./takeoffBulk.ts";
import type { GroupBreakdown, GroupField, ReclassifyChange, ReclassifyPreview } from "./takeoffTrades.ts";
import type { ItemAreaBasis } from "./takeoffAreaBasis.ts";
import type { PrintedAreaComparison } from "./drawingTitleBlockAudit.ts";
import type { ScaleZone } from "./scaleZones.ts";

/** T-06 words; kept here (not imported) so this view stays free of the takeoff rules, as its render test compiles it alone. */
const GROUP_NOUN: Record<GroupField, string> = { trade: "trade", workPackage: "work package" };
const NO_GROUP: Record<GroupField, string> = { trade: "No trade", workPackage: "No work package" };

const KIND_LABEL: Record<MeasurementKind, string> = { length: "Length (m)", area: "Area (m²)", count: "Count (ea)" };
/** U-11: the same kinds named in the unit the screen shows. */
const KIND_LABEL_IMPERIAL: Record<MeasurementKind, string> = { length: "Length (ft-in)", area: "Area (sq ft)", count: "Count (ea)" };
const kindLabel = (kind: MeasurementKind, units: UnitSystem) => (units === "imperial" ? KIND_LABEL_IMPERIAL : KIND_LABEL)[kind];
const NUMERIC_MAX_EXCLUSIVE = 1_000_000_000;
const PLAIN_NUMBER = /^-?(?:\d+\.?\d*|\.\d+)$/;

/** Inline waste % validation matching numericInputGuard rules (kept local so TakeoffItemsView.test.ts compiles this file standalone). */
export function checkTakeoffWastePercent(text: string): { ok: true; value: number } | { ok: false; reason: string } {
  const t = text.trim();
  if (t === "") return { ok: false, reason: "Type a waste percentage from 0 to 100." };
  if (/,/.test(t)) return { ok: false, reason: "Use a decimal point (.) with no commas." };
  if (!PLAIN_NUMBER.test(t)) return { ok: false, reason: "Waste % must be a plain number from 0 to 100." };
  const n = Number(t);
  if (!Number.isFinite(n) || Math.abs(n) >= NUMERIC_MAX_EXCLUSIVE) return { ok: false, reason: "Waste % must be a finite number from 0 to 100." };
  if (n < 0) return { ok: false, reason: "Waste % cannot be negative. Type 0 or more." };
  if (n > 100) return { ok: false, reason: "Waste % cannot exceed 100." };
  return { ok: true, value: Object.is(n, -0) ? 0 : n };
}

/** A pack size typed for an item, read in the shown units (bare numbers too); stored in m, m² or each. */
export function readPackSize(text: string, kind: MeasurementKind, units: UnitSystem): { ok: true; value: number | null } | { ok: false; reason: string } {
  const t = text.trim();
  if (t === "") return { ok: true, value: null };
  if (kind === "count") {
    if (/,/.test(t)) return { ok: false, reason: "Use a decimal point (.) with no commas." };
    if (!PLAIN_NUMBER.test(t)) return { ok: false, reason: "Type a whole pack count above zero." };
    const n = Number(t);
    if (!Number.isFinite(n) || n <= 0) return { ok: false, reason: "Type a pack count above zero." };
    if (n >= NUMERIC_MAX_EXCLUSIVE) return { ok: false, reason: "Pack count must be less than 1,000,000,000." };
    if (!Number.isInteger(n)) return { ok: false, reason: "Pack count for whole items must be a whole number (e.g. 1, 10)." };
    return { ok: true, value: n };
  }
  if (kind === "length") {
    const read = parseLength(t, units);
    if (!read.ok) return read;
    if (read.metres >= NUMERIC_MAX_EXCLUSIVE) return { ok: false, reason: "Stock length must be less than 1,000,000,000 m." };
    return { ok: true, value: read.metres };
  }
  const read = parseArea(t, units);
  if (!read.ok) return read;
  if (read.squareMetres >= NUMERIC_MAX_EXCLUSIVE) return { ok: false, reason: "Pack area must be less than 1,000,000,000 m²." };
  return { ok: true, value: read.squareMetres };
}
/** A stored pack size written back in the shown units, so the field reads what the person typed. */
function packText(value: number | undefined, kind: MeasurementKind, units: UnitSystem): string {
  if (value === undefined) return "";
  if (units === "metric" || kind === "count") return String(value);
  return kind === "length" ? formatLength(value, "imperial") : String(Number((value / SQUARE_FOOT_M2).toFixed(2)));
}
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
  model: "Saved as a quantity derived from an explicitly associated model part.",
  mixed: "Combined from different creation origins.",
  unrecorded: "Older record; origin was not saved. None is assumed.",
};

// The T-14 bulk preview and the T-15 classification section still show metric figures (merge of 2026-10-29; imperial there is a follow-up).
function format(quantity: number, unit: string): string {
  return unit === "ea" ? String(Math.round(quantity)) : quantity.toFixed(2);
}
const quantities = (list: readonly UnitQuantity[]) => list.length ? list.map((entry) => `${format(entry.quantity, entry.unit)} ${entry.unit}`).join(" + ") : "nothing yet";

function calibrationLineageLabel(lineage: CalibrationLineage): string {
  if (lineage.state === "conflict") return "Scale conflict · paused";
  if (lineage.state === "stale") return "Lineage issue · paused";
  if (lineage.state === "locked" && lineage.measurementIssue) return "Calibration issue · paused";
  if (lineage.status === "sample") return "Sample · illustrative";
  if (lineage.state === "locked") return lineage.status === "current" ? "Locked · current issue" : "Locked · unregistered issue";
  if (lineage.state === "unlocked") return "Calibration unlocked";
  if (lineage.state === "uncalibrated") return "Not calibrated";
  return "Calibration unavailable";
}

export type TakeoffItemsViewProps = {
  items: readonly TakeoffItem[];
  totals: TakeoffTotals;
  measurements: readonly TakeoffMeasurement[];
  calibrationLineages: ReadonlyMap<number, CalibrationLineage>;
  sourceLinks: ReadonlyMap<string, TakeoffSourceTarget>;
  modelParts: readonly SourceModelPartOption[];
  sourceModel: PublishedSourceModel | null;
  modelPartAssociations: ReadonlyMap<string, readonly ModelPartAssociationDisplay[]>;
  drawingName: string;
  sourceNavigationStatus: string;
  /** Shown beside the downloads when a file was downloaded but its entry could not be stored in the export list. */
  exportNote?: string;
  error: string | null;
  /** Returns false when the add was refused: the form then keeps what was typed so it can be corrected. */
  onAdd: (draft: TakeoffItemDraft) => boolean | void;
  onUpdate: (id: string, patch: Partial<Pick<TakeoffItem, "name" | "wastePercent">> & { packSize?: number | null }) => void;
  onRemove: (id: string) => void;
  onAssign: (entityType: MeasurementEntityType, entityId: string, itemId: string | null) => void;
  /** T-15: the project's classification hierarchy as read from the Quantity classification worksheet. Optional so older callers still render. */
  classificationRead?: ClassificationRead;
  /** The worksheet's classifications in reading order (parents before children). */
  classificationOptions?: readonly TreeNode[];
  /** Where each item stands now, by item id. */
  classificationStates?: ReadonlyMap<string, ItemClassificationState>;
  classification?: ClassificationReport;
  /** Where the hierarchy is edited, in words. */
  classificationPlace?: string;
  onClassify?: (itemId: string, nodeKey: string | null) => void;
  onRefreshClassification?: () => void;
  /** T-14: bulk edits with a preview of everything they change, each applied as one undoable step. Optional so older callers still render. */
  previewBulkAssign?: (targets: MeasurementRef[], itemId: string | null) => BulkAssignPreview;
  onBulkAssign?: (targets: MeasurementRef[], itemId: string | null) => boolean;
  previewBulkClassify?: (itemIds: string[], nodeKey: string | null) => { rows: BulkClassifyRow[]; changed: number; problems: string[] };
  onBulkClassify?: (itemIds: string[], nodeKey: string | null) => boolean;
  /** T-06: each item's trade and work package, the totals by each, and moving items between them as one undoable step. Optional so older callers still render. */
  groupBreakdowns?: { trade: GroupBreakdown; workPackage: GroupBreakdown };
  /** T-05: what each area item's counted areas rest on (plan areas, sloped roof surfaces or both). Optional so older callers still render. */
  areaBases?: ReadonlyMap<string, ItemAreaBasis>;
  /** #209: printed drawing-sheet area comparison for floor, deck or roof area items. Optional so older callers still render. */
  printedAreaChecks?: ReadonlyMap<string, PrintedAreaComparison>;
  /** #249: per-view scale zones & NTS zones per sheet, optional for standalone callers. */
  scaleZones?: ReadonlyMap<number, readonly ScaleZone[]>;
  groupNames?: { trade: readonly string[]; workPackage: readonly string[] };
  previewReclassify?: (itemIds: string[], change: ReclassifyChange) => ReclassifyPreview;
  onReclassify?: (itemIds: string[], change: ReclassifyChange) => boolean;
  /** The last takeoff change that can be undone, in words, or null. */
  takeoffUndo?: { summary: string } | null;
  onUndoTakeoff?: () => void;
  onReviewOverlap: (pairId: string, decision: TakeoffOverlapDecision | null) => void;
  onOpenSource: (target: TakeoffSourceTarget) => void;
  onAssociateModelPart: (measurement: TakeoffMeasurement, part: SourceModelPartOption) => void;
  onRemoveModelPartAssociation: (id: string) => void;
  onOpenModel: () => void;
  onExport: () => void;
  onExportBySheet?: () => void;
  onExportXlsx: () => void;
  onExportEvidence: () => void;
  onExportEvidenceXlsx: () => void;
  onDismissError: () => void;
};

export type ModelPartAssociationDisplay = Pick<TakeoffModelPartAssociation,
  "id" | "modelPartId" | "modelPartLabel" | "modelPartType" | "modelKind"
> & {
  state: ModelPartAssociationState;
};

/**
 * Name what is being taken off, assign measurements to it, and read the totals by
 * sheet. Everything shown is derived by takeoffItems.ts from the same authority
 * as the rest of the studio; this view adds nothing of its own.
 */
export function TakeoffItemsView(props: TakeoffItemsViewProps) {
  const { items, totals, measurements, calibrationLineages, sourceLinks, modelParts, sourceModel, modelPartAssociations, drawingName, sourceNavigationStatus, error } = props;
  const [name, setName] = useState("");
  const [kind, setKind] = useState<MeasurementKind>("length");
  const [waste, setWaste] = useState("0");
  const [wasteError, setWasteError] = useState("");
  const lastValidWaste = useRef("0");
  const [pack, setPack] = useState("");
  const [packError, setPackError] = useState("");
  const lastValidPack = useRef("");
  const units = useUnitSystem();
  const show = (quantity: number, unit: string) => formatQuantityWithUnit(quantity, unit as "m" | "m²" | "ea", units);
  /** A bold figure: metric keeps its unit outside the bold, as before; imperial bolds the whole feet-inches or sq ft figure. */
  const strong = (quantity: number, unit: string) => units === "metric" || unit === "ea"
    ? <><strong>{unit === "ea" ? String(Math.round(quantity)) : quantity.toFixed(2)}</strong> {unit}</>
    : <strong>{show(quantity, unit)}</strong>;
  // T-14: what is chosen for a bulk edit, and the preview shown before it is applied.
  const [chosenMeasurements, setChosenMeasurements] = useState<string[]>([]);
  const [bulkItem, setBulkItem] = useState("");
  const [assignPreview, setAssignPreview] = useState<BulkAssignPreview | null>(null);
  const [chosenItems, setChosenItems] = useState<string[]>([]);
  const [bulkNode, setBulkNode] = useState("");
  const [classifyPreview, setClassifyPreview] = useState<{ rows: BulkClassifyRow[]; changed: number; problems: string[] } | null>(null);
  const [bulkNote, setBulkNote] = useState("");
  const [groupField, setGroupField] = useState<GroupField>("trade");
  const [groupTo, setGroupTo] = useState("");
  const [reclassifyPreview, setReclassifyPreview] = useState<ReclassifyPreview | null>(null);
  const amounts = (list: readonly { quantity: number; unit: string }[]) => list.length ? list.map((entry) => show(entry.quantity, entry.unit)).join(" + ") : "nothing";
  const chooseItems = Boolean(props.onBulkClassify || props.onReclassify);
  const refOf = (key: string): MeasurementRef => { const at = key.indexOf(":"); return { entityType: key.slice(0, at) as MeasurementEntityType, entityId: key.slice(at + 1) }; };
  const liveMeasurements = chosenMeasurements.filter((key) => measurements.some((m) => `${m.entityType}:${m.entityId}` === key));
  const liveItems = chosenItems.filter((id) => items.some((item) => item.id === id));

  function submit(event: FormEvent) {
    event.preventDefault();
    const wasteCheck = checkTakeoffWastePercent(waste);
    if (!wasteCheck.ok) { setWasteError(wasteCheck.reason); return; }
    setWasteError("");
    const packSize = readPackSize(pack, kind, units);
    if (!packSize.ok) { setPackError(packSize.reason); return; }
    setPackError("");
    const accepted = props.onAdd({ name, kind, wastePercent: wasteCheck.value, ...(packSize.value === null ? {} : { packSize: packSize.value }) });
    if (accepted === false) return;
    setName("");
    setPack("");
    lastValidPack.current = "";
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
      {props.onUndoTakeoff && props.takeoffUndo && (
        <div className="takeoff-undo" data-takeoff-undo>
          <span>Last change: {props.takeoffUndo.summary}</span>
          <button type="button" className="pill" onClick={() => { props.onUndoTakeoff!(); setBulkNote(""); }}>Undo last takeoff change</button>
        </div>
      )}
      {bulkNote && <p className="takeoff-source-status" role="status" data-bulk-note>{bulkNote}</p>}

      <section className="takeoff-origin-summary" aria-label="Quantity origin key">
        <h3>Quantity origins</h3>
        <p>Origin records how the quantity geometry was created; it is not approval. A model-part link is a separate operator reference and never changes the measured quantity.</p>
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
              <option key={option} value={option}>{kindLabel(option, units)}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Waste %</span>
          <input
            type="number"
            min={0}
            max={100}
            step={0.5}
            value={waste}
            aria-invalid={wasteError ? true : undefined}
            onChange={(event) => {
              const raw = event.target.value;
              setWaste(raw);
              setWasteError("");
              if (checkTakeoffWastePercent(raw).ok) lastValidWaste.current = raw;
            }}
            onBlur={() => {
              const check = checkTakeoffWastePercent(waste);
              if (!check.ok) {
                setWasteError(check.reason);
                setWaste(lastValidWaste.current);
              } else {
                setWasteError("");
                lastValidWaste.current = String(check.value);
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                const check = checkTakeoffWastePercent(waste);
                if (!check.ok) {
                  event.preventDefault();
                  setWasteError(check.reason);
                  setWaste(lastValidWaste.current);
                }
              }
            }}
          />
        </label>
        {wasteError && <p role="alert" className="takeoff-warning">{wasteError}</p>}
        <label>
          <span>Stock length / pack (optional)</span>
          <input
            type={units === "metric" ? "number" : "text"}
            min={0}
            step="any"
            value={pack}
            aria-invalid={packError ? true : undefined}
            onChange={(event) => {
              const raw = event.target.value;
              setPack(raw);
              setPackError("");
              if (readPackSize(raw, kind, units).ok) lastValidPack.current = raw;
            }}
            onBlur={() => {
              const check = readPackSize(pack, kind, units);
              if (!check.ok) {
                setPackError(check.reason);
                setPack(lastValidPack.current);
              } else {
                setPackError("");
                lastValidPack.current = pack;
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                const check = readPackSize(pack, kind, units);
                if (!check.ok) {
                  event.preventDefault();
                  setPackError(check.reason);
                  setPack(lastValidPack.current);
                }
              }
            }}
            placeholder={units === "metric" ? "e.g. 6 m length, 10 m2 pack" : "e.g. 20' length, 100 sq ft pack"} />
        </label>
        {packError && <p role="alert" className="takeoff-warning">{packError}</p>}
        <button type="submit" className="pill-dark" disabled={!name.trim()}>Add item</button>
      </form>

      {(totals.overlapPairs.length > 0 || totals.overlapIssues.length > 0) && (
        <section className="takeoff-overlap-review" aria-label="Overlapping line, duplicate marker and duplicate area measurements">
          <header>
            <h3>Overlap and duplicate review</h3>
            <p>Potentially shared run or trace lines, count markers placed on top of each other, and areas that cover each other, on the same sheet and takeoff item. X-Ray does not guess which mark is a duplicate; unresolved measurements stay out of the total.</p>
          </header>
          {totals.overlapIssues.map((issue) => {
            const item = items.find((candidate) => candidate.id === issue.itemId);
            return <div className="takeoff-overlap-issue" role="alert" key={`${issue.itemId}:${issue.sheet}:${issue.entityKeys.join("|")}`}>
              <strong>Totals held · complete scan needed</strong>
              <span>{item?.name ?? "Takeoff item"} · Sheet {issue.sheet + 1} · {issue.measurementCount} {issue.entityKind === "marker" ? "count markers" : issue.entityKind === "area" ? "areas" : "measured lines"}. {issue.reason}</span>
            </div>;
          })}
          {totals.overlapPairs.map((pair) => {
            const item = items.find((candidate) => candidate.id === pair.itemId);
            const leftKey = `${pair.left.entityType}:${pair.left.entityId}`;
            const rightKey = `${pair.right.entityType}:${pair.right.entityId}`;
            const leftTarget = sourceLinks.get(leftKey);
            const rightTarget = sourceLinks.get(rightKey);
            const excludedKey = pair.decision === "exclude-left" ? leftKey : pair.decision === "exclude-right" ? rightKey : null;
            return <article className="takeoff-overlap-pair" key={pair.id}>
              <div className="takeoff-overlap-pair-heading">
                <strong>{item?.name ?? "Takeoff item"} · Sheet {pair.sheet + 1}</strong>
                <span className={pair.decision === null ? "takeoff-warning" : "takeoff-muted"}>
                  {pair.decision === null ? "Review required" : pair.decision === "include-both" ? "Reviewed · both included" : "Reviewed · duplicate excluded"}
                </span>
              </div>
              {pair.left.entityType === "area"
                ? pair.share === undefined
                  ? <p><strong>{pair.left.label}</strong> ({show(pair.left.quantity, "m²")}) and <strong>{pair.right.label}</strong> ({show(pair.right.quantity, "m²")}) cover each other by at least half of the smaller one, so they may measure the same space twice.</p>
                  : <p><strong>{pair.left.label}</strong> ({show(pair.left.quantity, "m²")}) and <strong>{pair.right.label}</strong> ({show(pair.right.quantity, "m²")}) now cover each other by {Math.floor(pair.share * 1000) / 10}% of the smaller one, which is less than half, so they are no longer held. You decided earlier that one of them is a duplicate, and that decision still applies.</p>
                : pair.left.entityType === "marker"
                ? <p><strong>{pair.left.label}</strong> and <strong>{pair.right.label}</strong> are count markers on almost exactly the same spot (within about 2 mm on the drawing), so they may count the same item twice. Each is worth 1 ea.</p>
                : <p><strong>{pair.left.label}</strong> ({show(pair.left.quantity, "m")}) shares a collinear line segment with <strong>{pair.right.label}</strong> ({show(pair.right.quantity, "m")}).</p>}
              <div className="takeoff-overlap-source-links">
                {leftTarget ? <button type="button" className="takeoff-source-link" onClick={() => props.onOpenSource(leftTarget)}>Open {pair.left.label} source region</button> : <span className="takeoff-muted">{pair.left.label}: source region unavailable</span>}
                {rightTarget ? <button type="button" className="takeoff-source-link" onClick={() => props.onOpenSource(rightTarget)}>Open {pair.right.label} source region</button> : <span className="takeoff-muted">{pair.right.label}: source region unavailable</span>}
              </div>
              {pair.decision === null ? <div className="takeoff-overlap-actions" aria-label={`Review overlap between ${pair.left.label} and ${pair.right.label}`}>
                <button type="button" className="pill" onClick={() => props.onReviewOverlap(pair.id, "include-both")}>Both are distinct · include both</button>
                <button type="button" className="pill" onClick={() => props.onReviewOverlap(pair.id, "exclude-left")}>Exclude {pair.left.label} as duplicate</button>
                <button type="button" className="pill" onClick={() => props.onReviewOverlap(pair.id, "exclude-right")}>Exclude {pair.right.label} as duplicate</button>
              </div> : <div className="takeoff-overlap-resolution">
                <span>{pair.decision === "include-both" ? "Operator confirmed both are distinct." : `Excluded ${excludedKey === leftKey ? pair.left.label : pair.right.label} from the total as a duplicate.`}</span>
                <button type="button" className="pill" onClick={() => props.onReviewOverlap(pair.id, null)}>Reopen review</button>
              </div>}
            </article>;
          })}
        </section>
      )}

      {items.length === 0 ? (
        <p className="takeoff-items-empty">No items yet. Add one, then assign measurements to see totals by sheet.</p>
      ) : (
        <ScrollableTable wrapClass="takeoff-measurements-table-scroll takeoff-items-table-scroll" hintClass="takeoff-items-scroll-hint" label="Quantities by item (scrolls sideways)">
        <table className="takeoff-items-table">
          <caption className="sr-only">Quantities by item</caption>
          <thead>
            <tr>{chooseItems && <th><span className="sr-only">Choose</span></th>}<th>Item</th><th>By sheet</th><th>Quantity</th><th>With waste</th><th><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            {totals.items.map((total) => (
              <tr key={total.item.id}>
                {chooseItems && <td><input type="checkbox" aria-label={`Choose item ${total.item.name}`} checked={liveItems.includes(total.item.id)}
                  onChange={(event) => { setClassifyPreview(null); setReclassifyPreview(null); setChosenItems(event.target.checked ? [...liveItems, total.item.id] : liveItems.filter((id) => id !== total.item.id)); }} /></td>}
                <td>
                  <ItemNameField item={total.item} onCommit={(value) => props.onUpdate(total.item.id, { name: value })} />
                  <small>{kindLabel(total.item.kind, units)} · {total.measurements} {total.measurements === 1 ? "measurement" : "measurements"}</small>
                  <ItemClassificationControl item={total.item} read={props.classificationRead} options={props.classificationOptions ?? []} state={props.classificationStates?.get(total.item.id)} onClassify={props.onClassify} />
                  {props.onReclassify && <span className="takeoff-group-fields">
                    {(["trade", "workPackage"] as const).map((field) => <ItemGroupField key={field} item={total.item} field={field} error={error}
                      onCommit={(value) => props.onReclassify!([total.item.id], { field, to: value })} />)}
                  </span>}
                </td>
                <td>
                  {total.bySheet.length === 0
                    ? <span className="takeoff-muted">Nothing counted yet</span>
                    : total.bySheet.map((row) => (
                        <span key={row.sheet} className="takeoff-sheet-quantity">
                          Sheet {row.sheet + 1}: {show(row.quantity, total.unit)}
                        </span>
                      ))}
                  {props.areaBases?.get(total.item.id) && <ItemAreaBasisNote basis={props.areaBases.get(total.item.id)!} show={show} />}
                  {total.uncounted > 0 && (
                    <span className="takeoff-warning">{total.uncounted} not counted yet (see below)</span>
                  )}
                  {total.overlapHeld > 0 && (
                    <span className="takeoff-warning">{total.overlapHeld} held pending overlap review; sheet quantities below are partial</span>
                  )}
                  {total.overlapExcluded > 0 && (
                    <span className="takeoff-muted">{total.overlapExcluded} duplicate {total.overlapExcluded === 1 ? "measurement" : "measurements"} excluded by operator review</span>
                  )}
                </td>
                <td className="takeoff-number">
                  {strong(total.quantity, total.unit)}
                  {props.printedAreaChecks?.get(total.item.id) && (
                    <small
                      className={props.printedAreaChecks.get(total.item.id)!.severity === "warning" ? "takeoff-warning" : "takeoff-muted"}
                      data-testid="takeoff-printed-area-check"
                    >
                      {props.printedAreaChecks.get(total.item.id)!.message}
                    </small>
                  )}
                  {total.overlapHeld > 0 && <small className="takeoff-warning">Partial · overlap review required</small>}
                </td>
                <td className="takeoff-number">
                  {total.overlapHeld > 0 ? <strong className="takeoff-warning">Withheld</strong> : strong(total.orderQuantity, total.unit)}
                  <ItemWasteField key={`${total.item.id}:${total.item.wastePercent}`} item={total.item} onCommit={(wastePercent) => props.onUpdate(total.item.id, { wastePercent })} />
                  <ItemPackField key={`${total.item.id}:pack:${total.item.packSize ?? ""}:${error ?? ""}:${units}`} item={total.item} unitLabel={total.unit} units={units} onCommit={(packSize) => props.onUpdate(total.item.id, { packSize })} />
                  {total.overlapHeld === 0 && total.purchase && (
                    <small className="takeoff-purchase">
                      Buy {total.purchase.packs} x {show(total.purchase.packSize, total.unit)} = {show(total.purchase.purchasedQuantity, total.unit)} ({show(total.purchase.surplusQuantity, total.unit)} left over)
                    </small>
                  )}
                </td>
                <td>
                  <button type="button" className="pill" onClick={() => props.onRemove(total.item.id)} aria-label={`Remove ${total.item.name}`}>Remove</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </ScrollableTable>
      )}

      {props.onBulkClassify && props.previewBulkClassify && liveItems.length > 0 && props.classificationRead?.state === "ready" && (
        <section className="takeoff-bulk" aria-label="Classify the chosen items">
          <strong>{liveItems.length} {liveItems.length === 1 ? "item" : "items"} chosen</strong>
          <label>
            <span>Classify as</span>
            <select aria-label="Classify the chosen items as" value={bulkNode} onChange={(event) => { setBulkNode(event.target.value); setClassifyPreview(null); }}>
              <option value="">Not classified</option>
              {(props.classificationOptions ?? []).map((node) => <option key={node.key} value={node.key} disabled={Boolean(node.problem)}>{"\u00a0\u00a0".repeat(node.depth)}{node.code} {node.label}</option>)}
            </select>
          </label>
          <button type="button" className="pill" onClick={() => setClassifyPreview(props.previewBulkClassify!(liveItems, bulkNode || null))}>Preview</button>
          {classifyPreview && <AffectedPreview
            title={`Classify ${classifyPreview.rows.length} ${classifyPreview.rows.length === 1 ? "item" : "items"}`}
            rows={classifyPreview.rows.map((row) => ({ key: row.itemId, text: `${row.name}: ${row.from} -> ${row.to}`, changed: row.changed }))}
            totals={[]} problems={classifyPreview.problems} changed={classifyPreview.changed}
            onApply={() => { if (props.onBulkClassify!(liveItems, bulkNode || null)) { setBulkNote(`Classified ${classifyPreview.changed} ${classifyPreview.changed === 1 ? "item" : "items"} in one step. Undo puts every one back.`); setChosenItems([]); setClassifyPreview(null); } }}
            onCancel={() => setClassifyPreview(null)} />}
        </section>
      )}

      {props.onReclassify && props.previewReclassify && liveItems.length > 0 && (
        <section className="takeoff-bulk" aria-label="Move the chosen items to a trade or work package">
          <strong>{liveItems.length} {liveItems.length === 1 ? "item" : "items"} chosen</strong>
          <label>
            <span>Change their</span>
            <select aria-label="Change the chosen items' trade or work package" value={groupField} onChange={(event) => { setGroupField(event.target.value as GroupField); setReclassifyPreview(null); }}>
              <option value="trade">Trade</option>
              <option value="workPackage">Work package</option>
            </select>
          </label>
          <label>
            <span>To</span>
            <input aria-label="New trade or work package for the chosen items" list={groupField === "trade" ? "takeoff-trade-names" : "takeoff-package-names"} maxLength={120}
              value={groupTo} placeholder="Blank for none" onChange={(event) => { setGroupTo(event.target.value); setReclassifyPreview(null); }} />
          </label>
          <button type="button" className="pill" onClick={() => setReclassifyPreview(props.previewReclassify!(liveItems, { field: groupField, to: groupTo.trim() || null }))}>Preview</button>
          {reclassifyPreview && <AffectedPreview
            title={`Move ${liveItems.length} ${liveItems.length === 1 ? "item" : "items"} to ${groupTo.trim() ? `${GROUP_NOUN[groupField]} "${groupTo.trim()}"` : NO_GROUP[groupField].toLowerCase()}`}
            rows={reclassifyPreview.rows.map((row) => ({ key: row.itemId, text: `${row.name} (${amounts([row])}): ${row.from ?? NO_GROUP[groupField]} -> ${row.to ?? NO_GROUP[groupField]}`, changed: row.changed }))}
            totalsLabel={groupField === "trade" ? "Trade totals" : "Work package totals"}
            totals={reclassifyPreview.groupTotals.map((row) => `${row.name ?? NO_GROUP[groupField]}: ${amounts(row.before)} -> ${amounts(row.after)}`)}
            overall={[
              `All ${groupField === "trade" ? "trades" : "work packages"} together: ${amounts(reclassifyPreview.overall.before)} -> ${amounts(reclassifyPreview.overall.after)}`,
              `Measurements counted: ${reclassifyPreview.overall.measurementsBefore} -> ${reclassifyPreview.overall.measurementsAfter}. Moving items adds no measurement and removes none.`,
            ]}
            problems={reclassifyPreview.problems} changed={reclassifyPreview.changed}
            onApply={() => { if (props.onReclassify!(liveItems, { field: groupField, to: groupTo.trim() || null })) { setBulkNote(`Moved ${reclassifyPreview.changed} ${reclassifyPreview.changed === 1 ? "item" : "items"} in one step. Undo puts every one back.`); setChosenItems([]); setReclassifyPreview(null); setGroupTo(""); } }}
            onCancel={() => setReclassifyPreview(null)} />}
        </section>
      )}

      {props.groupNames && <>
        <datalist id="takeoff-trade-names">{props.groupNames.trade.map((name) => <option key={name} value={name} />)}</datalist>
        <datalist id="takeoff-package-names">{props.groupNames.workPackage.map((name) => <option key={name} value={name} />)}</datalist>
      </>}

      {props.groupBreakdowns && props.onReclassify && items.length > 0 && (
        <section className="takeoff-groups" aria-label="Totals by trade and work package">
          <h3>Trades and work packages</h3>
          <p>Each item can have one trade and one work package. Moving an item to another trade or package moves its whole quantity to that total; none of its measurements is copied or removed. Rename a trade or package here to move all of its items at once.</p>
          {(["trade", "workPackage"] as const).map((field) => <GroupTable key={field} breakdown={props.groupBreakdowns![field]} amounts={amounts}
            onRename={(itemIds, value) => props.onReclassify!(itemIds, { field, to: value })} />)}
        </section>
      )}

      {props.classificationRead && props.classification && (
        <ClassificationSummary read={props.classificationRead} report={props.classification} options={props.classificationOptions ?? []} place={props.classificationPlace ?? "the Quantity classification worksheet"} hasItems={items.length > 0} onRefresh={props.onRefreshClassification} />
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
          <div className="takeoff-measurements-table-scroll" role="region" aria-label="Measurements table" tabIndex={0}>
            <table className="takeoff-items-table takeoff-measurements-table">
              <thead><tr><th>Measurement</th><th>Sheet</th><th>Calibration</th><th>Quantity</th><th>Item</th><th>Source</th><th>Model parts</th></tr></thead>
              <tbody>
                {measurements.map((measurement) => {
                  const compatible = items.filter((item) => item.kind === measurement.kind);
                  const sourceTarget = sourceLinks.get(`${measurement.entityType}:${measurement.entityId}`);
                  const origin = measurement.quantityOrigin ?? "unrecorded";
                  const partLinks = modelPartAssociations.get(`${measurement.entityType}:${measurement.entityId}`) ?? [];
                  const lineage = calibrationLineages.get(measurement.sheet);
                  const zoned = measurement as TakeoffMeasurement & { zoneId?: string; zoneLabel?: string; calibrationRevision?: number };
                  const sheetZones = props.scaleZones?.get(measurement.sheet) ?? [];
                  const matchedZone = zoned.zoneId ? sheetZones.find((z) => z.id === zoned.zoneId) : undefined;
                  const sheetHasNts = sheetZones.some((z) => z.kind === "nts");
                  const overlap = takeoffOverlapDisposition(totals, measurement);
                  const overlapStatus: Record<TakeoffOverlapDisposition, string> = {
                    clear: "",
                    "needs-review": "Held · overlap review required",
                    "scan-incomplete": "Held · overlap scan incomplete",
                    "reviewed-included": "Overlap reviewed · included as distinct",
                    "excluded-duplicate": "Excluded from total · duplicate",
                  };
                  return (
                    <tr key={`${measurement.entityType}:${measurement.entityId}`}>
                      <td>
                        {props.onBulkAssign && <input type="checkbox" className="takeoff-choose" aria-label={`Choose ${measurement.label}`} checked={liveMeasurements.includes(`${measurement.entityType}:${measurement.entityId}`)}
                          onChange={(event) => { const key = `${measurement.entityType}:${measurement.entityId}`; setAssignPreview(null); setChosenMeasurements(event.target.checked ? [...liveMeasurements, key] : liveMeasurements.filter((entry) => entry !== key)); }} />}
                        {measurement.label} <small>{ENTITY_LABEL[measurement.entityType]}</small>
                        <span className={`takeoff-origin-badge takeoff-origin-${origin}`} aria-label={`Origin: ${ORIGIN_LABEL[origin]}`} title={ORIGIN_DETAIL[origin]}>
                          {ORIGIN_LABEL[origin]}
                        </span>
                        <small>{ORIGIN_DETAIL[origin]}</small>
                      </td>
                      <td>{measurement.sheet + 1}</td>
                      <td className="takeoff-calibration-cell">
                        {lineage ? <>
                          <strong>{calibrationLineageLabel(lineage)}</strong>
                          <small>{lineage.drawingTitle ?? lineage.sourceName ?? "No source"}</small>
                          <small>{lineage.drawingNumber ? `Drawing ${lineage.drawingNumber}` : "Drawing number not registered"}{lineage.revisionLabel ? ` · Rev ${lineage.revisionLabel}` : " · Rev not registered"}</small>
                          {lineage.sourceSha256 ? <small>SHA-256 · {lineage.sourceSha256.slice(0, 12)}…</small> : null}
                          {lineage.measurementIssue ? <small className="takeoff-warning">{lineage.measurementIssue}</small> : null}
                        </> : <span className="takeoff-muted">Lineage unavailable</span>}
                        {(zoned.zoneId || zoned.calibrationRevision !== undefined) ? (
                          <small data-testid="takeoff-zone-lineage">
                            Zone · {matchedZone?.label ?? zoned.zoneLabel ?? zoned.zoneId}
                            {zoned.calibrationRevision !== undefined ? ` · cal rev ${zoned.calibrationRevision}` : ""}
                          </small>
                        ) : null}
                        {sheetHasNts ? (
                          <small className="takeoff-warning">NTS zone active on sheet {measurement.sheet + 1}</small>
                        ) : null}
                      </td>
                      <td className="takeoff-number">
                        {measurement.quantity === null
                          ? <span className="takeoff-warning" title={measurement.reason ?? undefined}>
                              {measurement.entityType === "run" && measurement.historicalRun
                                ? `Historical ${formatLength(measurement.historicalRun.netLengthM, units)} · superseded · not counted`
                                : "not counted"}
                            </span>
                          : <>{show(measurement.quantity, measurement.unit)}</>}
                        {measurement.areaBasis && <AreaBasisNote basis={measurement.areaBasis} />}
                        {overlap.status !== "clear" && <small className={overlap.status === "needs-review" || overlap.status === "scan-incomplete" || overlap.status === "excluded-duplicate" ? "takeoff-warning" : "takeoff-muted"}>{overlapStatus[overlap.status]}</small>}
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
                      <td className="takeoff-model-parts-cell">
                        <ModelPartLinkControl
                          measurement={measurement}
                          links={partLinks}
                          parts={modelParts}
                          sourceModel={sourceModel}
                          onAssociate={props.onAssociateModelPart}
                          onRemove={props.onRemoveModelPartAssociation}
                          onOpenModel={props.onOpenModel}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {props.onBulkAssign && props.previewBulkAssign && liveMeasurements.length > 0 && (
          <section className="takeoff-bulk" aria-label="Assign the chosen measurements">
            <strong>{liveMeasurements.length} {liveMeasurements.length === 1 ? "measurement" : "measurements"} chosen</strong>
            <label>
              <span>Assign to</span>
              <select aria-label="Assign the chosen measurements to" value={bulkItem} onChange={(event) => { setBulkItem(event.target.value); setAssignPreview(null); }}>
                <option value="">Not assigned</option>
                {items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <button type="button" className="pill" onClick={() => setAssignPreview(props.previewBulkAssign!(liveMeasurements.map(refOf), bulkItem || null))}>Preview</button>
            {assignPreview && <AffectedPreview
              title={`Assign ${assignPreview.rows.length} ${assignPreview.rows.length === 1 ? "measurement" : "measurements"}`}
              rows={assignPreview.rows.map((row) => ({ key: row.key, text: `${row.label}${row.quantity === null ? " (not counted yet)" : ` (${format(row.quantity, row.unit)} ${row.unit})`}: ${row.from ?? "not assigned"} -> ${row.to ?? "not assigned"}`, changed: row.change !== "unchanged" }))}
              totals={assignPreview.itemTotals.map((total) => `${total.name}: ${format(total.before, total.unit)} ${total.unit} -> ${format(total.after, total.unit)} ${total.unit}`)}
              problems={assignPreview.problems} changed={assignPreview.changed}
              onApply={() => { if (props.onBulkAssign!(liveMeasurements.map(refOf), bulkItem || null)) { setBulkNote(`Assigned ${assignPreview.changed} ${assignPreview.changed === 1 ? "measurement" : "measurements"} in one step. Undo puts every one back.`); setChosenMeasurements([]); setAssignPreview(null); } }}
              onCancel={() => setAssignPreview(null)} />}
          </section>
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
        {props.onExportBySheet && (
          <button type="button" className="pill" onClick={props.onExportBySheet} disabled={items.length === 0 && measurements.length === 0}>
            Download per-sheet CSV
          </button>
        )}
        <button type="button" className="pill" onClick={props.onExportXlsx} disabled={items.length === 0 && measurements.length === 0}>
          Download summary XLSX
        </button>
        <button type="button" className="pill" onClick={props.onExportEvidence} disabled={items.length === 0 && measurements.length === 0}>
          Download evidence CSV
        </button>
        <button type="button" className="pill" onClick={props.onExportEvidenceXlsx} disabled={items.length === 0 && measurements.length === 0}>
          Download evidence XLSX
        </button>
        {props.exportNote ? <p role="status" className="takeoff-warning" data-testid="export-not-logged">{props.exportNote}</p> : null}
        <span className="takeoff-muted">
          {units === "imperial" ? "Downloads stay metric whatever the screen shows: lengths" : "Lengths"} are in metres, areas in square metres, counts in each; waste is added when ordering. The evidence export includes individual measurements and only verified source regions. A related part ID appears only for an operator link to the exact current source model; it never supplies the quantity.
        </span>
      </footer>
    </section>
  );
}

/** T-05: what an area's quantity rests on, printed under it. An area without a quantity says why its basis is not established. */
function AreaBasisNote({ basis }: { basis: TakeoffAreaBasis }) {
  if (basis.basis === "plan") return <small className="takeoff-muted" data-area-basis="plan">Plan area</small>;
  if (basis.basis === "sloped-surface") {
    const pitch = basis.pitchDegrees === null ? "" : ` at ${Number(basis.pitchDegrees.toFixed(2))}° pitch`;
    return <small className="takeoff-muted" data-area-basis="sloped-surface">{`Sloped roof surface${pitch}`}</small>;
  }
  return <small className="takeoff-warning" data-area-basis="not-established">
    {basis.projectedAreaM2 === null ? "Basis not established" : "Roof surface not established: the plan area is not the quantity"}
  </small>;
}

/** T-05: what an item's counted areas rest on; an item that adds plan areas and sloped roof surfaces is flagged. */
function ItemAreaBasisNote({ basis, show }: { basis: ItemAreaBasis; show: (quantity: number, unit: string) => string }) {
  if (basis.mixed) {
    const plan = `${basis.plan.count} plan ${basis.plan.count === 1 ? "area" : "areas"} (${show(basis.plan.areaM2, "m²")})`;
    const sloped = `${basis.sloped.count} sloped roof ${basis.sloped.count === 1 ? "surface" : "surfaces"} (${show(basis.sloped.areaM2, "m²")})`;
    return <span className="takeoff-warning" data-item-area-basis="mixed">
      {`Adds ${plan} and ${sloped}. A plan area and a sloped roof surface are different measures: check that this item should add them.`}
    </span>;
  }
  return basis.plan.count > 0
    ? <span className="takeoff-muted" data-item-area-basis="plan">Basis: plan area</span>
    : <span className="takeoff-muted" data-item-area-basis="sloped-surface">Basis: sloped roof surface</span>;
}

function ModelPartLinkControl({
  measurement, links, parts, sourceModel, onAssociate, onRemove, onOpenModel,
}: {
  measurement: TakeoffMeasurement;
  links: readonly ModelPartAssociationDisplay[];
  parts: readonly SourceModelPartOption[];
  sourceModel: PublishedSourceModel | null;
  onAssociate: (measurement: TakeoffMeasurement, part: SourceModelPartOption) => void;
  onRemove: (id: string) => void;
  onOpenModel: () => void;
}) {
  const [search, setSearch] = useState("");
  const [selectedPartId, setSelectedPartId] = useState("");
  const filtered = parts.filter((part) => `${part.label} ${part.type} ${part.id}`.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 30);
  const selectedPart = filtered.find((part) => part.id === selectedPartId) ?? null;
  const statusLabel: Record<ModelPartAssociationDisplay["state"], string> = {
    current: "operator-linked · current model",
    "source-unverified": "saved link · source not verified",
    "source-stale": "saved link · different drawing revision",
    "model-not-loaded": "saved link · open model to re-check",
    "model-stale": "saved link · model version changed",
    "part-missing": "saved link · part is not in current model",
  };
  return <div className="takeoff-model-part-links" data-testid={`model-part-links-${measurement.entityType}-${measurement.entityId}`}>
    {links.length > 0 ? <ul aria-label={`Model part links for ${measurement.label}`}>
      {links.map((link) => <li key={link.id}>
        <span title={`${link.modelPartType} · ${link.modelPartId}`}>
          <strong>{link.modelPartLabel}</strong> <small>{link.modelPartType} · {statusLabel[link.state]}</small>
        </span>
        <button type="button" className="pill" onClick={() => onRemove(link.id)} aria-label={`Remove model part ${link.modelPartLabel} from ${measurement.label}`}>Remove</button>
      </li>)}
    </ul> : <span className="takeoff-muted">No part linked</span>}
    <details>
      <summary>{links.length ? "Link another model part" : "Link a model part"}</summary>
      {sourceModel && parts.length > 0 ? <div className="takeoff-model-part-picker">
        <small>Parts from the {sourceModel.kind === "plan-trace" ? "automatic trace" : sourceModel.kind === "framing" ? "generated framing" : "source component"} model for this exact drawing.</small>
        <label>
          <span>Find a model part</span>
          <input type="search" maxLength={120} value={search} onChange={(event) => { setSearch(event.target.value); setSelectedPartId(""); }} placeholder="Type a label, type, or part ID" />
        </label>
        <label>
          <span>Matching parts</span>
          <select aria-label={`Model part for ${measurement.label}`} value={selectedPartId} onChange={(event) => setSelectedPartId(event.target.value)}>
            <option value="">Choose a model part…</option>
            {filtered.map((part) => <option key={part.id} value={part.id}>{part.label} · {part.type} · {part.id}</option>)}
          </select>
        </label>
        {filtered.length === 30 && <small>Showing the first 30 matches. Add more search text to narrow the list.</small>}
        {!filtered.length && <small>No current model parts match this search.</small>}
        <button type="button" className="pill-dark" disabled={!selectedPart} onClick={() => {
          if (!selectedPart) return;
          onAssociate(measurement, selectedPart);
          setSelectedPartId("");
        }}>Link selected part</button>
        {selectedPart?.page && <small>Model source page {selectedPart.page}</small>}
      </div> : <div className="takeoff-model-part-picker">
        <p className="takeoff-muted">Generate this drawing&apos;s source-linked model before selecting a part. Saved links remain tied to their own project and drawing.</p>
        <button type="button" className="pill" onClick={onOpenModel}>Open Model</button>
      </div>}
    </details>
  </div>;
}

/** T-14: everything a bulk edit would change, shown before it is applied. Nothing changes until Apply. */
function AffectedPreview({ title, rows, totals, totalsLabel = "Item totals", overall = [], problems, changed, onApply, onCancel }: {
  title: string; rows: { key: string; text: string; changed: boolean }[]; totals: string[]; totalsLabel?: string; overall?: string[]; problems: string[]; changed: number; onApply: () => void; onCancel: () => void;
}) {
  return <div className="takeoff-affected" role="region" aria-label="Affected items" data-affected-count={changed}>
    <strong>{title}: {changed} {changed === 1 ? "change" : "changes"}</strong>
    <ul>{rows.map((row) => <li key={row.key} data-affected-row={row.changed ? "changed" : "unchanged"}>{row.text}{row.changed ? "" : " (no change)"}</li>)}</ul>
    {totals.length > 0 && <ul aria-label={totalsLabel}>{totals.map((line) => <li key={line} data-affected-total>{line}</li>)}</ul>}
    {overall.map((line) => <p key={line} data-affected-overall>{line}</p>)}
    {problems.map((problem) => <p key={problem} className="takeoff-warning" role="alert">{problem}</p>)}
    <div className="takeoff-affected-actions">
      <button type="button" className="pill-dark" disabled={problems.length > 0 || changed === 0} onClick={onApply}>Apply {changed} {changed === 1 ? "change" : "changes"}</button>
      <button type="button" className="pill" onClick={onCancel}>Cancel</button>
    </div>
  </div>;
}

/** T-15: choose the worksheet classification an item belongs to. */
function ItemClassificationControl({ item, read, options, state, onClassify }: {
  item: TakeoffItem; read?: ClassificationRead; options: readonly TreeNode[]; state?: ItemClassificationState; onClassify?: (itemId: string, nodeKey: string | null) => void;
}) {
  if (!read || !onClassify || !state) return null;
  if (read.state !== "ready") {
    return state.state === "unclassified" ? null : <small className="takeoff-warning" data-item-classification="missing">{state.message}</small>;
  }
  return <span className="takeoff-classify" data-item-classification={state.state}>
    <label>
      <span className="sr-only">Classification for {item.name}</span>
      <select aria-label={`Classification for ${item.name}`} value={state.state === "classified" ? item.classification!.nodeKey : ""}
        onChange={(event) => onClassify(item.id, event.target.value || null)}>
        <option value="">Not classified</option>
        {options.map((node) => <option key={node.key} value={node.key} disabled={Boolean(node.problem)}>
          {"\u00a0\u00a0".repeat(node.depth)}{node.code} {node.label}{node.problem ? " (cannot be used)" : ""}
        </option>)}
      </select>
    </label>
    {state.state === "missing" && <small className="takeoff-warning">{state.message}</small>}
  </span>;
}

/** T-15: what each classification adds up to, and what is left unclassified. */
function ClassificationSummary({ read, report, options, place, hasItems, onRefresh }: { read: ClassificationRead; report: ClassificationReport; options: readonly TreeNode[]; place: string; hasItems: boolean; onRefresh?: () => void }) {
  return <section className="takeoff-classification" aria-label="Classification of takeoff items" data-classification-complete={report.complete ? "yes" : "no"}>
    <h3>Classification</h3>
    {read.state !== "ready" ? <p className="takeoff-muted">{read.message}</p> : <>
      <p>Hierarchy <strong>{read.hierarchy.hierarchyId || "(unnamed)"}</strong>{read.hierarchy.hierarchyRevision ? <> revision {read.hierarchy.hierarchyRevision}</> : null}, from {place}. Each item takes one classification; quantities roll up to every level above it.</p>
      <p data-classification-residue className={report.complete ? "takeoff-ok" : "takeoff-warning"}>
        {report.complete
          ? `Every measured quantity is classified: ${report.classifiedMeasuredItems} of ${report.measuredItems} measured items, no unclassified residue.`
          : !hasItems && report.residue.unassignedMeasurements === 0
            ? "Nothing measured yet, so there is nothing to classify."
            : `Unclassified residue: ${report.residue.items.length} measured ${report.residue.items.length === 1 ? "item is" : "items are"} not classified${report.residue.items.length ? ` (${report.residue.items.map((entry) => `${entry.name}, ${format(entry.quantity, entry.unit)} ${entry.unit}`).join("; ")})` : ""}, and ${report.residue.unassignedMeasurements} ${report.residue.unassignedMeasurements === 1 ? "measurement belongs" : "measurements belong"} to no item${report.residue.unassignedMeasurements ? ` (${quantities(report.residue.unassignedQuantities)})` : ""}. ${report.classifiedMeasuredItems} of ${report.measuredItems} measured items are classified.`}
      </p>
      <ScrollableTable wrapClass="takeoff-measurements-table-scroll" hintClass="takeoff-items-scroll-hint" label="Quantities by classification (scrolls sideways)">
        <table className="takeoff-items-table takeoff-classification-table">
          <caption className="sr-only">Quantities by classification</caption>
          <thead><tr><th>Classification</th><th>Items</th><th>Own items</th><th>Including everything beneath</th></tr></thead>
          <tbody>
            {options.map((node) => {
              const row = report.nodes.find((entry) => entry.key === node.key);
              if (!row) return null;
              return <tr key={node.key} data-classification-node={node.code}>
                <td style={{ paddingLeft: `${0.5 + node.depth}rem` }}>{node.code} {node.label}{node.problem ? <small className="takeoff-warning">{node.problem}</small> : null}</td>
                <td className="takeoff-number">{row.itemCount}</td>
                <td className="takeoff-number" data-direct>{quantities(row.direct)}</td>
                <td className="takeoff-number" data-rollup>{quantities(row.rollup)}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </ScrollableTable>
    </>}
    {onRefresh && <button type="button" className="pill" onClick={onRefresh}>Read the worksheet again</button>}
  </section>;
}

/** A typed name with its spaces trimmed and collapsed, as takeoffTrades.ts reads it. */
const tidy = (text: string) => text.replace(/\s+/g, " ").trim();

/** T-06: an item's trade or work package, typed or picked from the names in use; commits when the field loses focus or Enter is pressed. */
function ItemGroupField({ item, field, error, onCommit }: { item: TakeoffItem; field: GroupField; error: string | null; onCommit: (value: string | null) => boolean }) {
  const current = item[field] ?? "";
  const label = field === "trade" ? "Trade" : "Work package";
  return <label className="takeoff-group-field">
    <span>{label}</span>
    <input aria-label={`${label} for ${item.name}`} list={field === "trade" ? "takeoff-trade-names" : "takeoff-package-names"} maxLength={120}
      defaultValue={current} key={`${item.id}:${field}:${current}:${error ?? ""}`} placeholder="None"
      onBlur={(event) => {
        const typed = tidy(event.target.value);
        if (typed === current) return;
        if (!onCommit(typed || null)) event.target.value = current;
      }}
      onKeyDown={(event) => { if (event.key === "Enter") (event.target as HTMLInputElement).blur(); }} />
  </label>;
}

/** T-06: the totals by trade or by work package, a rename for each name in use, and the check that the rows add up to the items. */
function GroupTable({ breakdown, amounts, onRename }: { breakdown: GroupBreakdown; amounts: (list: readonly { quantity: number; unit: string }[]) => string; onRename: (itemIds: string[], value: string | null) => boolean }) {
  const noun = GROUP_NOUN[breakdown.field], title = breakdown.field === "trade" ? "Trade" : "Work package", plural = breakdown.field === "trade" ? "trades" : "work packages";
  const rows = [...breakdown.groups, ...(breakdown.none.itemIds.length ? [breakdown.none] : [])];
  return <div className="takeoff-group-table" data-group-field={breakdown.field}>
    <h4>By {noun}</h4>
    <ScrollableTable wrapClass="takeoff-measurements-table-scroll" hintClass="takeoff-items-scroll-hint" label={`Quantities by ${noun} (scrolls sideways)`}>
      <table className="takeoff-items-table takeoff-group-totals">
        <caption className="sr-only">Quantities by {noun}</caption>
        <thead><tr><th>{title}</th><th>Items</th><th>Measurements counted</th><th>Quantity</th></tr></thead>
        <tbody>
          {rows.map((row) => <tr key={row.key || "none"} data-group-row={row.name ?? ""}>
            <td>{row.name === null ? <span className="takeoff-muted">{NO_GROUP[breakdown.field]}</span>
              : <input className="takeoff-group-rename" aria-label={`Rename ${noun} ${row.name}`} maxLength={120} defaultValue={row.name} key={`${row.key}:${row.name}:${row.itemIds.join("|")}`}
                onBlur={(event) => {
                  const typed = tidy(event.target.value);
                  if (typed === row.name) return;
                  if (!typed || !onRename(row.itemIds, typed)) event.target.value = row.name!;
                }}
                onKeyDown={(event) => { if (event.key === "Enter") (event.target as HTMLInputElement).blur(); }} />}</td>
            <td>{row.itemNames.join(", ")}</td>
            <td className="takeoff-number">{row.countedMeasurements}</td>
            <td className="takeoff-number" data-group-quantity>{amounts(row.quantities)}</td>
          </tr>)}
          <tr className="takeoff-group-total" data-group-row="(all)">
            <td><strong>All {plural}</strong></td>
            <td>{breakdown.groups.length} {breakdown.groups.length === 1 ? noun : plural}{breakdown.none.itemIds.length ? `, and ${breakdown.none.itemIds.length} ${breakdown.none.itemIds.length === 1 ? "item" : "items"} with none` : ""}</td>
            <td className="takeoff-number">{breakdown.countedMeasurements}</td>
            <td className="takeoff-number" data-group-quantity>{amounts(breakdown.total)}</td>
          </tr>
        </tbody>
      </table>
    </ScrollableTable>
    <p data-group-check={breakdown.balanced ? "balanced" : "unbalanced"} className={breakdown.balanced ? "takeoff-ok" : "takeoff-warning"} role={breakdown.balanced ? undefined : "alert"}>
      {breakdown.balanced
        ? `Check: the ${noun} rows add up to the item totals (${amounts(breakdown.itemTotal)}), and ${breakdown.itemCountedMeasurements === 1 ? "the 1 counted measurement is" : `each of the ${breakdown.itemCountedMeasurements} counted measurements is`} in one row only.`
        : `The ${noun} rows (${amounts(breakdown.total)}, ${breakdown.countedMeasurements} measurements) do not add up to the item totals (${amounts(breakdown.itemTotal)}, ${breakdown.itemCountedMeasurements} measurements). Do not rely on these rows until this is resolved.`}
    </p>
    {breakdown.unassigned.measurements > 0 && <p className="takeoff-muted">{breakdown.unassigned.measurements} counted {breakdown.unassigned.measurements === 1 ? "measurement belongs" : "measurements belong"} to no item ({amounts(breakdown.unassigned.quantities)}), so to no {noun} either.</p>}
  </div>;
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

function ItemWasteField({ item, onCommit }: { item: TakeoffItem; onCommit: (wastePercent: number) => void }) {
  const [text, setText] = useState(() => String(item.wastePercent));
  const [fieldError, setFieldError] = useState<string | null>(null);
  return (
    <>
      <label className="takeoff-waste">
        <span className="sr-only">Waste percent for {item.name}</span>
        <input
          type="number"
          min={0}
          max={100}
          step={0.5}
          value={text}
          aria-invalid={fieldError ? true : undefined}
          onChange={(event) => {
            setText(event.target.value);
            setFieldError(null);
          }}
          onBlur={() => {
            const check = checkTakeoffWastePercent(text);
            if (!check.ok) {
              setFieldError(check.reason);
              setText(String(item.wastePercent));
              return;
            }
            setFieldError(null);
            setText(String(check.value));
            if (check.value !== item.wastePercent) onCommit(check.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
        />%
      </label>
      {fieldError && <small role="alert" className="takeoff-warning">{fieldError}</small>}
    </>
  );
}

function ItemPackField({ item, unitLabel, units, onCommit }: { item: TakeoffItem; unitLabel: string; units: UnitSystem; onCommit: (packSize: number | null) => void }) {
  const initial = packText(item.packSize, item.kind, units);
  const [text, setText] = useState(initial);
  const [fieldError, setFieldError] = useState<string | null>(null);
  return (
    <>
      <label className="takeoff-waste">
        <span className="sr-only">Stock length or pack size for {item.name}</span>
        <input
          type={units === "metric" ? "number" : "text"}
          min={0}
          step="any"
          placeholder="pack"
          value={text}
          aria-invalid={fieldError ? true : undefined}
          onChange={(event) => {
            setText(event.target.value);
            setFieldError(null);
          }}
          onBlur={() => {
            const trimmed = text.trim();
            if (trimmed === initial) {
              setFieldError(null);
              return;
            }
            const read = readPackSize(trimmed, item.kind, units);
            if (!read.ok) {
              setFieldError(read.reason);
              setText(initial);
              return;
            }
            setFieldError(null);
            if (read.value !== (item.packSize ?? null)) onCommit(read.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
        /> {units === "metric" ? unitLabel : unitLabel === "m" ? "ft-in" : unitLabel === "m²" ? "sq ft" : unitLabel}
      </label>
      {fieldError && <small role="alert" className="takeoff-warning">{fieldError}</small>}
    </>
  );
}

