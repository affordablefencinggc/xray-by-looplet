import { addSectionRevision, applySectionRevision, createEmptySectionRevisionLibrary } from "../../../src/studio/industries/structural/sectionRevisionLibrary.ts";

export function sectionRevisionFixture(projectId) {
  const draft = { source: "Synthetic section catalogue", designation: "D-17", revision: "A", location: "Table 4 row 2", originalValue: "10.000", unit: "lb/ft" };
  const record = addSectionRevision({ ...createEmptySectionRevisionLibrary(), draft, targetSectionId: "SEC-A" }, projectId);
  const { library, sections } = applySectionRevision(record, [{ sectionId: "SEC-A", description: "Synthetic section A" }], projectId);
  return { sectionRevisionLibrary: library, sections,
    members: [{ memberId: "M-A", sectionId: "SEC-A", length: { value: "2", sourceReference: "Synthetic schedule" } }] };
}
