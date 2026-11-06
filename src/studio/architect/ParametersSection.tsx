import { useEffect, useId, useState } from "react";
import type { ArchitectProject } from "./model";
import type { WallRelation, WallRelationConstraint } from "./parameterSchema.ts";
import { addFormulaParameter, addOffsetWall, addParameter, addRectangleRoom, addRoomOutline, addWallLength, addWallRelation, constraintOn, constraintParams, deleteParameter, describeConstraint, formulaUsers, parameterNamed, parameterUse, releaseRoomOutline, removeConstraint, roomOf, setParameter, setParameterFormula } from "./parameters.ts";
import "./parametersSection.css";

const typed = (text: string) => (text.trim() === "" ? Number.NaN : Number(text));
const shown = (n: number) => String(Math.round(n * 1e6) / 1e6);
const endWord = (end: "a" | "b" | undefined) => (end === "a" ? "start" : "end");
/** What a wall relation fixes and what it leaves free, for the inspector section of a wall it drives. */
function relationNote(c: WallRelationConstraint, baseName: string): string {
  if (c.relation === "joined") return `The ${endWord(c.end)} of this wall is joined to the ${endWord(c.baseEnd)} of ${baseName} and follows it. The other end is the wall's own: move it on the drawing or in the fields. Remove the relation to move the joined end freely.`;
  if (c.relation === "equalLength") return `This wall is kept the same length as ${baseName}: its length follows ${baseName}. You can still move or turn the wall. Remove the relation to lengthen or shorten it freely.`;
  return `This wall is kept ${c.relation} to ${baseName}: its direction follows ${baseName}. You can still move the wall or lengthen it along its line. Turn ${baseName} to turn this wall, or remove the relation to turn it freely.`;
}

/**
 * One parameter's value, in millimetres (read-only, and said to come from its formula, when it has one): taken when the field is left or Enter is pressed. A refused value stays in the box, marked invalid and described by the refusal (as the inspector's other number fields do), only for
 * as long as the refusal is shown: any change to the design (`revision`) puts the stored value back.
 */
function ValueRow({ label, value, revision, refusalId, onTake, formula, messageKey = "" }: { label: string; value: number; revision: number; refusalId?: string; onTake: (v: number) => void; formula?: string; messageKey?: string }) {
  const [text, setText] = useState(shown(value));
  // A box goes back to its stored value when the design changes, or when another box is refused (the box that is refused keeps what was typed).
  useEffect(() => { if (!refusalId) setText(shown(value)); }, [value, revision, messageKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const take = () => { if (formula === undefined && typed(text) !== value) onTake(typed(text)); };
  return (
    <label className="arch-field">
      {label} mm{formula === undefined ? "" : ` = ${formula}`}
      <input value={text} inputMode="decimal" readOnly={formula !== undefined} aria-label={`Parameter ${label} mm`} aria-invalid={refusalId ? true : undefined} aria-describedby={refusalId} onChange={(event) => setText(event.target.value)} onBlur={take} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); take(); } }} />
    </label>
  );
}

/** One parameter's formula: taken when the field is left or Enter is pressed; an empty box takes the formula off (the parameter keeps its value as a number). A refused formula stays in the box, marked invalid, while its refusal is shown. */
function FormulaRow({ name, formula, revision, refusalId, onTake, messageKey = "" }: { name: string; formula?: string; revision: number; refusalId?: string; onTake: (text: string) => void; messageKey?: string }) {
  const [text, setText] = useState(formula ?? "");
  useEffect(() => { if (!refusalId) setText(formula ?? ""); }, [formula, revision, messageKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const take = () => { if (text.trim() !== (formula ?? "")) onTake(text); };
  return (
    <label className="arch-field">
      Formula for {name} (empty for a number)
      <input value={text} aria-label={`Parameter ${name} formula`} aria-invalid={refusalId ? true : undefined} aria-describedby={refusalId} placeholder="e.g. Width * 0.75" onChange={(event) => setText(event.target.value)} onBlur={take} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); take(); } }} />
    </label>
  );
}

/**
 * C-11 in the right-hand inspector, in two parts mounted at two places. The "object" part comes with a selected wall's own controls: for a wall a constraint drives, what drives it, the parameters' values to change and
 * "Remove constraint"; for the floor slab or roof of a rectangle room, the room that carries it, the same values and "Release". The "library" part comes after them: a closed "Parameters" panel with the parameters (each value is
 * typed in millimetres and every wall, slab and roof it drives follows in the same step), a new parameter, a rectangle room made from two parameters, an offset wall made from the selected wall and a parameter, and the constraints
 * with their removal (a rectangle room also with Add floor slab, Add roof and their release). Every change is one undo step; a refusal is shown here in words.
 */
