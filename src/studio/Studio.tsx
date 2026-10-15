import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Box, FileText, FileUp, MessageSquareText, Ruler, Send, X } from "lucide-react";
import { pickAndRunTakeoff } from "./engine";
import { useStudio, type Pane } from "./store";
import { buildLoopletQuoteLines, pushToLoopletCrm } from "./crmBridge";
import { handleStudioKeyDown, shouldIgnoreShortcuts } from "./shortcuts";
import { engineScaleForSheet, sheetsMissingScale } from "./scale";
import {
  TIER_LABEL,
  displayUnit,
  evidencePages,
  groupByTrade,
  parseTakeoff,
  resolveEvidence,
  summarizeTakeoff,
  type EngineQuantity,
  type Tier,
  type TakeoffView,
} from "./takeoffResult";
import { askStudioAssistant, type AssistantMessage } from "./assistant";
import { SourceDrawingViewer } from "./SourceDrawingViewer";
import { loadSourceBuildingForFile, type SourceBuildingObject } from "./sourceBuilding";
import { startStudioPersistence } from "./projectPersistence";
import type { ModelSelection } from "./store";
import type { PresentationPart } from "./sourceModel";

const SourceModelViewer = lazy(() =>
  import("./SourceModelViewer").then((module) => ({ default: module.SourceModelViewer })),
);
const SourceBuildingViewer = lazy(() =>
  import("./SourceBuildingViewer").then((module) => ({ default: module.SourceBuildingViewer })),
);

const PANES: { id: Pane; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "sheets", label: "Sheets" },
  { id: "takeoff", label: "Takeoff" },
  { id: "measure", label: "Measure" },
  { id: "sketch", label: "Sketch" },
  { id: "components", label: "Components" },
  { id: "model", label: "Model" },
  { id: "review", label: "Review" },
  { id: "cost", label: "Cost" },
  { id: "proof", label: "Proof" },
];

export function Studio() {
  const s = useStudio();
  const engineReviewCount = useMemo(() => parseTakeoff(s.takeoff)?.review.length ?? 0, [s.takeoff]);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [mobileRightOpen, setMobileRightOpen] = useState(false);
  useEffect(() => {
    let active = true;
    void startStudioPersistence()
      .catch(() => undefined)
      .finally(() => { if (active) setWorkspaceReady(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!s.sourceFile) {
      s.setSourceBuilding(null);
      return () => { active = false; };
    }
    void loadSourceBuildingForFile(s.sourceFile)
      .then((building) => { if (active) s.setSourceBuilding(building); })
      .catch(() => { if (active) s.setSourceBuilding(null); });
    return () => { active = false; };
  }, [s.sourceFile, s.setSourceBuilding]);
  // Global keyboard shortcuts for tool switching and navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (shouldIgnoreShortcuts(document.activeElement)) {
        return;
      }
      handleStudioKeyDown(
        e,
        {
          setPane: s.setPane,
          setTool: s.setTool,
          toggleSnapping: s.toggleSnapping,
          clearPending: s.clearPending,
          commitPending: s.commitPending,
          pendingLength: s.pending.length,
        },
        PANES,
      );
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [s]);

  async function openPlan() {
    try {
      const r = await pickAndRunTakeoff();
      if (r.name) s.setPlan(r.name, r.takeoff, r.model, r.sourcePreviewUrl, r.note, r.sourceFile, r.viewMap);
    } catch (err) {
      s.setPlan(
        s.planName ?? "",
        null,
        null,
        null,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  return (
    <div className="studio-app relative flex h-dvh flex-col bg-bg text-ink" aria-busy={!workspaceReady}>
      <header className="studio-header flex items-center gap-2.5 border-b border-line bg-header px-3 py-2">
        <div className="studio-brand flex min-w-0 items-center gap-2 font-mono text-[11px] tracking-[0.12em]">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-navy text-[10px] text-paper">
            XR
          </span>
          <span className="hidden truncate sm:inline">X-RAY BY LOOPLET</span>
        </div>
        <nav className="studio-nav flex flex-1 justify-center gap-0.5" aria-label="Panes">
          {PANES.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`pane-tab ${s.pane === p.id ? "active" : ""}`}
              onClick={() => s.setPane(p.id)}
            >
              {p.label}
            </button>
          ))}
        </nav>
        <div className="studio-actions ml-auto flex items-center gap-2">
          <button
            type="button"
            className="pill mobile-rail-trigger"
            aria-pressed={mobileLeftOpen}
            onClick={() => {
              setChatOpen(false);
              setMobileRightOpen(false);
              setMobileLeftOpen((open) => !open);
            }}
          >
            Pages
          </button>
          <button
            type="button"
            className="pill mobile-rail-trigger"
            aria-pressed={mobileRightOpen}
            onClick={() => {
              setChatOpen(false);
              if (s.rightCollapsed) s.toggle("rightCollapsed");
              setMobileLeftOpen(false);
              setMobileRightOpen((open) => !open);
            }}
          >
            Details
          </button>
          <button
            type="button"
            className="pill studio-chat-trigger"
            aria-haspopup="dialog"
            aria-expanded={chatOpen}
            onClick={() => {
              setMobileLeftOpen(false);
              setMobileRightOpen(false);
              setChatOpen((open) => !open);
            }}
          >
            <MessageSquareText size={15} aria-hidden="true" />
            <span>AI chat</span>
          </button>
          <button
            type="button"
            className="pill"
            aria-pressed={s.capsOpen}
            onClick={() => s.toggle("capsOpen")}
          >
            Capabilities
          </button>
          <button type="button" className="pill-dark" onClick={() => void openPlan()}>
            Open plan
          </button>
        </div>
      </header>

      <div
        className={`studio-grid grid min-h-0 flex-1 ${s.rightCollapsed ? "grid-cols-[168px_minmax(0,1fr)_34px]" : "grid-cols-[168px_minmax(0,1fr)_260px]"}`}
        data-lifted={s.lifted}
        data-right-collapsed={s.rightCollapsed}
        data-mobile-left-open={mobileLeftOpen}
        data-mobile-right-open={mobileRightOpen}
      >
        {(mobileLeftOpen || mobileRightOpen) && (
          <button
            className="mobile-rail-backdrop"
            type="button"
            aria-label="Close side panel"
            onClick={() => {
              setMobileLeftOpen(false);
              setMobileRightOpen(false);
            }}
          />
        )}
        <aside
          className="studio-left-rail overflow-auto border-r border-line p-3"
          aria-label="Project information, plan pages and evidence layers"
        >
          <ProjectInfo />
          <h2 className="kicker mb-2">
            Plan pages <span className="float-right">{pageCount(s.takeoff, s.sourcePageCount) || "—"}</span>
          </h2>
          <div className="mb-2 flex gap-1">
            <button type="button" className="pill" onClick={() => void openPlan()}>
              Open plan
            </button>
            <button type="button" className="pill" onClick={() => s.setSheet(0)}>
              First page
            </button>
          </div>
          {Array.from({ length: pageCount(s.takeoff, s.sourcePageCount) }, (_, page) => (
            <button
              key={page}
              type="button"
              className={`sheet-btn ${s.sheet === page ? "active" : ""}`}
              onClick={() => s.setSheet(page)}
            >
              Page {String(page + 1).padStart(2, "0")}
            </button>
          ))}
          {pageCount(s.takeoff, s.sourcePageCount) === 0 && (
            <p className="rounded-lg bg-card px-3 py-2 text-muted">No plan pages loaded.</p>
          )}
          <h2 className="kicker mt-4">
            Evidence layers <span className="float-right">Live</span>
          </h2>
          <p className="mt-2 flex justify-between text-muted">
            Measurements{" "}
            <b className="text-ink">{s.markups.filter((m) => m.kind !== "sketch").length}</b>
          </p>
          <p className="flex justify-between text-muted">
            Takeoff evidence <b className="text-ink">{s.markups.length}</b>
          </p>
          <p className="flex justify-between text-muted">
            Review flags <b className="text-ink">{sheetsMissingScale(s.markups, s.scaleBySheet).length + engineReviewCount}</b>
          </p>
        </aside>

        <section
          className={`studio-workspace relative flex min-w-0 flex-col gap-2.5 ${s.lifted ? "overflow-hidden p-0" : "overflow-hidden p-3"}`}
        >
          <WorkspaceHeading pane={s.pane} planName={s.planName} />
          <div
            className={`studio-pane-content flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 ${s.lifted ? "overflow-hidden" : "overflow-auto"}`}
          >
            {s.pane === "overview" && <Overview onOpenPlan={() => void openPlan()} />}
            {s.pane === "sheets" && <SheetsPane />}
            {s.pane === "takeoff" && <TakeoffPane />}
            {s.pane === "measure" && <MeasurePane />}
            {s.pane === "sketch" && <SketchPane />}
            {s.pane === "components" && <ComponentsPane />}
            {s.pane === "model" && <ModelPane />}
            {s.pane === "review" && <ReviewPane />}
            {s.pane === "cost" && <CostPane />}
            {s.pane === "proof" && <ProofPane />}
          </div>
          {chatOpen && <AssistantChat onClose={() => setChatOpen(false)} />}
        </section>

        {s.rightCollapsed ? (
          <div className="studio-rail-reopen border-l border-line p-1.5">
            <button
              type="button"
              className="rail-reopen-button"
              aria-label="Expand readiness rail"
              onClick={() => s.toggle("rightCollapsed")}
            >
              ‹
            </button>
          </div>
        ) : (
          <RightRail />
        )}
      </div>

      <footer className="studio-footer flex flex-wrap gap-3.5 border-t border-line px-3 py-1.5 font-mono text-[10px] tracking-wider text-muted">
        <span>Mode {s.pane} readiness</span>
        <span>
          Page {pageCount(s.takeoff, s.sourcePageCount) ? Math.min(s.sheet + 1, pageCount(s.takeoff, s.sourcePageCount)) : "—"} /{" "}
          {pageCount(s.takeoff, s.sourcePageCount) || "—"}
        </span>
        <span>Markups {s.markups.length}</span>
        <span>Evidence-first — quantities never re-derived here</span>
        <span>{s.planName ?? "no plan"}</span>
      </footer>

      {s.capsOpen && <Capabilities onClose={() => s.toggle("capsOpen")} />}
      {!workspaceReady && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-bg/90 text-sm text-muted" role="status">
          Restoring this device’s X-Ray workspace…
        </div>
      )}
    </div>
  );
}

