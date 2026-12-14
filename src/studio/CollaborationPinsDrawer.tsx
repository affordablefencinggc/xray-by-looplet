import { useState } from "react";
import { Check, Copy, Download, MapPin, MessageSquare, RotateCcw, Send, Trash2, X, XCircle } from "lucide-react";
import {
  addPinComment,
  buildClientDemoSummary,
  decideCollaborationPin,
  exportPinsBundleJson,
  filterCollaborationPins,
  pinCounts,
  reopenCollaborationPin,
  type CollaborationPin,
  type PinCategory,
  type PinStatus,
} from "./collaborationPins";
import "./collaborationPins.css";

export function PinDropComposerModal({
  surfaceLabel,
  defaultTitle,
  onSubmit,
  onCancel,
}: {
  surfaceLabel: string;
  defaultTitle?: string;
  onSubmit: (data: {
    title: string;
    note: string;
    category: PinCategory;
    author: string;
    assignee: string;
    shareWithClient: boolean;
  }) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(defaultTitle ?? "");
  const [note, setNote] = useState("");
  const [category, setCategory] = useState<PinCategory>("review");
  const [author, setAuthor] = useState("Daniel");
  const [assignee, setAssignee] = useState("");
  const [shareWithClient, setShareWithClient] = useState(false);
  const [shareTouched, setShareTouched] = useState(false);

  return (
    <form
      className="collab-drop-modal"
      data-testid="collab-drop-modal"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        onSubmit({ title, note, category, author, assignee, shareWithClient });
      }}
    >
      <h3><MapPin size={16} /> Drop Approval Tag · {surfaceLabel}</h3>
      <label>
        Tag title
        <input
          type="text"
          data-testid="collab-drop-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Confirm entry door swing or soffit finish"
          required
          autoFocus
          maxLength={140}
        />
      </label>
      <label>
        Category
        <select
          data-testid="collab-drop-category"
          value={category}
          onChange={(e) => {
            const nextCat = e.target.value as PinCategory;
            setCategory(nextCat);
            if (!shareTouched) {
              setShareWithClient(nextCat === "client-approval");
            }
          }}
        >
          <option value="review">Staff review (internal)</option>
          <option value="client-approval">Client approval</option>
          <option value="variation">Variation / change</option>
          <option value="rfi">RFI / question</option>
          <option value="defect">Defect / snag</option>
        </select>
      </label>
      <label>
        Assigned to (staff or client)
        <input
          type="text"
          data-testid="collab-drop-assignee"
          value={assignee}
          onChange={(e) => setAssignee(e.target.value)}
          placeholder="e.g. Eric / Client Sarah"
          maxLength={80}
        />
      </label>
      <label>
        Your name
        <input
          type="text"
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          maxLength={80}
        />
      </label>
      <label>
        Note / question (optional)
        <textarea
          rows={2}
          data-testid="collab-drop-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Details for staff or customer sign-off…"
          maxLength={1000}
        />
      </label>
      <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <input
          type="checkbox"
          data-testid="collab-drop-client-share"
          checked={shareWithClient}
          onChange={(e) => {
            setShareTouched(true);
            setShareWithClient(e.target.checked);
          }}
        />
        Include in customer demo / approval summary ({shareWithClient ? "visible to customer" : "internal staff only"})
      </label>
      <div className="collab-drop-modal-actions">
        <button type="button" onClick={onCancel}>Cancel</button>
        <button type="submit" data-testid="collab-drop-save">Drop tag</button>
      </div>
    </form>
  );
}

type Props = {
  projectId: string;
  projectName: string;
  pins: readonly CollaborationPin[];
  selectedPinId: string | null;
  onSelectPin: (id: string | null) => void;
  onJumpToPin: (pin: CollaborationPin) => void;
  onSavePins: (next: CollaborationPin[], notice: string) => Promise<void>;
  onClose: () => void;
};

