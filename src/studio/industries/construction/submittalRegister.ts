import { z } from "zod";

export const SUBMITTAL_LABEL = "Draft submittal register — records supplied reviews, does not judge the submitted content";

const text = z.string().trim().min(1);
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Not a real calendar date.");

const OUTCOMES = ["approved", "approved-as-noted", "revise-and-resubmit", "rejected"] as const;
const FINAL = new Set<string>(["approved", "approved-as-noted"]);

const reviewSchema = z.object({
  reviewer: text,
  reviewedOn: calendarDate,
  outcome: z.enum(OUTCOMES),
}).strict();

const submissionSchema = z.object({
  // 0 is the first submission, 1 the first resubmission, and so on.
  revisionNumber: z.number().int().min(0),
  submittedOn: calendarDate,
  fileSha256: z.string().regex(/^[a-f0-9]{64}$/),
  reviews: z.array(reviewSchema),
}).strict();

const submittalSchema = z.object({
  submittalId: text,
  title: text,
  // The ordered route: each reviewer must review in this order.
  reviewRoute: z.array(text).min(1),
  // Due date for the current submission's review.
  reviewDueOn: calendarDate.optional(),
  submissions: z.array(submissionSchema).min(1),
}).strict();

export const submittalInputSchema = z.object({
  // Supplied by the caller; this function never reads the clock.
  asOf: calendarDate,
  submittals: z.array(submittalSchema).min(1),
}).strict();

export type SubmittalIssue =
  | { kind: "duplicate-submittal-id"; submittalId: string }
  | { kind: "revision-numbers-not-consecutive"; submittalId: string }
  | { kind: "resubmitted-after-final-approval"; submittalId: string; revisionNumber: number }
  | { kind: "resubmitted-without-a-failed-review"; submittalId: string; revisionNumber: number }
  | { kind: "same-file-resubmitted"; submittalId: string; revisionNumber: number }
  | { kind: "reviewer-not-on-route"; submittalId: string; revisionNumber: number; reviewer: string }
  | { kind: "review-out-of-route-order"; submittalId: string; revisionNumber: number; reviewer: string }
  | { kind: "reviewed-before-submitted"; submittalId: string; revisionNumber: number; reviewer: string }
  | { kind: "overdue"; submittalId: string; dueOn: string; daysOverdue: number };

const dayNumber = (date: string) => Math.floor(new Date(`${date}T00:00:00Z`).getTime() / 86_400_000);

/**
 * Checks a submittal register: ordered review routes, consecutive resubmission history, and the
 * rule that a resubmission follows a revise-and-resubmit or rejected outcome (never an approval).
 * The overall status is read from the latest submission: approved only when every reviewer on the
 * route has reviewed and every outcome is final. Reviewer names match as exact text.
 */
export function checkSubmittalRegister(input: unknown) {
  const parsed = submittalInputSchema.parse(input);
  const issues: SubmittalIssue[] = [];
  const ids = new Set<string>();

  const summary = parsed.submittals.flatMap((submittal) => {
    if (ids.has(submittal.submittalId)) {
      issues.push({ kind: "duplicate-submittal-id", submittalId: submittal.submittalId });
      return [];
    }
    ids.add(submittal.submittalId);
    const id = submittal.submittalId;
    const route = submittal.reviewRoute;

    if (submittal.submissions.some((entry, index) => entry.revisionNumber !== index)) {
      issues.push({ kind: "revision-numbers-not-consecutive", submittalId: id });
    }

    // Approved means every reviewer on the route has given a final outcome and no review is anything else. A count of
    // approvals equal to the route length is not enough: it could be the wrong people, or one person twice.
    const fullyApproved = (reviews: ReadonlyArray<{ reviewer: string; outcome: string }>) =>
      route.every((name) => reviews.some((review) => review.reviewer === name && FINAL.has(review.outcome))) && reviews.every((review) => FINAL.has(review.outcome));

    submittal.submissions.forEach((entry, index) => {
      const previous = index > 0 ? submittal.submissions[index - 1] : null;
      if (previous) {
        const previousFinal = fullyApproved(previous.reviews);
        if (previousFinal) issues.push({ kind: "resubmitted-after-final-approval", submittalId: id, revisionNumber: entry.revisionNumber });
        else if (!previous.reviews.some((review) => review.outcome === "revise-and-resubmit" || review.outcome === "rejected")) {
          issues.push({ kind: "resubmitted-without-a-failed-review", submittalId: id, revisionNumber: entry.revisionNumber });
        }
        if (previous.fileSha256 === entry.fileSha256) issues.push({ kind: "same-file-resubmitted", submittalId: id, revisionNumber: entry.revisionNumber });
      }
      let routePosition = -1;
      for (const review of entry.reviews) {
        const position = route.indexOf(review.reviewer);
        if (position < 0) {
          issues.push({ kind: "reviewer-not-on-route", submittalId: id, revisionNumber: entry.revisionNumber, reviewer: review.reviewer });
        } else {
          if (position <= routePosition) issues.push({ kind: "review-out-of-route-order", submittalId: id, revisionNumber: entry.revisionNumber, reviewer: review.reviewer });
          routePosition = Math.max(routePosition, position);
        }
        if (review.reviewedOn < entry.submittedOn) {
          issues.push({ kind: "reviewed-before-submitted", submittalId: id, revisionNumber: entry.revisionNumber, reviewer: review.reviewer });
        }
      }
    });

    const latest = submittal.submissions[submittal.submissions.length - 1];
    const complete = fullyApproved(latest.reviews);
    const failed = latest.reviews.some((review) => review.outcome === "revise-and-resubmit" || review.outcome === "rejected");
    const status = complete ? "approved" : failed ? "needs-resubmission" : "in-review";

    if (status === "in-review" && submittal.reviewDueOn) {
      const daysOverdue = dayNumber(parsed.asOf) - dayNumber(submittal.reviewDueOn);
      if (daysOverdue > 0) issues.push({ kind: "overdue", submittalId: id, dueOn: submittal.reviewDueOn, daysOverdue });
    }
    return [{ submittalId: id, status, submissionCount: submittal.submissions.length }];
  });

  return {
    status: "draft-unverified" as const,
    label: SUBMITTAL_LABEL,
    ruleset: "construction-submittal-register-v1" as const,
    asOf: parsed.asOf,
    submittals: summary,
    issues,
  };
}
