import { STREET_DEFAULTS, type StreetSettings } from "./studyGround";
import { useEffect, useRef, useState } from "react";
import { Aperture, Box, Columns2, SlidersHorizontal, Expand, Eye, EyeOff, Moon, Sun, Sunrise, Sunset, X } from "lucide-react";
import type { createBuildingScene } from "./SourceBuildingViewer";
import { getPresentTimePreset, type PresentTimePresetId } from "./presentMode";
import { readStudyFile, type LocalStudy } from "./studyModel";
import "./presentDock.css";
import "./studyViewer.css";

type Props = { createScene: typeof createBuildingScene; onClose: () => void };
type Scene = ReturnType<Props["createScene"]>;
const times = [
  { id: "morning", label: "Morning", Icon: Sunrise },
  { id: "midday", label: "Midday", Icon: Sun },
  { id: "golden", label: "Golden", Icon: Sunset },
  { id: "dusk", label: "Dusk", Icon: Moon },
] as const;
const noop = () => {};

/** A local presentation has no project, catalogue entry, saved views or takeoff. */
export function StudyViewer({ createScene, onClose }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [study, setStudy] = useState<LocalStudy | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!file) return;
    let active = true;
    void readStudyFile(file).then(result => {
      if (active) { setStudy(result); setFile(null); }
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : "This study could not be read.");
    });
    return () => { active = false; };
  }, [file]);

  if (study) return <StudySession study={study} createScene={createScene} onClose={onClose} />;
  const loading = !!file && !error;
  return (
    <div className="study-picker">
      <section className="study-picker-card" aria-label="Local facade study" aria-busy={loading}>
        <div className="study-picker-heading">
          <Box size={22} aria-hidden="true" />
          <strong>Local facade study</strong>
          <button type="button" aria-label="Close file chooser" onClick={onClose}><X size={18} /></button>
        </div>
        <p>Open a JSON study from the X-Ray Python engine. Its inferred geometry stays in this viewer and is excluded from estimates.</p>
        <label>
          <span>Facade study · JSON up to 24 MB</span>
          <input type="file" data-testid="study-file" accept=".json" disabled={loading}
            onChange={event => {
              const chosen = event.currentTarget.files?.[0];
              if (chosen) {
                setError("");
                setFile(chosen);
              }
              event.currentTarget.value = "";
            }}
          />
        </label>
        {loading && <p role="status">Checking the study and preparing the model…</p>}
        {error && <p role="alert">{error}</p>}
      </section>
    </div>
  );
}

