import { useEffect, useMemo, useState } from "react";
import "./transformPanel.css";
import { AffectedItemsPreview } from "../AffectedItemsPreview";
import { sortLevelsByElevation, type ArchitectProject, type Point } from "./model.ts";
import { previewDraft } from "./batchEdit.ts";
import { namePreview } from "./affectedNames.ts";
import { parseTypedEntry } from "./precision.ts";
import { describeSelection } from "./selection.ts";
import { MAX_COPIES, copySelection, describeCopy, describeTransform, levelsOfSelection, selectionCentre, transformSelection, type CopyPlan, type Transform } from "./transforms.ts";

type Pending = { type: "transform"; transform: Transform } | { type: "copy"; plan: CopyPlan };
type CopyMode = "row" | "grid" | "round" | "level";

/** "500,0", "@500,0" or "1200<45" as a step in millimetres; a bare number is not a direction. */
function parseStep(text: string): [number, number] {
  const entry = parseTypedEntry(text, [0, 0]);
  if (entry.kind === "length") throw Error("Give the step as x,y (500,0) or as a distance and an angle (1200<45).");
  return [entry.point[0], entry.point[1]];
}
/** Grid spacing accepts either "11480,11480" or a single square bay number "11480" (#154). */
function parseGridSpacing(text: string): [number, number] {
  const trimmed = text.trim();
  const single = Number(trimmed);
  if (trimmed && Number.isFinite(single) && !trimmed.includes(",") && !trimmed.includes("<")) {
    return [single, single];
  }
  return parseStep(text);
}
/** The point to turn or scale about: typed as x,y in millimetres, or the centre of the selection when the box is empty. */
function parseAbout(text: string, centre: Point | null): Point {
  if (!text.trim()) {
    if (!centre) throw Error("This selection has no position to turn or scale about: type a point as x,y.");
    return centre;
  }
  const entry = parseTypedEntry(text, [0, 0]);
  if (entry.kind !== "point" || entry.form !== "absolute") throw Error("Give the point as x,y in millimetres (for example 4500,3000).");
  return entry.point;
}
function parseNumber(text: string, what: string): number {
  const value = Number(text.trim());
  if (!text.trim() || !Number.isFinite(value)) throw Error(`Give ${what} as a number.`);
  return value;
}

/**
 * C-08: move, rotate, scale and copy the selected objects by typed values. Each button asks for the preview of what it would change (the same preview, refusal and single undo as every batch edit); only
 * Apply commits it. Angles turn from the X axis toward +Y, which is clockwise on the plan, the same sense typed polar entry uses. Rotating and scaling turn about the point typed, or about the centre
 * of the selection when it is left empty. A copy selects the copies it made.
 */
