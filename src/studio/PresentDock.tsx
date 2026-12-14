import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Camera, Columns2, Download, Eye, EyeOff, Layers, Maximize2, Minimize2, RotateCcw, Sun, X } from "lucide-react";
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

type PresentDockProps = {
  panels: Record<Panel["key"], ReactNode>;
  streetEffects?: PresentStreetEffectsProps;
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
export function PresentDock({ panels: content, streetEffects, status, fullscreen, onToggleFullscreen, onExit }: PresentDockProps) {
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
