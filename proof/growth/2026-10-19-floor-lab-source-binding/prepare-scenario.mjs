import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const root = resolve("proof/growth/2026-10-19-floor-lab-source-binding");
await mkdir(root, { recursive: true });

const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.HelveticaBold);
for (const pageNumber of [1, 2]) {
  const page = pdf.addPage([612, 792]);
  page.drawText(`SYNTHETIC FLOOR LAB QA · PAGE ${pageNumber}`, {
    x: 48,
    y: 740,
    size: 14,
    font,
    color: rgb(0.15, 0.18, 0.2),
  });
  page.drawText("No customer drawing, project record, or measured geometry is included.", {
    x: 48,
    y: 712,
    size: 10,
    font,
    color: rgb(0.25, 0.28, 0.3),
  });
  page.drawRectangle({
    x: 48,
    y: 500 - pageNumber * 30,
    width: 516,
    height: 12,
    borderWidth: 1,
    borderColor: rgb(0.1, 0.25, 0.3),
  });
}
const pdfBytes = await pdf.save({ useObjectStreams: false });
const base64 = Buffer.from(pdfBytes).toString("base64");

const browserFixture = `(() => {
  const realFetch = window.fetch.bind(window);
  window.__floorLabTraceRequests = [];
  window.__floorLabStaleAReleased = false;
  window.__floorLabStaleAConsumed = false;
  const responseFor = (request) => {
    const page = Number(request.page);
    const length = request.name.includes("-B-") ? (page === 2 ? 5.2 : 4.2) : 3.6;
    const points = [
      0, 0, 0, length, 0, 0, length, 0, 0.09, 0, 0, 0.09,
      0, 2.4, 0, length, 2.4, 0, length, 2.4, 0.09, 0, 2.4, 0.09,
    ];
    const scene = {
      schema: "xray.source-building/v1",
      source: { name: request.name, sha256: request.sha256, pageCount: 2 },
      units: "m",
      coordinateSystem: "Synthetic plan coordinates in metres; Y up.",
      bounds: { min: [0, 0, 0], max: [length, 2.4, 0.09] },
      materials: { wall: { color: "#d5d0c5", roughness: 0.8 } },
      objects: [{
        id: \`synthetic-\${request.name}-sheet-\${page}\`,
        category: "wall",
        label: \`\${request.name} · sheet \${page} · \${length} m synthetic wall\`,
        positions: points,
        indices: [0,1,2,0,2,3,4,6,5,4,7,6,0,4,5,0,5,1,3,2,6,3,6,7,0,3,7,0,7,4,1,5,6,1,6,2],
        material: "wall",
        sourceRefs: [{ page, region: [48, 500, 564, 512], evidenceState: "traced", note: "Synthetic browser fixture only." }],
        evidenceState: "traced",
      }],
      assumptions: ["Synthetic browser fixture only; no customer or verified construction geometry."],
      sourceSheets: [
        { page: 1, title: "Synthetic plan page 1", width: 612, height: 792, role: "plan" },
        { page: 2, title: "Synthetic plan page 2", width: 612, height: 792, role: "plan" },
      ],
      summary: { wallRuns: 1, openings: 0, roofFaces: 0, objects: 1, visibleNamedRooms: 0, method: "isolated synthetic browser fixture", status: "synthetic" },
    };
    return new Response(JSON.stringify({
      schema: "xray.plan-trace-result/v1",
      selection: { mode: "selected", page, checkedPages: 1, traceablePages: 1, failedPages: 0 },
      scene,
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const hold = (globalName, request) => new Promise((resolve) => {
    window[globalName] = () => {
      if (globalName === "__releaseFloorLabTraceA") window.__floorLabStaleAReleased = true;
      resolve(responseFor(request));
    };
  });
  window.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url;
    if (url.endsWith("/api/plan-trace")) {
      const request = JSON.parse(init.body);
      window.__floorLabTraceRequests.push({ name: request.name, sha256: request.sha256, page: request.page });
      if (request.name === "Synthetic-A-A101.pdf") {
        const response = await hold("__releaseFloorLabTraceA", request);
        const readText = response.text.bind(response);
        response.text = async () => {
          window.__floorLabStaleAConsumed = true;
          return readText();
        };
        return response;
      }
      if (request.name === "Synthetic-B-A101.pdf" && Number(request.page) === 1 && !window.__releasedFloorLabTraceB1)
        return hold("__releaseFloorLabTraceB1", request);
      return responseFor(request);
    }
    if (url.endsWith("/api/wall-framing"))
      return new Response(JSON.stringify({ error: "Synthetic source-isolation proof does not run framing." }), { status: 503, headers: { "Content-Type": "application/json" } });
    return realFetch(input, init);
  };
})();`;

