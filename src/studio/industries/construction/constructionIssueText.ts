import { safetyVisibilitySentence } from "./safetyVisibility.ts";

type Issue = { kind: string } & Record<string, unknown>;

const num = (value: unknown) => String(value);
/** Review finding 6: why a supporting document's file does not count, in words. Absent means other bytes, as before. */
const fileWords = (state: unknown) => state === "missing" ? "is not in this device's storage"
  : state === "unchecked" ? "has not yet been read back and checked on this device" : "no longer matches the fingerprint recorded when it was added";
/** Review finding 6: why a stored photo's bytes do not count on this device, in words. */
const photoBytesWords = (bytes: unknown) => bytes === "missing" ? "is not in this device's storage"
  : bytes === "corrupt" ? "no longer matches the fingerprint recorded with it"
    : bytes === "unreadable" ? "could not be read back and checked on this device" : "has not yet been checked on this device";

/**
 * One plain sentence for each issue a construction check can raise. An issue kind this does not know is
 * still shown, by its kind and fields, so a new engine issue is never hidden.
 */
export function constructionIssueSentence(issue: Issue): string {
  const visibility = safetyVisibilitySentence(issue);
  if (visibility !== null) return visibility;
  switch (issue.kind) {
    case "duplicate-rfi-id":
      return `RFI ${num(issue.rfiId)} is listed more than once. Only the first entry is counted.`;
    case "unknown-drawing":
      if (issue.redlineId !== undefined) return `Redline ${num(issue.redlineId)} marks up drawing ${num(issue.drawingId)}, which is not in the list of drawings. It is not linked.`;
      return `RFI ${num(issue.rfiId)} is about drawing ${num(issue.drawingId)}, which is not in the list of current drawings.`;
    case "linked-revision-missing":
      return `RFI ${num(issue.rfiId)} was linked to a drawing issue that is no longer in the project's drawing register, so the drawing and revision stored when it was linked are checked instead.`;
    case "current-revision-unconfirmed":
      if (issue.redlineId !== undefined) return `Redline ${num(issue.redlineId)} marks up drawing ${num(issue.drawingId)}, which has no confirmed current issue in the project's drawing register, so it is not linked.`;
      return `RFI ${num(issue.rfiId)} is about drawing ${num(issue.drawingId)}, which has no confirmed current issue in the project's drawing register, so it cannot say whether the question is on the current revision.`;
    case "superseded-revision":
      if (issue.redlineId !== undefined) return `Redline ${num(issue.redlineId)} marks up drawing ${num(issue.drawingId)} revision ${num(issue.markedRevision)}, but the current revision is ${num(issue.currentRevision)}. It is not linked.`;
      return `RFI ${num(issue.rfiId)} was asked on drawing ${num(issue.drawingId)} revision ${num(issue.askedRevision)}, but the current revision is ${num(issue.currentRevision)}.`;
    case "answered-before-raised":
      return `RFI ${num(issue.rfiId)} is dated as answered before it was raised.`;
    case "closed-before-answered":
      return `RFI ${num(issue.rfiId)} is dated as closed before it was answered.`;
    case "overdue":
      if (issue.taskId !== undefined) return `Task ${num(issue.taskId)} was due on ${num(issue.dueDate)} and is still open, ${num(issue.daysOverdue)} ${Number(issue.daysOverdue) === 1 ? "day" : "days"} overdue.`;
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
    case "duplicate-step-id":
      return `Step ${num(issue.stepId)} is listed more than once. Only the first entry is counted.`;
    case "step-done-past-unreleased-hold":
      return `Step ${num(issue.stepId)} is recorded as done while hold point ${num(issue.holdStepId)} before it has not been released.`;
    case "release-by-unauthorised-person":
      return `Hold point ${num(issue.stepId)} was released by ${num(issue.releasedBy)}, who is not on the list of people who may release a hold. The hold stays in force.`;
    case "released-before-completed":
      return `Hold point ${num(issue.stepId)} is dated as released before it was completed. The hold stays in force.`;
    case "released-but-not-completed-hold-is-open":
      return `Hold point ${num(issue.stepId)} has a release recorded but no completion time. The hold stays in force.`;
    case "step-completed-before-previous-hold-release":
      return `Step ${num(issue.stepId)} was completed before hold point ${num(issue.holdStepId)} was released.`;
    case "duplicate-redline-id":
      return `Redline ${num(issue.redlineId)} is listed more than once. Only the first entry is counted.`;
    case "target-not-in-drawing":
      return `Redline ${num(issue.redlineId)} changes object ${num(issue.targetObjectId)}, which is not in that drawing. It is not linked.`;
    case "conflicting-redlines":
      return `Redlines ${Array.isArray(issue.redlineIds) ? issue.redlineIds.join(", ") : num(issue.redlineIds)} all change ${issue.targetLabel !== undefined ? num(issue.targetLabel) : `object ${num(issue.targetObjectId)}`}. They are reported, not merged.`;
    case "duplicate-order-id":
      return `Order ${num(issue.orderId)} is listed more than once. Only the first entry is counted.`;
    case "order-line-unit-conflict":
      return `Order ${num(issue.orderId)} lists item ${num(issue.itemCode)} in ${num(issue.firstUnit)} and again in ${num(issue.otherUnit)}. The second line is not added, because the units cannot be summed.`;
    case "duplicate-docket-number":
      return `Docket ${num(issue.docketNumber)} is listed more than once. Only the first entry is counted.`;
    case "docket-for-unknown-order":
      return `Docket ${num(issue.docketNumber)} is for order ${num(issue.orderId)}, which is not in the list of orders. It is not counted.`;
    case "delivered-before-ordered":
      return `Docket ${num(issue.docketNumber)} is dated as delivered before order ${num(issue.orderId)} was placed.`;
    case "item-not-on-order":
      return `Docket ${num(issue.docketNumber)} lists item ${num(issue.itemCode)}, which is not on the order. It is not counted.`;
    case "unit-differs-from-order":
      return `Docket ${num(issue.docketNumber)} lists item ${num(issue.itemCode)} in ${num(issue.docketUnit)} but the order has it in ${num(issue.orderUnit)}. It is not counted and not converted.`;
    case "item-listed-twice-on-docket":
      return `Docket ${num(issue.docketNumber)} lists item ${num(issue.itemCode)} more than once. Only the first line is counted.`;
    case "duplicate-entry-id":
      return `Timesheet entry ${num(issue.entryId)} is listed more than once. Only the first entry is counted.`;
    case "worker-over-24-hours-in-a-day":
      return `${num(issue.worker)} has ${num(issue.totalHours)} hours recorded on ${num(issue.workDate)}, more than the 24 hours in a day. The hours are still counted so the figure stays visible.`;
    case "same-worker-day-and-code-twice":
      return `${num(issue.worker)} has more than one entry for cost code ${num(issue.costCode)} on ${num(issue.workDate)}. Check it is not entered twice.`;
    case "output-for-unknown-cost-code":
      return `An installed quantity is given for cost code ${num(issue.costCode)}, but no timesheet entry uses that cost code.`;
    case "duplicate-output-cost-code":
      return `Cost code ${num(issue.costCode)} has more than one installed quantity. Only the first is used.`;
    case "duplicate-permit-id":
      return `Permit ${num(issue.permitId)} is listed more than once. Only the first entry is counted.`;
    case "duplicate-work-id":
      return `Work ${num(issue.workId)} is listed more than once. Only the first entry is counted.`;
    case "duplicate-observation-id":
      return `Observation ${num(issue.observationId)} is listed more than once. Only the first entry is counted.`;
    case "work-without-a-covering-permit":
      return `Work ${num(issue.workId)} needs a ${num(issue.permitType)} permit, but none of that type covers its date.`;
    case "work-relies-on-permit-with-unacknowledged-conditions":
      return `Work ${num(issue.workId)} needs a ${num(issue.permitType)} permit. ${Array.isArray(issue.permitIds) ? issue.permitIds.join(", ") : num(issue.permitIds)} covers its date, but not every condition on it has been acknowledged, so the work cannot rely on it yet.`;
    case "permit-condition-not-acknowledged":
      return `Permit ${num(issue.permitId)}: the condition "${num(issue.condition)}" has not been acknowledged.`;
    case "acknowledgement-for-unknown-condition":
      return `Permit ${num(issue.permitId)}: "${num(issue.condition)}" is acknowledged but is not one of the permit's conditions.`;
    case "observation-closed-before-raised":
      return `Observation ${num(issue.observationId)} is dated as closed before it was raised.`;
    case "open-observation-overdue":
      return `Observation ${num(issue.observationId)} (${num(issue.severity)} severity) had its corrective action due on ${num(issue.dueOn)} and is still open, ${num(issue.daysOverdue)} ${Number(issue.daysOverdue) === 1 ? "day" : "days"} overdue.`;
    case "open-high-severity-observation":
      return `Observation ${num(issue.observationId)} is high severity and still open.`;
    case "duplicate-item-code":
      return `Contract item ${num(issue.itemCode)} is listed more than once. Only the first entry is used.`;
    case "claims-not-in-order":
      return `Claim ${num(issue.claimNumber)} is not in its place: claims should be entered as 1, 2, 3 in order.`;
    case "period-not-after-previous":
      return `Claim ${num(issue.claimNumber)} ends on or before the previous claim's period end.`;
    case "line-for-unknown-item":
      return `Claim ${num(issue.claimNumber)} has a line for item ${num(issue.itemCode)}, which is not in the contract items. It is not counted.`;
    case "item-listed-twice-in-claim":
      return `Claim ${num(issue.claimNumber)} lists item ${num(issue.itemCode)} more than once. Only the first line is counted.`;
    case "claimed-less-than-before":
      return `Claim ${num(issue.claimNumber)} states less complete for item ${num(issue.itemCode)} than the claim before it. The fall is shown as a negative amount.`;
    case "claimed-more-than-contract":
      return `Claim ${num(issue.claimNumber)} states more complete for item ${num(issue.itemCode)} than the contract quantity. It is shown, not capped.`;
    case "redline-revision-missing":
      return `Redline ${num(issue.redlineId)} was linked to a drawing issue that is no longer in the project's drawing register, so it is not linked.`;
    case "redline-object-missing":
      return `Redline ${num(issue.redlineId)} changes an object that is no longer recorded on that drawing issue, so it is not linked.`;
    case "redline-mark-missing":
      return `Redline ${num(issue.redlineId)} takes its position from a mark that is no longer on that drawing issue, so it is not linked.`;
    case "offline-not-on-device":
      return `${issue.itemKind === "drawing" ? "Drawing" : "Document"} ${num(issue.itemId)}${issue.itemKind === "drawing" ? ` revision ${num(issue.revision)}` : ""} is not held on this device, so it will not open without a connection.`;
    case "field-conflict-awaiting":
      return `${num(issue.sectionLabel)} was changed differently on this device and in the field copy from ${num(issue.from)}; both versions are kept until you choose one.`;
    case "offline-device-not-checked":
      return "This device has not been checked yet: use Check what this device holds.";
    case "offline-drawing-unconfirmed":
      return `Drawing ${num(issue.itemId)} has no confirmed current issue in the project's drawing register, so which issue the crew needs offline is not known.`;
    case "permit-document-not-confirmed":
      return `Permit ${num(issue.permitId)} rests on ${num(issue.title)}, which is not confirmed as current in the project's supporting documents, so it covers no work.`;
    case "permit-document-file-changed":
      return `Permit ${num(issue.permitId)} rests on ${num(issue.title)}, whose file ${fileWords(issue.fileState)}, so it covers no work.`;
    case "permit-document-missing":
      return `Permit ${num(issue.permitId)} rests on a document that is no longer in the project's supporting documents, so it covers no work.`;
    case "observation-photo-unverified":
      return `Observation ${num(issue.observationId)}'s closing photo ${photoBytesWords(issue.bytes)}, so the observation is not closed.`;
    case "observation-photo-missing":
      return `Observation ${num(issue.observationId)}'s closing photo is no longer in the project, so the observation is not closed.`;
    case "release-record-not-confirmed":
      return `Hold point ${num(issue.stepId)}'s release rests on ${num(issue.title)}, which is not confirmed as current in the project's supporting documents, so the release is not counted.`;
    case "release-record-file-changed":
      return `Hold point ${num(issue.stepId)}'s release rests on ${num(issue.title)}, whose file ${fileWords(issue.fileState)}, so the release is not counted.`;
    case "release-record-missing":
      return `Hold point ${num(issue.stepId)}'s release rests on an inspection record that is no longer in the project's supporting documents, so the release is not counted.`;
    case "submission-file-missing":
      return `Submittal ${num(issue.submittalId)} revision ${num(issue.revisionNumber)} was linked to a file that is no longer in the project's supporting documents, so the fingerprint stored when it was linked is used instead.`;
    case "submission-file-changed":
      return issue.fileState === "missing" || issue.fileState === "unchecked"
        ? `Submittal ${num(issue.submittalId)} revision ${num(issue.revisionNumber)}'s file ${num(issue.title)} ${fileWords(issue.fileState)}.`
        : `Submittal ${num(issue.submittalId)} revision ${num(issue.revisionNumber)}'s file ${num(issue.title)} no longer matches the fingerprint recorded when it was added to the project.`;
    case "punch-revision-missing":
      return `Task ${num(issue.taskId)} was located on a drawing issue that is no longer in the project's drawing register.`;
    case "punch-mark-missing":
      return `Task ${num(issue.taskId)} was located by a mark that is no longer on that drawing issue, so its plan point is not known.`;
    case "punch-location-superseded":
      return `Task ${num(issue.taskId)} is located on drawing ${num(issue.drawingLabel)} revision ${num(issue.revisionLabel)}, which is not the current issue in the project's drawing register.`;
    case "evidence-photo-missing":
      return `Task ${num(issue.taskId)}'s evidence photo ${num(issue.name)} is no longer in the project, so it is not counted as evidence.`;
    case "evidence-photo-unverified":
      return `Task ${num(issue.taskId)}'s evidence photo ${num(issue.name)} ${photoBytesWords(issue.bytes)}, so it is not counted as evidence.`;
    case "closed-task-without-counted-evidence":
      return `Task ${num(issue.taskId)} is marked closed, but none of its evidence counts, so it is counted as open.`;
    case "attachment-photo-missing":
      return `Report ${num(issue.reportId)}'s attachment ${num(issue.name)} is no longer in the project, so it is not counted as an attachment.`;
    case "attachment-photo-unverified":
      return `Report ${num(issue.reportId)}'s attachment ${num(issue.name)} ${photoBytesWords(issue.bytes)}, so it is not counted as an attachment.`;
    case "no-calculation-package":
      return `Temporary works item ${num(issue.itemId)} has no calculation package linked from the project's supporting documents.`;
    case "calculation-package-not-reviewed":
      return `Temporary works item ${num(issue.itemId)} relies on ${num(issue.title)}, which is not yet confirmed as current in the project's supporting documents.`;
    case "calculation-package-superseded":
      return `Temporary works item ${num(issue.itemId)} relies on ${num(issue.title)}, which is marked as older evidence in the project's supporting documents.`;
    case "calculation-package-file-changed":
      return issue.fileState === "missing" || issue.fileState === "unchecked"
        ? `Temporary works item ${num(issue.itemId)} relies on ${num(issue.title)}, whose file ${fileWords(issue.fileState)}.`
        : `Temporary works item ${num(issue.itemId)} relies on ${num(issue.title)}, but the file in the project no longer matches the fingerprint recorded when it was registered.`;
    case "calculation-package-missing":
      return `Temporary works item ${num(issue.itemId)} was linked to a calculation package that is no longer in the project's supporting documents.`;
    case "rejection-without-reason":
      return `Docket ${num(issue.docketNumber)} rejects ${num(issue.rejectedQty)} of ${num(issue.itemCode)} with no reason recorded.`;
    case "returned-more-than-accepted":
      return `Order ${num(issue.orderId)} has ${num(issue.returnedQty)} ${num(issue.unit)} of ${num(issue.itemCode)} returned, more than the ${num(issue.acceptedQty)} ${num(issue.unit)} accepted. The figure is shown, not capped.`;
    case "returned-before-delivered":
      return `Return ${num(issue.returnNumber)} is dated before any delivery on order ${num(issue.orderId)}.`;
    case "credited-more-than-invoiced":
      return `Order ${num(issue.orderId)} has ${num(issue.creditedQty)} ${num(issue.unit)} of ${num(issue.itemCode)} credited, more than the ${num(issue.invoicedQty)} ${num(issue.unit)} invoiced.`;
    case "invoiced-more-than-kept":
      return `Order ${num(issue.orderId)} is invoiced for ${num(issue.invoicedQty)} ${num(issue.unit)} of ${num(issue.itemCode)}, more than the ${num(issue.keptQty)} ${num(issue.unit)} kept after rejections and returns.`;
    case "duplicate-return-number":
      return `Return ${num(issue.returnNumber)} is listed more than once. Only the first is counted.`;
    case "return-for-unknown-order":
      return `Return ${num(issue.returnNumber)} is for order ${num(issue.orderId)}, which is not in the list of orders. It is not counted.`;
    case "return-item-not-on-order":
      return `Return ${num(issue.returnNumber)} lists ${num(issue.itemCode)}, which is not on its order. It is not counted.`;
    case "return-unit-differs-from-order":
      return `Return ${num(issue.returnNumber)} gives ${num(issue.itemCode)} in ${num(issue.returnUnit)} but the order is in ${num(issue.orderUnit)}. It is not counted and nothing is converted.`;
    case "duplicate-invoice-number":
      return `Invoice ${num(issue.invoiceNumber)} is listed more than once. Only the first is counted.`;
    case "invoice-for-unknown-order":
      return `Invoice ${num(issue.invoiceNumber)} is for order ${num(issue.orderId)}, which is not in the list of orders. It is not counted.`;
    case "invoice-item-not-on-order":
      return `Invoice ${num(issue.invoiceNumber)} lists ${num(issue.itemCode)}, which is not on its order. It is not counted.`;
    case "invoice-unit-differs-from-order":
      return `Invoice ${num(issue.invoiceNumber)} gives ${num(issue.itemCode)} in ${num(issue.invoiceUnit)} but the order is in ${num(issue.orderUnit)}. It is not counted and nothing is converted.`;
    case "approved-before-worked":
      return `Timesheet entry ${num(issue.entryId)} is dated as approved on ${num(issue.approvedOn)}, before the work on ${num(issue.workDate)}. Its hours are not counted as approved.`;
    case "self-approved":
      return `Timesheet entry ${num(issue.entryId)} is approved by ${num(issue.worker)}, the worker it is for. Its hours are not counted as approved.`;
    case "approval-incomplete":
      return `Timesheet entry ${num(issue.entryId)} has only part of an approval: enter both who approved it and the date. Its hours are not counted as approved.`;
    case "output-takeoff-item-missing":
      return `Cost code ${num(issue.costCode)} was linked to a takeoff item that is no longer in the project, so its installed quantity is unknown.`;
    case "output-unit-differs-from-takeoff":
      return `Cost code ${num(issue.costCode)} is in ${num(issue.unit)} but takeoff item ${num(issue.takeoffName)} measures in ${num(issue.takeoffUnit)}, so its installed quantity is not used and nothing is converted.`;
    case "output-measured-evidence-unavailable":
      return `Cost code ${num(issue.costCode)} cannot read its installed quantity from the project's takeoff: ${num(issue.reason)}`;
    case "output-nothing-measured":
      return `Takeoff item ${num(issue.takeoffName)} measures nothing yet, so the installed quantity for cost code ${num(issue.costCode)} is unknown.`;
    case "output-measurements-not-counted":
      return `Takeoff item ${num(issue.takeoffName)} has ${num(issue.count)} ${Number(issue.count) === 1 ? "measurement that is" : "measurements that are"} not counted yet, so the installed quantity for cost code ${num(issue.costCode)} leaves ${Number(issue.count) === 1 ? "it" : "them"} out.`;
    case "claimed-more-than-measured":
      return `Claim ${num(issue.claimNumber)} claims ${num(issue.claimedQty)} ${num(issue.unit)} of item ${num(issue.itemCode)} to date, more than the ${num(issue.measuredQty)} ${num(issue.unit)} measured for takeoff item ${num(issue.takeoffName)} in the project's takeoff.`;
    case "takeoff-item-missing":
      return `Contract item ${num(issue.itemCode)} was linked to a takeoff item that is no longer in the project, so its claims are not checked against a measurement.`;
    case "unit-differs-from-takeoff":
      return `Contract item ${num(issue.itemCode)} is in ${num(issue.unit)} but takeoff item ${num(issue.takeoffName)} measures in ${num(issue.takeoffUnit)}, so they are not compared and nothing is converted.`;
    case "measured-evidence-unavailable":
      return `Contract item ${num(issue.itemCode)} cannot be checked against the project's takeoff: ${num(issue.reason)}`;
    case "measurements-not-counted":
      return `Takeoff item ${num(issue.takeoffName)} has ${num(issue.count)} ${Number(issue.count) === 1 ? "measurement that is" : "measurements that are"} not counted yet, so the measured figure for contract item ${num(issue.itemCode)} leaves ${Number(issue.count) === 1 ? "it" : "them"} out.`;
    case "item-not-restated":
      return `Claim ${num(issue.claimNumber)} does not restate item ${num(issue.itemCode)}. It is carried at the previous claim's figure, not treated as zero.`;
    case "duplicate-item-id":
      return `Temporary works item ${num(issue.itemId)} is listed more than once. Only the first entry is counted.`;
    case "not-approved-before-use":
      return `Temporary works item ${num(issue.itemId)} has no approval recorded.`;
    case "approved-after-first-use":
      return `Temporary works item ${num(issue.itemId)} was approved on ${num(issue.approvedOn)}, after it was first relied on (${num(issue.inUseFrom)}).`;
    case "approval-missing-approver-or-date":
      return `Temporary works item ${num(issue.itemId)} has an approval with the approver or the date missing.`;
    case "not-independently-checked":
      return `Temporary works item ${num(issue.itemId)} has no checker, or the checker is the same person as the designer.`;
    case "duplicate-crane-id":
      return `Crane ${num(issue.craneId)} is listed more than once. Only the first entry is used.`;
    case "duplicate-chart-radius":
      return `Crane ${num(issue.craneId)}'s load chart lists radius ${num(issue.radiusM)} m more than once.`;
    case "duplicate-lift-id":
      return `Lift ${num(issue.liftId)} is listed more than once. Only the first entry is counted.`;
    case "lift-for-unknown-crane":
      return `Lift ${num(issue.liftId)} uses crane ${num(issue.craneId)}, which is not in the list of cranes. It has no capacity to compare against.`;
    case "radius-beyond-chart":
      return `Lift ${num(issue.liftId)} is at ${num(issue.radiusM)} m, beyond the last radius on the crane's load chart. No capacity is assumed.`;
    case "lift-over-capacity":
      return `Lift ${num(issue.liftId)} has a hook load of ${num(issue.hookLoadKg)} kg, over the ${num(issue.capacityKg)} kg the chart gives.`;
    case "duplicate-required-item":
      return `Required item ${num(issue.itemId)} is listed more than once. Only the first entry is used.`;
    case "duplicate-bundled-item":
      return `Bundled item ${num(issue.itemId)} is listed more than once. Only the first entry is used.`;
    case "missing-from-package":
      return `${num(issue.itemId)} is required offline but is not in the package.`;
    case "wrong-revision":
      return `${num(issue.itemId)} is in the package at revision ${num(issue.bundledRevision)}, but revision ${num(issue.requiredRevision)} is required.`;
    case "hash-mismatch":
      return `${num(issue.itemId)} in the package does not match the fingerprint recorded when the package was assembled, so the file has changed since.`;
    case "no-expected-hash":
      return `${num(issue.itemId)} has no fingerprint recorded from when the package was assembled, so the bundled copy cannot be checked.`;
    case "conflicting-expected-hashes":
      return `${num(issue.itemId)} has two different fingerprints recorded for assembly, so the bundled copy cannot be checked against either.`;
    case "not-required":
      return `${num(issue.itemId)} is in the package but is not on the required list.`;
    case "duplicate-server-record":
      return `Server record ${num(issue.recordId)} is listed more than once. Only the first entry is used.`;
    case "push-for-unknown-record":
      return `${num(issue.device)} pushed record ${num(issue.recordId)}, which is not on the server. It is rejected.`;
    case "device-pushed-record-twice":
      return `${num(issue.device)} pushed record ${num(issue.recordId)} more than once. Only the first push is checked.`;
    case "base-version-ahead-of-server":
      return `${num(issue.device)} edited record ${num(issue.recordId)} from version ${num(issue.baseVersion)}, but the server is only at version ${num(issue.serverVersion)}. It is rejected.`;
    case "stale-base-same-content":
      return `${num(issue.device)} pushed record ${num(issue.recordId)} from an old version, but its content already matches the server. Nothing is lost.`;
    case "conflict-stale-base-different-content":
      return `${num(issue.device)} edited record ${num(issue.recordId)} from version ${num(issue.baseVersion)}, but the server has moved on to version ${num(issue.serverVersion)} with different content. Both versions are kept for a person to resolve.`;
    case "devices-disagree":
      return `${Array.isArray(issue.devices) ? issue.devices.join(" and ") : num(issue.devices)} each changed record ${num(issue.recordId)} from the current version, with different content. Neither is applied; a person must choose.`;
    case "duplicate-report-id":
      return `Report ${num(issue.reportId)} is listed more than once.`;
    case "duplicate-site-date":
      return `Site ${num(issue.siteId)} has more than one report for ${num(issue.reportDate)} (${Array.isArray(issue.reportIds) ? issue.reportIds.join(", ") : num(issue.reportIds)}).`;
    case "duplicate-attachment-id":
      return `Report ${num(issue.reportId)} lists attachment ${num(issue.attachmentId)} more than once.`;
    case "attachment-captured-outside-report-date":
      return `Report ${num(issue.reportId)}: attachment ${num(issue.attachmentId)} was captured at ${num(issue.capturedAt)}, which is not on the report's date.`;
    case "report-without-content":
      return `Report ${num(issue.reportId)} has no labour, plant or work records.`;
    case "duplicate-task-id":
      return `Task ${num(issue.taskId)} is listed more than once. Only the first entry is counted.`;
    case "unassigned-open-task":
      return `Task ${num(issue.taskId)} is still open and has no one assigned.`;
    default: {
      const { kind, ...rest } = issue;
      const details = Object.entries(rest).map(([key, value]) => `${key}: ${String(value)}`).join(", ");
      return details ? `${kind} (${details})` : kind;
    }
  }
}