function WorkspaceHeading({ pane, planName }: { pane: Pane; planName: string | null }) {
  const title = PANES.find((item) => item.id === pane)?.label ?? "Studio";
  const descriptor: Record<Pane, string> = {
    overview: "Evidence-first takeoff",
    sheets: `Source pages${planName ? ` · ${planName}` : " · no plan loaded"}`,
    takeoff: "Engine quantities, confidence and the evidence behind each",
    measure: "Set scale, then measure length, area, or count",
    sketch: "Manual traces stay separate from takeoff quantities",
    components: "Open-ended trades, grounded in the sheet",
    model: "Source-linked model · no sample geometry",
    review: "Flags from missing or unconfirmed evidence",
    cost: "Engine quantities and measured markups, staged unpriced",
    proof: "Export the evidence behind this takeoff",
  };

  return (
    <div className="workspace-heading flex items-end justify-between gap-4">
      <div className="min-w-0">
        <div className="kicker">X-Ray studio / {title}</div>
        <p className="mt-1 truncate text-muted">{descriptor[pane]}</p>
      </div>
      <span className="hidden shrink-0 font-mono text-[10px] tracking-[0.14em] text-muted xl:block">
        SOURCE LINKED · REVIEWABLE
      </span>
    </div>
  );
}

function ProjectInfo() {
  const s = useStudio();
  const pages = pageCount(s.takeoff, s.sourcePageCount);
  const extension = s.planName?.split(".").pop()?.toUpperCase();
  const pageLabel = pages ? `${pages} ${pages === 1 ? "page" : "pages"}` : "Pages pending";
  return (
    <section className="project-info" aria-label="Current project">
      <div className="project-info-top">
        <span className="kicker">Project</span>
        <span className={`project-status ${s.planName ? "loaded" : "empty"}`}>
          <span aria-hidden="true" />
          {s.planName ? "Loaded" : "No plan"}
        </span>
      </div>
      <h2 title={s.planName ?? undefined}>{s.planName ?? "Start a project"}</h2>
      <p>
        {s.planName
          ? `${extension || "SOURCE"} · ${pageLabel}`
          : "Open a PDF, DXF, SVG, or IFC plan to see project details here."}
      </p>
      {s.planName && <small>{s.engineNote}</small>}
    </section>
  );
}

