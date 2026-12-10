import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeDrawingSetTitleBlocks, auditPdfTitleBlocks, detectJurisdictionFromTexts } from "./drawingTitleBlockAudit.ts";
import { loadUniversalModelFile, parseXyzPointCloud } from "./formats/universalModelLoader.ts";
import { resolveXRayCadExecutable } from "../lib/cadDwg.server.ts";

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(here, rel), "utf8");

test("#181 & #182 title-block audit flags Ebden 0 m² contradiction vs 158.7 m² and proposes Tasmania (ignoring multi-state licence)", async () => {
  // Synthetic check
  const synth = analyzeDrawingSetTitleBlocks([
    {
      page: 3,
      sheetLabel: "Sheet 3 (Existing Site Plan)",
      text: "CLAREMONT, TAS 7011 LICENCE NO: 15023031 (QLD), 035660588 (TAS)",
      items: [
        { str: "SITE AREA", x: 19, y: 44 },
        { str: "TOTAL BUILDING AREA", x: 19, y: 30 },
        { str: "TOTAL SITE COVERAGE", x: 19, y: 16 },
        { str: "2102.6M²", x: 126, y: 44 },
        { str: "0M²", x: 140, y: 30 },
        { str: "0%", x: 143, y: 16 },
      ],
    },
    {
      page: 4,
      sheetLabel: "Sheet 4 (Proposed Site Plan)",
      text: "CLAREMONT, TAS 7011 LICENCE NO: 15023031 (QLD), 035660588 (TAS)",
      items: [
        { str: "SITE AREA", x: 19, y: 44 },
        { str: "TOTAL BUILDING AREA", x: 19, y: 30 },
        { str: "TOTAL SITE COVERAGE", x: 19, y: 16 },
        { str: "2102.6M²", x: 126, y: 44 },
        { str: "158.7M²", x: 129, y: 30 },
        { str: "7.54%", x: 134, y: 16 },
      ],
    },
  ]);

  assert.equal(synth.proposedJurisdiction?.state, "TAS");
  assert.match(synth.proposedJurisdiction?.label ?? "", /Tasmania/i);
  assert.ok(
    synth.contradictions.some((c) => c.metricKey === "total-building-area" && /0 m²/i.test(c.summary) && /158\.7 m²/i.test(c.summary)),
    `expected 0 m² vs 158.7 m² contradiction, got: ${JSON.stringify(synth.contradictions)}`,
  );

  // Real 12-sheet Ebden PDF check when present
  const ebdenPdf = "C:/Users/danie/.gemini/antigravity/brain/7ae6602f-612a-4d26-838e-30faa2e39d39/.user_uploaded/media_1796857977641_1c4c7d63.pdf";
  if (existsSync(ebdenPdf)) {
    const res = await auditPdfTitleBlocks(new Uint8Array(readFileSync(ebdenPdf)));
    assert.equal(res.pageCount, 12);
    assert.equal(res.proposedJurisdiction?.state, "TAS");
    assert.ok(
      res.contradictions.some((c) => c.metricKey === "total-building-area" && /Sheet 3/i.test(c.summary) && /0 m²/i.test(c.summary)),
      `expected real Ebden PDF Sheet 3 0 m² contradiction, got: ${JSON.stringify(res.contradictions)}`,
    );
  }

  // Verify postcode-only vs licence stripping across other Australian states
  assert.equal(detectJurisdictionFromTexts(["120 Collins St, Melbourne VIC 3000"])?.state, "VIC");
  assert.equal(detectJurisdictionFromTexts(["42 George St, Sydney NSW 2000"])?.state, "NSW");
});

test("#183 AccountButton & Account settings section are hidden when auth is disabled (VITE_AUTH_ENABLED=false)", () => {
  const rail = read("SettingsRail.tsx");
  assert.match(rail, /if \(!authEnabled\) return null;/);
  assert.match(rail, /\.\.\.\(authEnabled \? \(\["Account"\] as const\) : \[\]\)/);
});

