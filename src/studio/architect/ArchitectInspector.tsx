import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useStudio } from "../store";
import {
  type ArchitectProject,
  type Layer,
  type Point,
  uuid,
  distance,
  unit,
  add,
  mul,
  defaultLayers,
  wallThickness,
  newWall,
  resolveColumnMaterialOnEdit,
} from "./model";
import { rooms, designQuantities, roofSupportWarnings, stairMetrics, timberDeckTakeoff } from "./geometry";
import { isCurvedWall, wallTrueLength } from "./curvedWall";
import { slabWallGaps } from "./slabWallGaps";
import {
  DOOR_TYPE_PRESETS,
  WINDOW_TYPE_PRESETS,
  SKYLIGHT_PRESETS,
  effectiveOpeningType,
  effectivePanelCount,
  isOpeningGlazed,
  openingHasSwing,
} from "./openingLibrary.ts";
import { FRAME_FINISHES, GLASS_STYLES, PRIVACY_SCREENS } from "../architecturalGlass";
import { AlterationPanel } from "./AlterationPanel";
import { MultiSelectionPanel, SelectAllOfKind } from "./MultiSelectionPanel";
import { TransformPanel } from "./TransformPanel";
import { roundCoordMm, shownMm } from "./displayNumbers.ts";
import {
  WALL_TYPE_PRESETS,
  detectWallPresetId,
  layersForWallPreset,
} from "./wallPresets.ts";
import { combineSelection, designObjects } from "./selection.ts";
import { describeAnchor, detachAnchors } from "./dimensionAnchors.ts";
import { DraftingEditor } from "./DraftingEditor";
import { BlocksSection } from "./BlocksSection";
import { ParametersSection } from "./ParametersSection";
import { NotesSection } from "./NotesSection";
import { curveOf } from "./draftingCurves.ts";
import { annotationHeading } from "./inspectorHeading.ts";
import { guardNumericInput, type NumericGuardOptions } from "../numericInputGuard.ts";
import "./designProblems.css";

type ArchitectInspectorDraftScope = { projectId: string; entityId: string };
type ArchitectInspectorDraftContext = {
  scope: ArchitectInspectorDraftScope;
  currentScope: { current: ArchitectInspectorDraftScope };
};
type ArchitectInspectorDraft = { scope: ArchitectInspectorDraftScope | null; text: string };

const InspectorDraftScopeContext = createContext<ArchitectInspectorDraftContext | null>(null);

/**
 * The workspace's current refusal of an edit (see designProblems.ts) and which number field asked for it, so the sentence can sit under that
 * field. The drafting banner above the workspace says the same thing, but it scrolls out of view while the person is down in the inspector.
 */
type InspectorProblemContextValue = { message: string | null; owner: string | null; claim: (owner: string | null) => void };
const InspectorProblemContext = createContext<InspectorProblemContextValue | null>(null);

/** Every in-progress inspector field is owned by one project and one selected entity. */
export function createArchitectInspectorDraftScope(
  projectId: string,
  entityId: string,
): ArchitectInspectorDraftScope {
  return { projectId, entityId };
}

/** An old input event may act only while its project and entity are still active. */
export function architectInspectorDraftScopeIsCurrent(
  draftScope: ArchitectInspectorDraftScope | null,
  currentScope: ArchitectInspectorDraftScope | null,
  activeProjectId: string,
): boolean {
  if (draftScope === null || currentScope === null) return draftScope === currentScope;
  return (
    draftScope.projectId === activeProjectId &&
    draftScope.projectId === currentScope.projectId &&
    draftScope.entityId === currentScope.entityId
  );
}

/** Hide typed source text immediately when its scoped field no longer owns the inspector. */
export function architectInspectorDraftTextForScope(
  draft: ArchitectInspectorDraft,
  value: string,
  currentScope: ArchitectInspectorDraftScope | null,
  activeProjectId: string,
): string {
  return architectInspectorDraftScopeIsCurrent(draft.scope, currentScope, activeProjectId)
    ? draft.text
    : value;
}

function InspectorDraftScopeBoundary({
  scope,
  children,
}: {
  scope: ArchitectInspectorDraftScope;
  children: ReactNode;
}) {
  const currentScope = useRef(scope);
  currentScope.current = scope;
  return (
    <InspectorDraftScopeContext.Provider value={{ scope, currentScope }}>
      {children}
    </InspectorDraftScopeContext.Provider>
  );
}

function useInspectorDraft(value: string) {
  const context = useContext(InspectorDraftScopeContext);
  const scope = context?.scope ?? null;
  const [draft, setDraft] = useState<ArchitectInspectorDraft>(() => ({ scope, text: value }));
  const isHandlerCurrent = () =>
    architectInspectorDraftScopeIsCurrent(
      scope,
      context?.currentScope.current ?? null,
      useStudio.getState().job.id,
    );
  const text = architectInspectorDraftTextForScope(
    draft,
    value,
    context?.currentScope.current ?? null,
    useStudio.getState().job.id,
  );
  useEffect(() => {
    setDraft({ scope, text: value });
  }, [value, scope?.projectId, scope?.entityId]);
  return { scope, text, setDraft, isHandlerCurrent };
}

