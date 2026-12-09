import { useEffect, useMemo, useRef, useState } from "react";
import { AffectedItemsPreview } from "../AffectedItemsPreview";
import type { ArchitectProject } from "./model.ts";
import { BATCH_FIELDS, describeEdit, fieldSummary, previewDelete, previewDraft, previewEdit, type BatchField } from "./batchEdit.ts";
import { WALL_TYPE_PRESETS, applyWallPresetToSelection, wallPresetSummaryForSelection } from "./wallPresets.ts";
import { namePreview } from "./affectedNames.ts";
import { ENTITY_KINDS, KIND_NAMES, combineSelection, describeSelection, groupByKind, idsOfKind, type EntityKind } from "./selection.ts";

const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

type Pending =
  | { type: "edit"; kind: EntityKind; field: BatchField; value: string | number }
  | { type: "wall-preset"; wallIds: readonly string[]; presetId: string }
  | { type: "delete" };

/**
 * One field of a kind across the selection: the value they share, or an empty box reading "mixed" when they differ.
 * Pressing Enter or leaving the box with a new value commits as one undoable revision (or opens AffectedItemsPreview if refused) (#153).
 */
function BatchFieldBox({ project, ids, kind, field, onCommit }: { project: ArchitectProject; ids: readonly string[]; kind: EntityKind; field: BatchField; onCommit: (value: string | number) => void }) {
  const summary = fieldSummary(project, ids, kind, field.key);
  const current = summary.mixed || summary.value === null ? "" : String(summary.value);
  const [text, setText] = useState(current);
  const submittedRef = useRef(false);
  useEffect(() => {
    setText(current);
    submittedRef.current = false;
  }, [current]);
  const submit = (rawValue: string) => {
    const entered = rawValue.trim();
    if (!entered || entered === current) {
      setText(current);
      return;
    }
    if (field.type === "number") {
      const n = Number(entered);
      if (!Number.isFinite(n)) {
        setText(current);
        return;
      }
      onCommit(n);
    } else {
      onCommit(entered);
    }
  };
  return (
    <label className="arch-field">
      {field.label}
      <input
        type={field.type === "number" ? "number" : "text"}
        step={field.type === "number" ? field.step ?? 1 : undefined}
        value={text}
        placeholder={summary.mixed ? "mixed" : undefined}
        aria-label={`${field.label} (${KIND_NAMES[kind][1]})`}
        data-mixed={summary.mixed ? "true" : undefined}
        onChange={(e) => {
          submittedRef.current = false;
          setText(e.target.value);
        }}
        onBlur={(e) => {
          if (submittedRef.current) {
            submittedRef.current = false;
            return;
          }
          submit(e.currentTarget.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submittedRef.current = true;
            submit(e.currentTarget.value);
            e.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}

/**
 * C-07 and U-10: what the inspector shows when more than one object is selected. For each kind in the selection it shows the fields they share, with "mixed" where they differ; typing a new value
 * asks for a preview of what that would change, listing the objects by id and label with a count, and only Apply commits it (one change, so one Undo). Delete asks for the same preview.
 */
export function MultiSelectionPanel({
  project,
  ids,
  onChange,
  onSelection,
  deleteRequest,
}: {
  project: ArchitectProject;
  ids: readonly string[];
  onChange: (p: ArchitectProject) => boolean;
  onSelection: (ids: string[]) => void;
  /** Counts up each time Delete is pressed on the plan with several objects selected. */
  deleteRequest: number;
}) {
  const [pending, setPending] = useState<Pending | null>(null);
  const groups = useMemo(() => groupByKind(project, ids), [project, ids]);
  const seen = useRef(deleteRequest);
  useEffect(() => {
    if (deleteRequest !== seen.current) {
      seen.current = deleteRequest;
      setPending({ type: "delete" });
    }
  }, [deleteRequest]);
  // A preview describes one design and one selection: when either changes it is stale, so it goes.
  useEffect(() => setPending(null), [project, ids]);
  const preview = useMemo(
    () =>
      !pending
        ? null
        : namePreview(
            project,
            pending.type === "delete"
              ? previewDelete(project, ids)
              : pending.type === "wall-preset"
                ? previewDraft(project, applyWallPresetToSelection(project, pending.wallIds, pending.presetId))
                : previewEdit(project, ids, pending.kind, pending.field.key, pending.value),
          ),
    [pending, project, ids],
  );
  const apply = () => {
    if (!preview || preview.refusal) return;
    const wasDelete = pending?.type === "delete";
    if (onChange(preview.draft)) {
      setPending(null);
      if (wasDelete) onSelection([]);
    }
  };
  return (
    <section className="arch-multi" aria-label="Selected objects" data-testid="multi-selection">
      <p className="arch-multi-summary" role="status">
        {ids.length} objects selected: {describeSelection(project, ids)}
      </p>
      {groups.map(({ kind, ids: group }) => {
        const fields = BATCH_FIELDS[kind] ?? [];
        return (
          <fieldset key={kind} className="arch-multi-kind" data-kind={kind}>
            <legend>
              {capitalised(KIND_NAMES[kind][group.length === 1 ? 0 : 1])} ({group.length})
            </legend>
            {fields.length === 0 ? <p className="arch-note">No property of these can be set for all of them at once.</p> : null}
            {kind === "wall" && (() => {
              const summary = wallPresetSummaryForSelection(project, group);
              return (
                <label className="arch-field">
                  Apply wall type to {group.length} walls ({summary.thicknessLabel})
                  <select
                    aria-label="Apply wall type to selection"
                    data-testid="multi-wall-preset-select"
                    value={summary.presetId}
                    onChange={(e) => {
                      const nextPreset = e.target.value;
                      if (nextPreset === "mixed" || nextPreset === "custom") return;
                      const draft = applyWallPresetToSelection(project, group, nextPreset);
                      if (!onChange(draft)) {
                        setPending({ type: "wall-preset", wallIds: group, presetId: nextPreset });
                      }
                    }}
                  >
                    {summary.mixed && <option value="mixed">Mixed wall types</option>}
                    {summary.presetId === "custom" && <option value="custom">Custom assembly</option>}
                    {WALL_TYPE_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </label>
              );
            })()}
            {fields.map((field) => (
              <BatchFieldBox
                key={field.key}
                project={project}
                ids={group}
                kind={kind}
                field={field}
                onCommit={(value) => {
                  const checked = previewEdit(project, group, kind, field.key, value);
                  if (!checked.refusal && checked.items.length > 0 && onChange(checked.draft)) {
                    setPending(null);
                    return;
                  }
                  setPending({ type: "edit", kind, field, value });
                }}
              />
            ))}
          </fieldset>
        );
      })}
      <div className="arch-multi-actions">
        <button type="button" className="arch-delete" onClick={() => setPending({ type: "delete" })}>
          Delete {ids.length} selected…
        </button>
        <button type="button" className="arch-secondary" onClick={() => onSelection([])}>
          Clear selection
        </button>
      </div>
      {pending && preview ? (
        <AffectedItemsPreview
          title={
            pending.type === "delete"
              ? `Delete ${describeSelection(project, ids)}`
              : pending.type === "wall-preset"
                ? `Apply ${WALL_TYPE_PRESETS.find((p) => p.id === pending.presetId)?.label ?? pending.presetId} to ${pending.wallIds.length} walls`
                : describeEdit(project, ids, pending.kind, pending.field, pending.value)
          }
          items={preview.items}
          notes={preview.notes}
          refusal={preview.refusal}
          applyLabel={pending.type === "delete" ? "Delete" : "Apply"}
          onApply={apply}
          onCancel={() => setPending(null)}
        />
      ) : null}
    </section>
  );
}

/**
 * Select all of a kind: one button for each kind that has objects on the level, with how many. A press replaces the selection with all of them; shift adds them and control or command toggles them.
 */
export function SelectAllOfKind({
  project,
  levelId,
  selection,
  onSelection,
}: {
  project: ArchitectProject;
  levelId: string;
  selection: readonly string[];
  onSelection: (ids: string[]) => void;
}) {
  const counts = ENTITY_KINDS.map((kind) => ({ kind, ids: idsOfKind(project, kind, levelId) })).filter((entry) => entry.ids.length > 0);
  if (!counts.length) return null;
  return (
    <details className="arch-select-kinds">
      <summary>Select all of a kind</summary>
      <div className="arch-select-kind-buttons" role="group" aria-label="Select all of a kind">
        {counts.map(({ kind, ids }) => (
          <button
            key={kind}
            type="button"
            aria-label={`Select all ${KIND_NAMES[kind][1]} (${ids.length})`}
            onClick={(e) => onSelection(combineSelection(selection, ids, e.shiftKey ? "add" : e.ctrlKey || e.metaKey ? "toggle" : "replace"))}
          >
            {KIND_NAMES[kind][1]} ({ids.length})
          </button>
        ))}
      </div>
    </details>
  );
}
