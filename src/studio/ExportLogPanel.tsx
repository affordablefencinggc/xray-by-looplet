import "./exportLog.css";
import { useEffect, useState } from "react";
import { useStudio } from "./store";
import { loadArchitect } from "./architect/persistence";
import { readPriceBooks } from "./pricing/priceBooks";
import { EXPORT_KIND_LABEL, exportStatus, readExportLog, type ExportBasis, type ExportEntry } from "./exportLog";
import { EXPORT_LOGGED_EVENT } from "./exportLogBrowser";
import { readIndustryDraftLibrary } from "./industries/draftStorage.ts";
import { ConsistencyPanel } from "./ConsistencyPanel";

function storage(): Storage | null { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } }

/** Checks > Evidence & exports: what was exported from this project, and whether each file still matches the project as it is now. */
export function ExportLogPanel() {
  const projectId = useStudio(s => s.job.id);
  const projectRevision = useStudio(s => s.job.revision);
  const [tick, setTick] = useState(0);
  useEffect(() => { const bump = () => setTick(t => t + 1); window.addEventListener(EXPORT_LOGGED_EVENT, bump); return () => window.removeEventListener(EXPORT_LOGGED_EVENT, bump); }, []);
  void tick;
  const store = storage();
  const entries: ExportEntry[] = readExportLog(store, projectId);
  const revisions: Partial<Record<ExportBasis, number | null>> = { project: projectRevision, design: null, "price-books": null, "electrical-drafts": null };
  try { if (store) { const d = loadArchitect(projectId, store); revisions.design = d.blocked ? null : d.value.revision; } } catch { /* stays unknown */ }
  try { if (store) { const b = readPriceBooks(store, projectId); revisions["price-books"] = b.blocked ? null : b.value.revision; } } catch { /* stays unknown */ }
  try { if (store) { const drafts = readIndustryDraftLibrary(projectId); revisions["electrical-drafts"] = drafts?.drafts.electrical?.revision ?? 0; } } catch { /* stays unknown */ }
  const stale = entries.filter(e => exportStatus(e, revisions).state === "out-of-date").length;
  return (
    <>
    <section className="export-log" aria-label="Exports from this project">
      <h2>Exports from this project</h2>
      <p>{entries.length ? `${entries.length} recorded. ${stale ? `${stale} out of date: the source changed after ${stale === 1 ? "it was" : "they were"} made.` : "All current."}` : "Nothing exported yet. Files you export (takeoff CSVs, the evidence manifest, drawing sheet PDFs, the priced worksheet, architectural design files, and electrical summary pages, CSVs and JSON) are listed here with the revision they were made from."}</p>
      {entries.length > 0 && <ul>{entries.map(entry => {
        const status = exportStatus(entry, revisions);
        return <li key={entry.id} data-export-state={status.state}>
          <strong>{EXPORT_KIND_LABEL[entry.kind]}</strong> <code>{entry.filename}</code> | {entry.at.slice(0, 16).replace("T", " ")} UTC | SHA-256 <code>{entry.sha256.slice(0, 12)}</code>
          <br /><span className={`export-status export-status-${status.state}`}>{status.text}</span>
        </li>;
      })}</ul>}
    </section>
    <ConsistencyPanel />
    </>
  );
}
