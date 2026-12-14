import { useEffect, useMemo, useRef, useState } from "react";
import { Calculator, Copy, Download, FolderSync, Layers, RotateCcw, Save, Upload } from "lucide-react";
import {
  isRateStale,
  priceBookError,
  rateAgeDays,
  resolveProjectTaxSetting,
  STALE_RATE_DAYS,
  type PriceBookLibrary,
} from "./priceBooks.ts";
import type { TakeoffQuantityOffer } from "./takeoffQuantities.ts";
import {
  applyAssemblyToLibrary,
  applyTemplateToLibrary,
  browserAccountQuoteStore,
  BUILTIN_ASSEMBLIES,
  bumpQuoteTemplateVersion,
  captureQuoteTemplateFromLibrary,
  evaluateAssembly,
  exportLoopletQuoteTemplate,
  importAccountBookToLibrary,
  importLoopletQuoteTemplate,
  isWholeCountInput,
  shareBookToAccountRecord,
  undoWorksheetToSnapshot,
  type AccountPriceBook,
  type AccountQuoteLibrarySnapshot,
  type FormulaAssembly,
  type QuoteTemplate,
} from "./quoteTemplates.ts";
import "./quoteTemplates.css";

type Props = {
  library: PriceBookLibrary;
  takeoffOffers: TakeoffQuantityOffer[] | null;
  disabled: boolean;
  onSave: (next: PriceBookLibrary, message: string) => Promise<boolean>;
};

/** Empty projects start at zero for all measured quantities so no fake prefilled dollar totals appear. */
function zeroMeasuredInputs(assembly: FormulaAssembly): Record<string, string> {
  return Object.fromEntries(
    assembly.inputs.map((f) => [f.key, f.takeoffCompatibleUnit ? "0" : String(f.defaultValue)]),
  );
}

