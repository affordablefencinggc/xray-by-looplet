import { useMemo, useState } from "react";
import { STARTER_TEMPLATES, buildStarterTemplate, type TemplateCategory } from "./starterTemplates.ts";
import type { ArchitectProject } from "../architect/model.ts";
import { checkServicePoints, servicePointTakeoff } from "../architect/servicePoints.ts";
import { derivedBuildingQuantities } from "../architect/derivedQuantities.ts";

const CATEGORIES: ReadonlyArray<{ id: "all" | TemplateCategory; label: string }> = [
  { id: "all", label: "All (16)" },
  { id: "residential", label: "Residential" },
  { id: "commercial", label: "Commercial" },
  { id: "outbuilding", label: "Outbuilding" },
  { id: "outdoor", label: "Outdoor" },
  { id: "fencing", label: "Fencing" },
];

export function StarterTemplatesModal({
  projectId,
  onInsert,
  onClose,
}: {
  projectId: string;
  onInsert: (design: ArchitectProject, label: string) => void;
  onClose: () => void;
}) {
  const [category, setCategory] = useState<"all" | TemplateCategory>("all");
  const [selectedId, setSelectedId] = useState<string>(STARTER_TEMPLATES[0].id);
  const [paramValues, setParamValues] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const p of STARTER_TEMPLATES[0].parameters) init[p.name] = p.defaultValue;
    return init;
  });
  const [includeServicesKit, setIncludeServicesKit] = useState(true);
  const [includeGas, setIncludeGas] = useState(true);

  const visibleTemplates = useMemo(
    () => (category === "all" ? STARTER_TEMPLATES : STARTER_TEMPLATES.filter((t) => t.category === category)),
    [category],
  );
  const activeSpec = STARTER_TEMPLATES.find((t) => t.id === selectedId) ?? STARTER_TEMPLATES[0];

  const selectTemplate = (tid: string) => {
    setSelectedId(tid);
    const spec = STARTER_TEMPLATES.find((t) => t.id === tid);
    if (!spec) return;
    const defaults: Record<string, number> = {};
    for (const p of spec.parameters) defaults[p.name] = p.defaultValue;
    setParamValues(defaults);
  };

  const preview = useMemo(() => {
    try {
      const design = buildStarterTemplate(activeSpec.id, paramValues, {
        projectId,
        includeServicesKit: activeSpec.supportsServicesKit && includeServicesKit,
        includeGas,
      });
      const services = servicePointTakeoff(design);
      const clashes = checkServicePoints(design);
      const derived = derivedBuildingQuantities(design);
      const dpLine = services.find((s) => s.type === "downpipe");
      const ceilLine = derived.find((d) => d.id === "ceiling_linings");
      return { design, services, clashes, dpLine, ceilLine, error: null as string | null };
    } catch (err) {
      return {
        design: null,
        services: [],
        clashes: [],
        dpLine: undefined,
        ceilLine: undefined,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }, [activeSpec.id, activeSpec.supportsServicesKit, includeGas, includeServicesKit, paramValues, projectId]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Start from a parametric template"
      data-testid="starter-templates-modal"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 80,
        background: "rgba(24, 21, 16, 0.48)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: "min(960px, 100%)",
          maxHeight: "90vh",
          overflow: "auto",
          background: "var(--color-surface, #fff)",
          color: "var(--color-ink, #1c1812)",
          borderRadius: "10px",
          border: "1px solid var(--color-line, #d4cbb8)",
          padding: "16px",
          boxShadow: "0 18px 48px rgba(0,0,0,0.22)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", marginBottom: "10px" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "18px" }}>Start from a parametric template (v{activeSpec.version})</h2>
            <p style={{ margin: "2px 0 0", fontSize: "12px", color: "var(--color-muted, #575044)" }}>
              {activeSpec.licence} Concept starting point — not certified; review dimensions and structure.
            </p>
          </div>
          <button type="button" className="pill" onClick={onClose} aria-label="Close templates">
            Close
          </button>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "12px" }}>
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`pill ${category === c.id ? "on" : ""}`}
              onClick={() => setCategory(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "minmax(220px, 280px) minmax(0, 1fr)", gap: "14px" }}>
          <div style={{ display: "grid", gap: "6px", alignContent: "start", maxHeight: "58vh", overflowY: "auto" }}>
            {visibleTemplates.map((t) => (
              <button
                key={t.id}
                type="button"
                data-template-option={t.id}
                className={`pill ${t.id === activeSpec.id ? "on" : ""}`}
                style={{ textAlign: "left", justifyContent: "flex-start", padding: "8px 10px" }}
                onClick={() => selectTemplate(t.id)}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>{t.title}</div>
                  <div style={{ fontSize: "12px", opacity: 0.78 }}>{t.category}{t.supportsServicesKit ? " · v0.2 services kit" : ""}</div>
                </div>
              </button>
            ))}
          </div>

          <div style={{ border: "1px solid var(--color-line, #d4cbb8)", borderRadius: "8px", padding: "12px", background: "var(--color-context-surface, #faf8f3)" }}>
            <h3 style={{ margin: "0 0 8px", fontSize: "16px" }}>{activeSpec.title}</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "10px", marginBottom: "12px" }}>
              {activeSpec.parameters.map((param) => (
                <label key={param.name} style={{ display: "grid", gap: "4px", fontSize: "12px" }}>
                  <span>
                    <strong>{param.label}</strong> ({param.unit}) · {param.min}–{param.max}
                  </span>
                  <input
                    type="number"
                    data-template-param={param.name}
                    min={param.min}
                    max={param.max}
                    step={param.step}
                    value={paramValues[param.name] ?? param.defaultValue}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val)) {
                        setParamValues((prev) => ({ ...prev, [param.name]: val }));
                      }
                    }}
                  />
                </label>
              ))}
            </div>

            {activeSpec.supportsServicesKit && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", marginBottom: "12px", fontSize: "13px" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <input
                    type="checkbox"
                    data-testid="template-services-kit-toggle"
                    checked={includeServicesKit}
                    onChange={(e) => setIncludeServicesKit(e.target.checked)}
                  />
                  Include v0.2 house services kit (downpipes, 2 garden taps, meter box, NBN, HWU, AC)
                </label>
                {includeServicesKit && (
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <input
                      type="checkbox"
                      data-testid="template-gas-toggle"
                      checked={includeGas}
                      onChange={(e) => setIncludeGas(e.target.checked)}
                    />
                    Include gas meter + regulator
                  </label>
                )}
              </div>
            )}

            {preview.error ? (
              <p role="alert" style={{ color: "#991b1b", fontSize: "13px" }}>
                {preview.error}
              </p>
            ) : preview.design ? (
              <div
                data-testid="template-quantity-preview"
                style={{
                  padding: "10px 12px",
                  borderRadius: "6px",
                  background: "#fff",
                  border: "1px solid var(--color-line, #d4cbb8)",
                  fontSize: "13px",
                  marginBottom: "12px",
                }}
              >
                <strong style={{ display: "block", marginBottom: "6px" }}>Live quantity preview (before inserting)</strong>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 16px" }}>
                  <span>Levels: <strong>{preview.design.levels.length}</strong></span>
                  <span>Walls: <strong>{preview.design.walls.length}</strong></span>
                  <span>Openings: <strong>{preview.design.openings.length}</strong></span>
                  <span>Slabs: <strong>{preview.design.slabs.length}</strong></span>
                  <span>Roofs: <strong>{preview.design.roofs.length}</strong></span>
                  <span>Rooms: <strong>{preview.design.roomTags.length}</strong></span>
                  {(preview.design.servicePoints?.length ?? 0) > 0 && (
                    <span>Service points: <strong>{preview.design.servicePoints!.length}</strong></span>
                  )}
                  {(preview.design.footings?.length ?? 0) > 0 && (
                    <span>Footings / piers: <strong>{preview.design.footings!.length}</strong></span>
                  )}
                  {(preview.design.trusses?.length ?? 0) > 0 && (
                    <span>Roof trusses: <strong>{preview.design.trusses!.length}</strong></span>
                  )}
                  {preview.dpLine && (
                    <span>Downpipes: <strong>{preview.dpLine.count} ({preview.dpLine.downpipeTotalM.toFixed(2)} m)</strong></span>
                  )}
                  {preview.ceilLine && (
                    <span>Net room / ceiling area: <strong>{preview.ceilLine.quantity.toFixed(1)} m²</strong></span>
                  )}
                  <span>Service clashes: <strong>{preview.clashes.length}</strong></span>
                </div>
              </div>
            ) : null}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button type="button" className="pill" onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                className="pill primary"
                data-testid="insert-template-btn"
                disabled={!preview.design}
                onClick={() => {
                  if (!preview.design) return;
                  onInsert(preview.design, activeSpec.title);
                }}
              >
                Insert template (1 undo step)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
