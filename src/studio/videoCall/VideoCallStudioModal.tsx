import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  FolderPlus,
  Image as ImageIcon,
  Link2,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import { useStudio } from "../store";
import { detectHost } from "../engine";
import { displayProjectName } from "../projectIdentity";
import { activePlanForCurrentProject } from "../activePlanScope";
import { listTakeoffMeasurements } from "../takeoffItems";
import { loadArchitectSyncPreferred } from "../architect/architectIdb";
import { useLatestRender } from "../assistant/renderTool";
import {
  DEFAULT_LOOPLT_VIDEO_ORIGINS,
  buildLoopletVideoLaunchUrl,
  buildMeetingInviteMessage,
  buildMeetingPackZip,
  formatBytesCompact,
  isAllowedLoopletVideoEndpoint,
  parseInviteeList,
  type MeetingDurationMinutes,
} from "./meetingPackContract";
import {
  addMeetingPackItem,
  clearMeetingPackItems,
  getMeetingPackBinary,
  getMeetingPackObjectUrl,
  moveMeetingPackItem,
  publishLoopletVideoHandoff,
  removeMeetingPackItem,
  updateMeetingPackItem,
  updateMeetingPackMeta,
  useMeetingPack,
} from "./meetingPackStore";
import {
  captureCurrent3DStill,
  captureLightingBatchStills,
  dataUrlToBytes,
  record3DWalkthroughClip,
  sha256Hex,
} from "./demoPreRenderer";
import "./videoCall.css";

type TabId = "setup" | "pack" | "rehearse";

export function VideoCallHeaderButton() {
  const s = useStudio();
  const [open, setOpen] = useState(false);
  const projectName = displayProjectName(s.job.name);
  const pack = useMeetingPack(s.job.id, projectName);

  return (
    <>
      <button
        type="button"
        className="pill xray-vc-trigger"
        data-testid="xray-video-call-button"
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Prepare documents, pre-render 3D demos, and launch a Looplet Video Call"
        onClick={() => setOpen(true)}
      >
        <Video size={14} aria-hidden="true" />
        <span>Video Call</span>
        {pack.items.length > 0 && (
          <span className="xray-vc-trigger-badge" aria-label={`${pack.items.length} pre-attached items`}>
            {pack.items.length}
          </span>
        )}
      </button>
      {open && <VideoCallStudioModal onClose={() => setOpen(false)} />}
    </>
  );
}