export function QuoteTemplatesSection({ library, takeoffOffers, disabled, onSave }: Props) {
  const store = useMemo(() => browserAccountQuoteStore(), []);
  const [subTab, setSubTab] = useState<"assemblies" | "templates" | "account-books">("assemblies");
  const [snapshot, setSnapshot] = useState<AccountQuoteLibrarySnapshot>({
    templates: [],
    customAssemblies: [],
    accountPriceBooks: [],
  });
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  // Formula Assembly state
  const allAssemblies = useMemo<FormulaAssembly[]>(
    () => [...BUILTIN_ASSEMBLIES, ...snapshot.customAssemblies],
    [snapshot.customAssemblies],
  );
  const [selectedAssemblyId, setSelectedAssemblyId] = useState<string>(BUILTIN_ASSEMBLIES[0]!.id);
  const selectedAssembly = useMemo(
    () => allAssemblies.find((a) => a.id === selectedAssemblyId) ?? BUILTIN_ASSEMBLIES[0]!,
    [allAssemblies, selectedAssemblyId],
  );
  const [inputValues, setInputValues] = useState<Record<string, string>>(() =>
    zeroMeasuredInputs(BUILTIN_ASSEMBLIES[0]!),
  );
  const [paramValues, setParamValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(BUILTIN_ASSEMBLIES[0]!.parameters.map((p) => [p.key, String(p.value)])),
  );
  const [boundTakeoffId, setBoundTakeoffId] = useState<string>("");
  const [undoWorksheet, setUndoWorksheet] = useState<PriceBookLibrary["worksheet"] | null>(null);

  // Template capture state
  const [templateName, setTemplateName] = useState("");
  const [templateTrade, setTemplateTrade] = useState("Fencing");
  const [templateNotes, setTemplateNotes] = useState("");
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [editBumpRatePct, setEditBumpRatePct] = useState("5");
  const importFileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void store
      .loadAll()
      .then((data) => {
        if (active) setSnapshot(data);
      })
      .catch(() => {
        if (active) setStatus({ text: "Could not read offline account templates from IndexedDB.", error: true });
      });
    return () => {
      active = false;
    };
  }, [store]);

  function selectAssembly(id: string) {
    const next = allAssemblies.find((a) => a.id === id) ?? BUILTIN_ASSEMBLIES[0]!;
    setSelectedAssemblyId(next.id);
    setInputValues(zeroMeasuredInputs(next));
    setParamValues(Object.fromEntries(next.parameters.map((p) => [p.key, String(p.value)])));
    setBoundTakeoffId("");
  }

  function loadExampleQuantities() {
    setInputValues(Object.fromEntries(selectedAssembly.inputs.map((f) => [f.key, String(f.defaultValue)])));
    setBoundTakeoffId("");
  }

  function bindTakeoffOffer(offerId: string) {
    setBoundTakeoffId(offerId);
    if (!offerId || !takeoffOffers) return;
    const offer = takeoffOffers.find((o) => o.itemId === offerId);
    if (!offer) return;
    const matchingInput =
      selectedAssembly.inputs.find((f) => f.takeoffCompatibleUnit === offer.unit.toLowerCase().replace("²", "2")) ??
      selectedAssembly.inputs[0];
    if (matchingInput) {
      setInputValues((prev) => ({ ...prev, [matchingInput.key]: offer.quantity }));
    }
  }

  const projectTax = useMemo(() => resolveProjectTaxSetting(library), [library]);

  const evaluated = useMemo(() => {
    try {
      const nums: Record<string, number> = {};
      for (const f of selectedAssembly.inputs) {
        const raw = inputValues[f.key];
        const parsed = Number(raw ?? f.defaultValue);
        if (!Number.isFinite(parsed) || parsed < 0) return { data: null, error: `${f.label} must be zero or greater.` };
        if (isWholeCountInput(f) && !Number.isInteger(parsed)) {
          return { data: null, error: `${f.label} must be a whole number (0, 1, 2, …).` };
        }
        nums[f.key] = parsed;
      }
      const overrides: Record<string, number> = {};
      for (const p of selectedAssembly.parameters) {
        const parsed = Number(paramValues[p.key] ?? p.value);
        if (!Number.isFinite(parsed) || parsed < 0) return { data: null, error: `${p.label} must be zero or greater.` };
        overrides[p.key] = parsed;
      }
      return { data: evaluateAssembly(selectedAssembly, nums, overrides, new Date(), projectTax), error: null };
    } catch (err) {
      return { data: null, error: priceBookError(err) };
    }
  }, [selectedAssembly, inputValues, paramValues, projectTax]);

  async function handleApplyAssembly() {
    if (disabled || busy || !evaluated.data) return;
    setBusy(true);
    try {
      const previous = structuredClone(library.worksheet);
      const pickedOffer = boundTakeoffId ? takeoffOffers?.find((o) => o.itemId === boundTakeoffId) : undefined;
      const takeoffLink = pickedOffer
        ? { itemId: pickedOffer.itemId, label: pickedOffer.label, unit: pickedOffer.unit, quantity: pickedOffer.quantity }
        : undefined;
      const next = await applyAssemblyToLibrary(library, evaluated.data, { takeoff: takeoffLink });
      const ok = await onSave(
        next,
        `Applied "${selectedAssembly.name}" (${evaluated.data.lines.length} assembly-derived lines · ${evaluated.data.currency} ${evaluated.data.subtotalExGst} ex GST).`,
      );
      if (ok) {
        setUndoWorksheet(previous);
        setStatus({
          text: `Applied "${selectedAssembly.name}" (${evaluated.data.inputSummary}) — ${evaluated.data.lines.length} lines updated.`,
        });
      }
    } catch (err) {
      setStatus({ text: priceBookError(err), error: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleUndoAssembly() {
    if (disabled || busy || !undoWorksheet) return;
    setBusy(true);
    try {
      const next = undoWorksheetToSnapshot(library, undoWorksheet);
      const ok = await onSave(next, "Undid last assembly/template worksheet update.");
      if (ok) {
        setUndoWorksheet(null);
        setStatus({ text: "Restored previous worksheet lines." });
      }
    } catch (err) {
      setStatus({ text: priceBookError(err), error: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveTemplate() {
    if (disabled || busy) return;
    if (!templateName.trim()) {
      setStatus({ text: "Enter a name for this quote template.", error: true });
      return;
    }
    setBusy(true);
    try {
      const existing = snapshot.templates.find(
        (t) => t.name.toLowerCase() === templateName.trim().toLowerCase(),
      );
      const tpl = captureQuoteTemplateFromLibrary(library, {
        name: templateName,
        trade: templateTrade,
        notes: templateNotes,
        existingTemplate: existing ?? null,
      });
      await store.saveTemplate(tpl);
      setSnapshot(await store.loadAll());
      setTemplateName("");
      setTemplateNotes("");
      setStatus({
        text: `Saved quote template "${tpl.name}" v${tpl.version} (${tpl.lines.length} lines) to offline account storage.`,
      });
    } catch (err) {
      setStatus({ text: priceBookError(err), error: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleApplyTemplate(template: QuoteTemplate, replaceWorksheet: boolean) {
    if (disabled || busy) return;
    setBusy(true);
    try {
      const previous = structuredClone(library.worksheet);
      const next = await applyTemplateToLibrary(library, template, { replaceWorksheet });
      const ok = await onSave(
        next,
        `Applied quote template "${template.name}" v${template.version} (${template.lines.length} lines).`,
      );
      if (ok) {
        setUndoWorksheet(previous);
        setStatus({
          text: `Applied "${template.name}" v${template.version}. Earlier quotes stay pinned to their original template version.`,
        });
      }
    } catch (err) {
      setStatus({ text: priceBookError(err), error: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleBumpTemplateVersion(template: QuoteTemplate) {
    if (busy) return;
    const pct = Number(editBumpRatePct);
    if (!Number.isFinite(pct) || pct < -90 || pct > 500) {
      setStatus({ text: "Enter a valid rate adjustment percentage (-90 to 500).", error: true });
      return;
    }
    setBusy(true);
    try {
      const factor = 1 + pct / 100;
      const updatedLines = template.lines.map((l) => ({
        ...l,
        rate: Number(Math.max(0.01, l.rate * factor).toFixed(2)),
      }));
      const nextTpl = bumpQuoteTemplateVersion(template, { lines: updatedLines });
      await store.saveTemplate(nextTpl);
      setSnapshot(await store.loadAll());
      setEditingTemplateId(null);
      setStatus({
        text: `Saved "${nextTpl.name}" v${nextTpl.version}. Any quotes created from v${template.version} remain untouched.`,
      });
    } catch (err) {
      setStatus({ text: priceBookError(err), error: true });
    } finally {
      setBusy(false);
    }
  }

  function handleExportLooplet(template: QuoteTemplate) {
    try {
      const loopletPayload = exportLoopletQuoteTemplate(template);
      const json = JSON.stringify(loopletPayload, null, 2);
      const url = URL.createObjectURL(new Blob([json], { type: "application/json;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${template.name.replace(/[^a-z0-9_-]/gi, "-").toLowerCase()}-v${template.version}-looplet.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus({
        text: `Exported "${template.name}" v${template.version} in Looplet format (${loopletPayload.currency} ${loopletPayload.expectedTotalIncGst} inc GST).`,
      });
    } catch (err) {
      setStatus({ text: priceBookError(err), error: true });
    }
  }

  async function handleImportLoopletFile(file: File | undefined) {
    if (!file || busy) return;
    if (file.size > 2 * 1024 * 1024) {
      setStatus({ text: "Template file exceeds 2 MB limit.", error: true });
      if (importFileInput.current) importFileInput.current.value = "";
      return;
    }
    setBusy(true);
    try {
      const text = await file.text();
      const raw = JSON.parse(text) as unknown;
      const tpl = importLoopletQuoteTemplate(raw);
      await store.saveTemplate(tpl);
      setSnapshot(await store.loadAll());
      setStatus({ text: `Imported Looplet template "${tpl.name}" v${tpl.version} (${tpl.lines.length} lines).` });
    } catch (err) {
      setStatus({ text: priceBookError(err), error: true });
    } finally {
      setBusy(false);
      if (importFileInput.current) importFileInput.current.value = "";
    }
  }

  async function handleShareProjectBooksToAccount() {
    if (busy) return;
    const activeBooks = library.books.filter((b) => !b.archived);
    if (!activeBooks.length) {
      setStatus({ text: "This project has no active price books to share to your account library yet.", error: true });
      return;
    }
    setBusy(true);
    try {
      for (const b of activeBooks) {
        const rec = shareBookToAccountRecord(b);
        await store.saveAccountPriceBook(rec);
      }
      setSnapshot(await store.loadAll());
      setStatus({
        text: `Shared ${activeBooks.length} price book${activeBooks.length === 1 ? "" : "s"} to your offline account library (available in all projects).`,
      });
    } catch (err) {
      setStatus({ text: priceBookError(err), error: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleLoadAccountBook(book: AccountPriceBook) {
    if (disabled || busy) return;
    setBusy(true);
    try {
      const next = await importAccountBookToLibrary(library, book);
      const ok = await onSave(next, `Loaded shared price book "${book.name}" (${book.rows.length} rates) into this project.`);
      if (ok) {
        setStatus({ text: `Loaded "${book.name}" into this project's price library.` });
      }
    } catch (err) {
      setStatus({ text: priceBookError(err), error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="qt-section" aria-label="Quote templates and assemblies" data-testid="quote-templates-section">
      <summary>
        <span>
          <Layers size={15} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} aria-hidden="true" />
          Quote templates, formula assemblies &amp; shared price library
        </span>
        <span className="qt-header-badges">
          <span className="qt-badge">{allAssemblies.length} assemblies</span>
          <span className="qt-badge">{snapshot.templates.length} saved templates</span>
          <span className="qt-badge">{snapshot.accountPriceBooks.length} shared books</span>
        </span>
      </summary>

      <div className="qt-tabs" role="tablist" aria-label="Templates and assemblies tabs">
        <button
          type="button"
          role="tab"
          className="qt-tab-btn"
          data-testid="qt-tab-assemblies"
          aria-selected={subTab === "assemblies"}
          onClick={() => setSubTab("assemblies")}
        >
          <Calculator size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 5 }} aria-hidden="true" />
          Formula assemblies ({allAssemblies.length})
        </button>
        <button
          type="button"
          role="tab"
          className="qt-tab-btn"
          data-testid="qt-tab-templates"
          aria-selected={subTab === "templates"}
          onClick={() => setSubTab("templates")}
        >
          <Copy size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 5 }} aria-hidden="true" />
          Quote templates ({snapshot.templates.length})
        </button>
        <button
          type="button"
          role="tab"
          className="qt-tab-btn"
          data-testid="qt-tab-account-books"
          aria-selected={subTab === "account-books"}
          onClick={() => setSubTab("account-books")}
        >
          <FolderSync size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 5 }} aria-hidden="true" />
          Account price library ({snapshot.accountPriceBooks.length})
        </button>
      </div>

      {status && (
        <p role={status.error ? "alert" : "status"} className={status.error ? "price-warning" : "price-notice"} data-testid="qt-status">
          {status.text}
        </p>
      )}

      {subTab === "assemblies" && (
        <div data-testid="qt-panel-assemblies">
          <p className="price-help">
            Turn a measured takeoff run or area into transparent, formula-driven priced lines. Every parameter displays its source, and changing the measurement recalculates every line immediately.
          </p>

          <div className="qt-grid">
            <label className="qt-field">
              Assembly recipe
              <select
                aria-label="Choose formula assembly"
                data-testid="qt-assembly-select"
                value={selectedAssembly.id}
                onChange={(e) => selectAssembly(e.target.value)}
              >
                {allAssemblies.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.trade})
                  </option>
                ))}
              </select>
            </label>

            {!!takeoffOffers?.length && (
              <label className="qt-field">
                Bind measurement from takeoff
                <select
                  aria-label="Bind measurement from takeoff"
                  data-testid="qt-assembly-takeoff-select"
                  value={boundTakeoffId}
                  onChange={(e) => bindTakeoffOffer(e.target.value)}
                >
                  <option value="">Enter measurements manually</option>
                  {takeoffOffers.map((o) => (
                    <option key={o.itemId} value={o.itemId}>
                      {o.label} ({o.quantity} {o.unit})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="qt-grid">
            {selectedAssembly.inputs.map((field) => {
              const wholeCount = isWholeCountInput(field);
              return (
                <label key={field.key} className="qt-field">
                  {field.label} ({field.unit || "count"})
                  <input
                    type="number"
                    step={wholeCount ? "1" : "any"}
                    inputMode={wholeCount ? "numeric" : "decimal"}
                    min="0"
                    aria-label={field.label}
                    data-testid={`qt-input-${field.key}`}
                    value={inputValues[field.key] ?? ""}
                    onChange={(e) => setInputValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  />
                </label>
              );
            })}
          </div>

          <details>
            <summary className="price-help" style={{ cursor: "pointer", fontWeight: 600 }}>
              Assembly parameters ({selectedAssembly.parameters.length}) — supplier specs &amp; company defaults
            </summary>
            <div className="qt-grid">
              {selectedAssembly.parameters.map((param) => {
                const liveParam = evaluated.data?.parameters.find((p) => p.key === param.key) ?? param;
                return (
                  <label key={param.key} className="qt-field">
                    <span>
                      {param.label} {param.unit ? `(${param.unit})` : ""}{" "}
                      <span className={`qt-badge ${liveParam.source === "user-override" ? "is-override" : "is-derived"}`}>
                        {liveParam.source}
                      </span>
                    </span>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      aria-label={param.label}
                      data-testid={`qt-param-${param.key}`}
                      value={paramValues[param.key] ?? ""}
                      onChange={(e) => setParamValues((prev) => ({ ...prev, [param.key]: e.target.value }))}
                    />
                    <span className="qt-param-note">{liveParam.sourceNote}</span>
                  </label>
                );
              })}
            </div>
          </details>

          {evaluated.error && <p role="alert" className="price-warning">{evaluated.error}</p>}

          {evaluated.data && (
            <>
              <div className="price-table-wrap" style={{ marginTop: 10 }}>
                <table data-testid="qt-assembly-preview-table">
                  <thead>
                    <tr>
                      <th>Line item</th>
                      <th>Formula</th>
                      <th className="price-scalar">Quantity</th>
                      <th className="price-scalar">Rate (ex GST)</th>
                      <th className="price-scalar">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {evaluated.data.lines.length === 0 ? (
                      <tr data-testid="qt-assembly-empty-row">
                        <td colSpan={5} style={{ textAlign: "center", padding: "14px 10px", color: "var(--muted, #5d574c)" }}>
                          No quantities entered yet ({evaluated.data.currency} 0.00). Enter measured quantities above, bind a Takeoff measurement, or{" "}
                          <button
                            type="button"
                            className="pill"
                            data-testid="qt-load-example-btn"
                            style={{ marginLeft: 6 }}
                            onClick={loadExampleQuantities}
                          >
                            Load example quantities
                          </button>
                        </td>
                      </tr>
                    ) : evaluated.data.lines.map((line) => (
                      <tr key={line.spec.key}>
                        <td>
                          <strong>{line.spec.description}</strong>
                          <div>
                            <span className="qt-badge is-derived">assembly-derived</span>
                            {line.isStale && (
                              <span className="qt-badge is-stale" style={{ marginLeft: 4 }}>
                                Stale rate ({line.staleDays}d &gt;{STALE_RATE_DAYS}d)
                              </span>
                            )}
                          </div>
                        </td>
                        <td><code className="qt-formula-code">{line.spec.formula}</code></td>
                        <td className="price-scalar">{line.quantity} {line.spec.unit}</td>
                        <td className="price-scalar">{line.spec.currency} {line.spec.rate.toFixed(2)}</td>
                        <td className="price-scalar"><strong>{line.spec.currency} {line.amount}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="qt-summary-bar" data-testid="qt-assembly-totals">
                <span>
                  Subtotal (ex GST): <strong>{evaluated.data.currency} {evaluated.data.subtotalExGst}</strong> ·{" "}
                  {evaluated.data.taxMode === "gst-free"
                    ? <>GST (GST-free 0%): <strong>{evaluated.data.currency} {evaluated.data.gstAmount}</strong> · Total: <strong>{evaluated.data.currency} {evaluated.data.totalIncGst}</strong></>
                    : <>GST ({evaluated.data.taxPercent}%): <strong>{evaluated.data.currency} {evaluated.data.gstAmount}</strong> · Total (inc GST): <strong>{evaluated.data.currency} {evaluated.data.totalIncGst}</strong></>}
                </span>
                <div className="qt-actions" style={{ marginTop: 0 }}>
                  <button
                    type="button"
                    className="pill primary"
                    data-testid="qt-apply-assembly-btn"
                    disabled={disabled || busy || !evaluated.data.lines.length}
                    onClick={() => void handleApplyAssembly()}
                  >
                    Apply assembly to worksheet ({evaluated.data.lines.length} lines)
                  </button>
                  {undoWorksheet && (
                    <button
                      type="button"
                      className="pill"
                      data-testid="qt-undo-assembly-btn"
                      disabled={disabled || busy}
                      onClick={() => void handleUndoAssembly()}
                    >
                      <RotateCcw size={14} aria-hidden="true" />
                      Undo last change
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {subTab === "templates" && (
        <div data-testid="qt-panel-templates">
          <p className="price-help">
            Save any priced worksheet as a versioned, offline-cached quote template and reuse it in any project (or export/import directly with Looplet quoting). Updating a template creates v2 without changing earlier quotes.
          </p>

          <div className="qt-card">
            <div className="qt-grid">
              <label className="qt-field">
                Template name
                <input
                  value={templateName}
                  data-testid="qt-template-name-input"
                  placeholder="e.g. 1.8 m Colorbond Fence Standard"
                  onChange={(e) => setTemplateName(e.target.value)}
                />
              </label>
              <label className="qt-field">
                Trade
                <input
                  value={templateTrade}
                  data-testid="qt-template-trade-input"
                  placeholder="Fencing, Residential, Roofing…"
                  onChange={(e) => setTemplateTrade(e.target.value)}
                />
              </label>
              <label className="qt-field">
                Notes (optional)
                <input
                  value={templateNotes}
                  placeholder="Standard inclusions or supplier note"
                  onChange={(e) => setTemplateNotes(e.target.value)}
                />
              </label>
            </div>
            <div className="qt-actions">
              <button
                type="button"
                className="pill primary"
                data-testid="qt-save-template-btn"
                disabled={disabled || busy || !library.worksheet.length || !templateName.trim()}
                onClick={() => void handleSaveTemplate()}
              >
                <Save size={15} aria-hidden="true" />
                Save current worksheet as template ({library.worksheet.length} lines)
              </button>
              <input
                ref={importFileInput}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => void handleImportLoopletFile(e.target.files?.[0])}
              />
              <button
                type="button"
                className="pill"
                disabled={busy}
                onClick={() => importFileInput.current?.click()}
              >
                <Upload size={15} aria-hidden="true" />
                Import Looplet template JSON
              </button>
              {undoWorksheet && (
                <button
                  type="button"
                  className="pill"
                  disabled={disabled || busy}
                  onClick={() => void handleUndoAssembly()}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  Undo template apply
                </button>
              )}
            </div>
          </div>

          <div className="qt-card-list">
            {!snapshot.templates.length && (
              <p className="price-help">No saved quote templates yet. Price lines (or apply an assembly) and click Save current worksheet as template.</p>
            )}
            {snapshot.templates.map((tpl) => {
              const lp = exportLoopletQuoteTemplate(tpl);
              const staleLines = tpl.lines.filter((l) => isRateStale(l.effectiveDate)).length;
              return (
                <article key={tpl.id} className="qt-card" data-testid={`qt-template-card-${tpl.id}`}>
                  <div className="qt-card-head">
                    <div>
                      <strong>{tpl.name}</strong>{" "}
                      <span className="qt-badge is-derived">v{tpl.version}</span>{" "}
                      <span className="qt-badge">{tpl.trade}</span>
                      {staleLines > 0 && (
                        <span className="qt-badge is-stale" style={{ marginLeft: 4 }}>
                          {staleLines} stale rate{staleLines === 1 ? "" : "s"} (&gt;{STALE_RATE_DAYS}d)
                        </span>
                      )}
                    </div>
                    <strong>{lp.currency} {lp.expectedSubtotalExGst} ex GST ({lp.expectedTotalIncGst} inc GST)</strong>
                  </div>
                  <p className="price-help">
                    {tpl.lines.length} line{tpl.lines.length === 1 ? "" : "s"} · {tpl.preliminaries.length} prelims · updated {new Date(tpl.updatedAt).toLocaleDateString()}
                  </p>
                  <div className="qt-actions">
                    <button
                      type="button"
                      className="pill primary"
                      data-testid="qt-apply-template-btn"
                      disabled={disabled || busy}
                      onClick={() => void handleApplyTemplate(tpl, false)}
                    >
                      New quote from template (append)
                    </button>
                    <button
                      type="button"
                      className="pill"
                      disabled={disabled || busy}
                      onClick={() => void handleApplyTemplate(tpl, true)}
                    >
                      Replace worksheet with template
                    </button>
                    <button
                      type="button"
                      className="pill"
                      disabled={busy}
                      onClick={() => handleExportLooplet(tpl)}
                    >
                      <Download size={14} aria-hidden="true" />
                      Export Looplet JSON
                    </button>
                    <button
                      type="button"
                      className="pill"
                      disabled={busy}
                      onClick={() => setEditingTemplateId(editingTemplateId === tpl.id ? null : tpl.id)}
                    >
                      Revise rates (v{tpl.version + 1})
                    </button>
                  </div>
                  {editingTemplateId === tpl.id && (
                    <div className="qt-inline-override">
                      <label>
                        Adjust all template rates by %
                        <input
                          type="number"
                          step="0.5"
                          value={editBumpRatePct}
                          onChange={(e) => setEditBumpRatePct(e.target.value)}
                        />
                      </label>
                      <button
                        type="button"
                        className="pill primary"
                        disabled={busy}
                        onClick={() => void handleBumpTemplateVersion(tpl)}
                      >
                        Save as v{tpl.version + 1}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {subTab === "account-books" && (
        <div data-testid="qt-panel-account-books">
          <p className="price-help">
            Keep supplier price books available across every project in this browser/desktop app (offline IndexedDB). Rates older than {STALE_RATE_DAYS} days are automatically flagged.
          </p>
          <div className="qt-actions">
            <button
              type="button"
              className="pill primary"
              data-testid="qt-share-books-btn"
              disabled={busy || !library.books.some((b) => !b.archived)}
              onClick={() => void handleShareProjectBooksToAccount()}
            >
              <FolderSync size={15} aria-hidden="true" />
              Save this project&apos;s active price books to account library
            </button>
          </div>

          <div className="qt-card-list">
            {!snapshot.accountPriceBooks.length && (
              <p className="price-help">No shared account price books yet. Import or enter rates in a project and click Save to account library.</p>
            )}
            {snapshot.accountPriceBooks.map((ab) => {
              const age = rateAgeDays(ab.effectiveDate);
              const stale = isRateStale(ab.effectiveDate);
              return (
                <article key={ab.id} className="qt-card" data-testid={`qt-account-book-${ab.id}`}>
                  <div className="qt-card-head">
                    <div>
                      <strong>{ab.name}</strong>{" "}
                      <span className="qt-badge">rev {ab.revision}</span>{" "}
                      <span className="qt-badge">{ab.rows.length} rates</span>
                      {stale && (
                        <span className="qt-badge is-stale" style={{ marginLeft: 4 }}>
                          Stale rate ({age}d old · &gt;{STALE_RATE_DAYS}d)
                        </span>
                      )}
                    </div>
                    <span className="price-help">{ab.supplier} · effective {ab.effectiveDate}</span>
                  </div>
                  <div className="qt-actions">
                    <button
                      type="button"
                      className="pill primary"
                      data-testid="qt-load-account-book-btn"
                      disabled={disabled || busy}
                      onClick={() => void handleLoadAccountBook(ab)}
                    >
                      Load into this project
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </details>
  );
}
