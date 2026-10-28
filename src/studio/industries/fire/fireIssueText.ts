type Issue = { kind: string } & Record<string, unknown>;

const num = (value: unknown) => String(value);

/**
 * One plain sentence for each issue a fire services check can raise. An issue kind this does not know is
 * still shown, by its kind and fields, so a new engine issue is never hidden.
 */
export function fireIssueSentence(issue: Issue): string {
  switch (issue.kind) {
    case "duplicate-zone-id":
      return `Zone ${num(issue.zoneId)} is listed more than once. Only the first entry is used.`;
    case "duplicate-head-id":
      return `Head ${num(issue.headId)} is listed more than once. Only the first entry is counted.`;
    case "duplicate-hydrant-id":
      return `Hydrant ${num(issue.hydrantId)} is listed more than once. Only the first entry is counted.`;
    case "head-in-unknown-zone":
      return `Head ${num(issue.headId)} is in zone ${num(issue.zoneId)}, which is not in the list of zones. It is not counted.`;
    case "hydrant-in-unknown-zone":
      return `Hydrant ${num(issue.hydrantId)} is in zone ${num(issue.zoneId)}, which is not in the list of zones. It is not counted.`;
    case "zone-has-no-heads":
      return `Zone ${num(issue.zoneId)} has no heads, so it is not covered.`;
    case "zone-coverage-below-area":
      return `Zone ${num(issue.zoneId)}: the heads cover ${num(issue.coveredM2)} m2 but the zone is ${num(issue.areaM2)} m2.`;
    case "basis-not-stated":
      return "No standard, edition and jurisdiction is stated, so these figures are not tied to a design basis.";
    case "supply-below-demand":
      return `The available flow of ${num(issue.supplyLs)} L/s is less than the demand of ${num(issue.demandLs)} L/s.`;
    case "review-out-of-date":
      return `The review by ${num(issue.reviewer)} on ${num(issue.reviewedAt)} was of different figures or a different basis. Review again.`;
    default: {
      const { kind, ...rest } = issue;
      const details = Object.entries(rest).map(([key, value]) => `${key}: ${String(value)}`).join(", ");
      return details ? `${kind} (${details})` : kind;
    }
  }
}
