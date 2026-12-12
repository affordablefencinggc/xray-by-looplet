import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  ImagePlus,
  LandPlot,
  MapPin,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Sunset,
  Trash2,
  X,
} from "lucide-react";
import { useStudio } from "./store";
import {
  readSiteBackdrop,
  saveSiteBackdrop,
  prepareSitePhoto,
  validSiteBoxes,
  type SiteBackdrop,
} from "./siteBackdropStore.ts";
import { parseRows, readFeatures, writeFeatures, type Feature } from "./siteMeasurements.ts";
import { fieldImage } from "./siteScene.ts";
import "./siteBackdrop.css";

const empty: SiteBackdrop = {
  photo: null,
  name: "",
  yaw: 0,
  horizon: 0,
  light: "day",
  boxes: [],
  measurements: "",
  enabled: true,
};
const hasPhoto = (v: SiteBackdrop) => v.photo !== null || v.name === "@garden";
const hasContent = (v: SiteBackdrop) => hasPhoto(v) || v.boxes.length > 0;
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Site preview unavailable.";

type Session = {
  id: string;
  saved: SiteBackdrop | null;
  draft?: SiteBackdrop;
  focused?: boolean;
  open?: boolean;
  warning?: string;
};
export function useSiteBackdrop(id: string | null) {
  const [session, set] = useState<Session | null>(null);
  const [issue, report] = useState("");
  const current = session?.id === id ? session : null;
  const value = current?.draft ?? current?.saved ?? null;
  useEffect(() => {
    let live = true;
    set(null);
    report("");
    if (id)
      readSiteBackdrop(id).then(
        (saved) => {
          if (live) set({ id, saved });
        },
        (e) => {
          if (live) set({ id, saved: null, warning: errorText(e) });
        },
      );
    return () => {
      live = false;
    };
  }, [id]);
  const update = (patch: Partial<Session>) =>
    set((state) => (!state || state.id !== id ? state : { ...state, ...patch }));
  const warning = issue || current?.warning;
  const button = id && (
    <>
      <button
        type="button"
        className="site-trigger"
        data-preview={!!current?.draft}
        aria-label="Site view"
        aria-haspopup="dialog"
        aria-pressed={!!value?.enabled}
        title={warning || "360° photograph and measured surroundings"}
        disabled={!current}
        onClick={() => update({ open: true, draft: value ?? empty })}
      >
        <LandPlot size={16} />{" "}
        {warning ? "Site view !" : current?.draft ? "Site preview" : "Site view"}
      </button>
      {current?.open &&
        current.draft &&
        createPortal(
          <Panel
            key={id}
            id={id}
            draft={current.draft}
            saved={current.saved}
            onChange={(draft) => update({ draft })}
            warning={warning}
            unreadable={!!current.warning}
            onDiscard={() => {
              report("");
              update({ draft: undefined, open: false, focused: false });
            }}
            onPreview={() => update({ open: false, focused: true })}
            onSave={(saved) =>
              update({ saved, draft: undefined, open: false, focused: false, warning: undefined })
            }
          />,
          document.body,
        )}
    </>
  );
  return { value, button, report, focused: current?.focused, unfold: () => update({ focused: false }) };
}

