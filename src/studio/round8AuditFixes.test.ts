import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { planTraceRequestSchema } from "../lib/planTrace.server.ts";
import { geometryRequestSchema } from "../lib/sourceGeometry.server.ts";
import { CadDwgError, validateCadDwgBytes } from "../lib/cadDwg.server.ts";
import { loadUniversalModelFile } from "./formats/universalModelLoader.ts";
import {
  isReadOnlyWindow,
  setReadOnlyWindow,
  subscribeReadOnlyWindow,
} from "./persistence/readOnlyWindow.ts";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

test("#189 studio UI stylesheets and primary TSX components enforce >= 12px font size", () => {
  const checkedCss = [
    "./workspacePanels.css",
    "./workspace-shell.css",
    "./workflowNavigation.css",
    "./architect/architect.css",
    "./sourceBuilding.css",
    "./sourceDrawingRegister.css",
    "./assistantPanel.css",
    "./liveAssistant.css",
    "./sheetsLayout.css",
  ];
  for (const rel of checkedCss) {
    const css = read(rel);
    assert.doesNotMatch(
      css,
      /font-size:\s*(?:[89]|1[01])(?:\.[0-9]+)?px\b/,
      `${rel} still contains a sub-12px font-size rule`,
    );
  }
  const iso = read("./IsoCanvas.tsx");
  assert.doesNotMatch(iso, /\btext-\[(?:[89]|1[01])px\]/, "IsoCanvas still has sub-12px Tailwind text classes");
  const studio = read("./Studio.tsx");
  assert.doesNotMatch(studio, /\btext-\[(?:[89]|1[01])px\]/, "Studio.tsx still has sub-12px Tailwind text classes");
});

test("#190 3D plan trace and source geometry lift the 100-page cap to 2000 pages (sheet 120 accepted)", () => {
  const validSha = "a".repeat(64);
  const parsedTrace = planTraceRequestSchema.parse({
    pdfBase64: Buffer.from("%PDF-1.4\n").toString("base64"),
    sha256: validSha,
    name: "big-set-120.pdf",
    page: 120,
    scales: [{ page: 120, mmPerPt: 35.2777 }],
  });
  assert.equal(parsedTrace.page, 120);

  const parsedGeom = geometryRequestSchema.parse({
    pdfBase64: Buffer.from("%PDF-1.4\n").toString("base64"),
    sha256: validSha,
    page: 120,
  });
  assert.equal(parsedGeom.page, 120);

  const pyWireframe = read("../../engine/python/xray/source_wireframe.py");
  assert.match(pyWireframe, /MAX_PAGES\s*=\s*2000/);

  const planTraceClient = read("./planTrace.ts");
  assert.match(planTraceClient, /page > 2000/);
  assert.match(planTraceClient, /pageCount > 2000/);
  assert.match(planTraceClient, /contentType\.includes\("text\/html"\)/);

  const appTools = read("./assistant/appTools.ts");
  assert.match(appTools, /build_design_from_plan_trace[\s\S]*maximum:\s*2000/);
});

test("#191 Checks unified total includes drawing-set title-block contradictions", () => {
  const modelCheckPanel = read("./ModelCheckPanel.tsx");
  assert.match(modelCheckPanel, /onTitleBlockIssuesCount\?\.\(drawingAudit\?\.contradictions\.length \?\? 0\)/);

  const studio = read("./Studio.tsx");
  assert.match(studio, /const \[titleBlockIssueCount, setTitleBlockIssueCount\] = useState\(0\);/);
  // #257: the total now also carries the services, structural and information-requirement findings the panel renders.
  assert.match(studio, /combinedBlockerCount = geometryCheckCount \+ titleBlockIssueCount \+ readinessBlockerCount \+ servicesIssueCount \+ structuralIssueCount \+ informationIssueCount/);
});

