import { logExport } from "../exportLogBrowser.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { ApplyRevisionSection } from "./ApplyRevisionSection.tsx";
import { ConversionSection } from "./ConversionSection.tsx";
import { AdjustmentsSection } from "./AdjustmentsSection.tsx";
import { EscalationSection } from "./EscalationSection.tsx";
import { SupplierComparisonSection } from "./SupplierComparisonSection.tsx";
import { ProcurementSection } from "./ProcurementSection.tsx";
import { CostControlSection } from "./CostControlSection.tsx";
import { PreliminariesSection } from "./PreliminariesSection.tsx";
import { ScenariosSection } from "./ScenariosSection.tsx";
import { ESTIMATE_SECTIONS, SectionJump } from "../SectionJump.tsx";
import { describeSaveState, nextSaveState, type PriceBookSaveState } from "./priceBookSaveState.ts";
import { Archive, Download, FileUp, Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { SourceEvidenceDrawer } from "./SourceEvidenceDrawer.tsx";
import { consumePendingQuoteTraceToEstimate, subscribeQuoteTraceToEstimate } from "./revisionQuoteDiff.ts";
import { addPricedLine, appendPriceBookRevision, editPriceBook, isRateStale, parsePriceCsv, previewPriceRows, priceBookError,
  priceCsvTemplate, priceImportSchema, priceLineAmount, priceRevisionCsv, pricedWorksheetCsv, pricedWorksheetTable, pricedWorksheetTotals, rateAgeDays, readBrowserPriceBooks, removePricedLine,
  resolvePricedLine, resolveProjectTaxSetting, savePriceBooks, setProjectTaxSetting, setSavedQuoteDetails, STALE_RATE_DAYS, suggestPriceMapping, priceBookKey, priceConditionsText, PRICE_CSV_LIMIT,
  type CsvTable, type PriceBook, type PriceBookLibrary, type PriceBookSession, type PriceImport, type PriceMapping, type ProjectTaxMode } from "./priceBooks.ts";
import { QuoteTemplatesSection } from "./QuoteTemplatesSection.tsx";
import { overrideAssemblyLineQuantity } from "./quoteTemplates.ts";
import "./priceBooks.css";
import { workbookPriceTable, type PriceWorkbook } from "./priceWorkbookTable.ts";
import { readPriceWorkbookInWorker } from "./priceWorkbookClient.ts";
import { PricingResearchPanel } from "./PricingResearchPanel.tsx";
import { TypedRateForm } from "./TypedRateForm.tsx";
import { offerQuantity, shownQuantity, shownQuantityRate, shownRate, typedQuantityToMetric } from "./typedRateUnits.ts";
import { imperialUnitOf, useUnitSystem } from "../units.ts";
import { addTypedPricedLine, isTypedRateSupplier, localDate, type TypedRateInput } from "./typedRate.ts";
import { isModelLink, linkFor, missingTakeoffSentence, staleTakeoffLines, takeoffLineState, unlinkTakeoffLine, updateLineFromTakeoff, withModelWallOffers, type TakeoffQuantityOffer } from "./takeoffQuantities.ts";
import { useSourceModelParts } from "../SourceModelPartsContext.tsx";
import { isUploadDisabled } from "../demo/engineerDemoMode.ts";
import { useStudio } from "../store.ts";
import { loadArchitectSyncPreferred, subscribeCachedArchitect } from "../architect/architectIdb.ts";
import { evaluateScopeChecklist } from "../scopeChecklist.ts";
import { getCachedUniversalModel } from "../formats/UniversalModelImportPanel.tsx";
/** P-06: why a material carries no rate. */
type NoRateKind = "no-rate" | "quoted-only";
import { clearBomMapping, setBomMapping, setBomNoRate, materialPriceCoverage, syncBomPricedLines, type BomPricingChange, type BomPricingSource } from "./bomPricing.ts";
import { priceBookLibrarySchema } from "./priceBooks.ts";
import { buildQuoteDraft, issueQuote, quoteDraftPdf, type QuoteDraft, type QuoteRegister } from "./quotePdf.ts";
import { quoteRate } from "./quoteRecord.ts";
import { breakdownRows, composeEstimate, lineTotalsAreTheEstimate, type ComposedGroup } from "./estimateComposition.ts";
import { verifyIssuedQuote } from "./quoteSeal.ts";
import { QuoteRevisionReview } from "./QuoteRevisionReview.tsx";
import type { IssuedQuote } from "./quoteRecord.ts";
import { quoteEmailLink, quoteGmailLink, quoteHandoverFiles, quoteHandoverZip, type HandoverFile } from "./quoteHandover.ts";
import type { BomBuildRequest } from "../bomContract.ts";
import { buildFencingStockPlan, type FencingStockPlan } from "../fencingStock.ts";
import type { FencingStockRule } from "../fencingStockContract.ts";
import { FencingStockPanel } from "../FencingStockPanel.tsx";
import { tableXlsx, XLSX_MIME } from "../tabularXlsx.ts";
import { isPackUnit, normalizeMaterialQuantity, type UnitNormalization } from "./unitNormalization.ts";
import { guardNumericInput, guardOptionalNumericInput } from "../numericInputGuard.ts";

/** Committed material-register lines offered to the worksheet; `current` is false once the takeoff changed after the build. */
export type PriceBookBomSource = BomPricingSource & { current: boolean };
const describeChanges = (changes: BomPricingChange[]) => changes.map(change => change.kind === "updated" ? `${change.key} ${change.from} → ${change.to}`
  : change.kind === "added" ? `${change.key} added (${change.quantity})` : `${change.key} removed`).join("; ");

type SourceFile = { fileName: string; sizeBytes: number; sha256: string } & ({ kind: "csv"; text: string } | { kind: "xlsx"; workbook: PriceWorkbook });
type RateSelection = { bookId: string; revision: number; sourceLine: number };
function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadWorkbook(bytes: Uint8Array, name: string) {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes).buffer], { type: XLSX_MIME }));
  const link = document.createElement("a"); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** A long typed description gets a short fingerprint in its book name so two long descriptions never share a book; it is not shown on the worksheet. */
