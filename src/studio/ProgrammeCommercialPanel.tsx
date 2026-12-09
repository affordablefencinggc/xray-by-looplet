import { useState, type CSSProperties } from "react";
import {
  analyzeResourceCapacity,
  archiveCloseoutRecord,
  auditDeliverablesAtDay,
  calculateEvmAndSCurve,
  calculateProgrammeSchedule,
  issueScopeBaseline,
  loadCloseoutArchive,
  mutateScopeInPlace,
  reconcileContractCommitments,
  reconcileProcurementSchedule,
  reconcileProgressClaimEvidence,
  registerMeetingDecision,
  reopenCloseoutRecord,
  resolveProjectDirectory,
  reviseIssuedScope,
  rollupWbsAndCostCodes,
  saveCloseoutArchive,
  searchPermittedPortfolio,
  updateContactRecord,
  validateBriefTraceability,
  type ApprovedMeasurement,
  type BriefRequirement,
  type CloseoutPackage,
  type ContactRecord,
  type DeliverableItem,
  type MeetingDecision,
  type PortfolioProject,
  type ProcurementScheduleLine,
  type ProjectContactLink,
  type ResourceAssignment,
  type ResourceCapacity,
  type ScopePackage,
  type SiteRecord,
  type SupplierCommitment,
  type WbsNode,
  type WbsTask,
} from "./programmeCommercial";

const PANEL_STYLE: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "12px",
  maxWidth: "100%",
  minWidth: 0,
  overflowWrap: "anywhere",
  boxSizing: "border-box",
};

const CARD_STYLE: CSSProperties = {
  border: "1px solid var(--color-line, #d4cbb8)",
  borderRadius: "6px",
  padding: "10px 12px",
  maxWidth: "100%",
  minWidth: 0,
  overflowWrap: "anywhere",
  boxSizing: "border-box",
};

const CONTROL_STYLE: CSSProperties = {
  maxWidth: "100%",
  minWidth: 0,
  boxSizing: "border-box",
};

const TABLE_WRAP_STYLE: CSSProperties = {
  overflowX: "auto",
  maxWidth: "100%",
  minWidth: 0,
};

const INITIAL_CONTACTS: readonly ContactRecord[] = [
  {
    contactId: "CON-01",
    name: "Sarah Mitchell",
    email: "sarah.mitchell@client.example",
    phone: "0400 111 222",
    company: "Harbourline Developments",
  },
];

const INITIAL_SITES: readonly SiteRecord[] = [
  {
    siteId: "SITE-01",
    address: "42 Pacific Parade, Coolangatta QLD",
    lotPlan: "Lot 14 RP10234",
  },
];

const INITIAL_LINKS: readonly ProjectContactLink[] = [
  {
    projectId: "PRJ-101",
    siteId: "SITE-01",
    contactId: "CON-01",
    role: "client",
  },
];

const BRIEF_REQUIREMENTS: readonly BriefRequirement[] = [
  {
    reqId: "REQ-01",
    statement: "1800 mm Colorbond boundary enclosure with acoustic seal",
    ownerId: "lead-eng",
    deliverableId: "DEL-01",
    status: "verified",
  },
  {
    reqId: "REQ-02",
    statement: "Automated sliding gate safety interlocks",
    ownerId: "elec-lead",
    deliverableId: "DEL-02",
    status: "in-review",
  },
  {
    reqId: "REQ-03",
    statement: "Unassigned temporary hoarding detail",
    ownerId: "",
    deliverableId: "DEL-01",
    status: "open",
  },
];

const WBS_NODES: readonly WbsNode[] = [
  { code: "1.0", parentCode: null, label: "Site Works" },
  { code: "1.1", parentCode: "1.0", label: "Boundary Fencing" },
  { code: "1.2", parentCode: "1.0", label: "Gates & Hardware" },
];

const WBS_TASKS: readonly WbsTask[] = [
  {
    taskId: "T-01",
    wbsCode: "1.1",
    costCode: "CC-FNC",
    quantity: 40,
    unit: "m",
    unitRateCents: 18500,
  },
  {
    taskId: "T-02",
    wbsCode: "1.2",
    costCode: "CC-GAT",
    quantity: 2,
    unit: "ea",
    unitRateCents: 245000,
  },
];

const DELIVERABLES: readonly DeliverableItem[] = [
  {
    deliverableId: "DEL-01",
    title: "Boundary Set-Out GA",
    ownerId: "lead-eng",
    dueDay: 10,
    status: "in-progress",
  },
  {
    deliverableId: "DEL-02",
    title: "Gate Electrical Schematic",
    ownerId: "elec-lead",
    dueDay: 18,
    status: "submitted",
  },
];

const RESOURCES: readonly ResourceCapacity[] = [
  { resourceId: "RES-01", name: "R. Nguyen (Lead Erector)", kind: "person", maxUnitsPerDay: 1 },
  { resourceId: "RES-02", name: "Auger Rig #2", kind: "equipment", maxUnitsPerDay: 1 },
];