export function CollaborationPinsDrawer({
  projectId,
  projectName,
  pins,
  selectedPinId,
  onSelectPin,
  onJumpToPin,
  onSavePins,
  onClose,
}: Props) {
  const [statusFilter, setStatusFilter] = useState<"all" | PinStatus>("all");
  const [clientOnly, setClientOnly] = useState(false);
  const [reviewerName, setReviewerName] = useState("Daniel");
  const [commentText, setCommentText] = useState("");
  const [commentRole, setCommentRole] = useState<"staff" | "client">("staff");
  const [decisionNote, setDecisionNote] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const counts = pinCounts(pins);
  const visible = filterCollaborationPins(pins, statusFilter, clientOnly);
  const activePin = pins.find((p) => p.id === selectedPinId) ?? visible[0] ?? null;

  async function handleComment(pin: CollaborationPin) {
    if (!commentText.trim()) return;
    try {
      const updated = addPinComment(pin, {
        author: reviewerName.trim() || (commentRole === "client" ? "Client" : "Staff"),
        role: commentRole,
        text: commentText,
      });
      await onSavePins(
        pins.map((p) => (p.id === pin.id ? updated : p)),
        `Added comment on Tag #${pin.number}.`,
      );
      setCommentText("");
      setNotice(`Posted comment on Tag #${pin.number}.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not add comment.");
    }
  }

  async function handleDecision(pin: CollaborationPin, status: "approved" | "denied") {
    try {
      const updated = decideCollaborationPin(pin, {
        status,
        by: reviewerName.trim() || "Reviewer",
        note: decisionNote,
      });
      await onSavePins(
        pins.map((p) => (p.id === pin.id ? updated : p)),
        `Tag #${pin.number} marked ${status.toUpperCase()} by ${updated.decision?.by}.`,
      );
      setDecisionNote("");
      setNotice(`Tag #${pin.number} ${status} by ${updated.decision?.by}.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not record decision.");
    }
  }

  async function handleReopen(pin: CollaborationPin) {
    const updated = reopenCollaborationPin(pin, reviewerName.trim() || "Staff");
    await onSavePins(
      pins.map((p) => (p.id === pin.id ? updated : p)),
      `Reopened Tag #${pin.number}.`,
    );
    setNotice(`Tag #${pin.number} reopened as Pending.`);
  }

  async function handleDelete(pin: CollaborationPin) {
    const next = pins.filter((p) => p.id !== pin.id);
    await onSavePins(next, `Deleted Tag #${pin.number}.`);
    if (selectedPinId === pin.id) onSelectPin(null);
    setNotice(`Deleted Tag #${pin.number}.`);
  }

  function handleExportJson() {
    const json = exportPinsBundleJson(projectId, projectName, pins);
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(projectName || "xray-project").replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase()}-approval-tags.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Exported approval tags review bundle (.json).");
  }

  async function handleCopySummary() {
    const text = buildClientDemoSummary(projectName, clientOnly ? visible : pins);
    try {
      await navigator.clipboard?.writeText(text);
      setNotice("Copied staff/client review summary to clipboard.");
    } catch {
      setNotice("Summary prepared (clipboard permission unavailable).");
    }
  }

  return (
    <aside className="collab-pins-drawer" data-testid="collab-pins-drawer" aria-label="Approval tags and comments">
      <header className="collab-pins-header">
        <div>
          <h3><MapPin size={15} /> Approval Tags ({counts.total})</h3>
          <p className="collab-pins-sub">
            {counts.pending} pending · {counts.approved} approved · {counts.denied} denied
          </p>
        </div>
        <button type="button" className="collab-close-btn" aria-label="Close approval tags" onClick={onClose}>
          <X size={16} />
        </button>
      </header>

      <div className="collab-filters" role="group" aria-label="Filter approval tags">
        {(["all", "pending", "approved", "denied"] as const).map((st) => (
          <button
            key={st}
            type="button"
            data-testid={`collab-filter-${st}`}
            aria-pressed={statusFilter === st}
            onClick={() => setStatusFilter(st)}
          >
            {st === "all" ? `All (${counts.total})` : st === "pending" ? `Pending (${counts.pending})` : st === "approved" ? `Approved (${counts.approved})` : `Denied (${counts.denied})`}
          </button>
        ))}
        <label className="collab-client-toggle">
          <input type="checkbox" checked={clientOnly} onChange={(e) => setClientOnly(e.target.checked)} />
          Client demo ({counts.clientDemo})
        </label>
      </div>

      <div className="collab-share-row">
        <label className="collab-reviewer-field">
          Your name
          <input
            type="text"
            data-testid="collab-reviewer-name"
            value={reviewerName}
            onChange={(e) => setReviewerName(e.target.value)}
            placeholder="Reviewer / staff name"
            maxLength={80}
          />
        </label>
        <button type="button" data-testid="collab-copy-summary" onClick={() => void handleCopySummary()}>
          <Copy size={13} /> Copy client summary
        </button>
        <button type="button" data-testid="collab-export-json" onClick={handleExportJson} disabled={pins.length === 0}>
          <Download size={13} /> Export JSON
        </button>
      </div>

      {notice && <p className="collab-notice" role="status" data-testid="collab-notice">{notice}</p>}

      <div className="collab-pins-list" data-testid="collab-pins-list">
        {visible.length === 0 ? (
          <p className="collab-empty">No tags match this filter. Click &ldquo;Drop tag&rdquo; and click anywhere on the 2D plan or 3D model to pin a staff note or client approval item.</p>
        ) : (
          visible.map((pin) => {
            const expanded = activePin?.id === pin.id;
            return (
              <article
                key={pin.id}
                className={`collab-pin-card is-${pin.status}${expanded ? " is-selected" : ""}`}
                data-testid={`collab-pin-card-${pin.number}`}
              >
                <div className="collab-pin-card-head" onClick={() => onSelectPin(pin.id)}>
                  <span className={`collab-pin-num is-${pin.status}`}>#{pin.number}</span>
                  <div className="collab-pin-meta">
                    <strong>{pin.title}</strong>
                    <span>
                      {pin.surface === "3d-model" ? "3D Model" : "2D Plan"} · {pin.category}
                      {pin.assignee ? ` · → ${pin.assignee}` : ""}
                      {pin.shareWithClient ? " · Client demo" : ""}
                    </span>
                  </div>
                  <span className={`collab-status-pill is-${pin.status}`}>{pin.status}</span>
                </div>

                {expanded && (
                  <div className="collab-pin-body">
                    <div className="collab-pin-jump-row">
                      <button type="button" data-testid={`collab-jump-${pin.number}`} onClick={() => onJumpToPin(pin)}>
                        <MapPin size={13} /> Jump to pin
                      </button>
                      <button type="button" className="collab-del-btn" onClick={() => void handleDelete(pin)}>
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>

                    {pin.decision && (
                      <div className={`collab-decision-banner is-${pin.decision.status}`} data-testid={`collab-decision-${pin.number}`}>
                        <strong>{pin.decision.status === "approved" ? "Approved" : "Denied"} by {pin.decision.by}</strong>
                        <span>{new Date(pin.decision.at).toLocaleString()}</span>
                        {pin.decision.note && <p>{pin.decision.note}</p>}
                      </div>
                    )}

                    <div className="collab-decision-controls">
                      <input
                        type="text"
                        data-testid={`collab-decision-note-${pin.number}`}
                        value={decisionNote}
                        onChange={(e) => setDecisionNote(e.target.value)}
                        placeholder="Approval/denial note (optional)"
                        maxLength={500}
                      />
                      <div className="collab-decision-buttons">
                        <button
                          type="button"
                          className="collab-approve-btn"
                          data-testid={`collab-approve-${pin.number}`}
                          onClick={() => void handleDecision(pin, "approved")}
                        >
                          <Check size={14} /> Approve
                        </button>
                        <button
                          type="button"
                          className="collab-deny-btn"
                          data-testid={`collab-deny-${pin.number}`}
                          onClick={() => void handleDecision(pin, "denied")}
                        >
                          <XCircle size={14} /> Deny
                        </button>
                        {pin.status !== "pending" && (
                          <button type="button" onClick={() => void handleReopen(pin)}>
                            <RotateCcw size={13} /> Reopen
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="collab-comments">
                      <h4><MessageSquare size={12} /> Thread ({pin.comments.length})</h4>
                      {pin.comments.map((c) => (
                        <div key={c.id} className={`collab-comment is-${c.role}`}>
                          <div className="collab-comment-meta">
                            <strong>{c.author}</strong> <span>({c.role})</span> · {new Date(c.at).toLocaleTimeString()}
                          </div>
                          <p>{c.text}</p>
                        </div>
                      ))}
                      <form
                        className="collab-comment-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleComment(pin);
                        }}
                      >
                        <select
                          aria-label="Commenter role"
                          value={commentRole}
                          onChange={(e) => setCommentRole(e.target.value as "staff" | "client")}
                        >
                          <option value="staff">Staff</option>
                          <option value="client">Client</option>
                        </select>
                        <input
                          type="text"
                          data-testid={`collab-comment-input-${pin.number}`}
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          placeholder="Reply to staff or client…"
                          maxLength={1000}
                        />
                        <button type="submit" data-testid={`collab-comment-send-${pin.number}`} aria-label="Send comment">
                          <Send size={13} />
                        </button>
                      </form>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </aside>
  );
}
