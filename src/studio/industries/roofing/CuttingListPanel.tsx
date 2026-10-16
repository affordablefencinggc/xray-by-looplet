import React, { useId, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Layers3, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import {
  calculateStockNesting, generateCutsFromRoofTakeoff, STANDARD_STOCK_LENGTHS,
  type NestedSheet, type RequiredCut,
} from "./stockNesting.ts";
import { buildCuttingSchedule, cuttingSchedulePage, type CuttingScheduleGroup, type OffcutFilter } from "./cuttingSchedule.ts";
import type { RoofTakeoffSummary } from "./roofGeometry.ts";
import "./cuttingList.css";

export interface CuttingListPanelProps {
  takeoff?: RoofTakeoffSummary;
  takeoffLabel?: string;
  disabled?: boolean;
}

const DEFAULT_SAMPLE_CUTS: RequiredCut[] = [
  { id: "c1", label: "North Rafter 1", lengthM: 4.85, planeId: "north" },
  { id: "c2", label: "North Rafter 2", lengthM: 4.85, planeId: "north" },
  { id: "c3", label: "North Rafter 3", lengthM: 4.85, planeId: "north" },
  { id: "c4", label: "North Rafter 4", lengthM: 4.85, planeId: "north" },
  { id: "c5", label: "South Rafter 1", lengthM: 3.65, planeId: "south" },
  { id: "c6", label: "South Rafter 2", lengthM: 3.65, planeId: "south" },
  { id: "c7", label: "East Hip Taper 1", lengthM: 2.95, planeId: "east" },
  { id: "c8", label: "East Hip Taper 2", lengthM: 2.15, planeId: "east" },
  { id: "c9", label: "East Hip Taper 3", lengthM: 1.45, planeId: "east" },
  { id: "c10", label: "West Hip Taper 1", lengthM: 2.95, planeId: "west" },
  { id: "c11", label: "West Hip Taper 2", lengthM: 2.15, planeId: "west" },
  { id: "c12", label: "West Hip Taper 3", lengthM: 1.45, planeId: "west" },
];

const money = (amount: number) => `$${amount.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const metres = (amount: number) => `${amount.toFixed(2)} m`;

function CutDiagram({ sheet }: { sheet: NestedSheet }) {
  return <div className="takeoff-diagram" data-testid="cutting-diagram-container">
    <div className="takeoff-cut-bar" role="img" aria-label={`Cut layout: ${sheet.cuts.map(c => `${c.label}, ${metres(c.lengthM)}`).join("; ")}; ${(sheet.kerfLossM * 1000).toFixed(0)} mm kerf; ${metres(sheet.offcutLengthM)} ${sheet.offcutClassification}`}>
      {sheet.cuts.map(cut => <React.Fragment key={cut.cutId}>
        <span className="takeoff-cut-segment" style={{ width: `${cut.lengthM / sheet.stockLengthM * 100}%` }} title={`${cut.label}: ${metres(cut.lengthM)}`}>
          {metres(cut.lengthM)}
        </span>
        <span className="takeoff-kerf-segment" style={{ width: `${(cut.kerfOffsetM - cut.endOffsetM) / sheet.stockLengthM * 100}%` }} />
      </React.Fragment>)}
      <span className={`takeoff-offcut-segment is-${sheet.offcutClassification}`} style={{ width: `${sheet.offcutLengthM / sheet.stockLengthM * 100}%` }} />
    </div>
    <div className="takeoff-diagram-legend"><span>Cut material · {metres(sheet.usedLengthM)}</span><span>Kerf · {(sheet.kerfLossM * 1000).toFixed(0)} mm</span><span>{sheet.offcutClassification === "reusable" ? "Reusable offcut" : "Scrap"} · {metres(sheet.offcutLengthM)}</span></div>
  </div>;
}

function ScheduleRows({ group }: { group: CuttingScheduleGroup }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const sheet = group.sheets[0];
  const count = group.sheets.length;
  const label = count > 1 ? `${count} matching sheets` : `Sheet #${sheet.sheetIndex + 1}`;
  return <>
    <tr className={expanded ? "is-expanded" : undefined}>
      <th scope="row"><strong>{label}</strong><span className="takeoff-cell-note">{sheet.stockLengthM.toFixed(1)} m stock{count > 1 ? ` · from #${sheet.sheetIndex + 1}` : ""}</span></th>
      <td><span className="takeoff-placement">{sheet.cuts.map(c => c.label).join(", ")}{count > 1 ? ` + ${count - 1} matching layouts` : ""}</span><span className="takeoff-cell-note">{metres(sheet.usedLengthM)} used · {sheet.cuts.length} {sheet.cuts.length === 1 ? "cut" : "cuts"} / sheet</span></td>
      <td className="takeoff-number">{(sheet.kerfLossM * 1000).toFixed(0)}<span className="takeoff-cell-note">mm / sheet</span></td>
      <td className="takeoff-number">{metres(sheet.offcutLengthM)}<span className={`takeoff-status is-${sheet.offcutClassification}`}>{sheet.offcutClassification === "reusable" ? "Reusable" : "Scrap"}</span></td>
      <td className="takeoff-number"><strong>{money(group.netCost)}</strong>{count > 1 && <span className="takeoff-cell-note">{money(sheet.netCost)} / sheet</span>}</td>
      <td><button type="button" className="takeoff-icon-button" aria-expanded={expanded} aria-controls={id} aria-label={`${expanded ? "Hide" : "Show"} cuts for ${label.toLowerCase()}`} onClick={() => setExpanded(!expanded)}><ChevronDown size={16} aria-hidden="true" /></button></td>
    </tr>
    <tr className="takeoff-detail-row" hidden={!expanded} id={id}><td colSpan={6}>
      {expanded && <div className="takeoff-sheet-detail">
        <div className="takeoff-detail-heading"><strong>{count > 1 ? "Shared cutting layout" : "Cutting layout"}</strong><span>{sheet.utilizationPct.toFixed(1)}% material yield · {money(sheet.salvageCredit)} salvage / sheet</span></div>
        <CutDiagram sheet={sheet} />
        <div className="takeoff-cut-assignments" tabIndex={0} aria-label="Sheet cut assignments">
          {group.sheets.map(s => <div key={s.sheetIndex}><strong>Sheet #{s.sheetIndex + 1}</strong><span>{s.cuts.map(c => `${c.label} (${metres(c.lengthM)})`).join(" + ")}</span></div>)}
        </div>
      </div>}
    </td></tr>
  </>;
}

export function CuttingListPanel({ takeoff, takeoffLabel = "Roof takeoff", disabled = false }: CuttingListPanelProps) {
  const prefix = useId();
  const [sourceMode, setSourceMode] = useState<"from-takeoff" | "sample" | "manual">("from-takeoff");
  const [stockLengths, setStockLengths] = useState<number[]>([...STANDARD_STOCK_LENGTHS]);
  const [kerfMm, setKerfMm] = useState(5);
  const [reusableThresholdM, setReusableThresholdM] = useState(1.2);
  const [stockCostPerM, setStockCostPerM] = useState(26.8);
  const [salvageRatePerM, setSalvageRatePerM] = useState(14.5);
  const [manualCuts, setManualCuts] = useState<RequiredCut[]>([...DEFAULT_SAMPLE_CUTS]);
  const [newCutLabel, setNewCutLabel] = useState("");
  const [newCutLength, setNewCutLength] = useState("");
  const [query, setQuery] = useState("");
  const [offcut, setOffcut] = useState<OffcutFilter>("all");
  const [grouped, setGrouped] = useState(true);
  const [requestedPage, setRequestedPage] = useState(0);
  const result = useMemo(() => {
    try {
      const cuts = sourceMode === "from-takeoff" ? (takeoff?.faces.length ? generateCutsFromRoofTakeoff(takeoff, 0.762) : []) : sourceMode === "sample" ? DEFAULT_SAMPLE_CUTS : manualCuts;
      return { cuts, summary: calculateStockNesting(cuts, { availableStockLengthsM: stockLengths, kerfMm, reusableOffcutThresholdM: reusableThresholdM, stockCostPerM, salvageRatePerM }), error: null };
    } catch (error) {
      return { cuts: [], summary: null, error: error instanceof Error ? error.message : "Unable to calculate this cutting list." };
    }
  }, [sourceMode, takeoff, manualCuts, stockLengths, kerfMm, reusableThresholdM, stockCostPerM, salvageRatePerM]);
  const summary = result.summary;
  const groups = useMemo(() => buildCuttingSchedule(summary?.sheets ?? [], { query, offcut, grouped }), [summary, query, offcut, grouped]);
  const page = cuttingSchedulePage(groups, requestedPage);
  const matchingSheets = groups.reduce((sum, group) => sum + group.sheets.length, 0);
  const canAdd = newCutLabel.trim().length > 0 && Number.isFinite(Number(newCutLength)) && Number(newCutLength) >= 0.001 && Number(newCutLength) <= 12;
  const changeSource = (value: typeof sourceMode) => { setSourceMode(value); setQuery(""); setOffcut("all"); setRequestedPage(0); };

  return <section className="cutting-list-panel" data-testid="cutting-list-panel" aria-labelledby={`${prefix}-title`}>
    <header className="takeoff-heading">
      <div><span className="takeoff-eyebrow"><Layers3 size={14} aria-hidden="true" /> Material planning</span><h3 id={`${prefix}-title`}>Sheet takeoff</h3><p>Stock, cutting layouts and offcuts. One schedule, without the repetition.</p></div>
      <span className="takeoff-draft">Draft estimate</span>
    </header>
    <div className="takeoff-source-row">
      <div className="takeoff-segmented" role="group" aria-label="Cut list source">
        <button type="button" aria-pressed={sourceMode === "from-takeoff"} disabled={disabled || !takeoff?.faces.length} onClick={() => changeSource("from-takeoff")}>{takeoffLabel}</button>
        <button type="button" aria-pressed={sourceMode === "sample"} disabled={disabled} onClick={() => changeSource("sample")}>Sample cuts</button>
        <button type="button" aria-pressed={sourceMode === "manual"} disabled={disabled} onClick={() => changeSource("manual")}>Manual list</button>
      </div>
      <span className="takeoff-source-note">{sourceMode === "from-takeoff" ? `${takeoffLabel} · ${takeoff?.faces.length ?? 0} faces` : sourceMode === "sample" ? "Demonstration data · 12 cuts" : "Manual input · verify against drawings"} · Not issued</span>
    </div>
    {result.error && <div className="takeoff-error" role="alert"><strong>Cutting plan unavailable</strong><p>{result.error} Adjust stock sizes or edit the cuts below.</p></div>}
    {summary && <dl className="takeoff-metrics" aria-label="Full takeoff totals">
      <div><dt>Stock required</dt><dd>{summary.totalStockSheets}<small> sheets</small></dd><span>{metres(summary.totalStockLengthM)} to purchase</span></div>
      <div><dt>Material used</dt><dd>{summary.netUtilizationPct.toFixed(1)}<small>%</small></dd><span>{metres(summary.totalRequiredCutLengthM)} · {result.cuts.length} cuts</span></div>
      <div><dt>Reusable offcuts</dt><dd>{summary.totalReusableOffcutM.toFixed(2)}<small> m</small></dd><span>{money(summary.totalSalvageCredit)} estimated credit</span></div>
      <div><dt>Scrap + kerf</dt><dd>{(summary.totalScrapM + summary.totalKerfLossM).toFixed(2)}<small> m</small></dd><span>{(summary.totalKerfLossM * 1000).toFixed(0)} mm blade loss included</span></div>
      <div className="takeoff-cost-metric"><dt>Net material estimate</dt><dd>{money(summary.netMaterialCost)}</dd><span>{money(summary.totalStockCost)} before credit</span></div>
    </dl>}
    <details className="takeoff-settings">
      <summary><SlidersHorizontal size={16} aria-hidden="true" /><strong>Cutting &amp; cost settings</strong><span>{stockLengths.map(n => n.toFixed(1)).join(" / ")} m stock · {kerfMm} mm kerf</span><ChevronDown size={16} aria-hidden="true" /></summary>
      <fieldset disabled={disabled} className="takeoff-settings-grid"><legend className="takeoff-sr-only">Nesting configuration</legend>
        <div className="takeoff-stock-options"><span id={`${prefix}-sizes`}>Available stock lengths</span><div role="group" aria-labelledby={`${prefix}-sizes`}>{STANDARD_STOCK_LENGTHS.map(length => <button type="button" key={length} aria-pressed={stockLengths.includes(length)} onClick={() => setStockLengths(previous => previous.includes(length) ? previous.length > 1 ? previous.filter(n => n !== length) : previous : [...previous, length].sort((a, b) => a - b))}>{length.toFixed(1)} m</button>)}</div></div>
        <label htmlFor={`${prefix}-kerf`}>Blade kerf (mm)<input id={`${prefix}-kerf`} type="number" min="0" max="25" step="0.5" value={kerfMm} onChange={e => setKerfMm(Number(e.target.value))} /></label>
        <label htmlFor={`${prefix}-offcut-thresh`}>Reusable minimum (m)<input id={`${prefix}-offcut-thresh`} type="number" min="0.1" step="0.1" value={reusableThresholdM} onChange={e => setReusableThresholdM(Number(e.target.value))} /></label>
        <label htmlFor={`${prefix}-stock-cost`}>Stock cost ($/m)<input id={`${prefix}-stock-cost`} type="number" min="0" step="0.5" value={stockCostPerM} onChange={e => setStockCostPerM(Number(e.target.value))} /></label>
        <label htmlFor={`${prefix}-salvage-rate`}>Salvage credit ($/m)<input id={`${prefix}-salvage-rate`} type="number" min="0" step="0.5" value={salvageRatePerM} onChange={e => setSalvageRatePerM(Number(e.target.value))} /></label>
      </fieldset>
    </details>
    {sourceMode === "manual" && <div className="takeoff-manual">
      <fieldset disabled={disabled}><legend>Manual cuts <span>· starts with 12 editable sample cuts</span></legend><div className="takeoff-add-cut">
        <label htmlFor={`${prefix}-label`}>Cut label<input id={`${prefix}-label`} value={newCutLabel} onChange={e => setNewCutLabel(e.target.value)} placeholder="e.g. North slope, course 1" /></label>
        <label htmlFor={`${prefix}-length`}>Length (m)<input id={`${prefix}-length`} type="number" min="0.001" max="12" step="0.001" value={newCutLength} onChange={e => setNewCutLength(e.target.value)} /></label>
        <button type="button" className="takeoff-primary" disabled={!canAdd} onClick={() => { if (!canAdd || disabled) return; setManualCuts(previous => [...previous, { id: `cut-manual-${crypto.randomUUID()}`, label: newCutLabel.trim(), lengthM: Math.round(Number(newCutLength) * 1000) / 1000 }]); setNewCutLabel(""); setNewCutLength(""); }}>Add cut</button>
      </div></fieldset>
      <details><summary>Edit input list ({manualCuts.length} cuts)</summary><ul className="takeoff-manual-list">{manualCuts.map(cut => <li key={cut.id}><span>{cut.label}</span><strong>{metres(cut.lengthM)}</strong><button type="button" disabled={disabled} aria-label={`Remove ${cut.label}`} onClick={() => setManualCuts(previous => previous.filter(c => c.id !== cut.id))}><Trash2 size={16} aria-hidden="true" /></button></li>)}</ul></details>
    </div>}
    {summary && <section className="takeoff-schedule" aria-labelledby={`${prefix}-schedule`}>
      <div className="takeoff-schedule-heading"><div><h4 id={`${prefix}-schedule`}>Cutting schedule</h4><p>Matching layouts grouped. Expand a row for every sheet and cut.</p></div><div className="takeoff-segmented" role="group" aria-label="Schedule layout"><button type="button" aria-pressed={grouped} onClick={() => { setGrouped(true); setRequestedPage(0); }}>Grouped</button><button type="button" aria-pressed={!grouped} onClick={() => { setGrouped(false); setRequestedPage(0); }}>Every sheet</button></div></div>
      <div className="takeoff-toolbar">
        <div className="takeoff-search"><Search size={16} aria-hidden="true" /><input type="search" aria-label="Search sheets and cuts" placeholder="Search sheet or roof face…" value={query} onChange={e => { setQuery(e.target.value); setRequestedPage(0); }} /></div>
        <label className="takeoff-filter">Offcuts<select aria-label="Filter offcuts" value={offcut} onChange={e => { setOffcut(e.target.value as OffcutFilter); setRequestedPage(0); }}><option value="all">All offcuts</option><option value="reusable">Reusable only</option><option value="scrap">Scrap only</option></select></label>
        <span className="takeoff-result-count" role="status">{matchingSheets} of {summary.totalStockSheets} sheets</span>
      </div>
      {groups.length ? <>
        <div className="takeoff-table-scroll" role="region" aria-label="Cutting schedule table" tabIndex={0}><table className="takeoff-table">
          <caption className="takeoff-sr-only">Cutting schedule. Used length, kerf and offcut are per sheet; net cost is the row total.</caption>
          <thead><tr><th scope="col">Stock / quantity</th><th scope="col">Cut allocation</th><th scope="col" className="takeoff-number">Kerf</th><th scope="col" className="takeoff-number">Offcut / sheet</th><th scope="col" className="takeoff-number">Net cost</th><th scope="col"><span className="takeoff-sr-only">Cut details</span></th></tr></thead>
          <tbody>{page.groups.map(group => <ScheduleRows key={group.key + group.sheets.map(s => s.sheetIndex).join(",")} group={group} />)}</tbody>
        </table></div>
        <div className="takeoff-pagination"><span>{grouped ? `${groups.length} layouts` : `${groups.length} sheets`} · Page {page.page + 1} of {page.pageCount}</span><div><button type="button" disabled={page.page === 0} aria-label="Previous schedule page" onClick={() => setRequestedPage(page.page - 1)}><ChevronLeft size={16} aria-hidden="true" />Previous</button><button type="button" disabled={page.page + 1 >= page.pageCount} aria-label="Next schedule page" onClick={() => setRequestedPage(page.page + 1)}>Next<ChevronRight size={16} aria-hidden="true" /></button></div></div>
      </> : <div className="takeoff-empty"><Layers3 size={24} aria-hidden="true" /><strong>{summary.totalStockSheets ? "No matching sheets" : "No cuts to schedule"}</strong><p>{summary.totalStockSheets ? "Try another sheet number, roof face or offcut filter." : "Choose a roof takeoff, sample cuts or add a manual cut to begin."}</p>{summary.totalStockSheets > 0 && <button type="button" onClick={() => { setQuery(""); setOffcut("all"); setRequestedPage(0); }}>Clear filters</button>}</div>}
      <footer className="takeoff-footer"><span>Full estimate · {summary.totalStockSheets} sheets · {result.cuts.length} cuts<span>Totals include all sheets, regardless of filters.</span></span><div><span>Net material estimate</span><strong>{money(summary.netMaterialCost)}</strong></div></footer>
    </section>}
    <p className="takeoff-disclaimer">Planning estimate only. Confirm source geometry, stock lengths and supplier rates before ordering. Reusable offcuts are credited at the configured rate, not a guaranteed refund.</p>
  </section>;
}