import { STREET_DEFAULTS, type StreetSettings } from "./studyGround";
import { useEffect, useRef, useState } from "react";
import {
  Aperture,
  Box,
  Columns2,
  Dices,
  Expand,
  Eye,
  EyeOff,
  Moon,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Wrench,
  X,
} from "lucide-react";
import type { createBuildingScene } from "./SourceBuildingViewer";
import { getPresentTimePreset, type PresentTimePresetId } from "./presentMode";
import { parseStudyModel, readStudyFile, type LocalStudy } from "./studyModel";
import {
  STUDY_DEFAULT_PARAMETERS,
  STUDY_PRESETS,
  buildStudyPreset,
  type StudyBackdropMode,
  type StudyParameters,
  type StudyPresetDefinition,
} from "./studyPresets";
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

function extractStudyParameters(study: LocalStudy): StudyParameters {
  const raw = (study.model.diagnostics as { parameters?: Partial<StudyParameters> } | undefined)
    ?.parameters;
  return {
    slope: typeof raw?.slope === "number" && Number.isFinite(raw.slope) ? raw.slope : STUDY_DEFAULT_PARAMETERS.slope,
    depth: typeof raw?.depth === "number" && Number.isFinite(raw.depth) ? raw.depth : STUDY_DEFAULT_PARAMETERS.depth,
    corner_radius:
      typeof raw?.corner_radius === "number" && Number.isFinite(raw.corner_radius)
        ? raw.corner_radius
        : STUDY_DEFAULT_PARAMETERS.corner_radius,
    fin_pitch:
      typeof raw?.fin_pitch === "number" && Number.isFinite(raw.fin_pitch)
        ? raw.fin_pitch
        : STUDY_DEFAULT_PARAMETERS.fin_pitch,
    clump_spread:
      typeof raw?.clump_spread === "number" && Number.isFinite(raw.clump_spread)
        ? raw.clump_spread
        : STUDY_DEFAULT_PARAMETERS.clump_spread,
    overhang:
      typeof raw?.overhang === "number" && Number.isFinite(raw.overhang)
        ? raw.overhang
        : STUDY_DEFAULT_PARAMETERS.overhang,
    seed_density:
      typeof raw?.seed_density === "number" && Number.isFinite(raw.seed_density)
        ? raw.seed_density
        : STUDY_DEFAULT_PARAMETERS.seed_density,
    seed: typeof raw?.seed === "number" && Number.isInteger(raw.seed) ? raw.seed : STUDY_DEFAULT_PARAMETERS.seed,
    backdrop:
      raw?.backdrop === "street" || raw?.backdrop === "none" ? raw.backdrop : STUDY_DEFAULT_PARAMETERS.backdrop,
  };
}

async function sha256OfJson(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, "0")).join("");
}

/**
 * Fetches a study from `/api/facade-study` when running on the local dev server with Python,
 * strictly checking `response.ok` AND `content-type: application/json` before parsing.
 * Falls back cleanly to deterministic in-app geometry with zero console/page errors when
 * `/api/facade-study` returns 404/HTML (static preview / Tauri SPA) or is unavailable.
 */
async function generateStudyWithFallback(
  params: StudyParameters,
  signal: AbortSignal,
): Promise<{ study: LocalStudy; source: "python" | "in-app" }> {
  try {
    const response = await fetch("/api/facade-study", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      signal,
    });
    const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
    if (response.ok && contentType.includes("application/json")) {
      const payload: unknown = await response.json();
      const model = parseStudyModel(payload);
      const sha256 = await sha256OfJson(model);
      return { study: { model, sha256 }, source: "python" };
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    if (signal.aborted) throw err;
    // Non-JSON / offline / static host fallback handled below without console noise.
  }
  const study = await buildStudyPreset(params);
  return { study, source: "in-app" };
}

