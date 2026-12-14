import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Camera, Download, Eye, EyeOff, Layers, Maximize2, Minimize2, Sun, X } from "lucide-react";
import "./presentDock.css";

const panels = [
  { key: "lighting", label: "Lighting", title: "Lighting & sky", icon: Sun },
  { key: "materials", label: "Materials", title: "Materials & glass", icon: Layers },
  { key: "scenes", label: "Scenes", title: "Saved scenes", icon: Camera },
  { key: "export", label: "Export", title: "Export & passes", icon: Download },
] as const;
type Panel = typeof panels[number];

type PresentDockProps = {
  panels: Record<Panel["key"], ReactNode>;
  status: string | null;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  onExit: () => void;
};

/** The presentation owns its own shortcuts only while the orbit controls are mounted. */
export function PresentDock({ panels: content, status, fullscreen, onToggleFullscreen, onExit }: PresentDockProps) {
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