export function ParametersSection({ project, selection, levelId, onChange, onSelection, disabled = false, part }: { part: "object" | "library"; project: ArchitectProject; selection: readonly string[]; levelId: string; onChange: (next: ArchitectProject) => boolean; onSelection?: (ids: string[]) => void; disabled?: boolean }) {
  const parameters = project.parameters ?? [], constraints = project.constraints ?? [];
  const wall = selection.length === 1 ? project.walls.find((w) => w.id === selection[0]) : undefined;
  const driver = wall ? constraintOn(project, wall.id) : undefined;
  // The floor slab or roof of a rectangle room, when that is what is selected.
  const outlineKind = selection.length === 1 ? (project.slabs.some((s) => s.id === selection[0]) ? "slab" : project.roofs.some((r) => r.id === selection[0]) ? "roof" : undefined) : undefined;
  const outlineRoom = outlineKind ? roomOf(project, selection[0]!) : undefined;
  const [help, setHelp] = useState(false);
  const [open, setOpen] = useState(false), [message, setMessage] = useState<{ text: string; revision: number; field?: string } | null>(null), alertId = useId();
  const [name, setName] = useState(""), [value, setValue] = useState(""), [formulaText, setFormulaText] = useState("");
  const [cornerX, setCornerX] = useState("0"), [cornerY, setCornerY] = useState("0"), [widthName, setWidthName] = useState("Width"), [widthValue, setWidthValue] = useState("4000"), [depthName, setDepthName] = useState("Depth"), [depthValue, setDepthValue] = useState("3000");
  const [gapName, setGapName] = useState("Gap"), [gapValue, setGapValue] = useState("1000"), [side, setSide] = useState<"left" | "right">("left");
  // C-11: the length of the selected wall as it is now, offered as the value of a new length parameter.
  const [lengthName, setLengthName] = useState("Length"), [lengthValue, setLengthValue] = useState("");
  const wallLengthNow = wall ? Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]) : 0;
  useEffect(() => setLengthValue(wall ? shown(wallLengthNow) : ""), [wall?.id, wallLengthNow]); // eslint-disable-line react-hooks/exhaustive-deps
  // C-11: a relation of the selected wall to another wall of its level (nothing chosen until the other wall is: a relation is never made to a wall picked for the person).
  const [relation, setRelation] = useState<WallRelation>("parallel"), [relationBase, setRelationBase] = useState(""), [relationEnd, setRelationEnd] = useState<"a" | "b">("a"), [relationBaseEnd, setRelationBaseEnd] = useState<"a" | "b">("b");
  useEffect(() => setRelationBase(""), [wall?.id]);
  useEffect(() => setMessage(null), [selection.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  if (part === "object" && !driver && !outlineRoom) return null;

  /** Make a change; a refusal is kept with the revision it was made at (and the parameter whose box holds the refused value, if one does). */
  function run(make: () => ArchitectProject, then?: () => void, field?: string) {
    let next: ArchitectProject;
    try { next = make(); } catch (failure) { setMessage({ text: failure instanceof Error ? failure.message : String(failure), revision: project.revision, field }); return; }
    if (onChange(next)) { setMessage(null); then?.(); } else setMessage({ text: "The change was not made. The reason is shown with the drawing.", revision: project.revision, field });
  }
  const shownMessage = message && message.revision === project.revision ? message : null;
  const inABox = shownMessage?.field !== undefined && !shownMessage.field.endsWith("/delete");
  const alertParagraph = shownMessage && <p role="alert" id={alertId} className="arch-parameters-message">{shownMessage.text}{inABox ? " What you typed is still in the box." : ""}</p>;
  // A refusal that belongs to a parameter's box or Delete button is shown in that parameter's row of the panel; every other refusal, and every refusal in the inspector's own section, is shown at the top.
  const messageKey = shownMessage ? `${shownMessage.field ?? ""}|${shownMessage.text}` : "";
  const rowOwns = (name: string) => shownMessage?.field === name || shownMessage?.field === `${name}/formula` || shownMessage?.field === `${name}/delete`;
  const alert = part === "library" && parameters.some((x) => rowOwns(x.name)) ? null : alertParagraph;
  const valueRow = (name: string, value: number) => <ValueRow key={name} label={name} value={value} formula={parameterNamed(project, name)?.formula} revision={project.revision} messageKey={messageKey} refusalId={shownMessage?.field === name ? alertId : undefined} onTake={(v) => run(() => setParameter(project, name, v), undefined, name)} />;
  const usedBy = driver ? constraintParams(driver) : outlineRoom ? constraintParams(outlineRoom) : [];
  // The walls the selected wall could be related to: the others on its level.
  const otherWalls = wall ? project.walls.filter((w) => w.id !== wall.id && w.levelId === wall.levelId) : [];

  if (part === "object" && outlineRoom && outlineKind && !driver) {
    const word = outlineKind === "slab" ? "floor slab" : "roof";
    return (
      <section className="arch-parameters arch-parameters-driven" aria-label={`Driven ${word}`} data-testid="driven-outline">
        {alert}
        <p>This {word} follows the rectangle room {outlineRoom.widthParam} by {outlineRoom.depthParam}: its outline is the room's four corners, so it changes with the parameters. Change them here, release it from the room to edit its outline freely, or remove the room's constraint.</p>
        {usedBy.map((n) => { const param = parameterNamed(project, n); return param ? valueRow(n, param.value) : null; })}
        <button type="button" disabled={disabled} onClick={() => run(() => releaseRoomOutline(project, outlineRoom.id, outlineKind))}>Release {word}</button>
      </section>
    );
  }
  if (part === "object" && driver?.kind === "wallRelation") {
    const baseName = project.walls.find((w) => w.id === driver.baseWallId)?.name ?? "its base wall";
    return (
      <section className="arch-parameters arch-parameters-driven" aria-label="Driven wall" data-testid="driven-wall">
        {alert}
        <p>{relationNote(driver, baseName)}</p>
        {onSelection && <button type="button" disabled={disabled} onClick={() => onSelection([driver.baseWallId])}>Select {baseName}</button>}
        <button type="button" disabled={disabled} onClick={() => run(() => removeConstraint(project, driver.id))}>Remove constraint</button>
      </section>
    );
  }
  if (part === "object")
    return (
      <section className="arch-parameters arch-parameters-driven" aria-label="Driven wall" data-testid="driven-wall">
        {alert}
        {driver!.kind === "wallLength"
          ? <p>This wall's length is driven by {describeConstraint(driver!, project)}. You can still move or turn the wall; change the parameter here to lengthen or shorten it, or remove the constraint to edit the wall freely.</p>
          : <p>This wall is driven by {describeConstraint(driver!, project)}. Its ends follow the parameters: change them here, or remove the constraint to edit the wall freely.</p>}
        {usedBy.map((n) => { const param = parameterNamed(project, n); return param ? valueRow(n, param.value) : null; })}
        <button type="button" disabled={disabled} onClick={() => run(() => removeConstraint(project, driver!.id))}>Remove constraint</button>
      </section>
    );

  return (
    <details className="arch-parameters" data-testid="parameters-panel" open={open} onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}>
      <summary>Parameters · {parameters.length} {parameters.length === 1 ? "parameter" : "parameters"} · {constraints.length} {constraints.length === 1 ? "constraint" : "constraints"}</summary>
      {alert}
      <p>A parameter is a named dimension in millimetres: a number you type, or a formula of other parameters, such as Width * 0.75. A rectangle room, an offset wall and the length of a wall can be driven by parameters: change one and everything that depends on it follows. A rectangle room can also carry its floor slab and its roof, which follow it. A wall can be kept parallel or perpendicular to another wall, the same length as it, or joined to it, with no parameter: change the other wall and it follows. Room tags, drawn shapes and dimensions are not driven.</p>
      <button type="button" className="arch-parameters-help-toggle" aria-expanded={help} onClick={() => setHelp(!help)}>What a formula can use</button>
      {help && <p className="arch-parameters-help">Numbers, parameter names (any case), + - * / and brackets, and the functions min, max, abs, ceil, floor and round. ceil, floor and round take an optional step to round to: ceil(Width, 600) rounds Width up to a multiple of 600. A formula that cannot be worked out (an unknown name, a circle, a division by zero, a value outside 1 to 1,000,000 mm) is refused and says why.</p>}
      {parameters.map((p) => {
        const users = formulaUsers(project, p.name), uses = parameterUse(project, p.name);
        return (
          <div key={p.id} className="arch-parameters-row" data-testid="parameter-row">
            {valueRow(p.name, p.value)}
            <FormulaRow name={p.name} formula={p.formula} revision={project.revision} messageKey={messageKey} refusalId={shownMessage?.field === `${p.name}/formula` ? alertId : undefined} onTake={(text) => run(() => setParameterFormula(project, p.name, text), undefined, `${p.name}/formula`)} />
            <span>{uses} {uses === 1 ? "constraint" : "constraints"}{users.length ? ` · used by the formula of ${users.join(", ")}` : ""}</span>
            <button type="button" disabled={disabled} aria-label={`Delete parameter ${p.name}`} onClick={() => run(() => deleteParameter(project, p.name), undefined, `${p.name}/delete`)}>Delete</button>
            {rowOwns(p.name) && alertParagraph}
          </div>
        );
      })}
      <form className="arch-parameters-add" onSubmit={(event) => { event.preventDefault(); run(() => (formulaText.trim() ? addFormulaParameter(project, name, formulaText) : addParameter(project, name, typed(value))), () => { setName(""); setValue(""); setFormulaText(""); }); }}>
        <h3>New parameter</h3>
        <label className="arch-field">Parameter name<input value={name} maxLength={30} aria-label="New parameter name" disabled={disabled} onChange={(event) => setName(event.target.value)} /></label>
        <label className="arch-field">Value mm<input value={value} inputMode="decimal" aria-label="New parameter value mm" disabled={disabled || formulaText.trim() !== ""} onChange={(event) => setValue(event.target.value)} /></label>
        <label className="arch-field">Or a formula<input value={formulaText} aria-label="New parameter formula" placeholder="e.g. Width * 0.75" disabled={disabled} onChange={(event) => setFormulaText(event.target.value)} /></label>
        <button type="submit" disabled={disabled}>Add parameter</button>
      </form>
      <form className="arch-parameters-room" onSubmit={(event) => { event.preventDefault(); run(() => addRectangleRoom(project, { levelId, origin: [typed(cornerX), typed(cornerY)], widthName, width: typed(widthValue), depthName, depth: typed(depthValue) }).project); }}>
        <h3>Rectangle room</h3>
        <label className="arch-field">Corner X mm<input value={cornerX} inputMode="decimal" aria-label="Room corner X mm" disabled={disabled} onChange={(event) => setCornerX(event.target.value)} /></label>
        <label className="arch-field">Corner Y mm<input value={cornerY} inputMode="decimal" aria-label="Room corner Y mm" disabled={disabled} onChange={(event) => setCornerY(event.target.value)} /></label>
        <label className="arch-field">Width parameter<input value={widthName} aria-label="Room width parameter" disabled={disabled} onChange={(event) => setWidthName(event.target.value)} /></label>
        <label className="arch-field">Width mm (new parameter)<input value={widthValue} inputMode="decimal" aria-label="Room width mm" disabled={disabled} onChange={(event) => setWidthValue(event.target.value)} /></label>
        <label className="arch-field">Depth parameter<input value={depthName} aria-label="Room depth parameter" disabled={disabled} onChange={(event) => setDepthName(event.target.value)} /></label>
        <label className="arch-field">Depth mm (new parameter)<input value={depthValue} inputMode="decimal" aria-label="Room depth mm" disabled={disabled} onChange={(event) => setDepthValue(event.target.value)} /></label>
        <button type="submit" disabled={disabled}>Make rectangle room</button>
      </form>
      {wall && !driver && (
        <form className="arch-parameters-offset" onSubmit={(event) => { event.preventDefault(); let made: ReturnType<typeof addOffsetWall> | undefined; run(() => { made = addOffsetWall(project, { baseWallId: wall.id, distanceName: gapName, distance: typed(gapValue), side }); return made.project; }, () => { if (made && onSelection) onSelection([made.wallId]); }); }}>
          <h3>Offset wall from {wall.name}</h3>
          <label className="arch-field">Distance parameter<input value={gapName} aria-label="Offset distance parameter" disabled={disabled} onChange={(event) => setGapName(event.target.value)} /></label>
          <label className="arch-field">Distance mm (new parameter)<input value={gapValue} inputMode="decimal" aria-label="Offset distance mm" disabled={disabled} onChange={(event) => setGapValue(event.target.value)} /></label>
          <label className="arch-field">Side, looking from the wall's start to its end<select value={side} aria-label="Offset side" disabled={disabled} onChange={(event) => setSide(event.target.value as "left" | "right")}><option value="left">Left</option><option value="right">Right</option></select></label>
          <button type="submit" disabled={disabled}>Make offset wall</button>
        </form>
      )}
      {wall && !driver && (
        <form className="arch-parameters-length" onSubmit={(event) => { event.preventDefault(); run(() => addWallLength(project, { wallId: wall.id, lengthName, length: typed(lengthValue) }).project); }}>
          <h3>Drive the length of {wall.name}</h3>
          <label className="arch-field">Length parameter<input value={lengthName} aria-label="Wall length parameter" disabled={disabled} onChange={(event) => setLengthName(event.target.value)} /></label>
          <label className="arch-field">Length mm (new parameter)<input value={lengthValue} inputMode="decimal" aria-label="Wall length mm" disabled={disabled} onChange={(event) => setLengthValue(event.target.value)} /></label>
          <button type="submit" disabled={disabled}>Drive this wall's length</button>
        </form>
      )}
      {wall && !driver && (
        <form className="arch-parameters-relation" onSubmit={(event) => { event.preventDefault(); run(() => addWallRelation(project, { wallId: wall.id, baseWallId: relationBase, relation, ...(relation === "joined" ? { end: relationEnd, baseEnd: relationBaseEnd } : {}) }).project); }}>
          <h3>Relate {wall.name} to another wall</h3>
          <label className="arch-field">Relation<select value={relation} aria-label="Wall relation" disabled={disabled} onChange={(event) => setRelation(event.target.value as WallRelation)}><option value="parallel">Parallel to</option><option value="perpendicular">Perpendicular to</option><option value="equalLength">The same length as</option><option value="joined">Joined to</option></select></label>
          <label className="arch-field">Other wall<select value={relationBase} aria-label="Relation base wall" disabled={disabled} onChange={(event) => setRelationBase(event.target.value)}><option value="">Choose a wall</option>{otherWalls.map((w) => <option key={w.id} value={w.id}>{otherWalls.filter((x) => x.name === w.name).length > 1 ? `${w.name} (from ${Math.round(w.a[0])}, ${Math.round(w.a[1])})` : w.name}</option>)}</select></label>
          {relation === "joined" && (
            <>
              <label className="arch-field">The end of {wall.name} to join<select value={relationEnd} aria-label="Relation wall end" disabled={disabled} onChange={(event) => setRelationEnd(event.target.value as "a" | "b")}><option value="a">Start</option><option value="b">End</option></select></label>
              <label className="arch-field">Joined to the other wall's<select value={relationBaseEnd} aria-label="Relation base end" disabled={disabled} onChange={(event) => setRelationBaseEnd(event.target.value as "a" | "b")}><option value="a">Start</option><option value="b">End</option></select></label>
            </>
          )}
          <button type="submit" disabled={disabled}>Make relation</button>
        </form>
      )}
      {constraints.length > 0 && (
        <div className="arch-parameters-constraints">
          <h3>Constraints</h3>
          <ul>
            {constraints.map((c) => (
              <li key={c.id} data-testid="constraint-row">
                <span>{describeConstraint(c, project)}</span>
                <button type="button" disabled={disabled} aria-label={`Remove constraint ${describeConstraint(c, project)}`} onClick={() => run(() => removeConstraint(project, c.id))}>Remove</button>
                {c.kind === "rectangle" && (["slab", "roof"] as const).map((kind) => {
                  const word = kind === "slab" ? "floor slab" : "roof", has = kind === "slab" ? c.slabId : c.roofId;
                  return has
                    ? <button key={kind} type="button" disabled={disabled} aria-label={`Release the ${word} of ${describeConstraint(c, project)}`} onClick={() => run(() => releaseRoomOutline(project, c.id, kind))}>Release {word}</button>
                    : <button key={kind} type="button" disabled={disabled} aria-label={`Add a ${word} to ${describeConstraint(c, project)}`} onClick={() => { let made: ReturnType<typeof addRoomOutline> | undefined; run(() => { made = addRoomOutline(project, c.id, kind); return made.project; }, () => { if (made && onSelection) onSelection([made.id]); }); }}>Add {word}</button>;
                })}
              </li>
            ))}
          </ul>
        </div>
      )}
    </details>
  );
}