const bootstrap = `(async () => {
  const { useStudio } = await import("/src/studio/store.ts");
  const { inspectPlanBytes } = await import("/src/studio/documents.ts");
  await useStudio.getState().hydratePersistence();
  const bytes = Uint8Array.from(atob(${JSON.stringify(base64)}), (character) => character.charCodeAt(0));
  const imported = await inspectPlanBytes({ name: "Synthetic-A-A101.pdf", bytes, source: "web" }, "2026-10-19T00:00:00.000Z");
  await useStudio.getState().importPlan(imported);
  const state = useStudio.getState();
  const document = state.job.documents.find((entry) => entry.id === state.job.activeDocumentId);
  if (!document || document.sha256 !== state.activePlanBinary?.sha256 || state.activePlanProjectId !== state.job.id)
    throw Error("The synthetic source did not land in the expected active project binding");
  return { project: state.job.name, projectId: state.job.id, document: document.name, documentId: document.id, sha256: document.sha256, pageCount: document.pageCount };
})()`;

const switchProject = `(async () => {
  const { useStudio } = await import("/src/studio/store.ts");
  const current = useStudio.getState();
  const binary = current.activePlanBinary;
  if (!binary) throw Error("Synthetic source A is missing before the project switch");
  const document = { ...current.job.documents.find((entry) => entry.id === current.job.activeDocumentId), id: "synthetic-document-b", name: "Synthetic-B-A101.pdf", sha256: binary.sha256, pageCount: 2 };
  const job = { ...current.job, id: "synthetic-project-b", name: "Synthetic Project B", documents: [document], activeDocumentId: document.id, revision: 1 };
  useStudio.setState({
    job,
    activePlanBinary: { ...binary, documentId: document.id, name: document.name },
    activePlanProjectId: job.id,
    sheet: 0,
    persistenceHydrated: true,
    hydrationStatus: "ready",
    persistenceRecoveryBlocked: false,
    projectWriteStale: false,
    assetReadiness: { document: { state: "ready", message: null }, photos: {} },
  });
  return { projectId: job.id, documentId: document.id, document: document.name, page: 1 };
})()`;

