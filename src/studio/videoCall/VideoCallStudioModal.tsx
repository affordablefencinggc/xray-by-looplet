import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Calendar,
  Camera,
  Check,
  ChevronRight,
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
  LogOut,
  Play,
  Plus,
  SlidersHorizontal,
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
import highriseShowcaseUrl from "./showcase/highrise-scope.jpg?inline";
import cutawayShowcaseUrl from "./showcase/cutaway-3d.jpg?inline";
import egressShowcaseUrl from "./showcase/cad-egress.png?inline";
import "./videoCall.css";

type TabId = "setup" | "pack" | "rehearse";

const XRAY_SHOWCASE_SLIDES = [
  {
    id: "highrise",
    src: highriseShowcaseUrl,
    badge: "High-rise 3D",
    caption: "High-rise structural 3D · Scope inspection",
  },
  {
    id: "cutaway",
    src: cutawayShowcaseUrl,
    badge: "3D Cutaway",
    caption: "Live 3D cutaway · Magic Pencil walkthrough",
  },
  {
    id: "egress",
    src: egressShowcaseUrl,
    badge: "2D CAD · NCC",
    caption: "2D floor plan · NCC Egress & compliance",
  },
] as const;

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
  const [railOpen, setRailOpen] = useState(false);
  const [showcaseIdx, setShowcaseIdx] = useState(0);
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

  useEffect(() => {
    const id = window.setInterval(() => {
      setShowcaseIdx((i) => (i + 1) % XRAY_SHOWCASE_SLIDES.length);
    }, 6500);
    return () => window.clearInterval(id);
  }, []);

  function openRail(targetTab: TabId) {
    setTab(targetTab);
    setRailOpen(true);
  }

  function handleJumpToLive3D() {
    useStudio.getState().setPane("model");
    onClose();
  }

  const activeShowcase = XRAY_SHOWCASE_SLIDES[showcaseIdx] ?? XRAY_SHOWCASE_SLIDES[0];
  const latestImageItem = useMemo(
    () => orderedItems.find((item) => item.mimeType.startsWith("image/") && (item.previewDataUrl || getMeetingPackObjectUrl(item.id))),
    [orderedItems],
  );
  const stagePreviewSrc =
    (latestImageItem ? getMeetingPackObjectUrl(latestImageItem.id) || latestImageItem.previewDataUrl : null) ||
    activeShowcase.src;
  const stagePreviewBadge = latestImageItem ? latestImageItem.title : activeShowcase.badge;

  const setupSummary = `${pack.durationMinutes} min · ${pack.mode === "schedule" ? "Scheduled" : "Start now"} · ${parsedInvitees.valid.length} invitee${parsedInvitees.valid.length === 1 ? "" : "s"} · ${pack.rules.museEnabled ? "Muse notes on" : "Muse off"}`;

  const content = (
    <div
      className="xray-vc-shell"
      role="dialog"
      aria-modal="true"
      aria-label="X-Ray Video Call & Meeting Pack Studio"
      data-testid="xray-video-call-modal"
    >
      {/* Brushed silver Looplet Studio top bar */}
      <header className="xray-vc-silver-bar">
        <div className="xray-vc-window-dots">
          <button
            type="button"
            className="xray-vc-dot-btn"
            aria-label="Close Video Call Studio"
            title="Close (nothing starts)"
            onClick={onClose}
          >
            <span className="xray-vc-dot is-close" aria-hidden="true">×</span>
          </button>
          <span className="xray-vc-dot is-min" aria-hidden="true">–</span>
          <span className="xray-vc-dot is-full" aria-hidden="true">+</span>
        </div>

        <div className="xray-vc-brand-center">
          <span className="xray-vc-brand-orb" aria-hidden="true">
            <Video size={14} />
          </span>
          <strong>Looplet Video Studio</strong>
          <span className="xray-vc-brand-pill">X-Ray</span>
        </div>

        <div className="xray-vc-silver-right">
          <button
            type="button"
            className="xray-vc-share-pill"
            onClick={() => void handleCopyInvite()}
            title="Copy ready-to-send meeting invite"
          >
            {copiedInvite ? <Check size={13} /> : <Link2 size={13} />}
            <span>{copiedInvite ? "Invite copied" : `${orderedItems.length} item${orderedItems.length === 1 ? "" : "s"} ready`}</span>
          </button>
        </div>
      </header>

      <div className={`xray-vc-workspace${railOpen ? " has-rail" : ""}`}>
        {/* Main Looplet Ready-Card stage with floating X-Ray architectural showcase cards */}
        <div className="xray-vc-stage-scroll">
          <div className="xray-vc-stage-inner">
            {/* Floating architectural showcase polaroids (matching Looplet CRM canvas around the card) */}
            <div className="xray-vc-showcase-field" aria-hidden="true">
              <figure className="xray-vc-float-card is-left-top">
                <img src={XRAY_SHOWCASE_SLIDES[0].src} alt="" />
                <figcaption>High-rise 3D · Scope</figcaption>
              </figure>
              <figure className="xray-vc-float-card is-left-bottom">
                <img src={XRAY_SHOWCASE_SLIDES[1].src} alt="" />
                <figcaption>Live 3D cutaway · Magic Pencil</figcaption>
              </figure>
              <figure className="xray-vc-float-card is-right-top">
                <img src={XRAY_SHOWCASE_SLIDES[2].src} alt="" />
                <figcaption>2D CAD · NCC Egress</figcaption>
              </figure>
            </div>

            {/* Brushed-aluminum bezel ReadyCard matching Looplet CRM ReadyCard.tsx */}
            <div className="xray-vc-bezel">
              <div className="xray-vc-ready-card">
                {/* Left dark architectural preview stage */}
                <div className="xray-vc-ready-left">
                  <img
                    src={stagePreviewSrc}
                    alt={stagePreviewBadge}
                    className="xray-vc-ready-photo"
                  />
                  <div className="xray-vc-ready-scrim" />
                  <span className="xray-vc-stage-badge">
                    <Sparkles size={12} aria-hidden="true" />
                    <span>{stagePreviewBadge}</span>
                  </span>

                  <div className="xray-vc-ready-stage-controls">
                    <button
                      type="button"
                      className="xray-vc-stage-pill"
                      disabled={Boolean(busyLabel)}
                      onClick={() => void handleCaptureCurrent3D()}
                      title="Capture current live 3D view into Meeting Pack"
                    >
                      <Camera size={15} />
                      <span>Capture 3D</span>
                    </button>
                    <button
                      type="button"
                      className="xray-vc-stage-pill"
                      onClick={() => openRail("pack")}
                      title="Pre-attach drawings, quotes & 3D demos"
                    >
                      <FolderPlus size={15} />
                      <span>Meeting folder ({orderedItems.length})</span>
                    </button>
                  </div>

                  {!latestImageItem && (
                    <div className="xray-vc-slide-dots" role="group" aria-label="Preview showcase slides">
                      {XRAY_SHOWCASE_SLIDES.map((s, idx) => (
                        <button
                          key={s.id}
                          type="button"
                          className={idx === showcaseIdx ? "is-active" : undefined}
                          aria-label={`Preview ${s.badge}`}
                          onClick={() => setShowcaseIdx(idx)}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* Right crisp white Looplet Ready column */}
                <div className="xray-vc-ready-right">
                  <button
                    type="button"
                    className="xray-vc-exit-btn"
                    onClick={onClose}
                  >
                    <LogOut size={16} aria-hidden="true" />
                    <span>Exit</span>
                  </button>

                  <h1 className="xray-vc-ready-heading">Ready when you are</h1>
                  <div className="xray-vc-ready-about">
                    <p className="is-strong">Private preview. Your meeting hasn’t started.</p>
                    <p>{projectName}</p>
                  </div>

                  <label className="xray-vc-ready-field">
                    <span>Meeting title</span>
                    <input
                      type="text"
                      value={pack.title}
                      maxLength={160}
                      placeholder="So everyone knows what this walkthrough covers"
                      onChange={(e) => updateMeetingPackMeta(s.job.id, projectName, { title: e.target.value })}
                    />
                  </label>

                  {busyLabel && (
                    <div className="xray-vc-banner info" role="status" style={{ marginTop: 10 }}>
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
                    <div className={`xray-vc-banner ${statusBanner.kind}`} role="status" data-testid="xray-vc-status" style={{ marginTop: 10 }}>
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

                  <button
                    type="button"
                    className="xray-vc-blue-cta"
                    data-testid="xray-vc-launch-looplet"
                    onClick={() => void handleLaunchLoopletCall()}
                  >
                    <span>{pack.mode === "schedule" ? "Schedule Call in Looplet" : "Start Video Call in Looplet"}</span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </button>

                  {/* Looplet ReadyRow action list */}
                  <div className="xray-vc-ready-rows">
                    <button
                      type="button"
                      className="xray-vc-ready-row"
                      data-testid="xray-vc-open-pack-rail"
                      aria-expanded={railOpen && tab === "pack"}
                      onClick={() => openRail("pack")}
                    >
                      <FolderPlus size={20} className="xray-vc-row-icon" aria-hidden="true" />
                      <span className="xray-vc-row-text">
                        <strong>Pre-Attach &amp; Pre-Render</strong>
                        <small>{orderedItems.length} item{orderedItems.length === 1 ? "" : "s"} ready · Plans, takeoffs, 3D stills &amp; 5s walkthrough</small>
                      </span>
                      <ChevronRight size={18} className="xray-vc-row-arrow" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      className="xray-vc-ready-row"
                      data-testid="xray-vc-open-setup-rail"
                      aria-expanded={railOpen && tab === "setup"}
                      onClick={() => openRail("setup")}
                    >
                      <SlidersHorizontal size={20} className="xray-vc-row-icon" aria-hidden="true" />
                      <span className="xray-vc-row-text">
                        <strong>Meeting setup &amp; invites</strong>
                        <small>{setupSummary}</small>
                      </span>
                      <ChevronRight size={18} className="xray-vc-row-arrow" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      className="xray-vc-ready-row"
                      data-testid="xray-vc-open-rehearse-rail"
                      aria-expanded={railOpen && tab === "rehearse"}
                      onClick={() => openRail("rehearse")}
                    >
                      <Play size={20} className="xray-vc-row-icon" aria-hidden="true" />
                      <span className="xray-vc-row-text">
                        <strong>Rehearse cue deck</strong>
                        <small>Preview slides, 3D clips &amp; presenter talking points</small>
                      </span>
                      <ChevronRight size={18} className="xray-vc-row-arrow" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      className="xray-vc-ready-row"
                      data-testid="xray-vc-download-zip"
                      onClick={handleDownloadZip}
                    >
                      <Download size={20} className="xray-vc-row-icon" aria-hidden="true" />
                      <span className="xray-vc-row-text">
                        <strong>Download Meeting Pack (.zip)</strong>
                        <small>Portable pack for Looplet Video Studio · Host items stay private</small>
                      </span>
                      <ChevronRight size={18} className="xray-vc-row-arrow" aria-hidden="true" />
                    </button>
                  </div>

                  <p className="xray-vc-tagline">
                    <span>Anywhere. Anytime. Any device.</span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Slide-out right-hand Meeting Setup & Pack Rail (matching Looplet CallStartScreen vs-rail) */}
        {railOpen && (
          <aside className="xray-vc-rail" aria-label="Meeting setup and pack rail" data-testid="xray-vc-rail">
            <div className="xray-vc-rail-head">
              <div>
                <strong>Meeting Setup &amp; Pack</strong>
                <small>{orderedItems.length} item{orderedItems.length === 1 ? "" : "s"} · {orderedItems.filter((i) => i.visibility === "everyone").length} client-visible</small>
              </div>
              <button
                type="button"
                className="xray-vc-close"
                aria-label="Close setup rail"
                onClick={() => setRailOpen(false)}
              >
                <X size={16} />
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
                <FolderPlus size={14} />
                <span>Pack</span>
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
                <Calendar size={14} />
                <span>Setup</span>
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
                <Play size={14} />
                <span>Rehearse</span>
              </button>
            </div>

            <div className="xray-vc-body">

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

            <div className="xray-vc-rail-foot">
              <button
                type="button"
                className="xray-vc-blue-cta"
                onClick={() => void handleLaunchLoopletCall()}
              >
                <ExternalLink size={15} aria-hidden="true" />
                <span>{pack.mode === "schedule" ? "Schedule Call in Looplet" : "Start Video Call in Looplet"}</span>
              </button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(content, document.body) : content;
}
