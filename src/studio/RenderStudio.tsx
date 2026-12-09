import {SiteImport} from "./SiteImport";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Bot, Camera, Download, Image as ImageIcon, Shield, Sliders } from "lucide-react";
import { renderMaterialsForProject, useStudio } from "./store";
import { latestModelView, loadRecordedModelView, recordedModelView, recordedViewIsSaved, matchingModelView, recordModelView, requestViewRestore, subscribeModelViews, ANNOTATION_MAX, annotationLength, annotationProblem, pruneStoredModelViews, recordBlockedReason, storedViewIsUnreadable, type ModelViewSnapshot } from "./modelViewSnapshot";
import { McpChatDialog } from "./McpChatDialog";
import { activePlanForCurrentProject } from "./activePlanScope";
import { renderDesignSha256, renderViewTarget } from "./renderViewTarget";
import { clearLatestRender, currentRenderDisplayScope, latestRenderMatchesScope, storedArchitectDesignRevision, useLatestRender } from "./assistant/renderTool";
import { useLiveAssistant } from "./liveAssistantState";

type RenderAiStatusProbe = { provider: string; model: string; configured: boolean; available: boolean; message: string };

const emptyView = () => null;
const cameraSummary = (snapshot: ModelViewSnapshot) => `${snapshot.camera.projection} · position ${snapshot.camera.position.map(value => value.toFixed(2)).join(", ")} · zoom ${snapshot.camera.zoom.toFixed(2)}`;

