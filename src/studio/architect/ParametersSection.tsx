import { useEffect, useId, useState } from "react";
import type { ArchitectProject } from "./model";
import { addOffsetWall, addParameter, addRectangleRoom, addRoomOutline, addWallLength, constraintOn, constraintParams, deleteParameter, describeConstraint, parameterNamed, parameterUse, releaseRoomOutline, removeConstraint, roomOf, setParameter } from "./parameters.ts";
import "./parametersSection.css";

const typed = (text: string) => (text.trim() === "" ? Number.NaN : Number(text));
const shown = (n: number) => String(Math.round(n * 1e6) / 1e6);

/**
 * One parameter's value, in millimetres: taken when the field is left or Enter is pressed. A refused value stays in the box, marked invalid and described by the refusal (as the inspector's other number fields do), only for
 * as long as the refusal is shown: any change to the design (`revision`) puts the stored value back.
 */
function ValueRow({ label, value, revision, refusalId, onTake }: { label: string; value: number; revision: number; refusalId?: string; onTake: (v: number) => void }) {
  const [text, setText] = useState(shown(value));
  useEffect(() => setText(shown(value)), [value, revision]);
  const take = () => { if (typed(text) !== value) onTake(typed(text)); };
  return (
    <label className="arch-field">
      {label} mm
      <input value={text} inputMode="decimal" aria-label={`Parameter ${label} mm`} aria-invalid={refusalId ? true : undefined} aria-describedby={refusalId} onChange={(event) => setText(event.target.value)} onBlur={take} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); take(); } }} />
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
  const [open, setOpen] = useState(false), [message, setMessage] = useState<{ text: string; revision: number; field?: string } | null>(null), alertId = useId();
  const [name, setName] = useState(""), [value, setValue] = useState("");
  const [cornerX, setCornerX] = useState("0"), [cornerY, setCornerY] = useState("0"), [widthName, setWidthName] = useState("Width"), [widthValue, setWidthValue] = useState("4000"), [depthName, setDepthName] = useState("Depth"), [depthValue, setDepthValue] = useState("3000");
  const [gapName, setGapName] = useState("Gap"), [gapValue, setGapValue] = useState("1000"), [side, setSide] = useState<"left" | "right">("left");
  // C-11: the length of the selected wall as it is now, offered as the value of a new length parameter.
  const [lengthName, setLengthName] = useState("Length"), [lengthValue, setLengthValue] = useState("");
  const wallLengthNow = wall ? Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]) : 0;
  useEffect(() => setLengthValue(wall ? shown(wallLengthNow) : ""), [wall?.id, wallLengthNow]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setMessage(null), [selection.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  if (part === "object" && !driver && !outlineRoom) return null;

  /** Make a change; a refusal is kept with the revision it was made at (and the parameter whose box holds the refused value, if one does). */
  function run(make: () => ArchitectProject, then?: () => void, field?: string) {
    let next: ArchitectProject;
    try { next = make(); } catch (failure) { setMessage({ text: failure instanceof Error ? failure.message : String(failure), revision: project.revision, field }); return; }
    if (onChange(next)) { setMessage(null); then?.(); } else setMessage({ text: "The change was not made. The reason is shown with the drawing.", revision: project.revision, field });
  }
  const shownMessage = message && message.revision === project.revision ? message : null;
  const alert = shownMessage && <p role="alert" id={alertId} className="arch-parameters-message">{shownMessage.text}{shownMessage.field ? " What you typed is still in the box." : ""}</p>;
  const valueRow = (name: string, value: number) => <ValueRow key={name} label={name} value={value} revision={project.revision} refusalId={shownMessage?.field === name ? alertId : undefined} onTake={(v) => run(() => setParameter(project, name, v), undefined, name)} />;
  const usedBy = driver ? constraintParams(driver) : outlineRoom ? constraintParams(outlineRoom) : [];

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
  if (part === "object")
    return (
      <section className="arch-parameters arch-parameters-driven" aria-label="Driven wall" data-testid="driven-wall">
        {alert}
        {driver!.kind === "wallLength"
          ? <p>This wall's length is driven by {describeConstraint(driver!)}. You can still move or turn the wall; change the parameter here to lengthen or shorten it, or remove the constraint to edit the wall freely.</p>
          : <p>This wall is driven by {describeConstraint(driver!)}. Its ends follow the parameters: change them here, or remove the constraint to edit the wall freely.</p>}
        {usedBy.map((n) => { const param = parameterNamed(project, n); return param ? valueRow(n, param.value) : null; })}
        <button type="button" disabled={disabled} onClick={() => run(() => removeConstraint(project, driver!.id))}>Remove constraint</button>
      </section>
    );

  return (
    <details className="arch-parameters" data-testid="parameters-panel" open={open} onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}>
      <summary>Parameters · {parameters.length} {parameters.length === 1 ? "parameter" : "parameters"} · {constraints.length} {constraints.length === 1 ? "constraint" : "constraints"}</summary>
      {alert}
      <p>A parameter is a named dimension in millimetres. A rectangle room, an offset wall and the length of a wall can be driven by parameters: change one and the walls follow. A rectangle room can also carry its floor slab and its roof, which follow it. Room tags, drawn shapes and dimensions are not driven.</p>
      {parameters.map((p) => (
        <div key={p.id} className="arch-parameters-row" data-testid="parameter-row">
          {valueRow(p.name, p.value)}
          <span>{parameterUse(project, p.name)} {parameterUse(project, p.name) === 1 ? "constraint" : "constraints"}</span>
          <button type="button" disabled={disabled} aria-label={`Delete parameter ${p.name}`} onClick={() => run(() => deleteParameter(project, p.name))}>Delete</button>
        </div>
      ))}
      <form className="arch-parameters-add" onSubmit={(event) => { event.preventDefault(); run(() => addParameter(project, name, typed(value)), () => { setName(""); setValue(""); }); }}>
        <h3>New parameter</h3>
        <label className="arch-field">Parameter name<input value={name} maxLength={30} aria-label="New parameter name" disabled={disabled} onChange={(event) => setName(event.target.value)} /></label>
        <label className="arch-field">Value mm<input value={value} inputMode="decimal" aria-label="New parameter value mm" disabled={disabled} onChange={(event) => setValue(event.target.value)} /></label>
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
      {constraints.length > 0 && (
        <div className="arch-parameters-constraints">
          <h3>Constraints</h3>
          <ul>
            {constraints.map((c) => (
              <li key={c.id} data-testid="constraint-row">
                <span>{describeConstraint(c)}</span>
                <button type="button" disabled={disabled} aria-label={`Remove constraint ${describeConstraint(c)}`} onClick={() => run(() => removeConstraint(project, c.id))}>Remove</button>
                {c.kind === "rectangle" && (["slab", "roof"] as const).map((kind) => {
                  const word = kind === "slab" ? "floor slab" : "roof", has = kind === "slab" ? c.slabId : c.roofId;
                  return has
                    ? <button key={kind} type="button" disabled={disabled} aria-label={`Release the ${word} of ${describeConstraint(c)}`} onClick={() => run(() => releaseRoomOutline(project, c.id, kind))}>Release {word}</button>
                    : <button key={kind} type="button" disabled={disabled} aria-label={`Add a ${word} to ${describeConstraint(c)}`} onClick={() => { let made: ReturnType<typeof addRoomOutline> | undefined; run(() => { made = addRoomOutline(project, c.id, kind); return made.project; }, () => { if (made && onSelection) onSelection([made.id]); }); }}>Add {word}</button>;
                })}
              </li>
            ))}
          </ul>
        </div>
      )}
    </details>
  );
}
