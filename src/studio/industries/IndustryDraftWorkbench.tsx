import { useEffect, useMemo, useRef, useState } from 'react';
import { IndustryDraftHost } from './IndustryDraftHost';
import { RoofingDraftPanel } from './roofing/RoofingDraftPanel';
import { roofFormSchema, createEmptyRoofForm } from './roofing/roofForm';
import { HvacDraftPanel } from './hvac/HvacDraftPanel';
import { ductFormSchema, createEmptyDuctForm } from './hvac/ductForm';
import { QuantityDraftPanel } from './quantity-surveying/QuantityDraftPanel';
import { quantityFormSchema, createEmptyQuantityForm } from './quantity-surveying/quantityForm';
import { ResidentialBuildingDraftPanel } from './residential-building/ResidentialBuildingDraftPanel';
import { residentialBuildingFormSchema, createEmptyResidentialBuildingForm } from './residential-building/residentialBuildingForm';
import { PlumbingDraftPanel } from './plumbing/PlumbingDraftPanel';
import { plumbingFormSchema, createEmptyPlumbingForm } from './plumbing/plumbingForm';
import { FireDraftPanel } from './fire/FireDraftPanel';
import { fireFormSchema, createEmptyFireForm } from './fire/fireForm';
import { ConstructionDraftPanel } from './construction/ConstructionDraftPanel';
import { constructionFormSchema, createEmptyConstructionForm } from './construction/constructionForm';
import { StructuralDraftPanel } from './structural/StructuralDraftPanel';
import { structuralFormSchema, createEmptyStructuralForm } from './structural/structuralForm';
import { ElectricalDraftPanel } from './electrical/ElectricalDraftPanel';
import { useElectricalContainmentPlan } from './electrical/containmentPlanContext.ts';
import { electricalFormSchema, createEmptyElectricalForm } from './electrical/electricalForm';
import { industrySourceRecordsFrom } from './sourceBinding.ts';
import { checkProjectDocumentFiles, industryProjectRecordsFrom, type ProjectFileReadback } from './projectRecords.ts';
import { industryProjectTakeoffFrom, takeoffSourceReady } from './projectTakeoff.ts';
import { classificationUse } from '../takeoffClassification.ts';
import { createBrowserPlanStore, readVerifiedProjectPlan } from '../documents';
import { useStudio } from '../store';
import type { IndustryDraftId } from './draftStorage';
import { OPEN_WORKSHEET_EVENT, readIndustryChoice, writeIndustryChoice } from './industryChoice';
import { getRelevantWorksheets, readSelectedTrade, subscribeSelectedTrade, type TradeId } from './tradeFilter';
import './industryDrafts.css';

export type IndustryDraftWorkbenchProps = {
  projectId: string;
  projectName?: string;
  documents: { id: string; name?: string; sha256: string | null }[];
  activeDocumentId: string | null;
  activeSheet: number;
  calibrations: {
    sheet: number;
    locked: boolean;
    source: string;
    metresPerUnit: number;
    selectedCandidateId: string | null;
  }[];
};

