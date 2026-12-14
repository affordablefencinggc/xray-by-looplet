import "./exportLog.css";
import { useEffect, useMemo, useState } from "react";
import { useStudio } from "./store";
import { loadArchitectFromIdb } from "./architect/architectIdb";
import { createModuleStorageAdapter, readModuleRecordAsync, readModuleRecordSync } from "./persistence/moduleIdbCache";
import { priceBookKey, readPriceBooks } from "./pricing/priceBooks";
import { restoreMaterialDatabase } from "./projectMaterialsPersistence";
import { checkDesignAgainstRegister, checkIssuedDrawings, checkIssuedQuotes, type ConsistencySection } from "./consistency";
import { useSourceModelParts } from "./SourceModelPartsContext.tsx";
import { withModelWallOffers } from "./pricing/takeoffQuantities.ts";
import { shownQuantity } from "./pricing/typedRateUnits.ts";
import { useUnitSystem } from "./units";
import { consistencyHeadline, takeoffOffersWhenReady, worksheetConsistencySection, worksheetTakeoffDrift } from "./worksheetTakeoffDrift.ts";

const TITLES: Record<ConsistencySection["id"], string> = { register: "Design and material register", drawings: "Issued drawings and the model", quotes: "Issued quotes and price books" };

/**
 * Checks > Evidence & exports: do the issued drawings, the model and the quantities agree right now? Each part compares what a saved record says
 * with what the model computes, in numbers (Q-07). The records are re-read every few seconds, and the comparison only runs again when one of them
 * has changed.
 */
export function ConsistencyPanel() {
  const projectId = useStudio(s => s.job.id);
  const [sections, setSections] = useState<ConsistencySection[] | null>(null);
  const [booksRaw, setBooksRaw] = useState<string | null>(null);
  useEffect(() => {
    let alive = true, last = "";
    setSections(null);
    const read = async () => {
      try {
        const design = await loadArchitectFromIdb(projectId);
        const designRaw = design.raw;
        const booksRaw = await readModuleRecordAsync(priceBookKey(projectId), localStorage);
        const register = await restoreMaterialDatabase(projectId);
        if (alive) setBooksRaw(booksRaw);
        const signature = JSON.stringify([designRaw, booksRaw, register.raw, register.blocked]);
        if (!alive || signature === last) return;
        last = signature;
        const moduleStore = createModuleStorageAdapter(localStorage, projectId) ?? localStorage;
        const books = readPriceBooks(moduleStore, projectId);
        const current = designRaw !== null && !design.blocked ? design.value : null;
        setSections([
          checkDesignAgainstRegister(current, register.blocked ? null : register.value),
          checkIssuedDrawings(current),
          checkIssuedQuotes(booksRaw !== null && !books.blocked ? books.value : null),
        ]);
      } catch { /* the next read tries again */ }
    };
    void read();
    const timer = window.setInterval(() => void read(), 2500);
    return () => { alive = false; window.clearInterval(timer); };
  }, [projectId]);
  // Q-07: the priced worksheet against the takeoff it was priced from: the same rule the Exports list uses for its note on a worksheet export.
  const job = useStudio(s => s.job), hydrated = useStudio(s => s.persistenceHydrated), planProject = useStudio(s => s.activePlanProjectId), planBinary = useStudio(s => s.activePlanBinary), documentState = useStudio(s => s.assetReadiness.document.state);
  const units = useUnitSystem(), model = useSourceModelParts().current;
  const books = useMemo(() => {
    try {
      const moduleStore = createModuleStorageAdapter(typeof localStorage === "undefined" ? null : localStorage, projectId);
      const raw = moduleStore ? readModuleRecordSync(priceBookKey(projectId), moduleStore) : booksRaw;
      const read = raw !== null && moduleStore ? readPriceBooks(moduleStore, projectId) : null;
      return read && !read.blocked ? read.value : null;
    } catch { return null; }
  }, [projectId, booksRaw]);
  const drift = useMemo(() => {
    const offers = takeoffOffersWhenReady(job, { persistenceHydrated: hydrated, activePlanProjectId: planProject, activePlanBinary: planBinary ? { documentId: planBinary.documentId, sha256: planBinary.sha256 } : null, documentState });
    return worksheetTakeoffDrift(books, offers ? withModelWallOffers(offers, model) : null);
  }, [books, job, hydrated, planProject, planBinary, documentState, model]);
  const worksheet = worksheetConsistencySection(drift, (quantity, unit) => shownQuantity(quantity, unit, units));
  const differing = sections?.reduce((n, s) => n + s.findings.filter(f => f.state === "differ").length, 0) ?? 0;
  return (
    <section className="consistency" aria-label="Drawing, model and quantity check">
      <h2>Drawing, model and quantity check</h2>
      {sections === null && <p>Checking the saved records.</p>}
      {sections !== null && <p data-consistency-headline>{consistencyHeadline(differing, drift)} This compares the design, its material register lines, the latest issued drawing set and issued quotes with each other. It also compares the priced worksheet with the takeoff. It does not look inside exported files, and it cannot see a file that another program changed.</p>}
      {sections?.map(s => (
        <div key={s.id} className="consistency-section" data-consistency-section={s.id} data-consistency-status={s.status}>
          <h3>{TITLES[s.id]}</h3>
          <p>{s.summary}</p>
          {s.findings.length > 0 && <ul>{s.findings.map((f, i) => <li key={f.code + i} data-consistency-finding={f.code} data-consistency-state={f.state}>{f.message}</li>)}</ul>}
        </div>
      ))}
      <div className="consistency-section" data-consistency-section="worksheet" data-consistency-status={worksheet.status}>
        <h3>Priced worksheet and the takeoff</h3>
        <p>{worksheet.summary}</p>
        {worksheet.findings.length > 0 && <ul>{worksheet.findings.map((f, i) => <li key={f.code + i} data-consistency-finding={f.code} data-consistency-state={f.state}>{f.message}</li>)}</ul>}
      </div>
    </section>
  );
}