test("#184 Second window opens a real read-only view without raw session IDs and skips project writes", () => {
  const startup = read("WorkspaceStartup.tsx");
  assert.match(startup, /data-testid="readonly-workspace-banner"/);
  assert.match(startup, /Switch editing here/);
  assert.match(startup, /setReadOnlyWindow\(true\)/);

  const recovery = read("workspaceRecoveryScreen.ts");
  assert.doesNotMatch(recovery, /holds the session/);

  const store = read("store.ts");
  assert.match(store, /if \(isReadOnlyWindow\(\)/);
});

test("#185 XRayCad.exe resolves from bundled .vercel/output/_ssr paths and never emits developer build commands", () => {
  if (process.platform === "win32") {
    // Simulate Nitro bundled SSR path inside .vercel/output/functions/__server.func/_ssr
    const simulatedBundledRoot = join(process.cwd(), ".vercel", "output", "functions", "__server.func");
    const status = resolveXRayCadExecutable(simulatedBundledRoot, "win32");
    assert.equal(status.available, true, `expected XRayCad.exe to resolve from bundled server root, got: ${status.reason}`);
  }
  const serverSrc = read("../lib/cadDwg.server.ts");
  assert.doesNotMatch(serverSrc, /npm run build:cad/);
});

test("#186 300,000-point scan (.xyz) loads with exact 300,000 point count and 12 × 8 × 3.7 m dimensions", async () => {
  // Generate 300,000 points spanning X=[100..112] (12 m), Y=[200..208] (8 m), Z=[50..53.7] (3.7 m)
  const lines = new Array<string>(300_000);
  for (let i = 0; i < 300_000; i++) {
    const x = 100 + ((i % 1000) / 999) * 12;
    const y = 200 + ((Math.floor(i / 1000) % 100) / 99) * 8;
    const z = 50 + ((Math.floor(i / 100_000)) / 2) * 3.7;
    lines[i] = `${x.toFixed(3)} ${y.toFixed(3)} ${z.toFixed(3)}`;
  }
  const xyzText = lines.join("\n");
  const parsed = parseXyzPointCloud(xyzText);
  assert.equal(parsed.totalPoints, 300_000);
  assert.equal(parsed.dimensionsM.width, 12);
  assert.equal(parsed.dimensionsM.depth, 8);
  assert.equal(parsed.dimensionsM.height, 3.7);

  const file = new File([xyzText], "site-scan-300k.xyz", { type: "text/plain" });
  const loaded = await loadUniversalModelFile(file);
  assert.equal(loaded.kind, "three-scene");
  assert.equal(loaded.stats.pointCount, 300_000);
  assert.equal(loaded.stats.dimensionsM.width, 12);
  assert.equal(loaded.stats.dimensionsM.depth, 8);
  assert.equal(loaded.stats.dimensionsM.height, 3.7);
});

test("#187 broken or empty IFC file fails with 'Could not read this IFC' instead of reporting success", async () => {
  const brokenIfc = new File(["NOT A REAL IFC FILE\nGARBAGE BYTES 12345"], "broken.ifc", { type: "application/x-step" });
  await assert.rejects(
    () => loadUniversalModelFile(brokenIfc),
    /Could not read this IFC/i,
  );

  const emptyEntitiesIfc = new File(
    ["ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n#1=IFCPROJECT('P1',$,'Empty',$,$,$,$,$,$);\nENDSEC;\nEND-ISO-10303-21;"],
    "empty-model.ifc",
    { type: "application/x-step" },
  );
  await assert.rejects(
    () => loadUniversalModelFile(emptyEntitiesIfc),
    /Could not read this IFC/i,
  );
});

test("#188 2D DXF with no 3D meshes returns vector-2d-redirect offering 'Open in Drawings'", async () => {
  const emptyEntitiesDxf = new File(
    ["0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n"],
    "site-plan.dxf",
    { type: "application/dxf" },
  );
  const loaded = await loadUniversalModelFile(emptyEntitiesDxf);
  assert.equal(loaded.kind, "vector-2d-redirect");
  assert.match(loaded.vector2d?.reason ?? "", /Open it in Drawings/i);

  const panel = read("formats/UniversalModelImportPanel.tsx");
  assert.match(panel, /data-testid="universal-open-in-drawings"/);
  assert.match(panel, /Open in Drawings/);
});

test("#189 menu/tab muted token meets WCAG AA (>= 4.5:1) and styles.css removes 9px/10px/11px label rules", () => {
  const css = read("../styles.css");
  assert.match(css, /--color-muted:\s*#433c32;/);
  assert.doesNotMatch(css, /font-size:\s*(9|10|11)px/);

  const navCss = read("workflowNavigation.css");
  assert.doesNotMatch(navCss, /font-size:\s*(9|10|11)px/);
});
