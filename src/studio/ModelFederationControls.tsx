import { useEffect, useMemo, useState } from "react";
import { BUILDING_CATALOG, parseSourceBuilding, type SourceBuilding } from "./sourceBuilding.ts";
import { federationAlignmentSummary, type FederationMember, type FederationAlignment } from "./modelFederation.ts";

type Triple = [string, string, string];
type MemberForm = { version: string; discipline: string; origin: Triple; rotation: Triple };
const zeroForm = (version: string, discipline: string): MemberForm => ({ version, discipline, origin: ["0", "0", "0"], rotation: ["0", "0", "0"] });
const axisLabels = ["X", "Y", "Z"] as const;
const numberLabel = (value: number) => `${Object.is(value, -0) ? 0 : value.toFixed(3)} m`;

function triple(values: Triple, label: string): [number, number, number] {
  const numbers = values.map(value => value.trim() ? Number(value) : Number.NaN);
  if (numbers.some(value => !Number.isFinite(value))) throw Error(`${label} needs three finite numbers.`);
  return numbers as [number, number, number];
}

function makeMember(id: string, model: SourceBuilding, form: MemberForm): FederationMember {
  return {
    id, name: model.source.title ?? model.source.name, version: form.version, discipline: form.discipline,
    units: "m", origin: triple(form.origin, "Origin"), rotationDeg: triple(form.rotation, "Rotation"), bounds: model.bounds,
  };
}

function MemberFields({ title, form, setForm }: { title: string; form: MemberForm; setForm: (update: (current: MemberForm) => MemberForm) => void }) {
  const update = (field: "origin" | "rotation", axis: number, value: string) => setForm(current => ({
    ...current, [field]: current[field].map((entry, index) => index === axis ? value : entry) as Triple,
  }));
  return <fieldset className="grid gap-2 rounded border border-line p-2" aria-label={`${title} federation metadata`}>
    <legend className="px-1 text-sm font-semibold">{title}</legend>
    <label className="grid gap-1 text-xs">Version<input className="rounded border border-line bg-field px-2 py-1.5 text-field-ink" maxLength={100} value={form.version} onChange={event => setForm(current => ({ ...current, version: event.target.value }))} /></label>
    <label className="grid gap-1 text-xs">Discipline<input className="rounded border border-line bg-field px-2 py-1.5 text-field-ink" maxLength={100} value={form.discipline} onChange={event => setForm(current => ({ ...current, discipline: event.target.value }))} /></label>
    <div className="grid gap-2 sm:grid-cols-3">
      {axisLabels.map((axis, index) => <label key={`origin-${axis}`} className="grid gap-1 text-xs">Origin {axis} (m)<input type="number" step="any" className="min-w-0 rounded border border-line bg-field px-2 py-1.5 text-field-ink" value={form.origin[index]} onChange={event => update("origin", index, event.target.value)} /></label>)}
    </div>
    <div className="grid gap-2 sm:grid-cols-3">
      {axisLabels.map((axis, index) => <label key={`rotation-${axis}`} className="grid gap-1 text-xs">Rotation {axis} (°)<input type="number" step="any" className="min-w-0 rounded border border-line bg-field px-2 py-1.5 text-field-ink" value={form.rotation[index]} onChange={event => update("rotation", index, event.target.value)} /></label>)}
    </div>
  </fieldset>;
}

function ExtentPreview({ summary }: { summary: FederationAlignment }) {
  const all = summary.members.map(item => item.bounds);
  const minX = Math.min(...all.map(bounds => bounds.min[0])), maxX = Math.max(...all.map(bounds => bounds.max[0]));
  const minZ = Math.min(...all.map(bounds => bounds.min[2])), maxZ = Math.max(...all.map(bounds => bounds.max[2]));
  const spanX = Math.max(maxX - minX, 0.1), spanZ = Math.max(maxZ - minZ, 0.1), width = 320, height = 150, padding = 8;
  const scale = Math.min((width - padding * 2) / spanX, (height - padding * 2) / spanZ);
  return <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Top-down aligned model extents" className="w-full rounded border border-line bg-paper" data-testid="model-federation-extents">
    {summary.members.map((member, index) => {
      const bounds = member.bounds, rectWidth = Math.max(1, (bounds.max[0] - bounds.min[0]) * scale), rectHeight = Math.max(1, (bounds.max[2] - bounds.min[2]) * scale);
      const x = padding + (bounds.min[0] - minX) * scale;
      const y = height - padding - (bounds.max[2] - minZ) * scale;
      return <g key={member.id} data-federation-member={member.id}>
        <rect x={x} y={y} width={rectWidth} height={rectHeight} fill={index ? "#e59b4a" : "#43a69c"} fillOpacity="0.28" stroke={index ? "#ad5e12" : "#176d68"} strokeWidth="2" />
        <text x={x + 4} y={y + 14} fontSize="11" fill="#1d2928">{index ? "B" : "A"}</text>
      </g>;
    })}
  </svg>;
}