export function RenderStudio() {
  const s = useStudio();
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [mcpOpen, setMcpOpen] = useState(false);
  const [snapshotNote, setSnapshotNote] = useState("");
  const [unreadable, setUnreadable] = useState(false);
  const [discarded, setDiscarded] = useState(false);
  const [renderAi, setRenderAi] = useState<RenderAiStatusProbe | null>(null);
  const renderRegionRef = useRef<HTMLElement>(null);
  useEffect(() => {
    let active = true;
    fetch("/api/render-ai")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && typeof data.available === "boolean") setRenderAi(data as RenderAiStatusProbe);
      })
      .catch(() => { /* Keep fallback status when server status probe is unreachable */ });
    return () => { active = false; };
  }, []);
  const materials = renderMaterialsForProject(s);
  const latest = useSyncExternalStore(subscribeModelViews, latestModelView, emptyView);
  const saved = useSyncExternalStore(subscribeModelViews, recordedModelView, emptyView);
  const source = activePlanForCurrentProject(s);
  // R-07/R-08: the open drawing's model, or the authored design while it is the model last shown in Model (renderViewTarget.ts).
  const target = renderViewTarget({ projectId: s.job.id, activeDocumentId: s.job.activeDocumentId, source, design: s.designedBuilding, designScope: s.designedBuildingScope, latest });
  const blockedReason = useSyncExternalStore(subscribeModelViews, recordBlockedReason, recordBlockedReason);
  const noteProblem = annotationProblem(snapshotNote);
  const available = !blockedReason && matchingModelView(latest, s.job.id, target?.documentId, target?.sha256);
  const captured = matchingModelView(saved, s.job.id, target?.documentId, target?.sha256);
  // Why Record camera is off, in words on the page (a hover title does not exist on a tablet), whatever the cause.
  const offReason = blockedReason ?? noteProblem ?? (!target ? "Open a drawing first. Then show its model in Model, adjust the view and come back to record it." : !available ? "The model on screen in Model is not this drawing's. Show this drawing's model in Model (Visualise > 3D viewer), adjust the view, then come back to record it." : null);
  // R-08: a view recorded earlier for this project and source is read back from this device (a reload empties the session).
  // A stored record that cannot be read is said on the page and left in storage (it is replaced only when a new view is recorded).
  useEffect(() => {
    if (!target) { setUnreadable(false); return; }
    const loaded = loadRecordedModelView(s.job.id, target.documentId, target.sha256);
    setUnreadable(!loaded && storedViewIsUnreadable(s.job.id, target.documentId, target.sha256));
  }, [s.job.id, target?.documentId, target?.sha256]);
  // A record is dropped only when its own drawing is no longer in this project or its source bytes changed; never on a switch of drawing or project, and never before the project has loaded.
  // R-07/R-08: while a design is shown with this drawing, a record of an earlier revision of it is dropped too (its view can no longer be restored).
  const boundDesignSha = renderDesignSha256({ projectId: s.job.id, activeDocumentId: s.job.activeDocumentId, source, design: s.designedBuilding, designScope: s.designedBuildingScope });
  useEffect(() => { if (s.persistenceHydrated) pruneStoredModelViews(s.job.id, s.job.documents.map((d) => ({ id: d.id, sha256: d.sha256 })), boundDesignSha); }, [s.persistenceHydrated, s.job.id, s.job.documents, boundDesignSha]);
  const latestRender = useLatestRender((state) => state.latest);
  const renderScope = currentRenderDisplayScope(s, storedArchitectDesignRevision(s.job.id));
  const renderMatches = renderScope !== null && latestRenderMatchesScope(latestRender, renderScope);
  // Discard: the focused button leaves with the render, so focus moves to the named region and the empty panel says what happened (a new render clears the sentence).
  useEffect(() => { if (latestRender) setDiscarded(false); }, [latestRender]);
  useEffect(() => { if (discarded) renderRegionRef.current?.focus(); }, [discarded]);
  const handleDiscard = () => { clearLatestRender(); setStatusMsg("AI render discarded from session memory."); setDiscarded(true); };

  const handleCaptureCamera = () => {
    if (!target || !available) return;
    if (noteProblem) { setStatusMsg(noteProblem); return; }
    try {
      const view = recordModelView(s.job.id, target.documentId, target.sha256, snapshotNote);
      setUnreadable(false);
      setStatusMsg(`Model camera recorded: ${cameraSummary(view)}`);
    } catch (error) {
      setStatusMsg(error instanceof Error ? error.message : "The camera could not be recorded.");
    }
  };

  const handleRestoreCamera = () => {
    if (!captured) return;
    requestViewRestore(captured);
    s.setPane("model");
  };

  const handleExportBrief = () => {
    if (!target || !captured) return;
    const brief = {
      kind: "xray-local-render-brief",
      planName: target.name,
      sourceDocumentId: target.documentId,
      sourceSha256: target.sha256,
      sheet: s.sheet + 1,
      camera: captured.camera,
      modelView: captured,
      appearanceDirection: materials,
      provider: null,
      renderStatus: "unavailable",
      note: "This local brief contains no generated image and makes no geometry-verification claim.",
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(brief, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `xray-render-brief-sheet-${s.sheet + 1}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setStatusMsg("Local camera/reference brief downloaded.");
  };

  const handleDownloadRender = () => {
    if (!latestRender || !renderMatches) return;
    const [, base64 = ""] = latestRender.imageDataUrl.split(",", 2);
    const binary = atob(base64), bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
    const url = URL.createObjectURL(new Blob([bytes], { type: latestRender.mimeType }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `xray-ai-render-sheet-${latestRender.view.sheet}.${latestRender.mimeType === "image/jpeg" ? "jpg" : latestRender.mimeType === "image/webp" ? "webp" : "png"}`;
    anchor.click();
    URL.revokeObjectURL(url);
    setStatusMsg("AI render image downloaded. It is an illustration, not evidence.");
  };

  return (
    <div className="render-workspace flex flex-1 flex-col gap-3 overflow-y-auto pr-1">
      <SiteImport key={s.job.id} projectId={s.job.id} />
      <div>
        <div className="kicker">Camera / reference brief</div>
        <h1 className="mt-0.5 text-2xl font-semibold tracking-tight">Render</h1>
        <p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted">
          Record the last source-matched Model camera and an appearance direction, export a local browser{" "}
          <strong>4K viewport image (3840×2160 PNG)</strong> in Design → 3D View, or request an AI visualisation via the
          Live Assistant when the operator has enabled the Gemini image renderer. Visualisations are illustrations,
          not verified geometry.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <StatusCard label="Verified plan bytes" value={source ? "Ready" : "Missing"} note={source?.name ?? "Open a plan first"} />
        <StatusCard label="Selected sheet" value={`Sheet ${s.sheet + 1}`} note="Local workbench selection" />
        <StatusCard label="Camera brief" value={captured ? "Recorded" : "Not recorded"} note={(target?.designed ? "Authored design · " : "") + (captured ? cameraSummary(captured) : "Visit Model with this source, then record its camera")} />
        <StatusCard
          label="Image renderer"
          value={
            renderMatches && latestRender
              ? "AI visualisation via assistant"
              : renderAi?.available
                ? "AI ready + 4K local"
                : "4K local (Design 3D)"
          }
          note={
            renderMatches && latestRender
              ? `${latestRender.model} · ${new Date(latestRender.at).toLocaleTimeString()} · session memory only`
              : renderAi?.available
                ? `${renderAi.model} enabled via Live Assistant · local 3840×2160 PNG in Design → 3D View`
                : `Local 3840×2160 PNG in Design → 3D View · AI render: ${renderAi?.message ?? "disabled"}`
          }
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="pill inline-flex items-center gap-1.5" onClick={() => s.setPane("model")}>
          <Sliders className="size-3.5 text-blue" /> Adjust Model camera
        </button>
        <label className="flex items-center gap-1.5 text-xs text-muted">Snapshot note
          <input type="text" className="w-64 rounded border border-line bg-paper px-2 py-1 text-xs text-ink" value={snapshotNote} aria-invalid={noteProblem ? true : undefined} aria-describedby="snapshot-note-count" onChange={(e) => setSnapshotNote(e.target.value)} placeholder="Optional, kept with the recorded view" />
        </label>
        <button type="button" className="pill inline-flex items-center gap-1.5" onClick={handleCaptureCamera} disabled={!available || !!noteProblem} title={blockedReason ?? noteProblem ?? (available ? "Record the last source-matched Model camera" : "Open this source in Model first")}>
          <Camera className="size-3.5 text-blue" /> Record camera
        </button>
        <span id="snapshot-note-count" data-testid="snapshot-note-count" className={`font-mono text-[11px] ${noteProblem ? "text-red-700" : "text-muted"}`} aria-live="polite">{annotationLength(snapshotNote)} / {ANNOTATION_MAX}</span>
        {target?.designed && <p className="basis-full text-xs text-muted" data-testid="render-view-target">The model in Model is your authored design, {target.name}: its view is recorded and restored here, and kept on this device (one per project).</p>}
        {offReason && <p className="basis-full text-xs text-red-700" role="status" data-testid="record-blocked-reason">{offReason}</p>}
        {unreadable && !captured && <p className="basis-full text-xs text-red-700" role="status" data-testid="record-unreadable">The saved view for this drawing could not be read and was left in place. Recording a new view replaces it.</p>}
        <button type="button" className="pill inline-flex items-center gap-1.5" onClick={handleRestoreCamera} disabled={!captured} title={captured ? "Reopen the recorded camera, selection and display options in Model" : "Record a camera first"}>
          <Sliders className="size-3.5 text-blue" /> Restore camera in Model
        </button>
        {captured && <p className="basis-full text-xs text-muted" data-testid="recorded-view-export-help">To export this record, restore it in Model and choose PNG. Its image includes the saved note while the displayed camera, selection and options still match.</p>}
        <button type="button" className="pill inline-flex items-center gap-1.5" onClick={handleExportBrief} disabled={!captured}>
          <Download className="size-3.5 text-blue" /> Download local brief
        </button>
        {statusMsg && (captured || latestRender !== null) && <span className="ml-2 font-mono text-xs text-blue" role="status">{statusMsg}</span>}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <section className="flex min-h-[260px] flex-col rounded-2xl border border-line bg-card p-3.5">
          <div className="flex items-center justify-between border-b border-line pb-2 font-mono text-[11px]">
            <span className="uppercase tracking-wider text-muted">Model camera snapshot</span>
            <span className="text-blue">{captured ? "RECORDED" : available ? "AVAILABLE" : "UNAVAILABLE"}</span>
          </div>
          <div className="mt-2 flex flex-1 flex-col items-center justify-center rounded-xl border border-line bg-paper p-6 text-center">
            <Camera className="mb-2 size-10 text-blue" />
            <div className="text-sm font-medium text-ink">{captured ? "Model camera recorded" : "No camera recorded"}</div>
            <p className="mt-1 max-w-xs text-xs text-muted">{captured ? cameraSummary(captured) : available ? "The last Model view matches this source. Record it to include its exact camera in the brief." : "Open this source in Model, adjust the view, then return here to record it."}</p>
            {captured && <p className="mt-2 text-xs text-muted" data-snapshot-selection={captured.selection ?? ""}>Selected part: {captured.selection ?? "none"}{captured.annotation ? ` · Note: ${captured.annotation}` : " · No note"}</p>}
            {captured && <p className="mt-2 text-xs text-muted">Scene {captured.sceneId} · {new Date(captured.capturedAt).toLocaleTimeString()} · {recordedViewIsSaved() ? "saved with this project on this device" : "session snapshot, not saved"}</p>}
          </div>
        </section>

        <section ref={renderRegionRef} tabIndex={-1} className="flex min-h-[260px] flex-col rounded-2xl border border-line bg-card p-3.5" aria-label="Latest AI render">
          <div className="flex items-center justify-between border-b border-line pb-2 font-mono text-[11px]">
            <span className="uppercase tracking-wider text-muted">Latest AI render</span>
            <span className={renderMatches ? "text-blue" : "text-muted"}>{renderMatches ? "AI VISUALISATION" : latestRender ? "STALE SCOPE" : "NONE"}</span>
          </div>
          {latestRender && renderMatches ? (
            <div className="mt-2 flex flex-1 flex-col gap-2">
              <img className="max-h-[420px] w-full rounded-xl border border-line bg-paper object-contain" src={latestRender.imageDataUrl} alt="AI-generated visualisation of the captured 3D view" />
              <p className="text-[11px] leading-relaxed text-muted">{latestRender.provenance}</p>
              <p className="font-mono text-[11px] text-muted">
                Model {latestRender.model} · captured {latestRender.view.target} {latestRender.width}×{latestRender.height} frame {latestRender.view.frame} · sheet {latestRender.view.sheet}
                {" · "}{latestRender.sourceSha256 ? `source ${latestRender.sourceSha256.slice(0, 12)}` : latestRender.designRevision !== null ? `design revision ${latestRender.designRevision}` : "no source link"}
                {" · "}{new Date(latestRender.at).toLocaleTimeString()} · session memory only
              </p>
              <details className="text-[11px] text-muted">
                <summary className="cursor-pointer">Prompt sent{latestRender.text ? " and model note" : ""}</summary>
                <p className="mt-1 whitespace-pre-wrap break-words font-mono">{latestRender.promptUsed}</p>
                {latestRender.text && <p className="mt-1 whitespace-pre-wrap break-words">{latestRender.text}</p>}
              </details>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="pill inline-flex items-center gap-1.5" onClick={handleDownloadRender} title="Download the AI render image; it is an illustration, not evidence">
                  <Download className="size-3.5 text-blue" /> Download image
                </button>
                <button type="button" className="pill" onClick={handleDiscard}>Discard</button>
              </div>
            </div>
          ) : (
            <div className="mt-2 flex flex-1 flex-col items-center justify-center rounded-xl border border-line bg-paper p-6 text-center">
              <Shield className="mb-2 size-9 text-muted" />
              <div className="text-sm font-medium text-ink">{latestRender ? "Last render is from another project, drawing, sheet or design revision" : "No AI render in this session"}</div>
              <p className="mt-1 max-w-sm text-xs text-muted">{latestRender ? "It is kept in session memory only. Discard it or restore the exact project, drawing, sheet and design revision that produced it." : "This page exports a camera and appearance brief and does not create an image. With a Model or Sketch 3D view open, the assistant can generate an AI visualisation here when the operator has enabled the Gemini image model."}</p>
              {discarded && !latestRender && <p role="status" className="mt-2 text-xs font-medium text-ink">AI render discarded from session memory.</p>}
              {latestRender && <button type="button" className="pill mt-3" onClick={handleDiscard}>Discard</button>}
            </div>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-line bg-card p-3.5">
        <div className="kicker">Appearance direction</div>
        <p className="mt-1 text-[11px] text-muted">These notes are saved only in the local brief. They do not change or verify geometry.</p>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <BriefField label="Roof" value={materials.roof} onChange={(value) => s.setRenderMaterial("roof", value)} />
          <BriefField label="Walls" value={materials.walls} onChange={(value) => s.setRenderMaterial("walls", value)} />
          <BriefField label="Windows" value={materials.windows} onChange={(value) => s.setRenderMaterial("windows", value)} />
          <BriefField label="Landscape" value={materials.landscaping} onChange={(value) => s.setRenderMaterial("landscaping", value)} />
          <BriefField label="Lighting" value={materials.lighting} onChange={(value) => s.setRenderMaterial("lighting", value)} />
          <BriefField label="Style" value={materials.style} onChange={(value) => s.setRenderMaterial("style", value)} />
        </div>
        <div className="mt-2">
          <BriefField label="Additional direction" value={materials.direction} onChange={(value) => s.setRenderMaterial("direction", value)} />
        </div>
      </section>

      <div className="flex flex-wrap gap-2" aria-label="Render actions and assistant tools">
        <button
          type="button"
          className="pill inline-flex items-center gap-1.5 border-blue/50 text-blue hover:border-blue hover:bg-cyan/10 transition"
          onClick={() => s.setPane("sketch")}
          title="Open Design → 3D View to export a local 3840×2160 4K PNG render with sun/sky lighting"
        >
          <Camera className="size-3.5 text-blue" /> Open 4K Render (Design 3D)
        </button>
        <button
          type="button"
          className="pill inline-flex items-center gap-1.5"
          disabled={!renderAi?.available}
          onClick={() => {
            useLiveAssistant.setState({
              open: true,
              draft: "Generate a photorealistic AI render of the current 3D view using the recorded camera and appearance brief.",
              draftProjectId: s.job.id,
            });
          }}
          title={renderAi?.available ? `Generate an AI visualisation with ${renderAi.model} via Live Assistant` : (renderAi?.message ?? "AI rendering is disabled on this workspace")}
        >
          <ImageIcon className="size-3.5 text-blue" /> {renderAi?.available ? "Generate AI render via assistant" : "AI render disabled"}
        </button>
        <button
          type="button"
          className="pill inline-flex items-center gap-1.5 border-blue/50 text-blue hover:border-blue hover:bg-cyan/10 transition"
          onClick={() => setMcpOpen(true)}
          title="Open AI drawing tools and provider status"
        >
          <Bot className="size-3.5 text-blue" />
          <span>AI drawing tools</span>
        </button>
      </div>

      <McpChatDialog isOpen={mcpOpen} onClose={() => setMcpOpen(false)} />
    </div>
  );
}

function StatusCard({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-xl border border-line bg-card p-3">
      <div className="kicker">{label}</div>
      <div className="mt-1 text-lg font-medium">{value}</div>
      <div className="truncate text-[11px] text-muted" title={note}>{note}</div>
    </div>
  );
}

function BriefField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block text-[10px] font-mono uppercase text-muted">
      {label}
      <input className="mt-0.5 w-full rounded border border-line bg-paper px-2.5 py-2 text-xs text-ink outline-none focus:border-blue" type="text" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}
