import { useEffect, useState } from "react";
import type { ArchitectProject, Point } from "./model";
import { addLocalOrigin, clearProjectOrigin, localOriginsOf, projectOriginOf, removeLocalOrigin, setProjectOrigin, updateLocalOrigin, MAX_ORIGIN_NAME } from "./coordinateSystems";
import "./coordinatesPanel.css";

/** What the person typed, as a number: an empty or unreadable field is NaN, which the rules refuse with a sentence. */
const typed = (text: string) => (text.trim() === "" ? Number.NaN : Number(text));
const show = (n: number) => String(Math.round(n * 1e6) / 1e6);

/**
 * Coordinates (C-05): where the design's (0, 0) is in the world (the project origin), and named local origins (user coordinate systems). With a project origin a DXF is written in world
 * coordinates; a local origin is written as a UCS. The cursor in the status bar reads in the design, in the world and in the local origin picked here.
 */
export function CoordinatesPanel({
  project,
  cursor,
  localId,
  onLocalId,
  onChange,
  disabled = false,
}: {
  project: ArchitectProject;
  cursor: Point;
  /** The local origin the cursor is read in, or "" for none. */
  localId: string;
  onLocalId: (id: string) => void;
  /** Make a change to the design as one undo step. Returns false when it was not made; the workspace then shows the reason itself. */
  onChange: (next: ArchitectProject) => boolean;
  disabled?: boolean;
}) {
  const origin = projectOriginOf(project), locals = localOriginsOf(project);
  const [fields, setFields] = useState(() => ({ easting: origin ? show(origin.easting) : "", northing: origin ? show(origin.northing) : "", height: origin ? show(origin.height) : "0" }));
  const [fresh, setFresh] = useState({ name: "", x: "0", y: "0", rotation: "0" });
  const [editing, setEditing] = useState<{ id: string; name: string; x: string; y: string; rotation: string } | null>(null);
  // What the panel last said, and the revision of the design it was true of: once the design is any other revision (an Undo, an import, an edit made elsewhere) it is not shown.
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string; revision: number } | null>(null);
  const picked = locals.some((o) => o.id === localId) ? localId : "";
  // An undo, a redo or an import changes the project origin from outside: the fields show it.
  useEffect(() => setFields({ easting: origin ? show(origin.easting) : "", northing: origin ? show(origin.northing) : "", height: origin ? show(origin.height) : "0" }), [origin?.easting, origin?.northing, origin?.height]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Make the draft and commit it. A refusal by the rules (a number out of range, a name taken) is shown here; one by the workspace is shown where its errors are. */
  function run(done: string, make: () => ArchitectProject, after?: () => void): boolean {
    let next: ArchitectProject;
    try {
      next = make();
    } catch (failure) {
      setMessage({ kind: "error", text: failure instanceof Error ? failure.message : String(failure), revision: project.revision });
      return false;
    }
    if (!onChange(next)) {
      setMessage({ kind: "error", text: "The change was not made. The reason is shown with the drawing.", revision: project.revision });
      return false;
    }
    after?.();
    setMessage({ kind: "ok", text: done, revision: project.revision + 1 });
    return true;
  }

  return (
    <details className="arch-modify arch-coordinates" data-testid="coordinates-panel">
      <summary>
        Coordinates · {origin ? `project origin E ${show(origin.easting)} N ${show(origin.northing)}` : "no project origin"} · {locals.length} local {locals.length === 1 ? "origin" : "origins"}
      </summary>
      <form
        className="arch-coordinates-project"
        onSubmit={(event) => {
          event.preventDefault();
          run("Project origin set.", () => setProjectOrigin(project, { easting: typed(fields.easting), northing: typed(fields.northing), height: typed(fields.height) }));
        }}
      >
        <fieldset disabled={disabled}>
          <legend>Project origin: where the design's (0, 0) is in the world, in metres</legend>
          <label className="arch-field">
            Easting m
            <input value={fields.easting} inputMode="decimal" onChange={(event) => setFields({ ...fields, easting: event.target.value })} />
          </label>
          <label className="arch-field">
            Northing m
            <input value={fields.northing} inputMode="decimal" onChange={(event) => setFields({ ...fields, northing: event.target.value })} />
          </label>
          <label className="arch-field">
            Height m
            <input value={fields.height} inputMode="decimal" onChange={(event) => setFields({ ...fields, height: event.target.value })} />
          </label>
          <button type="submit">Set project origin</button>
          <button type="button" disabled={!origin} onClick={() => run("Project origin cleared.", () => clearProjectOrigin(project), () => setFields({ easting: "", northing: "", height: "0" }))}>
            Clear project origin
          </button>
        </fieldset>
      </form>
      <ul aria-label="Local origins" className="arch-coordinates-list">
        {locals.map((o) => (
          <li key={o.id} data-origin-name={o.name}>
            <span className="arch-coordinates-name">
              <strong>{o.name}</strong>
              <small>
                at X {show(o.x)} · Y {show(o.y)} mm, axis turned {show(o.rotation)} degrees
              </small>
            </span>
            <span className="arch-coordinates-actions">
              <button type="button" disabled={disabled} aria-label={`Move local origin ${o.name} to the cursor`} onClick={() => run(`${o.name} moved to the cursor.`, () => updateLocalOrigin(project, o.id, { x: Math.round(cursor[0] * 1000) / 1000, y: Math.round(cursor[1] * 1000) / 1000 }))}>
                Use cursor
              </button>
              <button type="button" disabled={disabled} aria-label={`Edit local origin ${o.name}`} onClick={() => { setEditing({ id: o.id, name: o.name, x: show(o.x), y: show(o.y), rotation: show(o.rotation) }); setMessage(null); }}>
                Edit
              </button>
              <button type="button" disabled={disabled} aria-label={`Delete local origin ${o.name}`} onClick={() => run(`${o.name} deleted.`, () => removeLocalOrigin(project, o.id), () => { if (picked === o.id) onLocalId(""); })}>
                Delete
              </button>
            </span>
            {editing?.id === o.id && (
              <form
                className="arch-coordinates-edit"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (run(`${editing.name.trim()} saved.`, () => updateLocalOrigin(project, o.id, { name: editing.name, x: typed(editing.x), y: typed(editing.y), rotation: typed(editing.rotation) }))) setEditing(null);
                }}
              >
                <label className="arch-field">Name<input value={editing.name} maxLength={MAX_ORIGIN_NAME} onChange={(event) => setEditing({ ...editing, name: event.target.value })} /></label>
                <label className="arch-field">X mm<input value={editing.x} inputMode="decimal" onChange={(event) => setEditing({ ...editing, x: event.target.value })} /></label>
                <label className="arch-field">Y mm<input value={editing.y} inputMode="decimal" onChange={(event) => setEditing({ ...editing, y: event.target.value })} /></label>
                <label className="arch-field">Axis degrees<input value={editing.rotation} inputMode="decimal" onChange={(event) => setEditing({ ...editing, rotation: event.target.value })} /></label>
                <button type="submit" disabled={disabled}>Save local origin</button>
                <button type="button" onClick={() => setEditing(null)}>Cancel</button>
              </form>
            )}
          </li>
        ))}
      </ul>
      <form
        className="arch-coordinates-add"
        onSubmit={(event) => {
          event.preventDefault();
          let created = "";
          run(`Local origin "${fresh.name.trim()}" added.`, () => {
            const made = addLocalOrigin(project, fresh.name, typed(fresh.x), typed(fresh.y), typed(fresh.rotation));
            created = made.originId;
            return made.draft;
          }, () => {
            onLocalId(created);
            setFresh({ name: "", x: "0", y: "0", rotation: "0" });
          });
        }}
      >
        <fieldset disabled={disabled}>
          <legend>New local origin (a user coordinate system; its v axis points up the plan)</legend>
          <label className="arch-field">Name<input value={fresh.name} maxLength={MAX_ORIGIN_NAME} onChange={(event) => setFresh({ ...fresh, name: event.target.value })} /></label>
          <label className="arch-field">X mm<input value={fresh.x} inputMode="decimal" onChange={(event) => setFresh({ ...fresh, x: event.target.value })} /></label>
          <label className="arch-field">Y mm<input value={fresh.y} inputMode="decimal" onChange={(event) => setFresh({ ...fresh, y: event.target.value })} /></label>
          <label className="arch-field">Axis degrees<input value={fresh.rotation} inputMode="decimal" onChange={(event) => setFresh({ ...fresh, rotation: event.target.value })} /></label>
          <button type="button" onClick={() => setFresh({ ...fresh, x: show(cursor[0]), y: show(cursor[1]) })}>Take X and Y from the cursor</button>
          <button type="submit" disabled={!fresh.name.trim()}>Add local origin</button>
        </fieldset>
      </form>
      <label className="arch-field arch-coordinates-readout">
        Also read the cursor in
        <select aria-label="Also read the cursor in" value={picked} onChange={(event) => onLocalId(event.target.value)}>
          <option value="">The design{origin ? " and the world" : ""} only</option>
          {locals.map((o) => (
            <option key={o.id} value={o.id}>{o.name}</option>
          ))}
        </select>
      </label>
      {message && message.revision === project.revision && <p role={message.kind === "error" ? "alert" : "status"} className={`arch-coordinates-message is-${message.kind}`}>{message.text}</p>}
      <p className="arch-note">
        The project origin does not turn the design: its x axis is east. A DXF written with a project origin is in world coordinates (millimetres), and a DXF drawn far from the origin is brought
        back to it on import with the project origin set to where it was.
      </p>
    </details>
  );
}