export function ModelFederationControls({ projectId, currentId, current }: { projectId: string; currentId: string; current: SourceBuilding }) {
  const options = useMemo(() => BUILDING_CATALOG.filter(item => item.id !== currentId), [currentId]);
  const [otherId, setOtherId] = useState<string>(options[0]?.id ?? "");
  const [other, setOther] = useState<SourceBuilding | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [primaryForm, setPrimaryForm] = useState(() => zeroForm(current.source.sha256.slice(0, 16), "Architecture"));
  const [otherForm, setOtherForm] = useState(() => zeroForm("", "Services"));
  const [summary, setSummary] = useState<FederationAlignment | null>(null);

  useEffect(() => {
    const catalogItem = options.find(item => item.id === otherId);
    if (!catalogItem) { setOther(null); return; }
    const controller = new AbortController();
    setOther(null); setSummary(null); setError(null); setStatus(`Loading ${catalogItem.title} model…`);
    void fetch(catalogItem.sceneUrl, { signal: controller.signal }).then(response => {
      if (!response.ok) throw Error(`The ${catalogItem.title} model could not be loaded (${response.status}).`);
      return response.json();
    }).then(value => {
      const loaded = parseSourceBuilding(value);
      if (controller.signal.aborted) return;
      setOther(loaded); setOtherForm(zeroForm(loaded.source.sha256.slice(0, 16), "Services")); setStatus(null);
    }).catch(failure => {
      if (controller.signal.aborted) return;
      setError(failure instanceof Error ? failure.message : "The second model could not be loaded."); setStatus(null);
    });
    return () => controller.abort();
  }, [otherId, options]);

  useEffect(() => {
    setPrimaryForm(zeroForm(current.source.sha256.slice(0, 16), "Architecture"));
    setSummary(null);
  }, [currentId, current.source.sha256]);

  function align() {
    if (!other) return;
    try {
      const first = makeMember(currentId, current, primaryForm), second = makeMember(otherId, other, otherForm);
      setSummary(federationAlignmentSummary(first, second)); setError(null); setStatus("Both model extents are transformed into the shared metre coordinate frame.");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "The model alignment could not be calculated."); setSummary(null); }
  }
  function copyPrimaryFrame() {
    setOtherForm(current => ({ ...current, origin: [...primaryForm.origin], rotation: [...primaryForm.rotation] }));
    setStatus("Model B origin and rotation now match model A. Recalculate to update the extents."); setSummary(null);
  }

  return <section className="building-part-evidence mt-3" aria-label="Federated model coordination" data-testid="model-federation-controls" data-project-id={projectId}>
    <details>
      <summary className="cursor-pointer font-semibold">Federate model extents</summary>
      <div className="mt-3 grid gap-3">
        <p className="text-xs text-muted">Load a second bundled model, enter both model versions, disciplines, shared origins and XYZ rotations. Origins are metres; rotations are degrees applied X, then Y, then Z. The preview transforms model extents only; it does not merge or edit model geometry.</p>
        <label className="grid gap-1 text-sm">Model B<select className="rounded-panel border border-line bg-field px-2 py-2 text-field-ink" value={otherId} onChange={event => setOtherId(event.target.value)} data-testid="federation-model-b">
          {options.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
        <p className="text-xs text-muted">Model A: {current.source.title ?? current.source.name} · {current.source.sha256.slice(0, 16)}<br />Project {projectId}</p>
        <div className="grid gap-2">
          <MemberFields title="Model A · current model" form={primaryForm} setForm={setPrimaryForm} />
          <MemberFields title="Model B · loaded model" form={otherForm} setForm={setOtherForm} />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="pill" disabled={!other} onClick={align} data-testid="federation-align">Calculate alignment</button>
          <button type="button" className="pill" disabled={!other} onClick={copyPrimaryFrame}>Copy A origin and rotation to B</button>
        </div>
        {status && <p className="text-xs text-muted" role="status">{status}</p>}
        {error && <p className="text-sm" role="alert">{error}</p>}
        {summary && <div className="grid gap-2" data-testid="federation-summary">
          <p className="text-xs">A · {summary.members[0].name} · version {summary.members[0].version} · {summary.members[0].discipline}<br />
            Origin {summary.members[0].origin.map(numberLabel).join(", ")} · rotation {summary.members[0].rotationDeg.map(value => `${value.toFixed(2)}°`).join(", ")}<br />
            B · {summary.members[1].name} · version {summary.members[1].version} · {summary.members[1].discipline}<br />
            Origin {summary.members[1].origin.map(numberLabel).join(", ")} · rotation {summary.members[1].rotationDeg.map(value => `${value.toFixed(2)}°`).join(", ")}<br />
            B−A origin delta {summary.originDelta.map(numberLabel).join(", ")} · XYZ angle component delta {summary.rotationDeltaDeg.map(value => `${value.toFixed(2)}°`).join(", ")}</p>
          <ExtentPreview summary={summary} />
          <p className="text-xs text-muted">Top-down transformed extents: A is teal, B is amber. This alignment view does not overlay mesh faces or verify a real-world survey origin.</p>
        </div>}
      </div>
    </details>
  </section>;
}