export function NumberField({
  label,
  value,
  onCommit,
  step = 1,
  guard,
}: {
  label: string;
  value: number;
  onCommit: (n: number) => boolean | void;
  step?: number;
  guard?: Omit<NumericGuardOptions, "label">;
}) {
  const { scope, text, setDraft, isHandlerCurrent } = useInspectorDraft(String(value));
  const [guardError, setGuardError] = useState<string | null>(null);
  const fieldId = useId(), problem = useContext(InspectorProblemContext);
  const refusal = problem?.message && problem.owner === fieldId ? problem.message : null;
  const displayedProblem = guardError ?? refusal;
  // #221: Whenever an edit is rejected, restore the last valid value into the input box so the stale rejected number does not stay behind.
  useEffect(() => {
    setGuardError(null);
  }, [value, scope?.projectId, scope?.entityId]);
  useEffect(() => {
    if (refusal) {
      setDraft({ scope, text: String(value) });
    }
  }, [refusal, value, scope, setDraft]);
  return (
    <>
    <label className="arch-field">
      {label}
      <input
        type="number"
        value={text}
        step={step}
        aria-invalid={displayedProblem ? true : undefined}
        aria-describedby={displayedProblem ? fieldId + "-problem" : undefined}
        onChange={(e) => {
          if (!isHandlerCurrent()) return;
          setGuardError(null);
          setDraft({ scope, text: e.target.value });
        }}
        onBlur={(e) => {
          if (!isHandlerCurrent()) return;
          const entered = e.currentTarget.value;
          const checked = guardNumericInput(entered, { mode: "signed", ...guard, label });
          if (!checked.ok) {
            setGuardError(checked.error);
            setDraft({ scope, text: String(value) });
            return;
          }
          setGuardError(null);
          if (checked.value !== value) {
            problem?.claim(fieldId);
            const ok = onCommit(checked.value);
            if (ok === false) setDraft({ scope, text: String(value) });
          } else {
            setDraft({ scope, text: String(value) });
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
      />
    </label>
    {displayedProblem ? <p id={fieldId + "-problem"} className="arch-field-problem" role="alert">{displayedProblem} Restored {value}.</p> : null}
    </>
  );
}
export function TextField({
  label,
  value,
  onCommit,
  className,
}: {
  label: string;
  value: string;
  onCommit: (s: string) => void;
  className?: string;
}) {
  const { scope, text, setDraft, isHandlerCurrent } = useInspectorDraft(value);
  const fieldId = useId(), problem = useContext(InspectorProblemContext);
  const refusal = problem?.message && problem.owner === fieldId ? problem.message : null;
  return (
    <>
    <label className={`arch-field ${className ?? ""}`.trim()}>
      {label}
      <input
        className={className}
        value={text}
        aria-invalid={refusal ? true : undefined}
        aria-describedby={refusal ? fieldId + "-problem" : undefined}
        onChange={(e) => {
          if (!isHandlerCurrent()) return;
          setDraft({ scope, text: e.target.value });
        }}
        onBlur={(e) => {
          if (!isHandlerCurrent()) return;
          const committed = e.currentTarget.value.trim();
          if (committed !== value) { problem?.claim(fieldId); onCommit(committed); }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
      />
    </label>
    {refusal ? <p id={fieldId + "-problem"} className="arch-field-problem">{refusal}</p> : null}
    </>
  );
}
export function ArchitectInspector({
  project,
  selected,
  levelId,
  onChange,
  onSelect,
  onDelete,
  problem = null,
  onProblem,
  selection,
  onSelection,
  deleteRequest = 0,
  noteTool,
}: {
  project: ArchitectProject;
  selected: string | null;
  levelId: string;
  onChange: (p: ArchitectProject) => boolean;
  onSelect: (id: string | null) => void;
  onDelete: () => void;
  /** The workspace's current refusal of an edit, in words, or null. Shown under the number field the person was editing. */
  problem?: string | null;
  /** Report a client-side field refusal (such as negative wall length, #222) without mutating the design. */
  onProblem?: (message: string) => void;
  /** C-07: every selected object when there are several; `selected` is the one object when there is exactly one. */
  selection?: readonly string[];
  onSelection?: (ids: string[]) => void;
  /** Counts up each time Delete is pressed on the plan with several objects selected. */
  deleteRequest?: number;
  /** C-12 (c): the Note tool in the workspace: whether it is chosen, and where the Notes panel reports the words typed in it. */
  noteTool?: { armed: boolean; onDraft: (draft: { text: string; height: string }) => void };
}) {
  const [problemOwner, setProblemOwner] = useState<string | null>(null);
  const picked = selection ?? (selected ? [selected] : []), many = picked.length > 1;
  const p = project,
    w = p.walls.find((w) => w.id === selected),
    o = p.openings.find((o) => o.id === selected),
    slab = p.slabs.find((s) => s.id === selected),
    roof = p.roofs.find((r) => r.id === selected),
    line = p.lines.find((l) => l.id === selected),
    circle = p.circles.find((c) => c.id === selected),
    grid = p.grids.find((g) => g.id === selected),
    dimension = p.dimensions.find((d) => d.id === selected),
    freeDimension = (p.freeDimensions ?? []).find((d) => d.id === selected),
    arc = p.arcs.find((a) => a.id === selected),
    curve = curveOf(p, selected),
    block = (p.blockInstances ?? []).find((i) => i.id === selected),
    skylight = (p.skylights ?? []).find((s) => s.id === selected),
    stair = (p.stairs ?? []).find((s) => s.id === selected),
    elevator = (p.elevators ?? []).find((e) => e.id === selected),
    column = (p.columns ?? []).find((c) => c.id === selected),
    beam = (p.beams ?? []).find((b) => b.id === selected),
    balustrade = (p.balustrades ?? []).find((b) => b.id === selected),
    servicePoint = (p.servicePoints ?? []).find((sp) => sp.id === selected),
    room = rooms(p, levelId).find((r) => r.id === selected),
    level = p.levels.find((l) => l.id === levelId) ?? p.levels[0]!,
    roofWarnings = roofSupportWarnings(p);
  const change = (key: keyof ArchitectProject, id: string, patch: Record<string, unknown>) => {
    const next = structuredClone(p),
      list = next[key] as { id: string }[];
    Object.assign(
      list.find((e) => e.id === id)!,
      patch,
    );
    return onChange(next);
  };
  const entity = w ?? o ?? slab ?? roof ?? skylight ?? stair ?? elevator ?? column ?? beam ?? balustrade ?? servicePoint ?? line ?? circle ?? grid ?? dimension ?? freeDimension ?? arc ?? block ?? curve?.object;
  const draftScope = createArchitectInspectorDraftScope(
    p.id,
    entity?.id ?? room?.id ?? "design-settings:" + level.id,
  );
  const objects = designObjects(p);
  const layers = (w?.layers ?? []).map((l, i) => (
    <div className="arch-layer" key={l.id}>
      <div className="arch-layer-heading">
        <b>
          {i + 1}. {l.name}
        </b>
        <button
          onClick={() => change("walls", w!.id, { layers: w!.layers.filter((x) => x.id !== l.id) })}
          disabled={w!.layers.length === 1}
          aria-label={"Remove layer " + l.name}
        >
          ×
        </button>
      </div>
      <TextField label="Layer name" value={l.name} onCommit={(v) => editLayer(l.id, { name: v })} />
      <NumberField
        label="Thickness mm"
        value={l.thickness}
        guard={{ mode: "positive", unit: "mm" }}
        onCommit={(v) => editLayer(l.id, { thickness: v })}
      />
      <label className="arch-field">
        Layer calculation
        <select
          value={l.kind}
          onChange={(e) => editLayer(l.id, { kind: e.target.value as Layer["kind"] })}
        >
          <option value="solid">Continuous material</option>
          <option value="assembly">Assembly / contents unresolved</option>
          <option value="void">Cavity / no material</option>
        </select>
      </label>
      <label className="arch-field">
        Material hatch
        <select
          value={l.hatch}
          onChange={(e) => editLayer(l.id, { hatch: e.target.value as Layer["hatch"] })}
        >
          {["brick", "concrete", "timber", "insulation", "glass", "none"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <TextField
        label="Specification / supplier reference"
        value={l.supplierReference}
        onCommit={(v) => editLayer(l.id, { supplierReference: v })}
      />
      <TextField
        label="Rate revision"
        value={l.rateRevision}
        onCommit={(v) => editLayer(l.id, { rateRevision: v })}
      />
      <NumberField
        label="Rate per m² (0 = unknown)"
        value={l.rateM2 ?? 0}
        step={0.01}
        guard={{ mode: "nonnegative", max: 1e7 }}
        onCommit={(v) => editLayer(l.id, { rateM2: v === 0 ? null : v })}
      />
      <NumberField
        label="Specified density kg/m³ (0 = unknown)"
        value={l.densityKgM3 ?? 0}
        guard={{ mode: "nonnegative" }}
        onCommit={(v) => editLayer(l.id, { densityKgM3: v === 0 ? null : v })}
      />
      <NumberField
        label="Waste allowance %"
        value={l.wastePercent}
        step={0.1}
        guard={{ mode: "nonnegative", max: 100, unit: "%" }}
        onCommit={(v) => editLayer(l.id, { wastePercent: v })}
      />
    </div>
  ));
  function editLayer(id: string, patch: Partial<Layer>) {
    if (w)
      change("walls", w.id, {
        layers: w.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      });
  }
  return (
    <InspectorDraftScopeBoundary scope={draftScope}>
      <InspectorProblemContext.Provider value={{ message: problem, owner: problemOwner, claim: setProblemOwner }}>
      <aside className="arch-inspector">
      {problem && (
        <div
          className="arch-field-problem"
          role="alert"
          data-testid="inspector-problem-banner"
          style={{
            marginBottom: "8px",
            padding: "8px 10px",
            borderRadius: "8px",
            border: "1px solid #c54834",
            background: "#fff2ef",
            color: "#7f1d1d",
            fontSize: "0.82rem",
          }}
        >
          {problem}
        </div>
      )}
      <AlterationPanel project={p} selected={selected} onChange={onChange} onSelect={onSelect} />
      <header>
        <span className="kicker">PARAMETRIC INSPECTOR</span>
        <h2>
          {many ? `${picked.length} objects selected` : w?.name ??
            o?.tag ??
            slab?.name ??
            roof?.name ??
            (skylight ? `Skylight ${skylight.tag}` : null) ??
            stair?.name ??
            (elevator ? `${elevator.tag} · ${elevator.name}` : null) ??
            column?.name ??
            beam?.name ??
            balustrade?.name ??
            (line
              ? "Reference line"
              : circle
                ? "Reference circle"
                : grid
                  ? "Grid " + grid.label
                  : (curve?.heading ?? annotationHeading(p, selected) ?? room?.name ?? "Design settings"))}
        </h2>
        {entity && (
          <small>
            Revision {entity.revision} · stable ID {entity.id.slice(0, 8)}
          </small>
        )}
      </header>
      {selected && (
        <button className="arch-secondary" onClick={() => onSelect(null)}>
          Clear selection
        </button>
      )}
      {onSelection && <SelectAllOfKind project={p} levelId={levelId} selection={picked} onSelection={onSelection} />}
      {many && onSelection && <MultiSelectionPanel project={p} ids={picked} onChange={onChange} onSelection={onSelection} deleteRequest={deleteRequest} />}
      {onSelection && picked.length > 0 && <TransformPanel project={p} ids={picked} onChange={onChange} onSelection={onSelection} />}
      <BlocksSection part="object" project={p} selection={picked} levelId={levelId} onChange={onChange} onSelection={onSelection} />
      <ParametersSection part="object" project={p} selection={picked} levelId={levelId} onChange={onChange} onSelection={onSelection} />
      {w && (
        <>
          <TextField
            label="Wall name"
            value={w.name}
            onCommit={(v) => change("walls", w.id, { name: v })}
          />
          <label className="arch-field">
            Wall type preset
            <select
              aria-label="Wall type preset"
              data-testid="wall-preset-select"
              value={detectWallPresetId(w.layers)}
              onChange={(e) => {
                if (e.target.value !== "custom") {
                  change("walls", w.id, { layers: layersForWallPreset(e.target.value) });
                }
              }}
            >
              {WALL_TYPE_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
              <option value="custom">Custom ({roundCoordMm(wallThickness(w))} mm)</option>
            </select>
          </label>
          <div className="arch-field-pair">
            <NumberField
              label="Start X mm"
              value={roundCoordMm(w.a[0])}
              step={0.1}
              onCommit={(v) => change("walls", w.id, { a: [roundCoordMm(v), w.a[1]] })}
            />
            <NumberField
              label="Start Y mm"
              value={roundCoordMm(w.a[1])}
              step={0.1}
              onCommit={(v) => change("walls", w.id, { a: [w.a[0], roundCoordMm(v)] })}
            />
            <NumberField
              label="End X mm"
              value={roundCoordMm(w.b[0])}
              step={0.1}
              onCommit={(v) => change("walls", w.id, { b: [roundCoordMm(v), w.b[1]] })}
            />
            <NumberField
              label="End Y mm"
              value={roundCoordMm(w.b[1])}
              step={0.1}
              onCommit={(v) => change("walls", w.id, { b: [w.b[0], roundCoordMm(v)] })}
            />
          </div>
          <NumberField
            label="Wall length mm"
            value={roundCoordMm(distance(w.a, w.b))}
            step={0.1}
            guard={{ mode: "positive", unit: "mm" }}
            onCommit={(v) => {
              if (!Number.isFinite(v) || v <= 0) {
                onProblem?.("Wall length must be greater than 0 mm. The design was not changed.");
                return false;
              }
              const target = add(w.a, mul(unit(w.a, w.b), v));
              return change("walls", w.id, { b: [roundCoordMm(target[0]), roundCoordMm(target[1])] });
            }}
          />
          <NumberField
            label="Wall height mm"
            value={w.height}
            guard={{ mode: "positive", unit: "mm" }}
            onCommit={(v) => change("walls", w.id, { height: v })}
          />
          <NumberField
            label="Curve bulge mm (0 = straight)"
            value={roundCoordMm(w.bulgeMm ?? 0)}
            step={50}
            guard={{ mode: "signed", min: -50000, max: 50000, unit: "mm" }}
            onCommit={(v) => {
              const chord = distance(w.a, w.b);
              const limit = Math.round(chord * 0.49);
              if (!Number.isFinite(v) || Math.abs(v) > limit) {
                onProblem?.(`Curve bulge must be between -${limit} and +${limit} mm for this wall span.`);
                return false;
              }
              return change("walls", w.id, { bulgeMm: Math.abs(v) < 1 ? undefined : roundCoordMm(v) });
            }}
          />
          {isCurvedWall(w) && (
            <p className="arch-help" data-testid="curved-wall-arc-readout">
              Curved arc length: <strong>{Math.round(wallTrueLength(w))} mm</strong> (chord {Math.round(distance(w.a, w.b))} mm)
            </p>
          )}
          <label className="arch-field" style={{ flexDirection: "row", alignItems: "center", gap: "8px" }}>
            <input
              type="checkbox"
              data-testid="wall-attach-roof"
              checked={Boolean(w.attachTopToRoof)}
              onChange={(e) => change("walls", w.id, { attachTopToRoof: e.target.checked })}
            />
            Attach wall top to roof (raked / gable)
          </label>
          <p className="arch-note">
            {wallThickness(w)} mm assembly · openings move with this wall. Edits that would strand
            an opening are rejected.
          </p>
          <details>
            <summary>Wall layers & supplier rates</summary>
            {layers}
            <button
              onClick={() =>
                change("walls", w.id, {
                  layers: [...w.layers, { ...defaultLayers()[3], id: uuid() }],
                })
              }
            >
              Add layer
            </button>
          </details>
        </>
      )}
      {o && (
        <>
          <TextField
            label="Type mark / tag (repeatable e.g. D04, W01)"
            value={o.typeMark ?? o.tag}
            onCommit={(v) => change("openings", o.id, { tag: v, typeMark: v })}
          />
          {o.kind !== "void" && (
            <label className="arch-field">
              Opening type
              <select
                aria-label="Opening type"
                data-testid="inspector-opening-type"
                value={effectiveOpeningType(o)}
                onChange={(e) => {
                  const nextType = e.target.value;
                  const preset = [...DOOR_TYPE_PRESETS, ...WINDOW_TYPE_PRESETS].find((x) => x.type === nextType);
                  change("openings", o.id, {
                    openingType: nextType,
                    ...(preset ? { glazed: preset.glazed, panelCount: preset.defaultPanels } : {}),
                  });
                }}
              >
                {(o.kind === "door" ? DOOR_TYPE_PRESETS : WINDOW_TYPE_PRESETS).map((preset) => (
                  <option key={preset.type} value={preset.type}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {o.kind !== "void" && (
            <div className="arch-field-pair">
              <NumberField
                label="Panel count"
                value={effectivePanelCount(o)}
                step={1}
                guard={{ mode: "nonnegative", integer: true, min: 0, max: 12 }}
                onCommit={(v) => change("openings", o.id, { panelCount: Math.max(0, Math.min(12, Math.round(v))) })}
              />
              <label className="arch-field" style={{ flexDirection: "row", alignItems: "center", gap: "6px" }}>
                <input
                  type="checkbox"
                  checked={isOpeningGlazed(o)}
                  onChange={(e) => change("openings", o.id, { glazed: e.target.checked })}
                />
                Glazed (3D glass)
              </label>
            </div>
          )}
          {o.kind !== "void" && (
            <>
              <div className="arch-field-pair">
                <label className="arch-field">
                  Glass finish
                  <select
                    aria-label="Opening glass finish"
                    data-testid="inspector-opening-glass-style"
                    value={o.glassStyle ?? ""}
                    onChange={(e) => change("openings", o.id, { glassStyle: e.target.value || undefined })}
                  >
                    <option value="">Project default</option>
                    {GLASS_STYLES.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="arch-field">
                  Frame finish
                  <select
                    aria-label="Opening frame finish"
                    data-testid="inspector-opening-frame-finish"
                    value={o.frameFinish ?? ""}
                    onChange={(e) => change("openings", o.id, { frameFinish: e.target.value || undefined })}
                  >
                    <option value="">Project default</option>
                    {FRAME_FINISHES.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="arch-field">
                Exterior privacy screen
                <select
                  aria-label="Opening exterior privacy screen"
                  data-testid="inspector-opening-privacy-screen"
                  value={o.privacyScreen ?? "none"}
                  onChange={(e) => change("openings", o.id, { privacyScreen: e.target.value === "none" ? undefined : e.target.value })}
                >
                  {PRIVACY_SCREENS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <label className="arch-field">
            Host wall
            <select
              value={o.wallId}
              onChange={(e) => change("openings", o.id, { wallId: e.target.value })}
            >
              {p.walls.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
          <NumberField
            label="Opening centre along wall mm"
            value={roundCoordMm(o.offset)}
            step={0.1}
            guard={{ mode: "signed", unit: "mm" }}
            onCommit={(v) => change("openings", o.id, { offset: roundCoordMm(v) })}
          />
          <NumberField
            label="Opening width mm"
            value={o.width}
            guard={{ mode: "positive", unit: "mm" }}
            onCommit={(v) => change("openings", o.id, { width: v })}
          />
          <NumberField
            label="Opening height mm"
            value={o.height}
            guard={{ mode: "positive", unit: "mm" }}
            onCommit={(v) => change("openings", o.id, { height: v })}
          />
          {o.kind !== "door" && (
            <NumberField
              label="Sill height mm"
              value={o.sill}
              guard={{ mode: "nonnegative", unit: "mm" }}
              onCommit={(v) => change("openings", o.id, { sill: v })}
            />
          )}
          <p className="arch-note">
            Head height {o.sill + o.height} mm · dist. from wall end {roundCoordMm(Math.max(0, o.offset - o.width / 2))} mm · deleting or moving heals the host wall.
          </p>
          {(() => {
            const hostWall = p.walls.find((wall) => wall.id === o.wallId);
            if (!hostWall) return null;
            const hostLen = distance(hostWall.a, hostWall.b);
            const maxSill = Math.max(0, roundCoordMm(hostWall.height - o.height));
            const minOffset = roundCoordMm(Math.min(hostLen / 2, o.width / 2));
            const maxOffset = roundCoordMm(Math.max(hostLen / 2, hostLen - o.width / 2));
            const showFitOffer = Boolean(problem && /does not fit within host wall|exceeds wall|extends past/i.test(problem));
            return (
              <div className="arch-opening-bounds" style={{ marginBottom: "8px" }}>
                <p className="arch-note" style={{ marginBottom: showFitOffer ? "6px" : 0 }}>
                  Host wall bounds: {roundCoordMm(hostLen)} mm long × {roundCoordMm(hostWall.height)} mm high · max sill {maxSill} mm · allowed centre offset {minOffset}–{maxOffset} mm.
                </p>
                {showFitOffer && (
                  <button
                    type="button"
                    className="arch-btn"
                    data-testid="fit-opening-to-wall"
                    onClick={() => {
                      const nextWidth = Math.max(100, Math.min(o.width, roundCoordMm(hostLen)));
                      const nextHeight = Math.max(100, Math.min(o.height, roundCoordMm(hostWall.height)));
                      const nextSill = o.kind === "door" ? 0 : Math.max(0, Math.min(o.sill, roundCoordMm(hostWall.height - nextHeight)));
                      const half = nextWidth / 2;
                      const nextOffset = roundCoordMm(Math.max(half, Math.min(hostLen - half, o.offset)));
                      change("openings", o.id, {
                        width: nextWidth,
                        height: nextHeight,
                        sill: nextSill,
                        offset: nextOffset,
                      });
                    }}
                  >
                    Fit opening inside host wall
                  </button>
                )}
              </div>
            );
          })()}
          {openingHasSwing(o) && (
            <>
              <label className="arch-field">
                Hinge
                <select
                  value={o.hinge}
                  onChange={(e) => change("openings", o.id, { hinge: e.target.value })}
                >
                  <option>left</option>
                  <option>right</option>
                </select>
              </label>
              <label className="arch-field">
                Door swing
                <select
                  value={o.swing}
                  onChange={(e) => change("openings", o.id, { swing: e.target.value })}
                >
                  <option>in</option>
                  <option>out</option>
                </select>
              </label>
            </>
          )}
        </>
      )}
      {skylight && (
        <>
          <TextField label="Skylight / sunroof tag" value={skylight.tag} onCommit={(v) => change("skylights", skylight.id, { tag: v, typeMark: v })} />
          <label className="arch-field">
            Skylight / sunroof type
            <select
              value={skylight.kind}
              onChange={(e) => change("skylights", skylight.id, { kind: e.target.value })}
            >
              {SKYLIGHT_PRESETS.map((sp) => (
                <option key={sp.kind} value={sp.kind}>{sp.label}</option>
              ))}
            </select>
          </label>
          <div className="arch-field-pair">
            <NumberField label="Width mm" value={skylight.width} guard={{ mode: "positive", unit: "mm" }} onCommit={(v) => change("skylights", skylight.id, { width: v })} />
            <NumberField label="Length mm" value={skylight.length} guard={{ mode: "positive", unit: "mm" }} onCommit={(v) => change("skylights", skylight.id, { length: v })} />
            <NumberField label="Centre X mm" value={roundCoordMm(skylight.center[0])} guard={{ mode: "signed", unit: "mm" }} onCommit={(v) => change("skylights", skylight.id, { center: [roundCoordMm(v), skylight.center[1]] })} />
            <NumberField label="Centre Y mm" value={roundCoordMm(skylight.center[1])} guard={{ mode: "signed", unit: "mm" }} onCommit={(v) => change("skylights", skylight.id, { center: [skylight.center[0], roundCoordMm(v)] })} />
          </div>
          <label className="arch-field" style={{ flexDirection: "row", alignItems: "center", gap: "8px" }}>
            <input type="checkbox" checked={Boolean(skylight.operable)} onChange={(e) => change("skylights", skylight.id, { operable: e.target.checked })} />
            Operable / opening roof window or louvre
          </label>
        </>
      )}
      {stair && (() => {
        const m = stairMetrics(stair);
        return (
          <>
            <TextField label="Stair name" value={stair.name} onCommit={(v) => change("stairs", stair.id, { name: v })} />
            <div className="arch-field-pair">
              <NumberField label="Direction ° clockwise" value={stair.angleDeg ?? 0}
                onCommit={angle => change("stairs", stair.id, { angleDeg: ((angle % 360) + 360) % 360 })} />
              <button type="button" title="Turn the flight clockwise about its bottom corner"
                onClick={() => change("stairs", stair.id, { angleDeg: ((stair.angleDeg ?? 0) % 360 + 450) % 360 })}>
                Rotate stair 90°
              </button>
            </div>
            <p className="arch-note">0° points right on plan. The arrow shows the direction of ascent.</p>
            <label className="arch-field">
              Layout
              <select value={stair.layout} onChange={(e) => change("stairs", stair.id, { layout: e.target.value })}>
                <option value="straight">Straight flight</option>
                <option value="L">L-shaped winder / landing</option>
                <option value="U">U-shaped half-turn</option>
              </select>
            </label>
            <label className="arch-field">
              Stair type
              <select value={stair.stairKind ?? "standard"} onChange={(e) => change("stairs", stair.id, { stairKind: e.target.value })}>
                <option value="standard">Standard internal stair</option>
                <option value="fire-isolated">Fire-isolated escape stair (NCC D1/D2)</option>
                <option value="scissor-fire">Scissor fire escape stair</option>
                <option value="external-egress">External egress stair</option>
              </select>
            </label>
            {(stair.stairKind === "fire-isolated" || stair.stairKind === "scissor-fire") && (
              <div className="arch-field-pair">
                <TextField label="Fire rating (FRL)" value={stair.fireRating ?? "120/120/120"} onCommit={(v) => change("stairs", stair.id, { fireRating: v })} />
                <NumberField label="Shaft wall mm" value={stair.enclosureWallThicknessMm ?? 200} guard={{ mode: "positive", min: 90, max: 600, unit: "mm" }} onCommit={(v) => change("stairs", stair.id, { enclosureWallThicknessMm: v })} />
                <label className="arch-field">
                  Fire door side
                  <select value={stair.doorSide ?? "south"} onChange={(e) => change("stairs", stair.id, { doorSide: e.target.value })}>
                    <option value="south">South</option>
                    <option value="north">North</option>
                    <option value="east">East</option>
                    <option value="west">West</option>
                  </select>
                </label>
              </div>
            )}
            <div className="arch-field-pair">
              <NumberField label="Width mm" value={stair.width} guard={{ mode: "positive", unit: "mm" }} onCommit={(v) => change("stairs", stair.id, { width: v })} />
              <NumberField label="Run length mm" value={stair.length} guard={{ mode: "positive", unit: "mm" }} onCommit={(v) => change("stairs", stair.id, { length: v })} />
              <NumberField label="Total rise mm" value={stair.riseMm} guard={{ mode: "positive", unit: "mm" }} onCommit={(v) => change("stairs", stair.id, { riseMm: v })} />
              <NumberField label="Riser count" value={m.riserCount} guard={{ mode: "positive", integer: true, min: 2, max: 60 }} onCommit={(v) => change("stairs", stair.id, { riserCount: Math.max(2, Math.round(v)) })} />
            </div>
            <label className="arch-field" style={{ flexDirection: "row", alignItems: "center", gap: "8px" }}>
              <input type="checkbox" checked={stair.cutUpperSlab !== false} onChange={(e) => change("stairs", stair.id, { cutUpperSlab: e.target.checked })} />
              Cut stairwell void in upper floor slab
            </label>
            <p className="arch-note">
              {m.riserCount} risers @ {m.riserHeightMm} mm · {m.treadCount} treads @ {m.goingMm} mm going · pitch {m.slopeDeg}°
            </p>
          </>
        );
      })()}
      {elevator && (
        <>
          <div className="arch-field-pair">
            <TextField label="Tag" value={elevator.tag} onCommit={(v) => change("elevators", elevator.id, { tag: v })} />
            <TextField label="Lift name" value={elevator.name} onCommit={(v) => change("elevators", elevator.id, { name: v })} />
          </div>
          <label className="arch-field">
            Lift type
            <select value={elevator.kind} onChange={(e) => change("elevators", elevator.id, { kind: e.target.value })}>
              <option value="passenger">Passenger lift</option>
              <option value="fire-fighter">Firefighter emergency lift (NCC E3.4)</option>
              <option value="stretcher">Stretcher lift</option>
              <option value="goods">Goods / service lift</option>
            </select>
          </label>
          <div className="arch-field-pair">
            <NumberField label="Shaft width mm" value={elevator.shaftWidthMm} guard={{ mode: "positive", min: 800, max: 20000, unit: "mm" }} onCommit={(v) => change("elevators", elevator.id, { shaftWidthMm: v })} />
            <NumberField label="Shaft depth mm" value={elevator.shaftDepthMm} guard={{ mode: "positive", min: 800, max: 20000, unit: "mm" }} onCommit={(v) => change("elevators", elevator.id, { shaftDepthMm: v })} />
            <NumberField label="Wall thickness mm" value={elevator.wallThicknessMm ?? 200} guard={{ mode: "positive", min: 90, max: 600, unit: "mm" }} onCommit={(v) => change("elevators", elevator.id, { wallThicknessMm: v })} />
            <NumberField label="Angle °" value={elevator.angleDeg ?? 0} onCommit={(v) => change("elevators", elevator.id, { angleDeg: ((v % 360) + 360) % 360 })} />
          </div>
          <div className="arch-field-pair">
            <label className="arch-field">
              Door side
              <select value={elevator.doorSide ?? "south"} onChange={(e) => change("elevators", elevator.id, { doorSide: e.target.value })}>
                <option value="south">South</option>
                <option value="north">North</option>
                <option value="east">East</option>
                <option value="west">West</option>
              </select>
            </label>
            <NumberField label="Door width mm" value={elevator.doorWidthMm ?? 1100} guard={{ mode: "positive", min: 600, max: 6000, unit: "mm" }} onCommit={(v) => change("elevators", elevator.id, { doorWidthMm: v })} />
            <NumberField label="Pit depth mm" value={elevator.pitDepthMm ?? 1500} guard={{ mode: "nonnegative", max: 10000, unit: "mm" }} onCommit={(v) => change("elevators", elevator.id, { pitDepthMm: v })} />
            <NumberField label="Overrun mm" value={elevator.overrunMm ?? 3800} guard={{ mode: "nonnegative", max: 15000, unit: "mm" }} onCommit={(v) => change("elevators", elevator.id, { overrunMm: v })} />
          </div>
          <div className="arch-field-pair">
            <TextField label="Fire rating (FRL)" value={elevator.fireRating ?? "120/120/120"} onCommit={(v) => change("elevators", elevator.id, { fireRating: v })} />
            <NumberField label="Car floor index" value={elevator.carLevelIndex ?? 0} guard={{ mode: "nonnegative", integer: true, max: Math.max(0, p.levels.length - 1) }} onCommit={(v) => change("elevators", elevator.id, { carLevelIndex: Math.max(0, Math.round(v)) })} />
          </div>
          <label className="arch-field" style={{ flexDirection: "row", alignItems: "center", gap: "8px" }}>
            <input type="checkbox" checked={elevator.cutSlabs !== false} onChange={(e) => change("elevators", elevator.id, { cutSlabs: e.target.checked })} />
            Cut shaft void through served floor slabs
          </label>
        </>
      )}
      {column && (
        <>
          <TextField label="Column / post name" value={column.name} onCommit={(v) => change("columns", column.id, { name: v })} />
          <label className="arch-field">
            Section shape
            <select
              value={column.shape}
              onChange={(e) => {
                const nextShape = e.target.value as typeof column.shape;
                const nextDepth = nextShape === "round" ? column.widthMm : column.depthMm;
                const nextMaterial = resolveColumnMaterialOnEdit(
                  column.material,
                  column.shape,
                  column.widthMm,
                  column.depthMm,
                  nextShape,
                  column.widthMm,
                  nextDepth,
                );
                change("columns", column.id, { shape: nextShape, depthMm: nextDepth, material: nextMaterial });
              }}
            >
              <option value="square">Square timber / concrete post</option>
              <option value="round">Round column</option>
              <option value="steel-shs">Steel SHS post</option>
              <option value="steel-uc">Steel UC column</option>
            </select>
          </label>
          <div className="arch-field-pair">
            <NumberField
              label="Width mm"
              value={column.widthMm}
              guard={{ mode: "positive", unit: "mm" }}
              onCommit={(v) => {
                const nextDepth = column.shape === "round" ? v : column.depthMm;
                const nextMaterial = resolveColumnMaterialOnEdit(
                  column.material,
                  column.shape,
                  column.widthMm,
                  column.depthMm,
                  column.shape,
                  v,
                  nextDepth,
                );
                change("columns", column.id, { widthMm: v, depthMm: nextDepth, material: nextMaterial });
              }}
            />
            <NumberField
              label="Depth mm"
              value={column.depthMm}
              guard={{ mode: "positive", unit: "mm" }}
              onCommit={(v) => {
                const nextMaterial = resolveColumnMaterialOnEdit(
                  column.material,
                  column.shape,
                  column.widthMm,
                  column.depthMm,
                  column.shape,
                  column.widthMm,
                  v,
                );
                change("columns", column.id, { depthMm: v, material: nextMaterial });
              }}
            />
            <NumberField label="Height mm" value={column.heightMm} guard={{ mode: "positive", unit: "mm" }} onCommit={(v) => change("columns", column.id, { heightMm: v })} />
          </div>
          <TextField label="Material" value={column.material} onCommit={(v) => change("columns", column.id, { material: v })} />
        </>
      )}
      {beam && (
        <>
          <TextField label="Beam name" value={beam.name} onCommit={(v) => change("beams", beam.id, { name: v })} />
          <div className="arch-field-pair">
            <NumberField label="Width mm" value={beam.widthMm} guard={{ mode: "positive", unit: "mm" }} onCommit={(v) => change("beams", beam.id, { widthMm: v })} />
            <NumberField label="Depth mm" value={beam.depthMm} guard={{ mode: "positive", unit: "mm" }} onCommit={(v) => change("beams", beam.id, { depthMm: v })} />
            <NumberField label="Underside height mm" value={beam.elevationMm} guard={{ mode: "signed", unit: "mm" }} onCommit={(v) => change("beams", beam.id, { elevationMm: v })} />
          </div>
          <TextField label="Material" value={beam.material} onCommit={(v) => change("beams", beam.id, { material: v })} />
        </>
      )}
      {balustrade && (
        <>
          <TextField label="Balustrade name" value={balustrade.name} onCommit={(v) => change("balustrades", balustrade.id, { name: v })} />
          <label className="arch-field">
            Style
            <select value={balustrade.style} onChange={(e) => change("balustrades", balustrade.id, { style: e.target.value })}>
              <option value="glass">Frameless / semi-frameless glass</option>
              <option value="baluster">Vertical balusters</option>
              <option value="wire">Horizontal stainless wire</option>
              <option value="solid">Solid parapet</option>
            </select>
          </label>
          <NumberField label="Height mm" value={balustrade.heightMm} guard={{ mode: "positive", unit: "mm" }} onCommit={(v) => change("balustrades", balustrade.id, { heightMm: v })} />
        </>
      )}
      {servicePoint && (
        <>
          <TextField label="Service name" value={servicePoint.name} onCommit={(v) => change("servicePoints", servicePoint.id, { name: v })} />
          <TextField label="Tag" value={servicePoint.tag} onCommit={(v) => change("servicePoints", servicePoint.id, { tag: v })} />
          {servicePoint.hostKind === "wall" && (
            <NumberField
              label="Offset along wall mm"
              value={servicePoint.offsetMm ?? 0}
              guard={{ mode: "nonnegative", unit: "mm" }}
              onCommit={(v) => change("servicePoints", servicePoint.id, { offsetMm: Math.max(0, v) })}
            />
          )}
          {servicePoint.hostKind === "roof-edge" && (
            <NumberField
              label="Offset along roof edge mm"
              value={servicePoint.offsetMm ?? 0}
              guard={{ mode: "nonnegative", unit: "mm" }}
              onCommit={(v) => change("servicePoints", servicePoint.id, { offsetMm: Math.max(0, v) })}
            />
          )}
          <NumberField
            label={servicePoint.type === "downpipe" ? "Drop height mm" : "Mounting height mm"}
            value={servicePoint.heightMm}
            guard={{ mode: "nonnegative", unit: "mm" }}
            onCommit={(v) => change("servicePoints", servicePoint.id, { heightMm: Math.max(0, v) })}
          />
          <TextField label="Size / specification" value={servicePoint.sizeSpec ?? ""} onCommit={(v) => change("servicePoints", servicePoint.id, { sizeSpec: v })} />
          <TextField label="Supplier ref" value={servicePoint.supplierReference ?? ""} onCommit={(v) => change("servicePoints", servicePoint.id, { supplierReference: v })} />
          <TextField label="Notes" value={servicePoint.notes ?? ""} onCommit={(v) => change("servicePoints", servicePoint.id, { notes: v })} />
        </>
      )}
      {slab && (() => {
        const deck = timberDeckTakeoff(slab, 1);
        const gaps = slabWallGaps(p, slab).sort((a, b) => b.gapMm - a.gapMm);
        return (
          <>
            <TextField
              label="Slab / floor name"
              value={slab.name}
              onCommit={(v) => change("slabs", slab.id, { name: v })}
            />
            <label className="arch-field">
              Floor / slab type
              <select
                aria-label="Slab type"
                data-testid="inspector-slab-type"
                value={slab.slabType ?? (deck.isDeck ? "timber-deck" : "concrete")}
                onChange={(e) => {
                  const st = e.target.value;
                  change("slabs", slab.id, {
                    slabType: st,
                    ...(st === "timber-deck"
                      ? { material: "Timber deck, 140 × 19 boards", deckBoardWidthMm: slab.deckBoardWidthMm ?? 140, deckBoardThicknessMm: slab.deckBoardThicknessMm ?? 19, deckBoardGapMm: slab.deckBoardGapMm ?? 5 }
                      : st === "timber-floor"
                        ? { material: "Timber floor framing" }
                        : st === "paving"
                          ? { material: "External paving" }
                          : st === "pool"
                            ? { material: "Recessed pool basin" }
                            : { material: "Concrete" }),
                  });
                }}
              >
                <option value="concrete">Concrete slab</option>
                <option value="timber-floor">Timber framed floor</option>
                <option value="timber-deck">Timber deck (boards + lm takeoff)</option>
                <option value="paving">External paving / driveway</option>
                <option value="pool">Recessed pool</option>
              </select>
            </label>
            <div className="arch-field-pair">
              <NumberField
                label="Slab thickness mm"
                value={slab.thickness}
                guard={{ mode: "positive", unit: "mm" }}
                onCommit={(v) => change("slabs", slab.id, { thickness: v })}
              />
              <NumberField
                label="Level offset mm"
                value={slab.offset}
                guard={{ mode: "signed", unit: "mm" }}
                onCommit={(v) => change("slabs", slab.id, { offset: v })}
              />
            </div>
            {gaps.length > 0 && (
              <div className="arch-field-problem" role="status" data-testid="slab-wall-gaps">
                <strong>Gap below slab</strong>
                <div>{gaps.slice(0, 3).map(g => `${g.wallName || g.wallId} (${g.gapMm} mm)`).join(", ")}
                  {gaps.length > 3 && ` and ${gaps.length - 3} more`}</div>
                Check the wall heights, level, slab thickness and offset. Allow for any planned floor layers.
              </div>
            )}
            {(slab.slabType === "concrete" || !slab.slabType) && (
              <NumberField
                label="Edge beam thickening mm"
                value={slab.edgeThickeningMm ?? 0}
                guard={{ mode: "nonnegative", unit: "mm" }}
                onCommit={(v) => change("slabs", slab.id, { edgeThickeningMm: Math.max(0, v) })}
              />
            )}
            {(slab.slabType === "timber-deck" || deck.isDeck) && (
              <div className="arch-field-pair">
                <NumberField
                  label="Deck board width mm"
                  value={slab.deckBoardWidthMm ?? 140}
                  guard={{ mode: "positive", unit: "mm" }}
                  onCommit={(v) => change("slabs", slab.id, { deckBoardWidthMm: v })}
                />
                <NumberField
                  label="Board thickness mm"
                  value={slab.deckBoardThicknessMm ?? 19}
                  guard={{ mode: "positive", unit: "mm" }}
                  onCommit={(v) => change("slabs", slab.id, { deckBoardThicknessMm: v })}
                />
                <NumberField
                  label="Board gap mm"
                  value={slab.deckBoardGapMm ?? 5}
                  guard={{ mode: "nonnegative", unit: "mm" }}
                  onCommit={(v) => change("slabs", slab.id, { deckBoardGapMm: v })}
                />
                <NumberField
                  label="Joist direction °"
                  value={slab.joistDirectionDeg ?? 0}
                  onCommit={(v) => change("slabs", slab.id, { joistDirectionDeg: ((v % 360) + 360) % 360 })}
                />
              </div>
            )}
            <TextField
              label="Slab material"
              value={slab.material}
              onCommit={(v) => change("slabs", slab.id, { material: v })}
            />
          </>
        );
      })()}
      {roof && (
        <>
          {roofWarnings.filter((rw) => rw.roofId === roof.id).map((rw) => (
            <p key={rw.roofId} className="arch-field-problem" role="alert" data-testid="roof-support-warning">
              {rw.message}
            </p>
          ))}
          <button
            type="button"
            className="arch-secondary"
            data-testid="attach-walls-to-roof-btn"
            onClick={() => {
              const next = structuredClone(p);
              for (const wall of next.walls) {
                if (wall.levelId === roof.levelId) wall.attachTopToRoof = true;
              }
              onChange(next);
            }}
          >
            Attach walls on this level to roof (rake tops)
          </button>
          <TextField
            label="Roof name"
            value={roof.name}
            onCommit={(v) => change("roofs", roof.id, { name: v })}
          />
          <NumberField
            label="Roof bearing above level mm"
            value={roof.offset}
            guard={{ mode: "signed", unit: "mm" }}
            onCommit={(v) => change("roofs", roof.id, { offset: v })}
          />
          <NumberField
            label="Eave overhang mm"
            value={roof.eaves}
            guard={{ mode: "nonnegative", max: 3000, unit: "mm" }}
            onCommit={(v) => change("roofs", roof.id, { eaves: v })}
          />
          <details>
            <summary>Fascia & gutters / authored profiles</summary>
            <p className="arch-note">
              Nominal rectangular fascia and open U-channel gutters. Set the design profile
              dimensions; supplier density and rates remain unspecified.
            </p>
            {(
              [
                ["fasciaHeight", "Fascia height mm"],
                ["fasciaThickness", "Fascia thickness mm"],
                ["gutterWidth", "Gutter width mm"],
                ["gutterDepth", "Gutter depth mm"],
                ["gutterThickness", "Gutter material thickness mm"],
              ] as const
            ).map(([key, label]) => (
              <NumberField
                key={key}
                label={label}
                value={roof[key]}
                step={0.1}
                guard={{ mode: "positive", unit: "mm" }}
                onCommit={(v) => change("roofs", roof.id, { [key]: v })}
              />
            ))}
            <label>
              <input
                type="checkbox"
                checked={roof.gutterEnabled}
                onChange={(e) => change("roofs", roof.id, { gutterEnabled: e.target.checked })}
              />{" "}
              Gutters on eave edges
            </label>
          </details>
          <div className="arch-button-row">
            {["Hip", "Gable", "Skillion", "Flat"].map((kind) => (
              <button
                key={kind}
                onClick={() =>
                  change("roofs", roof.id, {
                    edges: roof.edges.map((e, i) => ({
                      pitch: kind === "Flat" ? 0 : kind === "Skillion" ? 15 : 22.5,
                      gable: kind === "Hip" ? false : kind === "Gable" ? i % 2 === 1 : i !== 0,
                    })),
                  })
                }
              >
                {kind}
              </button>
            ))}
          </div>
          {roof.edges.map((e, i) => (
            <div className="arch-layer" key={i}>
              <NumberField
                label={"Edge " + (i + 1) + " pitch degrees"}
                value={e.pitch}
                step={0.5}
                guard={{ mode: "nonnegative", min: 0, max: 89.9, unit: "°" }}
                onCommit={(v) =>
                  change("roofs", roof.id, {
                    edges: roof.edges.map((a, j) => (i === j ? { ...a, pitch: v } : a)),
                  })
                }
              />
              <label>
                <input
                  type="checkbox"
                  checked={e.gable}
                  onChange={(v) =>
                    change("roofs", roof.id, {
                      edges: roof.edges.map((a, j) =>
                        i === j ? { ...a, gable: v.target.checked } : a,
                      ),
                    })
                  }
                />{" "}
                Gable / no slope on edge {i + 1}
              </label>
            </div>
          ))}
          <p className="arch-note">
            Convex roof zones. Divide an L-shaped footprint into zones; structural members remain
            unspecified.
          </p>
        </>
      )}
      {line && (
        <button
          onClick={() => {
            const q = structuredClone(p);
            q.lines = q.lines.filter((l) => l.id !== line.id);
            q.walls.push({
              ...newWall(q, line.levelId, line.a, line.b),
              id: line.id,
              revision: line.revision,
            });
            onChange(q);
          }}
        >
          Convert reference line to layered wall
        </button>
      )}
      {line && (
        <div className="arch-field-pair">
          {(["a", "b"] as const).flatMap((end) =>
            ([0, 1] as const).map((axis) => (
              <NumberField
                key={end + axis}
                label={(end === "a" ? "Start " : "End ") + (axis === 0 ? "X" : "Y") + " mm"}
                value={line[end][axis]}
                onCommit={(v) => {
                  const pt = [...line[end]] as Point;
                  pt[axis] = v;
                  change("lines", line.id, { [end]: pt });
                }}
              />
            )),
          )}
        </div>
      )}
      {(slab || roof) && (
        <details>
          <summary>Boundary vertices / millimetres</summary>
          {(slab ?? roof)!.points.map((pt, i) => (
            <div className="arch-field-pair" key={i}>
              {([0, 1] as const).map((axis) => (
                <NumberField
                  key={axis}
                  label={"Vertex " + (i + 1) + " " + (axis === 0 ? "X" : "Y")}
                  value={pt[axis]}
                  onCommit={(v) =>
                    change(slab ? "slabs" : "roofs", (slab ?? roof)!.id, {
                      points: (slab ?? roof)!.points.map((p, j) =>
                        j === i ? (axis === 0 ? [v, p[1]] : [p[0], v]) : p,
                      ),
                    })
                  }
                />
              ))}
            </div>
          ))}
        </details>
      )}
      {dimension && (
        <NumberField
          label="Dimension offset mm"
          value={dimension.offset}
          onCommit={(v) => change("dimensions", dimension.id, { offset: v })}
        />
      )}
      {freeDimension && (
        <>
          <p className="arch-note">Free dimension: {Math.round(Math.hypot(freeDimension.b[0] - freeDimension.a[0], freeDimension.b[1] - freeDimension.a[1]))} mm between its two picked points.</p>
          {freeDimension.aRef || freeDimension.bRef ? (
            <>
              <p className="arch-note" data-testid="dimension-follows">
                Point A {freeDimension.aRef ? `follows the ${describeAnchor(p, freeDimension.aRef)}` : "is a fixed point"}; point B {freeDimension.bRef ? `follows the ${describeAnchor(p, freeDimension.bRef)}` : "is a fixed point"}. The reading changes when that geometry changes.
              </p>
              <button className="arch-secondary" onClick={() => onChange(detachAnchors(p, freeDimension.id))}>
                Stop following the drawing
              </button>
            </>
          ) : (
            <p className="arch-note" data-testid="dimension-follows">
              Both points are fixed numbers, so the reading does not change when the drawing does. A dimension placed on the end of a wall or a line, or the centre of a circle, follows it.
            </p>
          )}
          <NumberField
            label="Free dimension offset mm"
            value={freeDimension.offset}
            onCommit={(v) => change("freeDimensions", freeDimension.id, { offset: v })}
          />
        </>
      )}
      {arc && (
        <>
          <NumberField
            label="Arc radius mm"
            value={arc.radius}
            guard={{ mode: "positive", unit: "mm" }}
            onCommit={(v) => change("arcs", arc.id, { radius: v })}
          />
          <NumberField
            label="Arc start angle °"
            value={(arc.startAngle * 180) / Math.PI}
            onCommit={(v) => change("arcs", arc.id, { startAngle: (v * Math.PI) / 180 })}
          />
          <NumberField
            label="Arc end angle °"
            value={(arc.endAngle * 180) / Math.PI}
            onCommit={(v) => change("arcs", arc.id, { endAngle: (v * Math.PI) / 180 })}
          />
        </>
      )}
      {(circle || arc) && (
        <div className="arch-field-pair">
          {([0, 1] as const).map((axis) => (
            <NumberField
              key={axis}
              label={"Centre " + (axis === 0 ? "X" : "Y") + " mm"}
              value={(circle ?? arc)!.center[axis]}
              onCommit={(v) => {
                const c = [...(circle ?? arc)!.center] as Point;
                c[axis] = v;
                change(circle ? "circles" : "arcs", (circle ?? arc)!.id, { center: c });
              }}
            />
          ))}
        </div>
      )}
      {circle && (
        <NumberField
          label="Circle radius mm"
          value={circle.radius}
          guard={{ mode: "positive", unit: "mm" }}
          onCommit={(v) => change("circles", circle.id, { radius: v })}
        />
      )}
      {grid && (
        <>
          <TextField
            label="Grid label"
            value={grid.label}
            onCommit={(v) => change("grids", grid.id, { label: v })}
          />
          <NumberField
            label="Grid position mm"
            value={grid.position}
            onCommit={(v) => change("grids", grid.id, { position: v })}
          />
        </>
      )}
      {curve && <DraftingEditor project={p} selected={selected} onChange={onChange} />}
      {room && (
        <>
          <TextField
            label="Room name"
            value={room.name}
            onCommit={(v) => {
              const q = structuredClone(p),
                tag = q.roomTags.find((r) => r.id === room.id);
              if (tag) tag.name = v;
              else
                q.roomTags.push({ id: uuid(), revision: 1, name: v, levelId, point: room.point });
              onChange(q);
            }}
          />
          <dl className="arch-stats">
            <dt>Net area</dt>
            <dd>{room.areaM2.toFixed(3)} m²</dd>
            <dt>Perimeter</dt>
            <dd>{room.perimeterM.toFixed(3)} m</dd>
            <dt>Ceiling height</dt>
            <dd>{room.height} mm</dd>
          </dl>
        </>
      )}
      {!selected && !many && (
        <>
          <TextField
            label="Design name"
            value={p.name}
            onCommit={(v) => onChange({ ...p, name: v })}
          />
          <TextField
            label="Project address"
            value={p.address}
            onCommit={(v) => onChange({ ...p, address: v })}
          />
          <TextField
            label="Drawing revision"
            value={p.designRevision}
            onCommit={(v) => onChange({ ...p, designRevision: v })}
          />
          <TextField
            label="Level name"
            value={level.name}
            onCommit={(v) => change("levels", level.id, { name: v })}
          />
          <NumberField
            label="Level FFL mm"
            value={level.elevation}
            guard={{ mode: "signed", unit: "mm" }}
            onCommit={(v) => change("levels", level.id, { elevation: v })}
          />
          <NumberField
            label="Default ceiling height mm"
            value={level.height}
            guard={{ mode: "positive", unit: "mm" }}
            onCommit={(v) => change("levels", level.id, { height: v })}
          />
          <p className="arch-note">
            Select a wall, opening, roof or room to edit its dimensions. The plan, 3D and schedules
            share these objects.
          </p>
        </>
      )}
      {entity && (
        <button className="arch-delete" onClick={onDelete}>
          Delete selected {o?.kind ?? (w ? "wall" : "element")}
        </button>
      )}
      <BlocksSection part="library" project={p} selection={picked} levelId={levelId} onChange={onChange} onSelection={onSelection} />
      <ParametersSection part="library" project={p} selection={picked} levelId={levelId} onChange={onChange} onSelection={onSelection} />
      <NotesSection project={p} selection={picked} levelId={levelId} onChange={onChange} onSelection={onSelection} noteTool={noteTool} />
      <details className="arch-design-tree">
        <summary>
          Design objects ({objects.length})
        </summary>
        {objects.map((e) => (
          <button
            key={e.id}
            data-id={e.id}
            aria-pressed={picked.includes(e.id)}
            onClick={(event) => (onSelection ? onSelection(combineSelection(picked, [e.id], event.shiftKey ? "add" : event.ctrlKey || event.metaKey ? "toggle" : "replace")) : onSelect(e.id))}
          >
            {e.label}
            {e.kind === "line" || e.kind === "circle" || e.kind === "arc" || e.kind === "dimension" || e.kind === "freeDimension" ? " " + e.id.slice(0, 6) : ""}
          </button>
        ))}
      </details>
      </aside>
      </InspectorProblemContext.Provider>
    </InspectorDraftScopeBoundary>
  );
}
