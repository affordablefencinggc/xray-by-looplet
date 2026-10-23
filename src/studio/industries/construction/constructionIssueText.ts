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
      if (issue.submittalId !== undefined) return `Submittal ${num(issue.submittalId)} had its review due on ${num(issue.dueOn)} and is still in review, ${num(issue.daysOverdue)} ${Number(issue.daysOverdue) === 1 ? "day" : "days"} overdue.`;
      return `RFI ${num(issue.rfiId)} was due on ${num(issue.dueOn)} and is still open, ${num(issue.daysOverdue)} ${Number(issue.daysOverdue) === 1 ? "day" : "days"} overdue.`;
    case "duplicate-submittal-id":
      return `Submittal ${num(issue.submittalId)} is listed more than once. Only the first entry is counted.`;
    case "revision-numbers-not-consecutive":
      return `Submittal ${num(issue.submittalId)}: the submissions are not numbered 0, 1, 2 in the order entered.`;
    case "resubmitted-after-final-approval":
      return `Submittal ${num(issue.submittalId)} was resubmitted as revision ${num(issue.revisionNumber)} after every reviewer had finally approved the earlier one.`;
    case "resubmitted-without-a-failed-review":
      return `Submittal ${num(issue.submittalId)} revision ${num(issue.revisionNumber)} followed a submission that was not marked revise-and-resubmit or rejected.`;
    case "same-file-resubmitted":
      return `Submittal ${num(issue.submittalId)} revision ${num(issue.revisionNumber)} has the same file fingerprint as the one before it, so the file did not change.`;
    case "reviewer-not-on-route":
      return `Submittal ${num(issue.submittalId)} revision ${num(issue.revisionNumber)} was reviewed by ${num(issue.reviewer)}, who is not on the review route.`;
    case "review-out-of-route-order":
      return `Submittal ${num(issue.submittalId)} revision ${num(issue.revisionNumber)}: ${num(issue.reviewer)} reviewed out of the route order.`;
    case "reviewed-before-submitted":
      return `Submittal ${num(issue.submittalId)} revision ${num(issue.revisionNumber)} is dated as reviewed by ${num(issue.reviewer)} before it was submitted.`;
    default: {
      const { kind, ...rest } = issue;
      const details = Object.entries(rest).map(([key, value]) => `${key}: ${String(value)}`).join(", ");
      return details ? `${kind} (${details})` : kind;
    }
  }
}
