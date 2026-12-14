import "./exportLog.css";
import "./worksheetTakeoffDrift.css";
import { useEffect, useMemo, useState } from "react";
import { useStudio } from "./store";
import { loadArchitectFromIdb, loadArchitectSyncPreferred, subscribeCachedArchitect } from "./architect/architectIdb";
import { createModuleStorageAdapter, readModuleRecordSync } from "./persistence/moduleIdbCache";
import { priceBookKey, readPriceBooks } from "./pricing/priceBooks";
import { EXPORT_KIND_LABEL, exportStatus, readExportLog, readSignOff, saveSignOff, signOffStatus, type ExportBasis, type ExportEntry } from "./exportLog";
import { EXPORT_LOGGED_EVENT } from "./exportLogBrowser";
import { readIndustryDraftLibrary } from "./industries/draftStorage.ts";
import { ConsistencyPanel } from "./ConsistencyPanel";
import { useSourceModelParts } from "./SourceModelPartsContext.tsx";
import { withModelWallOffers } from "./pricing/takeoffQuantities.ts";
import { shownQuantity } from "./pricing/typedRateUnits.ts";
import { useUnitSystem } from "./units";
import { takeoffOffersWhenReady, worksheetDriftNote, worksheetTakeoffDrift } from "./worksheetTakeoffDrift.ts";

function storage(): Storage | null { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } }

