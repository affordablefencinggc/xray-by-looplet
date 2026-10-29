import "./constructionDrafts.css";
import { constructionIssueSentence } from "./constructionIssueText.ts";
import type { ConstructionFormResult } from "./constructionForm.ts";
import { fieldExchangeSentence } from "./fieldCopies.ts";

type Issue = { kind: string } & Record<string, unknown>;

/** Whole minor units (cents) as an amount with two decimals, with no currency symbol. Negative amounts keep their sign. */
const money = (minor: number) => `${minor < 0 ? "-" : ""}${Math.floor(Math.abs(minor) / 100)}.${String(Math.abs(minor) % 100).padStart(2, "0")}`;

function issueList(issues: readonly Issue[]) {
  if (issues.length === 0) return <p className="industry-note">No issues reported by this check.</p>;
  return <ul>{issues.map((issue, index) => <li key={index}>{constructionIssueSentence(issue)}</li>)}</ul>;
}

const syncOutcomeText: Record<string, string> = {
  "fast-forward": "Applies cleanly",
  "disagrees-with-another-device": "Disagrees with another device: not applied",
  "conflict": "Conflict: edited from an old version",
  "stale-nothing-lost": "Stale, nothing lost",
  "rejected-unknown-record": "Rejected: record not on the server",
  "rejected-base-ahead-of-server": "Rejected: based on a version the server does not have",
};

