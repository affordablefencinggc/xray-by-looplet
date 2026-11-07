import { useState } from "react";
import { normaliseModelSection, type ModelBounds, type ModelSection } from "./modelSection.ts";
import { checkPlaneOffset } from "./sectionPlaneInput.ts";

const axes = ["x", "y", "z"] as const;
const axisLabels = ["X", "Y", "Z"] as const;
const axisIndex = (axis: (typeof axes)[number]) => axes.indexOf(axis);

export function ModelSectionControls({ value, bounds, units = "model units", disabled = false, onChange }: {
  value: ModelSection;
  bounds: ModelBounds;
  units?: string;
  disabled?: boolean;
  onChange: (next: ModelSection) => void;
}) {
  const [planeProblem, setPlaneProblem] = useState<string | null>(null);
  const stepFor = (axis: number) => Math.max((bounds.max[axis]! - bounds.min[axis]!) / 1000, 1e-6);
  const updateFace = (axis: number, face: "min" | "max", next: number) => {
    if (!Number.isFinite(next)) return;
    const minimum = face === "min" ? next : value.box.min[axis]!;
    const maximum = face === "max" ? next : value.box.max[axis]!;
    if (minimum < bounds.min[axis]! || maximum > bounds.max[axis]! || minimum >= maximum) return;
    const min = [...value.box.min] as [number, number, number];
    const max = [...value.box.max] as [number, number, number];
    min[axis] = minimum; max[axis] = maximum;
    onChange(normaliseModelSection({ ...value, box: { ...value.box, min, max } }));
  };
  const updatePlane = (patch: Partial<ModelSection["plane"]>) => onChange(normaliseModelSection({ ...value, plane: { ...value.plane, ...patch } }));

  return <details className="border-t border-line px-3 py-2" data-testid="model-sections" aria-label="Section box and clipping plane controls">
    <summary className="cursor-pointer select-none text-sm font-medium">Section box and clipping plane</summary>
    <div className="mt-2 grid gap-3 text-xs">
      <label className="flex items-center gap-2 font-medium">
        <input type="checkbox" checked={value.box.enabled} disabled={disabled} onChange={(event) => onChange(normaliseModelSection({ ...value, box: { ...value.box, enabled: event.target.checked } }))} />
        Enable six-face section box
      </label>
      <p className="text-muted">Enter each face in {units}, or drag its range handle. The box keeps geometry inside all six faces.</p>
      <div className="grid gap-2 sm:grid-cols-3" aria-label="Section box faces">
        {axes.map((axis, index) => <fieldset key={axis} className="grid gap-1 rounded border border-line p-2">
          <legend className="font-medium">{axisLabels[index]} faces</legend>
          {(["min", "max"] as const).map((face) => {
            const current = value.box[face][index]!;
            const aria = `Section box ${axisLabels[index]} ${face === "min" ? "minimum" : "maximum"} face in ${units}`;
            const low = face === "min" ? bounds.min[index]! : value.box.min[index]! + stepFor(index);
            const high = face === "max" ? bounds.max[index]! : value.box.max[index]! - stepFor(index);
            return <label key={face} className="grid gap-1">
              <span>{face === "min" ? "Minimum" : "Maximum"}</span>
              <input type="number" aria-label={aria} min={low} max={high} step={stepFor(index)} value={current} disabled={disabled || !value.box.enabled} onChange={(event) => updateFace(index, face, Number(event.target.value))} />
              <input type="range" aria-label={`Drag ${axisLabels[index]} ${face} section face in ${units}`} min={low} max={high} step={stepFor(index)} value={current} disabled={disabled || !value.box.enabled || high <= low} onChange={(event) => updateFace(index, face, Number(event.target.value))} />
            </label>;
          })}
        </fieldset>)}
      </div>
      <label className="flex items-center gap-2 font-medium">
        <input type="checkbox" checked={value.plane.enabled} disabled={disabled} onChange={(event) => updatePlane({ enabled: event.target.checked })} />
        Enable single section plane
      </label>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1">Axis
          <select aria-label="Section plane axis" value={value.plane.axis} disabled={disabled || !value.plane.enabled} onChange={(event) => updatePlane({ axis: event.target.value as ModelSection["plane"]["axis"] })}>
            {axes.map((axis) => <option key={axis} value={axis}>{axisLabels[axisIndex(axis)]}</option>)}
          </select>
        </label>
        <label className="grid gap-1">Keep side
          <select aria-label="Section plane kept side" value={value.plane.keep} disabled={disabled || !value.plane.enabled} onChange={(event) => updatePlane({ keep: event.target.value as ModelSection["plane"]["keep"] })}>
            <option value="positive">Positive side</option><option value="negative">Negative side</option>
          </select>
        </label>
        <label className="grid gap-1">Plane position ({units})
          <input type="number" aria-label={`Section plane position in ${units}`} value={value.plane.offset} step={stepFor(axisIndex(value.plane.axis))} disabled={disabled || !value.plane.enabled} onChange={(event) => { const checked = checkPlaneOffset(Number(event.target.value), units); setPlaneProblem(checked.ok ? null : checked.message); if (checked.ok) updatePlane({ offset: checked.offset }); }} />
        </label>
      </div>
      {planeProblem && <p role="alert" className="text-red-700" data-testid="model-section-plane-problem">{planeProblem}</p>}
      <p className="text-muted" data-testid="model-section-cap-note">Closed mesh cuts are capped; open or non-manifold cuts are left uncapped instead of being filled by guess.</p>
    </div>
  </details>;
}
