import { useEffect, useMemo, useRef, useState } from "react";
import { BUILDING_CATALOG, parseSourceBuilding, type SourceBuilding } from "./sourceBuilding.ts";
import {
  createFederationRecord, federationAlignmentSummary, federationExtentRelation, federationMemberState, federationStorageKey, readFederationRecord, transformFederatedPoint, writeFederationRecord,
  FEDERATION_DISCIPLINES, type FederationAlignment, type FederationMember, type FederationMemberState, type FederationRecord, type FederationRecordMember,
} from "./modelFederation.ts";
import { FederatedModelView, type FederatedProbe, type FederatedViewMember } from "./FederatedModelView.tsx";
import { glbModelId, readGlbModel, type FederableModel } from "./glbFederation.ts";
// B-12: a save is refused when another window saved the alignment after this window read it.
import { FEDERATION_NEWER_COPY, rememberRead, writeUnlessChangedElsewhere } from "./staleRecordGuards.ts";

type Triple = [string, string, string];
type MemberForm = { version: string; discipline: string; origin: Triple; rotation: Triple };
const zeroForm = (version: string, discipline: string): MemberForm => ({ version, discipline, origin: ["0", "0", "0"], rotation: ["0", "0", "0"] });
const axisLabels = ["X", "Y", "Z"] as const;
const fixed3 = (value: number) => { const text = value.toFixed(3); return text === "-0.000" ? "0.000" : text; };
const numberLabel = (value: number) => `${fixed3(value)} m`;
const short = (sha: string) => sha.slice(0, 12);
const COLORS = ["#2f8f86", "#d9822b"] as const;
const DISCIPLINE_LIST_ID = "federation-disciplines";

function triple(values: Triple, label: string): [number, number, number] {
  const numbers = values.map(value => value.trim() ? Number(value) : Number.NaN);
  if (numbers.some(value => !Number.isFinite(value))) throw Error(`${label} needs three finite numbers.`);
  return numbers as [number, number, number];
}

async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
}

/** The identity a loaded model is federated under: the SHA-256 of the scene file the viewer draws (for a designed model, its scene digest). */
async function catalogScene(url: string, signal: AbortSignal): Promise<{ model: SourceBuilding; sceneSha256: string }> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw Error(`The model could not be loaded (${response.status}).`);
  const bytes = await response.arrayBuffer();
  const sceneSha256 = await sha256Hex(bytes);
  return { model: parseSourceBuilding(JSON.parse(new TextDecoder().decode(bytes))), sceneSha256 };
}

function makeMember(id: string, model: Pick<FederableModel, "units" | "bounds"> & { source: { title?: string; name: string } }, form: MemberForm): FederationMember {
  return {
    id, name: model.source.title ?? model.source.name, version: form.version, discipline: form.discipline,
    units: model.units, origin: triple(form.origin, "Origin"), rotationDeg: triple(form.rotation, "Rotation"), bounds: model.bounds,
  };
}

