import { hiddenVisibilitySummary, toggleHiddenFacet, type ModelVisibility, type VisibilityFacet, type VisibilityGroup } from "./modelVisibility.ts";

const GROUP_LABEL: Record<VisibilityGroup, string> = {
  kind: "Object kind",
  layer: "Discipline or layer",
  phase: "Alteration phase",
};

/**
 * The parts list is closed until it is wanted. Open, it is 28 buttons on a traced model, and it pushed the 3D model off the first screen (the model was the first
 * thing on screen on 27 Oct, before this list arrived). What is hidden stays said in a line under the closed row, so a closed list never hides that something is hidden.
 */
export function ModelVisibilityControls({ facets, value, onChange, disabled = false }: {
  facets: readonly VisibilityFacet[];
  value: ModelVisibility;
  onChange: (next: ModelVisibility) => void;
  disabled?: boolean;
}) {
  const hidden = new Set(value.hidden);
  const hiddenNote = hiddenVisibilitySummary(value);
  return <section className="border-t border-line" aria-label="Model visibility controls" data-testid="model-visibility">
    <details className="px-3 py-2" data-testid="model-visibility-details">
      <summary className="cursor-pointer select-none text-sm font-medium">Show or hide parts</summary>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {(["kind", "layer", "phase"] as const).map((group) => {
          const options = facets.filter((facet) => facet.group === group);
          if (!options.length) return null;
          return <div key={group} className="flex flex-wrap items-center gap-1.5" role="group" aria-label={GROUP_LABEL[group]} data-visibility-group={group}>
            <span className="kicker">{GROUP_LABEL[group]}</span>
            {options.map((facet) => <button key={facet.key} type="button" className="pill min-h-11" disabled={disabled} aria-label={`${hidden.has(facet.key) ? "Show" : "Hide"} ${facet.label}`} aria-pressed={!hidden.has(facet.key)} data-visibility-facet={facet.key} onClick={() => onChange(toggleHiddenFacet(value, facet.key))}>{facet.label}</button>)}
          </div>;
        })}
        {!facets.some((facet) => facet.group === "layer") && <p className="text-xs text-muted" data-testid="model-visibility-no-layer">No discipline or layer labels are assigned to this model.</p>}
        {!facets.some((facet) => facet.group === "phase") && <p className="text-xs text-muted" data-testid="model-visibility-no-phase">No alteration-phase tags are assigned to this model.</p>}
      </div>
    </details>
    {hiddenNote && <p role="status" className="px-3 pb-2 text-xs font-medium text-muted" data-testid="model-visibility-hidden">{hiddenNote}</p>}
  </section>;
}
