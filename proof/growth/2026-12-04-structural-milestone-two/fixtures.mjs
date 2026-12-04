import { sectionRevisionFixture } from "../2026-12-04-s02-material-revisions/fixture.mjs";
import { loadContributionFixture } from "../2026-12-04-s03-load-contributions/fixture.ts";
import issued from "../2026-12-04-s13-bar-drawing/fixture.json" with {type: "json"};
import { bindLoadContributions } from "../../../src/studio/industries/structural/loadContributions.ts";

export const cases = [
  { study: "section-revisions", selector: "[data-section-revision-result]", texts: ["10.000 lb/ft", "14.882 kg/m", "Synthetic section catalogue", "revision A"] },
  { study: "load-contributions", selector: "[data-s03-result]", texts: ["applied total 3 kN", "applied total -1 kN", "2.8 kN", "100 kg", "rev G2"] },
  { study: "bar-drawing", selector: "[data-s13-result]", texts: ["SYN-S13 / R2", "Schedule quantity 12. Drawing quantity 12.", "quantity -1 bar, diameter +4 mm, cut length -15 mm", "B03 / schedule only", "B04 / drawing only"] },
];
export const drawingRegister = issued.sourceDrawingRegister;
export const document = issued.documents[0];

export function studyFixture(projectId) {
  const catalogue = sectionRevisionFixture(projectId);
  const loads = loadContributionFixture(projectId);
  const draft = structuredClone(issued.draft);
  draft.transcriptions[0].issue.projectId = projectId;
  const form = {
    ...loads.structuralForm,
    sections: [...catalogue.sections, ...loads.structuralForm.sections],
    members: [...catalogue.members, ...loads.structuralForm.members],
    sectionRevisionLibrary: catalogue.sectionRevisionLibrary,
    bars: issued.bars, barDrawingComparison: draft,
  };
  return { ...form, loadContributions: bindLoadContributions(loads.value, form, projectId) };
}

/** Set up a disposable local browser project before the look-only audit starts. */
export async function seedProject(page, pdfBytes) {
  return page.evaluate(async ({ metadata, register, pdf }) => {
    const { useStudio } = await import("/src/studio/store.ts");
    const { saveFencingJob, loadFencingJob } = await import("/src/studio/persistence.ts");
    const { inspectPlanBytes, createBrowserPlanStore, readVerifiedProjectPlan } = await import("/src/studio/documents.ts");
    const initial = useStudio.getState().job;
    const bytes = Uint8Array.from(pdf);
    const inspected = await inspectPlanBytes({ name: metadata.name, bytes, source: "web" });
    if (inspected.revision.sha256 !== metadata.sha256) throw Error("Synthetic PDF differs from the registered issue");
    const revision = { ...inspected.revision, id: metadata.id };
    const store = createBrowserPlanStore();
    await store.put(initial.id, { ...inspected.binary, documentId: metadata.id, bytes: bytes.buffer });
    const verified = await readVerifiedProjectPlan(initial.id, revision, store);
    const saved = saveFencingJob({ ...initial, documents: [...initial.documents, revision], sourceDrawingRegister: register }, localStorage, { expectedRaw: loadFencingJob(localStorage).raw });
    if (!saved.ok) throw Error(saved.error);
    return { id: initial.id, documentId: revision.id, sha256: verified.binary.sha256, bytes: verified.binary.sizeBytes };
  }, { metadata: document, register: drawingRegister, pdf: Array.from(pdfBytes) });
}

export async function verifyReopenedDrawing(page) {
  return page.evaluate(async ({ id, sha256 }) => {
    const { useStudio } = await import("/src/studio/store.ts");
    const { readVerifiedProjectPlan } = await import("/src/studio/documents.ts");
    const { job } = useStudio.getState();
    const revision = job.documents.find(row => row.id === id);
    if (!revision || revision.sha256 !== sha256) throw Error("The reopened project has a different drawing");
    const readback = await readVerifiedProjectPlan(job.id, revision);
    return { id: job.id, documentId: id, sha256: readback.binary.sha256, bytes: readback.binary.sizeBytes };
  }, document);
}