function MemberFields({ title, form, setForm, identity, units }: { title: string; form: MemberForm; setForm: (update: (current: MemberForm) => MemberForm) => void; identity: string | null; units: string }) {
  const update = (field: "origin" | "rotation", axis: number, value: string) => setForm(current => ({
    ...current, [field]: current[field].map((entry, index) => index === axis ? value : entry) as Triple,
  }));
  return <fieldset className="grid gap-2 rounded border border-line p-2" aria-label={`${title} federation metadata`}>
    <legend className="px-1 text-sm font-semibold">{title}</legend>
    <p className="text-xs text-muted" data-federation-identity={identity ?? ""}>Model revision (scene SHA-256): {identity ? short(identity) : "reading…"} · units: {units}, from the model file</p>
    <label className="grid gap-1 text-xs">Version<input className="rounded border border-line bg-field px-2 py-1.5 text-field-ink" maxLength={100} value={form.version} onChange={event => setForm(current => ({ ...current, version: event.target.value }))} /></label>
    <label className="grid gap-1 text-xs">Discipline<input className="rounded border border-line bg-field px-2 py-1.5 text-field-ink" maxLength={100} list={DISCIPLINE_LIST_ID} value={form.discipline} onChange={event => setForm(current => ({ ...current, discipline: event.target.value }))} /></label>
    <div className="grid gap-2 sm:grid-cols-3">
      {axisLabels.map((axis, index) => <label key={`origin-${axis}`} className="grid min-w-0 gap-1 text-xs">Origin {axis} (m)<input type="number" step="any" className="w-full min-w-0 rounded border border-line bg-field px-2 py-1.5 text-field-ink" value={form.origin[index]} onChange={event => update("origin", index, event.target.value)} /></label>)}
    </div>
    <div className="grid gap-2 sm:grid-cols-3">
      {axisLabels.map((axis, index) => <label key={`rotation-${axis}`} className="grid min-w-0 gap-1 text-xs">Rotation {axis} (°)<input type="number" step="any" className="w-full min-w-0 rounded border border-line bg-field px-2 py-1.5 text-field-ink" value={form.rotation[index]} onChange={event => update("rotation", index, event.target.value)} /></label>)}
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

const stateText: Record<FederationMemberState, string> = {
  matches: "matches the model loaded now",
  "model-changed": "has changed since this alignment was saved",
  "different-model": "is not the model loaded in its place now",
};

function SavedAlignment({ record, states, live, onUse, canUse }: { record: FederationRecord; states: [FederationMemberState | null, FederationMemberState | null]; live: [string | null, string | null]; onUse: () => void; canUse: boolean }) {
  const current = states.every(state => state === "matches"), pending = states.some(state => state === null);
  return <div className="grid gap-1 rounded border border-line p-2 text-xs" data-testid="federation-saved" data-federation-current={pending ? "pending" : current ? "true" : "false"}>
    <p className="font-semibold">Saved alignment · {record.savedAt}</p>
    {record.members.map((member, index) => {
      const state = states[index];
      return <p key={member.modelId} data-federation-saved-member={index ? "B" : "A"} data-federation-state={state ?? "unknown"}>
        {index ? "B" : "A"} · {member.title} · version {member.version} · {member.discipline} · origin {member.origin.map(numberLabel).join(", ")} · rotation {member.rotationDeg.map(value => `${value}°`).join(", ")} · revision {short(member.sceneSha256)}
        {state === "model-changed" ? <strong> · {stateText[state]} (saved revision {short(member.sceneSha256)}, now {live[index] ? short(live[index]!) : "unknown"})</strong> : state ? ` · ${stateText[state]}` : ""}
      </p>;
    })}
    <p data-testid="federation-saved-verdict">{pending ? "Reading the loaded models' identities…" : current ? "This saved alignment still describes both loaded models." : "Out of date: align again and save, or load the models it was saved with."}</p>
    <div><button type="button" className="pill" disabled={!canUse} onClick={onUse}>Use saved alignment</button></div>
  </div>;
}

export function ModelFederationControls({ projectId, currentId, current }: { projectId: string; currentId: string; current: SourceBuilding }) {
  const options = useMemo(() => BUILDING_CATALOG.filter(item => item.id !== currentId), [currentId]);
  const [otherId, setOtherId] = useState<string>(options[0]?.id ?? "");
  const [other, setOther] = useState<{ id: string; model: SourceBuilding | FederableModel; sceneSha256: string } | null>(null);
  // R-12: a GLB file the person supplied as model B (read in the browser, never uploaded); it stays available while a bundled model is looked at.
  const [fileModel, setFileModel] = useState<{ id: string; model: FederableModel; sceneSha256: string } | null>(null);
  const [currentIdentity, setCurrentIdentity] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [primaryForm, setPrimaryForm] = useState(() => zeroForm(current.source.sha256.slice(0, 16), "Architecture"));
  const [otherForm, setOtherForm] = useState(() => zeroForm("", "Services"));
  const [summary, setSummary] = useState<FederationAlignment | null>(null);
  const [saved, setSaved] = useState<{ record: FederationRecord | null; unreadable: boolean }>({ record: null, unreadable: false });
  // R-12 point check: a point typed in one model's own coordinates and units, placed by that model's stated transform and marked in the 3D view.
  const [pointForm, setPointForm] = useState<{ member: "A" | "B"; values: Triple }>({ member: "B", values: ["0", "0", "0"] });
  const [checkedPoint, setCheckedPoint] = useState<{ memberIndex: 0 | 1; local: [number, number, number] } | null>(null);
  // The fields a saved alignment fills for model B, kept until B has finished loading so the load does not reset them.
  const pendingOtherForm = useRef<{ modelId: string; form: MemberForm } | null>(null);
  async function supplyGlb(file: File | undefined) {
    if (!file) return;
    setError(null); setStatus(`Reading ${file.name}…`);
    try {
      const read = await readGlbModel(await file.arrayBuffer(), file.name);
      const pending = pendingOtherForm.current?.modelId === read.id ? pendingOtherForm.current.form : null;
      pendingOtherForm.current = null;
      // The same file name supplied again (an updated export of the same model) keeps the fields already typed for it.
      const sameModel = fileModel?.id === read.id;
      setFileModel({ id: read.id, model: read.model, sceneSha256: read.sceneSha256 }); setOtherForm(current => pending ?? (sameModel ? current : zeroForm(read.sceneSha256.slice(0, 16), "Structure"))); setOtherId(read.id);
      setStatus(`${file.name} read: ${read.model.objects.reduce((n, o) => n + o.positions.length / 3, 0)} vertices in metres${read.skipped ? `; ${read.skipped} line or point ${read.skipped === 1 ? "part was" : "parts were"} not read` : ""}. Its units are metres, from the GLB format.`);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "The GLB could not be read."); setStatus(null); }
  }

  const storage = () => { try { return window.localStorage; } catch { return null; } };
  const loadSaved = () => {
    try { rememberRead(storage(), federationStorageKey(projectId)); setSaved({ record: readFederationRecord(storage(), projectId), unreadable: false }); }
    catch { setSaved({ record: null, unreadable: true }); }
  };
  useEffect(loadSaved, [projectId]);

  useEffect(() => {
    if (fileModel && otherId === fileModel.id) { setOther(fileModel); setOtherForm(current => current.version ? current : zeroForm(fileModel.sceneSha256.slice(0, 16), "Structure")); setSummary(null); setCheckedPoint(null); return; }
    const catalogItem = options.find(item => item.id === otherId);
    if (!catalogItem) { setOther(null); return; }
    const controller = new AbortController();
    setOther(null); setSummary(null); setCheckedPoint(null); setError(null); setStatus(`Loading ${catalogItem.title} model…`);
    void catalogScene(catalogItem.sceneUrl, controller.signal).then(loaded => {
      if (controller.signal.aborted) return;
      const pending = pendingOtherForm.current?.modelId === catalogItem.id ? pendingOtherForm.current.form : null;
      pendingOtherForm.current = null;
      setOther({ id: catalogItem.id, ...loaded }); setOtherForm(pending ?? zeroForm(loaded.model.source.sha256.slice(0, 16), "Services")); setStatus(null);
    }).catch(failure => {
      if (controller.signal.aborted) return;
      setError(failure instanceof Error ? failure.message : "The second model could not be loaded."); setStatus(null);
    });
    return () => controller.abort();
  }, [otherId, options, fileModel]);

  useEffect(() => {
    setPrimaryForm(zeroForm(current.source.sha256.slice(0, 16), "Architecture"));
    setSummary(null); setCheckedPoint(null); setCurrentIdentity(null);
    // A designed model's scene digest is its source identity; a catalogued model is identified by the SHA-256 of its scene file, as the viewer does.
    if (currentId === "designed") { setCurrentIdentity(current.source.sha256); return; }
    const entry = BUILDING_CATALOG.find(item => item.id === currentId);
    if (!entry) { setCurrentIdentity(current.source.sha256); return; }
    const controller = new AbortController();
    void catalogScene(entry.sceneUrl, controller.signal).then(loaded => { if (!controller.signal.aborted) setCurrentIdentity(loaded.sceneSha256); })
      .catch(() => { if (!controller.signal.aborted) setError("The current model's identity could not be read."); });
    return () => controller.abort();
  }, [currentId, current.source.sha256]);

  const viewMembers = useMemo<FederatedViewMember[] | null>(() => {
    if (!summary || !other) return null;
    const [a, b] = summary.members;
    return [
      { key: a.id, label: `A · ${a.name}`, color: COLORS[0], model: current, placement: a },
      { key: b.id, label: `B · ${b.name}`, color: COLORS[1], model: other.model, placement: b },
    ];
  }, [summary, other, current]);

  const pointCheck = useMemo(() => {
    if (!summary || !checkedPoint) return null;
    const member = summary.members[checkedPoint.memberIndex];
    try { return { ...checkedPoint, units: member.units, shared: transformFederatedPoint(checkedPoint.local, member) }; } catch { return null; }
  }, [summary, checkedPoint]);
  const probe = useMemo<FederatedProbe | null>(() => {
    if (!pointCheck || !viewMembers) return null;
    const member = viewMembers[pointCheck.memberIndex]!;
    return { memberKey: member.key, memberLabel: member.label.split(" · ")[0]!, point: pointCheck.shared };
  }, [pointCheck, viewMembers]);

  function placePoint() {
    try { setCheckedPoint({ memberIndex: pointForm.member === "A" ? 0 : 1, local: triple(pointForm.values, "Point") }); setError(null); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The point could not be read."); }
  }
  function align() {
    if (!other) return;
    try {
      const first = makeMember(currentId, current, primaryForm), second = makeMember(otherId, other.model, otherForm);
      setSummary(federationAlignmentSummary(first, second)); setError(null); setStatus("Both models are placed in the shared metre coordinate frame.");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "The model alignment could not be calculated."); setSummary(null); }
  }
  function copyPrimaryFrame() {
    setOtherForm(current => ({ ...current, origin: [...primaryForm.origin], rotation: [...primaryForm.rotation] }));
    setStatus("Model B origin and rotation now match model A. Recalculate to update the extents."); setSummary(null);
  }
  function saveAlignment() {
    if (!summary || !other || !currentIdentity) return;
    const member = (placed: FederationMember, model: { source: { sha256: string } }, sceneSha256: string): FederationRecordMember => ({
      modelId: placed.id, title: placed.name, sourceSha256: model.source.sha256, sceneSha256, version: placed.version.trim(), discipline: placed.discipline.trim(),
      units: placed.units, origin: [...placed.origin] as [number, number, number], rotationDeg: [...placed.rotationDeg] as [number, number, number],
    });
    try {
      const record = createFederationRecord(projectId, [member(summary.members[0], current, currentIdentity), member(summary.members[1], other.model, other.sceneSha256)], new Date().toISOString());
      const result = writeUnlessChangedElsewhere(storage(), federationStorageKey(projectId), () => writeFederationRecord(storage(), record));
      if (!result.saved && result.newer) { loadSaved(); setStatus(null); setError(FEDERATION_NEWER_COPY); return; }
      if (!result.saved) { setError("The alignment could not be saved on this device. A saved alignment that cannot be read is kept as it is and not overwritten."); return; }
      setError(null); setStatus("Alignment saved for this project, with the identity of both models."); loadSaved();
    } catch (failure) { setError(failure instanceof Error ? failure.message : "The alignment could not be saved."); }
  }
  function applySavedAlignment() {
    const record = saved.record;
    if (!record) return;
    const [a, b] = record.members;
    const form = (member: FederationRecordMember): MemberForm => ({ version: member.version, discipline: member.discipline, origin: member.origin.map(String) as Triple, rotation: member.rotationDeg.map(String) as Triple });
    setPrimaryForm(form(a)); setOtherForm(form(b)); setSummary(null);
    if (b.modelId !== otherId && options.some(item => item.id === b.modelId)) { pendingOtherForm.current = { modelId: b.modelId, form: form(b) }; setOtherId(b.modelId); }
    // A model that was a supplied file is not kept: the person supplies the file again, and its identity is then compared with the saved one.
    else if (b.modelId.startsWith("glb:") && b.modelId !== otherId) { pendingOtherForm.current = { modelId: b.modelId, form: form(b) }; setStatus(`Model B was the file ${b.title}: choose that GLB file again. Its origin, rotation, version and discipline are put in the fields when it is read, and its identity is compared with the saved one.`); return; }
    setStatus("The saved origins, rotations, versions and disciplines are in the fields. Calculate alignment to place the models.");
  }

  const savedStates: [FederationMemberState | null, FederationMemberState | null] = saved.record ? [
    currentIdentity ? federationMemberState(saved.record.members[0], { modelId: currentId, sceneSha256: currentIdentity }) : null,
    other ? federationMemberState(saved.record.members[1], { modelId: other.id, sceneSha256: other.sceneSha256 }) : null,
  ] : [null, null];
  const relation = summary ? federationExtentRelation(summary.members[0].bounds, summary.members[1].bounds) : null;

  return <section className="building-part-evidence mt-3" aria-label="Federated model coordination" data-testid="model-federation-controls" data-project-id={projectId}>
    <details>
      <summary className="cursor-pointer font-semibold">Federate model extents</summary>
      <div className="mt-3 grid gap-3">
        <p className="text-xs text-muted">Load a second bundled model, enter both model versions, disciplines, shared origins and XYZ rotations. Origins are metres; rotations are degrees applied X, then Y, then Z. Y is the vertical axis of these models, so a plan rotation is Rotation Y. Each model keeps its own identity (the SHA-256 of the scene it draws); nothing is merged or edited.</p>
        <datalist id={DISCIPLINE_LIST_ID}>{FEDERATION_DISCIPLINES.map(item => <option key={item} value={item} />)}</datalist>
        {saved.unreadable && <p role="alert" className="text-sm">The saved alignment on this device cannot be read. It is kept as it is and will not be overwritten.</p>}
        {saved.record && <SavedAlignment record={saved.record} states={savedStates} live={[currentIdentity, other?.sceneSha256 ?? null]} onUse={applySavedAlignment} canUse={!!other} />}
        <label className="grid gap-1 text-sm">Or a GLB file from this computer as model B<input type="file" accept=".glb,model/gltf-binary" data-testid="federation-glb-file" className="rounded-panel border border-line bg-field px-2 py-2 text-field-ink" onChange={event => { const input = event.currentTarget; void supplyGlb(input.files?.[0]).finally(() => { input.value = ""; }); }} /></label>
        <label className="grid gap-1 text-sm">Model B<select className="rounded-panel border border-line bg-field px-2 py-2 text-field-ink" value={otherId} onChange={event => setOtherId(event.target.value)} data-testid="federation-model-b">
          {options.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          {fileModel && <option value={fileModel.id}>GLB file: {fileModel.model.source.name}</option>}
        </select></label>
        <p className="text-xs text-muted">Model A: {current.source.title ?? current.source.name} · {current.source.sha256.slice(0, 16)}<br />Project {projectId}</p>
        <div className="grid gap-2">
          <MemberFields title="Model A · current model" form={primaryForm} setForm={setPrimaryForm} identity={currentIdentity} units={current.units} />
          <MemberFields title="Model B · loaded model" form={otherForm} setForm={setOtherForm} identity={other?.sceneSha256 ?? null} units={other?.model.units ?? "m"} />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="pill" disabled={!other} onClick={align} data-testid="federation-align">Calculate alignment</button>
          <button type="button" className="pill" disabled={!other} onClick={copyPrimaryFrame}>Copy A origin and rotation to B</button>
          <button type="button" className="pill" disabled={!summary || !other || !currentIdentity} onClick={saveAlignment} data-testid="federation-save">Save alignment</button>
        </div>
        {status && <p className="text-xs text-muted" role="status">{status}</p>}
        {error && <p className="text-sm" role="alert">{error}</p>}
        {summary && <div className="grid gap-2" data-testid="federation-summary">
          <p className="text-xs">A · {summary.members[0].name} · version {summary.members[0].version} · {summary.members[0].discipline} · revision {currentIdentity ? short(currentIdentity) : "unknown"}<br />
            Origin {summary.members[0].origin.map(numberLabel).join(", ")} · rotation {summary.members[0].rotationDeg.map(value => `${value.toFixed(2)}°`).join(", ")}<br />
            B · {summary.members[1].name} · version {summary.members[1].version} · {summary.members[1].discipline} · revision {other ? short(other.sceneSha256) : "unknown"}<br />
            Origin {summary.members[1].origin.map(numberLabel).join(", ")} · rotation {summary.members[1].rotationDeg.map(value => `${value.toFixed(2)}°`).join(", ")}<br />
            B−A origin delta {summary.originDelta.map(numberLabel).join(", ")} · XYZ angle component delta {summary.rotationDeltaDeg.map(value => `${value.toFixed(2)}°`).join(", ")}</p>
          <p className="text-xs" data-testid="federation-extents-text">
            {summary.members.map((member, index) => `${index ? "B" : "A"} extents ${member.bounds.min.map(numberLabel).join(", ")} to ${member.bounds.max.map(numberLabel).join(", ")}`).join("; ")}.{" "}
            {relation && (relation.overlaps ? `The extents overlap by ${relation.overlap.map(numberLabel).join(" x ")}.` : `The extents do not overlap: the gap is ${relation.gap.map(numberLabel).join(", ")} along X, Y, Z.`)}
          </p>
          <ExtentPreview summary={summary} />
          {viewMembers && <FederatedModelView members={viewMembers} probe={probe} />}
          <fieldset className="grid gap-2 rounded border border-line p-2" aria-label="Check a point" data-testid="federation-point-check">
            <legend className="px-1 text-sm font-semibold">Check a point</legend>
            <p className="text-xs text-muted">Type a point in one model's own coordinates and units. It is placed by that model's stated units, rotation and origin, stated in the shared frame and marked in the 3D view, with how far it is from that model's nearest drawn vertex.</p>
            <label className="grid gap-1 text-xs">Point in model<select className="rounded border border-line bg-field px-2 py-1.5 text-field-ink" value={pointForm.member} onChange={event => setPointForm(current => ({ ...current, member: event.target.value === "A" ? "A" : "B" }))} data-testid="federation-point-model">
              <option value="A">A · {summary.members[0].name}</option>
              <option value="B">B · {summary.members[1].name}</option>
            </select></label>
            <div className="grid gap-2 sm:grid-cols-3">
              {axisLabels.map((axis, index) => <label key={`point-${axis}`} className="grid min-w-0 gap-1 text-xs">Point {axis} ({summary.members[pointForm.member === "A" ? 0 : 1].units})<input type="number" step="any" className="w-full min-w-0 rounded border border-line bg-field px-2 py-1.5 text-field-ink" value={pointForm.values[index]} onChange={event => { const value = event.target.value; setPointForm(current => ({ ...current, values: current.values.map((entry, position) => position === index ? value : entry) as Triple })); }} /></label>)}
            </div>
            <div><button type="button" className="pill" onClick={placePoint} data-testid="federation-point-place">Place point</button></div>
            {pointCheck && <p className="text-xs" data-testid="federation-point-text" data-federation-point-shared={JSON.stringify(pointCheck.shared)}>
              {pointCheck.memberIndex ? "B" : "A"} point {pointCheck.local.map(value => `${fixed3(value)} ${pointCheck.units}`).join(", ")} in its own coordinates lands at {pointCheck.shared.map(numberLabel).join(", ")} in the shared frame.
            </p>}
          </fieldset>
          <p className="text-xs text-muted">Top-down transformed extents: A is teal, B is amber; the 3D view draws both meshes, each placed by its own stated units, rotation and origin. This view does not verify a real-world survey origin.</p>
        </div>}
      </div>
    </details>
  </section>;
}