/** The draft result. Every figure is a count or comparison over the user's own entries; nothing is judged. */
export function ConstructionDraftResult({ result }: { result: ConstructionFormResult }) {
  return <section className="industry-result construction-result" aria-live="polite" aria-label="Construction draft result" data-construction-result="true">
    <p><strong>Draft construction records</strong></p>
    <p className="industry-note">These checks compare the dates and revisions you typed. They do not decide whether a question was answered correctly or whether work may proceed.</p>

    {result.rfiRegister && <div data-construction-section="rfi-register">
      <h3>RFI register</h3>
      <p>As of {result.rfiRegister.asOf}: {result.rfiRegister.counts.open} open, {result.rfiRegister.counts.answered} answered, {result.rfiRegister.counts.closed} closed.</p>
      {result.rfiRegister.links.length > 0 && <ul data-rfi-links="true">{result.rfiRegister.links.map((link) => <li key={link.rfiId} data-rfi-link={link.rfiId} data-rfi-link-status={link.revisionStatus}>RFI {link.rfiId}: drawing {link.drawingLabel} revision {link.revisionLabel}{link.fileName ? ` (${link.fileName})` : ""}, {link.revisionStatus === "current" ? "the current issue" : link.revisionStatus === "superseded" ? "superseded in the project's drawing register" : "not confirmed in the project's drawing register"}.</li>)}</ul>}
      {issueList(result.rfiRegister.issues)}
      <p className="industry-note">A linked RFI takes its drawing, revision and the current issue from the project's drawing register; a typed one is matched exactly as typed. The date used for overdue is the as-of date you entered, not today's date.</p>
    </div>}

    {result.submittalRegister && <div data-construction-section="submittal-register">
      <h3>Submittal register</h3>
      <div className="industry-table-wrap" tabIndex={0} role="region" aria-label="Scrollable table"><table>
        <caption>Where each submittal stands as of {result.submittalRegister.asOf}</caption>
        <thead><tr><th>Submittal</th><th>Submissions</th><th>Status</th></tr></thead>
        <tbody>{result.submittalRegister.submittals.map((row) => <tr key={row.submittalId}>
          <td>{row.submittalId}</td><td>{row.submissionCount}</td>
          <td>{row.status === "approved" ? "Approved by every reviewer" : row.status === "needs-resubmission" ? "Needs resubmission" : "In review"}</td>
        </tr>)}</tbody>
      </table></div>
      {result.submittalRegister.files.length > 0 && <ul data-submission-files="true">{result.submittalRegister.files.map((file) => <li key={`${file.submittalId}-${file.revisionNumber}`} data-submission-file-row={`${file.submittalId}/${file.revisionNumber}`}>Submittal {file.submittalId} revision {file.revisionNumber}: {file.title}{file.fileName ? ` (${file.fileName})` : ""}, fingerprint {file.sha256.slice(0, 12)}..., from the project's supporting documents.</li>)}</ul>}
      {issueList(result.submittalRegister.issues)}
      <p className="industry-note">A submission linked to a project file is compared by that file's own fingerprint, so an unchanged file resubmitted is found from the files themselves. Status is read from the latest submission only. Reviewer names are matched exactly as typed. The date used for overdue is the as-of date you entered.</p>
    </div>}

    {result.inspectionTestPlan && <div data-construction-section="inspection-test-plan">
      <h3>Inspection test plan {result.inspectionTestPlan.planId}</h3>
      <p>{result.inspectionTestPlan.stepCount} steps, {result.inspectionTestPlan.holdCount} hold {result.inspectionTestPlan.holdCount === 1 ? "point" : "points"}. {result.inspectionTestPlan.blockedAtHold === null ? "No hold point is blocking later work." : `Work after hold point ${result.inspectionTestPlan.blockedAtHold} is blocked until it is completed and released.`}</p>
      {result.inspectionTestPlan.releaseRecords.length > 0 && <ul data-release-records="true">{result.inspectionTestPlan.releaseRecords.map((entry) => <li key={entry.stepId} data-release-record={entry.stepId} data-release-record-status={entry.status}>Hold point {entry.stepId}: release record {entry.title ?? "no longer in the project"}{entry.fileName ? ` (${entry.fileName})` : ""}{entry.sha256 ? `, fingerprint ${entry.sha256.slice(0, 12)}...` : ""}: {entry.status === "confirmed" ? "confirmed current and unchanged, so the release counts" : "the release does not count"}.</li>)}</ul>}
      {issueList(result.inspectionTestPlan.issues)}
      <p className="industry-note">A release resting on a project record counts only while that record is confirmed current and unchanged; a typed release is a record you typed, not a verified inspection, and nothing proves who released it (no sign-in). Names are matched exactly as typed and times are compared as moments, whatever time zone each is written in.</p>
    </div>}

    {result.asBuiltMarkup && <div data-construction-section="as-built-markup">
      <h3>As-built redlines</h3>
      <p>{result.asBuiltMarkup.redlineCount} redlines, {result.asBuiltMarkup.linkedRedlineCount} linked to a current drawing and object.</p>
      {result.asBuiltMarkup.links.length > 0 && <ul data-redline-links="true">{result.asBuiltMarkup.links.map((link) => {
        const at = (point: { x: number; y: number } | null) => point === null ? "" : `(${Number(point.x.toFixed(1))}, ${Number(point.y.toFixed(1))})`;
        const what = link.change === "add" ? `adds an object at ${at(link.to)}` : link.change === "remove" ? `removes ${link.target?.label ?? "an object no longer on the issue"}` : `moves ${link.target?.label ?? "an object no longer on the issue"} from ${at(link.from)} to ${at(link.to)}`;
        return <li key={link.redlineId} data-redline-link={link.redlineId}>Redline {link.redlineId} on drawing {link.drawingLabel} revision {link.revisionLabel}{link.fileName ? ` (${link.fileName})` : ""}, {link.revisionStatus === "current" ? "the current issue" : link.revisionStatus === "superseded" ? "superseded in the register" : "not confirmed in the register"}: {what}{link.markup ? `, as marked by ${link.markup.label}` : ""}.</li>;
      })}</ul>}
      {issueList(result.asBuiltMarkup.issues)}
      <p className="industry-note">A redline is a proposed change, not an approved drawing change, and never edits the drawing. A linked redline takes its drawing, revision, object and positions from the project (positions in the drawing's own page units); a typed one is matched exactly as typed.</p>
    </div>}

    {result.deliveryReceiving && <div data-construction-section="delivery-receiving">
      <h3>Delivery receiving</h3>
      {result.deliveryReceiving.orders.map((order) => <div key={order.orderId}>
        <div className="industry-table-wrap" tabIndex={0} role="region" aria-label={`Order ${order.orderId} receiving table`}><table>
          <caption>Order {order.orderId}: what was ordered, delivered, rejected, returned and kept</caption>
          <thead><tr><th>Item</th><th>Unit</th><th>Ordered</th><th>Delivered</th><th>Rejected</th><th>Accepted</th><th>Returned</th><th>Kept</th><th>Position</th></tr></thead>
          <tbody>{order.lines.map((line) => <tr key={line.itemCode} data-delivery-item={`${order.orderId}/${line.itemCode}`}>
            <td>{line.itemCode}</td><td>{line.unit}</td><td>{line.orderedQty}</td><td>{line.deliveredQty}</td><td>{line.rejectedQty}</td><td>{line.acceptedQty}</td><td>{line.returnedQty}</td><td>{line.keptQty}</td>
            {/* Short carries the outstanding quantity; over carries how much more was kept than ordered. */}
            <td>{line.position === "complete" ? "Complete" : line.position === "short" ? `Short by ${line.outstandingQty}` : `Over by ${(Math.round(line.keptQty * 1000) - Math.round(line.orderedQty * 1000)) / 1000}`}</td>
          </tr>)}</tbody>
        </table></div>
        <div className="industry-table-wrap" tabIndex={0} role="region" aria-label={`Order ${order.orderId} invoicing table`}><table>
          <caption>Order {order.orderId}: what was kept against what was invoiced (invoices minus credit notes)</caption>
          <thead><tr><th>Item</th><th>Unit</th><th>Kept</th><th>Invoiced</th><th>Invoice</th></tr></thead>
          <tbody>{order.lines.map((line) => <tr key={line.itemCode} data-delivery-invoice={`${order.orderId}/${line.itemCode}`}>
            <td>{line.itemCode}</td><td>{line.unit}</td><td>{line.keptQty}</td><td>{line.invoicedQty}</td>
            <td>{line.invoicePosition === "matched" ? "Matches kept" : line.invoicePosition === "over-invoiced" ? `Over by ${line.overInvoicedQty}` : `${line.uninvoicedQty} not invoiced yet`}</td>
          </tr>)}</tbody>
        </table></div>
      </div>)}
      {result.deliveryReceiving.rejections.length > 0 && <ul data-delivery-rejections="true">{result.deliveryReceiving.rejections.map((rejection, index) => <li key={index}>Docket {rejection.docketNumber} ({rejection.deliveredOn}, received by {rejection.receivedBy}): {rejection.rejectedQty} {rejection.unit} of {rejection.itemCode} rejected, {rejection.reason === null ? "no reason recorded" : `reason: ${rejection.reason}`}.</li>)}</ul>}
      {issueList(result.deliveryReceiving.issues)}
      <p className="industry-note">Accepted is delivered minus rejected, kept is accepted minus returned, and invoiced is invoices minus credit notes, all added in exact thousandths. Short and over are shown, not judged; invoicing more than was kept is reported. A line in another unit is reported and never converted. These compare your typed order, docket, return and invoice figures; they do not inspect the goods or read a supplier system.</p>
    </div>}

    {result.crewTimesheets && <div data-construction-section="crew-timesheets">
      <h3>Crew timesheets</h3>
      <p>{result.crewTimesheets.totalHours} hours in total, {result.crewTimesheets.approvedHours} approved.</p>
      <div className="industry-table-wrap" tabIndex={0} role="region" aria-label="Hours by cost code"><table>
        <caption>Hours and productivity for each cost code</caption>
        <thead><tr><th>Cost code</th><th>Hours</th><th>Approved</th><th>Not approved</th><th>Unit</th><th>Installed</th><th>Per approved hour</th></tr></thead>
        <tbody>{result.crewTimesheets.byCostCode.map((row) => <tr key={row.costCode} data-timesheet-code={row.costCode}>
          <td>{row.costCode}</td><td>{row.totalHours}</td><td>{row.approvedHours}</td><td>{row.unapprovedHours}</td><td>{row.unit ?? "Unknown"}</td>
          <td>{row.installedQty === null ? "Unknown" : row.installedQty}{row.installedFrom ? ` (measured: ${row.installedFrom.takeoffName})` : ""}</td>
          <td>{row.productivityPerHour === null ? "Unknown" : Number(row.productivityPerHour.toFixed(3))}</td>
        </tr>)}</tbody>
      </table></div>
      {issueList(result.crewTimesheets.issues)}
      <p className="industry-note">Hours are added in exact hundredths. Productivity is the installed quantity divided by the approved hours: it is Unknown, not zero, without an installed quantity or approved hours. A linked cost code reads its installed quantity from the project's takeoff, counting only measurements on a locked scale on the verified source drawing. An approval is a typed name and date, not a sign-in; nothing verifies attendance or work done.</p>
    </div>}

    {result.siteSafety && <div data-construction-section="site-safety">
      <h3>Site safety records</h3>
      <p>As of {result.siteSafety.asOf}: {result.siteSafety.permitCount} {result.siteSafety.permitCount === 1 ? "permit" : "permits"}, {result.siteSafety.observationCounts.open} open and {result.siteSafety.observationCounts.closed} closed observations.</p>
      {(result.siteSafety.permitDocuments.length > 0 || result.siteSafety.observationPhotos.length > 0) && <ul data-safety-records="true">
        {result.siteSafety.permitDocuments.map((entry) => <li key={`permit-${entry.permitId}`} data-permit-document={entry.permitId} data-permit-document-status={entry.status}>Permit {entry.permitId}: {entry.title ?? "a document no longer in the project"}{entry.fileName ? ` (${entry.fileName})` : ""}{entry.sha256 ? `, fingerprint ${entry.sha256.slice(0, 12)}...` : ""}: {entry.status === "confirmed" ? "confirmed current and unchanged." : "covers no work until it is confirmed current and unchanged."}</li>)}
        {result.siteSafety.observationPhotos.map((entry) => <li key={`photo-${entry.observationId}`} data-observation-photo-row={entry.observationId}>Observation {entry.observationId} was closed with stored photo {entry.name} (fingerprint {entry.sha256.slice(0, 12)}...).</li>)}
      </ul>}
      {issueList(result.siteSafety.issues)}
      <p className="industry-note">A permit resting on its document covers work only while that document is confirmed current in the project and unchanged. A permit covers its first and last day. An observation closes only with a hashed evidence file; a photo chosen from this project counts only while it is still in the project and this device holds its bytes, checked against its fingerprint. An open high-severity observation is always reported. This compares the records you typed; it does not assess safety or judge any condition.</p>
    </div>}

    {result.progressClaims && <div data-construction-section="progress-claims">
      <h3>Progress claims</h3>
      {result.progressClaims.claims.map((claim) => <div className="industry-table-wrap" key={claim.claimNumber} tabIndex={0} role="region" aria-label={`Claim ${claim.claimNumber} table`}><table>
        <caption>Claim {claim.claimNumber}, to {claim.periodEnd}: this claim {money(claim.thisClaimMinor)}, cumulative {money(claim.cumulativeMinor)}</caption>
        <thead><tr><th>Item</th><th>Unit</th><th>Cumulative</th><th>This claim</th><th>Complete</th><th>Cumulative amount</th><th>This claim amount</th></tr></thead>
        <tbody>{claim.rows.map((row) => <tr key={row.itemCode}>
          <td>{row.itemCode}</td><td>{row.unit}</td><td>{row.cumulativeQty}</td><td>{row.thisClaimQty}</td><td>{row.percentComplete}%</td><td>{money(row.cumulativeMinor)}</td><td>{money(row.thisClaimMinor)}</td>
        </tr>)}</tbody>
      </table></div>)}
      {result.progressClaims.measured.length > 0 && <div className="industry-table-wrap" tabIndex={0} role="region" aria-label="Claimed against measured table"><table data-claim-measured="true">
        <caption>Latest claim against the project's measured takeoff{result.progressClaims.measured[0]?.documentName ? ` on ${result.progressClaims.measured[0].documentName}` : ""}</caption>
        <thead><tr><th>Item</th><th>Takeoff item</th><th>Unit</th><th>Claimed to date</th><th>Measured now</th><th>Counted measurements</th><th>Not counted</th></tr></thead>
        <tbody>{result.progressClaims.measured.map((row) => <tr key={row.itemCode} data-claim-measured-item={row.itemCode}>
          <td>{row.itemCode}</td><td>{row.takeoffName}</td><td>{row.unit}</td><td>{row.claimedQty} (claim {row.claimNumber})</td><td>{row.measuredQty}</td><td>{row.countedMeasurements}</td><td>{row.notCounted}</td>
        </tr>)}</tbody>
      </table></div>}
      {issueList(result.progressClaims.issues)}
      <p className="industry-note">A contract item measured by a takeoff item is checked on its latest claim against what that item measures now, in thousandths; only counted measurements (a locked scale on the verified source drawing, no overlap left to review) are included. Each item's cumulative amount is the quantity times the rate, rounded half up to the cent once. A claim's amount is the difference of cumulative amounts, so rounding never builds up. Amounts are in the same currency units as the rates you typed; no currency is assumed. These are arithmetic over your figures, not an assessed or certified claim.</p>
    </div>}

    {result.temporaryWorksAndLifts && <div data-construction-section="temporary-works-lifts">
      <h3>Temporary works and lifts</h3>
      {result.temporaryWorksAndLifts.lifts.length > 0 && <div className="industry-table-wrap" tabIndex={0} role="region" aria-label="Crane lifts table"><table>
        <caption>Each lift against the crane's load chart</caption>
        <thead><tr><th>Lift</th><th>Hook load (kg)</th><th>Capacity (kg)</th><th>Used</th><th>Within capacity</th></tr></thead>
        <tbody>{result.temporaryWorksAndLifts.lifts.map((row) => <tr key={row.liftId}>
          <td>{row.liftId}</td><td>{row.hookLoadKg}</td><td>{row.capacityKg === null ? "Unknown" : row.capacityKg}</td>
          <td>{row.utilisationPercent === null ? "Unknown" : `${Number(row.utilisationPercent.toFixed(1))}%`}</td>
          <td>{row.withinCapacity === null ? "Unknown" : row.withinCapacity ? "Yes" : "No"}</td>
        </tr>)}</tbody>
      </table></div>}
      {issueList(result.temporaryWorksAndLifts.issues)}
      {result.temporaryWorksAndLifts.packages.length > 0 && <div className="industry-table-wrap" tabIndex={0} role="region" aria-label="Calculation packages table"><table>
        <caption>Each temporary works item and the calculation package it relies on</caption>
        <thead><tr><th>Item</th><th>Calculation package</th><th>In the project</th><th>Status</th></tr></thead>
        <tbody>{result.temporaryWorksAndLifts.packages.map((row) => <tr key={row.itemId} data-tw-package={row.itemId} data-tw-package-status={row.status}>
          <td>{row.itemId}</td>
          <td>{row.title ?? "None linked"}{row.fileName ? ` (${row.fileName})` : ""}</td>
          <td>{row.reviewState === null ? "-" : row.reviewState === "confirmed-current" ? "Confirmed current" : row.reviewState === "superseded" ? "Older evidence" : "Needs review"}</td>
          <td>{row.status === "checked" ? "Checked: confirmed current, file unchanged" : row.status === "not-linked" ? "Not linked" : row.status === "missing" ? "No longer in the project" : row.status === "not-reviewed" ? "Not yet confirmed" : row.status === "superseded" ? "Older evidence" : "File changed"}</td>
        </tr>)}</tbody>
      </table></div>}
      {result.temporaryWorksAndLifts.packages.length > 0 && <div data-tw-package-issues="true">{issueList(result.temporaryWorksAndLifts.packageIssues)}</div>}
      <p className="industry-note">A calculation package is read from the project's supporting documents: it counts as checked only when the operator has confirmed it current there and the file still has the fingerprint it was registered with. Nothing here reads or checks the calculations themselves. Hook load is the load plus rigging plus hook block, added in exact grams. Capacity is read from the chart at the first radius at or beyond the planned radius, never interpolated, so it errs towards the lower figure. A hook load equal to the capacity is within it. This compares the figures you typed; it is not a lift plan or an engineering check.</p>
    </div>}

    {result.offlinePackage && <div data-construction-section="offline-package">
      <h3>Offline field package</h3>
      <p>{result.offlinePackage.requiredCount} required, {result.offlinePackage.bundledCount} bundled, {result.offlinePackage.totalBytes} bytes in total. {result.offlinePackage.complete ? "The package holds everything required at the right revision." : "The package is not complete."}</p>
      {result.offlinePackage.deviceCheck && <ul data-offline-device="true">{result.offlinePackage.deviceCheck.items.map((item) => <li key={`${item.kind}-${item.itemId}`} data-offline-item={item.itemId} data-offline-on-device={item.onDevice ? "yes" : "no"}>{item.kind === "drawing" ? `Drawing ${item.itemId} revision ${item.revision}` : `Document ${item.itemId}`}{item.fileName ? ` (${item.fileName})` : ""}: {item.onDevice ? "held on this device, its fingerprint checked" : "not held on this device"}.</li>)}</ul>}
      {issueList(result.offlinePackage.issues)}
      <p className="industry-note">{result.offlinePackage.deviceCheck ? `Checked against this device's own storage at ${result.offlinePackage.deviceCheck.checkedAt}: each file is read back and its fingerprint compared with the project's record. With the app's own files kept on this device, these open with no connection.` : "Items are matched by exact id and revision. This compares the lists and fingerprints you typed; it does not open or verify the files."}</p>
    </div>}

    {result.syncConflicts && <div data-construction-section="sync-conflicts">
      <h3>Offline synchronisation</h3>
      <p>{result.syncConflicts.needsResolution === 0 ? "No push needs a person to resolve it." : `${result.syncConflicts.needsResolution} ${result.syncConflicts.needsResolution === 1 ? "push needs" : "pushes need"} a person to resolve ${result.syncConflicts.needsResolution === 1 ? "it" : "them"}. Both versions are kept.`}</p>
      <div className="industry-table-wrap" tabIndex={0} role="region" aria-label="Pushes table"><table>
        <caption>What each device's push does against the server's current version</caption>
        <thead><tr><th>Device</th><th>Record</th><th>Outcome</th></tr></thead>
        <tbody>{result.syncConflicts.outcomes.map((row) => <tr key={`${row.device}/${row.recordId}`}>
          <td>{row.device}</td><td>{row.recordId}</td><td>{syncOutcomeText[row.outcome]}</td>
        </tr>)}</tbody>
      </table></div>
      {issueList(result.syncConflicts.issues)}
      <p className="industry-note">This compares the versions and fingerprints you typed. It never merges and never chooses a winner.</p>
    </div>}

    {result.fieldCopies && <div data-construction-section="field-copies">
      <h3>Field copies</h3>
      {result.fieldCopies.fieldCopyOf && <p>This worksheet is a field copy from {result.fieldCopies.fieldCopyOf.takenBy}, taken at {result.fieldCopies.fieldCopyOf.takenAt}.</p>}
      {result.fieldCopies.lastExchange && <p>{fieldExchangeSentence(result.fieldCopies.lastExchange)}</p>}
      <p>{result.fieldCopies.awaiting.length === 0 ? "No section is waiting for a choice." : `${result.fieldCopies.awaiting.length} ${result.fieldCopies.awaiting.length === 1 ? "section is" : "sections are"} waiting for your choice.`} {result.fieldCopies.keptCount} kept {result.fieldCopies.keptCount === 1 ? "copy" : "copies"} on this device.</p>
      {issueList(result.fieldCopies.issues)}
      <p className="industry-note">Copies travel between devices as files. There is no live sync and no team storage. Each section is compared whole with the version the copy was taken from.</p>
    </div>}

    {result.dailySiteReports && <div data-construction-section="daily-site-reports">
      <h3>Daily site reports</h3>
      <div className="industry-table-wrap" tabIndex={0} role="region" aria-label="Daily site reports table"><table>
        <caption>Hours and attachments for each report</caption>
        <thead><tr><th>Report</th><th>Site</th><th>Date</th><th>Author</th><th>Labour hours</th><th>Plant hours</th><th>Weather hours lost</th><th>Attachments</th></tr></thead>
        <tbody>{result.dailySiteReports.reports.map((row, index) => <tr key={`${row.reportId}-${index}`}>
          <td className="construction-nowrap">{row.reportId}</td><td className="construction-nowrap">{row.siteId}</td><td className="construction-nowrap">{row.reportDate}</td><td>{row.authorName}</td><td>{row.labourHours}</td><td>{row.plantHours}</td>
          <td>{row.hoursLost === null ? "Unknown" : row.hoursLost}</td><td>{row.attachmentCount}</td>
        </tr>)}</tbody>
      </table></div>
      {result.dailySiteReports.photos.length > 0 && <ul data-dsr-photos="true">{result.dailySiteReports.photos.map((photo, index) => <li key={`${photo.reportId}-${index}`}>Report {photo.reportId}: stored photo {photo.name} (fingerprint {photo.sha256.slice(0, 12)}...), captured {photo.capturedAt}.</li>)}</ul>}
      {issueList(result.dailySiteReports.issues)}
      <p className="industry-note">An attachment linked to a stored photo takes its file name and fingerprint from the photo kept in this project, and counts only while that photo is still in the project and this device holds its bytes, checked against its fingerprint. Labour hours are workers times hours each, and all hours are added in exact hundredths. Weather hours lost is Unknown unless the author stated it, and is never filled in from a forecast. An attachment's date is the date as written in its own time zone. This is a record of what you typed, not a verified progress or safety statement.</p>
    </div>}

    {result.punchList && <div data-construction-section="punch-list">
      <h3>Punch list</h3>
      <p>As of {result.punchList.asOf}: {result.punchList.counts.open} open, {result.punchList["counts"]["in-progress"]} in progress, {result.punchList.counts.closed} closed.</p>
      {(result.punchList.locations.length > 0 || result.punchList.photos.length > 0) && <ul data-punch-records="true">
        {result.punchList.locations.map((location) => <li key={`loc-${location.taskId}`} data-punch-location={location.taskId}>Task {location.taskId} is on drawing {location.drawingLabel} revision {location.revisionLabel}{location.fileName ? ` (${location.fileName})` : ""} at ({Number(location.point.x.toFixed(1))}, {Number(location.point.y.toFixed(1))}), as marked by {location.mark.label}.</li>)}
        {result.punchList.photos.map((photo, index) => <li key={`photo-${photo.taskId}-${index}`} data-punch-photo={photo.taskId}>Task {photo.taskId} was closed with stored photo {photo.name} (fingerprint {photo.sha256.slice(0, 12)}...), captured {photo.capturedAt}.</li>)}
      </ul>}
      {issueList(result.punchList.issues)}
      <p className="industry-note">A task closes only with who closed it, when, and at least one piece of evidence with its fingerprint: a photo kept in this project, or a typed fingerprint. A photo counts only while it is still in the project and this device holds its bytes, checked against its fingerprint; a task marked closed with no evidence that counts is counted as open. A located task's point is the mark drawn on the drawing issue, in the drawing's own page units. A task due on the as-of date is not overdue. Closure is a recorded claim: this does not check that the evidence shows the defect is fixed.</p>
    </div>}

    {!result.rfiRegister && !result.submittalRegister && !result.inspectionTestPlan && !result.asBuiltMarkup && !result.deliveryReceiving && !result.crewTimesheets && !result.siteSafety && !result.progressClaims && !result.temporaryWorksAndLifts && !result.offlinePackage && !result.syncConflicts && !result.dailySiteReports && !result.punchList && <p className="industry-note">Nothing entered yet. Fill in a row above and press Calculate construction draft.</p>}
  </section>;
}
