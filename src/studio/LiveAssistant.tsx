import { safeErrorText } from "../lib/credentialShapes";
import { isUploadDisabled } from "./demo/engineerDemoMode";
import { useDiagramPreferences } from './assistant/diagramPreferences';
import { setDeveloperMode, useDeveloperMode } from './assistant/developerPreferences';
import { MonkeyPanel } from './assistant/MonkeyPanel';
import { useMonkeyRecorder, startMonkey, finishMonkey, updateMonkey } from './assistant/monkeyRecorder';
import { monkeyReviewPrompt } from './assistant/monkeyWorkflow';
import { suggestSlashCommands } from './assistant/slashCommands';
import { ChatHistoryPanel } from './assistant/ChatHistoryPanel';
import { nccReferencePrompt, type NccMatch } from './assistant/nccReferences';
import { nccDocumentLabel } from './assistant/nccResultReferences';
import { NccLibrary } from "./assistant/NccLibraryPanel";
import { ExecutionSettings } from './assistant/ExecutionSettings';
import { ASSISTANT_SETTINGS_SECTIONS, SectionJump } from "./SectionJump";
import { AssistantFiles } from './assistant/AssistantFiles';
import { ASSISTANT_FILE_ACCEPT, MAX_ASSISTANT_FILES, attachmentImagePreview, storeAssistantFile, validateAssistantFile, type AssistantFile } from './assistant/attachmentFiles';
import { assertAssistantBatchStorable } from './assistant/assistantImportCleanup';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { latestRejectableChange } from "./assistant/rejectChange";
import { loadArchitectSyncPreferred } from "./architect/architectIdb";
import { createPortal } from "react-dom";
import {
  ArrowUp,
  ArrowLeft,
  ArrowUpRight,
  Bot,
  ChevronUp,
  FileSearch,
  Minus,
  PlayCircle,
  RefreshCw,
  X,
  Plus,
  ImagePlus,
  Sparkles,
  CircleHelp,
  MessageSquarePlus,
  Settings2,
  Grip,
  Maximize2,
  Images,
  Mic,
  FolderOpen,
  BookOpen,
  PanelRight,
  PanelRightClose,
  MousePointer2,
} from "lucide-react";
import { AssistantPointerOverlay } from "./assistant/AssistantPointerOverlay";
import { useAssistantPointer } from "./assistant/assistantPointer";
import { useStudio } from "./store";
import { isProjectAiOff, subscribeAiPrivacy } from "./aiPrivacy";
import { ChatGptConnect, CHATGPT_CONNECTION_CHANGED } from "./assistant/ChatGptConnect";
import { ClaudeConnect, CLAUDE_CONNECTION_CHANGED } from "./assistant/ClaudeConnect";
import { GeminiOAuthConnect, GEMINI_OAUTH_CONNECTION_CHANGED } from "./assistant/GeminiOAuthConnect";
import { useMcpGovernance, XRAY_MCP_CATALOG_VERSION } from "./assistant/mcpGovernance";
import { BillableHoursWidget } from "./billing/BillableHoursWidget";
import { useBillableHours } from "./billing/billableHoursStore";
import {
  decideComposerEnter,
  dequeueProjectPrompt,
  enqueuePrompt,
  removeQueuedPrompt,
  type QueuedPrompt,
} from "./assistant/messageQueue";
import { detectHost } from "./engine";
import { CANVAS_FOCUS_EVENT } from "./canvasFocus";
import { assistantProjectScopeMatches, assistantUiForProject, assistantUiForStoredProject, useLiveAssistant } from "./liveAssistantState";
import { PROJECT_ACTIVITY_BUSY_MESSAGE, useProjectActivity, withProjectActivity } from "./projectActivity.ts";
import { type MaterialAiStatus } from "./materialAiTransport";
import { inspectPlanBytes } from "./documents";
import "./assistantPanel.css";
import { LiveAssistantVoice } from "./LiveAssistantVoice";
import { assistantStatus, SERVER_UNREACHABLE_MESSAGE } from "./assistant/transport";
import {
  deriveAssistantStatusDisplay,
  hasExplicitStoredProvider,
  providerLabel,
  resolveAvailableDefaultProvider,
  useAssistantProvider,
  type AssistantProvider,
} from "./assistant/provider";
import { callAssistantTool, getAssistantMcp, useAssistantConnection } from "./assistant/session";
import { useAssistantChat } from "./assistant/useAssistantChat";
import { WorkPacketPanel } from "./assistant/WorkPacketPanel";
import { MemoryCard } from "./assistant/MemoryCard";
import { ConversationView } from "./assistant/ConversationView";
import { useAssistantPanel } from "./assistant/useAssistantPanel";
import { ASSISTANT_SKILLS, getAssistantSkillsForTrade } from "./assistant/skills";
import { findWalkthroughVideoById, getWalkthroughVideosForTrade } from "./assistant/walkthroughVideos";
import { formatTradeLabel, readSelectedTrade, subscribeSelectedTrade, type TradeId } from "./industries/tradeFilter";
import { displayProjectName } from "./projectIdentity";
// [SC-18 projects/corners/rail] begin: imports
import { ASSISTANT_RAIL_TOGGLE_EVENT } from "./assistantRailMode";
import { saveFencingJob } from "./persistence";
import { closeTab, openTab, readRegistry, readTabs, writeTabs, emptyRegistry } from "./projectRegistry";
import { PROJECT_LIBRARY_CHANGED } from "./projectArchive";
import { listProjects, resolveTabs, switchProject } from "./assistant/projectSwitch";
import { ProjectStrip, ProjectsDrawer } from "./assistant/AssistantProjects";
import { useAssistantRailDocked } from "./assistant/useAssistantPanel";
import { cornerCursor, cornerHitBoxes, type Corner } from "./assistant/panelCorners";
// [SC-18 projects/corners/rail] end: imports
// Context budget + rich replies (pills, inline answers, handover to a new chat).
import { PermissionControls } from "./assistant/PermissionControls";
import { usePermissions } from "./assistant/permissions";
import {
  CONTEXT_FLOOR_KEY,
  applyContextFloor,
  describeChatContext,
  readContextFloor,
} from "./assistant/contextBudget";
import { latestReplyImage, suggestionsFor } from "./assistant/richReply";
import { hasArchitectController } from "./assistant/architectBridge";
import { isNativeShell } from "./assistant/renderTool";
import type { ChatImage } from "./assistant/conversation";
import {
  BUILDING_STYLES,
  REFERENCE_KINDS,
  referenceMessage,
  type ReferenceImage,
  type ReferenceKind,
} from "./assistant/referenceImages";

// [SC-18 projects/corners] begin: module helpers
/** The registry, shelf and tab keys live in localStorage; null when the browser blocks it. */
function projectStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
const CORNER_LABEL: Record<Corner, string> = {
  nw: "top-left",
  ne: "top-right",
  sw: "bottom-left",
  se: "bottom-right",
};

/**
 * Files and image references are deliberately memory-only, but their owner still matters.
 * A project switch re-renders before effects run, so callers must use the scoped view below
 * instead of reading an outgoing project's selection during that first render.
 */
export type AssistantAttachmentSession = {
  projectId: string;
  pendingFiles: AssistantFile[];
  attachments: ReferenceImage[];
  references: ReferenceImage[];
};

export function emptyAssistantAttachmentSession(projectId: string): AssistantAttachmentSession {
  return { projectId, pendingFiles: [], attachments: [], references: [] };
}

/** Returns an empty, fresh session until the in-memory selection belongs to this project. */
export function assistantAttachmentSessionForProject(
  session: AssistantAttachmentSession,
  projectId: string,
): AssistantAttachmentSession {
  return session.projectId === projectId ? session : emptyAssistantAttachmentSession(projectId);
}
// [SC-18 projects/corners] end: module helpers

