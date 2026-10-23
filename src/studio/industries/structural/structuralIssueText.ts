type Issue = { kind: string } & Record<string, unknown>;

const num = (value: unknown) => String(value);

/**
 * One plain sentence for each issue a structural check can raise. An issue kind this does not know is
 * still shown, by its kind and fields, so a new engine issue is never hidden.
 */
export function structuralIssueSentence(issue: Issue): string {
  switch (issue.kind) {
    case "duplicate-section-id":
      return `Section ${num(issue.sectionId)} is listed more than once. Only the first entry is used.`;
    case "duplicate-member-id":
      return `Member ${num(issue.memberId)} is listed more than once. Only the first entry is counted.`;
    case "member-uses-unknown-section":
      return `Member ${num(issue.memberId)} uses section ${num(issue.sectionId)}, which is not in the list of sections.`;
    case "duplicate-library-diameter":
      return `Bar size ${num(issue.diameterMm)} mm is listed more than once. Only the first entry is used.`;
    case "duplicate-bar-mark":
      return `Bar mark ${num(issue.mark)} is listed more than once. Only the first entry is counted.`;
    case "diameter-not-in-library":
      return `Bar ${num(issue.mark)} is ${num(issue.diameterMm)} mm, which has no mass per metre in the bar sizes list. Its length is totalled and its mass is Unknown.`;
    case "duplicate-case-id":
      return `Load case ${num(issue.caseId)} is listed more than once. Only the first entry is used.`;
    case "duplicate-combination-id":
      return `Combination ${num(issue.combinationId)} is listed more than once. Only the first entry is used.`;
    case "combination-names-unknown-case":
      return `Combination ${num(issue.combinationId)} names load case ${num(issue.caseId)}, which is not in the list of load cases. Its total is Unknown.`;
    case "case-listed-twice-in-combination":
      return `Combination ${num(issue.combinationId)} lists load case ${num(issue.caseId)} more than once. Its total is Unknown.`;
    case "combination-mixes-units":
      return `Combination ${num(issue.combinationId)} mixes units (${Array.isArray(issue.units) ? issue.units.join(", ") : num(issue.units)}). Its total is Unknown.`;
    case "case-used-by-no-combination":
      return `Load case ${num(issue.caseId)} is not used by any combination.`;
    default: {
      const { kind, ...rest } = issue;
      const details = Object.entries(rest).map(([key, value]) => `${key}: ${String(value)}`).join(", ");
      return details ? `${kind} (${details})` : kind;
    }
  }
}