export function VideoCallStudioModal({ onClose }: { onClose: () => void }) {
  const s = useStudio();
  const projectName = displayProjectName(s.job.name);
  const pack = useMeetingPack(s.job.id, projectName);
  const latestRender = useLatestRender((state) => state.latest);

  const [tab, setTab] = useState<TabId>("pack");
  const [statusBanner, setStatusBanner] = useState<{ kind: "info" | "success" | "error"; text: string } | null>(null);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [newTopic, setNewTopic] = useState("");
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [cueIndex, setCueIndex] = useState(0);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const parsedInvitees = useMemo(() => parseInviteeList(pack.inviteesRaw), [pack.inviteesRaw]);
  const orderedItems = useMemo(() => [...pack.items].sort((a, b) => a.order - b.order), [pack.items]);
  const activePlan = activePlanForCurrentProject(s);
  const matchingRender = latestRender && latestRender.projectId === s.job.id ? latestRender : null;

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        abortRef.current?.abort();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      abortRef.current?.abort();
    };
  }, [onClose]);

  useEffect(() => {
    if (cueIndex >= orderedItems.length && orderedItems.length > 0) {
      setCueIndex(orderedItems.length - 1);
    }
  }, [cueIndex, orderedItems.length]);

  const activeCue = orderedItems[cueIndex] ?? null;

  function patchMeta(patch: Parameters<typeof updateMeetingPackMeta>[2]) {
    updateMeetingPackMeta(s.job.id, projectName, patch);
  }

  async function handleAttachActivePlan() {
    if (!activePlan) {
      setStatusBanner({ kind: "error", text: "No active source plan is loaded in this project yet." });
      return;
    }
    const bytes = activePlan.bytes.length > 0 ? new Uint8Array(activePlan.bytes) : null;
    const res = addMeetingPackItem(s.job.id, projectName, {
      kind: "document",
      source: "source-plan",
      title: `Source Plan — ${activePlan.name}`,
      fileName: activePlan.name,
      mimeType: activePlan.mimeType || "application/pdf",
      bytes,
      sha256: activePlan.sha256,
      visibility: "everyone",
      talkingPoint: "Walk through floor plan layout, scale, and key site boundaries.",
    });
    if (!res.ok) setStatusBanner({ kind: "error", text: res.error });
    else setStatusBanner({ kind: "success", text: `Pre-attached source plan: ${activePlan.name}` });
  }

  async function handleAttachAuthoredDesign() {
    try {
      const design = loadArchitectSyncPreferred(s.job.id);
      if (!design) {
        setStatusBanner({ kind: "error", text: "No authored architectural design found in this project yet." });
        return;
      }
      const json = JSON.stringify(design, null, 2);
      const bytes = new TextEncoder().encode(json);
      const sha = await sha256Hex(bytes);
      const res = addMeetingPackItem(s.job.id, projectName, {
        kind: "document",
        source: "authored-design",
        title: `Authored 3D Design — ${projectName}`,
        fileName: `${projectName}-design.json`,
        mimeType: "application/json",
        bytes,
        sha256: sha,
        visibility: "host",
        talkingPoint: "Design snapshot for scope reference and live 3D revisions.",
      });
      if (!res.ok) setStatusBanner({ kind: "error", text: res.error });
      else setStatusBanner({ kind: "success", text: "Pre-attached authored 3D design snapshot." });
    } catch {
      setStatusBanner({ kind: "error", text: "Could not read authored design for this project." });
    }
  }

  async function handleAttachTakeoffCsv() {
    const measurements = listTakeoffMeasurements(s.job, { sourceReady: Boolean(activePlan) });
    const header = "Type,Label,Unit,Value,Sheet\n";
    const rows = measurements.map((m) => {
      const label = `"${String(m.label || m.entityId).replace(/"/g, '""')}"`;
      const val = typeof m.quantity === "number" ? m.quantity.toFixed(2) : "";
      return `${m.entityType},${label},${m.unit},${val},${(m.sheet ?? 0) + 1}`;
    });
    const csv = header + (rows.length > 0 ? rows.join("\n") : `summary,"No measured takeoff items yet",ea,0,1`);
    const bytes = new TextEncoder().encode(csv);
    const sha = await sha256Hex(bytes);
    const res = addMeetingPackItem(s.job.id, projectName, {
      kind: "document",
      source: "takeoff-summary",
      title: `Takeoff Summary (${measurements.length} items)`,
      fileName: `${projectName}-takeoff-summary.csv`,
      mimeType: "text/csv",
      bytes,
      sha256: sha,
      visibility: "everyone",
      talkingPoint: `Review ${measurements.length} measured takeoff quantities and allowances.`,
    });
    if (!res.ok) setStatusBanner({ kind: "error", text: res.error });
    else setStatusBanner({ kind: "success", text: `Pre-attached Takeoff Summary (${measurements.length} rows).` });
  }

  async function handleAttachLatestRender() {
    if (!matchingRender) {
      setStatusBanner({ kind: "error", text: "No photorealistic render generated for this project yet. Generate one in Visualise → Render first." });
      return;
    }
    const bytes = dataUrlToBytes(matchingRender.imageDataUrl);
    const sha = await sha256Hex(bytes);
    const res = addMeetingPackItem(s.job.id, projectName, {
      kind: "render",
      source: "render-studio",
      title: `Photorealistic Render (${matchingRender.width}×${matchingRender.height})`,
      fileName: `${projectName}-photoreal-render.png`,
      mimeType: matchingRender.mimeType || "image/png",
      bytes,
      sha256: sha,
      visibility: "everyone",
      talkingPoint: "Magazine-grade architectural render preserving exact building massing.",
      previewDataUrl: matchingRender.imageDataUrl.slice(0, 390_000),
    });
    if (!res.ok) setStatusBanner({ kind: "error", text: res.error });
    else setStatusBanner({ kind: "success", text: "Pre-attached latest photorealistic render." });
  }

  async function handleFileUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    let added = 0;
    for (const file of Array.from(files)) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const sha = await sha256Hex(bytes);
        const isImg = file.type.startsWith("image/");
        const isVid = file.type.startsWith("video/");
        const res = addMeetingPackItem(s.job.id, projectName, {
          kind: isVid ? "walkthrough" : isImg ? "render" : "document",
          source: "uploaded-file",
          title: file.name.replace(/\.[^.]+$/, ""),
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          bytes,
          sha256: sha,
          visibility: "everyone",
          talkingPoint: "",
        });
        if (!res.ok) {
          setStatusBanner({ kind: "error", text: res.error });
          return;
        }
        added += 1;
      } catch {
        setStatusBanner({ kind: "error", text: `Could not read ${file.name}.` });
        return;
      }
    }
    if (added > 0) {
      setStatusBanner({ kind: "success", text: `Pre-attached ${added} file${added === 1 ? "" : "s"} to the Meeting Folder.` });
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleAddExternalLink() {
    const cleanUrl = linkUrl.trim();
    if (!isAllowedLoopletVideoEndpoint(cleanUrl)) {
      setStatusBanner({ kind: "error", text: "Enter a valid https:// (or localhost http://) link." });
      return;
    }
    const res = addMeetingPackItem(s.job.id, projectName, {
      kind: "link",
      source: "external-link",
      title: linkTitle.trim() || cleanUrl,
      fileName: "external-link.url",
      mimeType: "text/uri-list",
      bytes: null,
      externalUrl: cleanUrl,
      visibility: "everyone",
      talkingPoint: "Open live reference link during the call.",
    });
    if (!res.ok) {
      setStatusBanner({ kind: "error", text: res.error });
    } else {
      setLinkTitle("");
      setLinkUrl("");
      setStatusBanner({ kind: "success", text: `Added link to Meeting Folder: ${res.item.title}` });
    }
  }

  async function handleCaptureCurrent3D() {
    setBusyLabel("Capturing current 3D view...");
    setStatusBanner(null);
    try {
      const cap = await captureCurrent3DStill();
      const res = addMeetingPackItem(s.job.id, projectName, {
        kind: "render",
        source: "live-3d-capture",
        title: `3D View Snapshot (${cap.width}×${cap.height})`,
        fileName: `${projectName}-3d-view-${Date.now().toString(36)}.png`,
        mimeType: "image/png",
        bytes: cap.bytes,
        sha256: cap.sha256,
        visibility: "everyone",
        talkingPoint: "Pre-captured 3D perspective for crisp walkthrough discussion.",
        previewDataUrl: cap.previewDataUrl || undefined,
      });
      if (!res.ok) setStatusBanner({ kind: "error", text: res.error });
      else setStatusBanner({ kind: "success", text: `Pre-rendered 3D still captured (${formatBytesCompact(cap.bytes.byteLength)}).` });
    } catch (err) {
      setStatusBanner({ kind: "error", text: err instanceof Error ? err.message : "3D capture failed." });
    } finally {
      setBusyLabel(null);
    }
  }

  async function handleBatchLightingPreRender() {
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusyLabel("Batch pre-rendering 4 lighting presets...");
    setStatusBanner(null);
    try {
      const batch = await captureLightingBatchStills(
        (done, total, label) => setBusyLabel(`${label} (${done}/${total})`),
        ctrl.signal,
      );
      let added = 0;
      for (const entry of batch) {
        const res = addMeetingPackItem(s.job.id, projectName, {
          kind: "render",
          source: "lighting-batch",
          title: entry.label,
          fileName: `${projectName}-${entry.preset}.png`,
          mimeType: "image/png",
          bytes: entry.capture.bytes,
          sha256: entry.capture.sha256,
          visibility: "everyone",
          talkingPoint: entry.talkingPoint,
          preset: entry.preset,
          previewDataUrl: entry.capture.previewDataUrl || undefined,
        });
        if (res.ok) added += 1;
      }
      setStatusBanner({
        kind: "success",
        text: `Pre-rendered ${added} lighting demonstration stills into the Meeting Folder.`,
      });
    } catch (err) {
      setStatusBanner({ kind: "error", text: err instanceof Error ? err.message : "Batch lighting pre-render failed." });
    } finally {
      abortRef.current = null;
      setBusyLabel(null);
    }
  }

  async function handleRecordWalkthrough(durationSec = 5) {
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusyLabel(`Recording ${durationSec}s 3D walkthrough clip...`);
    setStatusBanner(null);
    try {
      const clip = await record3DWalkthroughClip(
        durationSec,
        (elapsed, total) => setBusyLabel(`Recording 3D walkthrough (${elapsed.toFixed(1)}s / ${total}s)...`),
        ctrl.signal,
      );
      const res = addMeetingPackItem(s.job.id, projectName, {
        kind: "walkthrough",
        source: "walkthrough-recording",
        title: `Pre-Rendered 3D Walkthrough (${clip.durationSec}s)`,
        fileName: `${projectName}-walkthrough-${clip.durationSec}s.webm`,
        mimeType: clip.mimeType,
        bytes: clip.bytes,
        sha256: clip.sha256,
        durationSec: clip.durationSec,
        visibility: "everyone",
        talkingPoint: "Smooth pre-rendered 3D video demo — plays lag-free on any client device.",
      });
      if (!res.ok) setStatusBanner({ kind: "error", text: res.error });
      else setStatusBanner({ kind: "success", text: `Pre-rendered ${clip.durationSec}s WebM walkthrough (${formatBytesCompact(clip.bytes.byteLength)}).` });
    } catch (err) {
      setStatusBanner({ kind: "error", text: err instanceof Error ? err.message : "Walkthrough recording failed." });
    } finally {
      abortRef.current = null;
      setBusyLabel(null);
    }
  }

  function handleDownloadZip() {
    try {
      const { bytes, fileName, includedFiles } = buildMeetingPackZip(pack, getMeetingPackBinary);
      const blob = new Blob([bytes.slice().buffer], { type: "application/zip" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      setStatusBanner({
        kind: "success",
        text: `Downloaded ${fileName} (${includedFiles.length} files, ${formatBytesCompact(bytes.byteLength)}).`,
      });
    } catch (err) {
      setStatusBanner({ kind: "error", text: err instanceof Error ? err.message : "Could not export Meeting Pack ZIP." });
    }
  }

  async function handleCopyInvite() {
    const text = buildMeetingInviteMessage(pack);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2500);
      setStatusBanner({ kind: "success", text: "Copied ready-to-send meeting invite message to clipboard." });
    } catch {
      setStatusBanner({ kind: "info", text: "Clipboard unavailable — download the Meeting Pack ZIP for agenda.txt." });
    }
  }

  async function handleLaunchLoopletCall() {
    const payload = publishLoopletVideoHandoff(pack);
    const launchUrl = buildLoopletVideoLaunchUrl(pack);
    if (detectHost() === "tauri") {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("xray_open_looplet_url", { url: launchUrl });
        setStatusBanner({
          kind: "success",
          text: `Opened Looplet Video Studio in your browser (${pack.mode === "schedule" ? "Schedule" : "Start now"}) with ${payload.video_call_items.length} pre-attached items.`,
        });
        return;
      } catch {
        /* fallback to window.open */
      }
    }
    window.open(launchUrl, "_blank", "noopener,noreferrer");
    setStatusBanner({
      kind: "success",
      text: `Opened Looplet Video Studio (${pack.mode === "schedule" ? "Schedule" : "Start now"}) with ${payload.video_call_items.length} pre-attached items handed off.`,
    });
  }

  function handleJumpToLive3D() {
    useStudio.getState().setPane("model");
    onClose();
  }

  const content = (
    <div
      className="xray-vc-backdrop"
      role="presentation"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div
        className="xray-vc-modal"
        role="dialog"
        aria-modal="true"
        aria-label="X-Ray Video Call & Meeting Pack Studio"
        data-testid="xray-video-call-modal"
      >
        <div className="xray-vc-header">
          <div className="xray-vc-title-wrap">
            <span className="xray-vc-icon-box" aria-hidden="true">
              <Video size={19} />
            </span>
            <div style={{ minWidth: 0 }}>
              <h2>Video Call &amp; Meeting Pack</h2>
              <p className="xray-vc-subtitle">
                {projectName} · Pre-attach drawings, quotes &amp; pre-rendered 3D demos before launching Looplet Video Studio
              </p>
            </div>
          </div>
          <button type="button" className="xray-vc-close" aria-label="Close Video Call Studio" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="xray-vc-tabs" role="tablist" aria-label="Video Call Studio sections">
          <button
            type="button"
            role="tab"
            className="xray-vc-tab"
            aria-selected={tab === "pack"}
            data-testid="xray-vc-tab-pack"
            onClick={() => setTab("pack")}
          >
            <FolderPlus size={15} />
            <span>Pre-Attach &amp; Pre-Render</span>
            <span className="xray-vc-tab-count">{orderedItems.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            className="xray-vc-tab"
            aria-selected={tab === "setup"}
            data-testid="xray-vc-tab-setup"
            onClick={() => setTab("setup")}
          >
            <Calendar size={15} />
            <span>Setup &amp; Invite</span>
            {parsedInvitees.valid.length > 0 && (
              <span className="xray-vc-tab-count">{parsedInvitees.valid.length}</span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            className="xray-vc-tab"
            aria-selected={tab === "rehearse"}
            data-testid="xray-vc-tab-rehearse"
            onClick={() => setTab("rehearse")}
          >
            <Play size={15} />
            <span>Rehearse &amp; Launch</span>
          </button>
        </div>

        <div className="xray-vc-body">
          {busyLabel && (
            <div className="xray-vc-banner info" role="status">
              <span>{busyLabel}</span>
              <button
                type="button"
                className="xray-vc-btn danger"
                onClick={() => abortRef.current?.abort()}
              >
                Cancel
              </button>
            </div>
          )}

          {statusBanner && (
            <div className={`xray-vc-banner ${statusBanner.kind}`} role="status" data-testid="xray-vc-status">
              <span>{statusBanner.text}</span>
              <button
                type="button"
                className="xray-vc-icon-btn"
                aria-label="Dismiss notice"
                onClick={() => setStatusBanner(null)}
              >
                <X size={14} />
              </button>
            </div>
          )}

          {tab === "pack" && (
            <>
              <div className="xray-vc-grid">
                <section className="xray-vc-card" aria-label="Pre-attach project documents">
                  <h3>
                    <FileText size={15} /> Pre-Attach Project Documents
                  </h3>
                  <div className="xray-vc-row">
                    <button
                      type="button"
                      className="xray-vc-btn"
                      data-testid="xray-vc-attach-plan"
                      disabled={!activePlan || Boolean(busyLabel)}
                      onClick={() => void handleAttachActivePlan()}
                    >
                      <FileText size={14} /> {activePlan ? `Source Plan (${activePlan.name.slice(0, 22)})` : "No Source Plan"}
                    </button>
                    <button
                      type="button"
                      className="xray-vc-btn"
                      data-testid="xray-vc-attach-takeoff"
                      disabled={Boolean(busyLabel)}
                      onClick={() => void handleAttachTakeoffCsv()}
                    >
                      <FileText size={14} /> Takeoff Summary CSV
                    </button>
                    <button
                      type="button"
                      className="xray-vc-btn"
                      data-testid="xray-vc-attach-design"
                      disabled={Boolean(busyLabel)}
                      onClick={() => void handleAttachAuthoredDesign()}
                    >
                      <FolderPlus size={14} /> 3D Design Snapshot
                    </button>
                    <button
                      type="button"
                      className="xray-vc-btn"
                      data-testid="xray-vc-attach-render"
                      disabled={!matchingRender || Boolean(busyLabel)}
                      onClick={() => void handleAttachLatestRender()}
                    >
                      <ImageIcon size={14} /> {matchingRender ? "Latest Photoreal Render" : "No Photoreal Render Yet"}
                    </button>
                    <button
                      type="button"
                      className="xray-vc-btn"
                      disabled={Boolean(busyLabel)}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload size={14} /> Upload PDF / Image / Video
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.mp4,.webm,.csv,.xlsx,.json"
                      style={{ display: "none" }}
                      onChange={(ev) => void handleFileUpload(ev.target.files)}
                    />
                  </div>

                  <div className="xray-vc-row" style={{ marginTop: 4 }}>
                    <input
                      type="text"
                      className="xray-vc-input"
                      style={{ flex: "1 1 130px" }}
                      placeholder="Link title (e.g. Council portal)"
                      value={linkTitle}
                      onChange={(ev) => setLinkTitle(ev.target.value)}
                    />
                    <input
                      type="url"
                      className="xray-vc-input"
                      style={{ flex: "1.4 1 180px" }}
                      placeholder="https://..."
                      value={linkUrl}
                      onChange={(ev) => setLinkUrl(ev.target.value)}
                    />
                    <button type="button" className="xray-vc-btn" onClick={handleAddExternalLink}>
                      <Link2 size={14} /> Add Link
                    </button>
                  </div>
                </section>

                <section className="xray-vc-card" aria-label="Pre-render 3D demonstrations">
                  <h3>
                    <Sparkles size={15} /> Pre-Render 3D Demonstrations
                  </h3>
                  <p className="xray-vc-footer-note" style={{ margin: 0 }}>
                    Capture crisp 3D views and smooth WebM walkthrough clips before the meeting so clients see instant playback on any phone or laptop.
                  </p>
                  <div className="xray-vc-row">
                    <button
                      type="button"
                      className="xray-vc-btn primary"
                      data-testid="xray-vc-capture-3d"
                      disabled={Boolean(busyLabel)}
                      onClick={() => void handleCaptureCurrent3D()}
                    >
                      <Camera size={14} /> Capture Current 3D View
                    </button>
                    <button
                      type="button"
                      className="xray-vc-btn"
                      data-testid="xray-vc-batch-lighting"
                      disabled={Boolean(busyLabel)}
                      onClick={() => void handleBatchLightingPreRender()}
                    >
                      <Sparkles size={14} /> Batch 4 Lighting Views
                    </button>
                    <button
                      type="button"
                      className="xray-vc-btn"
                      data-testid="xray-vc-record-walkthrough"
                      disabled={Boolean(busyLabel)}
                      onClick={() => void handleRecordWalkthrough(5)}
                    >
                      <Film size={14} /> Record 5s 3D Walkthrough
                    </button>
                  </div>
                  <div className="xray-vc-row">
                    <button type="button" className="xray-vc-btn" onClick={handleJumpToLive3D}>
                      Open Visualise 3D to Frame Shot
                    </button>
                  </div>
                </section>
              </div>

              <section className="xray-vc-card" aria-label="Meeting Folder cue list">
                <div className="xray-vc-row" style={{ justifyContent: "space-between" }}>
                  <h3>
                    <FolderPlus size={15} /> Meeting Folder Cue List ({orderedItems.length})
                  </h3>
                  {orderedItems.length > 0 && (
                    <button
                      type="button"
                      className="xray-vc-btn danger"
                      onClick={() => clearMeetingPackItems(s.job.id, projectName)}
                    >
                      <Trash2 size={13} /> Clear All
                    </button>
                  )}
                </div>

                {orderedItems.length === 0 ? (
                  <p className="xray-vc-footer-note" style={{ margin: 0 }}>
                    No documents or pre-rendered demonstrations attached yet. Use the buttons above to pre-load plans, takeoff sheets, 3D stills, or walkthrough clips in presentation order.
                  </p>
                ) : (
                  <div className="xray-vc-cue-list">
                    {orderedItems.map((item, idx) => {
                      const objUrl = item.mimeType.startsWith("image/")
                        ? item.previewDataUrl || getMeetingPackObjectUrl(item.id)
                        : null;
                      return (
                        <div key={item.id} className="xray-vc-cue-item" data-testid="xray-vc-cue-item">
                          <div className="xray-vc-thumb">
                            {objUrl ? (
                              <img src={objUrl} alt={item.title} />
                            ) : item.kind === "walkthrough" ? (
                              <Film size={20} />
                            ) : item.kind === "link" ? (
                              <Link2 size={20} />
                            ) : (
                              <FileText size={20} />
                            )}
                          </div>
                          <div className="xray-vc-cue-meta">
                            <div className="xray-vc-cue-title-row">
                              <span className="xray-vc-cue-index">#{idx + 1}</span>
                              <input
                                type="text"
                                className="xray-vc-input"
                                style={{ flex: "1 1 200px", padding: "5px 8px", fontWeight: 600 }}
                                value={item.title}
                                aria-label={`Title for cue ${idx + 1}`}
                                onChange={(ev) =>
                                  updateMeetingPackItem(s.job.id, projectName, item.id, { title: ev.target.value })
                                }
                              />
                              <button
                                type="button"
                                className={`xray-vc-pill ${item.visibility === "everyone" ? "everyone" : "host"}`}
                                style={{ border: "none", cursor: "pointer" }}
                                title="Toggle who can see this item in Looplet's Meeting Folder"
                                onClick={() =>
                                  updateMeetingPackItem(s.job.id, projectName, item.id, {
                                    visibility: item.visibility === "everyone" ? "host" : "everyone",
                                  })
                                }
                              >
                                {item.visibility === "everyone" ? <Eye size={12} /> : <EyeOff size={12} />}
                                {item.visibility === "everyone" ? "Everyone" : "Host only"}
                              </button>
                            </div>
                            <span className="xray-vc-cue-sub">
                              {item.fileName} · {item.kind}
                              {item.sizeBytes > 0 ? ` · ${formatBytesCompact(item.sizeBytes)}` : ""}
                              {item.durationSec ? ` · ${item.durationSec}s` : ""}
                              {!item.hasBinaryPayload && item.kind !== "link" ? " · Metadata only (re-attach after reload)" : ""}
                            </span>
                            <input
                              type="text"
                              className="xray-vc-input"
                              style={{ padding: "5px 8px", fontSize: 12 }}
                              placeholder="Presenter talking point / cue note..."
                              value={item.talkingPoint}
                              onChange={(ev) =>
                                updateMeetingPackItem(s.job.id, projectName, item.id, { talkingPoint: ev.target.value })
                              }
                            />
                          </div>
                          <div className="xray-vc-cue-actions">
                            <button
                              type="button"
                              className="xray-vc-icon-btn"
                              aria-label="Move cue up"
                              disabled={idx === 0}
                              onClick={() => moveMeetingPackItem(s.job.id, projectName, item.id, "up")}
                            >
                              <ArrowUp size={14} />
                            </button>
                            <button
                              type="button"
                              className="xray-vc-icon-btn"
                              aria-label="Move cue down"
                              disabled={idx === orderedItems.length - 1}
                              onClick={() => moveMeetingPackItem(s.job.id, projectName, item.id, "down")}
                            >
                              <ArrowDown size={14} />
                            </button>
                            <button
                              type="button"
                              className="xray-vc-icon-btn"
                              aria-label="Remove cue"
                              onClick={() => removeMeetingPackItem(s.job.id, projectName, item.id)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}

          {tab === "setup" && (
            <div className="xray-vc-grid">
              <section className="xray-vc-card" aria-label="Meeting schedule and details">
                <h3>
                  <Calendar size={15} /> Meeting Details
                </h3>
                <div className="xray-vc-segmented" role="group" aria-label="Call timing mode">
                  <button
                    type="button"
                    aria-pressed={pack.mode === "start-now"}
                    onClick={() => patchMeta({ mode: "start-now" })}
                  >
                    Start now
                  </button>
                  <button
                    type="button"
                    aria-pressed={pack.mode === "schedule"}
                    onClick={() => patchMeta({ mode: "schedule" })}
                  >
                    Schedule &amp; invite
                  </button>
                </div>

                <div className="xray-vc-field">
                  <label htmlFor="xray-vc-title">Meeting title</label>
                  <input
                    id="xray-vc-title"
                    type="text"
                    className="xray-vc-input"
                    value={pack.title}
                    onChange={(ev) => patchMeta({ title: ev.target.value })}
                  />
                </div>

                <div className="xray-vc-row">
                  {pack.mode === "schedule" && (
                    <div className="xray-vc-field" style={{ flex: "1.4 1 180px" }}>
                      <label htmlFor="xray-vc-when">Date &amp; time</label>
                      <input
                        id="xray-vc-when"
                        type="datetime-local"
                        className="xray-vc-input"
                        value={pack.scheduledAt}
                        onChange={(ev) => patchMeta({ scheduledAt: ev.target.value })}
                      />
                    </div>
                  )}
                  <div className="xray-vc-field" style={{ flex: "1 1 120px" }}>
                    <label htmlFor="xray-vc-duration">Length</label>
                    <select
                      id="xray-vc-duration"
                      className="xray-vc-select"
                      value={pack.durationMinutes}
                      onChange={(ev) =>
                        patchMeta({ durationMinutes: Number(ev.target.value) as MeetingDurationMinutes })
                      }
                    >
                      <option value={15}>15 minutes</option>
                      <option value={30}>30 minutes</option>
                      <option value={45}>45 minutes</option>
                      <option value={60}>60 minutes</option>
                    </select>
                  </div>
                </div>

                <div className="xray-vc-field">
                  <label htmlFor="xray-vc-endpoint">Looplet Video Studio endpoint</label>
                  <select
                    id="xray-vc-endpoint"
                    className="xray-vc-select"
                    value={
                      DEFAULT_LOOPLT_VIDEO_ORIGINS.some((o) => o.url === pack.loopletEndpoint)
                        ? pack.loopletEndpoint
                        : "custom"
                    }
                    onChange={(ev) => {
                      if (ev.target.value !== "custom") patchMeta({ loopletEndpoint: ev.target.value });
                    }}
                  >
                    {DEFAULT_LOOPLT_VIDEO_ORIGINS.map((opt) => (
                      <option key={opt.id} value={opt.url}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="xray-vc-field">
                  <label htmlFor="xray-vc-bring">What to bring (shown on meeting page)</label>
                  <input
                    id="xray-vc-bring"
                    type="text"
                    className="xray-vc-input"
                    value={pack.whatToBring}
                    onChange={(ev) => patchMeta({ whatToBring: ev.target.value })}
                  />
                </div>
              </section>

              <section className="xray-vc-card" aria-label="Invitees, topics and room rules">
                <h3>
                  <Video size={15} /> People, Topics &amp; Call Rules
                </h3>
                <div className="xray-vc-field">
                  <label htmlFor="xray-vc-invitees">
                    Invitees (paste emails separated by commas or new lines)
                  </label>
                  <textarea
                    id="xray-vc-invitees"
                    className="xray-vc-textarea"
                    placeholder="client@example.com, engineer@firm.com.au"
                    value={pack.inviteesRaw}
                    onChange={(ev) => patchMeta({ inviteesRaw: ev.target.value })}
                  />
                  {(parsedInvitees.valid.length > 0 || parsedInvitees.invalid.length > 0) && (
                    <div className="xray-vc-pills">
                      {parsedInvitees.valid.map((email) => (
                        <span key={email} className="xray-vc-pill">
                          {email}
                        </span>
                      ))}
                      {parsedInvitees.invalid.map((bad) => (
                        <span key={bad} className="xray-vc-pill invalid">
                          Invalid: {bad}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="xray-vc-field">
                  <label>Topics ({pack.topics.length})</label>
                  <div className="xray-vc-pills">
                    {pack.topics.map((topic, idx) => (
                      <span key={`${topic}-${idx}`} className="xray-vc-pill">
                        {idx + 1}. {topic}
                        <button
                          type="button"
                          aria-label={`Remove topic ${topic}`}
                          style={{ border: "none", background: "none", cursor: "pointer", padding: 0, color: "inherit" }}
                          onClick={() =>
                            patchMeta({ topics: pack.topics.filter((_, i) => i !== idx) })
                          }
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="xray-vc-row">
                    <input
                      type="text"
                      className="xray-vc-input"
                      style={{ flex: 1 }}
                      placeholder="Add agenda topic..."
                      value={newTopic}
                      onChange={(ev) => setNewTopic(ev.target.value)}
                      onKeyDown={(ev) => {
                        if (ev.key === "Enter" && newTopic.trim()) {
                          ev.preventDefault();
                          patchMeta({ topics: [...pack.topics, newTopic.trim()].slice(0, 12) });
                          setNewTopic("");
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="xray-vc-btn"
                      onClick={() => {
                        if (!newTopic.trim()) return;
                        patchMeta({ topics: [...pack.topics, newTopic.trim()].slice(0, 12) });
                        setNewTopic("");
                      }}
                    >
                      <Plus size={14} /> Add
                    </button>
                  </div>
                </div>

                <div className="xray-vc-toggle-grid">
                  <label className="xray-vc-check">
                    <input
                      type="checkbox"
                      checked={pack.rules.waitForHost}
                      onChange={(ev) => patchMeta({ rules: { waitForHost: ev.target.checked } })}
                    />
                    Guests wait for host
                  </label>
                  <label className="xray-vc-check">
                    <input
                      type="checkbox"
                      checked={pack.rules.mutedOnEntry}
                      onChange={(ev) => patchMeta({ rules: { mutedOnEntry: ev.target.checked } })}
                    />
                    Mute guests on entry
                  </label>
                  <label className="xray-vc-check">
                    <input
                      type="checkbox"
                      checked={pack.rules.museEnabled}
                      onChange={(ev) => patchMeta({ rules: { museEnabled: ev.target.checked } })}
                    />
                    Include Muse AI assistant
                  </label>
                  <label className="xray-vc-check">
                    <input
                      type="checkbox"
                      checked={pack.rules.recordMeeting}
                      onChange={(ev) => patchMeta({ rules: { recordMeeting: ev.target.checked } })}
                    />
                    Record &amp; transcribe call
                  </label>
                </div>

                <div className="xray-vc-row">
                  <button type="button" className="xray-vc-btn" onClick={() => void handleCopyInvite()}>
                    {copiedInvite ? <Check size={14} /> : <Copy size={14} />}
                    {copiedInvite ? "Invite Copied" : "Copy Invite Message"}
                  </button>
                </div>
              </section>
            </div>
          )}

          {tab === "rehearse" && (
            <div className="xray-vc-stage" data-testid="xray-vc-rehearse-stage">
              <div className="xray-vc-stage-footer">
                <div>
                  <strong>{pack.title}</strong>
                  <div style={{ fontSize: 12, color: "#94a3b8" }}>
                    {orderedItems.length > 0
                      ? `Cue ${cueIndex + 1} of ${orderedItems.length} · ${activeCue?.visibility === "everyone" ? "Visible to client" : "Host only"}`
                      : "No cues pre-attached yet — add documents or pre-render 3D views first"}
                  </div>
                </div>
                <div className="xray-vc-row">
                  <button type="button" className="xray-vc-btn" onClick={handleJumpToLive3D}>
                    Jump to Live 3D
                  </button>
                </div>
              </div>

              <div className="xray-vc-stage-media">
                {!activeCue ? (
                  <div className="xray-vc-stage-doc">
                    <Video size={32} />
                    <span>Pre-attach a plan, quote, 3D still, or walkthrough clip on the first tab to rehearse your deck.</span>
                  </div>
                ) : activeCue.mimeType.startsWith("image/") &&
                  (activeCue.previewDataUrl || getMeetingPackObjectUrl(activeCue.id)) ? (
                  <img
                    src={getMeetingPackObjectUrl(activeCue.id) || activeCue.previewDataUrl}
                    alt={activeCue.title}
                  />
                ) : activeCue.mimeType.startsWith("video/") && getMeetingPackObjectUrl(activeCue.id) ? (
                  <video src={getMeetingPackObjectUrl(activeCue.id) ?? undefined} controls playsInline />
                ) : (
                  <div className="xray-vc-stage-doc">
                    {activeCue.kind === "link" ? <Link2 size={32} /> : <FileText size={32} />}
                    <strong style={{ color: "#ffffff" }}>{activeCue.title}</strong>
                    <span>
                      {activeCue.fileName}
                      {activeCue.sizeBytes > 0 ? ` (${formatBytesCompact(activeCue.sizeBytes)})` : ""}
                    </span>
                    {activeCue.externalUrl && (
                      <a
                        href={activeCue.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: "#60a5fa", fontSize: 12.5 }}
                      >
                        {activeCue.externalUrl}
                      </a>
                    )}
                  </div>
                )}
              </div>

              {activeCue && (
                <div className="xray-vc-stage-footer">
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{activeCue.title}</div>
                    <div style={{ fontSize: 12, color: "#cbd5e1" }}>
                      {activeCue.talkingPoint || "No presenter note for this cue."}
                    </div>
                  </div>
                  <div className="xray-vc-row">
                    <button
                      type="button"
                      className="xray-vc-btn"
                      disabled={cueIndex <= 0}
                      onClick={() => setCueIndex((i) => Math.max(0, i - 1))}
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      className="xray-vc-btn"
                      disabled={cueIndex >= orderedItems.length - 1}
                      onClick={() => setCueIndex((i) => Math.min(orderedItems.length - 1, i + 1))}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="xray-vc-footer">
          <span className="xray-vc-footer-note">
            {orderedItems.length} item{orderedItems.length === 1 ? "" : "s"} ready ·{" "}
            {orderedItems.filter((i) => i.visibility === "everyone").length} client-visible · Looplet handoff contract{" "}
            <code>video_call_items</code>
          </span>
          <div className="xray-vc-row">
            <button
              type="button"
              className="xray-vc-btn"
              data-testid="xray-vc-download-zip"
              onClick={handleDownloadZip}
            >
              <Download size={14} /> Download Meeting Pack (.zip)
            </button>
            <button
              type="button"
              className="xray-vc-btn primary"
              data-testid="xray-vc-launch-looplet"
              onClick={handleLaunchLoopletCall}
            >
              <ExternalLink size={14} />{" "}
              {pack.mode === "schedule" ? "Schedule Call in Looplet" : "Start Video Call in Looplet"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(content, document.body) : content;
}
