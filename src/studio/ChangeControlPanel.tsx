import { useState } from "react";
import {
  addReviewComment,
  buildSelectivePackage,
  compareRevisions,
  createConflictEnvelope,
  isConstructionIssue,
  resolveConflict,
  transitionApprovalStage,
  type ConflictEnvelope,
  type ReviewComment,
  type StageRecord,
} from "./changeControl";

const BASELINE = { revision: 1, objects: { "W-1": "4000mm" }, quantities: { "Boundary fence": 4 }, documents: ["A101.pdf"], rates: { "POST-65": 45 } };
const CURRENT = { revision: 2, objects: { "W-1": "4500mm", "W-2": "2000mm" }, quantities: { "Boundary fence": 4.5 }, documents: ["A101.pdf", "A102.pdf"], rates: { "POST-65": 48 } };
const PACKAGE_CANDIDATES = [
  { id: "doc-plan", label: "Site Plan A101", kind: "document" as const },
  { id: "doc-internal", label: "Internal Margin Notes", kind: "document" as const },
  { id: "rate-private", label: "Supplier Rebate Sheet", kind: "private-rate" as const },
];
const COMMENTS_KEY = "xray.review-comments.v1";

function loadComments(): readonly ReviewComment[] {
  try {
    const raw = localStorage.getItem(COMMENTS_KEY);
    return raw ? (JSON.parse(raw) as ReviewComment[]) : [];
  } catch {
    return [];
  }
}

export function ChangeControlPanel() {
  const [changes, setChanges] = useState<ReturnType<typeof compareRevisions> | null>(null);
  const [includePrivateRates, setIncludePrivateRates] = useState(false);
  const pkg = buildSelectivePackage(PACKAGE_CANDIDATES, {
    includePrivateRates,
    selectedIds: ["doc-plan", "rate-private"],
  });

  const [comments, setComments] = useState<readonly ReviewComment[]>(() => loadComments());
  const [author, setAuthor] = useState("Lead Estimator");
  const [body, setBody] = useState("");

  const [conflict, setConflict] = useState<ConflictEnvelope<{ lengthMm: number }>>(() =>
    createConflictEnvelope(
      "conflict-1",
      1,
      { revision: 2, author: "Alice", payload: { lengthMm: 4200 } },
      { revision: 2, author: "Bob", payload: { lengthMm: 4500 } },
    ),
  );

  const [stageRecord, setStageRecord] = useState<StageRecord>({
    documentId: "SHEET-01",
    stage: "wip",
    updatedBy: "Drafter",
    updatedAt: "2026-12-06T00:00:00Z",
  });
  const [stageError, setStageError] = useState("");

  const postComment = () => {
    const next = addReviewComment(comments, { author, revision: 2, decision: "approved", body });
    setComments(next);
    setBody("");
    try { localStorage.setItem(COMMENTS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };

  const tryStage = (nextStage: StageRecord["stage"], actor: string) => {
    const res = transitionApprovalStage(stageRecord, nextStage, actor);
    if (!res.ok) {
      setStageError(res.error);
    } else {
      setStageError("");
      setStageRecord(res.record);
    }
  };

  return (
    <div className="change-control-panel" data-change-control-panel="true">
      <h3>Change comparison (V-02)</h3>
      <div className="settings-actions">
        <button type="button" className="pill" onClick={() => setChanges(compareRevisions(BASELINE, CURRENT))}>
          Compare Rev 1 vs Rev 2
        </button>
      </div>
      {changes && (
        <ul data-change-comparison-count={changes.length}>
          {changes.map((c) => (
            <li key={`${c.domain}-${c.id}`}>
              [{c.domain}] {c.id}: {c.kind} ({String(c.before ?? "none")} -&gt; {String(c.after ?? "none")})
            </li>
          ))}
        </ul>
      )}

      <h3>Selective package review (V-04)</h3>
      <label>
        <input
          type="checkbox"
          checked={includePrivateRates}
          onChange={(e) => setIncludePrivateRates(e.target.checked)}
        />
        Include private supplier rates
      </label>
      <p role="status" data-package-included={pkg.included.length} data-package-excluded={pkg.excluded.length}>
        Package includes {pkg.included.length} item(s); excludes {pkg.excluded.length} item(s) ({pkg.excluded.map((e) => `${e.label}: ${e.reason}`).join("; ")}).
      </p>

      <h3>Review comments &amp; decisions (V-09)</h3>
      <div className="settings-actions">
        <label>
          Reviewer
          <input aria-label="Review comment author" value={author} onChange={(e) => setAuthor(e.target.value)} />
        </label>
        <label>
          Decision note
          <input aria-label="Review decision note" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Verified quantities against A102" />
        </label>
        <button type="button" className="pill" disabled={!author.trim() || !body.trim()} onClick={postComment}>
          Record approval comment
        </button>
      </div>
      {comments.length > 0 && (
        <ul data-review-comments={comments.length}>
          {comments.map((c) => (
            <li key={c.id}>
              <strong>{c.author}</strong> (Rev {c.revision}, {c.decision}): {c.body}
            </li>
          ))}
        </ul>
      )}

      <h3>Merge &amp; conflict review (V-11)</h3>
      <p role="status" data-conflict-status={conflict.resolution ? conflict.resolution.choice : "unresolved"}>
        Stored (Alice): {conflict.stored.payload.lengthMm} mm | Incoming (Bob): {conflict.incoming.payload.lengthMm} mm | Status:{" "}
        {conflict.resolution ? `Resolved (${conflict.resolution.choice} by ${conflict.resolution.resolvedBy})` : "Unresolved — both versions recoverable"}.
      </p>
      <div className="settings-actions">
        <button
          type="button"
          className="pill"
          onClick={() => setConflict(resolveConflict(conflict, "accept-incoming", "Project Manager").envelope)}
        >
          Resolve conflict (accept incoming)
        </button>
      </div>

      <h3>Approval stages &amp; issued status (V-12)</h3>
      <p role="status" data-approval-stage={stageRecord.stage} data-construction-issue={String(isConstructionIssue(stageRecord))}>
        {stageRecord.documentId}: stage <strong>{stageRecord.stage}</strong> · Construction issue: {isConstructionIssue(stageRecord) ? "Yes" : "No"}.
      </p>
      {stageError && <p role="alert" data-approval-error="true">{stageError}</p>}
      <div className="settings-actions">
        <button type="button" className="pill" onClick={() => tryStage("approved-for-construction", "Drafter")}>
          Issue for construction
        </button>
        <button type="button" className="pill" onClick={() => tryStage("review", "Checker")}>
          Submit for review
        </button>
      </div>
    </div>
  );
}
