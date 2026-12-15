import { useEffect, useRef, useState } from "react";
import { createServiceStudy, type SavedStudy } from "./serviceStudy.ts";
import type { ServiceBook, ServiceChange } from "./serviceBook.ts";
import { SavedRouteSet, RouteComparison } from "./ServiceStudyView";
import { OfficeCoordination } from "./OfficeCoordination";
import example from "../../../engine/fixtures/cad/service-room.json";
import type { ArchitectProject } from "./model.ts";
import {
  type RoutingSpec,
  UNSUPPORTED_SERVICE_ROUTING_MESSAGE,
  parseServiceRoutingResult,
  requestServiceRouting,
  routingDownloads,
  serviceRoutingBody,
  serviceTrades,
} from "./serviceRouting.ts";
import { seedFromDesignServices } from "./servicePointSeeds.ts";
import { ServiceRoutingModel } from "./ServiceRoutingModel";
import "./serviceRouting.css";

const starter: RoutingSpec = {
  schema: "xray.services/v1", units: "mm", clearance: 50, bendCost: 100,
  bounds: [[0, 0, 2200], [5000, 3500, 3000]], obstacles: [],
  services: [{ id: "D-01", trade: "hvac", start: [250, 1750, 2600], end: [4750, 1750, 2600], size: [300, 300, 240] }],
};
type Result = ReturnType<typeof parseServiceRoutingResult>;