const RESOURCE_ASSIGNMENTS: readonly ResourceAssignment[] = [
  { taskId: "A", resourceId: "RES-01", startDay: 2, endDayExclusive: 6, unitsPerDay: 0.75 },
  { taskId: "B", resourceId: "RES-01", startDay: 4, endDayExclusive: 8, unitsPerDay: 0.75 },
  { taskId: "C", resourceId: "RES-02", startDay: 1, endDayExclusive: 5, unitsPerDay: 1.5 },
];

const CONTRACT_ORDERS: readonly SupplierCommitment[] = [
  { poId: "PO-101", supplier: "Lysaght Steel", status: "committed", amountCents: 680000 },
  { poId: "PO-102", supplier: "Bunnings Trade", status: "draft", amountCents: 120000 },
  { poId: "PO-103", supplier: "Cancelled Timber", status: "cancelled", amountCents: 95000 },
];

const PROCUREMENT_LINES: readonly ProcurementScheduleLine[] = [
  {
    itemId: "PROC-01",
    description: "65x65 SHS Galvanised Posts",
    requiredOnSiteDay: 14,
    leadTimeDays: 7,
    orderStatus: "not-ordered",
    orderedDay: null,
  },
  {
    itemId: "PROC-02",
    description: "Custom Sliding Gate Motor",
    requiredOnSiteDay: 20,
    leadTimeDays: 10,
    orderStatus: "ordered",
    orderedDay: 8,
  },
];

const INITIAL_DECISIONS: readonly MeetingDecision[] = [
  {
    decisionId: "MD-01",
    meetingRef: "PCG-03",
    summary: "Adopt 1800 mm Monument Colorbond profile on North elevation",
    documentId: "DWG-A101",
    documentRevision: "Rev B",
    followUpOwnerId: "lead-eng",
    dueDay: 12,
    status: "open",
  },
];

const CLAIM_MEASUREMENTS: readonly ApprovedMeasurement[] = [
  {
    measurementId: "MEAS-01",
    description: "Boundary steel fencing installed",
    unit: "m",
    approvedQty: 40,
    rateCents: 18500,
    approvalState: "approved",
  },
  {
    measurementId: "MEAS-02",
    description: "Unverified footing extra",
    unit: "m3",
    approvedQty: 5,
    rateCents: 32000,
    approvalState: "unverified",
  },
];

const PORTFOLIO_JOBS: readonly PortfolioProject[] = [
  {
    jobId: "JOB-01",
    name: "Coolangatta Coastal Fence",
    client: "Harbourline Developments",
    budgetCents: 1250000,
    permittedUsers: ["alice"],
  },
  {
    jobId: "JOB-02",
    name: "Tweed Depot Security Gate",
    client: "Tweed Logistics",
    budgetCents: 840000,
    permittedUsers: ["alice", "bob"],
  },
  {
    jobId: "JOB-03",
    name: "Byron Acoustic Screen",
    client: "Byron Civic",
    budgetCents: 2100000,
    permittedUsers: ["bob"],
  },
];

const INITIAL_CLOSEOUT: CloseoutPackage = {
  projectId: "PRJ-101",
  projectName: "Coolangatta Coastal Fence",
  state: "active",
  lessonsLearned: [
    "Pre-drill rock sockets before post delivery to avoid crane standby.",
  ],
  issueHistory: [
    {
      issueId: "ISS-01",
      title: "Boundary survey peg offset",
      resolution: "Re-pegged 45 mm inside lot line per surveyor memo.",
      closedOn: "2026-12-01",
    },
    {
      issueId: "ISS-02",
      title: "Gate motor conduit sleeve depth",
      resolution: "Lowered sleeve to 450 mm cover prior to slab pour.",
      closedOn: "2026-12-03",
    },
  ],
  archiveDigest: null,
};

const INITIAL_EVM_PERIODS = [
  { periodLabel: "M1", plannedValueCents: 120000, earnedValueCents: 115000, actualCostCents: 118000 },
  { periodLabel: "M2", plannedValueCents: 180000, earnedValueCents: 170000, actualCostCents: 185000 },
  { periodLabel: "M3", plannedValueCents: 250000, earnedValueCents: 225000, actualCostCents: 260000 },
  { periodLabel: "M4", plannedValueCents: 280000, earnedValueCents: 240000, actualCostCents: 285000 },
  { periodLabel: "M5", plannedValueCents: 240000, earnedValueCents: 0, actualCostCents: 0 },
  { periodLabel: "M6", plannedValueCents: 160000, earnedValueCents: 0, actualCostCents: 0 },
] as const;