export function IndustryDraftWorkbench({ projectId, projectName, documents, activeDocumentId, activeSheet, calibrations }: IndustryDraftWorkbenchProps) {
  // The section opens on the worksheet the person last used or asked for (the command list can ask for one by name).
  const [choice] = useState(() => readIndustryChoice(typeof localStorage === 'undefined' ? undefined : localStorage));
  const [selectedTrade, setSelectedTrade] = useState<TradeId>(() => readSelectedTrade());
  const [industry, setIndustry] = useState<IndustryDraftId>(() => {
    const initialTrade = readSelectedTrade();
    if (choice?.industry) {
      if (initialTrade === 'all') return choice.industry;
      const relevant = getRelevantWorksheets(initialTrade, false);
      if (relevant.length === 0 || relevant.some((w) => w.id === choice.industry)) return choice.industry;
      return relevant[0].id;
    }
    if (initialTrade !== 'all') {
      const relevant = getRelevantWorksheets(initialTrade, false);
      if (relevant.length > 0) return relevant[0].id;
    }
    return 'roofing';
  });
  const [open, setOpen] = useState(choice?.open ?? false);
  const [showAllWorksheets, setShowAllWorksheets] = useState(false);
  const section = useRef<HTMLDetailsElement>(null);
  const remember = (next: { industry: IndustryDraftId; open: boolean }) => writeIndustryChoice(typeof localStorage === 'undefined' ? undefined : localStorage, next);
  useEffect(() => {
    setSelectedTrade(readSelectedTrade());
    return subscribeSelectedTrade((nextTrade) => {
      setSelectedTrade(nextTrade);
      setShowAllWorksheets(false);
      if (nextTrade !== 'all') {
        const relevant = getRelevantWorksheets(nextTrade, false);
        if (relevant.length > 0 && !relevant.some(w => w.id === industry)) {
          setIndustry(relevant[0].id);
        }
      }
    });
  }, [industry]);
  useEffect(() => {
    const asked = (event: Event) => {
      const requested = (event as CustomEvent<{ industry?: IndustryDraftId }>).detail?.industry;
      if (!requested) return;
      setIndustry(requested); setOpen(true);
      requestAnimationFrame(() => section.current?.scrollIntoView({ block: 'start' }));
    };
    window.addEventListener(OPEN_WORKSHEET_EVENT, asked);
    return () => window.removeEventListener(OPEN_WORKSHEET_EVENT, asked);
  }, []);
  const planRoutes = useElectricalContainmentPlan();
  // The construction worksheet links to the project's own records (its drawing register and its measured takeoff),
  // read here by the host and passed down; the panel reads no store. Only built while that worksheet is open.
  const construction = industry === 'construction';
  const job = useStudio(s => s.job);
  const takeoffReady = useStudio(s => takeoffSourceReady(s));
  // T-15: which takeoff items use each classification, so the Quantity classification worksheet does not remove one in use.
  const classificationInUse = useMemo(() => classificationUse(job.takeoffItems ?? []), [job.takeoffItems]);
  // Review finding 6: a supporting document counts only by the file this device holds, read back and hashed here, and a photo
  // only by its bytes as verified when the project opened. Until a file has been read back it is "unchecked" and counts for nothing.
  const photoStates = useStudio(s => s.assetReadiness.photos);
  const [documentFiles, setDocumentFiles] = useState<{ key: string; files: Map<string, ProjectFileReadback> } | null>(null);
  const supportingKey = construction
    ? JSON.stringify([job.id, (job.supportingDocumentRegister?.entries ?? []).map((entry) => [entry.documentId, entry.sourceSha256]), documents.map((document) => [document.id, document.sha256])])
    : '';
  useEffect(() => {
    if (!construction) return;
    let cancelled = false;
    const current = useStudio.getState().job;
    const ids = (current.supportingDocumentRegister?.entries ?? []).map((entry) => entry.documentId);
    const store = createBrowserPlanStore();
    void checkProjectDocumentFiles(ids, async (documentId) => {
      const revision = current.documents.find((entry) => entry.id === documentId);
      if (!revision || !store.getReadOnly) return null;
      const content = await store.getReadOnly(current.id, revision);
      return content ? new Uint8Array(content.bytes) : null;
    }).then((files) => { if (!cancelled) setDocumentFiles({ key: supportingKey, files }); });
    return () => { cancelled = true; };
  }, [construction, supportingKey]);
  const checkedFiles = documentFiles?.key === supportingKey ? documentFiles.files : undefined;
  const projectRecords = useMemo(() => construction
    ? { ...industryProjectRecordsFrom({ sourceDrawingRegister: job.sourceDrawingRegister, supportingDocumentRegister: job.supportingDocumentRegister, documents, workspaces: job, photos: job.photos,
        photoStates: Object.fromEntries(Object.entries(photoStates).map(([id, readiness]) => [id, readiness.state])), ...(checkedFiles ? { documentFiles: checkedFiles } : {}) }),
      takeoff: industryProjectTakeoffFrom(job, takeoffReady) }
    : undefined, [construction, job, documents, takeoffReady, photoStates, checkedFiles]);
  // What this device's own storage holds of the project's files: each one read back and hash-checked against its record.
  // A file that is missing, unreadable or no longer matches is simply not returned.
  const checkDeviceCopies = async (documentIds: readonly string[]) => {
    const current = useStudio.getState().job;
    const found: Array<{ documentId: string; sha256: string; sizeBytes: string }> = [];
    for (const documentId of documentIds) {
      const revision = current.documents.find((entry) => entry.id === documentId);
      if (!revision) continue;
      try {
        const verified = await readVerifiedProjectPlan(current.id, revision);
        found.push({ documentId, sha256: verified.binary.sha256, sizeBytes: String(verified.binary.sizeBytes) });
      } catch { /* not held on this device, or no longer matching: left out */ }
    }
    return found;
  };
  const openSourceDocument = async (documentId: string) => {
    await useStudio.getState().selectDocument(documentId);
    useStudio.getState().setPane('measure');
  };
  const records = useMemo(
    () => industrySourceRecordsFrom({ projectId, documents, activeDocumentId, activeSheet, calibrations }),
    [projectId, documents, activeDocumentId, activeSheet, calibrations],
  );
  return <details ref={section} open={open} onToggle={event => { const now = event.currentTarget.open; if (now !== open) { setOpen(now); remember({ industry, open: now }); } }} className="industry-workbench" data-topic-proof-surface="RBL.LAY.004">
    <summary aria-label="Industry worksheets" data-topic-control-id="RBL.TOP.004.WORKSHEET.TOGGLE">Industry worksheets <span>Roofing, duct material, quantity classification, residential building stages, plumbing, electrical, structural, construction and fire</span></summary>
    <div className="industry-workbench-body">
      <div className="flex flex-wrap items-center gap-2">
      <label className="industry-picker">Worksheet
        <select value={industry} onChange={event => { const next = event.target.value as IndustryDraftId; setIndustry(next); remember({ industry: next, open }); }} aria-label="Industry worksheet" data-topic-control-id="RBL.TOP.004.WORKSHEET.SELECT">
          {(() => {
            const labels: Record<IndustryDraftId, string> = {
              roofing: 'Roofing areas',
              hvac: 'HVAC duct material',
              'quantity-surveying': 'Quantity classification',
              'residential-building': 'Residential building — site, survey, excavation and underground services (RBL.TOP.002 / RBL.TOP.003 / RBL.TOP.004 · RBL.STG.009)',
              plumbing: 'Plumbing and drainage — schedule, demand, velocity, falls, stormwater and gas',
              construction: 'Construction — RFIs, submittals, inspections, as-built, deliveries, timesheets, permits, claims, temporary works, offline package, sync, daily reports and punch list',
              fire: 'Fire — sprinkler and hydrant schedule',
              structural: 'Structural — member schedule',
              electrical: 'Electrical — voltage drop, load schedule, board ways and spares, lighting, protection, earthing, test records, solar and charging',
            };
            const list = getRelevantWorksheets(selectedTrade, showAllWorksheets);
            const ids = list.some(w => w.id === industry) ? list.map(w => w.id) : [industry, ...list.map(w => w.id)];
            return ids.map(id => <option key={id} value={id}>{labels[id]}</option>);
          })()}
        </select>
      </label>
      {selectedTrade !== 'all' && (
        <button type="button" className="pill" onClick={() => setShowAllWorksheets(v => !v)}>
          {showAllWorksheets ? 'Filter by trade' : 'Show all worksheets'}
        </button>
      )}
      </div>
      {industry === 'roofing' && <IndustryDraftHost key={`${projectId}:roofing`} projectId={projectId} projectName={projectName} industry="roofing" schema={roofFormSchema} createEmpty={createEmptyRoofForm} Panel={RoofingDraftPanel} {...records} />}
      {industry === 'hvac' && <IndustryDraftHost key={`${projectId}:hvac`} projectId={projectId} projectName={projectName} industry="hvac" schema={ductFormSchema} createEmpty={createEmptyDuctForm} Panel={HvacDraftPanel} {...records} />}
      {industry === 'quantity-surveying' && <IndustryDraftHost key={`${projectId}:quantity-surveying`} projectId={projectId} projectName={projectName} industry="quantity-surveying" schema={quantityFormSchema} createEmpty={createEmptyQuantityForm} Panel={QuantityDraftPanel} classificationInUse={classificationInUse} {...records} />}
      {industry === 'residential-building' && <IndustryDraftHost key={`${projectId}:residential-building`} projectId={projectId} projectName={projectName} industry="residential-building" schema={residentialBuildingFormSchema} createEmpty={createEmptyResidentialBuildingForm} Panel={ResidentialBuildingDraftPanel} {...records} />}
      {industry === 'construction' && <IndustryDraftHost key={`${projectId}:construction`} projectId={projectId} projectName={projectName} industry="construction" schema={constructionFormSchema} createEmpty={createEmptyConstructionForm} Panel={ConstructionDraftPanel} projectRecords={projectRecords} openSourceDocument={openSourceDocument} checkDeviceCopies={checkDeviceCopies} {...records} />}
      {industry === 'fire' && <IndustryDraftHost key={`${projectId}:fire`} projectId={projectId} projectName={projectName} industry="fire" schema={fireFormSchema} createEmpty={createEmptyFireForm} Panel={FireDraftPanel} {...records} />}
      {industry === 'structural' && <IndustryDraftHost key={`${projectId}:structural`} projectId={projectId} projectName={projectName} industry="structural" schema={structuralFormSchema} createEmpty={createEmptyStructuralForm} Panel={StructuralDraftPanel} {...records} />}
      {industry === 'electrical' && <IndustryDraftHost key={`${projectId}:electrical`} projectId={projectId} projectName={projectName} industry="electrical" schema={electricalFormSchema} createEmpty={createEmptyElectricalForm} Panel={ElectricalDraftPanel} planRoutes={planRoutes} {...records} />}
      {industry === 'plumbing' && <IndustryDraftHost key={`${projectId}:plumbing`} projectId={projectId} projectName={projectName} industry="plumbing" schema={plumbingFormSchema} createEmpty={createEmptyPlumbingForm} Panel={PlumbingDraftPanel} {...records} />}
    </div>
  </details>;
}