export function TransformPanel({
  project,
  ids,
  onChange,
  onSelection,
}: {
  project: ArchitectProject;
  ids: readonly string[];
  onChange: (p: ArchitectProject) => boolean;
  onSelection?: (ids: string[]) => void;
}) {
  const [moveBy, setMoveBy] = useState(""), [about, setAbout] = useState(""), [degrees, setDegrees] = useState(""), [factor, setFactor] = useState("");
  const [stretchJoined, setStretchJoined] = useState(true);
  const [lastAppliedStatus, setLastAppliedStatus] = useState<string | null>(null);
  const [mode, setMode] = useState<CopyMode>("row"), [copies, setCopies] = useState("1"), [step, setStep] = useState(""), [columns, setColumns] = useState("2"), [rows, setRows] = useState("2"), [spacing, setSpacing] = useState(""), [angle, setAngle] = useState("");
  const [toLevel, setToLevel] = useState(""), [levelShift, setLevelShift] = useState("");
  const [pending, setPending] = useState<Pending | null>(null), [problem, setProblem] = useState<string | null>(null);
  const centre = useMemo(() => selectionCentre(project, ids), [project, ids]);
  const what = useMemo(() => describeSelection(project, ids), [project, ids]);
  // The level a copy to another level goes to: the one chosen, or by default the first level the selection is not on.
  const onLevels = useMemo(() => levelsOfSelection(project, new Set(ids)), [project, ids]);
  const targetLevel = project.levels.some((l) => l.id === toLevel) ? toLevel : (project.levels.find((l) => !onLevels.includes(l.id)) ?? project.levels[0]!).id;
  // A preview describes one design and one selection: when either changes it is stale, so it goes.
  useEffect(() => { setPending(null); setProblem(null); }, [project, ids]);
  const ask = (build: () => Pending) => {
    try {
      setProblem(null);
      setPending(build());
    } catch (error) {
      setPending(null);
      setProblem(error instanceof Error ? error.message : String(error));
    }
  };
  const result = useMemo(
    () =>
      !pending
        ? null
        : pending.type === "transform"
          ? transformSelection(project, ids, pending.transform, { stretchJoined })
          : copySelection(project, ids, pending.plan),
    [pending, project, ids, stretchJoined],
  );
  const preview = useMemo(() => (!result ? null : result.refusal ? { items: [], notes: result.notes, refusal: result.refusal, draft: result.draft } : namePreview(project, previewDraft(project, result.draft, result.notes))), [result, project]);
  const apply = () => {
    if (!preview || preview.refusal || !result) return;
    const made = pending?.type === "copy" ? result.created : [];
    const summaryTitle = title;
    if (onChange(preview.draft)) {
      setPending(null);
      setLastAppliedStatus(`Applied: ${summaryTitle}.`);
      if (made.length && onSelection) onSelection(made);
    }
  };
  if (!ids.length) return null;
  const title = !pending ? "" : pending.type === "transform" ? describeTransform(what, pending.transform) : describeCopy(what, pending.plan, project.levels);
  const applyLabel = !pending ? "Apply" : pending.type === "copy" ? "Copy" : pending.transform.kind === "move" ? "Move" : pending.transform.kind === "rotate" ? "Rotate" : "Scale";
  const aboutPlaceholder = centre ? `centre of the selection (${centre[0]},${centre[1]})` : "x,y in mm";
  return (
    <details className="arch-transform" data-testid="transform-panel">
      <summary>Move, rotate, scale or copy</summary>
      <p className="arch-note">
        Applies to the {ids.length} selected {ids.length === 1 ? "object" : "objects"}. Angles turn from the X axis toward +Y, which is clockwise on the plan. Each button shows what it would change first; nothing changes until you apply it, and one Undo reverses it.
      </p>
      <fieldset className="arch-multi-kind">
        <legend>Move</legend>
        <label className="arch-field">
          Move by (x,y in mm, or distance&lt;angle)
          <input
            type="text"
            aria-label="Move by"
            data-testid="transform-move-by"
            placeholder="-32.4,-12.7 or 500,0 or 1200<45"
            value={moveBy}
            onChange={(e) => setMoveBy(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                ask(() => {
                  const [dx, dy] = parseStep(moveBy);
                  return { type: "transform", transform: { kind: "move", dx, dy } };
                });
              }
            }}
          />
        </label>
        <label className="arch-field" style={{ flexDirection: "row", alignItems: "center", gap: "6px" }}>
          <input
            type="checkbox"
            checked={stretchJoined}
            onChange={(e) => setStretchJoined(e.target.checked)}
          />
          Keep joined walls connected
        </label>
        <button type="button" data-testid="transform-move-btn" onClick={() => ask(() => { const [dx, dy] = parseStep(moveBy); return { type: "transform", transform: { kind: "move", dx, dy } }; })}>Move…</button>
      </fieldset>
      {lastAppliedStatus && <p className="arch-note" role="status" data-testid="transform-applied-status">{lastAppliedStatus}</p>}
      <fieldset className="arch-multi-kind">
        <legend>Rotate or scale</legend>
        <label className="arch-field">
          About the point (x,y in mm)
          <input type="text" aria-label="About the point" placeholder={aboutPlaceholder} value={about} onChange={(e) => setAbout(e.target.value)} />
        </label>
        <label className="arch-field">
          Rotate by (degrees)
          <input type="number" step="any" aria-label="Rotate by degrees" placeholder="90" value={degrees} onChange={(e) => setDegrees(e.target.value)} />
        </label>
        <button type="button" onClick={() => ask(() => ({ type: "transform", transform: { kind: "rotate", about: parseAbout(about, centre), degrees: parseNumber(degrees, "the angle in degrees") } }))}>Rotate…</button>
        <label className="arch-field">
          Scale by (factor)
          <input type="number" step="any" aria-label="Scale by factor" placeholder="1.5" value={factor} onChange={(e) => setFactor(e.target.value)} />
        </label>
        <button type="button" onClick={() => ask(() => ({ type: "transform", transform: { kind: "scale", about: parseAbout(about, centre), factor: parseNumber(factor, "the scale factor") } }))}>Scale…</button>
        <p className="arch-note">Scaling moves things; wall thickness, door and window sizes and dimension offsets stay as they are.</p>
      </fieldset>
      <fieldset className="arch-multi-kind">
        <legend>Copy</legend>
        <label className="arch-field">
          Copy as
          <select aria-label="Copy as" value={mode} onChange={(e) => setMode(e.target.value as CopyMode)}>
            <option value="row">A row of copies</option>
            <option value="grid">A rectangular array</option>
            <option value="round">Round the point above</option>
            <option value="level">To another level</option>
          </select>
        </label>
        {mode === "level" && (
          <>
            <label className="arch-field">
              Put the copy on level
              <select aria-label="Put the copy on level" value={targetLevel} onChange={(e) => setToLevel(e.target.value)}>
                {sortLevelsByElevation(project.levels).map((l) => <option key={l.id} value={l.id}>{l.name} · FFL {(l.elevation / 1000).toFixed(3)}</option>)}
              </select>
              {onLevels.length ? <span className="arch-transform-on-level" data-testid="selection-level-note">The selection is on {project.levels.filter((l) => onLevels.includes(l.id)).map((l) => l.name).join(", ")}.</span> : null}
            </label>
            <label className="arch-field">
              Shift on the new level (x,y in mm; empty is straight above)
              <input type="text" aria-label="Shift on the new level" placeholder="0,0" value={levelShift} onChange={(e) => setLevelShift(e.target.value)} />
            </label>
            {project.levels.length < 2 ? <p className="arch-note">This design has one level. Add a level (the + Level button above the plan) to copy to it.</p> : null}
          </>
        )}
        {mode === "row" && (
          <>
            <label className="arch-field">
              Copies (1 to {MAX_COPIES})
              <input type="number" step="1" aria-label="Number of copies" value={copies} onChange={(e) => setCopies(e.target.value)} />
            </label>
            <label className="arch-field">
              Step between copies (x,y in mm, or distance&lt;angle)
              <input type="text" aria-label="Step between copies" placeholder="0,7000" value={step} onChange={(e) => setStep(e.target.value)} />
            </label>
          </>
        )}
        {mode === "grid" && (
          <>
            <label className="arch-field">
              Columns
              <input type="number" step="1" aria-label="Columns" value={columns} onChange={(e) => setColumns(e.target.value)} />
            </label>
            <label className="arch-field">
              Rows
              <input type="number" step="1" aria-label="Rows" value={rows} onChange={(e) => setRows(e.target.value)} />
            </label>
            <label className="arch-field">
              Spacing across and down (x,y in mm)
              <input type="text" aria-label="Spacing across and down" placeholder="3000,4000" value={spacing} onChange={(e) => setSpacing(e.target.value)} />
            </label>
          </>
        )}
        {mode === "round" && (
          <>
            <label className="arch-field">
              Copies (1 to {MAX_COPIES})
              <input type="number" step="1" aria-label="Number of copies" value={copies} onChange={(e) => setCopies(e.target.value)} />
            </label>
            <label className="arch-field">
              Angle between copies (degrees)
              <input type="number" step="any" aria-label="Angle between copies" placeholder="90" value={angle} onChange={(e) => setAngle(e.target.value)} />
            </label>
          </>
        )}
        <button
          type="button"
          onClick={() =>
            ask(() => {
              if (mode === "level") { const [dx, dy] = levelShift.trim() ? parseStep(levelShift) : [0, 0]; return { type: "copy", plan: { kind: "level", toLevelId: targetLevel, dx, dy } }; }
              if (mode === "row") { const [dx, dy] = parseStep(step); return { type: "copy", plan: { kind: "line", dx, dy, copies: parseNumber(copies, "the number of copies") } }; }
              if (mode === "grid") { const [dx, dy] = parseGridSpacing(spacing); return { type: "copy", plan: { kind: "grid", dx, dy, columns: parseNumber(columns, "the number of columns"), rows: parseNumber(rows, "the number of rows") } }; }
              return { type: "copy", plan: { kind: "around", about: parseAbout(about, centre), copies: parseNumber(copies, "the number of copies"), degrees: parseNumber(angle, "the angle between copies") } };
            })
          }
        >
          Copy…
        </button>
      </fieldset>
      {problem ? <p role="alert" className="arch-note arch-transform-problem">{problem}</p> : null}
      {pending && preview ? <AffectedItemsPreview title={title} items={preview.items} notes={preview.notes} refusal={preview.refusal} applyLabel={applyLabel} onApply={apply} onCancel={() => setPending(null)} /> : null}
    </details>
  );
}