function StudySession({ createScene, onClose, study }: Props & { study: LocalStudy }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<Scene | null>(null);
  const capture = useRef<AbortController | null>(null);
  const [time, setTime] = useState<PresentTimePresetId>("morning");
  const [hidden, setHidden] = useState(false);
  const [streetOpen, setStreetOpen] = useState(false);
  const [compare, setCompare] = useState(false);
  const [settings, setSettings] = useState(STREET_DEFAULTS);
  const garden = study.model.objects.some(part => part.id === "site-canopy");
  const street = study.model.objects.some(part => part.material === "asphalt");
  const streetButton = useRef<HTMLButtonElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!host.current) return;
    let active = true;
    capture.current = null;
    setProgress(null);
    try {
      api.current = createScene(host.current, study.model, noop, message => {
        if (active) setError(message);
      }, noop, {
        projectId: "local-study", documentId: "study", sceneId: "study", sceneSha256: study.sha256,
      }, noop, noop, noop);
      api.current.canvas.setAttribute("aria-label", "Interactive facade study, inferred geometry");
    } catch {
      setError("The 3D viewer could not open this study. Check that WebGL is available.");
    }
    return () => {
      active = false;
      // The still renderer restores the live camera and renderer in its finally block.
      // If capture is underway, let it finish that restoration before disposing.
      if (capture.current) capture.current.abort();
      else api.current?.dispose();
      capture.current = null;
      api.current = null;
    };
  }, [createScene, study]);

  useEffect(() => {
    // The study supplies its own grade, road and planting.
    api.current?.setPresentMode(true, time, false, false);
  }, [time, study, createScene]);

  useEffect(() => {
    api.current?.setStudyStreet(settings, compare && !hidden ? .5 : -1);
  }, [settings, compare, hidden, createScene, study]);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "Escape" && streetOpen) {
        event.preventDefault();
        setStreetOpen(false);
        streetButton.current?.focus();
        return;
      }
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], [role="textbox"], [aria-modal="true"]')) return;
      if (event.key.toLowerCase() === "h") {
        event.preventDefault();
        setHidden(value => !value);
      }
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [streetOpen]);

  async function still() {
    const scene = api.current;
    if (!scene || capture.current) return;
    const controller = new AbortController();
    capture.current = controller;
    setProgress(0);
    try {
      const res = await scene.renderStudioStill({
        width: 1920, height: 1080, samples: 16,
        metadataStamp: `X-Ray · Facade study · Authored · inferred · ${getPresentTimePreset(time).label} · 16× AA`,
        signal: controller.signal,
        onProgress: completed => { if (!controller.signal.aborted) setProgress(completed); },
      });
      if (controller.signal.aborted || api.current !== scene) return;
      if (!res) throw Error();
      const link = document.createElement("a");
      link.download = `facade-study-inferred-${time}.png`;
      link.href = res.dataUrl;
      link.click();
    } catch {
      if (!controller.signal.aborted) setError("The studio still could not be rendered.");
    } finally {
      if (api.current !== scene) scene.dispose();
      else {
        capture.current = null;
        setProgress(null);
      }
    }
  }

  const busy = progress !== null;
  function adjustment(key: keyof StreetSettings, label: string) {
    return (
      <label>
        <span>{label}</span><output>{settings[key]}%</output>
        <input type="range" min="0" max="100" value={settings[key]} aria-label={label}
          data-testid={"street-"+key} onChange={e => setSettings({...settings, [key]: e.currentTarget.valueAsNumber})} />
      </label>
    );
  }
  return (
    <div className="source-building is-present-mode study-viewer" data-present-mode="true" data-testid="study-viewer">
      <div className="building-stage">
        <div className="building-canvas" ref={host} inert={busy} />
        <span className="present-evidence">Facade study · Authored · inferred</span>
        {street && !hidden && !busy && <>
          {compare && <div className="street-division" aria-hidden="true"><span>Before</span><span>After</span></div>}
          <div className="street-actions">
            <button type="button" aria-pressed={compare} data-testid="street-compare" onClick={() => {
              setCompare(!compare);
              setStreetOpen(false);
            }}><Columns2 size={16} />{compare ? "End comparison" : "Compare"}</button>
            <button ref={streetButton} type="button" data-testid="street-effects" aria-expanded={streetOpen}
              aria-controls="street-panel" onClick={() => setStreetOpen(!streetOpen)}>
              <SlidersHorizontal size={16} /> Street effects
            </button>
          </div>
          <section id="street-panel" aria-label="Street effects" hidden={!streetOpen}>
            {garden && <><h3>Light through trees</h3>
              {adjustment("shade", "Shade depth")}
              {adjustment("gaps", "Sunlight gaps")}
            </>}
            <h3>Bitumen</h3>
            {adjustment("aggregate", "Exposed stone")}
            {adjustment("wear", "Wheel paths and edges")}
            <div><button type="button" data-testid="street-reset" onClick={() => setSettings(STREET_DEFAULTS)}>Reset</button>
              <button type="button" data-testid="street-close" onClick={() => {
                setStreetOpen(false);
                streetButton.current?.focus();
              }}>Done</button></div>
          </section>
        </>}
        <div className="present-overlay" data-hud-hidden={hidden}>
          {hidden ? (
            <button type="button" data-testid="study-show-hud" aria-label="Show HUD" title="Show HUD (H)" aria-keyshortcuts="H"
              onClick={() => setHidden(false)}><Eye size={18} /></button>
          ) : (
            <section className="present-mode-dock" aria-label="Facade study controls">
              {times.map(({ id, label, Icon }) => (
                <button type="button" key={id} data-testid={`study-time-${id}`} aria-label={label} title={label}
                  aria-pressed={time === id} disabled={busy} onClick={() => setTime(id)}>
                  <Icon size={18} /><span>{label}</span>
                </button>
              ))}
              <span className="present-divider" aria-hidden="true" />
              <button type="button" data-testid="study-fit" aria-label="Reframe" title="Reframe" disabled={busy}
                onClick={() => api.current?.fit()}><Expand size={18} /><span>Reframe</span></button>
              <button type="button" data-testid="study-still" disabled={compare && !busy} aria-label={busy ? "Cancel render" : "Studio still"}
                title={compare ? "End comparison to render a still" : busy ? "Cancel render" : "Studio still · 1920×1080 · 16× AA"}
                onClick={() => busy ? capture.current?.abort() : void still()}>
                {busy ? <X size={18} /> : <Aperture size={18} />}<span>{busy ? "Cancel" : "Studio still"}</span>
              </button>
              <button type="button" data-testid="study-hide-hud" aria-label="Hide HUD" title="Hide HUD (H)" aria-keyshortcuts="H"
                onClick={() => setHidden(true)}><EyeOff size={18} /><span>Hide HUD <kbd>H</kbd></span></button>
              <button type="button" data-testid="study-exit" aria-label="Exit study" title="Exit study" onClick={onClose}>
                <X size={18} /><span>Exit</span>
              </button>
            </section>
          )}
          {busy && <span className="present-dock-status" role="status">Rendering {progress}/16</span>}
          {error && <span className="present-dock-status" role="alert">{error}</span>}
        </div>
      </div>
    </div>
  );
}
