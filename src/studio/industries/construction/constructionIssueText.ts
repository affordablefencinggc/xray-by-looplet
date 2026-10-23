type Issue = { kind: string } & Record<string, unknown>;

const num = (value: unknown) => String(value);

/**
 * One plain sentence for each issue a construction check can raise. An issue kind this does not know is
 * still shown, by its kind and fields, so a new engine issue is never hidden.
 */
export function constructionIssueSentence(issue: Issue): string {
  switch (issue.kind) {
    case "duplicate-rfi-id":
      return `RFI ${num(issue.rfiId)} is listed more than once. Only the first entry is counted.`;
    case "unknown-drawing":
      return `RFI ${num(issue.rfiId)} is about drawing ${num(issue.drawingId)}, which is not in the list of current drawings.`;
    case "superseded-revision":
      return `RFI ${num(issue.rfiId)} was asked on drawing ${num(issue.drawingId)} revision ${num(issue.askedRevision)}, but the current revision is ${num(issue.currentRevision)}.`;
    case "answered-before-raised":
      return `RFI ${num(issue.rfiId)} is dated as answered before it was raised.`;
    case "closed-before-answered":
      return `RFI ${num(issue.rfiId)} is dated as closed before it was answered.`;
    case "overdue":
      return `RFI ${num(issue.rfiId)} was due on ${num(issue.dueOn)} and is still open, ${num(issue.daysOverdue)} ${Number(issue.daysOverdue) === 1 ? "day" : "days"} overdue.`;
    default: {
      const { kind, ...rest } = issue;
      const details = Object.entries(rest).map(([key, value]) => `${key}: ${String(value)}`).join(", ");
      return details ? `${kind} (${details})` : kind;
    }
  }
}
