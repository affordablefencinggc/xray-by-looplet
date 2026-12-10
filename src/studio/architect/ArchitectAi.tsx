import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getMaterialAiStatus } from "../materialAiTransport";
import { AI_OFF_MESSAGE, isProjectAiOff, subscribeAiPrivacy } from "../aiPrivacy";
import { NumberField } from "./ArchitectInspector";
import { requestLayout } from "./layoutTransport";
import { AI_OPENING_TYPES, validateLayoutProposal, type AiOpeningType, type LayoutRequest } from "./layoutAi";
import { uuid, type ArchitectProject } from "./model";
import { primitives } from "./drawing";
import { DrawingPrimitives } from "./DrawingPrimitives";
import { drawingBounds } from "./sheets";
import { layoutChanges } from "./layoutDiff";
import "./layoutDiff.css";

type ProjectScoped<T> = { projectId: string; value: T };
type ArchitectAiOperation = { projectId: string; generation: number };
type ArchitectAiProposal = {
  projectId: string;
  request: LayoutRequest;
  raw: unknown;
  design: ArchitectProject;
  assumptions: string[];
  model: string;
};

/** Do not render project-local async state until it belongs to the current Design project. */
export function architectAiScopedStateForProject<T extends { projectId: string }>(
  value: T | null,
  projectId: string,
): T | null {
  return value?.projectId === projectId ? value : null;
}

/** A response may change UI state only while both its project and generation still match. */
export function architectAiOperationIsCurrent(
  operation: ArchitectAiOperation,
  projectId: string,
  generation: number,
): boolean {
  return operation.projectId === projectId && operation.generation === generation;
}

/** Applying is allowed only for a proposal whose request and stored state belong to this project. */
export function architectAiProposalCanApply<T extends { projectId: string; request: { projectId: string } }>(
  proposal: T | null,
  projectId: string,
): proposal is T {
  return proposal !== null && proposal.projectId === projectId && proposal.request.projectId === projectId;
}

/** What the person sees after pressing Cancel: the request was stopped and nothing was changed. */
export const AI_LAYOUT_CANCELLED = "AI layout cancelled. Your design is unchanged.";