const scenario = [
  ["context", "synthetic"],
  ["init-script", "synthetic", browserFixture],
  ["navigate", "synthetic", "{{ORIGIN}}/floor-lab"],
  ["wait", "synthetic", "document.querySelector('.project-floor-status')?.textContent === 'UNAVAILABLE'", 60000],
  ["eval", "synthetic", `(() => {
    const text = document.body.innerText;
    if (!text.includes("Open a drawing to generate its model")) throw Error("Empty Floor Lab did not ask for an active drawing");
    if (/The Apartment|Ruffles sample|Caroline/.test(text)) throw Error("A prepared or sample building leaked into the empty project route");
    if (document.querySelector("canvas")) throw Error("The empty project route rendered a model canvas");
    return { emptyState: true, noSampleModel: true, modelCanvases: 0 };
  })()`],
  ["screenshot", "synthetic", "floor-lab-empty-no-sample.png"],
  ["navigate", "synthetic", "{{ORIGIN}}/"],
  ["wait", "synthetic", "document.querySelector('.workbench')?.dataset.hydrationStatus === 'ready'", 60000],
  ["eval", "synthetic", bootstrap],
  ["navigate", "synthetic", "{{ORIGIN}}/floor-lab"],
  ["wait", "synthetic", "window.__floorLabTraceRequests?.length === 1", 60000],
  ["eval", "synthetic", switchProject],
  ["wait", "synthetic", "window.__floorLabTraceRequests?.length === 2", 60000],
  ["eval", "synthetic", `(() => {
    const body = document.body.innerText;
    const canvas = document.querySelector("canvas");
    const requests = window.__floorLabTraceRequests;
    if (!body.includes("Synthetic Project B") || !body.includes("Synthetic-B-A101.pdf")) throw Error("The route did not switch its visible project and source identity");
    if (canvas) throw Error("The previous project model stayed visible while project B is still tracing");
    if (requests[0].name !== "Synthetic-A-A101.pdf" || requests[1].name !== "Synthetic-B-A101.pdf") throw Error("Trace requests lost their respective drawing identity");
    if (!document.querySelector(".project-floor-loading")) throw Error("Project B did not show the active trace progress state");
    return { projectSwitch: "A → B", visibleProject: "Synthetic Project B", visibleDrawing: "Synthetic-B-A101.pdf", staleModelVisibleDuringTrace: false, requests };
  })()`],
  ["screenshot", "synthetic", "floor-lab-project-switch-loading.png"],
  ["eval", "synthetic", `(() => {
    if (typeof window.__releaseFloorLabTraceB1 !== "function") throw Error("Synthetic project B trace gate was not installed");
    window.__releasedFloorLabTraceB1 = true;
    window.__releaseFloorLabTraceB1();
    return { released: "project B page 1" };
  })()`],
  ["wait", "synthetic", "document.querySelector('.project-floor-evidence')?.innerText.includes('Selected source sheet 1') && document.querySelector('canvas') !== null", 60000],
  ["eval", "synthetic", `(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    useStudio.getState().setSheet(1);
    return { selectedPage: useStudio.getState().sheet + 1 };
  })()`],
  ["wait", "synthetic", "window.__floorLabTraceRequests?.length === 3 && document.querySelector('.project-floor-evidence')?.innerText.includes('Selected source sheet 2')", 60000],
  ["eval", "synthetic", `(() => {
    const binding = document.querySelector(".project-floor-header").innerText;
    const evidence = document.querySelector(".project-floor-evidence").innerText;
    const viewer = document.querySelector('[aria-label="Automatic plan trace 3D model"]');
    const requests = window.__floorLabTraceRequests;
    if (!binding.includes("Synthetic Project B") || !binding.includes("Synthetic-B-A101.pdf")) throw Error("The active source identity was not retained in the header");
    if (!evidence.includes("Selected source sheet 2")) throw Error("The model did not follow the selected second sheet");
    if (!viewer?.querySelector("canvas")) throw Error("The interactive source-derived model did not mount");
    if (requests[2].name !== "Synthetic-B-A101.pdf" || requests[2].page !== 2) throw Error("Page 2 was not traced from project B's active drawing");
    if (document.body.innerText.includes("Synthetic-A-A101.pdf")) throw Error("Project A's drawing name leaked into project B's UI");
    if (!document.body.innerText.includes("This model is bound to the active project, drawing hash, and selected page")) throw Error("Source-bound model disclosure is missing");
    const canvas = viewer.querySelector("canvas");
    return { project: "Synthetic Project B", drawing: "Synthetic-B-A101.pdf", page: 2, sourceHash: requests[2].sha256, traceRequestCount: requests.length, interactiveCanvas: { width: canvas.width, height: canvas.height, clientWidth: canvas.clientWidth, clientHeight: canvas.clientHeight }, rendererNotice: document.querySelector("[role=status]")?.innerText ?? null };
  })()`],
  ["eval", "synthetic", `(() => {
    if (typeof window.__releaseFloorLabTraceA !== "function") throw Error("The stale project A response was not held for the race check");
    window.__releaseFloorLabTraceA();
    return { released: "stale project A response after project B page 2 rendered" };
  })()`],
  ["wait", "synthetic", "window.__floorLabStaleAConsumed === true", 60000],
  ["eval", "synthetic", `(() => {
    const body = document.body.innerText;
    if (!body.includes("Synthetic Project B") || !body.includes("Selected source sheet 2")) throw Error("A late project A result replaced the active project B page 2 model");
    if (body.includes("Synthetic-A-A101.pdf")) throw Error("A late project A result contaminated project B's visible route");
    return { lateOldResultDiscarded: true, currentProject: "Synthetic Project B", currentSheet: 2 };
  })()`],
  ["viewport", "synthetic", 1280, 800],
  ["eval", "synthetic", `(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
    if (overflow) throw Error("Desktop Floor Lab layout overflows horizontally");
    return { viewport: [innerWidth, innerHeight], horizontalOverflow: false };
  })()`],
  ["screenshot", "synthetic", "floor-lab-project-b-page-2-desktop.png"],
  ["viewport", "synthetic", 390, 844],
  ["eval", "synthetic", `(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth) throw Error("Mobile Floor Lab layout overflows horizontally");
    for (const element of document.querySelectorAll(".project-floor-lab button, .project-floor-lab a, .project-floor-lab select")) {
      const rect = element.getBoundingClientRect();
      if (rect.width < 44 || rect.height < 44) throw Error("Mobile interaction target is smaller than 44px: " + element.textContent.trim());
    }
    return { viewport: [innerWidth, innerHeight], horizontalOverflow: false, touchTargetsAtLeast44px: true };
  })()`],
  ["screenshot", "synthetic", "floor-lab-project-b-page-2-mobile.png"],
  ["errors", "synthetic"],
];

await writeFile(resolve(root, "scenario.json"), `${JSON.stringify(scenario, null, 2)}\n`);
console.log(JSON.stringify({ scenario: resolve(root, "scenario.json"), syntheticPdfBytes: pdfBytes.byteLength, source: "two-page synthetic PDF; no customer data" }));
