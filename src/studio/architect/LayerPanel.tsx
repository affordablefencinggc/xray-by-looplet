import { useMemo, useState } from "react";
import type { ArchitectProject } from "./model";
import { BulkActionPreview, usePending } from "./BulkActionPreview";
import { previewMoveToLayer } from "./bulkActionPreviews";
import {
  DEFAULT_LAYER_ID, MAX_DRAWING_LAYERS, MAX_LAYER_NAME, addLayer, currentLayerOf, currentLayerWarning, isolateLayer, layerRows, moveSelectionToLayer, removeLayer, renameLayer, setLayerLocked,
  setLayerVisible, showAllLayers,
} from "./drawingLayers";
import "./layerPanel.css";

/**
 * Layers (C-06): a layer is a named group of drawn objects. Hide it and the plan, the picks and the sheets leave its objects out; lock it and its objects can be seen and selected but not
 * changed or deleted; isolate it to see it alone. Hiding and locking change the layer and no object. New objects are drawn on the current layer, and the selection can be moved to a layer.
 * (A wall's own `layers` are its material layers, not these.)
 */
export function LayerPanel({
  project,
  selection,
  currentLayerId,
  onCurrentLayer,
  onChange,
  disabled = false,
}: {
  project: ArchitectProject;
  selection: readonly string[];
  currentLayerId: string;
  onCurrentLayer: (id: string) => void;
  /** Make a change to the design as one undo step. Returns false when it was not made; the workspace then shows the reason itself. */
  onChange: (next: ArchitectProject) => boolean;
  disabled?: boolean;
}) {
  const [name, setName] = useState(""), [renaming, setRenaming] = useState<{ id: string; text: string } | null>(null), [target, setTarget] = useState<string | null>(null);
  // What the panel last said, and the revision of the design it was true of: once the design is any other revision (an Undo, an import, an edit made elsewhere) it is not shown.
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string; revision: number } | null>(null);
  const rows = layerRows(project, selection, currentLayerId), current = currentLayerOf(project, currentLayerId), to = rows.some((r) => r.layer.id === target) ? target! : current;
  const warning = currentLayerWarning(project, currentLayerId), allShown = rows.every((r) => r.layer.visible), full = rows.length >= MAX_DRAWING_LAYERS;
  const word = (n: number) => `${n} ${n === 1 ? "object" : "objects"}`;
  // U-10: Move selection shows what it would change before it changes anything; Apply commits the draft it showed.
  const [pendingMove, setPendingMove] = usePending<string>(`${project.revision}|${selection.join("|")}`);
  const movePreview = useMemo(() => (pendingMove ? previewMoveToLayer(project, selection, pendingMove) : null), [pendingMove, project, selection]);

  /** Make the draft and commit it. A refusal by the layer rules (a name taken, a layer that still holds objects) is shown here; one by the workspace is shown where its errors are. */
  function run(done: string, make: () => ArchitectProject, after?: () => void): boolean {
    let next: ArchitectProject;
    try {
      next = make();
    } catch (failure) {
      setMessage({ kind: "error", text: failure instanceof Error ? failure.message : String(failure), revision: project.revision });
      return false;
    }
    if (!onChange(next)) {
      setMessage({ kind: "error", text: "The layer change was not made. The reason is shown with the drawing.", revision: project.revision });
      return false;
    }
    after?.();
    setMessage({ kind: "ok", text: done, revision: project.revision + 1 });
    return true;
  }

  function add() {
    let layerId = "";
    run(`Layer "${name.trim()}" added and made current.`, () => {
      const made = addLayer(project, name);
      layerId = made.layerId;
      return made.draft;
    }, () => {
      onCurrentLayer(layerId);
      setName("");
    });
  }

  return (
    <details className="arch-modify arch-layers" data-testid="layer-panel">
      <summary>
        Layers · {rows.length} · drawing on {rows.find((r) => r.current)!.layer.name}
      </summary>
      <ul aria-label="Layers" className="arch-layer-list">
        {rows.map(({ layer, objects, selected, current: isCurrent, isolated }) => (
          <li key={layer.id} className="arch-layer-row" data-layer-id={layer.id} data-layer-name={layer.name} data-hidden={!layer.visible} data-locked={layer.locked} data-current={isCurrent}>
            <label className="arch-layer-name">
              <input type="radio" name="arch-current-layer" checked={isCurrent} disabled={disabled} onChange={() => { onCurrentLayer(layer.id); setMessage(null); }} aria-label={`Draw on layer ${layer.name}`} />
              <span className="arch-layer-title">{layer.name}</span>
              <small>
                {word(objects)}
                {selected > 0 ? ` · ${selected} selected` : ""}
                {isCurrent ? " · drawing here" : ""}
              </small>
              {!layer.visible && <b className="arch-layer-badge">Hidden</b>}
              {layer.locked && <b className="arch-layer-badge">Locked</b>}
            </label>
            <span className="arch-layer-actions">
              <button type="button" disabled={disabled} aria-pressed={!layer.visible} aria-label={`Hide layer ${layer.name}`} onClick={() => run(layer.visible ? `Layer "${layer.name}" hidden.` : `Layer "${layer.name}" shown.`, () => setLayerVisible(project, layer.id, !layer.visible))}>
                Hide
              </button>
              <button type="button" disabled={disabled} aria-pressed={layer.locked} aria-label={`Lock layer ${layer.name}`} onClick={() => run(layer.locked ? `Layer "${layer.name}" unlocked.` : `Layer "${layer.name}" locked.`, () => setLayerLocked(project, layer.id, !layer.locked))}>
                Lock
              </button>
              <button type="button" disabled={disabled} aria-pressed={isolated} aria-label={`Isolate layer ${layer.name}`} onClick={() => run(isolated ? "Every layer is shown." : `Only layer "${layer.name}" is shown.`, () => (isolated ? showAllLayers(project) : isolateLayer(project, layer.id)))}>
                Isolate
              </button>
              {layer.id !== DEFAULT_LAYER_ID && (
                <>
                  <button type="button" disabled={disabled} aria-label={`Rename layer ${layer.name}`} onClick={() => { setRenaming({ id: layer.id, text: layer.name }); setMessage(null); }}>
                    Rename
                  </button>
                  <button type="button" disabled={disabled} aria-label={`Delete layer ${layer.name}`} onClick={() => run(`Layer "${layer.name}" deleted.`, () => removeLayer(project, layer.id), () => { if (isCurrent) onCurrentLayer(DEFAULT_LAYER_ID); })}>
                    Delete
                  </button>
                </>
              )}
            </span>
            {renaming?.id === layer.id && (
              <form
                className="arch-layer-rename"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (run(`Layer "${layer.name}" renamed to "${renaming.text.trim()}".`, () => renameLayer(project, layer.id, renaming.text))) setRenaming(null);
                }}
              >
                <label className="arch-field">
                  New name for layer {layer.name}
                  <input
                    value={renaming.text}
                    maxLength={MAX_LAYER_NAME}
                    autoFocus
                    onChange={(event) => setRenaming({ id: layer.id, text: event.target.value })}
                    onKeyDown={(event) => { if (event.key === "Escape") setRenaming(null); }}
                  />
                </label>
                <button type="submit" disabled={disabled}>Save name</button>
                <button type="button" onClick={() => setRenaming(null)}>Cancel</button>
              </form>
            )}
          </li>
        ))}
      </ul>
      {warning && <p role="status" className="arch-layer-warning">{warning}</p>}
      <div className="arch-layer-tools">
        <button type="button" disabled={disabled || allShown} onClick={() => run("Every layer is shown.", () => showAllLayers(project))}>
          Show all layers
        </button>
        <label className="arch-field">
          Move selection to layer
          <select aria-label="Move selection to layer" value={to} onChange={(event) => setTarget(event.target.value)} disabled={disabled}>
            {rows.map((r) => (
              <option key={r.layer.id} value={r.layer.id}>{r.layer.name}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={disabled || selection.length === 0}
          onClick={() => {
            const { moved } = moveSelectionToLayer(project, selection, to);
            const layerName = rows.find((r) => r.layer.id === to)!.layer.name;
            if (moved === 0) setMessage({ kind: "error", text: `The selected objects are on layer "${layerName}" already.`, revision: project.revision });
            else setPendingMove(to);
          }}
        >
          Move selection
        </button>
      </div>
      {movePreview && <BulkActionPreview preview={movePreview} onApply={() => { if (movePreview.draft && run(movePreview.done, () => movePreview.draft!)) setPendingMove(null); }} onCancel={() => setPendingMove(null)} />}
      <form className="arch-layer-add" onSubmit={(event) => { event.preventDefault(); add(); }}>
        <label className="arch-field">
          New layer name
          <input value={name} maxLength={MAX_LAYER_NAME} disabled={disabled || full} onChange={(event) => setName(event.target.value)} />
        </label>
        <button type="submit" disabled={disabled || full || !name.trim()}>Add layer</button>
      </form>
      {message && message.revision === project.revision && <p role={message.kind === "error" ? "alert" : "status"} className={`arch-layer-message is-${message.kind}`}>{message.text}</p>}
      <p className="arch-note">
        Hiding a layer takes its objects off the plan and the sheets and out of picking; nothing is deleted. A locked layer's objects can be seen and selected but not changed.
      </p>
    </details>
  );
}
