import "./exportLog.css";
import { useEffect, useState } from "react";
import { useStudio } from "./store";
import { architectKey, loadArchitect } from "./architect/persistence";
import { priceBookKey, readPriceBooks } from "./pricing/priceBooks";
import { restoreMaterialDatabase } from "./projectMaterialsPersistence";
import { checkDesignAgainstRegister, checkIssuedDrawings, checkIssuedQuotes, type ConsistencySection } from "./consistency";

const TITLES: Record<ConsistencySection["id"], string> = { register: "Design and material register", drawings: "Issued drawings and the model", quotes: "Issued quotes and price books" };

/**
 * Checks > Evidence & exports: do the issued drawings, the model and the quantities agree right now? Each part compares what a saved record says
 * with what the model computes, in numbers (Q-07). The records are re-read every few seconds, and the comparison only runs again when one of them
 * has changed.
 */
export function ConsistencyPanel() {
  const projectId = useStudio(s => s.job.id);
  const [sections, setSections] = useState<ConsistencySection[] | null>(null);
  useEffect(() => {
    let alive = true, last = "";
    setSections(null);
    const read = async () => {
      try {
        const designRaw = localStorage.getItem(architectKey(projectId)), booksRaw = localStorage.getItem(priceBookKey(projectId));
        const register = await restoreMaterialDatabase(projectId);
        const signature = JSON.stringify([designRaw, booksRaw, register.raw, register.blocked]);
        if (!alive || signature === last) return;
        last = signature;
        const design = loadArchitect(projectId, localStorage), books = readPriceBooks(localStorage, projectId);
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
  const differing = sections?.reduce((n, s) => n + s.findings.filter(f => f.state === "differ").length, 0) ?? 0;
  return (
    <section className="consistency" aria-label="Drawing, model and quantity check">
      <h2>Drawing, model and quantity check</h2>
      {sections === null && <p>Checking the saved records.</p>}
      {sections !== null && <p data-consistency-headline>{differing ? `${differing} disagreement${differing === 1 ? "" : "s"} found between the saved records.` : "Nothing found out of step between the saved records."} This compares the design, its material register lines, the latest issued drawing set and issued quotes with each other. It does not look inside exported files, and it cannot see a file that another program changed.</p>}
      {sections?.map(s => (
        <div key={s.id} className="consistency-section" data-consistency-section={s.id} data-consistency-status={s.status}>
          <h3>{TITLES[s.id]}</h3>
          <p>{s.summary}</p>
          {s.findings.length > 0 && <ul>{s.findings.map((f, i) => <li key={f.code + i} data-consistency-finding={f.code} data-consistency-state={f.state}>{f.message}</li>)}</ul>}
        </div>
      ))}
    </section>
  );
}