test("#192 read-only window state notifies subscribers and WorkspaceStartup locks editing controls", () => {
  let observed: boolean[] = [];
  const unsubscribe = subscribeReadOnlyWindow(() => {
    observed.push(isReadOnlyWindow());
  });
  try {
    setReadOnlyWindow(false);
    observed = [];
    setReadOnlyWindow(true);
    assert.equal(isReadOnlyWindow(), true);
    assert.deepEqual(observed, [true]);
    setReadOnlyWindow(false);
    assert.equal(isReadOnlyWindow(), false);
    assert.deepEqual(observed, [true, false]);
  } finally {
    unsubscribe();
    setReadOnlyWindow(false);
  }

  const startup = read("./WorkspaceStartup.tsx");
  assert.match(startup, /function ReadOnlyBodyGuard/);
  assert.match(startup, /data-readonly-disabled/);
  assert.match(startup, /add priced line/i);

  const studio = read("./Studio.tsx");
  assert.match(studio, /const readOnlyWindow = useReadOnlyWindow\(\)/);
  assert.match(studio, /className="project-tab-add"[\s\S]*disabled=\{readOnlyWindow/);
});

test("#193 300,000-point scan draws all 300,000 points without silent halving", async () => {
  const lines = new Array<string>(300_000);
  for (let i = 0; i < 300_000; i++) {
    const x = ((i % 100) / 99) * 12;
    const y = ((((i / 100) | 0) % 100) / 99) * 8;
    const z = (((i / 10_000) | 0) / 29) * 3.7;
    lines[i] = `${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}`;
  }
  const file = new File([lines.join("\n")], "scan-300k.xyz", { type: "text/plain" });
  const loaded = await loadUniversalModelFile(file);
  assert.equal(loaded.kind, "three-scene");
  assert.equal(loaded.stats.pointCount, 300_000);
  assert.equal(loaded.stats.vertexCount, 300_000, "all 300,000 points should render without silent halving");

  const panel = read("./formats/UniversalModelImportPanel.tsx");
  assert.match(panel, /Showing .* of .* scan points/);
  assert.match(panel, /Drawing all .* scan points/);
});

test("#194 invalid DWG returns plain English 'This is not a valid DWG file' message", () => {
  const bogus = Buffer.from("NOT_A_DWG_BINARY_PAYLOAD");
  assert.throws(
    () => validateCadDwgBytes("to-dxf", bogus),
    (error: unknown) => {
      assert.ok(error instanceof CadDwgError);
      assert.match(error.message, /This is not a valid DWG file/i);
      assert.doesNotMatch(error.message, /unsupported signature/i);
      return true;
    },
  );
});

test("#195 phone header collapses to one row with Menu toggle and horizontally scrollable workflow nav", () => {
  const studio = read("./Studio.tsx");
  assert.match(studio, /data-testid="phone-header-menu-toggle"/);
  assert.match(studio, /data-phone-menu-open=\{phoneMenuOpen \? "true" : undefined\}/);

  const navCss = read("./workflowNavigation.css");
  assert.match(navCss, /@media \(max-width: 640px\)/);
  assert.match(navCss, /\.phone-header-menu-toggle\s*\{/);
  assert.match(navCss, /studio-header:not\(\[data-phone-menu-open="true"\]\) \.project-tabs-bar/);
});

test("Desktop MCP dialog safely handles HTML SPA responses without raw JSON syntax error", () => {
  const mcp = read("./McpConnectionButton.tsx");
  assert.match(mcp, /!ct\.includes\(['"]application\/json['"]\)/);
  assert.match(mcp, /text\.trimStart\(\)\.startsWith\(['"]<['"]\)/);
  assert.match(mcp, /External stdio MCP requires the local X-Ray server/);
  assert.doesNotMatch(mcp, /is already connected inside this desktop app/);
  assert.match(mcp, /<ChatGptConnect/);
});

test("Dark mode softens selected states & inputs, themes Design/Assistant, and renders 42px chrome logo", () => {
  const styles = read("../styles.css");
  assert.match(styles, /\.workbench\[data-skin="navy"\]\s*\{[\s\S]*--color-bg:\s*#1b1d1b;/);
  assert.match(styles, /\.workbench\[data-skin="navy"\]\s*\{[\s\S]*--color-card:\s*#2c2e2a;/);
  assert.match(styles, /\.workbench\[data-skin="navy"\]\s*\{[\s\S]*--color-line:\s*#3a3d38;/);
  assert.match(styles, /\.workbench\[data-skin="navy"\]\s*\{[\s\S]*--color-field:\s*#343733;/);
  assert.match(styles, /\.workbench\[data-skin="navy"\]\s*\{[\s\S]*--color-selected:\s*#3e423c;/);

  const archCss = read("./architect/architect.css");
  assert.match(archCss, /\.workbench\[data-skin="navy"\] \.architect-workspace/);
  assert.match(archCss, /\.workbench\[data-skin="navy"\] \.arch-inspector/);

  const assistantCss = read("./assistantPanel.css");
  assert.match(assistantCss, /html\[data-skin="navy"\] \.live-assistant/);

  const studio = read("./Studio.tsx");
  assert.match(studio, /<LoopletMark size=\{42\}/);
  assert.match(studio, /document\.documentElement\.dataset\.skin = s\.skin/);

  const mark = read("./LoopletMark.tsx");
  assert.match(mark, /looplet-mark-chrome-128\.png/);

  const contrastCss = read("./surfaceContrast.css");
  assert.match(contrastCss, /\.workbench\[data-skin="navy"\] \.project-tab\.is-active\s*\{[\s\S]*box-shadow:\s*inset 0 2px 0 #8e9289;/);
  const gettingStartedCss = read("./gettingStarted.css");
  assert.doesNotMatch(gettingStartedCss, /--color-surface|--color-border|--color-text/);
  assert.match(gettingStartedCss, /var\(--color-card, #fbf8f2\)/);
  assert.match(gettingStartedCss, /var\(--color-line, #d8cfbf\)/);
  const nextStepsCss = read("./nextSteps.css");
  assert.doesNotMatch(nextStepsCss, /--color-surface|--color-border|--color-text/);

  for (const size of [64, 128, 192]) {
    assert.ok(
      existsSync(new URL(`../../public/looplet-mark-chrome-${size}.png`, import.meta.url)),
      `public/looplet-mark-chrome-${size}.png exists`,
    );
  }
});

test("Default Demo folder tab isolates sample 3D models from customer projects and persists close state", async () => {
  const { DEMO_FOLDER_DISMISSED_KEY, readDemoFolderDismissed, writeDemoFolderDismissed } = await import("./demoFolder.ts");
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  };
  assert.equal(DEMO_FOLDER_DISMISSED_KEY, "xray:demo-folder-dismissed:v1");
  assert.equal(readDemoFolderDismissed(storage), false);
  assert.equal(writeDemoFolderDismissed(true, storage), true);
  assert.equal(readDemoFolderDismissed(storage), true);
  assert.equal(writeDemoFolderDismissed(false, storage), true);
  assert.equal(readDemoFolderDismissed(storage), false);

  const studio = read("./Studio.tsx");
  assert.match(studio, /data-demo-folder-tab="true"/);
  assert.match(studio, /const gridCols = s\.lifted \|\| s\.pane === "model"/);
  assert.match(studio, /data-testid="demo-folder-tab"/);
  assert.match(studio, /data-testid="demo-folder-tab-close"/);
  assert.match(studio, /data-testid="project-menu-open-demo-folder"/);
  assert.match(studio, /data-testid="open-demo-folder-btn"/);
  assert.match(studio, /data-testid="demo-folder-banner"/);
  assert.match(studio, /DEMO FOLDER/);
  assert.match(studio, /disabled=\{readOnlyWindow\}/);

  const viewer = read("./SourceBuildingViewer.tsx");
  assert.match(viewer, /inDemoFolder = false/);
  assert.match(viewer, /data-testid="open-demo-folder-btn"/);
});

test("History Back/Forward buttons live on the far-left of Row 2 and Backups uses brushed metallic silver", () => {
  const studio = read("./Studio.tsx");
  const headerSlice = studio.slice(studio.indexOf("<header className=\"studio-header"), studio.indexOf("</header>"));
  assert.doesNotMatch(headerSlice, /studio-nav-history/, "Row 1 header no longer hosts Back/Forward history controls");
  assert.match(studio, /<WorkflowNavigation[\s\S]*leading=\{[\s\S]*className="studio-nav-history"/);

  const navTsx = read("./WorkflowNavigation.tsx");
  assert.match(navTsx, /<nav className="workflow-nav" aria-label="Main workflow">\s*\{leading\}/);

  const navCss = read("./workflowNavigation.css");
  assert.match(navCss, /\.workflow-nav \.studio-nav-history\s*\{\s*grid-column:\s*1;\s*justify-self:\s*start;/);

  const backupsCss = read("./projectBackups.css");
  assert.match(backupsCss, /linear-gradient\(180deg,\s*#eceff2 0%,\s*#cfd5dc 100%\)/);
  assert.match(backupsCss, /border:\s*1px solid #9aa3ae;/);
  assert.match(backupsCss, /color:\s*#1b1d1b;/);

  const contrastCss = read("./surfaceContrast.css");
  assert.match(contrastCss, /\.workbench\[data-skin="navy"\] \.pill\.backup-trigger\s*\{[\s\S]*linear-gradient\(180deg,\s*#eceff2 0%,\s*#cfd5dc 100%\)/);
});

test("Central measurement plan and Design canvas both provide draggable bottom-edge resize handles", () => {
  const resize = read("./SheetsResize.tsx");
  assert.match(resize, /export function ResizableMeasurePlan/);
  assert.match(resize, /data-testid="resizable-measure-plan"/);

  const studio = read("./Studio.tsx");
  assert.match(studio, /<ResizableMeasurePlan>/);

  const split = read("./architect/PlanModelSplit.tsx");
  assert.match(split, /data-testid="resizable-arch-canvases"/);
  assert.match(split, /label="Resize the design canvas"/);
});

test("UniversalModelImportPanel cross-checks IFC floor/deck areas against printed PDF title-block areas without picking silently", () => {
  const panel = read("./formats/UniversalModelImportPanel.tsx");
  assert.match(panel, /auditPdfTitleBlocks/);
  assert.match(panel, /data-testid="ifc-vs-pdf-area-crosscheck"/);
  assert.match(panel, /confirm which governs instead of picking one silently/i);
});

test("Stale-chunk reload guard catches dynamic-import/preload mismatches once without looping and shows plain-English fallback", async () => {
  const {
    STALE_CHUNK_RELOAD_KEY,
    STALE_CHUNK_RELOAD_COOLDOWN_MS,
    STALE_CHUNK_MESSAGE,
    isStaleChunkError,
    tryStaleChunkReload,
    reloadTabAfterStaleChunk,
    installStaleChunkPreloadGuard,
  } = await import("./staleChunkGuard.ts");

  assert.equal(STALE_CHUNK_RELOAD_KEY, "xray:stale-chunk-reloaded");
  assert.equal(STALE_CHUNK_MESSAGE, "A newer version of X-Ray is running. Reload this tab to open this view.");
  assert.equal(
    isStaleChunkError(new TypeError("Failed to fetch dynamically imported module: http://localhost:8081/assets/EngineeringStudio3D-4G-sKVw7.js")),
    true,
  );
  assert.equal(isStaleChunkError(new TypeError("Importing a module script failed.")), true);
  assert.equal(isStaleChunkError(Object.assign(new Error("Loading chunk 42 failed."), { name: "ChunkLoadError" })), true);
  assert.equal(isStaleChunkError(new Error("error loading dynamically imported module: /assets/foo.js")), true);
  assert.equal(isStaleChunkError(new Error("Unable to preload CSS for /assets/foo.css")), true);
  assert.equal(isStaleChunkError(new Error("Cannot read properties of undefined")), false);
  assert.equal(isStaleChunkError(null), false);

  // One-shot sessionStorage guard: reloads once, blocks immediate retry (no loop), allows retry after cooldown.
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  };
  let reloads = 0;
  const reload = () => { reloads++; };
  assert.equal(tryStaleChunkReload(storage, reload, 100_000), true);
  assert.equal(reloads, 1);
  assert.equal(tryStaleChunkReload(storage, reload, 105_000), false, "second immediate hit must not loop");
  assert.equal(reloads, 1);
  assert.equal(tryStaleChunkReload(storage, reload, 100_000 + STALE_CHUNK_RELOAD_COOLDOWN_MS + 1), true, "a later deploy after cooldown reloads cleanly once");
  assert.equal(reloads, 2);

  // Throwing/unavailable storage fails closed (never loops).
  const throwingStorage = {
    getItem: () => { throw Error("SecurityError"); },
    setItem: () => { throw Error("SecurityError"); },
  };
  assert.equal(tryStaleChunkReload(throwingStorage, reload, 200_000), false);
  assert.equal(tryStaleChunkReload(null, reload, 200_000), false);
  assert.equal(reloads, 2);

  // Manual Reload now button always reloads.
  reloadTabAfterStaleChunk(storage, reload, 200_000);
  assert.equal(reloads, 3);

  // vite:preloadError listener triggers preventDefault on first hit and lets fallback render on second hit.
  const listeners = new Map<string, Set<EventListener>>();
  const fakeWindow = {
    addEventListener: (type: string, fn: EventListener) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: EventListener) => {
      listeners.get(type)?.delete(fn);
    },
  };
  const preloadStore = new Map<string, string>();
  const preloadStorage = {
    getItem: (k: string) => preloadStore.get(k) ?? null,
    setItem: (k: string, v: string) => { preloadStore.set(k, v); },
  };
  let preloadReloads = 0;
  let now = 500_000;
  const dispose = installStaleChunkPreloadGuard(fakeWindow as unknown as Window, preloadStorage, () => { preloadReloads++; }, () => now);
  const firePreload = () => {
    let prevented = false;
    const ev = { preventDefault: () => { prevented = true; } } as unknown as Event;
    for (const fn of listeners.get("vite:preloadError") ?? []) fn(ev);
    return prevented;
  };
  assert.equal(firePreload(), true, "first vite:preloadError triggers 1-shot reload and prevents raw error");
  assert.equal(preloadReloads, 1);
  now += 2_000;
  assert.equal(firePreload(), false, "immediate second vite:preloadError does not loop so fallback UI renders");
  assert.equal(preloadReloads, 1);
  dispose();

  // Verify router.tsx and __root.tsx wiring keeps AuthProvider & PreviewHostBridge intact and hides raw asset URLs.
  const routerSrc = read("../router.tsx");
  assert.match(routerSrc, /isStaleChunkError/);
  assert.match(routerSrc, /STALE_CHUNK_MESSAGE/);
  assert.match(routerSrc, /Reload now/);
  assert.match(routerSrc, /defaultErrorComponent:\s*AppErrorComponent/);

  const rootSrc = read("../routes/__root.tsx");
  assert.match(rootSrc, /<AuthProvider>/);
  assert.match(rootSrc, /<PreviewHostBridge \/>/);
  assert.match(rootSrc, /installStaleChunkPreloadGuard/);
});