/** Checks > Evidence & exports: what was exported from this project, and whether each file still matches the project as it is now. */
export function ExportLogPanel() {
  const projectId = useStudio(s => s.job.id);
  const projectRevision = useStudio(s => s.job.revision);
  const [tick, setTick] = useState(0);
  const [checker, setChecker] = useState(""), [limits, setLimits] = useState(""), [signOffMessage, setSignOffMessage] = useState(""), [signOffError, setSignOffError] = useState("");
  useEffect(() => {
    const bump = () => setTick(t => t + 1);
    window.addEventListener(EXPORT_LOGGED_EVENT, bump);
    const unsubArchitect = subscribeCachedArchitect(id => { if (id === projectId) bump(); });
    void loadArchitectFromIdb(projectId).catch(() => undefined);
    return () => {
      window.removeEventListener(EXPORT_LOGGED_EVENT, bump);
      unsubArchitect();
    };
  }, [projectId]);
  void tick;
  const rawStore = storage();
  const store = createModuleStorageAdapter(rawStore, projectId) ?? rawStore;
  const entries: ExportEntry[] = readExportLog(store, projectId);
  const revisions: Partial<Record<ExportBasis, number | null>> = { project: projectRevision, design: null, "price-books": null, "electrical-drafts": null };
  try { const d = loadArchitectSyncPreferred(projectId); revisions.design = d.blocked ? null : d.value.revision; } catch { /* stays unknown */ }
  try { if (store) { const b = readPriceBooks(store, projectId); revisions["price-books"] = b.blocked ? null : b.value.revision; } } catch { /* stays unknown */ }
  try { if (rawStore) { const drafts = readIndustryDraftLibrary(projectId); revisions["electrical-drafts"] = drafts?.drafts.electrical?.revision ?? 0; } } catch { /* stays unknown */ }
  // Q-07: a worksheet export that is Current holds the worksheet as it is now; say when the takeoff has moved since the worksheet was priced. A note only: the export's own state stays the price-book revision's to say.
  const job = useStudio(s => s.job), hydrated = useStudio(s => s.persistenceHydrated), planProject = useStudio(s => s.activePlanProjectId), planBinary = useStudio(s => s.activePlanBinary), documentState = useStudio(s => s.assetReadiness.document.state);
  const units = useUnitSystem(), model = useSourceModelParts().current;
  // the saved price books are read every render (as the revision above is), but parsed again only when their saved text has changed
  const booksRaw = (() => { try { return readModuleRecordSync(priceBookKey(projectId), store); } catch { return null; } })();
  const books = useMemo(() => { try { const read = store && booksRaw !== null ? readPriceBooks(store, projectId) : null; return read && !read.blocked ? read.value : null; } catch { return null; } }, [store, projectId, booksRaw]);
  const drift = useMemo(() => {
    const offers = takeoffOffersWhenReady(job, { persistenceHydrated: hydrated, activePlanProjectId: planProject, activePlanBinary: planBinary ? { documentId: planBinary.documentId, sha256: planBinary.sha256 } : null, documentState });
    return worksheetTakeoffDrift(books, offers ? withModelWallOffers(offers, model) : null);
  }, [books, job, hydrated, planProject, planBinary, documentState, model]);
  const stale = entries.filter(e => exportStatus(e, revisions).state === "out-of-date").length;
  const unsigned = entries.filter(e => !e.signOff).length;
  const signOff = readSignOff(store, projectId);
  const submitSignOff = (clear: boolean) => {
    const result = saveSignOff(store, projectId, clear ? "" : checker, clear ? "" : limits, revisions);
    if (!result.ok) { setSignOffError(result.error); setSignOffMessage(""); return; }
    if (clear) { setChecker(""); setLimits(""); }
    setSignOffError(""); setSignOffMessage(result.signOff ? "Sign-off saved. Exports made from now on record it." : "Sign-off cleared. Exports made from now on are recorded as unsigned.");
    setTick(t => t + 1);
  };
  return (
    <>
    <section className="export-log" aria-label="Exports from this project">
      <h2>Exports from this project</h2>
      <div className="export-signoff-form" role="group" aria-label="Sign-off for exports">
        <h3>Sign-off for exports</h3>
        <p data-signoff-current>{signOff ? `Exports made from now on record: Checked by ${signOff.checker} (typed, not verified), signed ${signOff.signedAt.slice(0, 10)}. Declared limitations: ${signOff.limitations}` : "No sign-off is set, so exports are recorded as unsigned."}</p>
        <p data-signoff-note>The name is typed by you; there are no accounts, so it is a declaration and not a verified identity. It is recorded in this list with each export; it is not written inside the exported file.</p>
        <label>Checked by<input value={checker} maxLength={200} onChange={e => setChecker(e.target.value)} /></label>
        <label>Declared limitations<textarea value={limits} maxLength={800} rows={2} onChange={e => setLimits(e.target.value)} /></label>
        <div className="export-signoff-actions"><button type="button" className="pill" onClick={() => submitSignOff(false)}>Save sign-off</button><button type="button" className="pill" onClick={() => submitSignOff(true)}>Clear sign-off</button></div>
        {signOffError && <p role="alert" data-signoff-error>{signOffError}</p>}
        {signOffMessage && <p role="status" data-signoff-saved>{signOffMessage}</p>}
      </div>
      <p>{entries.length ? `${entries.length} recorded. ${stale ? `${stale} out of date: the source changed after ${stale === 1 ? "it was" : "they were"} made.` : "All current."}${unsigned ? ` ${unsigned} without a professional sign-off.` : ""}` : "Nothing exported yet. Files you export (takeoff CSVs, the evidence manifest, drawing sheet PDFs, the priced worksheet, architectural design files, and electrical summary pages, CSVs and JSON) are listed here with the revision they were made from."}</p>
      {entries.length > 0 && <ul>{entries.map(entry => {
        const status = exportStatus(entry, revisions), sign = signOffStatus(entry);
        const driftNote = worksheetDriftNote(drift, entry, status.state, (quantity, unit) => shownQuantity(quantity, unit, units));
        return <li key={entry.id} data-export-state={status.state}>
          <strong>{EXPORT_KIND_LABEL[entry.kind]}</strong> <code>{entry.filename}</code> | {entry.at.slice(0, 16).replace("T", " ")} UTC | SHA-256 <code>{entry.sha256.slice(0, 12)}</code>
          <br /><span className={`export-status export-status-${status.state}`}>{status.text}</span>
          {driftNote && <><br /><span className="export-takeoff-drift" role="status" data-export-takeoff-drift={drift.state}>{driftNote}</span></>}
          <br /><span className={`export-signoff export-signoff-${sign.state}`} data-signoff-state={sign.state}>{sign.text}</span>
        </li>;
      })}</ul>}
    </section>
    <ConsistencyPanel />
    </>
  );
}
