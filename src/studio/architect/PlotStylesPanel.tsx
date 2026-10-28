import { useEffect, useState } from "react";
import type { ArchitectProject } from "./model";
import {
  MAX_PLOT_WEIGHT_MM,
  MIN_PLOT_WEIGHT_MM,
  PLOT_ROLES,
  PLOT_ROLE_LABELS,
  plotStylesSchema,
  type PlotRole,
  type PlotStyles,
} from "./plotStyles";
import "./plotStyles.css";

type Entry = { colour?: string; weightMm?: number };
type Field = "colour" | "weight";
/** What the last save or refusal said, and which box it is about (null: the whole row or the whole table). */
type Message = { role: PlotRole | null; field: Field | null; kind: "ok" | "error"; text: string };
const PEN_WEIGHTS = [0.13, 0.18, 0.25, 0.35, 0.5, 0.7, 1];

/** A box that keeps what is typed until Enter or leaving the box commits it, and goes back with Escape. */
function DraftInput({
  label,
  caption,
  value,
  list,
  disabled,
  invalid,
  onCommit,
  onCancel,
}: {
  label: string;
  caption: string;
  value: string;
  list?: string;
  disabled: boolean;
  invalid: boolean;
  onCommit: (text: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(value);
  // Back to the stored value when it changes, and when a refusal shown on this box is replaced by anything else: a refused text must not stay behind beside a "Saved." note.
  useEffect(() => {
    if (!invalid) setDraft(value);
  }, [value, invalid]);
  const commit = () => {
    const text = draft.trim();
    if (text !== value) onCommit(text);
    else setDraft(value);
  };
  return (
    <label className="arch-plot-field">
      {caption}
      <input
        aria-label={label}
        aria-invalid={invalid || undefined}
        value={draft}
        list={list}
        placeholder="Default"
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          } else if (e.key === "Escape") {
            setDraft(value);
            onCancel();
          }
        }}
      />
    </label>
  );
}

/**
 * Drawing sheets > Plot styles (C-13): a pen colour and a line weight in millimetres on paper for each kind of mark. The paper preview and
 * the exported PDF are drawn from the same marks, so what is declared here is what both show.
 */
export function PlotStylesPanel({
  project,
  onChange,
  disabled = false,
}: {
  project: ArchitectProject;
  onChange: (p: ArchitectProject) => boolean;
  disabled?: boolean;
}) {
  const [message, setMessage] = useState<Message | null>(null);
  const styles: PlotStyles = project.plotStyles ?? {};
  const declared = PLOT_ROLES.filter((role) => styles[role]).length;

  function save(role: PlotRole | null, entry: Entry | null, field: Field | null = null) {
    const next: Record<string, Entry> = role === null ? {} : { ...styles };
    if (role !== null) {
      if (entry && (entry.colour !== undefined || entry.weightMm !== undefined)) next[role] = entry;
      else delete next[role];
    }
    const parsed = plotStylesSchema.safeParse(next);
    if (!parsed.success) {
      setMessage({ role, field, kind: "error", text: "That plot style is not valid and was not saved." });
      return;
    }
    const draft = structuredClone(project);
    if (Object.keys(parsed.data).length) draft.plotStyles = parsed.data;
    else delete draft.plotStyles;
    setMessage(
      onChange(draft)
        ? { role, field, kind: "ok", text: "Saved. The paper preview and the next PDF export use it." }
        : { role, field, kind: "error", text: "The plot style was not saved. Your previous styles are unchanged." },
    );
  }
  function setColour(role: PlotRole, typed: string) {
    const entry: Entry = { ...(styles[role] ?? {}) };
    if (typed === "") delete entry.colour;
    else {
      const hex = /^[0-9a-fA-F]{6}$/.test(typed) ? `#${typed}` : typed;
      if (!/^#[0-9a-fA-F]{6}$/.test(hex)) {
        setMessage({ role, field: "colour", kind: "error", text: "A colour is six hex digits such as #112233. Nothing was saved." });
        return;
      }
      entry.colour = hex;
    }
    save(role, entry, "colour");
  }
  function setWeight(role: PlotRole, typed: string) {
    const entry: Entry = { ...(styles[role] ?? {}) };
    if (typed === "") delete entry.weightMm;
    else {
      const mm = Number(typed.replace(",", "."));
      if (!Number.isFinite(mm) || mm < MIN_PLOT_WEIGHT_MM || mm > MAX_PLOT_WEIGHT_MM) {
        setMessage({ role, field: "weight", kind: "error", text: `A line weight is between ${MIN_PLOT_WEIGHT_MM} and ${MAX_PLOT_WEIGHT_MM} mm on paper. Nothing was saved.` });
        return;
      }
      entry.weightMm = mm;
    }
    save(role, entry, "weight");
  }

  return (
    <details className="arch-sheet-archive arch-plot-styles" data-testid="plot-styles">
      <summary>Plot styles{declared ? ` (${declared} set)` : ""}</summary>
      <p>
        Choose the pen colour and the line weight, in millimetres on the printed sheet, for each kind of mark. The paper preview and the exported PDF
        both use them. A row left on Default keeps the colour the app gives it and a weight that follows the sheet scale. Text takes a colour only.
      </p>
      {message && message.role === null && (
        <p role={message.kind === "error" ? "alert" : "status"} className={`arch-plot-message is-${message.kind}`}>
          {message.text}
        </p>
      )}
      <ul>
        {PLOT_ROLES.map((role) => {
          const label = PLOT_ROLE_LABELS[role],
            entry: Entry = styles[role] ?? {},
            here = message?.role === role ? message : null;
          return (
            <li key={role} data-plot-role={role}>
              <span className="arch-plot-role">
                <strong>{label.name}</strong>
                <small>{label.covers}</small>
              </span>
              <span
                className={`arch-plot-swatch${entry.colour ? "" : " is-default"}`}
                style={entry.colour ? { background: entry.colour } : undefined}
                aria-hidden="true"
              />
              <DraftInput
                label={`${label.name} colour`}
                caption="Colour"
                value={entry.colour ?? ""}
                disabled={disabled}
                invalid={here?.kind === "error" && here.field === "colour"}
                onCommit={(typed) => setColour(role, typed)}
                onCancel={() => setMessage(null)}
              />
              {role !== "text" && (
                <DraftInput
                  label={`${label.name} line weight in millimetres`}
                  caption="Weight (mm)"
                  value={entry.weightMm === undefined ? "" : String(entry.weightMm)}
                  list="arch-pen-weights"
                  disabled={disabled}
                  invalid={here?.kind === "error" && here.field === "weight"}
                  onCommit={(typed) => setWeight(role, typed)}
                  onCancel={() => setMessage(null)}
                />
              )}
              <button type="button" disabled={disabled || !styles[role]} aria-label={`Reset ${label.name} to default`} onClick={() => save(role, null)}>
                Reset
              </button>
              {here && (
                <p role={here.kind === "error" ? "alert" : "status"} className={`arch-plot-message is-${here.kind}`}>
                  {here.text}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <datalist id="arch-pen-weights">
        {PEN_WEIGHTS.map((mm) => (
          <option key={mm} value={mm} />
        ))}
      </datalist>
      <div className="arch-sheet-actions">
        <button type="button" disabled={disabled || declared === 0} onClick={() => save(null, null)}>
          Reset all plot styles
        </button>
      </div>
    </details>
  );
}