function formatAud(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function ProgrammeCommercialPanel() {
  // J-01
  const [contacts, setContacts] = useState<readonly ContactRecord[]>(INITIAL_CONTACTS);
  const [emailInput, setEmailInput] = useState(INITIAL_CONTACTS[0].email);
  const [phoneInput, setPhoneInput] = useState(INITIAL_CONTACTS[0].phone);
  const [contactError, setContactError] = useState<string | null>(null);
  const directory = resolveProjectDirectory(INITIAL_LINKS, INITIAL_SITES, contacts);

  const saveContact = () => {
    try {
      const next = updateContactRecord(contacts, "CON-01", {
        email: emailInput,
        phone: phoneInput,
      });
      setContacts(next);
      setContactError(null);
    } catch (err) {
      setContactError(err instanceof Error ? err.message : String(err));
    }
  };

  // J-02
  const traceability = validateBriefTraceability(
    BRIEF_REQUIREMENTS,
    ["lead-eng", "elec-lead"],
    ["DEL-01", "DEL-02"],
  );

  // J-03
  const [scopeHistory, setScopeHistory] = useState<readonly ScopePackage[]>(() => [
    issueScopeBaseline({
      scopeId: "SCP-101",
      included: ["40 m Colorbond 1800 mm boundary fence", "2 sliding gate assemblies"],
      exclusions: ["Asbestos soil remediation", "Mains power upgrade"],
      assumptions: ["Clear boundary access 1.5 m wide"],
    }),
  ]);
  const [scopeError, setScopeError] = useState<string | null>(null);
  const latestScope = scopeHistory[scopeHistory.length - 1];

  const attemptDirectEdit = () => {
    const res = mutateScopeInPlace(latestScope, {
      included: ["Uncontrolled direct edit"],
    });
    if (!res.ok) {
      setScopeError(res.error);
    } else {
      setScopeError(null);
    }
  };

  const createScopeRev2 = () => {
    const nextHistory = reviseIssuedScope(
      scopeHistory,
      [...latestScope.included, "Acoustic bottom plinth rail"],
      [...latestScope.exclusions],
      [...latestScope.assumptions],
      "Client variation adding bottom plinth rail",
    );
    setScopeHistory(nextHistory);
    setScopeError(null);
  };

  // J-04
  const wbsRollup = rollupWbsAndCostCodes(WBS_NODES, WBS_TASKS);

  // J-05
  const [taskADurationText, setTaskADurationText] = useState("5");
  let scheduleError: string | null = null;
  let schedule: ReturnType<typeof calculateProgrammeSchedule> | null = null;
  try {
    const durA = Number(taskADurationText);
    schedule = calculateProgrammeSchedule([
      { taskId: "A", label: "Site Set-Out", durationDays: durA, dependencies: [] },
      {
        taskId: "B",
        label: "Footings & Posts",
        durationDays: 6,
        dependencies: [{ predecessorId: "A", type: "FS", lagDays: 0 }],
      },
      {
        taskId: "C",
        label: "Sheeting & Gates",
        durationDays: 4,
        dependencies: [{ predecessorId: "B", type: "FS", lagDays: 1 }],
        deadlineDay: 17,
      },
    ]);
  } catch (err) {
    scheduleError = err instanceof Error ? err.message : String(err);
  }

  // J-06
  const [currentDayText, setCurrentDayText] = useState("15");
  const currentDayNum = Number.isFinite(Number(currentDayText))
    ? Number(currentDayText)
    : 15;
  const deliverableAudit = auditDeliverablesAtDay(DELIVERABLES, currentDayNum);

  // J-07
  const resourceAnalysis = analyzeResourceCapacity(RESOURCES, RESOURCE_ASSIGNMENTS);

  // J-08
  const contractRecon = reconcileContractCommitments(
    "CTR-101",
    1000000,
    250000,
    CONTRACT_ORDERS,
  );

  // J-10
  const procurementReport = reconcileProcurementSchedule(
    PROCUREMENT_LINES,
    currentDayNum,
  );

  // J-11
  const [decisions, setDecisions] = useState<readonly MeetingDecision[]>(INITIAL_DECISIONS);
  const [decisionSummary, setDecisionSummary] = useState("");
  const [decisionError, setDecisionError] = useState<string | null>(null);

  const addDecision = () => {
    try {
      const next = registerMeetingDecision(
        decisions,
        {
          decisionId: `MD-0${decisions.length + 1}`,
          meetingRef: "PCG-04",
          summary: decisionSummary.trim() || "Confirm gate intercom post height",
          documentId: "DWG-A101",
          documentRevision: "Rev C",
          followUpOwnerId: "elec-lead",
          dueDay: 16,
          status: "open",
        },
        ["DWG-A101", "SPEC-0221"],
      );
      setDecisions(next);
      setDecisionSummary("");
      setDecisionError(null);
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : String(err));
    }
  };

  // J-12
  const [claimQtyText, setClaimQtyText] = useState("25");
  const [claimMeasId, setClaimMeasId] = useState("MEAS-01");
  const [claimRefusal, setClaimRefusal] = useState<string | null>(null);
  const [validClaimTotalCents, setValidClaimTotalCents] = useState<number>(() => {
    return reconcileProgressClaimEvidence(CLAIM_MEASUREMENTS, [
      {
        claimNumber: 1,
        periodEnd: "2026-12-05",
        measurementId: "MEAS-01",
        claimedQty: 25,
      },
    ]).totalClaimCents;
  });

  const submitClaimCheck = (overrideMeasId?: string, overrideQty?: number) => {
    const measId = overrideMeasId ?? claimMeasId;
    const qty = overrideQty ?? Number(claimQtyText);
    try {
      const res = reconcileProgressClaimEvidence(CLAIM_MEASUREMENTS, [
        {
          claimNumber: 1,
          periodEnd: "2026-12-05",
          measurementId: measId,
          claimedQty: qty,
        },
      ]);
      setValidClaimTotalCents(res.totalClaimCents);
      setClaimRefusal(null);
    } catch (err) {
      setClaimRefusal(err instanceof Error ? err.message : String(err));
    }
  };

  // J-13
  const [portfolioUser, setPortfolioUser] = useState<"alice" | "bob">("alice");
  const [portfolioQuery, setPortfolioQuery] = useState("");
  const portfolioResult = searchPermittedPortfolio(
    PORTFOLIO_JOBS,
    portfolioUser,
    portfolioQuery,
  );

  // J-14
  const [closeout, setCloseout] = useState<CloseoutPackage>(() =>
    loadCloseoutArchive(INITIAL_CLOSEOUT),
  );
  const [closeoutError, setCloseoutError] = useState<string | null>(null);

  const handleArchiveCloseout = () => {
    try {
      const archived = archiveCloseoutRecord(closeout);
      setCloseout(archived);
      saveCloseoutArchive(archived);
      setCloseoutError(null);
    } catch (err) {
      setCloseoutError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleReopenCloseout = () => {
    try {
      const reopened = reopenCloseoutRecord(closeout);
      setCloseout(reopened);
      saveCloseoutArchive(reopened);
      setCloseoutError(null);
    } catch (err) {
      setCloseoutError(err instanceof Error ? err.message : String(err));
    }
  };

  // J-15: Earned Value Management & Cashflow S-Curve (PRG-GAP-01)
  const [evmAsOfIdx, setEvmAsOfIdx] = useState(3);
  const [evmPeriods, setEvmPeriods] = useState(() =>
    INITIAL_EVM_PERIODS.map((p) => ({ ...p })),
  );
  const activeEvmPeriod = evmPeriods[evmAsOfIdx] ?? evmPeriods[0];
  const updateActiveEvmField = (field: "earnedValueCents" | "actualCostCents", dollarsRaw: string) => {
    const parsedDollars = Number(dollarsRaw);
    if (!Number.isFinite(parsedDollars) || parsedDollars < 0) return;
    const cents = Math.round(parsedDollars * 100);
    setEvmPeriods((prev) =>
      prev.map((p, idx) => (idx === evmAsOfIdx ? { ...p, [field]: cents } : p)),
    );
  };
  const evmReport = calculateEvmAndSCurve(evmPeriods, { asOfPeriodIndex: evmAsOfIdx });

  const svgW = 560;
  const svgH = 220;
  const padL = 56;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const maxCurveCents = Math.max(
    100,
    evmReport.bacCents,
    ...evmReport.pvCurve,
    ...evmReport.evCurve,
    ...evmReport.acCurve,
  );
  const nPeriods = Math.max(1, evmReport.pvCurve.length);
  const xForIdx = (idx: number) =>
    nPeriods <= 1 ? padL + plotW / 2 : padL + (idx / (nPeriods - 1)) * plotW;
  const yForCents = (cents: number) =>
    padT + plotH - (Math.max(0, cents) / maxCurveCents) * plotH;
  const toPolyline = (values: readonly number[]) =>
    values.map((v, idx) => `${xForIdx(idx).toFixed(1)},${yForCents(v).toFixed(1)}`).join(" ");

  const taskB = schedule?.ok
    ? schedule.scheduledTasks.find((t) => t.taskId === "B")
    : undefined;
  const taskC = schedule?.ok
    ? schedule.scheduledTasks.find((t) => t.taskId === "C")
    : undefined;

  return (
    <div
      className="programme-commercial-panel"
      data-programme-commercial-panel="true"
      style={PANEL_STYLE}
    >
      <h3>Module J — Programme &amp; Commercial Management (J-01..J-08, J-10..J-15)</h3>

      <aside
        data-j-authority-note="true"
        style={{
          ...CARD_STYLE,
          background: "var(--color-context-surface, #faf8f3)",
          color: "var(--color-ink, #1c1812)",
          fontSize: "0.85rem",
        }}
      >
        <strong>Jurisdiction &amp; Authority Reference Aid (Australia vs New Zealand):</strong>{" "}
        <strong>Australia:</strong> AS 4817:2006 (Australia) Earned Value, AS/NZS ISO 21500:2022
        (Australia/New Zealand), AS 4000:1997 (Australia) Superintendent determinations, and state
        Security of Payment legislation (BIF Act 2017 Queensland / SOP Act 1999 NSW; 10–15 business
        day payment schedules).{" "}
        <strong>New Zealand:</strong> NZS 3910:2023 (New Zealand) Engineer to the Contract,
        Construction Contracts Act 2002 (New Zealand; 20 working day payment schedules), and
        AS/NZS ISO 21500:2022 (Australia/New Zealand). Do not apply Australia-only AS 4000 or state
        SOP rules to New Zealand contracts. This module is a deterministic reference aid only and
        does not certify payment claims or statutory deadlines without independent contract review.
      </aside>

      {/* J-01 */}
      <section data-j01-panel="true" style={CARD_STYLE}>
        <h4>J-01: Client, site &amp; contact directory</h4>
        <div className="settings-actions">
          <label>
            Contact email
            <input
              aria-label="Contact email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
            />
          </label>
          <label>
            Contact phone
            <input
              aria-label="Contact phone"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
            />
          </label>
          <button type="button" className="pill" onClick={saveContact}>
            Save contact
          </button>
        </div>
        {contactError && <p role="alert">{contactError}</p>}
        {directory.resolved.map((entry) => (
          <p
            key={entry.projectId}
            data-j01-linked-contact={`${entry.contact.contactId}:${entry.contact.email}:${entry.contact.phone}`}
          >
            {entry.projectId} ({entry.site.address}) -&gt; {entry.contact.contactId}{" "}
            {entry.contact.name} · {entry.contact.email} · {entry.contact.phone}
          </p>
        ))}
      </section>

      {/* J-02 */}
      <section data-j02-panel="true" style={CARD_STYLE}>
        <h4>J-02: Brief &amp; requirements traceability</h4>
        <p role="status">
          Linked requirements: {traceability.matrix.length} · Orphans:{" "}
          <strong data-j02-orphans={traceability.orphans.length}>
            {traceability.orphans.length}
          </strong>
        </p>
        <div style={TABLE_WRAP_STYLE}>
          <table data-j02-matrix="true">
            <thead>
              <tr>
                <th>Req</th>
                <th>Owner</th>
                <th>Deliverable</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {traceability.matrix.map((r) => (
                <tr key={r.reqId}>
                  <td>{r.reqId}</td>
                  <td>{r.ownerId}</td>
                  <td>{r.deliverableId}</td>
                  <td>{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* J-03 */}
      <section data-j03-panel="true" style={CARD_STYLE}>
        <h4>J-03: Scope, exclusions &amp; assumptions</h4>
        <p role="status">
          Active revision:{" "}
          <strong data-j03-revision={latestScope.revision}>
            Rev {latestScope.revision}
          </strong>{" "}
          · Frozen: {String(latestScope.frozen)} · Rev 1 digest:{" "}
          <code
            data-j03-rev1-hash={scopeHistory[0].digest}
            style={{ wordBreak: "break-all" }}
          >
            {scopeHistory[0].digest}
          </code>
        </p>
        <div className="settings-actions">
          <button type="button" className="pill" onClick={attemptDirectEdit}>
            Attempt direct edit (blocked)
          </button>
          <button
            type="button"
            className="pill"
            disabled={latestScope.revision >= 2}
            onClick={createScopeRev2}
          >
            Create scope Rev 2
          </button>
        </div>
        {scopeError && (
          <p role="alert" data-j03-error="true">
            {scopeError}
          </p>
        )}
      </section>

      {/* J-04 */}
      <section data-j04-panel="true" style={CARD_STYLE}>
        <h4>J-04: Work breakdown &amp; cost codes</h4>
        <p role="status">
          WBS Grand Total:{" "}
          <strong data-j04-total={wbsRollup.grandTotalCents}>
            {formatAud(wbsRollup.grandTotalCents)}
          </strong>{" "}
          · Duplicate tasks:{" "}
          <strong data-j04-duplicates={wbsRollup.duplicateTaskCount}>
            {wbsRollup.duplicateTaskCount}
          </strong>
        </p>
        <ul>
          {wbsRollup.wbsTotals.map((node) => (
            <li key={node.code}>
              {node.code} {node.label} ({node.isLeaf ? "leaf" : "summary"}): direct{" "}
              {formatAud(node.directCents)}, rolled up {formatAud(node.rolledUpCents)}
            </li>
          ))}
        </ul>
      </section>

      {/* J-05 */}
      <section data-j05-panel="true" style={CARD_STYLE}>
        <h4>J-05: Programme &amp; dependencies</h4>
        <div className="settings-actions">
          <label>
            Task A duration (days)
            <input
              type="number"
              min="1"
              step="1"
              aria-label="Task A duration (days)"
              value={taskADurationText}
              onChange={(e) => setTaskADurationText(e.target.value)}
            />
          </label>
        </div>
        {scheduleError && <p role="alert">{scheduleError}</p>}
        {schedule && schedule.ok && (
          <div>
            <p role="status">
              Project duration:{" "}
              <strong data-j05-duration={schedule.projectDurationDays}>
                {schedule.projectDurationDays} days
              </strong>{" "}
              · Conflicts:{" "}
              <strong data-j05-conflicts={schedule.conflicts.length}>
                {schedule.conflicts.length}
              </strong>{" "}
              · Task B finish: Day {taskB?.earlyFinishDay} · Task C finish: Day{" "}
              {taskC?.earlyFinishDay}
            </p>
          </div>
        )}
      </section>

      {/* J-06 */}
      <section data-j06-panel="true" style={CARD_STYLE}>
        <h4>J-06: Design deliverables &amp; milestones</h4>
        <div className="settings-actions">
          <label>
            Audit current day
            <input
              type="number"
              step="1"
              aria-label="Audit current day"
              value={currentDayText}
              onChange={(e) => setCurrentDayText(e.target.value)}
            />
          </label>
        </div>
        <p role="status">
          Overdue deliverables:{" "}
          <strong data-j06-overdue-count={deliverableAudit.overdueCount}>
            {deliverableAudit.overdueCount}
          </strong>
        </p>
        {deliverableAudit.overdueList.map((d) => (
          <p key={d.deliverableId} data-j06-overdue-owner={d.ownerId}>
            {d.deliverableId} ({d.title}) — Owner: {d.ownerId} ({d.daysOverdue}d overdue)
          </p>
        ))}
      </section>

      {/* J-07 */}
      <section data-j07-panel="true" style={CARD_STYLE}>
        <h4>J-07: Resources &amp; capacity</h4>
        <ul data-j07-overallocations={resourceAnalysis.overallocations.length}>
          {resourceAnalysis.overallocations.map((ov, idx) => (
            <li key={`${ov.resourceId}-${ov.startDay}-${idx}`}>
              {ov.name} ({ov.kind}) days [{ov.startDay}, {ov.endDayExclusive}):{" "}
              {ov.allocatedUnits} / {ov.maxUnitsPerDay} units (excess {ov.excessUnits})
            </li>
          ))}
        </ul>
      </section>

      {/* J-08 */}
      <section data-j08-panel="true" style={CARD_STYLE}>
        <h4>J-08: Contracts &amp; commitments</h4>
        <p role="status">
          Authorized scope:{" "}
          <strong data-j08-authorized={contractRecon.authorizedScopeCents}>
            {formatAud(contractRecon.authorizedScopeCents)}
          </strong>{" "}
          · Committed POs:{" "}
          <strong data-j08-committed={contractRecon.committedCents}>
            {formatAud(contractRecon.committedCents)}
          </strong>{" "}
          · Remaining: {formatAud(contractRecon.remainingCents)}
        </p>
      </section>

      {/* J-10 */}
      <section data-j10-panel="true" style={CARD_STYLE}>
        <h4>J-10: Procurement schedule</h4>
        <p role="status">
          Late-to-order:{" "}
          <strong data-j10-late-count={procurementReport.lateToOrderCount}>
            {procurementReport.lateToOrderCount}
          </strong>{" "}
          · Slippage: {procurementReport.deliverySlippageCount} · On-track:{" "}
          {procurementReport.onTrackCount}
        </p>
        <ul>
          {procurementReport.lines.map((line) => (
            <li key={line.itemId}>
              {line.description}: {line.statusFlag} (ROS day {line.requiredOnSiteDay},
              slack {line.scheduleSlackDays}d)
            </li>
          ))}
        </ul>
      </section>

      {/* J-11 */}
      <section data-j11-panel="true" style={CARD_STYLE}>
        <h4>J-11: Meeting decisions &amp; actions</h4>
        <div className="settings-actions">
          <label>
            Decision summary
            <input
              aria-label="Meeting decision summary"
              value={decisionSummary}
              onChange={(e) => setDecisionSummary(e.target.value)}
              placeholder="Confirm gate intercom post height"
            />
          </label>
          <button type="button" className="pill" onClick={addDecision}>
            Add linked decision
          </button>
        </div>
        {decisionError && <p role="alert">{decisionError}</p>}
        <ul data-j11-decisions={decisions.length}>
          {decisions.map((d) => (
            <li key={d.decisionId}>
              {d.decisionId} ({d.meetingRef}): {d.summary} -&gt; {d.documentId}{" "}
              {d.documentRevision} (Owner: {d.followUpOwnerId})
            </li>
          ))}
        </ul>
      </section>

      {/* J-12 */}
      <section data-j12-panel="true" style={CARD_STYLE}>
        <h4>J-12: Progress payment evidence</h4>
        <div className="settings-actions">
          <label>
            Measurement
            <select
              aria-label="Claim measurement"
              value={claimMeasId}
              onChange={(e) => setClaimMeasId(e.target.value)}
            >
              <option value="MEAS-01">MEAS-01 (approved, max 40 m)</option>
              <option value="MEAS-02">MEAS-02 (unverified)</option>
            </select>
          </label>
          <label>
            Claimed quantity
            <input
              type="number"
              step="any"
              aria-label="Claimed quantity"
              value={claimQtyText}
              onChange={(e) => setClaimQtyText(e.target.value)}
            />
          </label>
          <button type="button" className="pill" onClick={() => submitClaimCheck()}>
            Validate claim line
          </button>
          <button
            type="button"
            className="pill"
            onClick={() => submitClaimCheck("MEAS-01", 45)}
          >
            Attempt over-claim
          </button>
        </div>
        <p role="status">
          Verified claim total:{" "}
          <strong data-j12-total={validClaimTotalCents}>
            {formatAud(validClaimTotalCents)}
          </strong>
        </p>
        {claimRefusal && (
          <p role="alert" data-j12-refusal="true">
            {claimRefusal}
          </p>
        )}
      </section>

      {/* J-13 */}
      <section data-j13-panel="true" style={CARD_STYLE}>
        <h4>J-13: Portfolio search &amp; reporting</h4>
        <div className="settings-actions">
          <label>
            Active user
            <select
              aria-label="Portfolio active user"
              value={portfolioUser}
              onChange={(e) => setPortfolioUser(e.target.value as "alice" | "bob")}
            >
              <option value="alice">alice</option>
              <option value="bob">bob</option>
            </select>
          </label>
          <label>
            Search jobs
            <input
              aria-label="Portfolio search query"
              value={portfolioQuery}
              onChange={(e) => setPortfolioQuery(e.target.value)}
              placeholder="Filter by name or client"
            />
          </label>
        </div>
        <p role="status">
          Permitted jobs:{" "}
          <strong data-j13-count={portfolioResult.count}>
            {portfolioResult.count}
          </strong>{" "}
          · Aggregate budget:{" "}
          <strong data-j13-aggregate={portfolioResult.totalBudgetCents}>
            {formatAud(portfolioResult.totalBudgetCents)}
          </strong>
        </p>
        <ul>
          {portfolioResult.projects.map((p) => (
            <li key={p.jobId}>
              {p.jobId}: {p.name} ({p.client}) — {formatAud(p.budgetCents)}
            </li>
          ))}
        </ul>
      </section>

      {/* J-14 */}
      <section data-j14-panel="true" style={CARD_STYLE}>
        <h4>J-14: Closeout &amp; lessons learned</h4>
        <p role="status">
          State:{" "}
          <strong data-j14-state={closeout.state}>{closeout.state}</strong> · Issue
          history count:{" "}
          <strong data-j14-issues-count={closeout.issueHistory.length}>
            {closeout.issueHistory.length}
          </strong>{" "}
          · Lessons: {closeout.lessonsLearned.length}
        </p>
        <div className="settings-actions">
          <button
            type="button"
            className="pill"
            disabled={closeout.state === "archived"}
            onClick={handleArchiveCloseout}
          >
            Archive closeout
          </button>
          <button
            type="button"
            className="pill"
            disabled={closeout.state !== "archived"}
            onClick={handleReopenCloseout}
          >
            Reopen closeout
          </button>
        </div>
        {closeoutError && <p role="alert">{closeoutError}</p>}
      </section>

      {/* J-15: EVM & Cashflow S-Curve (PRG-GAP-01) */}
      <section data-j15-panel="true" style={CARD_STYLE}>
        <h4>J-15: Earned Value Management (EVM) &amp; Cashflow S-Curve</h4>
        <div className="settings-actions" style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "flex-end" }}>
          <label style={CONTROL_STYLE}>
            Reporting period
            <select
              aria-label="EVM reporting period"
              value={evmAsOfIdx}
              onChange={(e) => setEvmAsOfIdx(Number(e.target.value))}
              style={CONTROL_STYLE}
            >
              {evmPeriods.map((p, idx) => (
                <option key={p.periodLabel} value={idx}>
                  {p.periodLabel} (PV {formatAud(p.plannedValueCents)})
                </option>
              ))}
            </select>
          </label>
          <label style={CONTROL_STYLE}>
            Period EV ($)
            <input
              type="number"
              min="0"
              step="any"
              aria-label="EVM period earned value"
              value={String(activeEvmPeriod.earnedValueCents / 100)}
              onChange={(e) => updateActiveEvmField("earnedValueCents", e.target.value)}
              style={{ ...CONTROL_STYLE, width: "110px" }}
            />
          </label>
          <label style={CONTROL_STYLE}>
            Period AC ($)
            <input
              type="number"
              min="0"
              step="any"
              aria-label="EVM period actual cost"
              value={String(activeEvmPeriod.actualCostCents / 100)}
              onChange={(e) => updateActiveEvmField("actualCostCents", e.target.value)}
              style={{ ...CONTROL_STYLE, width: "110px" }}
            />
          </label>
        </div>
        <p role="status" style={{ margin: "6px 0" }}>
          As of <strong>{evmReport.asOfPeriodLabel}</strong> (BAC {formatAud(evmReport.bacCents)}) ·{" "}
          PV: <strong data-j15-pv={evmReport.pvCents}>{formatAud(evmReport.pvCents)}</strong> ·{" "}
          EV: <strong data-j15-ev={evmReport.evCents}>{formatAud(evmReport.evCents)}</strong> ·{" "}
          AC: <strong data-j15-ac={evmReport.acCents}>{formatAud(evmReport.acCents)}</strong> ·{" "}
          CV: <strong data-j15-cv={evmReport.cvCents}>{formatAud(evmReport.cvCents)}</strong> ·{" "}
          SV: <strong data-j15-sv={evmReport.svCents}>{formatAud(evmReport.svCents)}</strong> ·{" "}
          SPI:{" "}
          <strong data-j15-spi={evmReport.spi !== null ? evmReport.spi.toFixed(2) : "N/A"}>
            {evmReport.spi !== null ? evmReport.spi.toFixed(2) : "N/A"}
          </strong>{" "}
          · CPI:{" "}
          <strong data-j15-cpi={evmReport.cpi !== null ? evmReport.cpi.toFixed(2) : "N/A"}>
            {evmReport.cpi !== null ? evmReport.cpi.toFixed(2) : "N/A"}
          </strong>{" "}
          · EAC:{" "}
          <strong data-j15-eac={evmReport.eacCents ?? "N/A"}>
            {evmReport.eacCents !== null ? formatAud(evmReport.eacCents) : "N/A"}
          </strong>
        </p>
        <div
          style={{
            border: "1px solid #d4cbb8",
            borderRadius: "6px",
            background: "#faf8f3",
            padding: "6px",
            maxWidth: "100%",
          }}
        >
          <svg
            data-j15-scurve="true"
            viewBox={`0 0 ${svgW} ${svgH}`}
            style={{ width: "100%", height: "auto", display: "block" }}
            role="img"
            aria-label="Earned Value Cashflow S-Curve comparing Planned Value, Earned Value, and Actual Cost"
          >
            <rect x="0" y="0" width={svgW} height={svgH} fill="#faf8f3" />
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const y = padT + plotH * (1 - frac);
              const val = Math.round((maxCurveCents * frac) / 100);
              return (
                <g key={frac}>
                  <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke="#d4cbb8" strokeWidth="1" strokeDasharray="3 3" />
                  <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill="#1c1812">
                    ${val}
                  </text>
                </g>
              );
            })}
            <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#1c1812" strokeWidth="1.2" />
            <line x1={padL} y1={padT + plotH} x2={svgW - padR} y2={padT + plotH} stroke="#1c1812" strokeWidth="1.2" />

            {/* Vertical As-Of marker */}
            <line
              x1={xForIdx(evmReport.asOfPeriodIndex)}
              y1={padT}
              x2={xForIdx(evmReport.asOfPeriodIndex)}
              y2={padT + plotH}
              stroke="#d4cbb8"
              strokeWidth="1.5"
            />

            {/* PV Baseline Curve (#8a641f ochre dashed) */}
            <polyline
              fill="none"
              stroke="#8a641f"
              strokeWidth="2.2"
              strokeDasharray="5 3"
              points={toPolyline(evmReport.pvCurve)}
            />
            {evmReport.pvCurve.map((v, idx) => (
              <circle key={`pv-${idx}`} cx={xForIdx(idx)} cy={yForCents(v)} r="3.2" fill="#8a641f" />
            ))}

            {/* EV Curve (#075985 action blue) */}
            <polyline
              fill="none"
              stroke="#075985"
              strokeWidth="2.4"
              points={toPolyline(evmReport.evCurve)}
            />
            {evmReport.evCurve.map((v, idx) => (
              <circle key={`ev-${idx}`} cx={xForIdx(idx)} cy={yForCents(v)} r="3.5" fill="#075985" />
            ))}

            {/* AC Curve (#8f352f terracotta) */}
            <polyline
              fill="none"
              stroke="#8f352f"
              strokeWidth="2.2"
              points={toPolyline(evmReport.acCurve)}
            />
            {evmReport.acCurve.map((v, idx) => (
              <circle key={`ac-${idx}`} cx={xForIdx(idx)} cy={yForCents(v)} r="3.2" fill="#8f352f" />
            ))}

            {/* X-axis period labels */}
            {evmReport.points.map((pt) => (
              <text
                key={pt.periodLabel}
                x={xForIdx(pt.periodIndex)}
                y={padT + plotH + 14}
                textAnchor="middle"
                fontSize="10"
                fontWeight={pt.periodIndex === evmReport.asOfPeriodIndex ? "700" : "400"}
                fill="#1c1812"
              >
                {pt.periodLabel}
              </text>
            ))}

            {/* Legend */}
            <g transform={`translate(${padL + 8}, ${padT + 8})`}>
              <rect x="0" y="0" width="214" height="18" rx="3" fill="#faf8f3" stroke="#d4cbb8" strokeWidth="0.8" />
              <line x1="6" y1="9" x2="20" y2="9" stroke="#8a641f" strokeWidth="2" strokeDasharray="4 2" />
              <text x="24" y="12" fontSize="9.5" fill="#1c1812">PV</text>
              <line x1="54" y1="9" x2="68" y2="9" stroke="#075985" strokeWidth="2.2" />
              <text x="72" y="12" fontSize="9.5" fill="#1c1812">EV</text>
              <line x1="102" y1="9" x2="116" y2="9" stroke="#8f352f" strokeWidth="2" />
              <text x="120" y="12" fontSize="9.5" fill="#1c1812">AC (As-of {evmReport.asOfPeriodLabel})</text>
            </g>
          </svg>
        </div>
      </section>
    </div>
  );
}