export function ArchitectAi({
  project: p,
  levelId,
  onChange,
}: {
  project: ArchitectProject;
  levelId: string;
  onChange: (p: ArchitectProject) => boolean;
}) {
  const [brief, setBrief] = useState(
      "A compact studio with a workshop, kitchenette and accessible entrance. Explain any unresolved circulation and egress assumptions.",
    ),
    [width, setWidth] = useState(9000),
    [depth, setDepth] = useState(6000),
    [preferredOpeningType, setPreferredOpeningType] = useState<AiOpeningType | "">(""),
    [status, setStatus] = useState("Checking AI provider…"),
    [available, setAvailable] = useState(false),
    [activeRun, setActiveRun] = useState<ArchitectAiOperation | null>(null),
    [error, setError] = useState<ProjectScoped<string> | null>(null),
    [proposal, setProposal] = useState<ArchitectAiProposal | null>(null),
    abort = useRef<AbortController | null>(null),
    latest = useRef(p),
    operationGeneration = useRef(0);
  latest.current = p;
  const aiOff = useSyncExternalStore(
    subscribeAiPrivacy,
    () => isProjectAiOff(p.id),
    () => false,
  );

  // ArchitectWorkspace keeps the project surface hidden during restoration. This local boundary
  // also clears and aborts the AI pane itself, so a late Project A response cannot appear in B.
  useEffect(() => {
    abort.current?.abort();
    operationGeneration.current += 1;
    setProposal(null);
    setError(null);
    setActiveRun(null);
    return () => {
      abort.current?.abort();
      operationGeneration.current += 1;
    };
  }, [p.id]);

  useEffect(() => {
    let active = true;
    if (aiOff) {
      setAvailable(false);
      setStatus(AI_OFF_MESSAGE);
      return () => {
        active = false;
        abort.current?.abort();
      };
    }
    getMaterialAiStatus(p.id)
      .then((s) => {
        if (!active) return;
        setAvailable(s.available);
        setStatus(s.message);
      })
      .catch(() => {
        if (active) setStatus("AI provider unavailable. Configure it in the Live assistant settings.");
      });
    return () => {
      active = false;
      abort.current?.abort();
    };
  }, [p.id, aiOff]);
  const activeProposal = architectAiScopedStateForProject(proposal, p.id);
  const activeError = architectAiScopedStateForProject(error, p.id);
  const activeOperation = architectAiScopedStateForProject(activeRun, p.id);
  const busy = activeOperation !== null;
  const items = activeProposal ? primitives(activeProposal.design, levelId) : [],
    // The authored design for this level, drawn beside the proposal on the same extents so the two compare directly (X-07).
    currentItems = activeProposal ? primitives(p, levelId) : [],
    b = drawingBounds([...items, ...currentItems]),
    viewBox = `${b.min[0] - 500} ${b.min[1] - 500} ${b.max[0] - b.min[0] + 1000} ${b.max[1] - b.min[1] + 1000}`;
  // X-07: the two drawings overlaid, matched by position: what the proposal keeps, removes and adds on this level.
  const changes = activeProposal ? layoutChanges(p, activeProposal.design, levelId) : null;
  return (
    <div className="arch-ai">
      <div>
        <span className="kicker">REVIEWED LAYOUT PROPOSALS</span>
        <h2>Describe the space. Review the design.</h2>
        <p className="arch-note">
          Gemini receives only this brief and envelope dimensions when you click Generate. It
          proposes a replacement for the selected level. Other levels remain intact.
        </p>
        <label className="arch-field">
          Design brief
          <textarea
            value={brief}
            maxLength={4000}
            rows={5}
            onChange={(e) => setBrief(e.target.value)}
          />
        </label>
        <div className="arch-field-pair">
          <NumberField label="Envelope width mm" value={width} onCommit={setWidth} />
          <NumberField label="Envelope depth mm" value={depth} onCommit={setDepth} />
        </div>
        <label className="arch-field">
          Preferred opening type (optional)
          <select
            aria-label="Preferred opening type"
            value={preferredOpeningType}
            onChange={(e) => setPreferredOpeningType((e.target.value || "") as AiOpeningType | "")}
          >
            <option value="">Auto from design brief</option>
            {AI_OPENING_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </label>
        <p className="arch-note">{status}</p>
        <div className="arch-button-row">
          <button
            disabled={!available || busy || aiOff}
            onClick={async () => {
              // An old rendered button may fire after its parent starts changing projects.
              // Capture nothing from it unless this component still represents that project.
              if (latest.current.id !== p.id) return;
              if (isProjectAiOff(p.id)) {
                setError({ projectId: p.id, value: AI_OFF_MESSAGE });
                return;
              }
              const operation: ArchitectAiOperation = {
                projectId: p.id,
                generation: ++operationGeneration.current,
              };
              setError(null);
              setProposal(null);
              setActiveRun(operation);
              abort.current?.abort();
              const controller = new AbortController();
              abort.current = controller;
              try {
                const request: LayoutRequest = {
                  schema: "xray.architect-ai-request/v1",
                  requestId: uuid(),
                  projectId: p.id,
                  designRevision: p.revision,
                  levelId,
                  width,
                  depth,
                  height: p.levels.find((l) => l.id === levelId)!.height,
                  brief,
                  ...(preferredOpeningType ? { preferredOpeningType } : {}),
                };
                const run = await requestLayout(request, controller.signal);
                if (!architectAiOperationIsCurrent(operation, latest.current.id, operationGeneration.current)) return;
                const checked = validateLayoutProposal(latest.current, request, run.result);
                if (!architectAiOperationIsCurrent(operation, latest.current.id, operationGeneration.current)) return;
                setProposal({
                  projectId: operation.projectId,
                  request,
                  raw: run.result,
                  design: checked.project,
                  assumptions: checked.result.assumptions,
                  model: run.model,
                });
              } catch (e) {
                if (!architectAiOperationIsCurrent(operation, latest.current.id, operationGeneration.current)) return;
                setError({ projectId: operation.projectId, value: controller.signal.aborted ? AI_LAYOUT_CANCELLED : e instanceof Error ? e.message : String(e) });
              } finally {
                if (architectAiOperationIsCurrent(operation, latest.current.id, operationGeneration.current))
                  setActiveRun(null);
              }
            }}
          >
            {busy ? "Generating and validating…" : "Generate AI proposal"}
          </button>
          {busy && <button onClick={() => {
            if (activeOperation && architectAiOperationIsCurrent(activeOperation, latest.current.id, operationGeneration.current))
              abort.current?.abort();
          }}>Cancel</button>}
        </div>
        {activeError && (
          <div className="arch-error" role="alert">
            {activeError.value}
          </div>
        )}
        <p className="arch-note">
          Validation checks model identities, footprint bounds, closed rooms and hosted openings. It
          does not certify building-code compliance, structural safety, accessibility or fire
          egress.
        </p>
      </div>
      <div className="arch-ai-review">
        {activeProposal ? (
          <>
            <h2>Review before applying</h2>
            <p>
              {activeProposal.model} · {activeProposal.design.walls.filter((w) => w.levelId === levelId).length}{" "}
              walls
            </p>
            <div className="arch-ai-compare">
              <figure>
                <figcaption>
                  Current design, unchanged · {p.walls.filter((w) => w.levelId === levelId).length} walls
                </figcaption>
                <svg role="img" aria-label="Current design for this level, unchanged" viewBox={viewBox}>
                  <DrawingPrimitives items={currentItems} />
                </svg>
              </figure>
              <figure>
                <figcaption>Proposed replacement for this level</figcaption>
                <svg role="img" aria-label="AI layout proposal preview" viewBox={viewBox}>
                  <DrawingPrimitives items={items} />
                </svg>
              </figure>
            </div>
            {changes && (
              <figure className="arch-ai-changes" data-layout-changes={changes.summary}>
                <figcaption><strong>Changes on this level:</strong> {changes.summary} Green is added, red dashed is removed, the rest is kept as it is.</figcaption>
                <svg role="img" aria-label="Changes on this level: kept, removed and added" viewBox={viewBox}>
                  <DrawingPrimitives items={changes.items} />
                </svg>
              </figure>
            )}
            <ul>
              {activeProposal.assumptions.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
            <button
              onClick={() => {
                if (!architectAiProposalCanApply(activeProposal, latest.current.id)) return;
                try {
                  const checked = validateLayoutProposal(latest.current, activeProposal.request, activeProposal.raw);
                  if (!architectAiProposalCanApply(activeProposal, latest.current.id)) return;
                  if (onChange(checked.project)) setProposal(null);
                } catch (e) {
                  if (!architectAiProposalCanApply(activeProposal, latest.current.id)) return;
                  setError({ projectId: latest.current.id, value: String(e) });
                }
              }}
            >
              Apply reviewed proposal to this level
            </button>
            <button onClick={() => {
              if (architectAiProposalCanApply(activeProposal, latest.current.id)) setProposal(null);
            }}>Discard</button>
          </>
        ) : (
          <div className="arch-empty">
            <h3>Your proposal appears here</h3>
            <p>Nothing changes until you review and apply it.</p>
          </div>
        )}
      </div>
    </div>
  );
}