const displayBookName = (name: string) => name.replace(/ #[0-9a-f]{6} \(/, " (");
const taxLabel = (basis: string) => basis === "inclusive" ? "tax included" : basis === "exclusive" ? "tax excluded" : "tax not stated";

/** Project-local supplier imports and explicitly priced worksheet. Existing takeoff and quote rates are untouched. */
export function PriceBookPanel({ jobId, onSessionChange, bom: materialBom = null, stockRequest = null, takeoffOffers: takeoffOffersFromTakeoff = null }: { jobId: string; onSessionChange?: (session: PriceBookSession | null) => void; bom?: PriceBookBomSource | null; stockRequest?: BomBuildRequest | null; takeoffOffers?: TakeoffQuantityOffer[] | null }) {
  // What can be priced from the drawing: the takeoff's items and traced runs, and the wall runs of the automatic-trace 3D model once it is open (walk 37 L1).
  const sourceModel = useSourceModelParts().current;
  const takeoffOffers = useMemo(() => takeoffOffersFromTakeoff ? withModelWallOffers(takeoffOffersFromTakeoff, sourceModel) : null, [takeoffOffersFromTakeoff, sourceModel]);
  const [session, setSession] = useState<PriceBookSession | null>(null), [busy, setBusy] = useState(false), [notice, setNotice] = useState("");
  const [saveState, setSaveState] = useState<PriceBookSaveState | null>(null), lastAttempt = useRef<{ next: PriceBookLibrary; message: string } | null>(null);
  const [tab, setTab] = useState<"library" | "import" | "worksheet">("library"), [archived, setArchived] = useState(false), [search, setSearch] = useState("");
  const [file, setFile] = useState<SourceFile | null>(null), [delimiter, setDelimiter] = useState<"," | ";" | "\t">(","), [mapping, setMapping] = useState<PriceMapping | null>(null);
  const [worksheet, setWorksheet] = useState(""), [headerRow, setHeaderRow] = useState(1), [headerRowText, setHeaderRowText] = useState("1"), [headerRowError, setHeaderRowError] = useState(""), [readingWorkbook, setReadingWorkbook] = useState(false);
  const [name, setName] = useState(""), [targetId, setTargetId] = useState(""), [supplier, setSupplier] = useState(""), [currency, setCurrency] = useState("AUD"), [decimals, setDecimals] = useState(2);
  const [tax, setTax] = useState<"inclusive" | "exclusive" | "unspecified">("unspecified"), [taxPercent, setTaxPercent] = useState(""), [taxPercentError, setTaxPercentError] = useState(""), [effectiveDate, setEffectiveDate] = useState(""), [sourceReference, setSourceReference] = useState("");
  const lastValidTaxPercent = useRef("");
  const [review, setReview] = useState<PriceImport | null>(null), [selection, setSelection] = useState<RateSelection | null>(null), [quantity, setQuantity] = useState(""), [quantityBlurError, setQuantityBlurError] = useState(""), [takeoffItem, setTakeoffItem] = useState("");
  const lastValidQuantity = useRef("");
  const [evidenceLineId, setEvidenceLineId] = useState<string | null>(null);
  const [highlightedLineId, setHighlightedLineId] = useState<string | null>(null);
  const [typedRateOpen, setTypedRateOpen] = useState(true);
  const input = useRef<HTMLInputElement>(null), generation = useRef(0), currentJob = useRef(jobId); currentJob.current = jobId;
  const workbookRead = useRef<AbortController | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const lineQuantityRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    generation.current++; workbookRead.current?.abort(); setSaveState(null); lastAttempt.current = null; setBusy(false); setReadingWorkbook(false); const opened = readBrowserPriceBooks(jobId); setSession(opened); setFile(null); setMapping(null); setReview(null); setSelection(null); setNotice(""); setTargetId(""); setTab(opened.value.books.length === 0 || opened.value.worksheet.length > 0 ? "worksheet" : "library");
    return () => { generation.current++; workbookRead.current?.abort(); };
  }, [jobId]);
  // #37: Escape closes SourceEvidenceDrawer or cancels an in-flight workbook import cleanly.
  useEffect(() => {
    if (!evidenceLineId && !readingWorkbook) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("dialog[open], [role='dialog'][aria-modal='true']")) return;
      if (evidenceLineId) {
        event.preventDefault();
        setEvidenceLineId(null);
      } else if (readingWorkbook) {
        event.preventDefault();
        generation.current++;
        workbookRead.current?.abort();
        setReadingWorkbook(false);
        setBusy(false);
        setNotice("Workbook import cancelled. Saved price books are unchanged.");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [evidenceLineId, readingWorkbook]);
  useEffect(() => {
    onSessionChange?.(session?.value.jobId === jobId ? session : null);
  }, [session, jobId, onSessionChange]);
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (event.key !== null && event.key !== priceBookKey(jobId)) return;
      if (event.storageArea !== null && event.storageArea !== localStorage) return;
      setSession(readBrowserPriceBooks(jobId));
      setReview(null);
      setNotice("Supplier library changed in another window. Saved rates were reloaded; review any pending import again.");
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [jobId]);
  useEffect(() => {
    const focusLine = (lineId: string) => {
      setTab("worksheet");
      setHighlightedLineId(lineId);
      setEvidenceLineId(lineId);
      setTimeout(() => {
        document.querySelector<HTMLElement>(`[data-worksheet-line-id="${CSS.escape(lineId)}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 60);
    };
    const pending = consumePendingQuoteTraceToEstimate(jobId);
    if (pending) focusLine(pending.lineId);
    return subscribeQuoteTraceToEstimate((payload) => {
      if (payload.projectId === jobId) focusLine(payload.lineId);
    });
  }, [jobId]);
  const value = session?.value.jobId === jobId ? session.value : null;
  const stock = useMemo((): { plan: FencingStockPlan | null; error: string } => {
    if (!value?.fencingStockRules?.length) return { plan: null, error: "" };
    if (!materialBom?.current || !stockRequest) return { plan: null, error: "Rebuild or restore the source-matched register before using its stock purchase quantities." };
    try { return { plan: buildFencingStockPlan(stockRequest, materialBom, value.fencingStockRules), error: "" }; }
    catch (error) { return { plan: null, error: priceBookError(error) }; }
  }, [materialBom, stockRequest, value?.fencingStockRules]);
  const bom = useMemo(() => materialBom ? { ...materialBom, current: materialBom.current && !stock.error, lines: stock.plan?.lines ?? materialBom.lines } : null, [materialBom, stock]);
  const selectedSheet = file?.kind === "xlsx" ? file.workbook.sheets.find(sheet => sheet.name === worksheet) : null;
  const { table, parseError } = useMemo((): { table: CsvTable | null; parseError: string } => {
    try { return { table: file?.kind === "csv" ? parsePriceCsv(file.text, delimiter, headerRow) : selectedSheet ? workbookPriceTable(selectedSheet, headerRow) : null, parseError: "" }; }
    catch (error) { return { table: null, parseError: priceBookError(error) }; }
  }, [file, delimiter, headerRow, selectedSheet]);
  function changeSource(next: { worksheet?: string; headerRow?: number; delimiter?: typeof delimiter }) {
    const selectedWorksheet = next.worksheet ?? worksheet, selectedHeader = next.headerRow ?? headerRow, separator = next.delimiter ?? delimiter;
    setWorksheet(selectedWorksheet); setHeaderRow(selectedHeader); if (next.headerRow !== undefined) { setHeaderRowText(String(selectedHeader)); setHeaderRowError(""); } setDelimiter(separator); setReview(null);
    try {
      const sheet = file?.kind === "xlsx" ? file.workbook.sheets.find(item => item.name === selectedWorksheet) : null;
      const updated = file?.kind === "csv" ? parsePriceCsv(file.text, separator, selectedHeader) : sheet ? workbookPriceTable(sheet, selectedHeader) : null;
      setMapping(updated ? suggestPriceMapping(updated.headers) : null);
    } catch { setMapping(null); }
  }
  const rows = table && mapping ? previewPriceRows(table, mapping) : null;
  const book = value?.books.find(b => b.id === selection?.bookId), revision = book?.revisions.find(r => r.revision === selection?.revision), rate = revision?.rows.find(r => r.sourceLine === selection?.sourceLine);
  const units = useUnitSystem();
  // U-11: with imperial chosen a rate per m, m2 or m3 is shown per ft, sq ft or cu yd and its quantity is typed in that unit; the line is saved metric.
  const shownUnit = units === "imperial" && rate ? imperialUnitOf(rate.unit) : null;
  const lineQuantity = shownUnit && rate && quantity ? typedQuantityToMetric(quantity, shownUnit) ?? "" : quantity;
  let amount = "", quantityError = "";
  if (shownUnit && quantity && !lineQuantity) quantityError = shownUnit === "ft" ? "Type the quantity in feet, such as 13.5, or in feet and inches, such as 13' 6\"." : `Type the quantity in ${shownUnit}, such as 135.`;
  else if (rate && rate.rate !== null && revision && lineQuantity) try { amount = priceLineAmount(rate.rate, lineQuantity, revision.metadata.amountDecimals); } catch (error) { quantityError = priceBookError(error); }
  async function save(next: PriceBookLibrary, message: string) {
    if (!session || busy) return false;
    const savingJob = jobId;
    setBusy(true); setNotice(""); setSaveState({ kind: "saving" }); lastAttempt.current = { next, message };
    try { const saved = await savePriceBooks(session, next); if (currentJob.current === savingJob) { setSession(saved); setNotice(message); lastAttempt.current = null; setSaveState(nextSaveState(null, { ok: true, revision: saved.value.revision, at: new Date().toISOString() })); } return true; }
    catch (error) { if (currentJob.current === savingJob) { setNotice(""); setSaveState(nextSaveState(null, { ok: false, message: priceBookError(error), at: new Date().toISOString() })); } return false; }
    finally { setBusy(false); }
  }
  async function saveStockRules(rules: FencingStockRule[]) {
    if (!value || !materialBom) throw Error("Open a material register first.");
    let next = priceBookLibrarySchema.parse({ ...value, fencingStockRules: rules, revision: value.revision + 1 });
    if (rules.length && (!materialBom.current || !stockRequest)) throw Error("Rebuild and restore the source-matched material register before saving stock rules.");
    const source = rules.length ? { ...materialBom, lines: buildFencingStockPlan(stockRequest!, materialBom, rules).lines } : materialBom;
    if (source.current) next = syncBomPricedLines(next, source).library;
    if (!(await save(priceBookLibrarySchema.parse({ ...next, revision: value.revision + 1 }), "Stock rules saved. Review the lengths to buy and map their supplier rates."))) throw Error("Stock rules were not saved; check the library notice.");
  }
  // Linked lines follow each new committed material register; a stale register never changes prices.
  const bomSignature = bom?.current ? JSON.stringify([bom.commitRevision, bom.lines]) : null;
  useEffect(() => {
    if (!bom?.current || !value || busy || session?.blocked || !(value.bomMappings?.length || value.worksheet.some(line => line.bom))) return;
    try {
      const synced = syncBomPricedLines(value, bom);
      if (synced.library.revision !== value.revision)
        void save(synced.library, synced.changes.length ? `Priced lines updated from material register ${bom.commitRevision}: ${describeChanges(synced.changes)}.` : `Priced lines linked to material register ${bom.commitRevision}.`);
    } catch (error) { setNotice(priceBookError(error)); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bomSignature, value?.revision, busy]);
  function saveMapping(key: string, rate: string, normalization: UnitNormalization, roundUp: boolean, reason: string, kind: NoRateKind = "no-rate") {
    if (!value || !bom) return;
    try {
      const [bookId, revision, sourceLine] = rate.split("|");
      const mapped = rate ? setBomMapping(value, { key, bookId, bookRevision: Number(revision), sourceLine: Number(sourceLine), normalization, rounding: roundUp ? "up" : "exact" })
        : reason.trim() ? setBomNoRate(value, bom, key, reason, undefined, kind) : clearBomMapping(value, key);
      const synced = bom.current ? syncBomPricedLines(mapped, bom).library : mapped;
      void save(priceBookLibrarySchema.parse({ ...synced, revision: value.revision + 1 }), rate ? `${key} priced from the material register.` : reason.trim() ? `${key}: ${kind === "quoted-only" ? "priced only on a supplier quote" : "no-rate reason"} saved for register ${bom.commitRevision}.` : `${key} is no longer priced from the material register.`);
    } catch (error) { setNotice(priceBookError(error)); }
  }
  async function chooseFile(candidate: File | undefined) {
    if (!candidate) return;
    const ticket = ++generation.current; setBusy(true); setNotice(""); setReview(null); setFile(null); setMapping(null);
    try {
      if (!candidate.size || candidate.size > PRICE_CSV_LIMIT) throw Error("Choose a non-empty CSV or XLSX file up to 2 MB.");
      if (!/\.(csv|tsv|xlsx)$/i.test(candidate.name)) throw Error("Choose a CSV, TSV or XLSX file. Legacy XLS, XLSM and password-protected workbooks are not supported.");
      const bytes = await candidate.arrayBuffer();
      const sha256 = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map(b => b.toString(16).padStart(2, "0")).join("");
      if (ticket !== generation.current) return;
      const common = { fileName: candidate.name, sizeBytes: candidate.size, sha256 };
      setName(candidate.name.replace(/\.(csv|tsv|xlsx)$/i, "").slice(0, 120)); setWorksheet(""); setHeaderRow(1);
      if (/\.xlsx$/i.test(candidate.name)) {
        const controller = new AbortController(); workbookRead.current?.abort(); workbookRead.current = controller; setReadingWorkbook(true);
        const workbook = await readPriceWorkbookInWorker(bytes, controller.signal);
        if (ticket === generation.current) setFile({ ...common, kind: "xlsx", workbook });
      } else {
        const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes), separator = /\.tsv$/i.test(candidate.name) ? "\t" : delimiter;
        setDelimiter(separator); setFile({ ...common, kind: "csv", text });
        try { const parsed = parsePriceCsv(text, separator); setHeaderRow(parsed.headerLine ?? 1); setMapping(suggestPriceMapping(parsed.headers)); } catch { /* Header row/separator can be corrected in the preview. */ }
      }
    } catch (error) { if (ticket === generation.current) setNotice(priceBookError(error)); }
    finally { if (ticket === generation.current) { setBusy(false); setReadingWorkbook(false); } }
  }
  function prepareReview() {
    try {
      if (!file || !table || !mapping || !rows || rows.errors.length) throw Error("Resolve the sheet and row errors before review.");
      if (!targetId && !name.trim()) throw Error("Name this price book.");
      if (taxPercent && !/^\d{1,3}(?:\.\d{1,6})?$/.test(taxPercent)) throw Error("Tax percent must be a decimal from 0 to 100.");
      setReview(priceImportSchema.parse({ metadata: { supplier, currency, amountDecimals: decimals, taxBasis: tax,
        taxPercent: tax === "unspecified" || !taxPercent ? null : Number(taxPercent), effectiveDate, sourceReference },
        source: { fileName: file.fileName, sha256: file.sha256, sizeBytes: file.sizeBytes, kind: file.kind, headerRow,
          ...(file.kind === "xlsx" ? { worksheet } : { delimiter }), headers: table.headers, mapping }, rows: rows.rows }));
      setNotice("");
    } catch (error) { setNotice(priceBookError(error)); }
  }
  // Walk 37 B1: a rate the person types is kept as a typed price book revision and priced at once; nothing is saved if it is refused.
  async function addTypedLine(typed: TypedRateInput): Promise<string | null> {
    if (!value) return "The price books are not loaded yet.";
    let added;
    try { added = await addTypedPricedLine(value, typed); }
    catch (error) { return priceBookError(error); } // a refusal is shown beside the Add button, not in the status line far below
    return (await save(added.library, added.message)) ? null : "The line was not saved. The reason is in the saved-status line under the lines.";
  }
  const typedCurrency = value?.books.at(-1)?.revisions.at(-1)?.metadata.currency ?? "AUD";
  function chooseRate(b: PriceBook, rev: number, sourceLine: number) { setSelection({ bookId: b.id, revision: rev, sourceLine }); setQuantity(""); lastValidQuantity.current = ""; setQuantityBlurError(""); setTakeoffItem(""); setTab("worksheet"); setNotice(""); }
  const disabled = busy || !value || session?.blocked;
  // #219 / #38: Name every missing required field or validation blocker beside the Review import button, with a 1-click jump to fix.
  const importMissing: string[] = [];
  const importFixes: { label: string; selector: string }[] = [];
  const addImportIssue = (label: string, fixLabel: string, selector: string) => {
    importMissing.push(label);
    importFixes.push({ label: fixLabel, selector });
  };
  if (file) {
    if (file.kind === "xlsx" && !worksheet) addImportIssue("Workbook worksheet", "Fix: Choose worksheet", 'select[aria-label="Workbook worksheet"]');
    if (parseError) addImportIssue("Fix file parse error", "Fix: Check header row", 'input[aria-label="Price header row"]');
    if (rows?.errors.length) addImportIssue(`Fix ${rows.errors.length} row ${rows.errors.length === 1 ? "error" : "errors"}`, "Fix: Check mapping", "fieldset select");
    if (!rows && !parseError && (file.kind !== "xlsx" || worksheet)) addImportIssue("Match required columns (Description, Unit, Rate)", "Fix: Match columns", "fieldset select");
    if (!targetId && !name.trim()) addImportIssue("Price book name", "Fix: Enter book name", 'input[data-price-field="book-name"]');
    if (!supplier.trim()) addImportIssue("Supplier", "Fix: Enter supplier", 'input[data-price-field="supplier"]');
    if (!/^[A-Z]{3}$/.test(currency.trim())) addImportIssue("Currency code (3 letters, e.g. AUD)", "Fix: Enter currency", 'input[data-price-field="currency"]');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) addImportIssue("Effective date", "Fix: Enter date", 'input[data-price-field="effective-date"]');
    if (!sourceReference.trim()) addImportIssue("Source reference", "Fix: Enter reference", 'input[data-price-field="source-reference"]');
    if (tax !== "unspecified" && taxPercent && !/^\d{1,3}(?:\.\d{1,6})?$/.test(taxPercent)) addImportIssue("Tax percent (0 to 100)", "Fix: Edit tax %", 'input[data-price-field="tax-percent"]');
  }
  const firstImportFix = importFixes[0] ?? null;
  const reviewImportDisabledReason = disabled
    ? (session?.blocked ? "Price book storage is blocked; reload library first." : busy ? "Wait for the current file or save operation to finish." : "Price books are still loading.")
    : importMissing.length > 0
      ? `Required before review: ${importMissing.join(", ")}.`
      : null;
  const addLineDisabledReason = disabled
    ? (session?.blocked ? "Price book storage is blocked; reload library before adding lines." : busy ? "Wait for the current save to finish." : "Price books are still loading.")
    : !quantity.trim()
      ? "Enter a positive quantity above to calculate the line amount."
      : (quantityError || quantityBlurError)
        ? (quantityError || quantityBlurError)
        : !amount
          ? "Enter a valid positive quantity to enable adding this line."
          : null;
  const staleCount = takeoffOffers && value ? staleTakeoffLines(value, takeoffOffers).length : 0;
  const savedNote = <p className="price-help">Saved with this project on this device. Rates you type or import are in the Library tab; the reference price sheet in Settings is a separate list. Map material-register items to rates once and their priced lines follow each new material build; other worksheet quantities are entered by you.</p>;
  const statusNodes = saveState ? <p role="status" data-save-state={saveState.kind} className={saveState.kind === "failed" ? "price-warning" : "price-help"}>{describeSaveState(saveState)}{saveState.kind === "failed" && lastAttempt.current && <> <button className="pill" disabled={busy} onClick={() => { const a = lastAttempt.current; if (a) void save(a.next, a.message).then(ok => { if (ok) setSelection(null); }); }}>Retry save</button></>}</p> : null;
  return <section ref={sectionRef} className="price-books" aria-label="Project price books" data-price-import-state={readingWorkbook ? "loading" : review ? "review" : file ? parseError || rows?.errors.length ? "invalid" : table && mapping ? "ready" : "choose-sheet" : "idle"} data-price-import-rows={rows?.rows.length ?? 0}>
    <header><div><h2>Price books</h2><p>Import supplier sheets, preserve revisions and apply chosen rates to a priced worksheet.</p></div>
      <button className="pill" disabled={busy} onClick={() => { setSession(readBrowserPriceBooks(jobId)); setReview(null); setNotice("Library reloaded."); }}><RefreshCw size={16} />Reload library</button></header>
    <div className="price-tabs" role="group" aria-label="Price book views">
      <button className="pill" aria-pressed={tab === "library"} onClick={() => setTab("library")}>Library ({value?.books.length ?? 0})</button>
      {!isUploadDisabled() && <button className="pill" aria-pressed={tab === "import"} onClick={() => setTab("import")}><FileUp size={16} />Import price sheet</button>}
      <button className="pill" aria-pressed={tab === "worksheet"} onClick={() => setTab("worksheet")}>Priced worksheet ({value?.worksheet.length ?? 0})</button>
    </div>
    {session?.error && <p className="price-notice" role="alert">{session.error}</p>}
    {/* On the Priced worksheet tab the notice and the saved status sit under the lines, so a message after Add reviewed priced line never pushes the lines down; a failed save stays on top. */}
    {(tab !== "worksheet" || saveState?.kind === "failed") && statusNodes}
    {tab !== "worksheet" && notice && <p className="price-notice" role="status">{notice}</p>}
    {tab !== "worksheet" && savedNote}
    {tab === "import" && !isUploadDisabled() && <>
      <div className="price-actions"><button className="pill" disabled={disabled} onClick={() => input.current?.click()}><FileUp size={16} />Choose CSV or Excel workbook</button>
        <button className="pill" onClick={() => download(priceCsvTemplate(), "price-book-template.csv")}><Download size={16} />CSV template</button></div>
      <input ref={input} hidden type="file" accept=".csv,.tsv,.xlsx,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="Supplier price file" onChange={e => { void chooseFile(e.target.files?.[0]); e.target.value = ""; }} />
      <p className="price-help">CSV/TSV or XLSX, up to 2 MB / 5,000 rates. Select one worksheet and its header row. Formulas are never calculated; mapped formula cells must be replaced with reviewed values. Rates use decimal points and up to 6 decimal places, without currency symbols or thousands separators.</p>
      {readingWorkbook && <div className="price-notice" role="status"><p>Reading workbook worksheets…</p><button className="pill" onClick={() => { generation.current++; workbookRead.current?.abort(); setReadingWorkbook(false); setBusy(false); setNotice("Workbook import cancelled. Saved price books are unchanged."); }}>Cancel workbook reading</button></div>}
      {file && <>
        <p><strong>{file.fileName}</strong> · {file.sizeBytes.toLocaleString()} bytes</p>
        {!review && <>
          <p className="price-help">Fields marked * are required before reviewing the import.</p>
          <div className="price-fields">
          {file.kind === "csv" ? <label>Separator<select aria-label="Price file separator" value={delimiter} onChange={e => changeSource({ delimiter: e.target.value as typeof delimiter })}><option value=",">Comma</option><option value=";">Semicolon</option><option value={"\t"}>Tab</option></select></label> : <label>Workbook worksheet *<select aria-label="Workbook worksheet" required aria-required="true" value={worksheet} onChange={e => changeSource({ worksheet: e.target.value, headerRow: 1 })}><option value="">Choose a worksheet</option>{file.workbook.sheets.map(sheet => <option key={sheet.name} value={sheet.name}>{sheet.name}{sheet.issue ? " (needs a smaller table)" : ""}</option>)}</select></label>}
          <label>Header row *<input aria-label="Price header row" required aria-required="true" type="number" min={1} max={100} value={headerRowText} aria-invalid={headerRowError ? true : undefined} onChange={e => { const raw = e.target.value; setHeaderRowText(raw); setHeaderRowError(""); const check = guardNumericInput(raw, { mode: "positive", integer: true, min: 1, max: 100 }); if (check.ok) changeSource({ headerRow: check.value }); }} onBlur={e => { const check = guardNumericInput(e.currentTarget.value, { mode: "positive", integer: true, min: 1, max: 100, label: "Header row" }); if (!check.ok) { setHeaderRowError(check.error); setHeaderRowText(String(headerRow)); return; } setHeaderRowError(""); setHeaderRowText(String(check.value)); if (check.value !== headerRow) changeSource({ headerRow: check.value }); }} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} />{headerRowError && <span role="alert" className="price-warning">{headerRowError}</span>}</label>
          <label>Save as<select value={targetId} onChange={e => setTargetId(e.target.value)}><option value="">New price book</option>{value?.books.filter(b => !b.archived).map(b => <option key={b.id} value={b.id}>New revision of {b.name}</option>)}</select></label>
          {!targetId && <label>Price book name *<input data-price-field="book-name" required aria-required="true" maxLength={120} value={name} onChange={e => setName(e.target.value)} /></label>}
          <label>Supplier *<input data-price-field="supplier" required aria-required="true" maxLength={200} value={supplier} onChange={e => setSupplier(e.target.value)} /></label>
          <label>Currency code *<input data-price-field="currency" required aria-required="true" maxLength={3} value={currency} onChange={e => setCurrency(e.target.value.toUpperCase())} /></label>
          <label>Amount decimal places<select value={decimals} onChange={e => setDecimals(Number(e.target.value))}>{[0, 1, 2, 3, 4].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
          <label>Tax basis<select value={tax} onChange={e => setTax(e.target.value as typeof tax)}><option value="unspecified">Unspecified</option><option value="exclusive">Tax excluded</option><option value="inclusive">Tax included</option></select></label>
          {tax !== "unspecified" && <label>Tax percent (optional)<input data-price-field="tax-percent" inputMode="decimal" value={taxPercent} aria-invalid={taxPercentError ? true : undefined} onChange={e => { const raw = e.target.value; setTaxPercentError(""); if (guardOptionalNumericInput(raw, { mode: "nonnegative", max: 100 }).ok) lastValidTaxPercent.current = raw; setTaxPercent(raw); }} onBlur={e => { const check = guardOptionalNumericInput(e.currentTarget.value, { mode: "nonnegative", max: 100, label: "Tax percent", unit: "%" }); if (!check.ok) { setTaxPercentError(check.error); setTaxPercent(lastValidTaxPercent.current); return; } setTaxPercentError(""); lastValidTaxPercent.current = e.currentTarget.value; }} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} placeholder="Leave blank if unknown" />{taxPercentError && <span role="alert" className="price-warning">{taxPercentError}</span>}</label>}
          <label>Effective date *<input data-price-field="effective-date" required aria-required="true" type="date" value={effectiveDate} onChange={e => setEffectiveDate(e.target.value)} /></label>
          <label className="price-wide">Source reference *<input data-price-field="source-reference" required aria-required="true" maxLength={2000} value={sourceReference} onChange={e => setSourceReference(e.target.value)} placeholder="Supplier quote number, catalogue or source URL" /></label>
        </div></>}
        {!review && selectedSheet && <details className="price-source-preview" open><summary>Worksheet preview — first 8 populated rows</summary><p className="price-help">Use the row numbers to choose your headings. {selectedSheet.formulaCells} formula cells detected in this sheet. Formula values are not read or calculated.</p><div className="price-table-wrap"><table><thead><tr><th>Row</th>{Array.from({ length: Math.min(8, selectedSheet.rows[0]?.cells.length ?? 0) }, (_, i) => <th key={i}>{String.fromCharCode(65 + i)}</th>)}</tr></thead><tbody>{selectedSheet.rows.slice(0, 8).map(row => <tr key={row.line}><th>{row.line}</th>{row.cells.slice(0, 8).map((cell, i) => <td key={i}>{row.cellErrors?.[i] ? <span title={row.cellErrors[i]}>Needs review</span> : cell}</td>)}</tr>)}</tbody></table></div></details>}
        {parseError && <p role="alert">{parseError}</p>}
        {!review && table && mapping && <fieldset><legend>Match your columns</legend><div className="price-fields">{(["stockCode", "description", "unit", "rate", "pack", "stock", "delivery"] as const).map(field => <label key={field}>{({ stockCode: "Stock code (optional)", description: "Description *", unit: "Unit *", rate: "Rate *", pack: "Pack size (optional)", stock: "Stock or lead time (optional)", delivery: "Delivery (optional)" })[field]}<select value={mapping[field] ?? -1} onChange={e => setMapping({ ...mapping, [field]: Number(e.target.value) < 0 ? null : Number(e.target.value) })}>{field === "stockCode" && <option value={-1}>No stock code</option>}{(field === "pack" || field === "stock" || field === "delivery") && <option value={-1}>Not in this sheet</option>}{table.headers.map((header, i) => <option key={i} value={i}>{i + 1}: {header || "Unnamed column"}</option>)}</select></label>)}</div><p className="price-help">Pack size, stock and delivery are kept in the supplier's own words. A blank cell, or no column, is shown as not stated.</p></fieldset>}
        {!!rows?.errors.length && <div className="price-notice" role="alert"><strong>Import blocked until these lines are corrected</strong><ul>{rows.errors.map((error, i) => <li key={i}>{error}</li>)}</ul><p>No rates have been saved.</p></div>}
        {rows && !rows.errors.length && <><p>{rows.rows.length} valid rates · previewing the first {Math.min(20, rows.rows.length)}</p><div className="price-table-wrap"><table><thead><tr><th>Source line</th><th>Stock code</th><th>Description</th><th>Unit</th><th>Rate</th><th>Pack, stock and delivery</th></tr></thead><tbody>{rows.rows.slice(0, 20).map(row => <tr key={row.sourceLine} data-price-conditions={priceConditionsText(row.conditions)}><td>{row.sourceLine}</td><td>{row.stockCode || "—"}</td><td>{row.description}</td><td className="price-scalar">{row.unit}</td><td className="price-scalar">{row.rate === null ? "Quoted only" : quoteRate(row.rate)}</td><td>{priceConditionsText(row.conditions)}</td></tr>)}</tbody></table></div></>}
        {review ? <div className="price-review"><h3>Review before saving</h3><p>{targetId ? `Append revision to ${value?.books.find(b => b.id === targetId)?.name}` : `Create ${name}`} · {review.rows.length} rates</p>
          <p>{review.metadata.supplier} · {review.metadata.currency} · {taxLabel(review.metadata.taxBasis)}{review.metadata.taxPercent !== null ? ` (${review.metadata.taxPercent}%)` : ""} · effective {review.metadata.effectiveDate}</p>
          <p>{review.metadata.sourceReference}</p><p className="price-help">{review.source.kind === "xlsx" ? `Worksheet: ${review.source.worksheet} · ` : ""}Header row: {review.source.headerRow ?? 1}. Existing revisions and priced lines remain unchanged. Saving the book does not apply any rate.</p>
          <div className="price-actions"><button className="pill primary" disabled={disabled} onClick={() => { if (value) { try { const next = appendPriceBookRevision(value, review, name, targetId || null); void save(next, "Price book revision saved. Choose a rate in the library to price a line.").then(ok => { if (ok) { setReview(null); setFile(null); setTab("library"); } }); } catch (error) { setNotice(priceBookError(error)); } } }}>Save reviewed price book</button><button className="pill" disabled={busy} onClick={() => setReview(null)}>Back to mapping</button></div>
        </div> : <div className="price-actions"><button className="pill primary" disabled={disabled || importMissing.length > 0} title={reviewImportDisabledReason ?? undefined} aria-describedby={reviewImportDisabledReason ? "review-import-missing" : undefined} onClick={prepareReview}>Review import</button>{reviewImportDisabledReason && <p id="review-import-missing" className="price-help" role="status" data-testid="review-import-missing">{reviewImportDisabledReason}{firstImportFix && <> <button type="button" className="pill" data-testid="fix-review-import-btn" onClick={() => { const el = sectionRef.current?.querySelector<HTMLElement>(firstImportFix!.selector); el?.scrollIntoView({ block: "center" }); el?.focus({ preventScroll: true }); }}>{firstImportFix.label}</button></>}</p>}</div>}
      </>}
    </>}
    {tab === "library" && <>
      <div className="price-toolbar"><label>Find a price book<input value={search} onChange={e => setSearch(e.target.value)} placeholder="Name or supplier" /></label><button className="pill" aria-pressed={archived} onClick={() => setArchived(!archived)}><Archive size={16} />{archived ? "Show active" : "Show archived"}</button></div>
      {!value?.books.some(b => b.archived === archived) && <div className="price-empty"><h3>{archived ? "No archived price books" : "Keep supplier pricing in one place"}</h3><p>Import a supplier sheet, check its columns and source, then save a named revision. Every applied line keeps the rate version you chose.</p></div>}
      {value?.books.filter(b => b.archived === archived && `${b.name} ${b.revisions.at(-1)?.metadata.supplier}`.toLowerCase().includes(search.toLowerCase())).map(b => <BookCard key={b.id} book={b} disabled={!!disabled} onUse={(rev, line) => chooseRate(b, rev, line)} onSaveName={nextName => { try { void save(editPriceBook(value, b.id, { name: nextName }), "Price book renamed."); } catch (error) { setNotice(priceBookError(error)); } }} onArchive={() => { try { void save(editPriceBook(value, b.id, { archived: !b.archived }), b.archived ? "Price book restored." : "Price book archived. Applied lines are preserved."); } catch (error) { setNotice(priceBookError(error)); } }} />)}
    </>}
    {tab === "worksheet" && <>
      <section className="price-lines" aria-label="Priced lines">
      <details className="price-typed-details" open={typedRateOpen} onToggle={e => setTypedRateOpen(e.currentTarget.open)}><summary>Price a line with your own rate</summary>
        <TypedRateForm key={jobId} jobId={jobId} disabled={!!disabled} currency={typedCurrency} offers={takeoffOffers ?? []} onAdd={addTypedLine} /></details>
      {rate && rate.rate !== null && revision && book && <div className="price-review"><h3>Review priced line</h3><p><strong>{rate.description}</strong> · {rate.stockCode || "No stock code"}</p><p>{shownUnit ? <>{shownRate(rate.rate, rate.unit)} {revision.metadata.currency} / {shownUnit} (saved as {quoteRate(rate.rate)} / {rate.unit})</> : <>{quoteRate(rate.rate)} {revision.metadata.currency} / {rate.unit}</>} · {taxLabel(revision.metadata.taxBasis)} · {book.name} revision {revision.revision}</p>
        {book.revisions.length > revision.revision && <p>A newer revision exists. This line will use the older revision you selected.</p>}
        <label>Quantity ({shownUnit ?? rate.unit})<input ref={lineQuantityRef} inputMode="decimal" value={quantity} aria-invalid={(quantityError || quantityBlurError) ? true : undefined} onChange={e => { const raw = e.target.value; setQuantityBlurError(""); if (!raw.trim() || guardNumericInput(raw, { mode: "positive" }).ok) lastValidQuantity.current = raw; setQuantity(raw); }} onBlur={e => { const raw = e.currentTarget.value; if (!raw.trim()) return; if (shownUnit === "ft" && /['"]/.test(raw)) { if (!typedQuantityToMetric(raw, shownUnit)) { setQuantityBlurError("Type the quantity in feet, such as 13.5, or in feet and inches, such as 13' 6\"."); setQuantity(lastValidQuantity.current); } return; } const check = guardNumericInput(raw, { mode: "positive", label: "Quantity", unit: shownUnit ?? rate.unit }); if (!check.ok) { setQuantityBlurError(check.error); setQuantity(lastValidQuantity.current); return; } setQuantityBlurError(""); lastValidQuantity.current = raw; }} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} /></label>{(quantityError || quantityBlurError) && <p role="alert">{quantityError || quantityBlurError}</p>}
        {!!takeoffOffers?.length && <label>Quantity from the takeoff<select aria-label="Quantity from the takeoff" value={takeoffItem} onChange={e => { const id = e.target.value; setTakeoffItem(id); const picked = takeoffOffers.find(o => o.itemId === id); if (picked) { const nextQty = shownUnit && imperialUnitOf(picked.unit) === shownUnit ? offerQuantity(picked.quantity, picked.unit, units).quantity : picked.quantity; setQuantity(nextQty); lastValidQuantity.current = nextQty; setQuantityBlurError(""); } }}>
          <option value="">Type it myself</option>{takeoffOffers.map(o => <option key={o.itemId} value={o.itemId}>{o.label}: {shownQuantity(o.quantity, o.unit, units)}</option>)}</select></label>}
        {rate && takeoffItem && (() => { const picked = takeoffOffers?.find(o => o.itemId === takeoffItem); return picked && picked.unit !== rate.unit.trim().toLowerCase().replace("\u00b2", "2") ? <p role="alert" className="price-warning">The takeoff counts this in {picked.unit} but the rate is per {rate.unit}. Check the unit before adding the line.</p> : null; })()}
        {amount && <p className="price-amount">Line amount: {revision.metadata.currency} {amount} · {taxLabel(revision.metadata.taxBasis)}</p>}
        <div className="price-actions"><button className="pill primary" disabled={disabled || !amount} title={addLineDisabledReason ?? undefined} aria-describedby={addLineDisabledReason ? "add-priced-line-reason" : undefined} onClick={() => { if (value && selection) { try { const pickedOffer = takeoffOffers?.find(o => o.itemId === takeoffItem); const baseLink = linkFor(pickedOffer, lineQuantity); const wasteMatch = pickedOffer?.basis.match(/measured\s+([0-9.]+)\s+plus\s+([0-9.]+)%\s+allowance/i); const enrichedLink = baseLink && wasteMatch && Number(wasteMatch[2]) > 0 ? { ...baseLink, wastePercent: Number(wasteMatch[2]), measuredQuantity: wasteMatch[1] } : baseLink; void save(addPricedLine(value, selection.bookId, selection.revision, selection.sourceLine, lineQuantity, undefined, undefined, enrichedLink), "Reviewed rate applied to the priced worksheet.").then(ok => { if (ok) setSelection(null); }); } catch (error) { setNotice(priceBookError(error)); } } }}><Plus size={16} />Add reviewed priced line</button><button className="pill" onClick={() => setSelection(null)}>Cancel line</button></div>
        {addLineDisabledReason && <p id="add-priced-line-reason" className="price-help" data-testid="add-priced-line-reason">{addLineDisabledReason} <button type="button" className="pill" data-testid="fix-add-priced-line-btn" onClick={() => { if (session?.blocked) { setSession(readBrowserPriceBooks(jobId)); setNotice("Library reloaded."); } else lineQuantityRef.current?.focus({ preventScroll: true }); }}>{session?.blocked ? "Fix: Reload library" : "Fix: Enter quantity"}</button></p>}
      </div>}
      {!!value?.worksheet.length && value && <p className="price-lines-summary" role="group" aria-label="Priced lines summary" data-testid="price-lines-summary"><strong>{value.worksheet.length} priced line{value.worksheet.length === 1 ? "" : "s"}</strong>{staleCount > 0 && <span role="status" className="price-warning" data-takeoff-stale-count>{staleCount} line{staleCount === 1 ? " is" : "s are"} out of date with the takeoff</span>}{pricedWorksheetTotals(value).map((total, i) => <span key={i}>{total.currency} {total.amount} · {taxLabel(total.taxBasis)}</span>)}<button type="button" className="pill" onClick={() => document.querySelector<HTMLElement>("nav.section-jump")?.scrollIntoView({ block: "start", behavior: "instant" as ScrollBehavior })}>Go to sections</button></p>}
      {!value?.worksheet.length && <div className="price-empty"><h3>No priced lines yet</h3><p>Type a quantity and your own rate above, or open a price book in the library and choose Use rate. You will review the quantity and amount before adding it.</p><button className="pill" onClick={() => setTab("library")}>Browse price books</button></div>}
      {value?.worksheet.map(line => { const resolved = resolvePricedLine(value, line); let basis = "";
        if (line.bom?.normalization) try { basis = normalizeMaterialQuantity({ quantity: line.bom.bomQuantity, materialUnit: line.bom.unit, supplierUnit: resolved.row.unit,
          normalization: line.bom.normalization, rounding: line.bom.rounding }).basis; }
        catch { basis = "Saved conversion basis no longer matches the source units; review this mapping."; }
        const rateAge = rateAgeDays(resolved.revision.metadata.effectiveDate);
        const rateStale = isRateStale(resolved.revision.metadata.effectiveDate);
        const isHighlighted = highlightedLineId === line.id;
        return <article className="price-book-card" key={line.id} data-worksheet-line-id={line.id} style={isHighlighted ? { borderColor: "#14532d", boxShadow: "0 0 0 2px rgba(20, 83, 45, 0.25)" } : undefined}><h3>{resolved.row.description}{line.assembly && <> <span className={`qt-badge ${line.assembly.basis === "override" ? "is-override" : "is-derived"}`}>{line.assembly.basis === "override" ? "Override" : "Assembly-derived"}</span></>}{line.assembly?.templateRef && <> <span className="qt-badge">Template &ldquo;{line.assembly.templateRef.templateName}&rdquo; v{line.assembly.templateRef.version}</span></>}{rateStale && <> <span className="qt-badge is-stale" data-testid="stale-rate-badge">Stale rate ({rateAge}d &gt;{STALE_RATE_DAYS}d)</span></>}</h3><p>{shownQuantityRate(line.quantity, resolved.row.unit, resolved.row.rate, units)} = <strong>{resolved.revision.metadata.currency} {resolved.amount}</strong> · {taxLabel(resolved.revision.metadata.taxBasis)}</p><div className="price-actions" style={{ marginTop: 6, marginBottom: 6 }}><button type="button" className="pill" data-testid="line-source-evidence-btn" onClick={() => { setEvidenceLineId(line.id); setHighlightedLineId(line.id); }}><ShieldCheck size={14} />Source evidence</button></div>{line.assembly && <p className="price-help" data-assembly-line={line.assembly.assemblyId}>Formula: <code className="qt-formula-code">{line.assembly.formula}</code> ({line.assembly.inputSummary}){line.assembly.basis === "override" ? ` · Computed ${line.assembly.computedQuantity}, overridden: ${line.assembly.overrideReason ?? "estimator override"}` : ""}</p>}<p className="price-help">{displayBookName(resolved.book.name)} · revision {line.bookRevision}{isTypedRateSupplier(resolved.revision.metadata.supplier) ? "" : ` · source line ${line.sourceLine}`} · {resolved.revision.metadata.supplier} · effective {resolved.revision.metadata.effectiveDate}</p><p className="price-help">{resolved.revision.metadata.sourceReference}</p>{!isTypedRateSupplier(resolved.revision.metadata.supplier) && <p className="price-help" data-price-conditions={priceConditionsText(resolved.row.conditions)}>{priceConditionsText(resolved.row.conditions)}</p>}{resolved.outdated && <p>Newer pricing is available. This applied line retains its original rate.</p>}{line.assembly && !disabled && <AssemblyOverrideControl line={line} onOverride={(qty, reason) => { try { void save(overrideAssemblyLineQuantity(value, line.id, qty, reason), `Recorded quantity override on ${resolved.row.description}.`); } catch (error) { setNotice(priceBookError(error)); } }} />}<TakeoffLineNote line={line} offers={takeoffOffers} disabled={!!disabled}
          onUpdate={() => { try { void save(updateLineFromTakeoff(value, line.id, takeoffOffers ?? []), `${resolved.row.description} updated to the takeoff quantity.`); } catch (error) { setNotice(priceBookError(error)); } }}
          onUnlink={() => { try { void save(unlinkTakeoffLine(value, line.id), `${resolved.row.description} keeps its quantity and no longer follows the takeoff.`); } catch (error) { setNotice(priceBookError(error)); } }} />{line.bom ? <p className="price-help" data-bom-linked={line.bom.key}>{line.bom.normalization ? <>Material register {line.bom.commitRevision}: {line.bom.key}. Dimensional basis: {basis}</> : <>Material register {line.bom.commitRevision}: {line.bom.key} {line.bom.bomQuantity} {line.bom.unit} × {line.bom.factor ?? "?"}{line.bom.rounding === "up" ? ", rounded up" : ""}. Legacy factor has no saved dimensional basis; review and re-save the mapping.</>} Change or clear its mapping above to change this line.</p> : <details><summary>Remove this priced line</summary><p>This removes the worksheet line. The source price book remains.</p><button className="pill" disabled={disabled} onClick={() => { try { void save(removePricedLine(value, line.id), "Priced line removed; source rates preserved."); } catch (error) { setNotice(priceBookError(error)); } }}>Confirm remove priced line</button></details>}</article>;
      })}
      {!!value?.worksheet.length && <><div className="price-actions"><button className="pill" onClick={() => { const csv = pricedWorksheetCsv(value); download(csv, "project-priced-worksheet.csv"); logExport("priced-worksheet-csv", value.jobId, "project-priced-worksheet.csv", value.revision, csv); }}><Download size={16} />Export priced worksheet CSV</button>
        <button className="pill" onClick={() => { const workbook = tableXlsx([{ name: "Priced worksheet", table: pricedWorksheetTable(value) }]); downloadWorkbook(workbook, "project-priced-worksheet.xlsx"); logExport("priced-worksheet-xlsx", value.jobId, "project-priced-worksheet.xlsx", value.revision, new Uint8Array(workbook).buffer as ArrayBuffer); }}><Download size={16} />Export priced worksheet XLSX</button></div>
        <div className="price-review"><h3>Worksheet subtotals</h3>{pricedWorksheetTotals(value).map((total, i) => <p key={i}><strong>{total.currency} {total.amount}</strong> · {taxLabel(total.taxBasis)}{total.taxPercent !== null ? ` (${total.taxPercent}%)` : ""} · {total.count} {total.count === 1 ? "line" : "lines"}</p>)}<p className="price-help">Subtotals sum rounded line amounts by rate group. Draft and issued quotes normalize mixed-tax lines into one grand total per currency.</p></div></>}
      </section>
      {notice && <p className="price-notice" role="status" data-testid="price-notice-below-lines">{notice}</p>}
      {saveState?.kind !== "failed" && statusNodes}
      <SectionJump scope="section" targets={ESTIMATE_SECTIONS} />
      {savedNote}
      {materialBom && value && <FencingStockPanel request={stockRequest} source={materialBom} rules={value.fencingStockRules ?? []} plan={stock.plan} error={stock.error} disabled={!!disabled} onSave={saveStockRules} />}
      {!bom && value && <p className="price-help" data-conditional-hint="material-register">Material register pricing appears when this project has a material register, made from a design in Design &gt; Architectural workspace &gt; Materials &amp; cost (desktop app).</p>}
      {bom && value && <BomPricingSection bom={bom} library={value} disabled={!!disabled} onSave={saveMapping} />}
      <p className="price-help">Apply a saved rate by entering its quantity in the stated unit. Each line is its quantity times the supplier rate, rounded half-up to the book's decimal precision; a line itself adds no tax, freight, waste or markup. Currency conversion, escalation, discount, contingency, margin and tax are added in the sections below, and the approved quote combines them in one stated order.</p>
      {value && <QuoteTemplatesSection key={`qt-${jobId}`} library={value} takeoffOffers={takeoffOffers} disabled={!!disabled || busy} onSave={save} />}
      {value && <QuoteDraftForm key={jobId} library={value} register={bom} disabled={!!disabled} takeoffOffers={takeoffOffers} onSave={save} onNotice={setNotice} />}
      {value && <PreliminariesSection library={value} disabled={!!disabled || busy} onSave={save} />}
      {value && <ScenariosSection library={value} disabled={!!disabled || busy} onSave={save} />}
      {value && <CostControlSection library={value} disabled={!!disabled || busy} onSave={save} />}
      {value && <SupplierComparisonSection library={value} disabled={!!disabled || busy} onSave={save} />}
      {value && <ProcurementSection library={value} disabled={!!disabled || busy} onSave={save} />}
      {value && <EscalationSection library={value} disabled={!!disabled || busy} onSave={save} />}
      {value && <AdjustmentsSection library={value} disabled={!!disabled || busy} onSave={save} />}
      {value && <ConversionSection library={value} disabled={!!disabled || busy} onSave={save} />}
      {value && <ApplyRevisionSection library={value} disabled={!!disabled || busy} onSave={save} />}
    </>}
    <PricingResearchPanel projectId={jobId} />
    {value && evidenceLineId && (
      <SourceEvidenceDrawer
        projectId={jobId}
        library={value}
        lineId={evidenceLineId}
        onShowIn3d={() => useStudio.getState().setPane("model")}
        onShowInTakeoff={() => useStudio.getState().setPane("measure")}
        onClose={() => setEvidenceLineId(null)}
      />
    )}
  </section>;
}

function BookCard({ book, disabled, onUse, onSaveName, onArchive }: { book: PriceBook; disabled: boolean; onUse: (revision: number, line: number) => void; onSaveName: (name: string) => void; onArchive: () => void }) {
  const [revisionNumber, setRevisionNumber] = useState(book.revisions.length), [query, setQuery] = useState(""), [draftName, setDraftName] = useState(book.name);
  const revision = book.revisions.find(r => r.revision === revisionNumber) ?? book.revisions.at(-1)!;
  const matches = revision.rows.filter(r => `${r.stockCode} ${r.description} ${r.unit}`.toLowerCase().includes(query.toLowerCase()));
  return <article className="price-book-card"><h3>{book.name}</h3><p>{revision.metadata.supplier} · {revision.metadata.currency} · {taxLabel(revision.metadata.taxBasis)} · effective {revision.metadata.effectiveDate}</p><p className="price-help">{revision.metadata.sourceReference}</p>
    <div className="price-actions"><label>Price book revision<select value={revision.revision} onChange={e => setRevisionNumber(Number(e.target.value))}>{[...book.revisions].reverse().map(r => <option key={r.revision} value={r.revision}>Revision {r.revision} · {r.metadata.effectiveDate}</option>)}</select></label><button className="pill" onClick={() => download(priceRevisionCsv(book, revision.revision), `${book.name.replace(/[^a-z0-9_-]/gi, "-")}-r${revision.revision}.csv`)}><Download size={16} />Export revision CSV</button><button className="pill" disabled={disabled} onClick={onArchive}>{book.archived ? "Restore price book" : "Archive price book"}</button></div>
    <details><summary>Rename price book</summary><div className="price-toolbar"><label>New price book name<input maxLength={120} value={draftName} onChange={e => setDraftName(e.target.value)} /></label><button className="pill" disabled={disabled || !draftName.trim()} onClick={() => onSaveName(draftName)}>Save name</button></div></details>
    <details><summary>Browse {revision.rows.length} rates and source details</summary><p className="price-help">{revision.source.fileName}{revision.source.kind === "xlsx" ? ` · worksheet ${revision.source.worksheet}` : ""} · header row {revision.source.headerRow ?? 1} · imported {new Date(revision.importedAt).toLocaleString()} · SHA-256 {revision.source.sha256}</p><label>Find a rate<input value={query} onChange={e => setQuery(e.target.value)} placeholder="Description, stock code or unit" /></label>
      <p className="price-help">{matches.length} matches · showing up to 50</p><div className="price-table-wrap"><table><thead><tr><th>Description</th><th>Code</th><th>Unit</th><th>Rate</th><th>Pack, stock and delivery</th><th>Action</th></tr></thead><tbody>{matches.slice(0, 50).map(row => <tr key={row.sourceLine} data-price-conditions={priceConditionsText(row.conditions)}><td>{row.description}</td><td>{row.stockCode || "—"}</td><td>{row.unit}</td><td>{row.rate === null ? "Quoted only" : quoteRate(row.rate)}</td><td>{priceConditionsText(row.conditions)}</td><td><button className="pill" disabled={disabled || book.archived || row.rate === null} title={row.rate === null ? "Quoted-only rate: price on supplier quote, cannot add as numeric line" : undefined} onClick={() => onUse(revision.revision, row.sourceLine)}>{row.rate === null ? "Quoted only" : "Use rate"}</button></td></tr>)}</tbody></table></div>
    </details>
  </article>;
}

function BomPricingSection({ bom, library, disabled, onSave }: { bom: PriceBookBomSource; library: PriceBookLibrary; disabled: boolean; onSave: (key: string, rate: string, normalization: UnitNormalization, roundUp: boolean, reason: string, kind: NoRateKind) => void }) {
  const options = library.books.filter(book => !book.archived).flatMap(book => { const revision = book.revisions.at(-1)!;
    return revision.rows.filter(row => row.rate !== null).map(row => ({ value: `${book.id}|${revision.revision}|${row.sourceLine}`, unit: row.unit,
      label: `${row.stockCode ? `${row.stockCode} · ` : ""}${row.description} · ${quoteRate(row.rate!)} ${revision.metadata.currency}/${row.unit} (${book.name})` })); });
  const mapped = library.bomMappings ?? [];
  const coverage = materialPriceCoverage(library, bom);
  return <div className="price-review" aria-label="Price from material register" data-bom-commit={bom.commitRevision} data-bom-current={bom.current}>
    <h3>Price from material register</h3>
    <p>{coverage.filter(l => l.status === "priced").length} priced · {coverage.filter(l => l.status === "no-rate").length} with a no-rate reason · {coverage.filter(l => l.status === "quoted-only").length} priced only on a supplier quote · {coverage.filter(l => l.status === "unreviewed").length} need review. No-rate materials are excluded from the total and listed in the quote.</p>
    {bom.current ? <p className="price-help">Material register {bom.commitRevision} · {bom.lines.length} lines. Choose a rate for each material once; priced lines update whenever the materials are rebuilt. Units must match by dimension. Pack sizes are never inferred from supplier text; enter each pack’s contents explicitly.</p>
      : <p role="alert">The takeoff changed after material register {bom.commitRevision}. Priced lines still show that register; rebuild the materials to update them.</p>}
    {!options.length && <p>Import a price book first to map materials to rates.</p>}
    <div className="price-table-wrap"><table className="bom-pricing-table"><thead><tr><th>Material</th><th>Quantity</th><th>Rate</th><th>Unit conversion basis</th><th><span className="sr-only">Action</span></th></tr></thead><tbody>
      {bom.lines.map(line => { const current = mapped.find(m => m.key === line.key), noRate = library.bomNoRates?.find(n => n.key === line.key), status = coverage.find(l => l.key === line.key)!.status;
        if (line.noRateReason) return <tr key={line.key} data-bom-key={line.key}><td><strong>{line.key}</strong><br />{line.description}</td><td>{line.quantity} {line.unit}</td><td colSpan={3}>No separate rate · {line.noRateReason}</td></tr>;
        return <BomPricingRow key={`${line.key}-${bom.commitRevision}-${JSON.stringify([current, noRate])}`} line={line} options={options} disabled={disabled || !bom.current}
          reason={noRate?.reason ?? ""} kind={noRate?.kind ?? "no-rate"} needsReview={status === "unreviewed"} initial={current ? { rate: `${current.bookId}|${current.bookRevision}|${current.sourceLine}`, factor: current.factor,
            normalization: current.normalization, roundUp: current.rounding === "up" } : null} onSave={onSave} />; })}
    </tbody></table></div>
  </div>;
}

function BomPricingRow({ line, options, disabled, initial, reason: savedReason, kind: savedKind, needsReview, onSave }: { line: PriceBookBomSource["lines"][number]; options: { value: string; label: string; unit: string }[]; disabled: boolean; reason: string; kind: NoRateKind; needsReview: boolean;
  initial: { rate: string; factor?: string; normalization?: UnitNormalization; roundUp: boolean } | null; onSave: (key: string, rate: string, normalization: UnitNormalization, roundUp: boolean, reason: string, kind: NoRateKind) => void }) {
  const [rate, setRate] = useState(initial?.rate ?? ""), [normalization, setNormalization] = useState<UnitNormalization>(initial?.normalization ?? { schema: "xray.unit-normalization/v1" }), [roundUp, setRoundUp] = useState(initial?.roundUp ?? false);
  const [reason, setReason] = useState(savedReason), [kind, setKind] = useState<NoRateKind>(savedKind);
  const [packQtyErrors, setPackQtyErrors] = useState<{ material?: string; rate?: string }>({});
  const lastValidPackQty = useRef<{ material: string; rate: string }>({
    material: initial?.normalization?.materialPackContents?.quantity ?? "",
    rate: initial?.normalization?.ratePackContents?.quantity ?? "",
  });
  const selectedRate = options.find(option => option.value === rate);
  const activeNormalization: UnitNormalization = { schema: "xray.unit-normalization/v1",
    ...(isPackUnit(line.unit) && normalization.materialPackContents ? { materialPackContents: normalization.materialPackContents } : {}),
    ...(selectedRate && isPackUnit(selectedRate.unit) && normalization.ratePackContents ? { ratePackContents: normalization.ratePackContents } : {}) };
  let preview: ReturnType<typeof normalizeMaterialQuantity> | null = null, conversionError = "";
  if (selectedRate) try { preview = normalizeMaterialQuantity({ quantity: line.quantity, materialUnit: line.unit, supplierUnit: selectedRate.unit, normalization: activeNormalization, rounding: roundUp ? "up" : "exact" }); }
  catch (error) { conversionError = error instanceof Error ? error.message : "The unit conversion could not be checked."; }
  const changed = rate !== (initial?.rate ?? "") || roundUp !== (initial?.roundUp ?? false)
    || (!!rate && (!initial?.normalization || JSON.stringify(activeNormalization) !== JSON.stringify(initial.normalization)))
    || (!rate && (reason !== savedReason || kind !== savedKind || needsReview));
  const setPackContents = (side: "material" | "rate", field: "quantity" | "unit", value: string) => {
    const key = side === "material" ? "materialPackContents" : "ratePackContents";
    const current = normalization[key] ?? { quantity: "", unit: "" };
    setNormalization({ ...normalization, [key]: { ...current, [field]: value } });
  };
  const chooseRate = (value: string) => { setRate(value); setNormalization({ schema: "xray.unit-normalization/v1" }); };
  const packContentsControls = (side: "material" | "rate", contents?: UnitNormalization["materialPackContents"]) => <label className="bom-pack-contents">{side === "material" ? "Material pack contents" : "Supplier pack contents"}<span>
    <input aria-label={`${side} pack contents quantity for ${line.key}`} inputMode="decimal" value={contents?.quantity ?? ""} disabled={disabled} aria-invalid={packQtyErrors[side] ? true : undefined} onChange={event => { const raw = event.target.value; setPackQtyErrors(prev => ({ ...prev, [side]: undefined })); if (guardOptionalNumericInput(raw, { mode: "positive" }).ok) lastValidPackQty.current[side] = raw; setPackContents(side, "quantity", raw); }} onBlur={event => { const check = guardOptionalNumericInput(event.currentTarget.value, { mode: "positive", label: "Pack contents quantity" }); if (!check.ok) { setPackQtyErrors(prev => ({ ...prev, [side]: check.error })); setPackContents(side, "quantity", lastValidPackQty.current[side]); return; } setPackQtyErrors(prev => ({ ...prev, [side]: undefined })); lastValidPackQty.current[side] = event.currentTarget.value; }} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }} placeholder="Amount per pack" />
    <select aria-label={`${side} pack contents unit for ${line.key}`} value={contents?.unit ?? ""} disabled={disabled} onChange={event => setPackContents(side, "unit", event.target.value)}><option value="">Choose unit</option><option value="each">each</option><option value="m">m</option><option value="cm">cm</option><option value="mm">mm</option><option value="m²">m²</option><option value="cm²">cm²</option><option value="mm²">mm²</option></select></span>{packQtyErrors[side] && <small role="alert" className="price-warning">{packQtyErrors[side]}</small>}</label>;
  return <tr data-bom-key={line.key}><td><strong>{line.key}</strong><br />{line.description}</td><td className="price-scalar">{line.quantity} {line.unit}</td>
    <td><select aria-label={`Rate for ${line.key}`} value={rate} disabled={disabled} onChange={event => chooseRate(event.target.value)}><option value="">Not priced</option>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
      {!rate && <label>Why not priced<select aria-label={`Why ${line.key} is not priced`} value={kind} disabled={disabled} onChange={e => setKind(e.target.value as NoRateKind)}><option value="no-rate">No price</option><option value="quoted-only">Price only on a supplier quote</option></select></label>}
      {!rate && <label>No-rate reason<input aria-label={`No-rate reason for ${line.key}`} maxLength={1000} value={reason} disabled={disabled} onChange={e => setReason(e.target.value)} placeholder="Why this material is excluded" />{needsReview && <small>Review required for this register.</small>}</label>}</td>
    <td className="bom-conversion-basis">{selectedRate && isPackUnit(line.unit) && packContentsControls("material", normalization.materialPackContents)}
      {selectedRate && isPackUnit(selectedRate.unit) && packContentsControls("rate", normalization.ratePackContents)}
      {selectedRate && <label className="bom-round-up"><input aria-label={`Round up ${line.key}`} type="checkbox" checked={roundUp} disabled={disabled} onChange={event => setRoundUp(event.target.checked)} />Round up purchase quantity</label>}
      {selectedRate && (conversionError ? <small role="alert">{conversionError}</small> : preview && <small data-unit-basis="explicit">{preview.basis}</small>)}
      {selectedRate && initial?.factor && !initial.normalization && <small role="status">Saved legacy factor ×{initial.factor} has no dimensional basis. Saving replaces it with the explicit conversion shown here.</small>}
    </td>
    <td><button className="pill" disabled={disabled || !changed || (!!rate && !preview) || (!rate && !reason.trim() && !initial)} title={disabled ? "Saving or register out of date — rebuild materials first." : rate && !preview ? (conversionError || "Complete unit conversion above before saving.") : !rate && !reason.trim() && !initial ? "Choose a rate or enter a no-rate reason to enable Save." : !changed ? "No unsaved changes on this row." : undefined} onClick={() => onSave(line.key, rate, activeNormalization, roundUp, reason, kind)}>{!rate && !reason.trim() && initial ? "Clear" : "Save"}</button></td></tr>;
}

const QUOTE_FROM_KEY = "xray:quote-from:v1";
function QuoteDraftForm({ library, register, disabled, takeoffOffers = null, onSave, onNotice: notify }: { library: PriceBookLibrary; register: QuoteRegister | null; disabled: boolean; takeoffOffers?: TakeoffQuantityOffer[] | null;
  onSave: (value: PriceBookLibrary, message: string) => Promise<boolean>; onNotice: (message: string) => void }) {
  const units = useUnitSystem();
  // What just happened is also shown right under the buttons: the status line under the priced lines can be a long way up the page.
  const [here, setHere] = useState<{ message: string; error: boolean } | null>(null);
  const hereRef = useRef<HTMLParagraphElement>(null);
  const note = (message: string, error = false) => { setHere({ message, error }); notify(message); };
  // A refusal that appears below the fold is brought just into view, so a click that did nothing visible always explains itself.
  useEffect(() => { hereRef.current?.scrollIntoView({ block: "nearest" }); }, [here]);
  const savedDetails = library.quoteDetails;
  const [from, setFrom] = useState(() => {
    if (savedDetails?.from) return savedDetails.from;
    try { return localStorage.getItem(QUOTE_FROM_KEY) ?? ""; } catch { return ""; }
  });
  const [abn, setAbn] = useState(() => {
    if (savedDetails?.abn) return savedDetails.abn;
    try { return localStorage.getItem("xray:quote-abn:v1") ?? ""; } catch { return ""; }
  });
  const [licenceNumber, setLicenceNumber] = useState(() => {
    if (savedDetails?.licenceNumber) return savedDetails.licenceNumber;
    try { return localStorage.getItem("xray:quote-licence:v1") ?? ""; } catch { return ""; }
  });
  const [customer, setCustomer] = useState(() => savedDetails?.customer ?? ""), [siteAddress, setSiteAddress] = useState(() => savedDetails?.siteAddress ?? ""), [validDays, setValidDays] = useState(() => String(savedDetails?.validDays ?? 30)), [validDaysError, setValidDaysError] = useState(""), [notes, setNotes] = useState(() => savedDetails?.notes ?? "");
  const lastValidDays = useRef(String(savedDetails?.validDays ?? 30));
  const [reference, setReference] = useState(() => savedDetails?.reference || `Q-${localDate().replaceAll("-", "")}`), [working, setWorking] = useState(false);
  const lastPersistedDetailsRef = useRef<string>(JSON.stringify(savedDetails ?? null));
  useEffect(() => {
    if (!library.quoteDetails) return;
    const incoming = JSON.stringify(library.quoteDetails);
    if (incoming === lastPersistedDetailsRef.current) return;
    lastPersistedDetailsRef.current = incoming;
    setFrom(library.quoteDetails.from);
    setAbn(library.quoteDetails.abn ?? "");
    setLicenceNumber(library.quoteDetails.licenceNumber ?? "");
    setCustomer(library.quoteDetails.customer);
    setSiteAddress(library.quoteDetails.siteAddress);
    setReference(library.quoteDetails.reference);
    setValidDays(String(library.quoteDetails.validDays));
    lastValidDays.current = String(library.quoteDetails.validDays);
    setNotes(library.quoteDetails.notes);
  }, [library.quoteDetails]);
  const quoteWorkAbort = useRef<AbortController | null>(null);
  useEffect(() => {
    quoteWorkAbort.current?.abort();
    return () => { quoteWorkAbort.current?.abort(); };
  }, [library.jobId]);
  const [savedTo, setSavedTo] = useState<string | null>(null), [lastDraft, setLastDraft] = useState<QuoteDraft | null>(null);
  const [review, setReview] = useState<{ signature: string; quote: QuoteDraft } | null>(null), [selectedIssue, setSelectedIssue] = useState("");
  const [approvedBy, setApprovedBy] = useState(""), [approvalBasis, setApprovalBasis] = useState(""), [revisionLabel, setRevisionLabel] = useState("Rev A"), [exclusionsText, setExclusionsText] = useState(""), [sealCurrency, setSealCurrency] = useState("");
  const projectTax = resolveProjectTaxSetting(library);
  const [customTaxPct, setCustomTaxPct] = useState(() => String(library.customTaxPercent ?? 10));
  const [customTaxError, setCustomTaxError] = useState("");
  const lastValidCustomTax = useRef(String(library.customTaxPercent ?? 10));
  useEffect(() => {
    const next = String(library.customTaxPercent ?? 10);
    setCustomTaxPct(next);
    lastValidCustomTax.current = next;
    setCustomTaxError("");
  }, [library.customTaxPercent]);
  const unspecifiedTaxLines = useMemo(() => {
    const out: string[] = [];
    for (const line of library.worksheet) {
      try {
        const r = resolvePricedLine(library, line);
        if (r.revision.metadata.taxBasis === "unspecified") out.push(r.row.description);
      } catch {
        // ignore unresolvable line
      }
    }
    return out;
  }, [library]);
  const [scopeNonce, setScopeNonce] = useState(0);
  const job = useStudio((s) => s.job);
  const setPane = useStudio((s) => s.setPane);
  useEffect(() => {
    const bump = () => setScopeNonce((n) => n + 1);
    window.addEventListener("xray:scope-checklist-changed", bump);
    window.addEventListener("xray:universal-model-changed", bump);
    const unsub = subscribeCachedArchitect(() => bump());
    return () => {
      window.removeEventListener("xray:scope-checklist-changed", bump);
      window.removeEventListener("xray:universal-model-changed", bump);
      unsub();
    };
  }, [job.id]);
  const scopeReport = useMemo(() => {
    void scopeNonce;
    const designSession = loadArchitectSyncPreferred(job.id);
    const design = designSession.error || designSession.blocked ? null : designSession.value;
    const pricedDescriptions = library.worksheet.map((line) => {
      try {
        return resolvePricedLine(library, line).row.description;
      } catch {
        return line.bom?.key || line.id;
      }
    });
    const prelimDescriptions = (library.preliminaries ?? []).map((item) => item.label);
    const takeoffLabels = [
      ...job.runs.map((r) => r.label || "").filter(Boolean),
      ...(job.takeoffItems ?? []).map((it) => it.name || "").filter(Boolean),
    ];
    const loadedIfc = getCachedUniversalModel(job.id)?.ifc ?? null;
    const ifcClasses = loadedIfc ? loadedIfc.classQuantities.map((c) => ({ ifcClass: c.ifcClass, category: c.category, count: c.count, areaM2: c.areaM2, lengthM: c.lengthM, volumeM3: c.volumeM3 })) : [];
    const ifcCategories = loadedIfc
      ? [
          ...loadedIfc.categorySummary.map((b) => b.category),
          ...loadedIfc.classQuantities.map((c) => c.ifcClass),
          ...loadedIfc.typeQuantities.map((t) => t.typeName),
        ]
      : [];
    const ifcElementCount = loadedIfc?.elementCounts?.totalBuildingElements ?? 0;
    const ifcGutterLengthM = loadedIfc
      ? loadedIfc.typeQuantities
          .filter((t) => /gutter/i.test(t.typeName) || /gutter/i.test(t.category))
          .reduce((s, t) => s + t.lengthM, 0)
      : 0;
    return evaluateScopeChecklist({
      projectId: job.id,
      design,
      pricedDescriptions,
      prelimDescriptions,
      takeoffLabels,
      ifcCategories,
      ifcElementCount,
      ifcGutterLengthM,
      ifcClasses,
    });
  }, [job.id, job.runs, job.takeoffItems, library, scopeNonce]);
  const draftPdfDisabledReason = useMemo(() => {
    if (!library.worksheet.length) return "Add at least one priced line to download a draft quote PDF.";
    if (scopeReport.active && scopeReport.quoteBlockedReason) return scopeReport.quoteBlockedReason;
    if (!from.trim() || !customer.trim() || !reference.trim()) {
      return "Enter your business name, customer, and quote reference in 'Prepare a draft quote PDF' to enable PDF download.";
    }
    const days = Number(validDays);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      return "Enter a valid number of validity days (1 to 365).";
    }
    return null;
  }, [library.worksheet.length, scopeReport, from, customer, reference, validDays]);
  async function updateProjectTaxMode(nextMode: ProjectTaxMode, customPctValue?: string) {
    if (disabled || working) return;
    let parsedCustom: number | undefined;
    if (nextMode === "custom") {
      const raw = (customPctValue ?? customTaxPct).trim();
      const num = Number(raw);
      if (!raw || !Number.isFinite(num) || num < 0 || num > 100) {
        note("Enter a custom tax percentage between 0 and 100.", true);
        return;
      }
      parsedCustom = num;
    }
    try {
      const next = setProjectTaxSetting(library, nextMode, parsedCustom);
      await onSave(next, `Project tax setting updated to ${resolveProjectTaxSetting(next).label}.`);
    } catch (error) {
      note(priceBookError(error), true);
    }
  }
  const sealCurrencies = useMemo(() => [...new Set(library.worksheet.map(line => { try { return resolvePricedLine(library, line).revision.metadata.currency; } catch { return ""; } }).filter(Boolean))], [library]);
  const exclusions = exclusionsText.split(String.fromCharCode(10)).map(line => line.trim()).filter(Boolean);
  const composedPreview = useMemo(() => { try { return composeEstimate(library, sealCurrency || null); } catch { return null; } }, [library, sealCurrency]);
  const details = { from, customer, ...(abn.trim() ? { abn: abn.trim() } : {}), ...(licenceNumber.trim() ? { licenceNumber: licenceNumber.trim() } : {}), siteAddress, reference, validDays: Number(validDays), notes };
  // Revoke a draft review if its linked measurements change, even at the same price.
  const linkedOffers = useMemo(() => {
    const ids = new Set(library.worksheet.flatMap(line => line.takeoff ? [line.takeoff.itemId] : []));
    return takeoffOffers?.filter(offer => ids.has(offer.itemId)) ?? [];
  }, [library.worksheet, takeoffOffers]);
  const signature = JSON.stringify([library, register, details, linkedOffers]), currentSignature = useRef(signature); currentSignature.current = signature;
  const currentReview = review?.signature === signature ? review.quote : null;
  // The review shows the lines' own totals only when they are the estimate total; preliminaries, escalation, conversion or an adjustment make
  // the estimate differ, and a total of the measured lines alone above the breakdown read as the quote total (chief, 2026-10-29).
  const linesAreTheTotal = !!currentReview && !!composedPreview && lineTotalsAreTheEstimate(currentReview.totals, composedPreview);
  const issued = library.issuedQuotes ?? [], selected = issued.find(q => q.issue.id === selectedIssue) ?? issued.at(-1);
  const issuedBox = useRef<HTMLDetailsElement>(null), [showIssued, setShowIssued] = useState(false);
  useEffect(() => { if (showIssued && issuedBox.current) { issuedBox.current.scrollIntoView({ block: "start", behavior: "instant" as ScrollBehavior }); setShowIssued(false); } }, [showIssued, issued.length]);
  useEffect(() => { setLastDraft(null); setSavedTo(null); }, [signature]);
  const desktop = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
  const saveFile = (file: HandoverFile) => {
    const url = URL.createObjectURL(new Blob([file.bytes.slice().buffer], { type: file.mime }));
    const link = document.createElement("a"); link.href = url; link.download = file.name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  async function persistQuoteDetailsIfChanged(): Promise<PriceBookLibrary> {
    const days = Number(validDays);
    if (!Number.isInteger(days) || days < 1 || days > 365) return library;
    const candidate = {
      from: from.trim(),
      ...(abn.trim() ? { abn: abn.trim() } : {}),
      ...(licenceNumber.trim() ? { licenceNumber: licenceNumber.trim() } : {}),
      customer: customer.trim(),
      siteAddress: siteAddress.trim(),
      reference: reference.trim(),
      validDays: days,
      notes: notes.trim(),
    };
    if (!candidate.from && !candidate.customer && !candidate.siteAddress && !candidate.notes) return library;
    const prev = library.quoteDetails;
    if (
      prev &&
      prev.from === candidate.from &&
      (prev.abn ?? "") === (candidate.abn ?? "") &&
      (prev.licenceNumber ?? "") === (candidate.licenceNumber ?? "") &&
      prev.customer === candidate.customer &&
      prev.siteAddress === candidate.siteAddress &&
      prev.reference === candidate.reference &&
      prev.validDays === candidate.validDays &&
      prev.notes === candidate.notes
    ) {
      return library;
    }
    try {
      const nextLib = setSavedQuoteDetails(library, candidate);
      lastPersistedDetailsRef.current = JSON.stringify(nextLib.quoteDetails ?? null);
      const saved = await onSave(nextLib, "Quote header details saved to project.");
      return saved ? nextLib : library;
    } catch {
      /* ignore transient validation error during partial edit */
      return library;
    }
  }
  async function prepareFiles(snapshot?: QuoteDraft) {
    if (!snapshot) {
      buildQuoteDraft(library, details, register, new Date(), takeoffOffers);
    }
    const activeLib = snapshot ? library : await persistQuoteDetailsIfChanged();
    const activeSignature = JSON.stringify([activeLib, register, details, linkedOffers]);
    const draft = snapshot ?? buildQuoteDraft(activeLib, details, register, new Date(), takeoffOffers);
    try {
      localStorage.setItem(QUOTE_FROM_KEY, draft.from);
      if (abn.trim()) localStorage.setItem("xray:quote-abn:v1", abn.trim());
      if (licenceNumber.trim()) localStorage.setItem("xray:quote-licence:v1", licenceNumber.trim());
    } catch { /* per-device convenience only */ }
    // A draft prints the composed estimate the review shows, so the review, the draft and the sealed quote have one total; an issued quote prints its own record.
    const files = quoteHandoverFiles(draft, await quoteDraftPdf(draft, snapshot ? null : composeEstimate(activeLib, sealCurrency || null)));
    if (!snapshot && currentSignature.current !== activeSignature && currentSignature.current !== signature) throw Error("The worksheet or quote details changed. Prepare the updated quote again.");
    setLastDraft(draft);
    return { draft, files };
  }
  async function run(action: "pdf" | "package" | "folder" | "share", snapshot?: QuoteDraft) {
    quoteWorkAbort.current?.abort();
    const controller = new AbortController();
    quoteWorkAbort.current = controller;
    setWorking(true);
    try {
      const { draft, files } = await prepareFiles(snapshot);
      if (controller.signal.aborted) return;
      if (action === "pdf") { saveFile(files[0]); setSavedTo(null); note(`${draft.issue ? "Issued" : "Draft"} quote ${draft.reference} saved as a PDF. Nothing was sent to the customer.`); }
      else if (action === "package") { saveFile(quoteHandoverZip(draft, files)); setSavedTo(null); note(`Handover package for ${draft.reference} saved (PDF, spreadsheet lines and JSON in one ZIP). Nothing was sent.`); }
      else if (action === "folder") {
        const { open } = await import("@tauri-apps/plugin-dialog");
        const dir = await open({ directory: true, multiple: false, title: "Choose a folder for the quote handover (for example Dropbox, OneDrive or Google Drive)" });
        if (typeof dir !== "string") { note("No folder chosen; nothing was saved."); return; }
        const { invoke } = await import("@tauri-apps/api/core");
        const toBase64 = (bytes: Uint8Array) => { let text = ""; for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(text); };
        const written = await invoke<string[]>("xray_save_handover", { dir, files: files.map(file => ({ name: file.name, base64: toBase64(file.bytes) })) })
          .catch((error: unknown) => { throw Error(typeof error === "string" ? error : "The handover files could not be saved."); });
        setSavedTo(written[0] ?? dir);
        note(`Saved ${written.length} handover files for ${draft.reference} to ${dir}. A synced folder uploads them itself. Nothing was sent to the customer.`);
      } else {
        const shareFiles = [new File([files[0].bytes.slice().buffer], files[0].name, { type: files[0].mime })];
        if (!navigator.canShare?.({ files: shareFiles })) throw Error("Sharing files is not available here. Save the PDF or the handover package instead.");
        await navigator.share({ files: shareFiles, title: `Quote ${draft.reference}`, text: `Draft quote ${draft.reference} from ${draft.from}` });
        note(`Draft quote ${draft.reference} handed to the share sheet. X-Ray sent nothing itself.`);
      }
    } catch (error) { note(priceBookError(error), true); }
    finally { setWorking(false); }
  }
  async function reviewForIssue() {
    if (disabled || working) return;
    setWorking(true);
    try {
      buildQuoteDraft(library, details, register, new Date(), takeoffOffers);
      const activeLib = await persistQuoteDetailsIfChanged();
      const activeSignature = JSON.stringify([activeLib, register, details, linkedOffers]);
      setReview({ signature: activeSignature, quote: buildQuoteDraft(activeLib, details, register, new Date(), takeoffOffers) });
    }
    catch (error) { note(priceBookError(error), true); }
    finally { setWorking(false); }
  }
  async function markIssued() {
    if (!currentReview || disabled || working) return;
    setWorking(true);
    try {
      const next = issueQuote(library, details, register, new Date(), undefined, { approvedBy, basis: approvalBasis, exclusions, revisionLabel, targetCurrency: sealCurrency || null, includeLineSources: true }, takeoffOffers);
      if (await onSave(next, `Quote ${reference.trim()} marked as issued. Its saved quantities, rates and details are frozen. Nothing was sent.`)) {
        setSelectedIssue(next.issuedQuotes!.at(-1)!.issue.id); setReview(null); setShowIssued(true);
      }
    } catch (error) { note(priceBookError(error), true); }
    finally { setWorking(false); }
  }
  // The desktop web view reports file sharing but always fails it, so sharing is offered in browsers only.
  const canShare = !desktop && typeof navigator !== "undefined" && typeof navigator.canShare === "function";
  async function openEmail(via: "gmail" | "app") {
    if (!lastDraft) return;
    const link = via === "gmail" ? quoteGmailLink(lastDraft, savedTo) : quoteEmailLink(lastDraft, savedTo);
    try {
      if (desktop) {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("xray_open_mail_draft", { url: link }).catch((error: unknown) => { throw Error(typeof error === "string" ? error : "Your mail app could not be opened."); });
      } else if (via === "gmail") window.open(link, "_blank", "noopener");
      else window.location.href = link;
      note(via === "gmail" ? `Opened Gmail in your browser with quote ${lastDraft.reference}. Attach the PDF, check it and send it yourself; X-Ray sent nothing.`
        : `Opened your mail app with quote ${lastDraft.reference}. Attach the PDF, check it and send it yourself; X-Ray sent nothing.`);
    } catch (error) { note(priceBookError(error), true); }
  }
  return <><div className="price-review" data-testid="quote-tax-and-quick-actions">
    <div className="price-fields">
      <label>Project tax setting
        <select
          aria-label="Project tax setting"
          data-testid="project-tax-mode"
          disabled={disabled || working}
          value={projectTax.taxMode}
          onChange={e => void updateProjectTaxMode(e.target.value as ProjectTaxMode)}
        >
          <option value="au-gst-10">AU GST 10% (Default)</option>
          <option value="gst-free">GST-free (0%)</option>
          <option value="custom">Custom tax %</option>
        </select>
      </label>
      {projectTax.taxMode === "custom" && (
        <label>Custom tax %
          <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
            <input
              aria-label="Custom tax percent"
              inputMode="decimal"
              value={customTaxPct}
              disabled={disabled || working}
              aria-invalid={customTaxError ? true : undefined}
              onChange={e => {
                const raw = e.target.value;
                setCustomTaxError("");
                if (guardNumericInput(raw, { mode: "nonnegative", max: 100 }).ok) lastValidCustomTax.current = raw;
                setCustomTaxPct(raw);
              }}
              onBlur={e => {
                const check = guardNumericInput(e.currentTarget.value, { mode: "nonnegative", max: 100, label: "Custom tax percent", unit: "%" });
                if (!check.ok) {
                  setCustomTaxError(check.error);
                  setCustomTaxPct(lastValidCustomTax.current);
                  return;
                }
                setCustomTaxError("");
                lastValidCustomTax.current = e.currentTarget.value;
              }}
              onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
            />
            <button type="button" className="pill" disabled={disabled || working} onClick={() => void updateProjectTaxMode("custom", customTaxPct)}>
              Apply
            </button>
          </div>
          {customTaxError && <span role="alert" className="price-warning">{customTaxError}</span>}
        </label>
      )}
    </div>
    {unspecifiedTaxLines.length > 0 && (
      <p role="alert" className="price-warning" data-tax-review-alert="true">
        <strong>Tax basis needs review (not sure):</strong> {unspecifiedTaxLines.length} line{unspecifiedTaxLines.length === 1 ? "" : "s"} ({unspecifiedTaxLines.join(", ")}) {unspecifiedTaxLines.length === 1 ? "has" : "have"} tax status &quot;not sure&quot;. Resolve tax basis (&apos;not sure&apos;) on all quote lines before issuing.
      </p>
    )}
    <div className="price-actions" role="group" aria-label="Hand over the draft quote">
      <button
        type="button"
        className="pill primary"
        data-testid="download-draft-quote-pdf"
        disabled={working || !!draftPdfDisabledReason}
        title={draftPdfDisabledReason ?? "Download draft quote PDF"}
        aria-describedby={draftPdfDisabledReason ? "draft-quote-disabled-reason" : undefined}
        onClick={() => void run("pdf")}
      >
        <Download size={16} />Download draft quote PDF
      </button>
      <button type="button" className="pill" disabled={working || !!draftPdfDisabledReason} title={draftPdfDisabledReason ?? "Download handover package (ZIP)"} onClick={() => void run("package")}><Download size={16} />Download handover package (ZIP)</button>
      {desktop && <button type="button" className="pill" disabled={working || !!draftPdfDisabledReason} title={draftPdfDisabledReason ?? "Save handover to a folder"} onClick={() => void run("folder")}>Save handover to a folder…</button>}
      {canShare && <button type="button" className="pill" disabled={working || !!draftPdfDisabledReason} title={draftPdfDisabledReason ?? "Share PDF"} onClick={() => void run("share")}>Share PDF…</button>}
      <button type="button" className="pill" disabled={working || !lastDraft} title={!lastDraft ? "Download the draft quote PDF or ZIP first so you can attach it to Gmail." : undefined} onClick={() => void openEmail("gmail")}>Email with Gmail</button>
      <button type="button" className="pill" disabled={working || !lastDraft} title={!lastDraft ? "Download the draft quote PDF or ZIP first so you can attach it to your mail app." : undefined} onClick={() => void openEmail("app")}>Email with my mail app</button>
    </div>
    {draftPdfDisabledReason && (
      <p id="draft-quote-disabled-reason" className="price-help" data-quote-disabled-reason="true">
        {draftPdfDisabledReason}{" "}
        {!library.worksheet.length ? (
          <button
            type="button"
            className="pill"
            data-testid="fix-quote-add-line-btn"
            onClick={() => {
              const details = document.querySelector<HTMLDetailsElement>("details.price-typed-details");
              if (details) {
                details.open = true;
                details.scrollIntoView({ block: "center" });
                details.querySelector<HTMLElement>("input, select")?.focus({ preventScroll: true });
              }
            }}
          >
            Fix: Add a priced line
          </button>
        ) : scopeReport.active && scopeReport.unresolvedCount > 0 ? (
          <button type="button" className="pill" data-testid="open-scope-checklist-btn" onClick={() => setPane("review")}>
            Open Scope Checklist in Checks
          </button>
        ) : (!from.trim() || !customer.trim() || !reference.trim()) ? (
          <button
            type="button"
            className="pill"
            data-testid="fix-quote-details-btn"
            onClick={() => {
              const box = document.querySelector<HTMLDetailsElement>('details.price-review[aria-label="Draft quote"]');
              if (box) {
                box.open = true;
                box.scrollIntoView({ block: "center" });
                const targetSel = !from.trim() ? 'input[aria-label="Quote from"]' : !customer.trim() ? 'input[aria-label="Quote customer"]' : 'input[aria-label="Quote reference"]';
                box.querySelector<HTMLInputElement>(targetSel)?.focus({ preventScroll: true });
              }
            }}
          >
            Fix: Enter quote details
          </button>
        ) : (
          <button
            type="button"
            className="pill"
            data-testid="fix-quote-validity-btn"
            onClick={() => {
              const box = document.querySelector<HTMLDetailsElement>('details.price-review[aria-label="Draft quote"]');
              if (box) {
                box.open = true;
                box.scrollIntoView({ block: "center" });
                box.querySelector<HTMLInputElement>('input[aria-label="Quote validity days"]')?.focus({ preventScroll: true });
              }
            }}
          >
            Fix: Edit validity days
          </button>
        )}
      </p>
    )}
    {here && <p ref={hereRef} role={here.error ? "alert" : "status"} className={here.error ? "price-warning" : "price-help"} data-quote-message>{here.message}</p>}
  </div>
  <details className="price-review" aria-label="Draft quote"><summary>Prepare a draft quote PDF</summary>
    {units === "imperial" && <p className="price-help" data-quote-units>The quote lists quantities and rates as saved, in metric (m, m2, m3).</p>}
    <p className="price-help">Uses the current priced worksheet. Review the quote before marking it as issued. An issued quote keeps a frozen copy of its quantities, rates and details; use a new reference for a revision.</p>
    <div className="price-fields" onBlur={(e) => {
      const nextTarget = e.relatedTarget as Node | null;
      if (e.currentTarget.contains(nextTarget)) return;
      // Do not start an async save (which sets busy=true and disables action buttons before mouseup/click)
      // when focus moves directly to an action inside the Draft quote card; those actions persist details themselves.
      if (nextTarget && e.currentTarget.closest('details[aria-label="Draft quote"]')?.contains(nextTarget)) return;
      if (!disabled && !working) void persistQuoteDetailsIfChanged();
    }}>
      <label>Your business<input aria-label="Quote from" maxLength={200} value={from} onChange={e => setFrom(e.target.value)} placeholder="Business name shown on the quote" /></label>
      <label>ABN (optional)<input aria-label="Quote ABN" maxLength={40} value={abn} onChange={e => setAbn(e.target.value)} placeholder="e.g. 12 345 678 901" /></label>
      <label>Builder / trade licence (optional)<input aria-label="Quote licence number" maxLength={60} value={licenceNumber} onChange={e => setLicenceNumber(e.target.value)} placeholder="e.g. QBCC 1234567" /></label>
      <label>Customer<input aria-label="Quote customer" maxLength={200} value={customer} onChange={e => setCustomer(e.target.value)} /></label>
      <label>Quote reference<input aria-label="Quote reference" maxLength={60} value={reference} onChange={e => setReference(e.target.value)} /></label>
      <label>Valid for (days)<input aria-label="Quote validity days" inputMode="numeric" value={validDays} aria-invalid={validDaysError ? true : undefined} onChange={e => { const raw = e.target.value; setValidDaysError(""); if (guardNumericInput(raw, { mode: "positive", integer: true, min: 1, max: 365 }).ok) lastValidDays.current = raw; setValidDays(raw); }} onBlur={e => { const check = guardNumericInput(e.currentTarget.value, { mode: "positive", integer: true, min: 1, max: 365, label: "Quote validity", unit: "days" }); if (!check.ok) { setValidDaysError(check.error); setValidDays(lastValidDays.current); return; } setValidDaysError(""); lastValidDays.current = String(check.value); }} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} />{validDaysError && <span role="alert" className="price-warning">{validDaysError}</span>}</label>
      <label className="price-wide">Site address<input aria-label="Quote site address" maxLength={300} value={siteAddress} onChange={e => setSiteAddress(e.target.value)} /></label>
      <label className="price-wide">Notes for the customer<textarea aria-label="Quote notes" maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)} /></label>
    </div>
    <div className="price-actions"><button className="pill" disabled={disabled || working || !library.worksheet.length} title={!library.worksheet.length ? "Add at least one priced line before reviewing a quote for issue." : undefined} onClick={reviewForIssue}>Review quote for issue</button></div>
    {currentReview && <div className="price-review" aria-label="Quote issue review"><QuoteSummary quote={currentReview} hideTotals={!linesAreTheTotal} />
      <h3>Approve and seal</h3>
      <p className="price-help">Issuing freezes one estimate total: escalation, then currency conversion, then discount, contingency and margin, then tax once. The approval, exclusions, revision and every factor used are sealed under a content hash.</p>
      {composedPreview && (new Set(composedPreview.groups.map(g => g.currency)).size < composedPreview.groups.length
        ? <UnifiedCurrencyBreakdown groups={composedPreview.groups} defaultTaxPercent={projectTax.taxPercent} />
        : composedPreview.groups.map((g, i) => <BreakdownTable key={i} group={g} />))}
      {composedPreview?.unconverted.map((u, i) => <p key={i} role="status">{u.currency} {u.amount}: {u.reason}</p>)}
      {sealCurrencies.length > 1 && <label>Show the sealed total in<select aria-label="Sealed total currency" value={sealCurrency} onChange={e => setSealCurrency(e.target.value)}><option value="">Keep each currency separate</option>{sealCurrencies.map(c => <option key={c} value={c}>{c}</option>)}</select></label>}
      <div className="price-actions">
        <label>Approved by<input aria-label="Approved by" maxLength={200} value={approvedBy} onChange={e => setApprovedBy(e.target.value)} /></label>
        <label>Revision label<input aria-label="Revision label" maxLength={40} value={revisionLabel} onChange={e => setRevisionLabel(e.target.value)} /></label>
      </div>
      <label>Approval basis (optional)<input aria-label="Approval basis" maxLength={500} value={approvalBasis} onChange={e => setApprovalBasis(e.target.value)} /></label>
      <label>Exclusions, one per line (write None if there are none)<textarea aria-label="Quote exclusions" rows={3} maxLength={4000} value={exclusionsText} onChange={e => setExclusionsText(e.target.value)} /></label>
      <p className="price-help">Marking as issued saves this quote in the project's issue history. It does not send the quote.</p>
      {unspecifiedTaxLines.length > 0 && (
        <p role="alert" className="price-warning">
          Issuing is blocked: resolve tax basis (&apos;not sure&apos;) on {unspecifiedTaxLines.length} line{unspecifiedTaxLines.length === 1 ? "" : "s"} first.
        </p>
      )}
      {(() => {
        const issueMissing: string[] = [];
        if (unspecifiedTaxLines.length > 0) issueMissing.push(`resolve tax basis on ${unspecifiedTaxLines.length} line(s)`);
        if (!approvedBy.trim()) issueMissing.push("enter Approved by");
        if (!revisionLabel.trim()) issueMissing.push("enter Revision label");
        if (!exclusions.length) issueMissing.push("enter Exclusions (or 'None')");
        const issueDisabledReason = disabled
          ? "Wait for the current save to finish before issuing."
          : working
            ? "Preparing quote files…"
            : issueMissing.length > 0
              ? `Before marking as issued: ${issueMissing.join(", ")}.`
              : null;
        return (
          <>
            <button
              className="pill primary"
              disabled={disabled || working || !approvedBy.trim() || !revisionLabel.trim() || !exclusions.length || unspecifiedTaxLines.length > 0}
              title={issueDisabledReason ?? undefined}
              aria-describedby={issueDisabledReason ? "mark-issued-disabled-reason" : undefined}
              onClick={() => void markIssued()}
            >
              Mark quote as issued
            </button>
            {issueDisabledReason && (
              <p id="mark-issued-disabled-reason" className="price-help" data-testid="mark-issued-disabled-reason">
                {issueDisabledReason}
              </p>
            )}
          </>
        );
      })()}</div>}
    <p className="price-help">Handover package: PDF, <code>-lines.csv</code> and typed <code>-lines.xlsx</code> (one row per line: customer, reference, dates, item code, description, quantity, unit, rate, amount), plus <code>.json</code> (schema xray.quote-handover/v1). If material coverage is present, the package also includes CSV and XLSX copies. Saving to a Dropbox, OneDrive or Google Drive folder lets that service sync the files. Email with Gmail opens Gmail's compose page in your browser; Email with my mail app uses your computer's default email app. Both fill in the subject and message; attach the PDF yourself.</p>
  </details>
  {!!issued.length && <details ref={issuedBox} className="price-review" aria-label="Issued quotes" open><summary>Issued quotes ({issued.length})</summary>
    <label>Saved issue<select aria-label="Saved quote issue" value={selected?.issue.id ?? ""} onChange={e => setSelectedIssue(e.target.value)}>
      {[...issued].reverse().map(q => <option key={q.issue.id} value={q.issue.id}>{q.reference} · {new Date(q.issue.issuedAt).toLocaleString()}</option>)}</select></label>
    {selected && <><QuoteRevisionReview issued={selected} library={library} register={register} offers={takeoffOffers} />
      <QuoteSummary quote={selected} /><p className="price-help">Frozen on issue. Changes to the worksheet or supplier library apply to future quotes.</p>
      <div className="price-actions"><button className="pill" disabled={working} onClick={() => void run("pdf", selected)}>Download issued quote PDF</button>
        <button className="pill" disabled={working} onClick={() => void run("package", selected)}>Download issued handover (ZIP)</button>
        {desktop && <button className="pill" disabled={working} onClick={() => void run("folder", selected)}>Save issued handover to a folder…</button>}</div></>}
  </details>}</>;
}

function BreakdownTable({ group }: { group: ComposedGroup }) {
  const { rows, reconciles } = breakdownRows(group);
  return <div className="price-table-wrap" aria-label={`Estimate breakdown ${group.currency}`}><table><thead><tr><th>Estimate breakdown ({group.currency})</th><th>Amount</th></tr></thead><tbody>
    {rows.map((r, i) => <tr key={i} data-row-kind={r.kind}><td>{r.label}</td><td>{r.amount}</td></tr>)}
    <tr data-row-kind="total"><td><strong>Total {group.currency}</strong></td><td><strong>{group.total}</strong>{reconciles ? "" : " DOES NOT RECONCILE"}</td></tr>
  </tbody></table></div>;
}

function UnifiedCurrencyBreakdown({ groups, defaultTaxPercent }: { groups: readonly ComposedGroup[]; defaultTaxPercent: number }) {
  const currencies = [...new Set(groups.map(g => g.currency))];
  const fmt = (minor: bigint, decimals: number) => {
    const sign = minor < 0n ? "-" : "";
    const abs = minor < 0n ? -minor : minor;
    const text = abs.toString().padStart(decimals + 1, "0");
    return sign + (decimals ? `${text.slice(0, -decimals)}.${text.slice(-decimals)}` : text);
  };
  return <>{currencies.map(currency => {
    const forCurrency = groups.filter(g => g.currency === currency);
    const maxDec = Math.max(2, ...forCurrency.map(g => g.decimals));
    const scale = (minor: number, fromDec: number) => BigInt(minor) * 10n ** BigInt(maxDec - fromDec);
    let sumLinesEx = 0n, sumPrelimsEx = 0n, sumEscEx = 0n, sumDiscEx = 0n, sumContEx = 0n, sumMarginEx = 0n;
    let sumEx = 0n, sumGst = 0n, sumInc = 0n;
    const nonZeroRates = new Set<number>();
    let discountPct = "", contingencyPct = "", marginPct = "";
    let hasPassThroughExcluded = false;
    for (const g of forCurrency) {
      const gPrelim = BigInt(g.preliminariesMinor ?? 0);
      const gMeasured = BigInt(g.baseMinor) - gPrelim;
      const gEsc = BigInt(g.convertedMinor) - BigInt(g.baseMinor);
      if (g.discountMinor > 0 && !discountPct && g.discountPercent !== "0") discountPct = g.discountPercent;
      if (g.contingencyMinor > 0 && !contingencyPct && g.contingencyPercent !== "0") contingencyPct = g.contingencyPercent;
      if (g.marginMinor > 0 && !marginPct && g.marginPercent !== "0") marginPct = g.marginPercent;
      if (g.taxBasis === "exclusive" && g.taxPercent === 0 && g.discountMinor === 0 && g.contingencyMinor === 0 && g.marginMinor === 0 && forCurrency.some(o => o.discountMinor > 0 || o.contingencyMinor > 0 || o.marginMinor > 0)) {
        hasPassThroughExcluded = true;
      }
      if (g.taxBasis === "inclusive") {
        const inc = scale(g.totalMinor, g.decimals);
        const rate = g.taxPercent ?? defaultTaxPercent;
        if (rate > 0) nonZeroRates.add(rate);
        const pScaled = BigInt(Math.round(rate * 1_000_000));
        const denom = 100_000_000n + pScaled;
        const toEx = (v: bigint) => (rate > 0 ? (v * 100_000_000n + denom / 2n) / denom : v);
        const sBase = toEx(scale(Number(gMeasured), g.decimals));
        const sAfterPrelim = toEx(scale(g.baseMinor, g.decimals));
        const sAfterEsc = toEx(scale(g.convertedMinor, g.decimals));
        const sAfterDisc = toEx(scale(g.afterDiscountMinor, g.decimals));
        const sAfterCont = toEx(scale(g.afterContingencyMinor, g.decimals));
        const ex = toEx(inc);
        sumLinesEx += sBase;
        sumPrelimsEx += sAfterPrelim - sBase;
        sumEscEx += sAfterEsc - sAfterPrelim;
        sumDiscEx += sAfterEsc - sAfterDisc;
        sumContEx += sAfterCont - sAfterDisc;
        sumMarginEx += ex - sAfterCont;
        sumEx += ex;
        sumGst += inc - ex;
        sumInc += inc;
      } else if (g.taxBasis === "exclusive" && g.taxPercent === null) {
        const ex = scale(g.netMinor, g.decimals);
        const rate = defaultTaxPercent;
        const pScaled = BigInt(Math.round(rate * 1_000_000));
        const gst = rate > 0 ? (ex * pScaled + 50_000_000n) / 100_000_000n : 0n;
        if (rate > 0 && gst > 0n) nonZeroRates.add(rate);
        sumLinesEx += scale(Number(gMeasured), g.decimals);
        sumPrelimsEx += scale(Number(gPrelim), g.decimals);
        sumEscEx += scale(Number(gEsc), g.decimals);
        sumDiscEx += scale(g.discountMinor, g.decimals);
        sumContEx += scale(g.contingencyMinor, g.decimals);
        sumMarginEx += scale(g.marginMinor, g.decimals);
        sumEx += ex;
        sumGst += gst;
        sumInc += ex + gst;
      } else {
        const ex = scale(g.netMinor, g.decimals);
        const gst = scale(g.taxMinor, g.decimals);
        const inc = scale(g.totalMinor, g.decimals);
        if (g.taxBasis === "exclusive" && (g.taxPercent ?? 0) > 0 && gst > 0n) nonZeroRates.add(g.taxPercent!);
        sumLinesEx += scale(Number(gMeasured), g.decimals);
        sumPrelimsEx += scale(Number(gPrelim), g.decimals);
        sumEscEx += scale(Number(gEsc), g.decimals);
        sumDiscEx += scale(g.discountMinor, g.decimals);
        sumContEx += scale(g.contingencyMinor, g.decimals);
        sumMarginEx += scale(g.marginMinor, g.decimals);
        sumEx += ex;
        sumGst += gst;
        sumInc += inc;
      }
    }
    const rateLabel = sumGst === 0n && nonZeroRates.size === 0 ? "0%" : nonZeroRates.size === 1 ? `${[...nonZeroRates][0]}%` : "mixed rates";
    const hasExtras = sumPrelimsEx !== 0n || sumEscEx !== 0n || sumDiscEx !== 0n || sumContEx !== 0n || sumMarginEx !== 0n;
    const passNote = hasPassThroughExcluded ? " (excl. 0% pass-through)" : "";
    return <div className="price-table-wrap" key={currency} aria-label={`Estimate breakdown ${currency}`}><table>
      <thead><tr><th>Unified estimate breakdown ({currency})</th><th>Amount</th></tr></thead>
      <tbody>
        {hasExtras && <tr data-row-kind="subtotal"><td>Lines subtotal ({currency === "AUD" ? "ex GST" : "ex tax"})</td><td>{currency} {fmt(sumLinesEx, maxDec)}</td></tr>}
        {sumPrelimsEx !== 0n && <tr data-row-kind="subtotal"><td>Preliminaries and site allowances</td><td>{currency} +{fmt(sumPrelimsEx, maxDec)}</td></tr>}
        {sumEscEx !== 0n && <tr data-row-kind="escalation"><td>Escalation</td><td>{currency} +{fmt(sumEscEx, maxDec)}</td></tr>}
        {sumDiscEx !== 0n && <tr data-row-kind="discount"><td>Discount{discountPct ? ` ${discountPct}%` : ""}{passNote}</td><td>{currency} -{fmt(sumDiscEx, maxDec)}</td></tr>}
        {sumContEx !== 0n && <tr data-row-kind="contingency"><td>Contingency{contingencyPct ? ` ${contingencyPct}%` : ""}{passNote}</td><td>{currency} +{fmt(sumContEx, maxDec)}</td></tr>}
        {sumMarginEx !== 0n && <tr data-row-kind="margin"><td>Margin{marginPct ? ` ${marginPct}%` : ""}{passNote}</td><td>{currency} +{fmt(sumMarginEx, maxDec)}</td></tr>}
        <tr><td>Subtotal ({currency === "AUD" ? "ex GST" : "ex tax"})</td><td>{currency} {fmt(sumEx, maxDec)}</td></tr>
        <tr><td>{currency === "AUD" ? `GST (${rateLabel})` : `Tax (${rateLabel})`}</td><td>{currency} {fmt(sumGst, maxDec)}</td></tr>
        <tr data-row-kind="total"><td><strong>Total ({currency === "AUD" ? "inc GST" : "inc tax"})</strong></td><td><strong>{currency} {fmt(sumInc, maxDec)}</strong></td></tr>
      </tbody>
    </table></div>;
  })}</>;
}

function SealSummary({ quote }: { quote: IssuedQuote }) {
  const seal = quote.seal!, check = verifyIssuedQuote(quote);
  const distinctCurrencies = new Set(seal.composed.groups.map(g => g.currency));
  const hasSameCurrencySplit = distinctCurrencies.size < seal.composed.groups.length;
  return <div className="price-review" aria-label="Sealed approval"><h3>Approved estimate | {seal.revisionLabel}</h3>
    {distinctCurrencies.size > 1 && <p className="price-help">Totals by currency. Different currencies without a reviewed conversion are shown separately.</p>}
    {hasSameCurrencySplit
      ? <UnifiedCurrencyBreakdown groups={seal.composed.groups} defaultTaxPercent={quote.taxPercent ?? 10} />
      : seal.composed.groups.map((g, i) => <BreakdownTable key={i} group={g} />)}
    {seal.composed.unconverted.map((u, i) => <p key={i}>{u.currency} {u.amount}: {u.reason}</p>)}
    <p className="price-help">Order applied: {seal.composed.order.join(", then ")}.</p>
    <p>Exclusions: {seal.exclusions.join("; ")}</p>
    <p>Approved by {seal.approval.approvedBy} on {new Date(seal.approval.approvedAt).toLocaleString()}{seal.approval.basis ? `. Basis: ${seal.approval.basis}` : ""}</p>
    <p className="price-help">Frozen: {seal.frozenSets.escalations.length} escalation(s), {seal.frozenSets.conversions.length} conversion(s), adjustments {seal.frozenSets.adjustments ? `${seal.frozenSets.adjustments.discountPercent}% / ${seal.frozenSets.adjustments.contingencyPercent}% / ${seal.frozenSets.adjustments.marginPercent}%` : "none"}. Revision {seal.delivery.revision}, {seal.delivery.state.replace(/-/g, " ")}.</p>
    <p className="price-help">Content hash (SHA-256): <code>{seal.delivery.contentSha256}</code></p>
    <p role="status">{check.ok ? "Seal verified: the content still matches its hash and the total reconciles." : `Seal check failed: ${check.problems.join(" ")}`}</p></div>;
}

/** What a priced line says about the takeoff item its quantity came from: still the same, changed (one click to update, or keep the typed figure) or gone. */
function AssemblyOverrideControl({ line, onOverride }: { line: PriceBookLibrary["worksheet"][number]; onOverride: (quantity: string, reason: string) => void }) {
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState(line.quantity);
  const [qtyError, setQtyError] = useState("");
  const lastValidQty = useRef(line.quantity);
  const [reason, setReason] = useState(line.assembly?.overrideReason ?? "");
  if (!open) {
    return <p className="price-help"><button type="button" className="pill" data-testid="qt-override-line-btn" onClick={() => setOpen(true)}>Override formula quantity</button></p>;
  }
  return <div className="qt-inline-override">
    <label>Override quantity<input inputMode="decimal" value={qty} aria-invalid={qtyError ? true : undefined} onChange={(e) => { const raw = e.target.value; setQtyError(""); if (guardNumericInput(raw, { mode: "positive" }).ok) lastValidQty.current = raw; setQty(raw); }} onBlur={(e) => { const check = guardNumericInput(e.currentTarget.value, { mode: "positive", label: "Override quantity" }); if (!check.ok) { setQtyError(check.error); setQty(lastValidQty.current); return; } setQtyError(""); lastValidQty.current = e.currentTarget.value; }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} />{qtyError && <span role="alert" className="price-warning">{qtyError}</span>}</label>
    <label>Reason<input maxLength={400} value={reason} placeholder="Site condition or supplier pack" onChange={(e) => setReason(e.target.value)} /></label>
    <button type="button" className="pill primary" disabled={!qty.trim() || !reason.trim() || !guardNumericInput(qty, { mode: "positive" }).ok} title={!qty.trim() || !guardNumericInput(qty, { mode: "positive" }).ok ? "Enter a positive override quantity." : !reason.trim() ? "Enter a reason for the quantity override." : undefined} onClick={() => { const check = guardNumericInput(qty, { mode: "positive", label: "Override quantity" }); if (!check.ok) { setQtyError(check.error); return; } onOverride(qty, reason); setOpen(false); }}>Save override</button>
    <button type="button" className="pill" onClick={() => setOpen(false)}>Cancel</button>
  </div>;
}

function TakeoffLineNote({ line, offers, disabled, onUpdate, onUnlink }: { line: PriceBookLibrary["worksheet"][number]; offers: TakeoffQuantityOffer[] | null; disabled: boolean; onUpdate: () => void; onUnlink: () => void }) {
  const fromModel = !!line.takeoff && isModelLink(line.takeoff.itemId), source = fromModel ? "the 3D model" : "the takeoff item";
  if (!line.takeoff || !offers) return line.takeoff ? <p className="price-help" data-takeoff-link>Quantity from {source} {line.takeoff.label}.</p> : null;
  const state = takeoffLineState(line.takeoff, offers);
  const units = useUnitSystem(); // U-11: the takeoff's figures are shown in the chosen unit; the saved line is metric
  if (state?.state === "unchecked") return <p className="price-help" data-takeoff-link>Quantity from the 3D model ({line.takeoff.label}). The model is not open, so it cannot be checked now: open Visualise to check it.</p>;
  if (!state || state.state === "current") return <p className="price-help" data-takeoff-link>Quantity from {source} {line.takeoff.label}; it still matches.</p>;
  if (state.state === "changed") return <div role="status" className="price-warning" data-takeoff-stale><p>{fromModel ? "The 3D model" : "The takeoff"} now says {shownQuantity(state.now, state.unit, units)} for {state.label}; this line is priced at {shownQuantity(state.was, line.takeoff.unit, units)}.</p>
    <div className="price-actions"><button type="button" className="pill primary" disabled={disabled} onClick={onUpdate}>Update to {shownQuantity(state.now, state.unit, units)}</button><button type="button" className="pill" disabled={disabled} onClick={onUnlink}>Keep my quantity</button></div></div>;
  return <div role="status" className="price-warning" data-takeoff-stale><p>{missingTakeoffSentence(line.takeoff, state)} This line keeps {line.quantity}.</p>
    <div className="price-actions"><button type="button" className="pill" disabled={disabled} onClick={onUnlink}>Keep my quantity</button></div></div>;
}

function QuoteSummary({ quote, hideTotals = false }: { quote: QuoteDraft; hideTotals?: boolean }) {
  return <div aria-label={quote.issue ? "Frozen issued quote" : "Quote to issue"}>
    <h3>{quote.issue ? "Issued" : "Review"} {quote.reference}</h3><p>{quote.customer} · {quote.siteAddress}</p>
    {quote.issue && <p>Issued <time dateTime={quote.issue.issuedAt}>{new Date(quote.issue.issuedAt).toLocaleString()}</time></p>}
    {quote.issue && quote.seal && <SealSummary quote={quote as IssuedQuote} />}
    <p className="price-help">Price library revision {quote.pricingBasis.libraryRevision}. {quote.pricingBasis.books.map(b => `${b.name} revision ${b.revision}`).join("; ")}</p>
    <div className="price-table-wrap"><table><thead><tr><th>Description</th><th className="price-scalar">Quantity</th><th className="price-scalar">Rate</th><th className="price-scalar">Amount</th></tr></thead><tbody>
      {quote.lines.map((line, i) => <tr key={i}><td>{line.description}</td><td className="price-scalar">{line.quantity} {line.unit}</td><td className="price-scalar">{line.rate}</td><td className="price-scalar">{line.currency} {line.amount}</td></tr>)}
    </tbody></table></div>
    {hideTotals && !quote.seal && <p className="price-help" data-lines-only>These are the measured lines only. The total to approve is the estimate breakdown below.</p>}
    {!hideTotals && !quote.seal && quote.totals.map((total, i) => <p key={i}><strong>{total.currency} {total.totalWithTax ?? total.amount}</strong> · {total.totalWithTax !== null ? `Subtotal (ex GST) ${total.currency} ${total.amount}, GST ${total.currency} ${total.taxAmount}` : total.taxLabel}</p>)}
    {!!quote.taxReviewIssues?.length && <div role="alert" className="price-warning"><strong>Tax basis needs review (not sure):</strong><ul>{quote.taxReviewIssues.map((issue, i) => <li key={i}>{issue}</li>)}</ul></div>}
    {!!quote.wasteNotes?.length && <p className="price-help">Waste basis: {quote.wasteNotes.join("; ")}</p>}
    {!!quote.materialCoverage?.lines.some(line => line.status !== "priced") && <details open><summary>Materials without a separate price</summary>
      {quote.materialCoverage.lines.filter(line => line.status !== "priced").map(line => <p key={line.key}><strong>{line.key}</strong> · {line.quantity} {line.unit} · {line.status === "unreviewed" ? "Review required" : "No rate"}: {line.reason}</p>)}
    </details>}
  </div>;
}