/** A local presentation has no project, catalogue entry, saved views or takeoff. */
export function StudyViewer({ createScene, onClose }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [study, setStudy] = useState<LocalStudy | null>(null);
  const [presetBusy, setPresetBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const pickerRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!file) return;
    let active = true;
    void readStudyFile(file)
      .then((result) => {
        if (active) {
          setStudy(result);
          setFile(null);
        }
      })
      .catch((reason) => {
        if (active) {
          setFile(null);
          setError(reason instanceof Error ? reason.message : "This study could not be read.");
        }
      });
    return () => {
      active = false;
    };
  }, [file]);

  useEffect(() => {
    if (study) return;
    const onEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onEsc, true);
    return () => window.removeEventListener("keydown", onEsc, true);
  }, [study]);

  async function openPreset(preset: StudyPresetDefinition) {
    setError("");
    setPresetBusy(preset.id);
    try {
      const built = await buildStudyPreset(preset.parameters);
      setStudy(built);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not prepare this study preset.");
    } finally {
      setPresetBusy(null);
    }
  }

  if (study) {
    return (
      <StudySession
        study={study}
        onUpdateStudy={setStudy}
        onBackToPicker={() => setStudy(null)}
        createScene={createScene}
        onClose={onClose}
      />
    );
  }

  const loading = (!!file && !error) || presetBusy !== null;
  return (
    <div className="study-picker" ref={pickerRef}>
      <section className="study-picker-card" aria-label="Local facade study" aria-busy={loading}>
        <div className="study-picker-heading">
          <Box size={22} aria-hidden="true" />
          <div className="study-picker-title-group">
            <strong>Local facade study</strong>
            <span className="study-provenance-pill">Authored · inferred</span>
          </div>
          <button type="button" aria-label="Close file chooser" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <p>
          Open a 1-click prepared study or load a JSON study from the X-Ray Python engine. Inferred
          geometry stays isolated in this viewer and never enters measured plans, takeoff, or
          estimates.
        </p>

        <div className="study-presets-section">
          <span className="study-section-label">
            <Sparkles size={14} aria-hidden="true" /> Prepared study presets
          </span>
          <div className="study-preset-grid">
            {STUDY_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="study-preset-card"
                data-testid={`study-preset-${preset.id}`}
                disabled={loading}
                onClick={() => void openPreset(preset)}
              >
                <div className="study-preset-top">
                  <strong>{preset.title}</strong>
                  <span className="study-preset-badge">{preset.badge}</span>
                </div>
                <span className="study-preset-sub">{preset.subtitle}</span>
              </button>
            ))}
          </div>
        </div>

        <label className="study-upload-field">
          <span>Or upload facade study JSON · up to 24 MB</span>
          <input
            type="file"
            data-testid="study-file"
            accept=".json"
            disabled={loading}
            onChange={(event) => {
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

function StudySession({
  createScene,
  onClose,
  onBackToPicker,
  onUpdateStudy,
  study,
}: Props & {
  study: LocalStudy;
  onBackToPicker: () => void;
  onUpdateStudy: (next: LocalStudy) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<Scene | null>(null);
  const capture = useRef<AbortController | null>(null);
  const regenAbort = useRef<AbortController | null>(null);
  const regenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [time, setTime] = useState<PresentTimePresetId>("morning");
  const [hidden, setHidden] = useState(false);
  const [streetOpen, setStreetOpen] = useState(false);
  const [paramsOpen, setParamsOpen] = useState(false);
  const [compare, setCompare] = useState(false);
  const [settings, setSettings] = useState(STREET_DEFAULTS);
  const [params, setParams] = useState<StudyParameters>(() => extractStudyParameters(study));
  const [regenStatus, setRegenStatus] = useState<string>("");
  const [regenBusy, setRegenBusy] = useState(false);
  const garden = study.model.objects.some((part) => part.id === "site-canopy");
  const street = study.model.objects.some((part) => part.material === "asphalt");
  const streetButton = useRef<HTMLButtonElement>(null);
  const paramsButton = useRef<HTMLButtonElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setParams(extractStudyParameters(study));
  }, [study.sha256]);

  useEffect(() => {
    return () => {
      if (regenTimer.current) clearTimeout(regenTimer.current);
      regenAbort.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!host.current) return;
    let active = true;
    capture.current = null;
    setProgress(null);
    try {
      api.current = createScene(
        host.current,
        study.model,
        noop,
        (message) => {
          if (active) setError(message);
        },
        noop,
        {
          projectId: "local-study",
          documentId: "study",
          sceneId: "study",
          sceneSha256: study.sha256,
        },
        noop,
        noop,
        noop,
      );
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
    api.current?.setStudyStreet(settings, compare && !hidden ? 0.5 : -1);
  }, [settings, compare, hidden, createScene, study]);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey)
        return;
      if (event.key === "Escape") {
        if (paramsOpen) {
          event.preventDefault();
          event.stopPropagation();
          setParamsOpen(false);
          paramsButton.current?.focus();
          return;
        }
        if (streetOpen) {
          event.preventDefault();
          event.stopPropagation();
          setStreetOpen(false);
          streetButton.current?.focus();
          return;
        }
      }
      if (
        event.target instanceof Element &&
        event.target.closest('input, textarea, select, [contenteditable], [role="textbox"], [aria-modal="true"]')
      )
        return;
      if (event.key.toLowerCase() === "h") {
        event.preventDefault();
        setHidden((value) => !value);
      }
    }
    document.addEventListener("keydown", shortcut, true);
    return () => document.removeEventListener("keydown", shortcut, true);
  }, [streetOpen, paramsOpen]);

  function scheduleRegeneration(next: StudyParameters, immediate = false) {
    setParams(next);
    setError("");
    if (regenTimer.current) clearTimeout(regenTimer.current);
    regenAbort.current?.abort();
    const delay = immediate ? 0 : 280;
    setRegenStatus("Updating facade study…");
    regenTimer.current = setTimeout(() => {
      const controller = new AbortController();
      regenAbort.current = controller;
      setRegenBusy(true);
      void generateStudyWithFallback(next, controller.signal)
        .then(({ study: nextStudy, source }) => {
          if (controller.signal.aborted) return;
          onUpdateStudy(nextStudy);
          setRegenStatus(
            source === "python"
              ? "Regenerated via local Python engine · Authored · inferred"
              : "Updated in-app study geometry · Authored · inferred",
          );
        })
        .catch((err) => {
          if (controller.signal.aborted || (err instanceof DOMException && err.name === "AbortError")) return;
          setRegenStatus("Could not update study parameters.");
        })
        .finally(() => {
          if (regenAbort.current === controller) {
            setRegenBusy(false);
          }
        });
    }, delay);
  }

  async function still() {
    const scene = api.current;
    if (!scene || capture.current) return;
    const controller = new AbortController();
    capture.current = controller;
    setProgress(0);
    try {
      const res = await scene.renderStudioStill({
        width: 1920,
        height: 1080,
        samples: 16,
        metadataStamp: `X-Ray · Facade study · Authored · inferred · ${getPresentTimePreset(time).label} · 16× AA`,
        signal: controller.signal,
        onProgress: (completed) => {
          if (!controller.signal.aborted) setProgress(completed);
        },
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
        <span>{label}</span>
        <output>{settings[key]}%</output>
        <input
          type="range"
          min="0"
          max="100"
          value={settings[key]}
          aria-label={label}
          data-testid={"street-" + key}
          onChange={(e) => setSettings({ ...settings, [key]: e.currentTarget.valueAsNumber })}
        />
      </label>
    );
  }

  function paramSlider(
    key: Exclude<keyof StudyParameters, "seed" | "backdrop">,
    label: string,
    min: number,
    max: number,
    step: number,
    unit = "",
    decimals = 2,
  ) {
    const val = params[key];
    return (
      <label key={key}>
        <span>{label}</span>
        <output>
          {val.toFixed(decimals)}
          {unit}
        </output>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={val}
          aria-label={label}
          data-testid={`study-param-${key}`}
          onChange={(e) => {
            const nextVal = e.currentTarget.valueAsNumber;
            if (!Number.isFinite(nextVal)) return;
            scheduleRegeneration({ ...params, [key]: nextVal });
          }}
        />
      </label>
    );
  }

  return (
    <div className="source-building is-present-mode study-viewer" data-present-mode="true" data-testid="study-viewer">
      <div className="building-stage">
        <div className="building-canvas" ref={host} inert={busy} />
        <span className="present-evidence">Facade study · Authored · inferred</span>

        {!hidden && !busy && (
          <div className="study-param-controls">
            <button
              ref={paramsButton}
              type="button"
              className="study-param-toggle"
              data-testid="study-params-toggle"
              aria-expanded={paramsOpen}
              aria-controls="study-params-drawer"
              onClick={() => setParamsOpen((open) => !open)}
            >
              <Wrench size={16} /> Parameters
            </button>
            <button
              type="button"
              className="study-param-toggle"
              data-testid="study-presets-back"
              onClick={onBackToPicker}
            >
              Presets
            </button>
          </div>
        )}

        {!hidden && !busy && (
          <section
            id="study-params-drawer"
            className="study-params-drawer"
            aria-label="Facade study parameters"
            data-testid="study-params-drawer"
            hidden={!paramsOpen}
          >
            <div className="study-params-head">
              <h3>Facade study parameters</h3>
              {regenBusy && (
                <span className="study-params-busy" role="status">
                  Updating…
                </span>
              )}
            </div>
            {paramSlider("slope", "Site slope", 0, 0.2, 0.005, "", 3)}
            {paramSlider("depth", "Building depth", 6, 12, 0.5, " m", 1)}
            {paramSlider("corner_radius", "Corner radius", 0.45, 1.8, 0.05, " m", 2)}
            {paramSlider("fin_pitch", "Fin pitch", 0.085, 0.28, 0.005, " m", 3)}
            {paramSlider("clump_spread", "Clump spread", 0.6, 1.5, 0.05, "×", 2)}
            {paramSlider("overhang", "Tree overhang", 0.5, 1.5, 0.05, "×", 2)}
            {paramSlider("seed_density", "Planting density", 0, 1.5, 0.1, "×", 1)}

            <div className="study-param-row">
              <label className="study-param-seed-label">
                <span>Planting seed</span>
                <input
                  type="number"
                  min={0}
                  max={999999}
                  step={1}
                  value={params.seed}
                  data-testid="study-param-seed"
                  onChange={(e) => {
                    const parsed = Math.round(e.currentTarget.valueAsNumber);
                    if (!Number.isFinite(parsed)) return;
                    const bounded = Math.max(0, Math.min(999_999, parsed));
                    scheduleRegeneration({ ...params, seed: bounded });
                  }}
                />
              </label>
              <button
                type="button"
                aria-label="Randomise seed"
                title="Randomise seed"
                data-testid="study-param-random-seed"
                onClick={() => {
                  const nextSeed = Math.floor(Math.random() * 9000) + 1;
                  scheduleRegeneration({ ...params, seed: nextSeed }, true);
                }}
              >
                <Dices size={16} />
              </button>
            </div>

            <label className="study-param-backdrop-label">
              <span>Site backdrop</span>
              <select
                value={params.backdrop}
                data-testid="study-param-backdrop"
                onChange={(e) =>
                  scheduleRegeneration(
                    { ...params, backdrop: e.currentTarget.value as StudyBackdropMode },
                    true,
                  )
                }
              >
                <option value="garden">Garden + Street</option>
                <option value="street">Street only</option>
                <option value="none">Building only</option>
              </select>
            </label>

            {regenStatus && (
              <p className="study-params-status" role="status" data-testid="study-params-status">
                {regenStatus}
              </p>
            )}

            <div className="study-params-actions">
              <button
                type="button"
                data-testid="study-params-reset"
                onClick={() => scheduleRegeneration({ ...STUDY_DEFAULT_PARAMETERS }, true)}
              >
                Reset
              </button>
              <button
                type="button"
                data-testid="study-params-done"
                onClick={() => {
                  setParamsOpen(false);
                  paramsButton.current?.focus();
                }}
              >
                Done
              </button>
            </div>
          </section>
        )}

        {street && !hidden && !busy && (
          <>
            {compare && (
              <div className="street-division" aria-hidden="true">
                <span>Before</span>
                <span>After</span>
              </div>
            )}
            <div className="street-actions">
              <button
                type="button"
                aria-pressed={compare}
                data-testid="street-compare"
                onClick={() => {
                  setCompare(!compare);
                  setStreetOpen(false);
                }}
              >
                <Columns2 size={16} />
                {compare ? "End comparison" : "Compare"}
              </button>
              <button
                ref={streetButton}
                type="button"
                data-testid="street-effects"
                aria-expanded={streetOpen}
                aria-controls="street-panel"
                onClick={() => setStreetOpen(!streetOpen)}
              >
                <SlidersHorizontal size={16} /> Street effects
              </button>
            </div>
            <section id="street-panel" aria-label="Street effects" hidden={!streetOpen}>
              {garden && (
                <>
                  <h3>Light through trees</h3>
                  {adjustment("shade", "Shade depth")}
                  {adjustment("gaps", "Sunlight gaps")}
                </>
              )}
              <h3>Bitumen</h3>
              {adjustment("aggregate", "Exposed stone")}
              {adjustment("wear", "Wheel paths and edges")}
              <div>
                <button
                  type="button"
                  data-testid="street-reset"
                  onClick={() => setSettings(STREET_DEFAULTS)}
                >
                  Reset
                </button>
                <button
                  type="button"
                  data-testid="street-close"
                  onClick={() => {
                    setStreetOpen(false);
                    streetButton.current?.focus();
                  }}
                >
                  Done
                </button>
              </div>
            </section>
          </>
        )}
        <div className="present-overlay" data-hud-hidden={hidden}>
          {hidden ? (
            <button
              type="button"
              data-testid="study-show-hud"
              aria-label="Show HUD"
              title="Show HUD (H)"
              aria-keyshortcuts="H"
              onClick={() => setHidden(false)}
            >
              <Eye size={18} />
            </button>
          ) : (
            <section className="present-mode-dock" aria-label="Facade study controls">
              {times.map(({ id, label, Icon }) => (
                <button
                  type="button"
                  key={id}
                  data-testid={`study-time-${id}`}
                  aria-label={label}
                  title={label}
                  aria-pressed={time === id}
                  disabled={busy}
                  onClick={() => setTime(id)}
                >
                  <Icon size={18} />
                  <span>{label}</span>
                </button>
              ))}
              <span className="present-divider" aria-hidden="true" />
              <button
                type="button"
                data-testid="study-fit"
                aria-label="Reframe"
                title="Reframe"
                disabled={busy}
                onClick={() => api.current?.fit()}
              >
                <Expand size={18} />
                <span>Reframe</span>
              </button>
              <button
                type="button"
                data-testid="study-still"
                disabled={compare && !busy}
                aria-label={busy ? "Cancel render" : "Studio still"}
                title={
                  compare
                    ? "End comparison to render a still"
                    : busy
                      ? "Cancel render"
                      : "Studio still · 1920×1080 · 16× AA"
                }
                onClick={() => (busy ? capture.current?.abort() : void still())}
              >
                {busy ? <X size={18} /> : <Aperture size={18} />}
                <span>{busy ? "Cancel" : "Studio still"}</span>
              </button>
              <button
                type="button"
                data-testid="study-hide-hud"
                aria-label="Hide HUD"
                title="Hide HUD (H)"
                aria-keyshortcuts="H"
                onClick={() => setHidden(true)}
              >
                <EyeOff size={18} />
                <span>
                  Hide HUD <kbd>H</kbd>
                </span>
              </button>
              <button
                type="button"
                data-testid="study-exit"
                aria-label="Exit study"
                title="Exit study"
                onClick={onClose}
              >
                <X size={18} />
                <span>Exit</span>
              </button>
            </section>
          )}
          {busy && (
            <span className="present-dock-status" role="status">
              Rendering {progress}/16
            </span>
          )}
          {error && (
            <span className="present-dock-status" role="alert">
              {error}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
