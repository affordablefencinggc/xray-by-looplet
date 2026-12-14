import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Archive, Camera, Columns2, Download, Eye, EyeOff, GitCompare, Layers, Maximize2, Minimize2, RotateCcw, Sparkles, Sun, X } from "lucide-react";
import { STREET_DEFAULTS, type StreetSettings } from "./studyGround";
import "./presentDock.css";

const panels = [
  { key: "lighting", label: "Lighting", title: "Lighting & sky", icon: Sun },
  { key: "materials", label: "Materials", title: "Materials & glass", icon: Layers },
  { key: "scenes", label: "Scenes", title: "Saved scenes", icon: Camera },
  { key: "export", label: "Export", title: "Export & passes", icon: Download },
] as const;
type Panel = typeof panels[number];

export type PresentStreetEffectsProps = {
  settings: StreetSettings;
  compare: boolean;
  onChange: (settings: StreetSettings) => void;
  onToggleCompare: () => void;
  onReset: () => void;
};

export type PresentPathTraceProps = {
  rendering: { completed: number; total: number } | null;
  busy: boolean;
  onRender32: () => void;
  onRender64: () => void;
  onCancel: () => void;
  diffActive: boolean;
  diffSummary: string | null;
  onToggleDiff: () => void;
  batchExport: { completed: number; total: number } | null;
  sceneCount: number;
  onBatchExport4K: () => void;
  onCancelBatchExport4K: () => void;
};

export type PresentMagazinePhotoProps = {
  available: boolean;
  availabilityMessage: string;
  rendering: boolean;
  busy: boolean;
  hasResult: boolean;
  overlayOpen: boolean;
  onRender: () => void;
  onCancel: () => void;
  onToggleOverlay: () => void;
};

type PresentDockProps = {
  panels: Record<Panel["key"], ReactNode>;
  streetEffects?: PresentStreetEffectsProps;
  pathTrace?: PresentPathTraceProps;
  magazinePhoto?: PresentMagazinePhotoProps;
  status: string | null;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  onExit: () => void;
};

const STREET_SLIDERS: ReadonlyArray<{ key: keyof StreetSettings; label: string }> = [
  { key: "shade", label: "Canopy shade" },
  { key: "gaps", label: "Sunlight gaps" },
  { key: "aggregate", label: "Bitumen aggregate" },
  { key: "wear", label: "Tyre & kerb wear" },
];