function AssistantChat({ onClose }: { onClose: () => void }) {
  const s = useStudio();
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const counts = {
    planLoaded: Boolean(s.planName),
    page: s.sheet + 1,
    pageCount: pageCount(s.takeoff, s.sourcePageCount),
    entityCount: recordArray(s.takeoff, "entities").length,
    componentCount: s.model?.objects.length ?? 0,
    markupCount: s.markups.length,
  };

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages, busy, error]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    const previous = messages;
    const conversation = [...previous, { role: "user" as const, content }].slice(-10);
    setMessages(conversation);
    setDraft("");
    setError(null);
    setBusy(true);
    try {
      const result = await askStudioAssistant({
        data: { messages: conversation, context: counts },
      });
      if (!result.ok) throw new Error(result.error);
      setMessages((current) =>
        [...current, { role: "assistant" as const, content: result.text }].slice(-10),
      );
    } catch {
      setMessages(previous);
      setDraft(content);
      setError("I couldn't reach AI chat. Check that the assistant is available, then try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="assistant-chat"
      role="dialog"
      aria-modal="false"
      aria-labelledby="assistant-chat-title"
    >
      <header className="assistant-chat-header">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="assistant-chat-mark">
            <MessageSquareText size={16} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id="assistant-chat-title">AI chat</h2>
            <p>For this takeoff</p>
          </div>
        </div>
        <button className="chat-close" type="button" onClick={onClose} aria-label="Close AI chat">
          <X size={17} />
        </button>
      </header>
      <div className="assistant-chat-privacy">
        Uses visible takeoff counts and your messages. The plan file and drawing are not sent.
      </div>
      <div className="assistant-chat-messages" aria-live="polite" aria-relevant="additions text">
        {messages.length === 0 ? (
          <div className="assistant-chat-welcome">
            <span className="kicker">X-RAY ASSISTANT</span>
            <h3>What would you like to understand?</h3>
            <p>
              I can explain the current takeoff state and help you navigate the evidence. Quantities
              remain tied to X-Ray’s source and measurements.
            </p>
            <div className="assistant-prompts">
              {[
                "Explain the current model status",
                "What evidence is still missing?",
                "How do I measure an area?",
              ].map((prompt) => (
                <button key={prompt} type="button" onClick={() => setDraft(prompt)}>
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message, index) => (
            <div className={`assistant-message ${message.role}`} key={`${message.role}-${index}`}>
              <span className="assistant-message-role">
                {message.role === "user" ? "You" : "Assistant"}
              </span>
              <p>{message.content}</p>
            </div>
          ))
        )}
        {busy && (
          <div className="assistant-thinking" role="status">
            Thinking…
          </div>
        )}
        {error && (
          <p className="assistant-chat-error" role="alert">
            {error}
          </p>
        )}
        <div ref={endRef} />
      </div>
      <form
        className="assistant-chat-composer"
        onSubmit={(event) => {
          event.preventDefault();
          void send(draft);
        }}
      >
        <textarea
          rows={2}
          maxLength={1400}
          aria-label="Message the X-Ray assistant"
          placeholder="Ask about this takeoff…"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void send(draft);
            }
          }}
        />
        <button type="submit" disabled={!draft.trim() || busy} aria-label="Send message">
          <Send size={16} />
        </button>
      </form>
      <div className="assistant-chat-footnote">
        AI answers can be wrong. Verify quantities against source evidence.
      </div>
    </section>
  );
}

function Stat({ k, v, n }: { k: string; v: string; n: string }) {
  return (
    <div className="studio-stat rounded-2xl bg-card px-3.5 py-3">
      <div className="kicker">{k}</div>
      <b className="mt-1 block text-[28px] tracking-tight">{v}</b>
      <small className="text-muted">{n}</small>
    </div>
  );
}