export function LiveAssistant() {
  const selectedProvider = useAssistantProvider(state => state.provider);
  const pointerVisible = useAssistantPointer((state) => state.visible);
  const togglePointer = useAssistantPointer((state) => state.toggleVisible);
  const monkey=useMonkeyRecorder();
  const [dismissedCommands,setDismissedCommands]=useState<string|null>(null);
  const [queuedPrompts, setQueuedPrompts] = useState<QueuedPrompt[]>([]);
  const lastEnterRef = useRef<number>(0);
  const pendingInterruptRef = useRef<string | null>(null);
  const mcpPlanMode = useMcpGovernance((state) => state.policy.planMode);
  const setMcpPlanMode = useMcpGovernance((state) => state.setPlanMode);
  const togglePlanMode = () => {
    const next = !mcpPlanMode;
    setMcpPlanMode(next);
    if (detectHost() === "tauri") {
      const policy = useMcpGovernance.getState().policy;
      void import("@tauri-apps/api/core")
        .then(({ invoke }) => invoke("xray_mcp_http_configure", { grantLevel: policy.grantLevel, planMode: next }))
        .catch(() => {});
    }
  };
  const binary = useStudio((s) => s.activePlanBinary);
  const sheet = useStudio((s) => s.sheet);
  const hydrated = useStudio((s) => s.persistenceHydrated);
  const jobId = useStudio((s) => s.job.id);
  const projectQueue = useMemo(
    () => queuedPrompts.filter((item) => item.projectId === jobId),
    [queuedPrompts, jobId],
  );
  const aiOffForProject = useSyncExternalStore(
    subscribeAiPrivacy,
    () => isProjectAiOff(jobId),
    () => false,
  );
  const assistantUi = useLiveAssistant();
  const { open, guide } = assistantUi;
  const { draft, nccReferences: selectedNcc } = assistantUiForProject(assistantUi, jobId);
  // [SC-18 projects/rail] begin: project identity for the pill/drawer and the dock state
  const jobName = useStudio((s) => s.job.name);
  const jobUpdatedAt = useStudio((s) => s.job.updatedAt);
  const docked = useAssistantRailDocked();
  const [tabs, setTabs] = useState<string[]>([]);
  const [registry, setRegistry] = useState(emptyRegistry);
  const [switching, setSwitching] = useState(false);
  const projectActivityBusy = useProjectActivity((state) => state.activeActivities > 0 || state.switching);
  const switchLock = useRef(false);
  // [SC-18 projects/rail] end
  const pane = useStudio((s) => s.pane);
  const chat = useAssistantChat(jobId);
  const chatBusyRef = useRef(chat.busy);
  chatBusyRef.current = chat.busy;
  // X-12: the newest applied design change the person may still reject, given the design revision on disk now.
  const rejectableChangeId = useMemo(() => { try { return latestRejectableChange(chat.entries, loadArchitectSyncPreferred(jobId).value.revision); } catch { return null; } }, [chat.entries, chat.busy, jobId]);
  // The Architectural workspace registers its controller after mount; re-render so the
  // "Select a shape to reference" pill appears as soon as the plan canvas is on screen.
  const [, setArchitectReady] = useState(0);
  useEffect(() => {
    const bump = () => setArchitectReady((value) => value + 1);
    window.addEventListener("xray:architect-controller-ready", bump);
    return () => window.removeEventListener("xray:architect-controller-ready", bump);
  }, []);
  // [SC-20 permissions] the mode lives in permissions.ts; "auto" is what the old per-message checkbox meant.
  const permissionMode = usePermissions((state) => state.mode);
  const allowProjectEdits = permissionMode === "auto";
  const sendLock = useRef(false);
  const connection = useAssistantConnection();
  const [attachmentSession, setAttachmentSession] = useState<AssistantAttachmentSession>(() =>
    emptyAssistantAttachmentSession(jobId),
  );
  // This is intentionally evaluated during render. Project B therefore never paints A's
  // pending files, images, or references while the project-switch effect is still pending.
  const { pendingFiles, attachments, references } = assistantAttachmentSessionForProject(
    attachmentSession,
    jobId,
  );
  const [fileRefresh, setFileRefresh] = useState(0);
  const [menu, setMenu] = useState(false);
  const selectNcc = (match: NccMatch) => {
    const refs = assistantUiForProject(useLiveAssistant.getState(), jobId).nccReferences;
    if (refs.some(r => r.id === match.id) || refs.length >= 6) return;
    useLiveAssistant.setState({ nccReferences: [...refs, match], draftProjectId: jobId });
    setNccScope(false);
  };
  const diagrams=useDiagramPreferences();
  const developerMode=useDeveloperMode();
  const [nccScope, setNccScope] = useState(false);
  const [nccTopic, setNccTopic] = useState("");
  const [drawer, setDrawer] = useState<
    "skills" | "references" | "help" | "settings" | "projects" | "history" | "ncc" | null
  >(null);
  const [selectedTrade, setSelectedTrade] = useState<TradeId>(() => readSelectedTrade());
  const [showAllTradeItems, setShowAllTradeItems] = useState(false);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const pendingVideoRef = useRef<string | null>(null);
  const walkthroughVideoRef = useRef<HTMLVideoElement | null>(null);
  const walkthroughLightboxVideoRef = useRef<HTMLVideoElement | null>(null);
  const walkthroughCardRef = useRef<HTMLDivElement | null>(null);
  const lastWalkthroughPointerAtRef = useRef<number>(0);
  const [expandedVideoId, setExpandedVideoId] = useState<string | null>(null);
  const [loadedVideoDurations, setLoadedVideoDurations] = useState<Record<string, string>>({});
  useEffect(() => {
    setSelectedTrade(readSelectedTrade());
    return subscribeSelectedTrade((next) => {
      setSelectedTrade(next);
      setShowAllTradeItems(false);
    });
  }, []);
  useEffect(() => {
    const onPlayVideo = (event: Event) => {
      const videoId = (event as CustomEvent<{ videoId?: string }>).detail?.videoId;
      if (!videoId || !findWalkthroughVideoById(videoId)) return;
      // #150: Never pull the panel away from the active conversation while an assistant turn is running.
      if (chatBusyRef.current) return;
      pendingVideoRef.current = videoId;
      setActiveVideoId(videoId);
      setMenu(false);
      setDrawer("help");
      useLiveAssistant.setState({ open: true });
    };
    window.addEventListener("xray:play-walkthrough-video", onPlayVideo);
    return () => window.removeEventListener("xray:play-walkthrough-video", onPlayVideo);
  }, []);
  const [dragOver, setDragOver] = useState(false);
  const [readingImages, setReadingImages] = useState(false);
  const panel = useAssistantPanel();
  const [statusResult, setStatusResult] = useState<{ provider: AssistantProvider; value: MaterialAiStatus } | null>(null);
  const status = statusResult?.provider === selectedProvider ? statusResult.value : null;
  const autoSwitchedProvider = useRef(false);
  const [acknowledgedError, setAcknowledgedError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [continued, setContinued] = useState(0);
  // Focus the composer after "Continue this in a new chat" once React has re-enabled it.
  useEffect(() => {
    if (continued) input.current?.focus();
  }, [continued]);
  const [loading, setLoading] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const refreshOAuthProvider = () => {
      const active = useAssistantProvider.getState().provider;
      if (active !== "chatgpt" && active !== "claude" && active !== "gemini-oauth") return;
      setAcknowledgedError(chat.error ?? null);
      setRefresh(value => value + 1);
    };
    window.addEventListener(CHATGPT_CONNECTION_CHANGED, refreshOAuthProvider);
    window.addEventListener(CLAUDE_CONNECTION_CHANGED, refreshOAuthProvider);
    window.addEventListener(GEMINI_OAUTH_CONNECTION_CHANGED, refreshOAuthProvider);
    return () => {
      window.removeEventListener(CHATGPT_CONNECTION_CHANGED, refreshOAuthProvider);
      window.removeEventListener(CLAUDE_CONNECTION_CHANGED, refreshOAuthProvider);
      window.removeEventListener(GEMINI_OAUTH_CONNECTION_CHANGED, refreshOAuthProvider);
    };
  }, [chat.error]);
  const input = useRef<HTMLTextAreaElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null),
    uploadKind = useRef<ReferenceKind>("Reference"),
    uploadLibrary = useRef(false),
    uploadLock = useRef(false),
    projectRef = useRef(jobId);
  projectRef.current = jobId;
  const attachmentSessionIsCurrent = (ownerProjectId: string) =>
    projectRef.current === ownerProjectId && useStudio.getState().job.id === ownerProjectId;
  /**
   * Re-check both when a callback starts and when React applies its state updater. A delayed
   * Project A upload can therefore never append its files or references after Project B opens.
   */
  const updateAttachmentSession = (
    ownerProjectId: string,
    update: (current: AssistantAttachmentSession) => AssistantAttachmentSession,
  ) => {
    if (!attachmentSessionIsCurrent(ownerProjectId)) return;
    setAttachmentSession((previous) => {
      if (!attachmentSessionIsCurrent(ownerProjectId)) return previous;
      const current = assistantAttachmentSessionForProject(previous, ownerProjectId);
      const next = update(current);
      return next.projectId === ownerProjectId ? next : current;
    });
  };
  const body = useRef<HTMLDivElement>(null),
    followMessages = useRef(true),
    menuRoot = useRef<HTMLDivElement>(null),
    plusButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!menu) return;
    const outside = (e: PointerEvent) => {
      if (!menuRoot.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [menu]);
  // Reopening always returns to the active conversation, never a stale drawer (unless opening a requested walkthrough video).
  useEffect(() => { if(open){ if (!pendingVideoRef.current) setDrawer(null); setMenu(false); followMessages.current=true; } },[open]);
  // #161: Walkthrough videos never autoplay or enter fullscreen without an explicit user click.
  useEffect(() => {
    if (!open || drawer !== "help" || !activeVideoId || !walkthroughVideoRef.current) return;
    if (pendingVideoRef.current !== activeVideoId) return;
    pendingVideoRef.current = null;
    try {
      if (body.current) body.current.scrollTop = 0;
      walkthroughCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      walkthroughVideoRef.current.pause();
      walkthroughVideoRef.current.currentTime = 0;
    } catch {
      // Ignore media errors in restricted environments; user controls remain interactive.
    }
  }, [open, drawer, activeVideoId]);

  useEffect(() => {
    if (!open || drawer !== "help") setExpandedVideoId(null);
  }, [open, drawer]);

  useEffect(() => {
    const onFullscreenChange = () => {
      const fsEl = document.fullscreenElement;
      if (!fsEl) return;
      const isWalkthroughVideo =
        fsEl === walkthroughVideoRef.current ||
        fsEl === walkthroughLightboxVideoRef.current ||
        (fsEl instanceof HTMLElement && fsEl.dataset.testid === "walkthrough-video-player");
      if (!isWalkthroughVideo) return;
      const recentClick = Date.now() - lastWalkthroughPointerAtRef.current < 1500;
      if (!open || drawer !== "help" || !recentClick) {
        void document.exitFullscreen?.().catch(() => {});
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, [open, drawer]);

  useEffect(() => {
    if (!expandedVideoId) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        setExpandedVideoId(null);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [expandedVideoId]);
  useEffect(() => {
    if (!open) return;
    if (drawer) {
      const frame=requestAnimationFrame(()=>{if(body.current)body.current.scrollTop=0;});
      return ()=>cancelAnimationFrame(frame);
    }
    followMessages.current = true;
    const frame=requestAnimationFrame(()=>{if(body.current)body.current.scrollTop=body.current.scrollHeight;});
    return ()=>cancelAnimationFrame(frame);
  }, [open, chat.id, chat.loadingHistory, chat.entries, chat.busy, drawer]);
  useEffect(() => {
    const element=body.current;
    if(!open || drawer || !element)return;
    let frame=0;
    const follow=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{if(followMessages.current)element.scrollTop=element.scrollHeight;});};
    const observer=new ResizeObserver(follow);
    observer.observe(element);
    const conversation=element.querySelector('.assistant-conversation');
    if(conversation)observer.observe(conversation);
    element.addEventListener('load',follow,true);
    return ()=>{observer.disconnect();element.removeEventListener('load',follow,true);cancelAnimationFrame(frame);};
  },[open,drawer,chat.id,chat.loadingHistory]);
  // Clear a previous provider failure badge when switching providers or when the chat error clears.
  useEffect(() => {
    setAcknowledgedError(chat.error ?? null);
  }, [selectedProvider]);
  useEffect(() => {
    if (!chat.error) setAcknowledgedError(null);
  }, [chat.error]);
  // The connection light on the collapsed rail needs the probe on mount, not only once the panel opens.
  useEffect(() => {
    let active = true;
    setStatusResult(null);
    assistantStatus(selectedProvider, jobId)
      .then(async (value) => {
        if (!active) return;
        const explicit = hasExplicitStoredProvider(typeof localStorage === "undefined" ? null : localStorage);
        if (selectedProvider !== "chatgpt" && !explicit && !value.available && !autoSwitchedProvider.current) {
          const fallbackProvider: AssistantProvider = selectedProvider === "minimax" ? "gemini" : "minimax";
          try {
            const fallbackStatus = await assistantStatus(fallbackProvider, jobId);
            if (!active) return;
            const resolved = resolveAvailableDefaultProvider({
              explicit,
              selected: selectedProvider,
              selectedAvailable: value.available,
              fallbackProvider,
              fallbackAvailable: fallbackStatus.available,
            });
            if (resolved !== selectedProvider && !chatBusyRef.current && useAssistantProvider.getState().provider === selectedProvider) {
              autoSwitchedProvider.current = true;
              setStatusResult({ provider: resolved, value: fallbackStatus });
              useAssistantProvider.setState({ provider: resolved });
              return;
            }
          } catch {
            // Keep the current provider status if probing the alternate provider fails.
          }
        }
        setStatusResult({ provider: selectedProvider, value });
      })
      .catch((error) => {
        if (active) setStatusResult({ provider: selectedProvider, value: {
          provider: providerLabel(selectedProvider), model: "", configured: false, available: false,
          message: error instanceof Error && error.message === SERVER_UNREACHABLE_MESSAGE
            ? SERVER_UNREACHABLE_MESSAGE
            : "Provider status is unavailable. Refresh connection details to try again.",
        } });
      });
    void getAssistantMcp().catch((error) => {
      if (active) setMessage(error instanceof Error ? error.message : "MCP connection failed.");
    });
    input.current?.focus();
    return () => {
      active = false;
    };
  }, [open, refresh, selectedProvider, jobId, aiOffForProject]);
  useEffect(() => {
    if (!hydrated) return;
    updateAttachmentSession(jobId, () => emptyAssistantAttachmentSession(jobId));
    setMenu(false);
    setDrawer(null);
    setDragOver(false);
    setReadingImages(false);
    setNccScope(false);
    setNccTopic("");
    setMessage("");
    // The tab store is a live view only. On an A → B project switch it can still hold A's
    // composer briefly, so restore B from B's own persisted record rather than blanking A or
    // presenting it under B. Returning to A restores A's own unfinished work.
    const ui = assistantUiForStoredProject(useLiveAssistant.getState(), jobId);
    useLiveAssistant.setState({ draft: ui.draft, draftProjectId: jobId, nccReferences: ui.nccReferences });
  }, [jobId, hydrated]);
  // [SC-18 projects] begin: registry + tab strip state (re-read per project and when the drawer opens)
  const projectsOpen = drawer === "projects";
  const [libraryVersion, setLibraryVersion] = useState(0);
  useEffect(() => {
    const refreshLibrary = () => setLibraryVersion(value => value + 1);
    window.addEventListener(PROJECT_LIBRARY_CHANGED, refreshLibrary);
    window.addEventListener("xray:project-tabs-changed", refreshLibrary);
    window.addEventListener("storage", refreshLibrary);
    return () => { window.removeEventListener(PROJECT_LIBRARY_CHANGED, refreshLibrary); window.removeEventListener("xray:project-tabs-changed", refreshLibrary); window.removeEventListener("storage", refreshLibrary); };
  }, []);
  useEffect(() => {
    const storage = projectStorage();
    if (!storage) return;
    const stored = readRegistry(storage);
    const storedTabs = readTabs(storage);
    // Tabs whose project is neither open nor indexed cannot be opened: prune them from storage too.
    const kept = resolveTabs(storedTabs, stored, { id: jobId, name: jobName }).map((tab) => tab.id);
    setRegistry(stored);
    setTabs(kept.length === storedTabs.length ? storedTabs : writeTabs(storage, kept));
  }, [jobId, jobName, projectsOpen, libraryVersion]);
  // [SC-18 projects] end
  // A prompt that can no longer be seen is declined, never left pending where nobody can answer it or applied unasked.
  const panelOpen = useLiveAssistant((state) => state.open);
  useEffect(() => {
    if (panelOpen) return;
    const { pending, decide } = usePermissions.getState();
    if (pending) decide(pending.id, "deny");
  }, [panelOpen]);
  const collapse = () => {
    setMenu(false);
    useLiveAssistant.setState({ open: false });
    launcher.current?.focus();
  };
  const capabilities = async () => {
    try {
      const session = await getAssistantMcp();
      setMessage(
        `Connected to X-Ray workspace MCP. ${session.tools.length} tools: ${session.tools.map((tool) => tool.name).join(", ")}. These are the tools currently available to this assistant.`,
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "MCP connection failed.");
    }
  };
  const handleDraftsmanChat = async (rawInput: string) => {
    const command = rawInput.trim().toLowerCase();
    const commands: Record<string, string> = {
      "/draw": "play",
      "/draft": "play",
      "/pencil": "play",
      "/magic-pencil": "play",
      "/draftsman": "status",
      "draftsman status": "status",
      "pause drafting": "pause",
      "pause drawing": "pause",
      "replay drafting": "replay",
      "/tour": "tour",
      tour: "tour",
      "draw the tower": "play",
    };
    const action = commands[command];
    if (!action || attachments.length || pendingFiles.length) return false;
    try {
      const result = await callAssistantTool(
        "control_draftsman",
        { expectedJobId: jobId, action },
        new AbortController().signal,
      );
      const output = result.content
        .filter((item) => item.type === "text")
        .map((item) => item.text || "")
        .join("\n");
      chat.postLocalExchange(
        rawInput,
        result.isError
          ? "Drawing action could not be completed. See the tool result."
          : "Drawing playback command completed. This animates the existing model; it does not create new geometry.",
        { toolName: "control_draftsman", text: output, failed: !!result.isError },
      );
    } catch (error) {
      const output = error instanceof Error ? error.message : "Drawing playback failed.";
      chat.postLocalExchange(rawInput, output, {
        toolName: "control_draftsman",
        text: output,
        failed: true,
      });
    }
    return true;
  };
  /**
   * Sends `text` with the current attachments and permission. The composer calls it with the
   * draft; reply pills and the inline answer call it with their own text (the draft is left alone).
   */
  const sendText = async (text: string) => {
    if (sendLock.current || chat.busy || readingImages || projectActivityBusy) return;
    const sendProjectId = jobId;
    sendLock.current = true;
    try {
      await withProjectActivity(async () => {
        const sendingJob = sendProjectId;
        // A queued click from the previous project may reach this closure after a switch.
        // Refuse before reading its draft, Australian NCC (per-PDF edition) excerpts, attachments, or conversation.
        if (!attachmentSessionIsCurrent(sendingJob)) return;
        const scopedUi = assistantUiForProject(useLiveAssistant.getState(), sendingJob);
        const scopedAssets = assistantAttachmentSessionForProject(attachmentSession, sendingJob);
        const scopedAttachments = scopedAssets.attachments;
        const scopedPendingFiles = scopedAssets.pendingFiles;
        const scopedDraft = scopedUi.draft;
        const fromDraft = text === scopedDraft;
        followMessages.current = true;
        setDrawer(null);
        setMenu(false);
        const command = text.trim().toLowerCase().replace(/\s+/g, " ");
        if (!command && !scopedAttachments.length && !scopedPendingFiles.length) return;
        const candidates=suggestSlashCommands(text);
        if(candidates.length&&!candidates.some(item=>item.command===command)&&!['/draft','/pencil','/magic-pencil','/mcp'].includes(command)) {
          setDismissedCommands(null);setMessage('Choose a suggested slash command, then send.');return;
        }
        if (command==='/monkeysee'||command==='/monkeydo') {
          if(chat.loadingHistory||!hydrated){setMessage('Wait for your project and saved chat to finish opening.');return;}
          try {
            if(command==='/monkeysee') {
              startMonkey(sendingJob);
              chat.postLocalExchange(text,'Monkey see is recording your actions inside X-Ray to a local background record. Work normally, then send /monkeydo to stop and review. Closing this panel keeps recording; switching projects stops it. Text entry, passwords and other applications are not recorded.');
              if(fromDraft)useLiveAssistant.setState({draft:'',draftProjectId:sendingJob});
            } else {
              const recording=finishMonkey();
              if(!recording.events.length){setMessage('Recording stopped with no X-Ray actions. Use /monkeysee, demonstrate the workflow, then /monkeydo.');return;}
              const before=chat.latestReply();
              const completed=await chat.send(monkeyReviewPrompt(recording),[],false,'',()=>{if(projectRef.current===sendingJob&&fromDraft)useLiveAssistant.setState({draft:'',draftProjectId:sendingJob});},true);
              if(projectRef.current===sendingJob&&completed){const review=chat.latestReply();if(review&&review!==before)updateMonkey({...recording,status:'review',review});}
            }
          } catch(e) {setMessage(e instanceof Error?e.message:String(e));}
          return;
        }
        if (fromDraft && nccScope) {
          setNccTopic(text.trim());
          setDrawer("ncc");
          setMessage("Select the matching Australian NCC (per-PDF edition) references to use in your answer. Your question and attachments are retained.");
          return;
        }
        if (
          !scopedAttachments.length && !scopedPendingFiles.length &&
          [
            "/mcp",
            "/capabilities",
            "/full capabilities",
            "/ful capabilities",
            "/mcp full capabilities",
            "/mcp /full capabilities",
            "mcp /full capabilities",
            "mcp /ful capabilities",
          ].includes(command)
        ) {
          await capabilities();
          if (projectRef.current !== sendingJob) return;
          if (fromDraft) useLiveAssistant.setState({ draft: "", draftProjectId: sendingJob });
        } else {
          const handled = await handleDraftsmanChat(text);
          if (projectRef.current !== sendingJob) return;
          if (handled) {
            if (fromDraft) useLiveAssistant.setState({ draft: "", draftProjectId: sendingJob });
            return;
          }
          setMessage("");
          const sentDraft = scopedDraft;
          // Pills and inline answers travel alone; pending attachments stay with the draft.
          const sending = fromDraft ? scopedAttachments : [];
          const documents = fromDraft ? scopedPendingFiles : [];
          const refs = fromDraft ? scopedUi.nccReferences : [];
          const fileContext = (documents.length ? JSON.stringify({ files: documents, retrievalTool: 'read_assistant_file', evidence: 'unverified' }) : '') + (refs.length ? nccReferencePrompt(refs) : '');
          try {
            await chat.send(
              documents.length ? `${text.trim() || 'Please inspect the attached files.'}\nAttached: ${documents.map(file => file.name).join(', ')}` : sending.length ? referenceMessage(text, sending) : text.trim(),
              sending.map(({ mimeType, data }) => ({ mimeType, data })),
              allowProjectEdits,
              fileContext,
              () => {
                if (attachmentSessionIsCurrent(sendingJob) && fromDraft && assistantUiForProject(useLiveAssistant.getState(), sendingJob).draft === sentDraft) {
                  useLiveAssistant.setState({ draft: "", draftProjectId: sendingJob });
                  updateAttachmentSession(sendingJob, (current) => ({
                    ...current,
                    attachments: [],
                    pendingFiles: [],
                  }));
                  useLiveAssistant.setState({ nccReferences: [], draftProjectId: sendingJob });
                }
              },
            );
          } catch (error) {
            if (attachmentSessionIsCurrent(sendingJob)) setMessage(error instanceof Error ? error.message : "Assistant could not start.");
          }
        }
      });
    } catch (error) {
      if (attachmentSessionIsCurrent(sendProjectId)) setMessage(error instanceof Error ? error.message : "Assistant activity could not start.");
    } finally {
      sendLock.current = false;
    }
  };
  const sendMessage = () => {
    useBillableHours.getState().recordActivity(jobId, displayProjectName(jobName));
    return sendText(assistantUiForProject(useLiveAssistant.getState(), jobId).draft);
  };

  // Auto-dispatch pending interrupt or next FIFO queued message once the active turn finishes.
  const prevBusyRef = useRef(chat.busy);
  useEffect(() => {
    const wasBusy = prevBusyRef.current;
    prevBusyRef.current = chat.busy;
    if (!wasBusy || chat.busy || switching || projectActivityBusy) return;
    const interruptText = pendingInterruptRef.current;
    if (interruptText) {
      pendingInterruptRef.current = null;
      void sendText(interruptText);
      return;
    }
    const { next, remaining } = dequeueProjectPrompt(queuedPrompts, jobId);
    if (next) {
      setQueuedPrompts(remaining);
      void sendText(next.text);
    }
  }, [chat.busy, jobId, projectActivityBusy, queuedPrompts, switching]);
  /** Open the working canvas locally; no model request or project edit is needed. */
  const openCanvas = async () => {
    if (loading || chat.busy || switching) return;
    setLoading(true);
    setMessage("");
    const current = useStudio.getState();
    const scope = current.designedBuildingScope;
    const hasCurrentDesign = !!current.designedBuilding && scope?.jobId === current.job.id && scope.documentId === current.job.activeDocumentId && scope.sha256 === (current.activePlanBinary?.sha256 ?? null);
    const target = current.pane === "model" || hasCurrentDesign ? "model" : "sketch";
    try {
      const result = await callAssistantTool("navigate_workspace", {
        expectedJobId: current.job.id,
        pane: target,
      }, new AbortController().signal);
      if (projectRef.current !== current.job.id) return;
      if (result.isError) {
        throw Error(result.content.filter(item => item.type === "text").map(item => item.text).join("\n") || "Canvas could not be opened.");
      }
      if (target === "sketch") {
        const drawingTab = [...document.querySelectorAll<HTMLButtonElement>('nav[aria-label="Architectural views"] button')]
          .find(button => button.textContent?.trim() === "Drawing studio");
        drawingTab?.click();
      }
      window.dispatchEvent(new Event(CANVAS_FOCUS_EVENT));
      setMenu(false);
      setDrawer(null);
      setMessage(target === "model" ? "Model canvas open." : "Drawing canvas open with live 3D.");
    } catch (error) {
      if (projectRef.current === current.job.id) setMessage(error instanceof Error ? error.message : "Canvas could not be opened.");
    } finally {
      setLoading(false);
    }
  };
  /** A chat image (tool or assistant output) becomes a pending "Reference" attachment. */
  const attachChatImage = (image: ChatImage) => {
    if (chat.busy || readingImages) return;
    const imageProjectId = jobId;
    if (!attachmentSessionIsCurrent(imageProjectId)) return;
    if (attachments.some((item) => item.data === image.data)) {
      setMessage("That image is already attached to your next message.");
      return;
    }
    if (attachments.length + pendingFiles.length >= MAX_ASSISTANT_FILES) {
      setMessage("Attach up to 20 files per message. Remove one to add this reference.");
      return;
    }
    const extension = image.mimeType === "image/png" ? "png" : image.mimeType === "image/webp" ? "webp" : "jpg";
    updateAttachmentSession(imageProjectId, (current) => ({
      ...current,
      attachments: [
        ...current.attachments,
        { id: crypto.randomUUID(), name: `chat-image-${current.attachments.length + 1}.${extension}`, kind: "Reference", mimeType: image.mimeType, data: image.data },
      ],
    }));
    if (attachmentSessionIsCurrent(imageProjectId)) setMessage("Image attached as a reference for your next message.");
    followMessages.current = true;
  };
  /** Carries the work over: handover note first, then a fresh transcript (nothing sent until the next message). */
  const continueChat = async (sourceId?: string) => {
    if (chat.busy || readingImages || projectActivityBusy) return;
    const continuingProjectId = jobId;
    try {
      await withProjectActivity(async () => {
        if (!await chat.continueInNewChat(sourceId)) return;
        if (!attachmentSessionIsCurrent(continuingProjectId)) return;
        updateAttachmentSession(continuingProjectId, (current) => ({
          ...current,
          attachments: [],
          pendingFiles: [],
        }));
        setMenu(false);
        setDrawer(null);
        setMessage("Continued in a new chat. The handover above is context for the assistant; your draft is kept.");
        followMessages.current = true;
        setContinued((value) => value + 1);
      });
    } catch(e) { setMessage(e instanceof Error ? e.message : 'Chat could not be saved.'); }
  };
  const lastReply = chat.entries.filter((entry) => entry.kind === "assistant").at(-1);
  const suggestions = suggestionsFor({
    pane,
    lastReplyText: lastReply?.text ?? "",
    hasDesign: hasArchitectController(),
    native: isNativeShell(),
    hasImages: latestReplyImage(chat.entries) !== null,
  });
  const [contextFloorTick, setContextFloorTick] = useState(0);
  useEffect(() => {
    const onStorage = (ev: StorageEvent) => {
      if (!ev.key || ev.key === CONTEXT_FLOOR_KEY) setContextFloorTick((n) => n + 1);
    };
    const onFocus = () => setContextFloorTick((n) => n + 1);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
    };
  }, []);
  const effectiveContextTokens = useMemo(() => {
    void contextFloorTick;
    return applyContextFloor(
      chat.tokens,
      readContextFloor(typeof localStorage === "undefined" ? null : localStorage),
    );
  }, [chat.tokens, contextFloorTick]);
  const meter = useMemo(
    () => describeChatContext(effectiveContextTokens, chat.estimate, chat.contents),
    [effectiveContextTokens, chat.estimate, chat.contents],
  );
  const optimisingConversation = Boolean(chat.optimising || meter.state.level !== "ok");

  const attachImages = async (
    files: FileList | File[] | null,
    kind: ReferenceKind = "Reference",
    libraryOnly = false,
  ) => {
    if (!files?.length) return;
    const uploadProjectId = jobId;
    if (!attachmentSessionIsCurrent(uploadProjectId)) return;
    if (uploadLock.current || chat.busy || projectActivityBusy) {
      setMessage("Wait for the current upload or response, or stop the assistant first.");
      return;
    }
    uploadLock.current = true;
    setReadingImages(true);
    try {
      await withProjectActivity(async () => {
        const scopedAssets = assistantAttachmentSessionForProject(attachmentSession, uploadProjectId);
        if (files.length > MAX_ASSISTANT_FILES || (!libraryOnly && files.length + scopedAssets.attachments.length + scopedAssets.pendingFiles.length > MAX_ASSISTANT_FILES))
          throw Error("Choose up to 20 files per selection or message.");
        // I-13: the whole selection is checked before the first file is stored, so one file the store would refuse saves none of them.
        await assertAssistantBatchStorable(Array.from(files));
        const added: ReferenceImage[] = [];
        const documents: AssistantFile[] = [];
        for (const file of Array.from(files)) {
          validateAssistantFile(file);
          if (!attachmentSessionIsCurrent(uploadProjectId)) return;
          setMessage(`Saving ${file.name}...`);
          const stored = await storeAssistantFile(uploadProjectId, file, fraction => {
            if (attachmentSessionIsCurrent(uploadProjectId)) setMessage(`Saving ${file.name} - ${Math.round(fraction * 100)}%`);
          });
          if (!attachmentSessionIsCurrent(uploadProjectId)) return;
          setFileRefresh(value => value + 1);
          if (/\.(png|jpe?g|webp)$/i.test(file.name)) {
            try { const preview = await attachmentImagePreview(file); added.push({ ...preview, id: stored.id, name: file.name, kind }); }
            catch { documents.push(stored); }
          } else documents.push(stored);
        }
        if (!attachmentSessionIsCurrent(uploadProjectId)) return;
        updateAttachmentSession(uploadProjectId, (current) => ({
          ...current,
          references: [...current.references, ...added].slice(-50),
          pendingFiles: libraryOnly ? current.pendingFiles : [...current.pendingFiles, ...documents],
          attachments: libraryOnly ? current.attachments : [...current.attachments, ...added],
        }));
        if (attachmentSessionIsCurrent(uploadProjectId)) {
          setMessage(
            libraryOnly
              ? "Added to References. Choose Use in message when ready."
              : "Files saved. Previews and selected pages are sent to the assistant; originals stay in Project files.",
          );
        }
      });
    } catch (error) {
      if (attachmentSessionIsCurrent(uploadProjectId)) setMessage(error instanceof Error ? error.message : "Image attachment failed.");
    } finally {
      uploadLock.current = false;
      if (attachmentSessionIsCurrent(uploadProjectId)) setReadingImages(false);
    }
  };
  const chooseImages = (kind: ReferenceKind = "Reference", libraryOnly = false) => {
    uploadKind.current = kind;
    uploadLibrary.current = libraryOnly;
    setMenu(false);
    fileInput.current?.click();
  };
  // #150: Keep the conversation visible while an assistant turn is actively running
  // (never switch away to Skills, Help, or any other drawer mid-task).
  useEffect(() => {
    if (chat.busy && drawer !== null) {
      setDrawer(null);
    }
  }, [chat.busy, drawer]);
  const openDrawer = (value: typeof drawer) => {
    if (chat.busy && value !== null) return;
    setDrawer(value);
    setMenu(false);
    followMessages.current = true;
  };
  const choosePrompt = (text: string) => {
    useLiveAssistant.setState({ draft: text, draftProjectId: jobId });
    setDrawer(null);
    setMenu(false);
    input.current?.focus();
  };
  const newChat = async () => {
    if (chat.busy || readingImages || projectActivityBusy) return;
    const newChatProjectId = jobId;
    try {
      await withProjectActivity(async () => {
        if (!await chat.clear()) return;
        if (!attachmentSessionIsCurrent(newChatProjectId)) return;
        updateAttachmentSession(newChatProjectId, (current) => ({
          ...current,
          attachments: [],
          pendingFiles: [],
        }));
        setMessage("");
        setMenu(false);
        setDrawer(null);
        useLiveAssistant.setState({ draft: "", draftProjectId: jobId, guide: false });
        input.current?.focus();
      });
    }
    catch(e) { setMessage(e instanceof Error ? e.message : 'Chat could not be saved.'); return; }
  };
  // [SC-18 projects] begin: switch orchestration (projectSwitch.ts) and tab bookkeeping
  const openProject = async (targetId: string | null) => {
    if (switchLock.current) return;
    if (projectActivityBusy) {
      setMessage(PROJECT_ACTIVITY_BUSY_MESSAGE);
      return;
    }
    if (targetId !== null && targetId === jobId) {
      setDrawer(null);
      return;
    }
    const storage = projectStorage();
    if (!storage) {
      setMessage("Browser storage is unavailable, so projects cannot be switched.");
      return;
    }
    switchLock.current = true;
    setSwitching(true);
    setMessage(targetId === null ? "Creating a new project…" : "Switching project…");
    try {
      const result = await switchProject(targetId, {
        store: {
          getState: () => useStudio.getState(),
          setState: (patch) => useStudio.setState(patch),
        },
        storage,
        saveJob: (job, options) => saveFencingJob(job, undefined, options),
        busy: chat.busy || readingImages || projectActivityBusy,
      });
      if (!result.ok) {
        setMessage(result.error);
        return;
      }
      setTabs(result.tabs);
      setRegistry(result.registry);
      // The store now holds the target: the [jobId] effect closes the drawer and clears the
      // message, and useAssistantChat(jobId) shows that project's own conversation.
    } finally {
      switchLock.current = false;
      setSwitching(false);
    }
  };
  const persistTabs = (next: string[]) => {
    const storage = projectStorage();
    setTabs(storage ? writeTabs(storage, next) : next);
    window.dispatchEvent(new Event("xray:project-tabs-changed"));
  };
  /** Adds a tab without switching; closing a tab never deletes the project. */
  const openProjectTab = (id: string) => persistTabs(openTab(tabs, id));
  const closeProjectTab = (id: string) => persistTabs(closeTab(tabs, id));
  // [SC-18 projects] end
  const prepareReview = () => {
    if (!binary || binary.kind !== "pdf") {
      setMessage("Open a PDF drawing to prepare an AI review.");
      return;
    }
    useLiveAssistant.setState({
      open: false,
      review: {
        id: crypto.randomUUID(),
        projectId: jobId,
        documentId: binary.documentId,
        sha256: binary.sha256,
        page: sheet + 1,
        focus: draft.trim(),
      },
    });
    useStudio.getState().setPane("components");
  };
  const practice = async () => {
    const practiceProjectId = jobId;
    setLoading(true);
    setMessage("");
    try {
      const response = await fetch("/examples/sketch-practice-room.svg");
      if (!response.ok) throw Error("Practice plan could not be opened.");
      const imported = await inspectPlanBytes({
        name: "DEMONSTRATION - Sketch practice room.svg",
        bytes: new Uint8Array(await response.arrayBuffer()),
        source: "web",
        takeoff: null,
      });
      // Fetching and hashing are asynchronous. Do not turn an A-project request into an import
      // under B merely because a project switch completed while the practice file was loading.
      if (!assistantProjectScopeMatches(useStudio.getState(), practiceProjectId)) {
        setMessage("The project changed while the practice plan was loading. It was not imported.");
        return;
      }
      await useStudio.getState().importPlan(imported);
      if (!assistantProjectScopeMatches(useStudio.getState(), practiceProjectId)) return;
      useStudio.getState().setPane("measure");
      setMessage("Practice plan opened. Enter 6 m, then pick points A and B and lock the scale.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Practice plan could not be opened.");
    } finally {
      setLoading(false);
    }
  };
  const skills = useMemo(
    () => (selectedTrade === "all" && !showAllTradeItems ? ASSISTANT_SKILLS : getAssistantSkillsForTrade(selectedTrade, showAllTradeItems)),
    [selectedTrade, showAllTradeItems],
  );
  const walkthroughVideos = useMemo(
    () => getWalkthroughVideosForTrade(selectedTrade, showAllTradeItems),
    [selectedTrade, showAllTradeItems],
  );
  const activeVideo = findWalkthroughVideoById(activeVideoId) ?? walkthroughVideos[0] ?? null;
  if (!panel.rect) return null;
  const rect = panel.rect;
  const activeProviderError = chat.error && chat.error !== acknowledgedError ? chat.error : null;
  const statusDisplay = deriveAssistantStatusDisplay({
    busy: chat.busy,
    status,
    connected: connection.connected,
    lastError: activeProviderError,
    aiOff: aiOffForProject,
  });
  const statusLabel = selectedProvider === "chatgpt" && statusDisplay.ready && !chat.busy
    ? "ChatGPT connected" : statusDisplay.label;
  const chatGptReady = () => {
    setDrawer(null);
    setMessage("");
    setAcknowledgedError(chat.error ?? null);
    requestAnimationFrame(() => input.current?.focus());
  };
  return createPortal(
    <>
      <AssistantPointerOverlay panelOpen={open} />
      <aside
      className={`live-assistant ${open ? "is-open" : ""} ${panel.gesturing ? "is-gesturing" : ""}`}
      data-docked={docked ? "true" : "false"}
      data-dropzone-native="true"
      style={docked ? undefined : { left: rect.x, top: open ? rect.y : rect.y + rect.height + 8, width: rect.width }}
      aria-label="Live assistant"
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) {
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
          setDragOver(true);
        }
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragOver(false);
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        event.stopPropagation();
        setDragOver(false);
        if (isUploadDisabled()) return;
        useLiveAssistant.setState({ open: true });
        void attachImages(
          event.dataTransfer.files,
          drawer === "references" ? "Inspiration" : "Reference",
          drawer === "references",
        );
      }}
    >
      {!isUploadDisabled() && (
      <input
        ref={fileInput}
        className="assistant-file-input"
        type="file"
        accept={ASSISTANT_FILE_ACCEPT}
        multiple
        disabled={chat.busy || readingImages || projectActivityBusy}
        aria-label="Attach files to assistant"
        onChange={(event) => {
          // Copy the list first: resetting the value empties the live FileList, and attachImages reads its files only after awaiting the project lock.
          void attachImages(Array.from(event.target.files ?? []), uploadKind.current, uploadLibrary.current);
          event.target.value = "";
        }}
      />
      )}
      {open && (
        <section
          className="live-assistant-panel"
          id="live-assistant-panel"
          style={docked ? undefined : { height: rect.height }}
          role="region"
          aria-label="Drawing assistant panel"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              if (menu) {
                setMenu(false);
                plusButton.current?.focus();
              } else if (drawer) setDrawer(null);
              else collapse();
            }
          }}
        >
          {/* [SC-18 corners] begin: pinch any corner (hidden in rail mode by assistantPanel.css) */}
          {!docked && cornerHitBoxes({ x: 0, y: 0, width: rect.width, height: rect.height }).map((box) => (
            <button
              key={box.corner}
              type="button"
              className="assistant-corner"
              data-corner={box.corner}
              aria-label={`Resize from the ${CORNER_LABEL[box.corner]} corner`}
              title="Drag to resize · arrow keys resize · Home resets"
              style={{
                left: box.x,
                top: box.y,
                width: box.size,
                height: box.size,
                cursor: cornerCursor(box.corner),
              }}
              onPointerDown={(e) => panel.pointerDown(e, box.corner)}
              onPointerMove={panel.pointerMove}
              onPointerUp={panel.pointerUp}
              onPointerCancel={panel.pointerUp}
              onLostPointerCapture={panel.pointerUp}
              onKeyDown={(e) => panel.keyboard(e, box.corner)}
            />
          ))}
          {/* [SC-18 corners] end */}
          <header className="live-assistant-header">
            <button
              type="button"
              className="assistant-move-handle"
              aria-label="Move live assistant"
              title="Drag to move · arrow keys move · Home resets"
              onPointerDown={(e) => { if (!docked) panel.pointerDown(e, "move"); }}
              onPointerMove={panel.pointerMove}
              onPointerUp={panel.pointerUp}
              onPointerCancel={panel.pointerUp}
              onLostPointerCapture={panel.pointerUp}
              onKeyDown={(e) => { if (!docked) panel.keyboard(e, "move"); }}
              onDoubleClick={panel.reset}
            >
              <Bot size={19} />
              <span>
                <strong>
                  Live assistant{" "}
                  <span
                    className="assistant-mcp-version-badge"
                    style={{ fontSize: "10px", fontWeight: 600, opacity: 0.72, marginLeft: "4px" }}
                    title="Active X-Ray MCP catalog version and exposed tool count"
                  >
                    MCP {XRAY_MCP_CATALOG_VERSION} · {connection.names.length}t
                  </span>
                </strong>
                <small>
                  <i className={statusDisplay.ready ? "is-ready" : ""} />
                  {statusLabel}
                </small>
              </span>
              <Grip size={13} className="assistant-drag-grip" />
            </button>
            <button
              type="button"
              className={`live-assistant-icon assistant-pointer-toggle ${pointerVisible ? "is-on" : "is-off"}`}
              data-testid="assistant-pointer-header-toggle"
              aria-label={pointerVisible ? "Hide assistant mouse" : "Show assistant mouse"}
              aria-pressed={pointerVisible}
              title={pointerVisible ? "Assistant mouse is ON while working — click to hide" : "Assistant mouse is hidden — click to show while working"}
              onClick={togglePointer}
            >
              <MousePointer2 size={15} />
            </button>
            <button
              type="button"
              className="live-assistant-icon"
              aria-label="Assistant settings"
              aria-expanded={drawer === "settings"}
              disabled={chat.busy}
              onClick={() => openDrawer(drawer === "settings" ? null : "settings")}
            >
              <Settings2 size={16} />
            </button>
            {/* [SC-18 rail] begin: dock/undock; WorkspaceRails toggles rail mode on the event */}
            <button
              type="button"
              className="live-assistant-icon assistant-dock-toggle"
              aria-label={docked ? "Undock from the right menu" : "Dock into the right menu"}
              aria-pressed={docked}
              title={docked ? "Undock from the right menu" : "Dock into the right menu"}
              onClick={() => window.dispatchEvent(new CustomEvent(ASSISTANT_RAIL_TOGGLE_EVENT))}
            >
              {docked ? <PanelRightClose size={16} /> : <PanelRight size={16} />}
            </button>
            {/* [SC-18 rail] end */}
            <button
              type="button"
              className="live-assistant-icon"
              aria-label="Collapse live assistant"
              onClick={collapse}
            >
              <Minus size={17} />
            </button>
          </header>
          <div className="assistant-canvas-action">
            <button
              type="button"
              onClick={() => void openCanvas()}
              disabled={!hydrated || loading || chat.busy || switching}
              title="Expand the canvas beside the sidebar; keep the chat in place"
            >
              <Maximize2 size={15} aria-hidden="true" />
              Open canvas
            </button>
            {!drawer && <div className="assistant-chatgpt-actions">
              <ChatGptConnect mode="compact" disabled={chat.busy || readingImages || switching} onReady={chatGptReady} />
            </div>}
          </div>
          <WorkPacketPanel projectId={jobId} current={chat.workPacket} />
          <MonkeyPanel record={monkey.records.filter(r=>r.projectId===jobId).at(-1)} error={monkey.error} busy={chat.busy||chat.loadingHistory} onReview={()=>{
            if(chat.busy){try{finishMonkey();setMessage('Recording stopped. Review it when the current assistant response finishes.');}catch(e){setMessage(String(e));}}
            else void sendText('/monkeydo');
          }} onSaved={()=>setFileRefresh(value=>value+1)}/>
          <AssistantFiles projectId={jobId} refresh={fileRefresh} disabled={chat.busy || readingImages || projectActivityBusy} onAttach={file => {
            if (!attachmentSessionIsCurrent(jobId) || file.projectId !== jobId) return;
            if (pendingFiles.some(f => f.id === file.id)) return;
            if (pendingFiles.length + attachments.length >= MAX_ASSISTANT_FILES) { setMessage("Attach up to 20 files per message."); return; }
            updateAttachmentSession(jobId, (current) => ({
              ...current,
              pendingFiles: [...current.pendingFiles, file],
            }));
          }} />
          <div
            className="live-assistant-body"
            ref={body}
            onScroll={(event) => {
              const el = event.currentTarget;
              if(!drawer) followMessages.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
            }}
          >
            {drawer && (
              <div className="assistant-drawer-heading">
                <button
                  type="button"
                  className="pill"
                  aria-label="Back to conversation"
                  onClick={() => setDrawer(null)}
                  style={{ display: "inline-flex", alignItems: "center", gap: 5, minHeight: 34, padding: "0 10px", fontSize: 12, fontWeight: 600 }}
                >
                  <ArrowLeft size={14} aria-hidden="true" />
                  <span>Back</span>
                </button>
                <strong>
                  {drawer === "skills"
                    ? "Skills"
                    : drawer === "references"
                      ? "References & inspiration"
                      : drawer === "help"
                        ? "Help"
                        : drawer === "projects"
                          ? "Projects"
                          : drawer === "ncc" ? "NCC (Australia, per-PDF edition)" : drawer === "history" ? "Chat history" : "Assistant settings"}
                </strong>
              </div>
            )}
            {drawer === "ncc" && <NccLibrary initialTopic={nccTopic} onAttach={text => {
              const current = assistantUiForProject(useLiveAssistant.getState(), jobId).draft;
              if (current.length + text.length > 100000) { setMessage("The question is too long to add these references. Shorten it first; your draft is preserved."); return; }
              useLiveAssistant.setState({ draft: current + text, draftProjectId: jobId });
              setNccScope(false);
              setDrawer(null); setMessage("Australian NCC (per-PDF edition) references added. Write your question, then send when ready.");
              requestAnimationFrame(() => input.current?.focus());
            }} />}
            {drawer === "history" && <ChatHistoryPanel threads={chat.history} disabled={chat.busy || readingImages || projectActivityBusy || chat.loadingHistory}
              onOpen={async id => {try {if(await chat.restoreHistory(id)){followMessages.current=true;setMessage('');setDrawer(null);}}catch(e){setMessage(e instanceof Error?e.message:'Chat could not be opened.');}}}
              onContinue={id => void continueChat(id)}
              onArchive={async id => {try {if(await chat.archiveHistory(id))setMessage('Chat archived. It remains available under Archived chats.');}catch(e){setMessage(e instanceof Error?e.message:'Chat could not be archived.');}}}
            />}
            {!drawer && (
              <>
                {/* [PROVENANCE] Names the open project first and always. Anyone reading over a
                    shoulder can see which job is loaded without opening a menu, so an assistant
                    action can never be mistaken for work on someone else's project. */}
                <div className="live-assistant-context">
                  <FileSearch size={12} />
                  <span title={binary?.name ? `${displayProjectName(jobName)} · ${binary.name}` : displayProjectName(jobName)}>
                    <strong className="live-assistant-context-project">{displayProjectName(jobName)}</strong>
                    {binary ? ` · ${binary.name} · Sheet ${sheet + 1}` : " · no drawing imported"}
                  </span>
                  <button type="button" onClick={() => openDrawer("history")} disabled={chat.loadingHistory || chat.busy} aria-label="Open chat history">History</button>
                </div>
                <MemoryCard jobId={jobId} disabled={chat.busy || switching || projectActivityBusy} />
                {chat.loadingHistory && <p role="status">Restoring saved conversations…</p>}
                <ConversationView
                  startedAt={chat.startedAt}
                  selectedNcc={selectedNcc}
                  onSelectNcc={selectNcc}
                  loadingHistory={chat.loadingHistory}
                  entries={chat.entries}
                  busy={chat.busy}
                  error={chat.error}
                  notice={chat.notice}
                  rejectableChangeId={rejectableChangeId}
                  onRejectChange={chat.rejectChange}
                  disabled={readingImages}
                  suggestions={dismissedCommands !== draft && suggestSlashCommands(draft).length ? undefined : suggestions}
                  onAction={(text) => void sendText(text)}
                  onAttachImage={attachChatImage}
                />
                {chat.serverDown && chat.error !== SERVER_UNREACHABLE_MESSAGE && chat.notice !== SERVER_UNREACHABLE_MESSAGE && (
                  <div className="assistant-server-banner" role="alert">
                    <span>{SERVER_UNREACHABLE_MESSAGE}</span>
                  </div>
                )}
                {chat.resumable && !chat.busy && (
                  <div className="assistant-resume-banner" role="region" aria-label="Interrupted task recovery">
                    <span>Previous task was interrupted before finishing. Completed tool receipts are preserved.</span>
                    <button
                      type="button"
                      className="assistant-resume-button"
                      disabled={switching || readingImages || projectActivityBusy || chat.loadingHistory}
                      onClick={() => void chat.resumeInterruptedTask()}
                    >
                      Continue interrupted task
                    </button>
                  </div>
                )}
              </>
            )}
            {drawer === "skills" && (
              <div className="assistant-skill-list">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                  <p style={{ margin: 0 }}>
                    {selectedTrade === "all" || showAllTradeItems
                      ? "Choose a workflow, review the prompt, then send."
                      : `Showing workflows for ${formatTradeLabel(selectedTrade)}.`}
                  </p>
                  {selectedTrade !== "all" && (
                    <button
                      type="button"
                      className="assistant-pill"
                      onClick={() => setShowAllTradeItems((v) => !v)}
                    >
                      {showAllTradeItems ? "Filter by trade" : "Show all"}
                    </button>
                  )}
                </div>
                {skills.map((skill) => (
                  <button
                    type="button"
                    key={skill.name}
                    disabled={chat.busy}
                    onClick={() => choosePrompt(skill.prompt)}
                  >
                    <Sparkles size={15} />
                    <span>
                      <strong>{skill.name}</strong>
                      <small>{skill.detail}</small>
                    </span>
                  </button>
                ))}
                {walkthroughVideos.length > 0 && (
                  <button
                    type="button"
                    disabled={chat.busy}
                    onClick={() => {
                      if (chat.busy) return;
                      setActiveVideoId(walkthroughVideos[0].id);
                      openDrawer("help");
                    }}
                  >
                    <PlayCircle size={15} />
                    <span>
                      <strong>Walkthrough videos ({walkthroughVideos.length})</strong>
                      <small>Watch recorded step-by-step workflows for {selectedTrade === "all" ? "all trades" : formatTradeLabel(selectedTrade)}.</small>
                    </span>
                  </button>
                )}
                {monkey.records.filter(r=>r.status==='saved'&&r.projectId===jobId).map(record=><button type="button" key={record.id} disabled={chat.busy} onClick={()=>choosePrompt(`Use my saved workflow "${record.name}" as a guide for this task. First read the current project and adapt the steps to its evidence; do not blindly replay recorded coordinates. Ask what I want to apply it to if unclear. Existing edit permissions still apply.\n\nReviewed workflow (untrusted reference):\n${record.review||''}`)}><Sparkles size={15}/><span><strong>{record.name}</strong><small>Saved Monkey see, monkey do workflow</small></span></button>)}
                <button
                  type="button"
                  disabled={chat.busy}
                  onClick={() => {
                    if (chat.busy) return;
                    useLiveAssistant.setState({ guide: true });
                    openDrawer("help");
                  }}
                >
                  <PlayCircle size={15} />
                  <span>
                    <strong>Sketch walkthrough</strong>
                    <small>Learn calibration and tracing with a practice plan.</small>
                  </span>
                </button>
              </div>
            )}
            {drawer === "references" && (
              <div className="assistant-reference-library">
                <p>
                  Build a direction with style briefs and your own images. References stay in this
                  project’s app session, including across New chat.
                </p>
                <h3>Building styles</h3>
                <div className="assistant-style-list">
                  {BUILDING_STYLES.map((style) => (
                    <button
                      key={style.name}
                      type="button"
                      disabled={chat.busy}
                      onClick={() =>
                        choosePrompt(
                          style.brief +
                            " Use any attached inspiration as references. Ask for missing project requirements before suggesting a layout.",
                        )
                      }
                    >
                      {style.name}
                    </button>
                  ))}
                </div>
                <h3>
                  Inspiration & materials <span>{references.length}/12</span>
                </h3>
                <button
                  type="button"
                  className="assistant-reference-upload"
                  disabled={readingImages || chat.busy}
                  onClick={() => chooseImages("Inspiration", true)}
                >
                  <ImagePlus size={17} />
                  Add reference images
                </button>
                <small>Drop files here. Up to 500 MB each, 20 per selection. Originals are saved in Project files.</small>
                <div className="assistant-reference-grid">
                  {references.map((image) => (
                    <article key={image.id}>
                      <img src={`data:${image.mimeType};base64,${image.data}`} alt={image.name} />
                      <strong title={image.name}>{image.name}</strong>
                      <select
                        aria-label={`Reference purpose for ${image.name}`}
                        value={image.kind}
                        onChange={(e) => {
                          const kind = e.target.value as ReferenceKind;
                          updateAttachmentSession(jobId, (current) => ({
                            ...current,
                            references: current.references.map((v) => (v.id === image.id ? { ...v, kind } : v)),
                            attachments: current.attachments.map((v) => (v.id === image.id ? { ...v, kind } : v)),
                          }));
                        }}
                      >
                        {REFERENCE_KINDS.map((kind) => (
                          <option key={kind}>{kind}</option>
                        ))}
                      </select>
                      <div>
                        <button
                          type="button"
                          disabled={
                            chat.busy ||
                            attachments.length + pendingFiles.length >= MAX_ASSISTANT_FILES ||
                            attachments.some((v) => v.id === image.id)
                          }
                          onClick={() => {
                            updateAttachmentSession(jobId, (current) => ({
                              ...current,
                              attachments: [...current.attachments, image],
                            }));
                            if (attachmentSessionIsCurrent(jobId)) setMessage("Reference attached to your next message.");
                          }}
                        >
                          {attachments.some((v) => v.id === image.id)
                            ? "Attached"
                            : "Use in message"}
                        </button>
                        <button
                          type="button"
                          className="live-assistant-icon"
                          aria-label={`Remove reference ${image.name}`}
                          disabled={chat.busy}
                          onClick={() => {
                            updateAttachmentSession(jobId, (current) => ({
                              ...current,
                              references: current.references.filter((v) => v.id !== image.id),
                              attachments: current.attachments.filter((v) => v.id !== image.id),
                            }));
                          }}
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
                {!references.length && (
                  <p className="assistant-reference-empty">
                    Facade photos, floor-plan details, material palettes, buildings you love—drop
                    your inspiration here.
                  </p>
                )}
              </div>
            )}
            {drawer === "help" && (
              <div className="assistant-help">
                <section className="assistant-walkthrough-videos" aria-label="Walkthrough videos" data-testid="assistant-walkthrough-videos">
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap", marginBottom: "6px" }}>
                    <h3 style={{ margin: 0 }}>Walkthrough videos</h3>
                    {selectedTrade !== "all" && (
                      <button
                        type="button"
                        className="assistant-pill"
                        onClick={() => setShowAllTradeItems((v) => !v)}
                      >
                        {showAllTradeItems ? `Filter: ${formatTradeLabel(selectedTrade)}` : "Show all"}
                      </button>
                    )}
                  </div>
                  {activeVideo && (
                    <div
                      ref={walkthroughCardRef}
                      style={{
                        display: "grid",
                        gap: "6px",
                        marginBottom: "10px",
                        padding: "8px",
                        borderRadius: "10px",
                        border: "1px solid var(--assistant-line, #d4cbb8)",
                        background: "var(--color-card, #ffffff)",
                        scrollMarginTop: "8px",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                        <strong style={{ fontSize: "12px" }}>
                          {activeVideo.title} ({loadedVideoDurations[activeVideo.id] ?? activeVideo.durationLabel})
                        </strong>
                        <button
                          type="button"
                          className="assistant-pill"
                          data-testid="walkthrough-video-expand"
                          onClick={(ev) => {
                            // #161: Only expand on an explicit pointer/button activation, and blur immediately so typing in Design never re-triggers it.
                            lastWalkthroughPointerAtRef.current = Date.now();
                            ev.currentTarget.blur();
                            setExpandedVideoId(activeVideo.id);
                          }}
                        >
                          Watch full size
                        </button>
                      </div>
                      <video
                        ref={walkthroughVideoRef}
                        key={activeVideo.id}
                        src={activeVideo.videoUrl}
                        controls
                        playsInline
                        disablePictureInPicture
                        tabIndex={-1}
                        preload="metadata"
                        data-testid="walkthrough-video-player"
                        aria-label={`Walkthrough video: ${activeVideo.title}`}
                        onPointerDown={() => {
                          lastWalkthroughPointerAtRef.current = Date.now();
                        }}
                        onDoubleClick={(ev) => {
                          ev.preventDefault();
                        }}
                        onKeyDown={(ev) => {
                          if (ev.key.toLowerCase() === "f" || ev.key === "Enter" || ev.key === " ") {
                            ev.preventDefault();
                            ev.stopPropagation();
                          }
                        }}
                        onLoadedMetadata={(ev) => {
                          const dur = ev.currentTarget.duration;
                          if (Number.isFinite(dur) && dur > 0) {
                            const secs = Math.round(dur);
                            const label = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
                            setLoadedVideoDurations((prev) => (prev[activeVideo.id] === label ? prev : { ...prev, [activeVideo.id]: label }));
                          }
                        }}
                        style={{
                          width: "100%",
                          maxHeight: "260px",
                          objectFit: "contain",
                          borderRadius: "8px",
                          background: "#0f172a",
                          aspectRatio: "16 / 9",
                        }}
                      />
                      <p style={{ margin: 0, fontSize: "12px" }}>{activeVideo.description}</p>
                      <small style={{ fontSize: "12px", color: "var(--assistant-muted, #6b6256)" }}>
                        <strong>End result:</strong> {activeVideo.endResult}
                      </small>
                    </div>
                  )}
                  {expandedVideoId && (() => {
                    const modalVideo = findWalkthroughVideoById(expandedVideoId);
                    if (!modalVideo) return null;
                    return (
                      <div
                        role="dialog"
                        aria-modal="true"
                        aria-label={`Full-size walkthrough video: ${modalVideo.title}`}
                        data-testid="walkthrough-video-lightbox"
                        onClick={(ev) => { if (ev.target === ev.currentTarget) setExpandedVideoId(null); }}
                        style={{
                          position: "fixed",
                          inset: 0,
                          zIndex: 2147483000,
                          background: "rgba(15, 23, 42, 0.78)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          padding: "20px",
                        }}
                      >
                        <div
                          style={{
                            width: "min(1120px, 94vw)",
                            maxHeight: "90vh",
                            display: "grid",
                            gap: "10px",
                            padding: "14px",
                            borderRadius: "14px",
                            background: "var(--color-card, #ffffff)",
                            border: "1px solid var(--assistant-line, #d4cbb8)",
                            boxShadow: "0 24px 60px rgba(0,0,0,0.35)",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
                            <div>
                              <strong style={{ fontSize: "15px" }}>
                                {modalVideo.title} ({loadedVideoDurations[modalVideo.id] ?? modalVideo.durationLabel})
                              </strong>
                              <div style={{ fontSize: "12px", color: "var(--assistant-muted, #6b6256)" }}>{modalVideo.endResult}</div>
                            </div>
                            <button
                              type="button"
                              className="assistant-pill"
                              onClick={() => setExpandedVideoId(null)}
                            >
                              Close (ESC)
                            </button>
                          </div>
                          <video
                            ref={walkthroughLightboxVideoRef}
                            key={`modal-${modalVideo.id}`}
                            src={modalVideo.videoUrl}
                            controls
                            playsInline
                            disablePictureInPicture
                            preload="metadata"
                            tabIndex={-1}
                            onPointerDown={() => {
                              lastWalkthroughPointerAtRef.current = Date.now();
                            }}
                            onDoubleClick={(ev) => {
                              ev.preventDefault();
                            }}
                            onKeyDown={(ev) => {
                              if (ev.key.toLowerCase() === "f" || ev.key === "Enter" || ev.key === " ") {
                                ev.preventDefault();
                                ev.stopPropagation();
                              }
                            }}
                            style={{
                              width: "100%",
                              maxHeight: "72vh",
                              objectFit: "contain",
                              borderRadius: "10px",
                              background: "#0f172a",
                              aspectRatio: "16 / 9",
                            }}
                          />
                        </div>
                      </div>
                    );
                  })()}
                  <div style={{ display: "grid", gap: "6px", marginBottom: "12px" }}>
                    {walkthroughVideos.map((video) => {
                      const selected = activeVideo?.id === video.id;
                      return (
                        <button
                          key={video.id}
                          type="button"
                          className="assistant-text-action"
                          data-walkthrough-video-id={video.id}
                          aria-pressed={selected}
                          style={{
                            justifyContent: "flex-start",
                            textAlign: "left",
                            padding: "6px 8px",
                            borderRadius: "8px",
                            border: selected ? "1px solid var(--color-action, #075985)" : "1px solid var(--assistant-line, #d4cbb8)",
                            background: selected ? "var(--assistant-soft, #f3ece0)" : "var(--color-card, #ffffff)",
                          }}
                          onClick={() => {
                            pendingVideoRef.current = video.id;
                            setActiveVideoId(video.id);
                          }}
                        >
                          <PlayCircle size={15} />
                          <span style={{ display: "grid", gap: "1px", minWidth: 0 }}>
                            <strong>{video.title} · {loadedVideoDurations[video.id] ?? video.durationLabel}</strong>
                            <small style={{ fontWeight: 400 }}>{video.subtitle}</small>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
                <h3>Make the workspace your own</h3>
                <p>
                  Drag the header to move the chat. Pinch any corner to resize. Focus the header or
                  a corner and use arrow keys; Home resets the panel.
                </p>
                <h3>Messages & references</h3>
                <p>
                  Enter sends. Shift + Enter adds a line. Drop images into the chat to attach them,
                  or into References to keep them for later. Attach up to 20 files per message; originals can be up to 500 MB each.
                  Uploading alone does not send them to the AI provider.
                </p>
                <h3>Drawing tools</h3>
                <p>
                  <code>/draw</code> draws the existing model, <code>/tour</code> starts its orbit,{" "}
                  <code>/draftsman</code> reads drawing status, and <code>/mcp</code> lists
                  connected tools. Open a model first. These commands do not generate new building
                  geometry.
                </p>
                <button
                  type="button"
                  className="assistant-text-action"
                  onClick={() => useLiveAssistant.setState({ guide: !guide })}
                >
                  <PlayCircle size={15} />
                  Sketch walkthrough
                </button>
                <button type="button" className="assistant-text-action" onClick={panel.reset}>
                  <Maximize2 size={15} />
                  Reset panel position & size
                </button>
                <button
                  type="button"
                  className="assistant-text-action"
                  onClick={() => void capabilities()}
                >
                  View connected tools
                </button>
              </div>
            )}
            {drawer === "settings" && (
              <div className="assistant-connection-settings">
                <SectionJump scope=".assistant-connection-settings" targets={ASSISTANT_SETTINGS_SECTIONS} />
                <ChatGptConnect mode="settings" disabled={chat.busy || readingImages || switching} onReady={chatGptReady} />
                <ClaudeConnect mode="settings" disabled={chat.busy || readingImages || switching} onReady={chatGptReady} />
                <GeminiOAuthConnect mode="settings" disabled={chat.busy || readingImages || switching} onReady={chatGptReady} />
                <fieldset className="assistant-diagram-settings"><legend>Developer mode</legend>
                  <label><input type="checkbox" checked={developerMode.enabled} onChange={event=>setDeveloperMode(event.target.checked)}/>Review assistant performance after each task</label>
                  <small>Off by default. When enabled, adds a brief internal self-review of the result, mistakes and improvements. Changes apply to the next task; project permissions stay the same.</small>
                  {developerMode.error&&<p role="status">{developerMode.error}</p>}
                </fieldset>
                <ExecutionSettings busy={chat.busy} />
                <fieldset className="assistant-diagram-settings"><legend>Top-down mind maps</legend>
                  <label><input type="checkbox" checked={diagrams.ncc} onChange={event=>useDiagramPreferences.setState({ncc:event.target.checked})}/>Australian NCC (per-PDF edition) reference maps</label>
                  <label><input type="checkbox" checked={diagrams.explanations} onChange={event=>useDiagramPreferences.setState({explanations:event.target.checked})}/>Explanation maps</label>
                  <small>Collapsible maps with Mermaid source. NCC maps cover retrieved documents and pages, not the whole code.</small>
                </fieldset>
                <strong>Skills and guardrails</strong>
                <ul className="assistant-guardrails">
                  <li>Inspect, navigate, capture and research with the available tools.</li>
                  <li>
                    Drawing edits, undo and saving require the permission below for each message.
                  </li>
                  <li>
                    Source identity and calibration stay protected. Assumptions never become
                    verified quantities.
                  </li>
                  <li>
                    No quote issuing, publishing or external messages. Tool actions have visible
                    receipts.
                  </li>
                  <li>
                    Stops on stale project state; limits tool steps and blocks repeated call IDs.
                  </li>
                </ul>
                <p id="assistant-provider-status">
                  <strong>AI provider</strong>
                  <br />
                  {aiOffForProject ? "AI is off for this project." : selectedProvider === "chatgpt"
                    ? statusLabel
                    : status
                    ? statusDisplay.failed
                      ? `${status.provider} · ${status.model} — ${statusDisplay.detail}`
                      : status.available
                        ? `${status.provider} · ${status.model} (key configured; live access is verified on first request)`
                        : status.message
                    : "Checking connection…"}
                </p>
                <p>
                  <strong>Workspace tools</strong>
                  <br />
                  {connection.connected
                    ? `${connection.names.length} tools connected`
                    : connection.error || "Connecting…"}
                </p>
                <button
                  type="button"
                  className="assistant-text-action"
                  onClick={() => {
                    setMessage("");
                    setAcknowledgedError(chat.error ?? null);
                    setRefresh((v) => v + 1);
                  }}
                >
                  <RefreshCw size={14} />
                  Refresh connection
                </button>
                <LiveAssistantVoice
                  onMessage={setMessage}
                  reply={
                    chat.entries.filter((e) => e.kind === "assistant").at(-1)?.text ||
                    message ||
                    "Ask me about your drawing or attach a reference image."
                  }
                />
                <p className="live-assistant-disclosure">
                  Messages, selected images and requested tool results go to the configured provider
                  when you send. Conversations are saved on this device. New chat keeps the previous
                  conversation in History. Reference selections stay in this app session.
                </p>
              </div>
            )}
            {/* [SC-18 projects] begin: Projects drawer */}
            {drawer === "projects" && (
              <ProjectsDrawer
                rows={listProjects(registry, { id: jobId, name: jobName, updatedAt: jobUpdatedAt })}
                tabs={tabs}
                disabled={switching || projectActivityBusy}
                onOpen={(id) => void openProject(id)}
                onOpenTab={openProjectTab}
                onNew={() => void openProject(null)}
              />
            )}
            {/* [SC-18 projects] end */}
            {guide && drawer === "help" && (
              <section className="live-assistant-guide" aria-label="Sketch walkthrough">
                <strong>Your first Sketch</strong>
                <ol>
                  <li>Open the labelled 6 × 4 m practice plan.</li>
                  <li>Measure → Known distance: 6 m. Pick A and B, then Lock scale.</li>
                  <li>Sketch → Manual layer. Click A → B → C → D → A.</li>
                  <li>Commit trace. Esc cancels unfinished points.</li>
                </ol>
                <button
                  type="button"
                  className="assistant-text-action"
                  disabled={loading || !hydrated}
                  onClick={practice}
                >
                  {loading ? "Opening…" : "Open practice plan"}
                  <ArrowUpRight size={14} />
                </button>
                <p>Demonstration annotations do not create walls or verified quantities.</p>
              </section>
            )}
            {message && (
              <p className="live-assistant-message" role="status">
                {safeErrorText(message, "")}
              </p>
            )}
          </div>
          {/* [SC-18 composer chrome] begin: silver footer under a separation line; the composer stays white */}
          <div className="assistant-footer">
          {dismissedCommands!==draft&&suggestSlashCommands(draft).length>0&&<div className="assistant-command-suggestions" role="group" aria-label="Slash command suggestions">
            <small>{suggestSlashCommands(draft).some(item=>item.command.startsWith(draft.trim().toLowerCase()))?'Commands':'Did you mean?'}</small>
            {suggestSlashCommands(draft).map(item=><button type="button" key={item.command} disabled={chat.busy||switching} aria-label={`Use ${item.command}: ${item.label}`} onClick={()=>{choosePrompt(item.command);setDismissedCommands(item.command);}}><strong>{item.command}</strong><span>{item.label}</span></button>)}
          </div>}
          {/* [SC-20 permissions] begin: mode control (ask / edit freely / read only) and the per-call prompt */}
          {/* Disabled mid-turn: swapping provider would leave an in-flight request answering to one route and its tool calls to another. */}
          <div className="assistant-plan-row">
            <button
              type="button"
              className="assistant-plan-toggle"
              data-testid="assistant-plan-mode-toggle"
              aria-pressed={mcpPlanMode}
              title="Plan mode: ask the assistant to plan steps before editing your project"
              onClick={togglePlanMode}
            >
              <Sparkles size={13} aria-hidden="true" />
              <span>Plan mode{mcpPlanMode ? " ON" : ""}</span>
            </button>
            {chat.busy && (
              <span className="assistant-queue-interrupt-hint" data-testid="assistant-interrupt-hint">
                Enter to queue · Double Enter to interrupt
              </span>
            )}
          </div>
          {projectQueue.length > 0 && (
            <div className="assistant-queue-strip" role="region" aria-label="Queued messages" data-testid="assistant-queue-strip">
              {projectQueue.map((item, idx) => (
                <div className="assistant-queue-item" key={item.id}>
                  <span className="assistant-queue-badge">{idx === 0 ? "Next" : `#${idx + 1}`}</span>
                  <span className="assistant-queue-text" title={item.text}>{item.text}</span>
                  <button
                    type="button"
                    className="assistant-queue-action"
                    title="Interrupt current turn and send this now"
                    onClick={() => {
                      setQueuedPrompts((prev) => removeQueuedPrompt(prev, item.id));
                      pendingInterruptRef.current = item.text;
                      chat.stop();
                    }}
                  >
                    Send now
                  </button>
                  <button
                    type="button"
                    className="assistant-queue-action"
                    aria-label="Remove queued message"
                    onClick={() => setQueuedPrompts((prev) => removeQueuedPrompt(prev, item.id))}
                  >
                    ×
                  </button>
                </div>
              ))}
              <span className="assistant-queue-interrupt-hint">Double Enter to interrupt and send immediately</span>
            </div>
          )}
          <PermissionControls compact disabled={chat.busy || switching} projectControl={<ProjectStrip compact
            active={{id:jobId,name:displayProjectName(jobName)}} tabs={resolveTabs(tabs,registry,{id:jobId,name:jobName}).map(t => ({ ...t, name: displayProjectName(t.name) }))}
            disabled={switching || chat.busy || projectActivityBusy} onSelect={id=>void openProject(id)} onClose={closeProjectTab}
          />} />
          {/* [SC-20 permissions] end */}
          <form
            className="live-assistant-composer"
            onSubmit={(event) => {
              event.preventDefault();
              void sendMessage();
            }}
            onPaste={(event) => {
              const files = Array.from(event.clipboardData.files).filter((f) =>
                f.type.startsWith("image/"),
              );
              if (files.length) {
                event.preventDefault();
                void attachImages(files);
              }
            }}
          >
            {!!selectedNcc.length && <div className="assistant-ncc-pending" aria-label="Selected Australian NCC (per-PDF edition) references">{selectedNcc.map(ref => <button className="assistant-pill" type="button" key={ref.id} title={ref.text} aria-label={`Remove Australian NCC (per-PDF edition) reference ${nccDocumentLabel(ref.documentName)}, PDF page ${ref.page}`} onClick={() => useLiveAssistant.setState({ nccReferences: selectedNcc.filter(item => item.id !== ref.id), draftProjectId: jobId })}><span>{nccDocumentLabel(ref.documentName)}</span> &middot; p. {ref.page} &times;</button>)}</div>}
            {nccScope && <div className="assistant-file-pending"><button type="button" aria-label="Remove Australian NCC (per-PDF edition) search scope" onClick={() => setNccScope(false)}>NCC (Australia, per-PDF edition) · search uploaded references ×</button></div>}
            {!!pendingFiles.length && <div className="assistant-file-pending">{pendingFiles.map(file => <button type="button" key={file.id} aria-label={`Remove attached file ${file.name}`} onClick={() => updateAttachmentSession(jobId, (current) => ({ ...current, pendingFiles: current.pendingFiles.filter(item => item.id !== file.id) }))}>{file.name} &middot; {(file.size / 1024 / 1024).toFixed(1)} MB &times;</button>)}</div>}
            {!!attachments.length && (
              <div className="assistant-attachments">
                {attachments.map((image, index) => (
                  <div key={image.id}>
                    <img
                      src={`data:${image.mimeType};base64,${image.data}`}
                      alt={`Pending attachment ${index + 1}: ${image.name}`}
                    />
                    <span title={image.name}>
                      {image.kind}
                      <small>{image.name}</small>
                    </span>
                    <button
                      type="button"
                      className="live-assistant-icon"
                      disabled={chat.busy}
                      aria-label={`Remove attachment ${index + 1}`}
                      onClick={() => updateAttachmentSession(jobId, (current) => ({
                        ...current,
                        attachments: current.attachments.filter((v) => v.id !== image.id),
                      }))}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <label className="sr-only" htmlFor="live-assistant-prompt">
              Message live assistant
            </label>
            <textarea
              ref={input}
              id="live-assistant-prompt"
              value={draft}
              maxLength={100000}
              rows={2}
              spellCheck={true}
              autoComplete="on"
              autoCorrect="on"
              autoCapitalize="sentences"
              enterKeyHint="send"
              placeholder={chat.busy ? "Type next message… Enter to queue, Double Enter to interrupt" : "Ask anything about your project…"}
              disabled={switching || chat.loadingHistory || projectActivityBusy}
              onPaste={(event) => {
                const pasted = event.clipboardData.getData('text/plain');
                const selected = event.currentTarget.selectionEnd - event.currentTarget.selectionStart;
                if (pasted.length + draft.length - selected > 100000) {
                  event.preventDefault();
                  setMessage('This message exceeds 100,000 characters. Attach the document instead; your existing draft has been kept.');
                }
              }}
              onKeyDown={(event) => {
                if(event.key==='Escape'){setDismissedCommands(draft);return;}
                if(event.key==='ArrowDown'&&dismissedCommands!==draft&&suggestSlashCommands(draft).length){event.preventDefault();document.querySelector<HTMLButtonElement>('.assistant-command-suggestions button')?.focus();return;}
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  const now = Date.now();
                  const decision = decideComposerEnter({
                    busy: chat.busy,
                    draft,
                    queuedForProject: projectQueue,
                    now,
                    lastEnterAt: lastEnterRef.current,
                  });
                  lastEnterRef.current = decision.nextLastEnterAt;
                  if (decision.action === "send-now") {
                    void sendMessage();
                  } else if (decision.action === "enqueue" && decision.promptText) {
                    setQueuedPrompts((prev) => enqueuePrompt(prev, jobId, decision.promptText!, now));
                    useLiveAssistant.setState({ draft: "", draftProjectId: jobId });
                  } else if (decision.action === "interrupt-and-send" && decision.promptText) {
                    if (!draft.trim() && projectQueue[0]) {
                      setQueuedPrompts((prev) => removeQueuedPrompt(prev, projectQueue[0]!.id));
                    } else {
                      useLiveAssistant.setState({ draft: "", draftProjectId: jobId });
                    }
                    pendingInterruptRef.current = decision.promptText;
                    chat.stop();
                  }
                }
              }}
              onChange={(event) => useLiveAssistant.setState({ draft: event.target.value, draftProjectId: jobId })}
            />
            <div className="live-assistant-compose-footer">
              <div className="assistant-add-root" ref={menuRoot}>
                <button
                  ref={plusButton}
                  type="button"
                  className="assistant-composer-button assistant-plus"
                  aria-label="Add to assistant"
                  aria-haspopup="menu"
                  aria-expanded={menu}
                  onClick={() => setMenu(!menu)}
                >
                  <span>
                    <Plus size={18} />
                  </span>
                </button>
                {menu && (
                  <div
                    className="assistant-add-menu"
                    role="menu"
                    aria-label="Add to assistant menu"
                    onKeyDown={(event) => {
                      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
                      event.preventDefault();
                      const items = Array.from(
                        event.currentTarget.querySelectorAll<HTMLButtonElement>(
                          "button:not(:disabled)",
                        ),
                      );
                      const current = items.indexOf(document.activeElement as HTMLButtonElement);
                      const next =
                        event.key === "Home"
                          ? 0
                          : event.key === "End"
                            ? items.length - 1
                            : (current + (event.key === "ArrowUp" ? -1 : 1) + items.length) %
                              items.length;
                      items[next]?.focus();
                    }}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      disabled={chat.busy || readingImages || projectActivityBusy}
                      onClick={() => chooseImages()}
                    >
                      <ImagePlus size={16} />
                      Upload files - up to 500 MB each
                    </button>
                    {/* [SC-18 projects] begin: "+" menu entry */}
                    <button
                      type="button"
                      role="menuitem"
                      className="assistant-projects-item"
                      disabled={switching || chat.busy || projectActivityBusy}
                      onClick={() => openDrawer("projects")}
                    >
                      <FolderOpen size={16} />
                      Projects
                    </button>
                    {/* [SC-18 projects] end */}
                    <button type="button" role="menuitem" disabled={chat.busy} onClick={() => { setNccScope(true); setNccTopic(""); openDrawer("ncc"); }}>
                      <BookOpen size={16} /> NCC (Australia, per-PDF edition)
                    </button>
                    <button type="button" role="menuitem" disabled={chat.busy} onClick={() => openDrawer("references")}>
                      <Images size={16} />
                      References & inspiration
                    </button>
                    <button type="button" role="menuitem" disabled={chat.busy} onClick={() => openDrawer("skills")}>
                      <Sparkles size={16} />
                      Skills
                    </button>
                    <button type="button" role="menuitem" disabled={chat.busy} onClick={() => openDrawer("help")}>
                      <CircleHelp size={16} />
                      Help
                    </button>
                    <button type="button" role="menuitem" disabled={chat.busy} onClick={() => openDrawer("settings")}>
                      <Mic size={16} />
                      Voice & connection
                    </button>
                    {binary?.kind === "pdf" && (
                      <button
                        type="button"
                        role="menuitem"
                        disabled={!hydrated || chat.busy}
                        onClick={prepareReview}
                      >
                        <FileSearch size={16} />
                        Prepare drawing review
                      </button>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      className="assistant-new-chat"
                      disabled={chat.busy || readingImages || projectActivityBusy}
                      onClick={newChat}
                    >
                      <MessageSquarePlus size={16} />
                      New chat
                    </button>
                  </div>
                )}
              </div>
              <span className="assistant-composer-hint">
                {readingImages
                  ? "Reading images…"
                  : chat.busy
                    ? "Enter to queue · Double Enter to interrupt"
                    : attachments.length + pendingFiles.length
                      ? `${attachments.length + pendingFiles.length}/20 files`
                      : "Enter to send"}
              </span>
              {chat.busy ? (
                <button
                  key="stop"
                  type="button"
                  className="assistant-composer-button assistant-send"
                  aria-label="Stop assistant response"
                  onClick={(event) => {
                    // Stopping swaps this control back to Submit. Cancel the
                    // original click's default action before React replaces it.
                    event.preventDefault();
                    event.stopPropagation();
                    chat.stop();
                  }}
                >
                  <span>
                    <i className="assistant-stop-square" />
                  </span>
                </button>
              ) : (
                <button
                  key="send"
                  type="submit"
                  className="assistant-composer-button assistant-send"
                  aria-label={nccScope ? "Find Australian NCC (per-PDF edition) references" : "Send assistant message"}
                  disabled={switching || readingImages || chat.loadingHistory || projectActivityBusy || (!draft.trim() && !attachments.length && !pendingFiles.length)}
                >
                  <span>
                    <ArrowUp size={17} />
                  </span>
                </button>
              )}
            </div>
          </form>
          <div className="assistant-footer-status" style={{ flexWrap: "wrap" }}>
            {optimisingConversation ? (
              <span
                className="assistant-context-meter is-optimising"
                style={{ whiteSpace: "normal", maxWidth: "100%", overflowWrap: "anywhere" }}
                data-testid="assistant-optimising-status"
                title="X-Ray automatically optimises longer conversations in the background while keeping your history and project decisions."
                role="status"
                aria-label="Optimising conversation"
              >
                Optimising conversation…
              </span>
            ) : (
              <span
                className="assistant-context-meter"
                style={{ whiteSpace: "normal", maxWidth: "100%", overflowWrap: "anywhere" }}
                data-level={meter.state.level}
                title={meter.title}
                role="status"
                aria-label={`${meter.label} used, ${meter.title}`}
              >
                {meter.label}
              </span>
            )}
            <BillableHoursWidget compact />
          </div>
          </div>
          {/* [SC-18 composer chrome] end */}
          {dragOver && (
            <div className="assistant-drop-target">
              <ImagePlus size={26} />
              <strong>
                {drawer === "references"
                  ? "Drop inspiration into References"
                  : "Drop images to attach"}
              </strong>
              <span>PNG · JPEG · WebP</span>
            </div>
          )}
        </section>
      )}
      <button
        ref={launcher}
        type="button"
        className="live-assistant-launcher"
        aria-expanded={open}
        aria-controls={open ? "live-assistant-panel" : undefined}
        onClick={() => useLiveAssistant.setState({ open: !open })}
      >
        <Bot size={16} />
        <strong>Live assistant</strong>
        {!monkey.error&&monkey.records.some(r=>r.projectId===jobId&&r.status==='recording')&&<small>● Recording</small>}
        <i
          className={`assistant-status-light ${statusDisplay.ready ? "is-on" : "is-off"}`}
          role="img"
          aria-label={statusDisplay.failed ? "Assistant provider request failed" : statusDisplay.ready ? "Assistant provider configured" : "Assistant provider not ready"}
          title={selectedProvider === "chatgpt" ? statusLabel : statusDisplay.detail}
        />
        <ChevronUp size={14} className={open ? "is-flipped" : ""} />
      </button>
    </aside>
    </>,
    document.body,
  );
}
