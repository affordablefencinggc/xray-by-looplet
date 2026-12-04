import { createEmptyStructuralForm } from "../../../src/studio/industries/structural/structuralForm.ts";
import { createEmptyModalStudyForm } from "../../../src/studio/industries/structural/modalStudy.ts";
import { createEmptySteelMemberCheckForm } from "../../../src/studio/industries/structural/steelMemberCheck.ts";
import { createEmptyConcreteMemberDraft } from "../../../src/studio/industries/structural/concreteMemberCheck.ts";
import { recordStructuralReview } from "../../../src/studio/industries/structural/structuralReport.ts";
import { createEmptyMaterialMethodRecord } from "../../../src/studio/industries/structural/materialMethodCheck.ts";
import { createEmptyConnectionDemandForm } from "../../../src/studio/industries/structural/connectionDemandForm.ts";
import { bindConnectionDemand } from "../../../src/studio/industries/structural/connectionDemand.ts";
import { bindFoundationInteraction } from "../../../src/studio/industries/structural/foundationProjectBinding.ts";
import geotech from "../2026-12-04-s10-foundation-interaction/fixtures.json" with { type: "json" };
import retainingStages from "../2026-12-04-s11-retaining-stages/fixture.json" with { type: "json" };

const source = reference => ({ reference: "Synthetic " + reference, revision: "A" });

export function studyFixture(assetType = "shear-building", projectId = "synthetic-structural-audit") {
  const schedule = recordStructuralReview({
    ...createEmptyStructuralForm(),
    sections: [{ sectionId: "SEC-A", description: "Synthetic section" }],
    members: ["M-1", "SYN-C1"].map(memberId => ({
      memberId, sectionId: "SEC-A", length: { value: "4", sourceReference: "Synthetic member schedule" },
    })),
    loadCases: [
      { caseId: "L-1", description: "Synthetic vertical load", unit: "kN", magnitude: "18", massKg: "", gravityMPerS2: "", sourceReference: "Synthetic case R3" },
      { caseId: "SYN-SERVICE", description: "Synthetic compression", unit: "kN", magnitude: "400", massKg: "", gravityMPerS2: "", sourceReference: "SYN load register L1 / row 4 (rev B)" },
    ],
    combinations: [{ combinationId: "C1", description: "Synthetic check" }],
    combinationFactors: ["L-1","SYN-SERVICE"].map(caseId => ({ combinationId: "C1", caseId, factor: { value: "1", sourceReference: "Synthetic factor" } })),
  }, "Synthetic reviewer", "2026-12-04");
  const context = { projectId, structuralForm: schedule };
  const connection = bindConnectionDemand({ ...createEmptyConnectionDemandForm(), detailKind: "connection",
    detailId: "CON-1", memberId: "M-1", caseId: "L-1", directionBasis: "Member-local axes",
    forces: [{ component: "Axial", value: "-3.25", unit: "kN", sourceReference: "Synthetic signed forces", sourceRevision: "R6" }],
  }, context);
  const foundation = bindFoundationInteraction(geotech.spread, context);
  if (!connection.ok) throw Error(connection.error);
  if (!foundation.ok) throw Error(foundation.error);
  return {
    ...schedule, connectionDemand: connection.value, foundationInteraction: foundation.value, retainingStages,
    materialMethodCheck: { material: "Timber", records: { Timber: {
      ...createEmptyMaterialMethodRecord(), memberId: "TM-2", loadCase: "L-1", condition: "Synthetic dry grade",
      method: "Supplied timber check", methodIssuer: "Synthetic author", methodRevision: "R3", methodSource: "Synthetic method sheet",
      limitations: "Applies to this dry assembly under the stated load case.", equation: "Capacity times supplied factor",
      quantity: "Force", demand: "6", demandUnit: "kN", demandSource: "Synthetic demand",
      capacity: "12", capacityUnit: "kN", capacitySource: "Synthetic capacity", factor: ".75", factorSource: "Synthetic factor record", calculated: true,
    } } },
    modalStudy: {
      ...createEmptyModalStudyForm(), assetType, calculated: true,
      floors: [{ massKg: "1000", massSource: "Synthetic floor schedule", stiffnessKnPerM: "4", stiffnessSource: "Synthetic spring schedule" }],
      dampingPercent: "60", dampingSource: "Synthetic damping record",
      hazardAssumptions: "One horizontal direction", hazardSource: "Synthetic hazard record",
    },
    steelMemberCheck: {
      ...createEmptySteelMemberCheckForm(), memberId: "ST-24", section: "Synthetic channel", family: "Cold-formed steel",
      loadCase: "LC-S1", method: "Synthetic supplied ratios", methodRevision: "B", calculated: true,
      checks: [
        { name: "Shear", action: "Shear", demand: "3", demandUnit: "kN", capacity: "12", capacityUnit: "kN",
          demandSource: "Synthetic load sheet A", capacitySource: "Synthetic shear sheet B" },
        { name: "Bending", action: "Bending", demand: "9", demandUnit: "kN m", capacity: "12", capacityUnit: "kN m",
          demandSource: "Synthetic moment sheet A", capacitySource: "Synthetic bending sheet B" },
      ],
    },
    concreteMember: {
      ...createEmptyConcreteMemberDraft(), family: "prestressed", calculated: true,
      memberId: "PC-14", loadCase: "LC-S2", stage: "Transfer", method: "Synthetic record comparison",
      reinforcementSource: source("reinforcement schedule"), serviceSource: source("service sheet"),
      detailSource: source("detail drawing"), criteriaSource: source("criteria sheet"),
      barMark: "B5", barCount: "3", barAreaMm2: "100", requiredAreaMm2: "290",
      serviceValueMm: "7", serviceLimitMm: "9", detailMark: "D4", detailValueMm: "30", detailLimitMm: "25",
      tendonMark: "T2", tendonCount: "3", initialPerTendonKn: "14", lossPerTendonKn: "1.25",
    },
  };
}
