import { createEmptyStructuralForm, type StructuralForm } from "../../../src/studio/industries/structural/structuralForm.ts";
import { bindLoadContributions, type LoadContributionForm } from "../../../src/studio/industries/structural/loadContributions.ts";

export function loadContributionFixture(projectId = "synthetic-load-project") {
  const structuralForm: StructuralForm = {
    ...createEmptyStructuralForm(),
    sections: [{ sectionId: "S40", description: "Synthetic section", massKgPerM: { value: "40", sourceReference: "Synthetic section table" } }],
    members: [{ memberId: "M-25", sectionId: "S40", length: { value: "2.5", sourceReference: "Synthetic member schedule" } }],
    loadCases: [
      { caseId: "DL", description: "Synthetic downward load", unit: "kN", magnitude: "3", massKg: "", gravityMPerS2: "", sourceReference: "Synthetic DL schedule" },
      { caseId: "W", description: "Synthetic opposing load", unit: "kN", magnitude: "-1", massKg: "", gravityMPerS2: "", sourceReference: "Synthetic W schedule" },
    ],
    combinations: [{ combinationId: "C-TRACE", description: "Synthetic factor schedule" }],
    combinationFactors: [
      { combinationId: "C-TRACE", caseId: "DL", factor: { value: "1.2", sourceReference: "Synthetic DL factors" } },
      { combinationId: "C-TRACE", caseId: "W", factor: { value: "0.8", sourceReference: "Synthetic W factors" } },
    ],
  };
  const draft: LoadContributionForm = {
    combinationId: "C-TRACE", binding: null,
    revisions: [
      { combinationId: "C-TRACE", caseId: "DL", caseRevision: "D2", factorRevision: "F3" },
      { combinationId: "C-TRACE", caseId: "W", caseRevision: "W2", factorRevision: "F4" },
    ],
    entries: [
      { kind: "Applied force", itemId: "Floor line", caseId: "DL", source: "Synthetic load inventory", revision: "L1", value: "2000", unit: "N" },
      { kind: "Member mass", itemId: "Beam self weight", caseId: "DL", source: "Synthetic model assignment", revision: "M3", memberId: "M-25",
        lengthRevision: "L5", sectionRevision: "S4", gravity: "10", gravitySource: "Synthetic project gravity", gravityRevision: "G2", direction: "Positive" },
      { kind: "Applied force", itemId: "Opposing force", caseId: "W", source: "Synthetic opposing schedule", revision: "W6", value: "-1000", unit: "N" },
    ],
  };
  return { structuralForm, value: bindLoadContributions(draft, structuralForm, projectId) };
}