function StudyRun({ spec, project, book, current, apply }: {
  spec: RoutingSpec; project?: ArchitectProject; book?: ServiceBook; current: boolean;
  apply: (change: ServiceChange) => void;
}) {
  const [candidate, setCandidate] = useState<SavedStudy | null>(null);
  const [review, setReview] = useState(false);
  const [result, setResult] = useState<Result>();
  const [model, setModel] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => { pending.current?.abort(); }, []);
  async function run() {
    if (busy || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setModel(false);
    setError("");
    setResult(undefined);
    setCandidate(null);
    setReview(false);
    try {
      const parsed = await requestServiceRouting(spec, project, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (project && parsed.report.status === "routed") {
        const draft = createServiceStudy(project, spec, parsed.report);
        setCandidate(draft);
      }
      setResult(parsed);
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : UNSUPPORTED_SERVICE_ROUTING_MESSAGE);
    } finally {
      pending.current = null;
      // A hidden React tree can retain state after its effects disconnect.
      // Release its busy flag even when the preview request was cancelled.
      setBusy(false);
    }
  }
  return <>
    <div className="sr-actions">
      <button type="button" className="sr-calculate" disabled={busy} onClick={run}>{busy ? "Calculating…" : "Calculate routes"}</button>
      <span>Local Python · Preview only until saved · No AI</span>
    </div>
    {error && <p role="alert">{error}</p>}
    {result && <section data-routing-result={result.report.status}>
      <strong className="sr-summary" role="status">{project ? `Current design · revision ${project.revision}` : "Study example · detached"} · {result.report.services.length - result.report.blocked.length} of {result.report.services.length} routed · {result.report.blocked.length} blocked</strong>
      <p>{result.report.scope}</p>
      <div className="sr-results">
        <div>
          {result.files["coordination.glb"] && <div className="sr-actions">
            <button type="button" aria-pressed={!model} onClick={() => setModel(false)}>Plan and elevation</button>
            <button type="button" aria-pressed={model} onClick={() => setModel(true)}>3D routes</button>
          </div>}
          {model && result.files["coordination.glb"] ? <ServiceRoutingModel file={result.files["coordination.glb"]} />
            : <img alt="Route plan, elevation and service key" src={`data:image/svg+xml;base64,${result.files["sheet.svg"]}`} />}
        </div>
        <div>
          {result.report.routedLengthMm !== null && <p className="sr-summary"><b>{result.report.routedLengthMm.toLocaleString("en-AU")} mm</b> of routed centreline · Blocked routes excluded</p>}
          <table aria-label="Service schedule">
            <thead><tr><th>Route</th><th>mm</th><th>Bends</th><th>Result</th></tr></thead>
            <tbody>{result.report.services.map(row => <tr key={row.id}>
              <th scope="row">{row.id}<br />{serviceTrades[row.trade]}</th><td>{row.lengthMm ?? "—"}</td>
              <td>{row.bends ?? "—"}</td><td>{row.status === "blocked" ? `Blocked. ${row.reason ?? ""}` : "Routed"}</td>
            </tr>)}</tbody>
          </table>
          {project && result.report.blocked.length > 0 && <p role="status">Resolve all blocked routes before saving. The saved set is unchanged.</p>}
          {candidate && (candidate.contentSha256 === book?.current?.contentSha256
            ? <p role="status">These routes are already saved.</p>
            : review ? <RouteComparison before={book?.current ?? null} after={candidate}
              apply={() => apply({kind: "accept", study: candidate})} cancel={() => setReview(false)} stale={!!book?.current && !current} />
              : <div className="sr-actions"><button className="sr-calculate" type="button" onClick={() => setReview(true)}>Review changes</button></div>)}
          <div className="sr-actions" aria-label="Download routing files">
            <a download="request.json" href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(serviceRoutingBody(spec, project).request, null, 2))}`}>request.json</a>
            {(Object.keys(routingDownloads) as (keyof typeof routingDownloads)[]).map(name => result.files[name] &&
              <a key={name} download={name} href={`data:${routingDownloads[name]};base64,${result.files[name]}`}>{name}</a>)}
          </div>
        </div>
      </div>
    </section>}
  </>;
}

export function ServiceRoutingPanel({ project, book, current, viewInDesign, commit }: {
  project: ArchitectProject; book?: ServiceBook; current: boolean;
  viewInDesign: () => void; commit: (change: ServiceChange) => void;
}) {
  const [office, setOffice] = useState(false);
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState("");
  const [sample, setSample] = useState(false);
  const [liveSpec, setLiveSpec] = useState(book?.current?.spec ?? book?.copiedInputs ?? starter);
  const [sampleSpec, setSampleSpec] = useState(example as RoutingSpec);
  const [version, setVersion] = useState(0);
  const spec = sample ? sampleSpec : liveSpec;
  const apply = (action: ServiceChange) => {
    setNotice("");
    setProblem("");
    try {
      commit(action);
      const restored = action.kind === "accept" ? action.study : action.kind === "remove" ? null : book?.alternate;
      setLiveSpec(restored?.spec ?? book?.copiedInputs ?? starter);
      setVersion(v => v + 1);
      setNotice(({ accept: "Routes saved to this project.", undo: "Route edit undone.", redo: "Route edit redone.", remove: "Saved route set removed." })[action.kind]);
    } catch (e) { setProblem(e instanceof Error ? e.message : "Routes could not be saved."); }
  };
  const change = (edit: (draft: RoutingSpec) => void) => {
    setNotice("");
    setProblem("");
    const next = structuredClone(spec);
    edit(next);
    (sample ? setSampleSpec : setLiveSpec)(next);
    setVersion(v => v + 1);
  };
  const field = (name: string, n: number, update: (value: number) => void) =>
    <label>{name}<input type="number" step="1" value={Number.isFinite(n) ? n : ""} onChange={e => update(e.currentTarget.valueAsNumber)} /></label>;
  const xyz = (name: string, values: number[], target: (draft: RoutingSpec) => number[]) =>
    <div className="sr-xyz">{values.map((n, i) => <div key={i}>{field(`${name} ${"XYZ"[i]}`, n, v => change(d => { target(d)[i] = v; }))}</div>)}</div>;
  function nextId(prefix: string) {
    const taken = [...spec.services, ...spec.obstacles].map(item => item.id.toUpperCase());
    let n = 1;
    while (taken.includes(prefix + n)) n++;
    return prefix + n;
  }
  const move = (i: number, to: number) => change(d => { d.services.splice(to, 0, d.services.splice(i, 1)[0]); });
  const seedFromDesign = () => {
    setNotice("");
    setProblem("");
    if (!(project.servicePoints?.length)) {
      setProblem("This design has no placed service points yet. Place downpipes, taps, meter boxes, or plant in Design first, or edit the draft routes manually.");
      return;
    }
    try {
      const seeded = seedFromDesignServices(project);
      setLiveSpec(seeded.spec);
      setVersion(v => v + 1);
      setNotice(seeded.summary);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Could not seed routes from the design service points.");
    }
  };
  return <section className="sr-panel" data-service-routing="" onKeyDown={event => event.stopPropagation()} aria-label="Service routing inputs and results">
    <div className="sr-content">
      <div className="sr-actions">
        <button type="button" aria-pressed={!office && !sample} onClick={() => { setOffice(false); setSample(false); }}>Current design</button>
        <button type="button" aria-pressed={!office && sample} onClick={() => { setOffice(false); setSample(true); }}>Study example</button>
        <button type="button" aria-pressed={office} onClick={() => setOffice(true)}>8-storey office</button>
        {!office && !sample && (
          <button type="button" onClick={seedFromDesign}>
            Seed from design services
          </button>
        )}
      </div>
      {office ? <OfficeCoordination /> : <>
      {!sample && notice && <p role="status">{notice}</p>}
      {!sample && problem && <p role="alert">{problem}</p>}
      {!sample && book && <SavedRouteSet key={JSON.stringify([book.current?.contentSha256, book.next, project.revision])} book={book} current={current}
        apply={apply} viewInDesign={viewInDesign} restore={() => {
          if (book.current) { setLiveSpec(book.current.spec); setVersion(n => n + 1); setProblem(""); setNotice("Saved route inputs reloaded."); }
        }} />}
      <p>{sample ? "Synthetic room. This study is separate from your design and sends no project data."
        : `Current design · revision ${project.revision}. Check the draft values. The local engine reads the design and uses boxes around walls, columns, beams and slabs.`}</p>
      <p>Use whole millimetres. Routes run in order, with earlier routes taking priority. Bend cost adds a distance penalty per turn.</p>
      <div className="sr-grid">
        <div className="sr-card">
          <strong>Routing zone</strong>
          {xyz("Min", spec.bounds[0], d => d.bounds[0])}
          {xyz("Max", spec.bounds[1], d => d.bounds[1])}
          <div className="sr-pair">
            {field("Clearance", spec.clearance, n => change(d => { d.clearance = n; }))}
            {field("Bend cost", spec.bendCost, n => change(d => { d.bendCost = n; }))}
          </div>
        </div>
        {spec.services.map((s, i) => <div key={i} className="sr-card" role="group" aria-label={`Route ${i + 1}`}>
          <strong>Route {i + 1}</strong>
          <div className="sr-pair">
            <label>Route ID<input maxLength={20} value={s.id} onChange={e => change(d => { d.services[i].id = e.target.value; })} /></label>
            <label>Trade<select value={s.trade} onChange={e => change(d => { d.services[i].trade = e.target.value as typeof s.trade; })}>
              {Object.entries(serviceTrades).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select></label>
          </div>
          {xyz("Start", s.start, d => d.services[i].start)}
          {xyz("End", s.end, d => d.services[i].end)}
          {xyz("Size", s.size, d => d.services[i].size)}
          <div className="sr-via">
            {s.via?.map((pin, j) => <div className="sr-pin" key={j}>
              {xyz(`Via ${j + 1}`, pin, d => d.services[i].via![j])}
              <button type="button" aria-label={`Remove waypoint ${j+1} from ${s.id}`} onClick={() => change(d => {
                d.services[i].via!.splice(j, 1);
                if (!d.services[i].via?.length) delete d.services[i].via;
              })}>×</button>
            </div>)}
            <button type="button" disabled={(s.via?.length ?? 0) >= 8} onClick={() => change(d => {
              const route = d.services[i], last = route.via?.at(-1) ?? route.start;
              (route.via ??= []).push(route.end.map((n, k) => Math.round((last[k] + n) / 2)));
            })}>+ Add waypoint</button>
            {!!s.via?.length && <p>Pass through these points in order. Enter the centreline coordinates in mm.</p>}
          </div>
          <div className="sr-actions">
            <button type="button" disabled={!i} onClick={() => move(i, i - 1)}>Earlier</button>
            <button type="button" disabled={i === spec.services.length - 1} onClick={() => move(i, i + 1)}>Later</button>
            <button type="button" disabled={spec.services.length === 1} onClick={() => change(d => d.services.splice(i, 1))}>Remove</button>
          </div>
        </div>)}
      </div>
      <div className="sr-actions">
        <button type="button" disabled={spec.services.length >= 32} onClick={() => change(d => {
          d.services.push({ ...structuredClone(d.services.at(-1)!), id: nextId("S-") });
        })}>Copy last route</button>
        <span>Set new endpoints after copying. Size is the full XYZ envelope.</span>
      </div>
      <details><summary>Manual obstacles ({spec.obstacles.length})</summary>
        <div className="sr-grid">{spec.obstacles.map((item, i) => <div key={i} className="sr-card">
          <label>Obstacle ID<input value={item.id} maxLength={20} onChange={e => change(d => { d.obstacles[i].id = e.target.value; })} /></label>
          {xyz("Min", item.box[0], d => d.obstacles[i].box[0])}
          {xyz("Max", item.box[1], d => d.obstacles[i].box[1])}
          <button type="button" onClick={() => change(d => d.obstacles.splice(i, 1))}>Remove obstacle</button>
        </div>)}</div>
        <button type="button" disabled={spec.obstacles.length >= 256} onClick={() => change(d => {
          d.obstacles.push({ id: nextId("B-"), box: [[...d.bounds[0]], d.bounds[0].map(n => n + 100)] });
        })}>Add obstacle</button>
      </details>
      {/* Changes unmount the old response and its pending work before it can publish stale files. */}
      <StudyRun key={JSON.stringify([sample, version, project.id, project.revision, book?.current?.contentSha256, book?.next])}
        spec={spec} project={sample ? undefined : project} book={sample ? undefined : book} current={current} apply={apply} />
      </>}
    </div>
  </section>;
}