function Overview({ onOpenPlan }: { onOpenPlan: () => void }) {
  const s = useStudio();
  const entities = recordArray(s.takeoff, "entities");
  const modelParts = s.sourceBuilding?.objects.length ?? s.model?.objects.length ?? 0;
  const hasPlan = Boolean(s.planName);
  const extension = s.planName?.split(".").pop()?.toLowerCase();
  return (
    <>
      <p className="max-w-prose text-muted">
        Source evidence and deterministic quantities stay connected to the plan. Open the drawing
        here, then use the other panes for measuring, reviewing, costing, and proof.
      </p>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Stat k="Plan source" v={s.planName ? "Loaded" : "None"} n={s.engineNote} />
        <Stat
          k="Extracted entities"
          v={String(entities.length)}
          n="From the deterministic takeoff"
        />
        <Stat
          k="Manual geometry"
          v={String(s.markups.length)}
          n="Measured lines, areas and markers"
        />
        <Stat
          k={s.sourceBuilding ? "Interactive model parts" : "Placed components"}
          v={String(modelParts)}
          n={s.sourceBuilding ? "Source-bound visual reconstruction · approximate" : "Source-linked CAD/IFC instances"}
        />
      </div>
      {hasPlan && s.sourceBuilding ? (
        <SourceBuildingStage />
      ) : hasPlan && (extension === "pdf" || extension === "svg" || s.viewMap) ? (
        <SourceDrawingPane />
      ) : hasPlan && modelParts > 0 ? (
        <ModelViewer model={s.model} planName={s.planName} />
      ) : hasPlan ? (
        <SourceDrawingPane />
      ) : (
        <section className="flex min-h-[360px] flex-[1_0_auto] flex-col items-center justify-center rounded-[18px] border border-dashed border-line bg-card px-6 py-10 text-center">
          <div className="grid size-12 place-items-center rounded-full bg-[#e7e2d5] text-ink">
            <FileUp size={21} aria-hidden="true" />
          </div>
          <p className="kicker mt-4">Start with your source</p>
          <h2 className="mt-2 text-xl font-semibold tracking-tight">Bring a drawing into X-Ray</h2>
          <p className="mt-2 max-w-lg text-sm text-muted">
            Open a PDF, DXF, SVG, or IFC. The workspace will show the original source page, then keep
            measurements, component instances, costs, and review evidence connected to it.
          </p>
          <button type="button" className="pill-dark mt-5 inline-flex items-center gap-2" onClick={onOpenPlan}>
            <FileUp size={15} aria-hidden="true" /> Open a plan
          </button>
          <div className="mt-7 grid w-full max-w-3xl grid-cols-1 gap-2 text-left sm:grid-cols-3">
            {[
              { title: "Sheets", detail: "Browse the original pages", pane: "sheets" as const },
              { title: "Measure", detail: "Calibrate and mark quantities", pane: "measure" as const },
              { title: "Model", detail: "Inspect placed CAD / IFC parts", pane: "model" as const },
            ].map((item) => (
              <button key={item.pane} type="button" className="rounded-xl border border-line bg-white/70 p-3 text-left transition hover:border-ink/30" onClick={() => s.setPane(item.pane)}>
                <span className="flex items-center gap-2 text-sm font-medium">
                  {item.pane === "sheets" ? <FileText size={15} aria-hidden="true" /> : item.pane === "measure" ? <Ruler size={15} aria-hidden="true" /> : <Box size={15} aria-hidden="true" />}
                  {item.title}
                </span>
                <span className="mt-1 block pl-[23px] text-xs text-muted">{item.detail}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function SheetsPane() {
  const s = useStudio();
  return (
    <>
      <p className="text-muted">
        Page {s.sheet + 1} from the selected source. Original PDF and SVG files open in their native
        viewer.
      </p>
      <SourceDrawingPane />
    </>
  );
}

function SourceDrawingPane() {
  const s = useStudio();
  const extension = s.planName?.split(".").pop()?.toLowerCase() ?? "";
  const page = Math.min(s.sheet + 1, Math.max(1, pageCount(s.takeoff, s.sourcePageCount)));
  if (!s.planName) {
    return (
      <div className="grid min-h-[320px] flex-1 place-items-center rounded-[18px] border border-dashed border-line bg-card p-8 text-center text-muted">
        Open a plan to view its original pages here.
      </div>
    );
  }
  if (!s.sourcePreviewUrl) {
    return (
      <div className="grid min-h-[320px] flex-1 place-items-center rounded-[18px] border border-line bg-card p-8 text-center">
        <div>
          <p className="font-medium">{s.planName}</p>
          <p className="mt-2 text-muted">
            The source is loaded in the desktop engine. Its page preview is unavailable in this
            view.
          </p>
        </div>
      </div>
    );
  }
  if (s.viewMap) {
    return <SourceDrawingViewer url={s.sourcePreviewUrl} page={page} pageName={s.planName} kind="pdf" />;
  }
  if (extension === "pdf" || extension === "svg") {
    return <SourceDrawingViewer url={s.sourcePreviewUrl} page={page} pageName={s.planName} kind={extension} />;
  }
  return (
    <div className="grid min-h-[320px] flex-1 place-items-center rounded-[18px] border border-line bg-card p-8 text-center">
      <div>
        <p className="font-medium">{s.planName}</p>
        <p className="mt-2 text-muted">
          This source format has no built-in page viewer here. Use Model to orbit and inspect any
          placed CAD/IFC components.
        </p>
      </div>
    </div>
  );
}

function pageCount(takeoff: unknown | null, fallback = 0): number {
  const document =
    takeoff && typeof takeoff === "object" ? (takeoff as { document?: unknown }).document : null;
  if (!document || typeof document !== "object") return fallback;
  const pages = (document as { pages?: unknown }).pages;
  return Array.isArray(pages) ? pages.length : fallback;
}

function recordArray(value: unknown, key: string): unknown[] {
  if (!value || typeof value !== "object") return [];
  const candidate = (value as Record<string, unknown>)[key];
  return Array.isArray(candidate) ? candidate : [];
}

function ModelViewer({
  model,
  planName,
}: {
  model: import("./sourceModel").PresentationModel | null;
  planName: string | null;
}) {
  const s = useStudio();
  return (
    <Suspense
      fallback={
        <div className="grid min-h-[320px] flex-1 place-items-center rounded-[18px] border border-line bg-card text-muted">
          Loading interactive model…
        </div>
      }
    >
      <SourceModelViewer
        model={model}
        planName={planName}
        selectedId={s.selectedModelPart?.id ?? null}
        onSelect={(part) => s.setSelectedModelPart(selectionFromPresentationPart(part))}
      />
    </Suspense>
  );
}

function SourceBuildingStage() {
  const s = useStudio();
  if (!s.sourceBuilding) return null;
  return (
    <Suspense fallback={<div className="grid min-h-[380px] flex-1 place-items-center rounded-[18px] border border-line bg-card text-sm text-muted">Loading the source-bound model…</div>}>
      <SourceBuildingViewer
        building={s.sourceBuilding}
        planName={s.planName}
        selectedId={s.selectedModelPart?.id ?? null}
        showRoof={s.showRoof}
        onToggleRoof={() => s.toggle("showRoof")}
        onSelect={s.setSelectedModelPart}
      />
    </Suspense>
  );
}

function selectionFromPresentationPart(part: PresentationPart): ModelSelection {
  const details = [
    { label: "Trade", value: part.trade || "Unassigned" },
    { label: "Height", value: part.heightTier === "given" ? "Given by source" : "Assumed for display · needs review" },
    { label: "Layer", value: part.source.layer || "Unspecified" },
    { label: "Source path", value: part.source.path.join(" / ") || part.source.id },
    ...Object.entries(part.source.attributes).map(([label, value]) => ({ label, value: typeof value === "string" ? value : JSON.stringify(value) })),
  ];
  return { id: part.nodeId, name: part.type, category: part.type, details, evidence: [] };
}

function selectionForSourceBuilding(part: SourceBuildingObject): ModelSelection {
  const material = part.material;
  return {
    id: part.id,
    name: part.label,
    category: part.category,
    details: [
      { label: "Material", value: material },
      { label: "Evidence", value: part.evidenceState },
      { label: "Triangles", value: String(part.indices.length / 3) },
    ],
    evidence: part.sourceRefs.map((reference) => ({
      page: reference.page,
      evidenceState: reference.evidenceState,
      note: reference.note,
    })),
  };
}

function TierBadge({ tier }: { tier: Tier }) {
  const tone =
    tier === "reconciled"
      ? "bg-emerald-100 text-emerald-900"
      : tier === "single-source"
        ? "bg-amber-100 text-amber-900"
        : "bg-red-100 text-red-900";
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${tone}`}>{TIER_LABEL[tier]}</span>;
}

function formatQty(qty: number, unit: string) {
  return unit === "ea" ? String(Math.round(qty)) : qty.toFixed(2);
}

function TakeoffPane() {
  const s = useStudio();
  const view = useMemo(() => parseTakeoff(s.takeoff, s.viewMap), [s.takeoff, s.viewMap]);
  const [openId, setOpenId] = useState<string | null>(null);

  if (!view) {
    return (
      <p className="rounded-2xl bg-card px-4 py-3 text-muted">
        {s.planName
          ? `The engine produced no quantities for ${s.planName}. ${s.engineNote} Use Measure to take quantities off the drawing by hand.`
          : "Open a PDF, DXF, SVG or IFC plan and the engine's quantities, checks and evidence appear here."}
      </p>
    );
  }

  const summary = summarizeTakeoff(view);
  const highlightPages = s.highlight ? [...new Set(s.highlight.boxes.map((box) => box.page))].sort((x, y) => x - y) : [];

  function showEvidence(label: string, ids: string[]) {
    const boxes = resolveEvidence(view as TakeoffView, ids);
    if (boxes.length === 0) return;
    s.setHighlight({ label, boxes: boxes.map((b) => ({ page: b.page, bbox: b.bbox, raw: b.raw })) });
    const pages = evidencePages(boxes);
    if (pages.length > 0 && !pages.includes(s.sheet)) s.setSheet(pages[0]);
  }

  return (
    <div className="grid gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(320px,430px)_minmax(0,1fr)]">
      <div className="space-y-3 lg:min-h-0 lg:overflow-auto lg:pr-1">
        <div className="grid grid-cols-2 gap-2">
          <Stat k="Quantities" v={String(summary.quantities)} n="From the deterministic engine" />
          <Stat k="Needs review" v={String(summary.byTier["needs-human"])} n="Confirm before ordering" />
          <Stat k="Reconciled" v={String(summary.byTier.reconciled)} n="Cross-checked in the drawing" />
          <Stat k="Checks flagged" v={String(summary.checksFlagged)} n={`${summary.checksPassed} passed`} />
        </div>
        {view.coverageRatio !== null && !view.viewMap && (
          <p className="text-[11px] text-muted">
            Text coverage {Math.round(view.coverageRatio * 100)}%
            {view.lowCoveragePages.length > 0 &&
              ` · thin on page${view.lowCoveragePages.length === 1 ? "" : "s"} ${view.lowCoveragePages.join(", ")}`}
            . Quantities only reflect what the drawing states.
          </p>
        )}

        {view.quantities.length === 0 && (
          <p className="rounded-2xl bg-card px-4 py-3 text-muted">No trade pack recognised quantities in this file.</p>
        )}
        {groupByTrade(view.quantities).map((group) => (
          <section key={group.trade} aria-label={group.trade}>
            <h3 className="kicker mb-1.5">{group.trade}</h3>
            <ul className="space-y-1.5">
              {group.items.map((q) => (
                <QuantityRow
                  key={q.id}
                  q={q}
                  open={openId === q.id}
                  evidenceCount={resolveEvidence(view, q.evidence).length}
                  onToggle={() => setOpenId(openId === q.id ? null : q.id)}
                  onShow={() => showEvidence(q.item, q.evidence)}
                />
              ))}
            </ul>
          </section>
        ))}

        {view.checks.length > 0 && (
          <section aria-label="Engine checks">
            <h3 className="kicker mb-1.5">Checks</h3>
            <ul className="space-y-1.5">
              {[...view.checks]
                .sort((a, b) => Number(a.status === "pass") - Number(b.status === "pass"))
                .map((c) => {
                  const hasEvidence = resolveEvidence(view, c.evidence).length > 0;
                  return (
                    <li key={c.id} className="rounded-xl bg-card px-3 py-2 text-[12px]">
                      <div className="flex items-start justify-between gap-2">
                        <span className={c.status === "pass" ? "text-emerald-800" : "font-medium text-red-800"}>
                          {c.status === "pass" ? "Pass" : "Flag"} · {c.kind}
                        </span>
                        {hasEvidence && (
                          <button type="button" className="pill shrink-0" onClick={() => showEvidence(c.kind, c.evidence)}>
                            Show
                          </button>
                        )}
                      </div>
                      <p className="mt-0.5 text-muted">{c.detail}</p>
                    </li>
                  );
                })}
            </ul>
          </section>
        )}
      </div>

      <div className="flex min-h-[320px] min-w-0 flex-col gap-2">
        {s.highlight && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-card px-3 py-2 text-[12px]">
            <span className="min-w-0 truncate">
              Evidence for <b>{s.highlight.label}</b> · {s.highlight.boxes.length} on page{highlightPages.length === 1 ? "" : "s"} {highlightPages.map((n) => n + 1).join(", ")}
            </span>
            <button type="button" className="pill shrink-0" onClick={() => s.setHighlight(null)}>
              Clear
            </button>
          </div>
        )}
        <SourceDrawingPane />
      </div>
    </div>
  );
}

function QuantityRow({
  q,
  open,
  evidenceCount,
  onToggle,
  onShow,
}: {
  q: EngineQuantity;
  open: boolean;
  evidenceCount: number;
  onToggle: () => void;
  onShow: () => void;
}) {
  const unit = displayUnit(q.unit);
  return (
    <li className="rounded-xl bg-card px-3 py-2">
      <button type="button" className="flex w-full items-start justify-between gap-3 text-left" aria-expanded={open} onClick={onToggle}>
        <span className="min-w-0">
          <span className="block text-sm font-medium">{q.item}</span>
          <span className="mt-1 block"><TierBadge tier={q.tier} /></span>
        </span>
        <span className="shrink-0 text-right font-mono text-sm">
          {formatQty(q.qty, q.unit)} {unit}
          {q.orderQty !== null && (
            <span className="block text-[10px] text-muted">order {formatQty(q.orderQty, q.unit)} {unit}</span>
          )}
        </span>
      </button>
      {open && (
        <div className="mt-2 space-y-1.5 border-t border-line pt-2 text-[12px]">
          {q.formula && (
            <p>
              <span className="kicker">How</span>
              <span className="block font-mono text-[11px]">{q.formula}</span>
            </p>
          )}
          {q.notes && <p className="text-muted">{q.notes}</p>}
          {q.allowances.length > 0 && (
            <p className="text-muted">
              Allowances: {q.allowances.map((a) => `${a.name} ${Math.round(a.factor * 1000) / 10}% (${a.source})`).join("; ")}
            </p>
          )}
          {q.purchase.length > 0 && (
            <ul className="text-muted">
              {q.purchase.map((line, i) => (
                <li key={i}>
                  Buy {line.count} × {line.stockLengthM} m = {line.orderedM} m, {line.offcutM} m offcut
                </li>
              ))}
            </ul>
          )}
          {evidenceCount > 0 ? (
            <button type="button" className="pill" onClick={onShow}>
              Show {evidenceCount} piece{evidenceCount === 1 ? "" : "s"} of evidence on the sheet
            </button>
          ) : (
            <p className="text-muted">No on-sheet evidence is cited for this figure (it comes from a table or a rule).</p>
          )}
        </div>
      )}
    </li>
  );
}

function MeasurePane() {
  const s = useStudio();
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="pill"
          aria-pressed={s.tool === "length"}
          onClick={() => s.setTool("length")}
        >
          Length{" "}
          <kbd className="ml-1 text-[9px] opacity-70 font-mono bg-white/10 px-1 py-0.5 rounded">
            L
          </kbd>
        </button>
        <button
          type="button"
          className="pill"
          aria-pressed={s.tool === "area"}
          onClick={() => s.setTool("area")}
        >
          Area{" "}
          <kbd className="ml-1 text-[9px] opacity-70 font-mono bg-white/10 px-1 py-0.5 rounded">
            A
          </kbd>
        </button>
        <button
          type="button"
          className="pill"
          aria-pressed={s.tool === "count"}
          onClick={() => s.setTool("count")}
        >
          Count{" "}
          <kbd className="ml-1 text-[9px] opacity-70 font-mono bg-white/10 px-1 py-0.5 rounded">
            C
          </kbd>
        </button>
        <ScaleControl id="pane-scale" />
        {s.tool === "area" && (
          <button type="button" className="pill" onClick={() => s.commitPending()}>
            Close area{" "}
            <kbd className="ml-1 text-[9px] opacity-70 font-mono bg-white/10 px-1 py-0.5 rounded">
              Enter
            </kbd>
          </button>
        )}
        <button
          type="button"
          className="pill"
          onClick={() => {
            s.clearPending();
            s.setTool("none");
          }}
        >
          Cancel{" "}
          <kbd className="ml-1 text-[9px] opacity-70 font-mono bg-white/10 px-1 py-0.5 rounded">
            Esc
          </kbd>
        </button>
      </div>
      <p className="text-muted">
        Shortcuts: <span className="font-mono text-cyan">L</span> Length ·{" "}
        <span className="font-mono text-cyan">A</span> Area ·{" "}
        <span className="font-mono text-cyan">C</span> Count ·{" "}
        <span className="font-mono text-amber-400">S</span> Snap ·{" "}
        <span className="font-mono text-muted">Esc</span> Cancel. Two clicks for length. Polygon
        then Close area.
      </p>
      <SourceDrawingPane />
      <MarkupList />
    </>
  );
}

function ScaleControl({ id }: { id: string }) {
  const s = useStudio();
  const [draft, setDraft] = useState(String(s.scaleM));
  const [knownDistance, setKnownDistance] = useState("");
  const [calibrationError, setCalibrationError] = useState<string | null>(null);
  const engineScale = engineScaleForSheet(s.takeoff, s.sheet, s.viewMap);
  const sheetHasScale = s.scaleBySheet[s.sheet] !== undefined;

  useEffect(() => {
    setDraft(String(s.scaleM));
  }, [s.scaleM]);

  function commit() {
    const value = Number(draft);
    if (Number.isFinite(value) && value >= 0.001) {
      s.setScale(value);
      setDraft(String(value));
    } else {
      setDraft(String(s.scaleM));
    }
  }

  function applyCalibration() {
    const knownMeters = Number(knownDistance);
    const points = s.pending;
    if (!Number.isFinite(knownMeters) || knownMeters <= 0 || points.length !== 2) return;
    const drawingUnits = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
    const nextScale = knownMeters / drawingUnits;
    if (!Number.isFinite(nextScale) || nextScale < 0.001) {
      setCalibrationError("That distance is outside the supported scale range.");
      return;
    }
    s.setScale(nextScale);
    setDraft(String(nextScale));
    setKnownDistance("");
    setCalibrationError(null);
    s.clearPending();
    s.setTool("none");
  }

  return (
    <div className="scale-control">
      <label htmlFor={id}>
        <span>Sheet {s.sheet + 1} scale · m / unit{sheetHasScale ? "" : " (not set)"}</span>
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min="0.001"
          step="0.01"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") commit();
          }}
        />
      </label>
      {engineScale && engineScale.scaleM !== s.scaleBySheet[s.sheet] && (
        <button
          type="button"
          className="pill mt-2 w-full"
          title={engineScale.note ?? `Found by the engine from: ${engineScale.methods.join(", ")}`}
          onClick={() => s.setScale(engineScale.scaleM)}
        >
          Use drawing scale {engineScale.label}
        </button>
      )}
      <button type="button" className="pill mt-2 w-full" aria-pressed={s.tool === "calibrate"} onClick={() => { setCalibrationError(null); s.setTool(s.tool === "calibrate" ? "none" : "calibrate"); }}>
        {s.tool === "calibrate" ? "Cancel calibration" : "Calibrate from drawing"}
      </button>
      {s.tool === "calibrate" && (
        <div className="mt-2 grid gap-1.5 rounded-lg border border-line bg-white/70 p-2">
          <p className="text-[11px] text-muted">Click both ends of a labelled dimension on the source page.</p>
          <p className="font-mono text-[10px] text-muted">{s.pending.length} / 2 points selected</p>
          {s.pending.length === 2 && (
            <>
              <label className="grid gap-1 text-[11px] text-muted" htmlFor={`${id}-known-distance`}>
                Known distance · metres
                <input id={`${id}-known-distance`} type="number" min="0.001" step="0.01" inputMode="decimal" value={knownDistance} onChange={(event) => setKnownDistance(event.target.value)} placeholder="e.g. 16" />
              </label>
              <button type="button" className="pill-dark" disabled={!Number.isFinite(Number(knownDistance)) || Number(knownDistance) <= 0} onClick={applyCalibration}>Apply scale</button>
            </>
          )}
          {calibrationError && <p role="alert" className="text-[11px] text-red-800">{calibrationError}</p>}
        </div>
      )}
    </div>
  );
}

function SketchPane() {
  const s = useStudio();
  return (
    <>
      <div className="flex gap-2">
        <button
          type="button"
          className="pill"
          aria-pressed={s.tool === "sketch"}
          onClick={() => s.setTool("sketch")}
        >
          Manual layer{" "}
          <kbd className="ml-1 text-[9px] opacity-70 font-mono bg-white/10 px-1 py-0.5 rounded">
            M
          </kbd>
        </button>
        {s.tool === "sketch" && (
          <button type="button" className="pill" onClick={() => s.commitPending()}>
            Commit trace{" "}
            <kbd className="ml-1 text-[9px] opacity-70 font-mono bg-white/10 px-1 py-0.5 rounded">
              Enter
            </kbd>
          </button>
        )}
        <button type="button" className="pill" onClick={() => s.clearPending()}>
          Cancel{" "}
          <kbd className="ml-1 text-[9px] opacity-70 font-mono bg-white/10 px-1 py-0.5 rounded">
            Esc
          </kbd>
        </button>
      </div>
      <p className="text-muted">
        Manual traces are stored as separate markups. The source drawing is shown below; measured
        values are not derived from a mock sheet.
      </p>
      <SourceDrawingPane />
      <MarkupList />
    </>
  );
}

function ComponentsPane() {
  const s = useStudio();
  const [name, setName] = useState("");
  return (
    <>
      <p className="text-muted">
        Right rail is open-ended. No default fence, Colorbond, or trade pack. Add only what this
        sheet evidences.
      </p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          s.addTrade(name);
          setName("");
        }}
      >
        <input
          className="flex-1 rounded-full border border-line bg-card px-3 py-2"
          placeholder="Trade or assembly name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="pill-dark">
          Add trade
        </button>
      </form>
      <ul className="space-y-2">
        {s.trades.length === 0 && (
          <li className="rounded-2xl bg-card p-4 text-muted">
            Nothing listed. That is correct until you add it.
          </li>
        )}
        {s.trades.map((t) => (
          <li
            key={t.id}
            className="flex items-center justify-between rounded-2xl bg-card px-4 py-3"
          >
            <div>
              <b>{t.name}</b>
              <p className="text-muted">{t.note}</p>
            </div>
            <button type="button" className="pill" onClick={() => s.removeTrade(t.id)}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function ModelPane() {
  const s = useStudio();
  const entities = recordArray(s.takeoff, "entities");
  const modelParts = s.sourceBuilding?.objects.length ?? s.model?.objects.length ?? 0;
  return (
    <>
      {!s.lifted && (
        <>
          <p className="max-w-prose text-muted">
            Orbit the source-bound reconstruction or CAD/IFC components, then select a part to inspect
            its drawing evidence in the right rail. Visual assumptions stay separate from takeoff quantities.
          </p>
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <Stat k="Plan file" v={s.planName ? "Loaded" : "None"} n={s.engineNote} />
            <Stat
              k="Extracted entities"
              v={String(entities.length)}
              n="Deterministic source evidence"
            />
            <Stat
              k="Manual markups"
              v={String(s.markups.length)}
              n="Separate from engine quantities"
            />
              <Stat
                k={s.sourceBuilding ? "Interactive model parts" : "Placed components"}
                v={String(modelParts)}
                n={s.sourceBuilding ? "Source-bound visual reconstruction · approximate" : "Source-linked instances"}
              />
          </div>
        </>
      )}
      {s.sourceBuilding ? <SourceBuildingStage /> : <ModelViewer model={s.model} planName={s.planName} />}
    </>
  );
}

function RightRail() {
  const s = useStudio();
  const [modelSearch, setModelSearch] = useState("");
  const modelCount = s.sourceBuilding?.objects.length ?? s.model?.objects.length ?? 0;
  const term = modelSearch.trim().toLowerCase();
  const candidates = s.sourceBuilding
    ? s.sourceBuilding.objects.map((part) => ({ id: part.id, name: part.label, category: part.category }))
    : (s.model?.objects ?? []).map((part) => ({ id: part.nodeId, name: part.type, category: part.trade || part.type }));
  const matches = term
    ? candidates.filter((part) => `${part.id} ${part.name} ${part.category}`.toLowerCase().includes(term)).slice(0, 12)
    : [];
  return (
    <aside
      className="studio-right-rail overflow-auto border-l border-line p-3"
      aria-label="Model readiness and job boundary"
    >
      <div className="mb-2 flex items-start justify-between">
        <h2 className="kicker">Model readiness</h2>
        <button type="button" className="pill" onClick={() => s.toggle("rightCollapsed")}>
          Collapse
        </button>
      </div>
      <p className="text-muted">Track the validated path from source geometry.</p>
      <div className="mt-2.5 rounded-[14px] bg-card p-3">
        <Row a="Takeoff result" b={s.takeoff ? "Available" : "Not run"} />
        <Row a="Model parts" b={String(modelCount)} />
        <Row a="Source pages" b={String(pageCount(s.takeoff, s.sourcePageCount))} />
      </div>
      <div className="mt-2.5 rounded-[14px] bg-card p-3">
        <div className="kicker">Current boundary</div>
        <p className="mt-2">
          {s.sourceBuilding
            ? "This model matches the exact uploaded drawing set. It is a source-bound visual reconstruction, not a verified BIM or quantity model."
            : s.model?.objects.length
            ? "Each selectable solid links back to a source placement and its layer, type, and attributes."
            : "This file produced no placed CAD/IFC components. PDF text quantities do not create 3D objects."}
        </p>
        <div className="kicker mt-2.5">Model boundary</div>
        <p className="mt-2">
          {s.sourceBuilding
            ? "Some finishes and joins are approximate. Model geometry never changes takeoff quantities."
            : "Presentation heights are flagged when assumed. Model geometry never changes takeoff quantities."}
        </p>
        {s.trades.length > 0 && (
          <>
            <div className="kicker mt-2.5">Trades on this job</div>
            <ul className="mt-1">
              {s.trades.map((t) => (
                <li key={t.id}>{t.name}</li>
              ))}
            </ul>
          </>
        )}
      </div>
      {(s.sourceBuilding || s.model) && (
        <div className="mt-2.5 rounded-[14px] bg-card p-3">
          <div className="kicker">Inspect model parts</div>
          <input
            className="mt-2 w-full rounded-lg border border-line bg-paper px-2.5 py-2 text-xs text-ink"
            aria-label="Find a model part"
            placeholder="Search name or type"
            value={modelSearch}
            onChange={(event) => setModelSearch(event.target.value)}
          />
          {matches.length > 0 && (
            <div className="mt-1 max-h-36 overflow-auto rounded-lg border border-line bg-paper" role="listbox" aria-label="Matching model parts">
              {matches.map((part) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={s.selectedModelPart?.id === part.id}
                  key={part.id}
                  className="block w-full border-b border-line px-2.5 py-2 text-left last:border-0 hover:bg-bg"
                  onClick={() => {
                    const sourcePart = s.sourceBuilding?.objects.find((item) => item.id === part.id);
                    const placedPart = s.model?.objects.find((item) => item.nodeId === part.id);
                    if (sourcePart) s.setSelectedModelPart(selectionForSourceBuilding(sourcePart));
                    else if (placedPart) s.setSelectedModelPart(selectionFromPresentationPart(placedPart));
                  }}
                >
                  <span className="block truncate text-xs font-medium">{part.name}</span>
                  <span className="block truncate font-mono text-[9px] text-muted">{part.category} · {part.id}</span>
                </button>
              ))}
            </div>
          )}
          {term && matches.length === 0 && <p className="mt-2 text-xs text-muted">No matching model parts.</p>}
          {s.selectedModelPart && (
            <div className="mt-3 border-t border-line pt-3">
              <p className="kicker">Selected part</p>
              <h3 className="mt-1 break-words text-sm font-semibold">{s.selectedModelPart.name}</h3>
              <p className="mt-0.5 font-mono text-[10px] text-muted">{s.selectedModelPart.category} · {s.selectedModelPart.id}</p>
              <dl className="mt-3 space-y-2 text-xs">
                {s.selectedModelPart.details.map((item) => (
                  <div key={`${item.label}:${item.value}`}>
                    <dt className="text-[9px] uppercase tracking-wide text-muted">{item.label}</dt>
                    <dd className="mt-0.5 break-words">{item.value}</dd>
                  </div>
                ))}
              </dl>
              {s.selectedModelPart.evidence.length > 0 && (
                <div className="mt-3 border-t border-line pt-2.5">
                  <p className="kicker">Drawing evidence</p>
                  {s.selectedModelPart.evidence.map((item, index) => (
                    <div key={`${item.page}:${index}`} className="mt-2 rounded-lg border border-line bg-paper p-2">
                      <div className="flex items-start justify-between gap-2">
                        <b className="text-[10px]">Page {item.page} · {item.evidenceState}</b>
                        <button type="button" className="pill" onClick={() => { s.setSheet(item.page - 1); s.setPane("sheets"); }}>Open</button>
                      </div>
                      <p className="mt-1 text-[10px] leading-relaxed text-muted">{item.note}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
      <div className="project-settings mt-2.5 rounded-[14px] bg-card p-3">
        <div className="kicker">Project settings</div>
        <ScaleControl id="rail-scale" />
        <button
          type="button"
          className="settings-toggle mt-2.5"
          aria-pressed={s.snappingEnabled}
          onClick={() => s.toggleSnapping()}
        >
          <span>Snap measurement points</span>
          <b>{s.snappingEnabled ? "On" : "Off"}</b>
        </button>
      </div>
    </aside>
  );
}

function Row({ a, b }: { a: string; b: string }) {
  return (
    <div className="flex justify-between border-b border-line py-1.5 last:border-0">
      <span>{a}</span>
      <b>{b}</b>
    </div>
  );
}

function MarkupList() {
  const s = useStudio();
  if (!s.markups.length) return <p className="text-muted">No markups yet.</p>;
  return (
    <ul className="space-y-1">
      {s.markups.map((m) => (
        <li key={m.id} className="flex justify-between rounded-xl bg-card px-3 py-2">
          <span>
            {m.label} · sheet {m.sheet + 1}
          </span>
          <span>
            {m.value.toFixed(m.kind === "count" ? 0 : 2)} {m.unit}
            <button type="button" className="pill ml-2" onClick={() => s.removeMarkup(m.id)}>
              ×
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}

function ReviewPane() {
  const s = useStudio();
  const engineReview = useMemo(() => parseTakeoff(s.takeoff)?.review ?? [], [s.takeoff]);
  const flags: string[] = [];
  if (!s.planName) flags.push("No plan file attached.");
  for (const missing of sheetsMissingScale(s.markups, s.scaleBySheet)) {
    flags.push(`Sheet ${missing + 1} has measurements but no scale set — values are in drawing units, not metres.`);
  }
  if (s.trades.length === 0) flags.push("No trades listed. Right rail stays empty on purpose.");
  if (s.markups.filter((m) => m.kind === "area").length === 0)
    flags.push("No area marks. GFA is not invented.");
  return (
    <>
      <p className="text-muted">
        Review flags come from missing evidence, never from a language model.
      </p>
      <ul className="space-y-2">
        {flags.map((f) => (
          <li key={f} className="rounded-2xl bg-card px-4 py-3">
            {f}
          </li>
        ))}
        {flags.length === 0 && engineReview.length === 0 && <li className="rounded-2xl bg-card px-4 py-3">No flags.</li>}
      </ul>
      {engineReview.length > 0 && (
        <>
          <h3 className="kicker">Engine review · {engineReview.length}</h3>
          <ul className="space-y-2">
            {engineReview.map((item, i) => (
              <li key={`${item.ref}-${i}`} className="rounded-2xl bg-card px-4 py-3">
                {item.reason}
                {item.ref && <span className="mt-0.5 block font-mono text-[10px] text-muted">{item.ref}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
      <MarkupList />
    </>
  );
}

function CostPane() {
  const s = useStudio();
  const [pushed, setPushed] = useState(false);
  const engineQuantities = useMemo(() => parseTakeoff(s.takeoff)?.quantities ?? [], [s.takeoff]);
  const staged = buildLoopletQuoteLines(s.markups, s.trades, s.planName, s.sheet, s.scaleBySheet, engineQuantities);

  function handlePushToCrm() {
    const res = pushToLoopletCrm(staged);
    if (res.success && res.url) {
      if (typeof window !== "undefined") {
        const opened = window.open(res.url, "_blank");
        if (!opened) {
          console.warn("Popup blocked, redirecting in current tab.");
          window.location.href = res.url;
        }
      }
    }
    setPushed(true);
    setTimeout(() => setPushed(false), 4000);
  }

  function handleDownloadQuoteJson() {
    const blob = new Blob([JSON.stringify(staged, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `looplet-quote-${s.planName || "takeoff"}-sheet-${s.sheet + 1}.json`;
    a.click();
  }

  return (
    <>
      <p className="text-muted">
        Engine quantities and your manual marks, kept separate per sheet because each sheet has its own
        scale. Direct push stages them as unpriced Looplet CRM quote lines.
      </p>
      {staged.lines.length === 0 ? (
        <p className="rounded-2xl bg-card px-4 py-3 text-muted">No measurements yet. Mark lengths, areas or counts and they total here by sheet.</p>
      ) : (
        <table className="w-full border-collapse">
          <thead>
            <tr className="kicker text-left">
              <th className="py-2">Item</th>
              <th>Sheet</th>
              <th>Qty</th>
              <th>Unit</th>
              <th>Scale / tier</th>
            </tr>
          </thead>
          <tbody>
            {staged.lines.map((line) => (
              <tr key={line.id} className="border-t border-line">
                <td className="py-2">{line.name}</td>
                <td>{line.sheet ?? "all"}</td>
                <td>{line.unit === "ea" ? line.quantity.toFixed(0) : line.quantity.toFixed(2)}</td>
                <td>{line.unit}</td>
                <td className={line.tier ? (line.review_required ? "text-red-800" : "text-muted") : line.scale_confirmed === false ? "text-red-800" : "text-muted"}>
                  {line.tier
                    ? TIER_LABEL[line.tier]
                    : line.unit === "ea"
                      ? "—"
                      : line.scale_confirmed
                        ? "set"
                        : "not set"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {s.trades.map((t) => (
        <p key={t.id} className="mt-2 rounded-xl bg-card px-3 py-2">
          {t.name} — no qty until you mark it
        </p>
      ))}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="pill bg-cyan text-navy font-bold hover:brightness-110 cursor-pointer"
          onClick={handlePushToCrm}
        >
          {pushed ? "✓ Staged for Looplet CRM!" : "Push to Looplet CRM Quote Composer"}
        </button>
        <button type="button" className="pill cursor-pointer" onClick={handleDownloadQuoteJson}>
          Download Quote Lines JSON
        </button>
      </div>

      {staged.lines.length > 0 && (
        <p className="mt-3 rounded-xl bg-card px-3 py-2 text-[11px] text-muted">
          X-Ray stages quantities only. Every line goes to the quote composer unpriced and is priced there from your price book.
        </p>
      )}
    </>
  );
}

function ProofPane() {
  const s = useStudio();
  function download() {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            product: "xray-by-looplet",
            plan: s.planName,
            sheet: s.sheet + 1,
            scaleM: s.scaleM,
            scaleBySheet: s.scaleBySheet,
            markups: s.markups,
            trades: s.trades,
            engine: {
              quantities: recordArray(s.takeoff, "quantities"),
              checks: recordArray(s.takeoff, "checks"),
              review: recordArray(s.takeoff, "review"),
            },
            note: "Manual markups are the user's own measurements. engine.* is copied verbatim from the deterministic engine with its evidence ids; nothing was re-derived here.",
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "xray-evidence.json";
    a.click();
  }
  return (
    <>
      <p className="text-muted">
        Proof is the evidence pack: plan name, per-sheet scale, your markups and trades, plus the engine's quantities, checks and review items. No regenerated numbers.
      </p>
      <button type="button" className="pill-dark inline-flex items-center gap-2" onClick={download}>
        Export evidence JSON
      </button>
      <pre className="mt-3 overflow-auto rounded-2xl bg-navy p-4 text-cyan">
        {JSON.stringify(
          {
            plan: s.planName,
            markups: s.markups.length,
            engineQuantities: recordArray(s.takeoff, "quantities").length,
            engineChecks: recordArray(s.takeoff, "checks").length,
            trades: s.trades.map((t) => t.name),
          },
          null,
          2,
        )}
      </pre>
    </>
  );
}

function Capabilities({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy/40 p-6" onClick={onClose}>
      <div
        className="max-w-lg rounded-2xl bg-paper p-6 text-ink shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-mono text-sm tracking-[0.16em]">CAPABILITIES</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5">
          <li>Run the deterministic takeoff on local PDF, DXF, SVG, and IFC sources</li>
          <li>View the original PDF or SVG page and browse extracted evidence</li>
          <li>Orbit and select source-linked CAD/IFC component instances</li>
          <li>
            Inspect type, trade, source layer, placement path, attributes, and height confidence
          </li>
          <li>Assumed display heights are labelled and never become quantities</li>
          <li>Needle MCP assistance proposes one supported action for explicit execution</li>
          <li>Open-ended trades — nothing defaulted</li>
          <li>Quantities and checks come from the deterministic engine, not Needle.</li>
        </ul>
        <button type="button" className="pill-dark mt-4" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
