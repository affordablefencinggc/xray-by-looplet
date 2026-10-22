import { useEffect, useMemo, useRef, useState } from "react";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { KEYBOARD_SHORTCUTS, filterCommands, type CommandAction, type PaletteCommand } from "./paletteCommands";
import "./commandPalette.css";

/** A searchable list of places and actions. Type to filter, Arrow keys to move, Enter to run, Escape to close. */
export function CommandPalette({ onClose, onRun }: { onClose: () => void; onRun: (action: CommandAction) => void }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [help, setHelp] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const results = useMemo(() => filterCommands(query), [query]);
  useEffect(() => { setActive(0); }, [query]);
  useEffect(() => { input.current?.focus(); }, [help]);
  const run = (command: PaletteCommand) => {
    if (command.action.type === "shortcuts") { setHelp(true); return; }
    onClose();
    onRun(command.action);
  };
  if (help) return (
    <WorkspaceDialog title="Keyboard shortcuts" onClose={onClose}>
      <div className="command-palette">
        <table className="command-palette-keys"><tbody>{KEYBOARD_SHORTCUTS.map(k => <tr key={k.keys}><th scope="row"><kbd>{k.keys}</kbd></th><td>{k.does}</td></tr>)}</tbody></table>
        <button type="button" className="pill" onClick={() => setHelp(false)}>Back to commands</button>
      </div>
    </WorkspaceDialog>
  );
  return (
    <WorkspaceDialog title="Commands" onClose={onClose}>
      <div className="command-palette">
        <input
          ref={input}
          role="combobox"
          aria-expanded="true"
          aria-controls="command-palette-list"
          aria-activedescendant={results[active] ? "command-" + results[active].id : undefined}
          aria-label="Search commands"
          placeholder="Type to find a screen or action, for example: price, scale, export"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive(i => Math.min(results.length - 1, i + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive(i => Math.max(0, i - 1)); }
            else if (e.key === "Enter" && results[active]) { e.preventDefault(); run(results[active]); }
          }}
        />
        <ul id="command-palette-list" role="listbox" aria-label="Commands">
          {results.map((c, i) => (
            <li key={c.id} id={"command-" + c.id} role="option" aria-selected={i === active} data-active={i === active ? "true" : undefined}
              onMouseEnter={() => setActive(i)} onClick={() => run(c)}>
              <span>{c.label}</span><small>{c.group}</small>
            </li>
          ))}
        </ul>
        {!results.length && <p role="status">No command matches "{query}". Try a tab name such as Takeoff, Estimate or Checks.</p>}
        <p className="command-palette-hint">Enter runs the highlighted command. Esc closes. Ctrl+K opens this from any screen.</p>
      </div>
    </WorkspaceDialog>
  );
}
