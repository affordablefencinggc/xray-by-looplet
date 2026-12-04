import { createEmptyStructuralForm } from "../../../src/studio/industries/structural/structuralForm.ts";
import { createEmptyModalStudyForm } from "../../../src/studio/industries/structural/modalStudy.ts";
import { createEmptySteelMemberCheckForm } from "../../../src/studio/industries/structural/steelMemberCheck.ts";
import { createEmptyConcreteMemberDraft } from "../../../src/studio/industries/structural/concreteMemberCheck.ts";

const source = reference => ({ reference: "Synthetic " + reference, revision: "A" });

export function studyFixture(assetType = "shear-building") {
  return {
    ...createEmptyStructuralForm(),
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
