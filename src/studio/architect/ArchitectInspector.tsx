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
} from "./model";
import { rooms, designQuantities } from "./geometry";
import { AlterationPanel } from "./AlterationPanel";
import { MultiSelectionPanel, SelectAllOfKind } from "./MultiSelectionPanel";
import { TransformPanel } from "./TransformPanel";
import { shownMm } from "./displayNumbers.ts";
import { combineSelection, designObjects } from "./selection.ts";
import { describeAnchor, detachAnchors } from "./dimensionAnchors.ts";
import { DraftingEditor } from "./DraftingEditor";
import { BlocksSection } from "./BlocksSection";
import { ParametersSection } from "./ParametersSection";
import { NotesSection } from "./NotesSection";
import { curveOf } from "./draftingCurves.ts";
import { annotationHeading } from "./inspectorHeading.ts";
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
}: {
  label: string;
  value: number;
  onCommit: (n: number) => void;
  step?: number;
}) {
  const { scope, text, setDraft, isHandlerCurrent } = useInspectorDraft(String(value));
  const fieldId = useId(), problem = useContext(InspectorProblemContext);
  const refusal = problem?.message && problem.owner === fieldId ? problem.message : null;
  return (
    <>
    <label className="arch-field">
      {label}
      <input
        type="number"
        value={text}
        step={step}
        aria-invalid={refusal ? true : undefined}
        aria-describedby={refusal ? fieldId + "-problem" : undefined}
        onChange={(e) => {
          if (!isHandlerCurrent()) return;
          setDraft({ scope, text: e.target.value });
        }}
        onBlur={(e) => {
          if (!isHandlerCurrent()) return;
          const entered = e.currentTarget.value;
          const n = Number(entered);
          if (entered.trim() && Number.isFinite(n) && n !== value) { problem?.claim(fieldId); onCommit(n); }
          else setDraft({ scope, text: String(value) });
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
      />
    </label>
    {refusal ? <p id={fieldId + "-problem"} className="arch-field-problem">{refusal} What you typed is still in the box.</p> : null}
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
  return (
    <label className={`arch-field ${className ?? ""}`.trim()}>
      {label}
      <input
        className={className}
        value={text}
        onChange={(e) => {
          if (!isHandlerCurrent()) return;
          setDraft({ scope, text: e.target.value });
        }}
        onBlur={(e) => {
          if (!isHandlerCurrent()) return;
          const committed = e.currentTarget.value.trim();
          if (committed !== value) onCommit(committed);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
      />
    </label>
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
    room = rooms(p, levelId).find((r) => r.id === selected),
    level = p.levels.find((l) => l.id === levelId)!;
  const change = (key: keyof ArchitectProject, id: string, patch: Record<string, unknown>) => {
    const next = structuredClone(p),
      list = next[key] as { id: string }[];
    Object.assign(
      list.find((e) => e.id === id)!,
      patch,
    );
    onChange(next);
  };
  const entity = w ?? o ?? slab ?? roof ?? line ?? circle ?? grid ?? dimension ?? freeDimension ?? arc ?? block ?? curve?.object;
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
          {["brick", "concrete", "timber", "insulation", "none"].map((v) => (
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
        onCommit={(v) => editLayer(l.id, { rateM2: v === 0 ? null : v })}
      />
      <NumberField
        label="Specified density kg/m³ (0 = unknown)"
        value={l.densityKgM3 ?? 0}
        onCommit={(v) => editLayer(l.id, { densityKgM3: v === 0 ? null : v })}
      />
      <NumberField
        label="Waste allowance %"
        value={l.wastePercent}
        step={0.1}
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
      <AlterationPanel project={p} selected={selected} onChange={onChange} onSelect={onSelect} />
      <header>
        <span className="kicker">PARAMETRIC INSPECTOR</span>
        <h2>
          {many ? `${picked.length} objects selected` : w?.name ??
            o?.tag ??
            slab?.name ??
            roof?.name ??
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
          <div className="arch-field-pair">
            <NumberField
              label="Start X mm"
              value={w.a[0]}
              onCommit={(v) => change("walls", w.id, { a: [v, w.a[1]] })}
            />
            <NumberField
              label="Start Y mm"
              value={w.a[1]}
              onCommit={(v) => change("walls", w.id, { a: [w.a[0], v] })}
            />
            <NumberField
              label="End X mm"
              value={w.b[0]}
              onCommit={(v) => change("walls", w.id, { b: [v, w.b[1]] })}
            />
            <NumberField
              label="End Y mm"
              value={w.b[1]}
              onCommit={(v) => change("walls", w.id, { b: [w.b[0], v] })}
            />
          </div>
          <NumberField
            label="Wall length mm"
            value={shownMm(distance(w.a, w.b))}
            onCommit={(v) => change("walls", w.id, { b: add(w.a, mul(unit(w.a, w.b), v)) })}
          />
          <NumberField
            label="Wall height mm"
            value={w.height}
            onCommit={(v) => change("walls", w.id, { height: v })}
          />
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
            label="Opening tag"
            value={o.tag}
            onCommit={(v) => change("openings", o.id, { tag: v })}
          />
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
            value={o.offset}
            onCommit={(v) => change("openings", o.id, { offset: v })}
          />
          <NumberField
            label="Opening width mm"
            value={o.width}
            onCommit={(v) => change("openings", o.id, { width: v })}
          />
          <NumberField
            label="Opening height mm"
            value={o.height}
            onCommit={(v) => change("openings", o.id, { height: v })}
          />
          {o.kind !== "door" && (
            <NumberField
              label="Sill height mm"
              value={o.sill}
              onCommit={(v) => change("openings", o.id, { sill: v })}
            />
          )}
          <p className="arch-note">
            Head height {o.sill + o.height} mm · deleting or moving heals the host wall.
          </p>
          {o.kind === "door" && (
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
      {slab && (
        <>
          <TextField
            label="Slab name"
            value={slab.name}
            onCommit={(v) => change("slabs", slab.id, { name: v })}
          />
          <NumberField
            label="Slab thickness mm"
            value={slab.thickness}
            onCommit={(v) => change("slabs", slab.id, { thickness: v })}
          />
          <NumberField
            label="Slab step / level offset mm"
            value={slab.offset}
            onCommit={(v) => change("slabs", slab.id, { offset: v })}
          />
          <TextField
            label="Slab material"
            value={slab.material}
            onCommit={(v) => change("slabs", slab.id, { material: v })}
          />
        </>
      )}
      {roof && (
        <>
          <TextField
            label="Roof name"
            value={roof.name}
            onCommit={(v) => change("roofs", roof.id, { name: v })}
          />
          <NumberField
            label="Roof bearing above level mm"
            value={roof.offset}
            onCommit={(v) => change("roofs", roof.id, { offset: v })}
          />
          <NumberField
            label="Eave overhang mm"
            value={roof.eaves}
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
            onCommit={(v) => change("levels", level.id, { elevation: v })}
          />
          <NumberField
            label="Default ceiling height mm"
            value={level.height}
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
