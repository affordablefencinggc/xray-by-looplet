import { hiddenVisibilitySummary, toggleHiddenFacet, type ModelVisibility, type VisibilityFacet, type VisibilityGroup } from "./modelVisibility.ts";

const GROUP_LABEL: Record<VisibilityGroup, string> = {
  kind: "Object kind",
  layer: "Discipline or layer",
  phase: "Alteration phase",
};

export function ModelVisibilityControls({ facets, value, onChange, disabled = false }: {
  facets: readonly VisibilityFacet[];
  value: ModelVisibility;
  onChange: (next: ModelVisibility) => void;
  disabled?: boolean;
}) {
  const hidden = new Set(value.hidden);
  return <section className="flex flex-wrap items-center gap-2 border-t border-line px-3 py-2" aria-label="Model visibility controls" data-testid="model-visibility">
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
    {hiddenVisibilitySummary(value) && <p role="status" className="text-xs font-medium text-muted" data-testid="model-visibility-hidden">{hiddenVisibilitySummary(value)}</p>}
  </section>;
}