function Panel({
  id,
  draft: v,
  saved,
  onChange,
  onSave,
  onDiscard,
  onPreview,
  warning,
  unreadable,
}: {
  unreadable: boolean;
  id: string;
  draft: SiteBackdrop;
  saved: SiteBackdrop | null;
  onChange: (v: SiteBackdrop) => void;
  onSave: (v: SiteBackdrop | null) => void;
  onDiscard: () => void;
  onPreview: () => void;
  warning?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    file = useRef<HTMLInputElement>(null);
  const [tab, selectTab] = useState<"sky" | "land">("sky");
  const [pending, busy] = useState("");
  const [message, show] = useState("");
  const [unsent, setUnsent] = useState(false);
  const [preview, image] = useState("");
  const stale = useStudio(
    (s) => s.projectWriteStale || s.persistenceRecoveryBlocked || s.job.id !== id,
  );
  useEffect(() => {
    const node = dialog.current!;
    const back = document.activeElement;
    node.showModal();
    return () => {
      node.close();
      if (back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    const url = v.photo ? URL.createObjectURL(v.photo) : "";
    image(url);
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [v.photo]);
  const change = (patch: Partial<SiteBackdrop>) => {
    show("");
    onChange({ ...v, ...patch });
  };
  async function task(label: string, op: () => Promise<void>) {
    busy(label);
    show("");
    try {
      await op();
    } catch (e) {
      show(errorText(e));
    } finally {
      busy("");
    }
  }
  function save() {
    if (unreadable || stale || pending || unsent || useStudio.getState().job.id !== id) return;
    const value = hasContent(v) ? v : null;
    void task("Saving", async () => {
      await saveSiteBackdrop(id, value);
      onSave(value);
    });
  }
  const source = v.photo ? preview : v.name === "@garden" ? fieldImage : "";
  const bearing = Math.round(v.yaw);
  const ready = hasContent(v);
  return (
    <dialog
      ref={dialog}
      className="sv-dialog"
      aria-label="Site view"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) onDiscard();
      }}
    >
      <header>
        <div>
          <span className="sv-eyebrow">
            <MapPin /> PROJECT ENVIRONMENT
          </span>
          <h2>Site view</h2>
        </div>
        <button
          type="button"
          aria-label="Discard changes"
          title="Discard changes"
          disabled={!!pending}
          onClick={onDiscard}
        >
          <X />
        </button>
      </header>
      <fieldset disabled={!!pending}>
        <nav aria-label="Site layers">
          <button type="button" aria-pressed={tab === "sky"} onClick={() => selectTab("sky")}>
            <Camera />
            360° photo
          </button>
          <button type="button" aria-pressed={tab === "land"} onClick={() => selectTab("land")}>
            <LandPlot />
            Surroundings
          </button>
        </nav>
        <section className="sv-scroll">
          {tab === "sky" && (
            <>
              <div className="sv-photo" data-photo={!!source}>
                {source ? (
                  <>
                    <img src={source} alt="Full panorama" />
                    <i />
                    <span>Centre · {bearing}°</span>
                  </>
                ) : (
                  <>
                    <ImagePlus />
                    <strong>Bring the view outside in</strong>
                    <small>Upload a 2:1 panorama up to 24 MiB</small>
                  </>
                )}
              </div>
              {source && (
                <div className="sv-file">
                  <span>{v.photo ? v.name : "Flower Road · Poly Haven · CC0"}</span>
                  <button
                    type="button"
                    aria-label="Remove panorama"
                    title="Remove panorama"
                    onClick={() => change({ photo: null, name: "", yaw: 0, horizon: 0 })}
                  >
                    <Trash2 />
                  </button>
                </div>
              )}
              <div className="sv-actions">
                <input
                  type="file"
                  hidden
                  ref={file}
                  accept="image/jpeg,image/png,image/webp"
                  aria-label="Choose site photograph"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    e.target.value = "";
                    if (picked)
                      void task("Preparing panorama", async () => {
                        const photo = await prepareSitePhoto(picked);
                        change({ photo, name: picked.name, yaw: 0, horizon: 0, enabled: true });
                      });
                  }}
                />
                <button type="button" className="sv-primary" onClick={() => file.current?.click()}>
                  <ImagePlus />
                  {v.photo ? "Replace photo" : "Choose photo"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    change({
                      photo: null,
                      name: "@garden",
                      yaw: 0,
                      horizon: 0,
                      light: "day",
                      enabled: true,
                    })
                  }
                >
                  <Eye />
                  Try Flower Road
                </button>
              </div>
              {!source ? (
                <p>
                  Use a complete spherical JPEG, PNG or WebP. Flower Road is an example landscape.
                </p>
              ) : (
                <>
                  <div className="sv-row">
                    <strong>
                      <Compass /> Align to the plan
                    </strong>
                    <button
                      type="button"
                      aria-label="Reset alignment"
                      title="Reset alignment"
                      onClick={() => change({ yaw: 0, horizon: 0 })}
                    >
                      <RotateCcw />
                    </button>
                  </div>
                  <Knob
                    name="Centre bearing"
                    value={bearing}
                    min={0}
                    max={360}
                    onChange={(yaw) => change({ yaw })}
                  />
                  <div className="sv-compass">
                    {["Up", "Right", "Down", "Left", "Up"].map((d, i) => (
                      <button
                        type="button"
                        key={i}
                        onClick={() => change({ yaw: i * 90 })}
                        aria-label={d + " " + 90 * i + " degrees"}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                  <Knob
                    name="Tilt"
                    value={v.horizon}
                    min={-20}
                    max={20}
                    onChange={(horizon) => change({ horizon })}
                  />
                  <p>
                    Turn the centre of the photo toward the matching side of your plan. Bearings run
                    clockwise from plan up.
                  </p>
                  <strong>Lighting</strong>
                  <div className="sv-light">
                    {(
                      [
                        ["day", "Day", Sun],
                        ["dusk", "Dusk", Sunset],
                        ["night", "Night", Moon],
                      ] as const
                    ).map(([light, label, Icon]) => (
                      <button
                        type="button"
                        key={light}
                        aria-pressed={v.light === light}
                        onClick={() => change({ light })}
                      >
                        <Icon />
                        {label}
                      </button>
                    ))}
                  </div>
                  <p>Lighting affects the model. The photograph keeps its original time of day.</p>
                </>
              )}
            </>
          )}
          <div hidden={tab !== "land"}>
            <Measurements value={v} change={change} task={task} dirty={setUnsent} />
          </div>
          {ready && (
            <label className="sv-check">
              <input
                type="checkbox"
                checked={v.enabled}
                onChange={(e) => change({ enabled: e.target.checked })}
              />{" "}
              Show site in 3D
            </label>
          )}
          <p>
            Device only. Excluded from backups and project copies. Visible when you capture or
            export this view. Display only, outside takeoff and collision checks.
          </p>
        </section>
      </fieldset>
      {(message || warning || pending || stale || unsent) && (
        <div role="status">
          {pending ||
            message ||
            warning ||
            (stale
              ? "Reopen this project before saving."
              : "Preview your changed measurements first.")}
        </div>
      )}
      <footer>
        <button type="button" onClick={onDiscard} disabled={!!pending}>
          Cancel
        </button>
        <button
          type="button"
          onClick={onPreview}
          disabled={!!pending || !ready || unsent}
          title="Inspect the unsaved site in 3D. Open Site preview again to save."
        >
          Preview in 3D
        </button>
        <button
          type="button"
          className="sv-primary"
          onClick={save}
          disabled={!!pending || unreadable || stale || unsent || (!ready && !saved)}
        >
          {!ready && saved ? "Clear site" : "Save site"}
        </button>
      </footer>
    </dialog>
  );
}
function Knob({
  name,
  value,
  min,
  max,
  onChange,
}: {
  name: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="sv-knob">
      <div>
        {name} <output>{value}°</output>
      </div>
      <div>
        <button
          type="button"
          aria-label={"Decrease " + name}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
        >
          <ChevronLeft />
        </button>
        <input
          type="range"
          min={min}
          max={max}
          value={value}
          aria-label={name}
          onChange={(e) => onChange(e.target.valueAsNumber)}
        />
        <button
          type="button"
          aria-label={"Increase " + name}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}
function Measurements({
  value,
  change,
  task,
  dirty,
}: {
  value: SiteBackdrop;
  change: (patch: Partial<SiteBackdrop>) => void;
  task: (label: string, op: () => Promise<void>) => Promise<void>;
  dirty: (value: boolean) => void;
}) {
  const [text, set] = useState(() => {
    try {
      return writeFeatures(readFeatures(value.measurements));
    } catch {
      return "";
    }
  });
  const [kind, choose] = useState<Feature["kind"]>("fence");
  const [fields, fill] = useState(["", "", "", "", "", ""]);
  const edited = fields.some(Boolean);
  function mark(rows: string, input: boolean) {
    let unchanged = false;
    try {
      unchanged = JSON.stringify(parseRows(rows)) === (value.measurements || "[]");
    } catch {
      /* Show details on preview. */
    }
    dirty(input || !unchanged);
  }
  function update(next: string) {
    set(next);
    mark(next, edited);
  }
  function run() {
    void task("Building surroundings", async () => {
      if (edited && fields.some((x) => x.includes(",") || x.includes("\n")))
        throw Error("Use one number per coordinate field.");
      const row = [kind, ...fields.map((x, i) => (i === 4 && kind === "building" ? "0" : x))].join(
        ",",
      );
      const features = parseRows(edited ? [text, row].join("\n") : text);
      const measurements = JSON.stringify(features);
      if (measurements.length > 65536) throw Error("Use fewer measurements.");
      let boxes: SiteBackdrop["boxes"] = [];
      if (features.length) {
        if (!["127.0.0.1", "localhost", "[::1]"].includes(location.hostname))
          throw Error("Use the local X-Ray server for measured features.");
        const response = await fetch("/api/site-context", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Xray-Client": "site-context" },
          body: JSON.stringify({ features }),
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !validSiteBoxes(data?.boxes) || data.boxes.length < features.length)
          throw Error(data?.error || "Start the local Python engine and try again.");
        boxes = data.boxes;
      }
      change({ boxes, measurements, enabled: true });
      set(writeFeatures(features));
      fill(["", "", "", "", "", ""]);
      dirty(false);
    });
  }
  return (
    <div className="sv-measures">
      <strong>Measured features · mm</strong>
      <p>
        Use drawing coordinates. X increases to the right, Y down. Heights start at the viewer’s
        ground plane.
      </p>
      <div className="sv-light">
        {(["fence", "path", "building"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => choose(k)}>
            {k === "building" ? "Building" : k === "path" ? "Path" : "Fence"}
          </button>
        ))}
      </div>
      <p>
        {kind === "building"
          ? "Use opposite corners of a rectangular footprint."
          : "Enter the two ends of the centreline."}
      </p>
      <div className="sv-inputs">
        {[
          "X1",
          "Y1",
          "X2",
          "Y2",
          kind === "fence" ? "Thickness" : "Width",
          kind === "path" ? "Depth" : "Height",
        ].map((title, i) =>
          i === 4 && kind === "building" ? null : (
            <label key={i}>
              {title}
              <input
                type="text"
                inputMode="decimal"
                value={fields[i]}
                onChange={(e) => {
                  const copy = fields.slice();
                  copy[i] = e.target.value;
                  fill(copy);
                  mark(text, copy.some(Boolean));
                }}
              />
            </label>
          ),
        )}
      </div>
      <button className="sv-primary" type="button" onClick={run}>
        {edited ? <Plus /> : <Eye />}
        {edited ? "Add and preview" : "Preview measurements"}
      </button>
      <label>
        Measured rows
        <textarea
          aria-label="Measured rows"
          rows={5}
          spellCheck={false}
          placeholder="fence, x1, y1, x2, y2, thickness, height"
          value={text}
          onChange={(e) => update(e.target.value)}
        />
      </label>
      <p>
        One row per fence, path or building. Use 0 for building width. Edit or remove a row and
        preview again. The local Python engine receives only these measurements.
      </p>
      {value.boxes.length > 0 && <strong>{value.boxes.length} display parts</strong>}
    </div>
  );
}