/** The presentation owns its own shortcuts only while the orbit controls are mounted. */
export function PresentDock({ panels: content, streetEffects, pathTrace, magazinePhoto, status, fullscreen, onToggleFullscreen, onExit }: PresentDockProps) {
  const [drawer, setDrawer] = useState<Panel | null>(null);
  const [hidden, setHidden] = useState(false);
  const panelId = useId();
  const overlay = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const toggleHud = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  function closeDrawer() {
    setDrawer(null);
    trigger.current?.focus({ preventScroll: true });
  }

  function toggle() {
    setDrawer(null);
    restoreFocus.current = overlay.current?.contains(document.activeElement) ?? false;
    setHidden(value => !value);
  }

  useEffect(() => {
    if (drawer) close.current?.focus({ preventScroll: true });
    if (restoreFocus.current) {
      toggleHud.current?.focus({ preventScroll: true });
      restoreFocus.current = false;
    }
  }, [drawer, hidden]);

  useEffect(() => {
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !overlay.current?.contains(event.target)) setDrawer(null);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "Escape" && drawer) {
        event.preventDefault();
        closeDrawer();
      } else if (event.key.toLowerCase() === "h") {
        if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], [role="textbox"], [aria-modal="true"]')) return;
        event.preventDefault();
        toggle();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    if (drawer) document.addEventListener("pointerdown", dismissOutside, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", dismissOutside, true);
    };
  }, [drawer]);

  return (
    <div className="present-overlay" ref={overlay} data-hud-hidden={hidden}>
      {hidden ? (
        <button type="button" ref={toggleHud} data-testid="present-show-hud" aria-keyshortcuts="H"
          title="Show HUD (H)" aria-label="Show HUD" onClick={toggle}>
          <Eye size={18} />
        </button>
      ) : (
        <>
          <section className="present-mode-dock" data-testid="present-mode-dock" aria-label="Present Mode studio controls">
            {panels.map(panel => (
              <button type="button" key={panel.key} data-testid={`present-drawer-${panel.key}`}
                aria-expanded={drawer === panel} aria-controls={drawer === panel ? panelId : undefined}
                title={panel.title} aria-label={panel.title}
                onClick={event => {
                  trigger.current = event.currentTarget;
                  setDrawer(drawer === panel ? null : panel);
                }}>
                <panel.icon size={18} />
                <span>{panel.label}</span>
              </button>
            ))}
            <span className="present-divider" aria-hidden="true" />
            <button type="button" data-testid="present-fullscreen-studio" aria-pressed={fullscreen}
              aria-label={fullscreen ? "Exit Full-Screen" : "Full-Screen Studio"}
              title={fullscreen ? "Exit Full-Screen (Esc)" : "Expand to edge-to-edge Full-Screen Presentation Studio"}
              onClick={onToggleFullscreen}>
              {fullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
            <button type="button" ref={toggleHud} data-testid="present-hide-hud" aria-keyshortcuts="H"
              title="Hide HUD (H)" aria-label="Hide HUD" onClick={toggle}>
              <EyeOff size={18} />
              <span>Hide HUD <kbd>H</kbd></span>
            </button>
            <button type="button" data-testid="present-exit-btn" aria-label="Exit Present Mode" title="Exit Present Mode" onClick={onExit}>
              <X size={18} /><span>Exit</span>
            </button>
          </section>
          {drawer && (
            <section key={drawer.key} id={panelId} aria-label={drawer.title} className="present-drawer">
              <div className="present-drawer-heading">
                <strong>{drawer.title}</strong>
                <button type="button" ref={close} aria-label="Close panel" onClick={closeDrawer}><X size={17} /></button>
              </div>
              {content[drawer.key]}
              {drawer.key === "export" && magazinePhoto && (
                <div
                  data-testid="present-magazine-photo-section"
                  style={{
                    borderTop: "1px solid rgba(255, 255, 255, 0.16)",
                    paddingTop: "10px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                    fontSize: "13px",
                  }}
                >
                  <p
                    style={{
                      margin: 0,
                      fontSize: "12px",
                      lineHeight: 1.4,
                      color: "#e2f7f2",
                    }}
                  >
                    {magazinePhoto.available
                      ? "1-click Magazine Photo Render (Geometry-Lock AI editorial photography locked to exact 3D walls, roof & openings)"
                      : magazinePhoto.availabilityMessage}
                  </p>
                  {magazinePhoto.rendering ? (
                    <button
                      type="button"
                      data-testid="present-cancel-magazine-photo"
                      style={{ minHeight: "44px", fontSize: "13px", background: "rgba(239, 68, 68, 0.22)", borderColor: "rgba(248, 113, 113, 0.45)" }}
                      onClick={magazinePhoto.onCancel}
                    >
                      <X size={15} />
                      Cancel Magazine Photo Render
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="present-magazine-photo-btn"
                      disabled={!magazinePhoto.available || magazinePhoto.busy}
                      title={magazinePhoto.available ? "Capture 4 Geometry-Lock passes and generate an editorial architectural photograph locked to this 3D view" : magazinePhoto.availabilityMessage}
                      style={{
                        minHeight: "44px",
                        fontSize: "13px",
                        fontWeight: 600,
                        background: magazinePhoto.available ? "rgba(16, 185, 129, 0.26)" : undefined,
                        borderColor: magazinePhoto.available ? "rgba(110, 231, 183, 0.5)" : undefined,
                      }}
                      onClick={magazinePhoto.onRender}
                    >
                      <Sparkles size={15} />
                      Magazine Photo Render (AI)
                    </button>
                  )}
                  {magazinePhoto.hasResult && !magazinePhoto.rendering && (
                    <button
                      type="button"
                      data-testid="present-magazine-photo-toggle"
                      aria-pressed={magazinePhoto.overlayOpen}
                      style={{ minHeight: "44px", fontSize: "13px" }}
                      onClick={magazinePhoto.onToggleOverlay}
                    >
                      <Columns2 size={15} />
                      {magazinePhoto.overlayOpen ? "Hide Before / After Photo" : "Compare Before / After Photo"}
                    </button>
                  )}
                </div>
              )}
              {drawer.key === "export" && pathTrace && (
                <div
                  data-testid="present-pathtrace-section"
                  style={{
                    borderTop: "1px solid rgba(255, 255, 255, 0.16)",
                    paddingTop: "10px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                    fontSize: "13px",
                  }}
                >
                  <p
                    style={{
                      margin: 0,
                      fontSize: "12px",
                      lineHeight: 1.4,
                      color: "#cfe8e3",
                    }}
                    title="Built on Three.js progressive accumulation; upstream three-gpu-pathtracer (MIT) awaits offline package approval."
                  >
                    Path-Trace Accumulation (Three.js progressive GI + SSAO; upstream three-gpu-pathtracer MIT awaits offline package approval)
                  </p>
                  {pathTrace.rendering ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <div
                        role="progressbar"
                        data-testid="present-pathtrace-progress"
                        aria-label="Path-trace sample accumulation progress"
                        aria-valuemin={0}
                        aria-valuemax={pathTrace.rendering.total}
                        aria-valuenow={pathTrace.rendering.completed}
                        style={{
                          height: "8px",
                          width: "100%",
                          borderRadius: "999px",
                          background: "rgba(255, 255, 255, 0.14)",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            height: "100%",
                            width: `${Math.round((pathTrace.rendering.completed / Math.max(1, pathTrace.rendering.total)) * 100)}%`,
                            background: "#93e5d2",
                            transition: "width 120ms linear",
                          }}
                        />
                      </div>
                      <button
                        type="button"
                        data-testid="present-cancel-pathtrace"
                        style={{ minHeight: "44px", fontSize: "13px", background: "rgba(239, 68, 68, 0.22)", borderColor: "rgba(248, 113, 113, 0.45)" }}
                        onClick={pathTrace.onCancel}
                      >
                        <X size={15} />
                        Cancel path-trace ({pathTrace.rendering.completed}/{pathTrace.rendering.total})
                      </button>
                    </div>
                  ) : (
                    <div className="present-dock-pair">
                      <button
                        type="button"
                        data-testid="present-pathtrace-32"
                        disabled={pathTrace.busy}
                        title="Render 32-sample progressive Halton AA + solar-disk penumbra + hemisphere GI + SSAO still (upstream three-gpu-pathtracer MIT awaits offline package approval)"
                        style={{ minHeight: "44px", fontSize: "13px" }}
                        onClick={pathTrace.onRender32}
                      >
                        <Sparkles size={15} />
                        Path-trace 32×
                      </button>
                      <button
                        type="button"
                        data-testid="present-pathtrace-64"
                        disabled={pathTrace.busy}
                        title="Render 64-sample progressive Halton AA + solar-disk penumbra + hemisphere GI + SSAO still (upstream three-gpu-pathtracer MIT awaits offline package approval)"
                        style={{ minHeight: "44px", fontSize: "13px" }}
                        onClick={pathTrace.onRender64}
                      >
                        <Sparkles size={15} />
                        Path-trace 64×
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    data-testid="present-geometry-lock-diff"
                    aria-pressed={pathTrace.diffActive}
                    disabled={pathTrace.busy}
                    title="Compare rendered still against Geometry-Lock edge and depth buffers"
                    style={{ minHeight: "44px", fontSize: "13px", justifyContent: "flex-start" }}
                    onClick={pathTrace.onToggleDiff}
                  >
                    <GitCompare size={15} />
                    <span>{pathTrace.diffActive ? "Hide Geometry-Lock diff" : "Geometry-Lock diff overlay"}</span>
                    {pathTrace.diffSummary && (
                      <span style={{ marginLeft: "auto", fontSize: "12px", opacity: 0.9 }}>
                        {pathTrace.diffSummary}
                      </span>
                    )}
                  </button>
                  {pathTrace.batchExport ? (
                    <button
                      type="button"
                      data-testid="present-cancel-batch-4k"
                      style={{ minHeight: "44px", fontSize: "13px", background: "rgba(239, 68, 68, 0.22)", borderColor: "rgba(248, 113, 113, 0.45)" }}
                      onClick={pathTrace.onCancelBatchExport4K}
                    >
                      <X size={15} />
                      Cancel 4K ZIP ({pathTrace.batchExport.completed}/{pathTrace.batchExport.total})
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="present-batch-export-4k"
                      disabled={pathTrace.busy || pathTrace.sceneCount === 0}
                      title={pathTrace.sceneCount === 0 ? "Save at least one camera scene to batch export 4K ZIP" : `Export all ${pathTrace.sceneCount} saved camera scenes as a 4K PNG ZIP`}
                      style={{ minHeight: "44px", fontSize: "13px", justifyContent: "flex-start" }}
                      onClick={pathTrace.onBatchExport4K}
                    >
                      <Archive size={15} />
                      <span>Batch 4K ZIP ({pathTrace.sceneCount})</span>
                    </button>
                  )}
                </div>
              )}
              {drawer.key === "materials" && streetEffects && (
                <details
                  data-testid="present-street-details"
                  style={{
                    borderTop: "1px solid rgba(255, 255, 255, 0.16)",
                    paddingTop: "8px",
                    fontSize: "13px",
                  }}
                >
                  <summary
                    data-testid="present-street-summary"
                    style={{
                      minHeight: "44px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      cursor: "pointer",
                      fontSize: "13px",
                      fontWeight: 600,
                      color: "#e6f5f2",
                      listStyle: "none",
                    }}
                  >
                    <span>Street effects</span>
                    <span style={{ fontSize: "12px", color: "#b6dcd5", fontWeight: 500 }}>
                      {streetEffects.compare ? "Comparing" : "Voronoi · Lawn"}
                    </span>
                  </summary>
                  <div className="present-dock-group" style={{ marginTop: "6px", gap: "8px" }}>
                    {STREET_SLIDERS.map(({ key, label }) => (
                      <label
                        key={key}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr auto",
                          alignItems: "center",
                          gap: "4px 8px",
                          fontSize: "13px",
                        }}
                      >
                        <span>{label}</span>
                        <output style={{ fontSize: "12px", fontVariantNumeric: "tabular-nums", color: "#cfe8e3" }}>
                          {streetEffects.settings[key]}%
                        </output>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={streetEffects.settings[key]}
                          aria-label={label}
                          data-testid={`present-street-${key}`}
                          style={{
                            gridColumn: "1 / -1",
                            width: "100%",
                            minHeight: "44px",
                            margin: 0,
                            accentColor: "#a2e5cd",
                          }}
                          onChange={(e) =>
                            streetEffects.onChange({
                              ...streetEffects.settings,
                              [key]: e.currentTarget.valueAsNumber,
                            })
                          }
                        />
                      </label>
                    ))}
                    <div className="present-dock-pair">
                      <button
                        type="button"
                        data-testid="present-street-compare"
                        aria-pressed={streetEffects.compare}
                        title="Toggle Before/After shader comparison divider"
                        style={{ minHeight: "44px", fontSize: "13px" }}
                        onClick={streetEffects.onToggleCompare}
                      >
                        <Columns2 size={16} />
                        {streetEffects.compare ? "End compare" : "Before / After"}
                      </button>
                      <button
                        type="button"
                        data-testid="present-street-reset"
                        title={`Reset street effects to defaults (${STREET_DEFAULTS.shade}%/${STREET_DEFAULTS.gaps}%/${STREET_DEFAULTS.aggregate}%/${STREET_DEFAULTS.wear}%)`}
                        style={{ minHeight: "44px", fontSize: "13px" }}
                        onClick={streetEffects.onReset}
                      >
                        <RotateCcw size={15} />
                        Reset
                      </button>
                    </div>
                  </div>
                </details>
              )}
            </section>
          )}
          {status && (
            <span className="present-dock-status" role="status" data-testid="present-status">{status}</span>
          )}
        </>
      )}
    </div>
  );
}
