import { useEffect, useMemo, useRef, useState } from "react";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { KEYBOARD_SHORTCUTS, searchCommands, type CommandAction, type ContentAction, type PaletteCommand, type ProjectContent } from "./paletteCommands";
import { useStudio } from "./store";
import { useSheetLifecycle } from "./useSheetLifecycle";
import "./commandPalette.css";

/** Focus the takeoff item's name field once the Measure pane has drawn it (a few frames at most). */
function focusTakeoffItem(name: string, framesLeft = 30) {
  const field = [...document.querySelectorAll<HTMLInputElement>("input.takeoff-item-name")].find((input) => input.value === name);
  if (field) {
    // Scroll the panels that hold the field, but never the page itself: scrollIntoView would also shift the fixed page and leave a blank band.
    for (let panel = field.parentElement; panel && panel !== document.body && panel !== document.documentElement; panel = panel.parentElement) {
      if (getComputedStyle(panel).overflowY === "visible" || panel.scrollHeight <= panel.clientHeight) continue;
      const box = panel.getBoundingClientRect(), at = field.getBoundingClientRect();
      panel.scrollTop += at.top - box.top - (box.height - at.height) / 2;
    }
    field.focus({ preventScroll: true });
    return;
  }
  if (framesLeft > 0) requestAnimationFrame(() => focusTakeoffItem(name, framesLeft - 1));
}

/** Go to a drawing, sheet, measured run or takeoff item in the open project (U-02). */
async function goToContent(action: ContentAction) {
  const studio = () => useStudio.getState();
  const openDrawing = async (documentId: string | undefined) => { if (documentId && studio().job.activeDocumentId !== documentId) await studio().selectDocument(documentId); };
  if (action.type === "document") { await openDrawing(action.documentId); studio().setPane("sheets"); }
  else if (action.type === "sheet") { await openDrawing(action.documentId); studio().setPane("measure"); studio().setSheet(action.sheet); }
  else if (action.type === "run") {
    await openDrawing(studio().job.runs.find((run) => run.id === action.runId)?.sourceRef?.documentId);
    studio().setPane("measure"); studio().setSheet(action.sheet); studio().selectRun(action.runId);
  } else { studio().setPane("measure"); focusTakeoffItem(action.name); }
}

/** A searchable list of places, actions and, once something is typed, the project's own drawings, sheets, runs and takeoff items. */
export function CommandPalette({ onClose, onRun }: { onClose: () => void; onRun: (action: CommandAction) => void }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [help, setHelp] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const job = useStudio((state) => state.job);
  const activeDocument = job.documents.find((d) => d.id === job.activeDocumentId && d.source !== "sample");
  const { value: organisation } = useSheetLifecycle(job.id, activeDocument);
  const content = useMemo((): ProjectContent => ({
    documents: job.documents, activeDocumentId: job.activeDocumentId, runs: job.runs, takeoffItems: job.takeoffItems ?? [],
    sheets: organisation?.pages ?? Array.from({ length: activeDocument?.pageCount ?? 0 }, (_, pageIndex) => ({ pageIndex, name: `Sheet ${pageIndex + 1}` })),
  }), [job, organisation, activeDocument]);
  const results = useMemo(() => searchCommands(query, content), [query, content]);
  useEffect(() => { setActive(0); }, [query]);
  useEffect(() => { input.current?.focus(); }, [help]);
  // The shortcut view replaces the content of the same dialog: the search box that had focus is gone, so focus goes to the way back (C2).
  useEffect(() => { if (help) back.current?.focus(); }, [help]);
  const run = (command: PaletteCommand) => {
    if (command.action.type === "shortcuts") { setHelp(true); return; }
    onClose();
    const action = command.action;
    if (action.type === "document" || action.type === "sheet" || action.type === "run" || action.type === "takeoffItem") void goToContent(action);
    else onRun(action);
  };
  if (help) return (
    <WorkspaceDialog title="Keyboard shortcuts" onClose={onClose}>
      <div className="command-palette" onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); } }}>
        <table className="command-palette-keys"><tbody>{KEYBOARD_SHORTCUTS.map(k => <tr key={k.keys}><th scope="row"><kbd>{k.keys}</kbd></th><td>{k.does}</td></tr>)}</tbody></table>
        <button type="button" ref={back} className="pill" onClick={() => setHelp(false)}>Back to commands</button>
      </div>
    </WorkspaceDialog>
  );
  return (
    <WorkspaceDialog title="Commands" onClose={onClose}>
      <div className="command-palette" onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); } }}>
        <input
          ref={input}
          role="combobox"
          aria-expanded="true"
          aria-controls="command-palette-list"
          aria-activedescendant={results[active] ? "command-" + results[active].id : undefined}
          aria-label="Search commands"
          placeholder="Type to find a screen, action, sheet, run or takeoff item, for example: price, scale, export"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive(i => Math.min(results.length - 1, i + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive(i => Math.max(0, i - 1)); }
            else if (e.key === "Enter" && results[active]) { e.preventDefault(); run(results[active]); }
          }}
        />
        {results.length > 0 ? (
          <ul id="command-palette-list" role="listbox" aria-label="Commands">
            {results.map((c, i) => (
              <li key={c.id} id={"command-" + c.id} role="option" aria-selected={i === active} data-active={i === active ? "true" : undefined}
                onMouseMove={() => { if (active !== i) setActive(i); }} onClick={() => run(c)}>
                <span>{c.label}</span><small>{c.group}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status" className="command-palette-empty" data-testid="command-palette-empty">
            No matches for "{query}". Try a screen name (Takeoff, Design, Estimate, Checks), an export (DXF, IFC, CSV, quote PDF), or a sheet, run or takeoff item.
          </p>
        )}
        <p className="command-palette-hint">Enter runs the highlighted command. Esc closes. Ctrl+K opens this from any screen.</p>
      </div>
    </WorkspaceDialog>
  );
}
