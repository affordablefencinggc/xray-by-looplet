import { useMemo, useState } from 'react';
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
import { electricalFormSchema, createEmptyElectricalForm } from './electrical/electricalForm';
import { industrySourceRecordsFrom } from './sourceBinding.ts';
import type { IndustryDraftId } from './draftStorage';
import './industryDrafts.css';

export type IndustryDraftWorkbenchProps = {
  projectId: string;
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

export function IndustryDraftWorkbench({ projectId, documents, activeDocumentId, activeSheet, calibrations }: IndustryDraftWorkbenchProps) {
  const [industry, setIndustry] = useState<IndustryDraftId>('roofing');
  const records = useMemo(
    () => industrySourceRecordsFrom({ projectId, documents, activeDocumentId, activeSheet, calibrations }),
    [projectId, documents, activeDocumentId, activeSheet, calibrations],
  );
  return <details className="industry-workbench" data-topic-proof-surface="RBL.LAY.004">
    <summary aria-label="Industry worksheets" data-topic-control-id="RBL.TOP.004.WORKSHEET.TOGGLE">Industry worksheets <span>Roofing, duct material, quantity classification, residential building stages, plumbing, electrical, structural, construction and fire</span></summary>
    <div className="industry-workbench-body">
      <label className="industry-picker">Worksheet
        <select value={industry} onChange={event => setIndustry(event.target.value as IndustryDraftId)} aria-label="Industry worksheet" data-topic-control-id="RBL.TOP.004.WORKSHEET.SELECT">
          <option value="roofing">Roofing areas</option>
          <option value="hvac">HVAC duct material</option>
          <option value="quantity-surveying">Quantity classification</option>
          <option value="residential-building">Residential building — site, survey, excavation and underground services (RBL.TOP.002 / RBL.TOP.003 / RBL.TOP.004 · RBL.STG.009)</option>
          <option value="plumbing">Plumbing and drainage — schedule, demand, velocity, falls, stormwater and gas</option>
          <option value="construction">Construction — RFIs, submittals, inspections, as-built, deliveries, timesheets, permits, claims, temporary works, offline package, sync, daily reports and punch list</option>
          <option value="fire">Fire — sprinkler and hydrant schedule</option>
          <option value="structural">Structural — member schedule</option>
          <option value="electrical">Electrical — voltage drop, load schedule, board ways and spares, lighting, protection, earthing, test records, solar and charging</option>
        </select>
      </label>
      {industry === 'roofing' && <IndustryDraftHost key={`${projectId}:roofing`} projectId={projectId} industry="roofing" schema={roofFormSchema} createEmpty={createEmptyRoofForm} Panel={RoofingDraftPanel} {...records} />}
      {industry === 'hvac' && <IndustryDraftHost key={`${projectId}:hvac`} projectId={projectId} industry="hvac" schema={ductFormSchema} createEmpty={createEmptyDuctForm} Panel={HvacDraftPanel} {...records} />}
      {industry === 'quantity-surveying' && <IndustryDraftHost key={`${projectId}:quantity-surveying`} projectId={projectId} industry="quantity-surveying" schema={quantityFormSchema} createEmpty={createEmptyQuantityForm} Panel={QuantityDraftPanel} {...records} />}
      {industry === 'residential-building' && <IndustryDraftHost key={`${projectId}:residential-building`} projectId={projectId} industry="residential-building" schema={residentialBuildingFormSchema} createEmpty={createEmptyResidentialBuildingForm} Panel={ResidentialBuildingDraftPanel} {...records} />}
      {industry === 'construction' && <IndustryDraftHost key={`${projectId}:construction`} projectId={projectId} industry="construction" schema={constructionFormSchema} createEmpty={createEmptyConstructionForm} Panel={ConstructionDraftPanel} {...records} />}
      {industry === 'fire' && <IndustryDraftHost key={`${projectId}:fire`} projectId={projectId} industry="fire" schema={fireFormSchema} createEmpty={createEmptyFireForm} Panel={FireDraftPanel} {...records} />}
      {industry === 'structural' && <IndustryDraftHost key={`${projectId}:structural`} projectId={projectId} industry="structural" schema={structuralFormSchema} createEmpty={createEmptyStructuralForm} Panel={StructuralDraftPanel} {...records} />}
      {industry === 'electrical' && <IndustryDraftHost key={`${projectId}:electrical`} projectId={projectId} industry="electrical" schema={electricalFormSchema} createEmpty={createEmptyElectricalForm} Panel={ElectricalDraftPanel} {...records} />}
      {industry === 'plumbing' && <IndustryDraftHost key={`${projectId}:plumbing`} projectId={projectId} industry="plumbing" schema={plumbingFormSchema} createEmpty={createEmptyPlumbingForm} Panel={PlumbingDraftPanel} {...records} />}
    </div>
  </details>;
}
