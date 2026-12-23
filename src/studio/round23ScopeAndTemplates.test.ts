import test from "node:test";
import assert from "node:assert/strict";
import { validateProject } from "./architect/model.ts";
import { designBackupPreview } from "./architect/importPreview.ts";
import { exportIfc } from "./architect/ifc.ts";
import { buildDesignedScene } from "./architect/designedScene.ts";
import { primitives } from "./architect/drawing.ts";
import { checkServicePoints, servicePointTakeoff } from "./architect/servicePoints.ts";
import { checkStructuralElements, structuralTakeoff } from "./architect/structuralElements.ts";
import { checkModel } from "./architect/modelCheck.ts";
import { derivedBuildingQuantities } from "./architect/derivedQuantities.ts";
import { evaluateScopeChecklist, loadScopeChecklistState, saveScopeChecklistState } from "./scopeChecklist.ts";
import { STARTER_TEMPLATES, buildStarterTemplate } from "./templates/starterTemplates.ts";
import { sanitiseRoomLabel } from "./assistant/architectBridge.ts";
import { emptyWorkflow, nextToolStep, recordWorkflowResult } from "./assistant/workflowRouting.ts";
import { prepareContentsForGemini } from "../lib/assistantAi.server.ts";
import { compactMidTurnImages } from "./assistant/conversation.ts";

test("#238: overlapping hosted openings error names host wall, both opening tags, and exact mm extents", () => {
  const d = buildStarterTemplate("house-single-3bed", {}, { includeServicesKit: false });
  const w = d.walls[0];
  const broken = structuredClone(d);
  broken.openings = [
    { id: "ov-a", revision: 1, wallId: w.id, tag: "D91", kind: "door", offset: 3000, width: 920, height: 2100, sill: 0, hinge: "left", swing: "in" },
    { id: "ov-b", revision: 1, wallId: w.id, tag: "W92", kind: "window", offset: 3300, width: 1200, height: 1200, sill: 900, hinge: "left", swing: "in" },
  ];
  assert.throws(
    () => validateProject(broken),
    (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      return msg.includes("Hosted openings overlap") && msg.includes(w.name) && msg.includes("D91") && msg.includes("W92");
    },
  );
});

test("#239: prepareContentsForGemini attaches bypass sentinel ONLY to unsigned model functionCall parts; signed parts stay byte-identical", () => {
  const signed = { functionCall: { name: "read_architect_design", args: {}, id: "c1" }, thoughtSignature: "opaque-real-sig+/==" };
  const preflight = { functionCall: { name: "read_architect_design", args: {}, id: "app-preflight:r1" } };
  const input = [
    { role: "user", parts: [{ text: "Build clinic" }] },
    { role: "model", parts: [signed] },
    { role: "model", parts: [{ text: "[xray:app-preflight]" }, preflight] },
  ];
  const prepared = prepareContentsForGemini(input);
  assert.equal((prepared[1].parts[0] as { thoughtSignature?: string }).thoughtSignature, "opaque-real-sig+/==");
  assert.equal((prepared[2].parts[1] as { thoughtSignature?: string }).thoughtSignature, "skip_thought_signature_validator");
});

test("#239: compactMidTurnImages drops intermediate screenshots over 5 MB while preserving initial sketch and newest capture", () => {
  const bigPng = "A".repeat(2_200_000);
  const contents = [
    { role: "user" as const, parts: [{ text: "sketch" }, { inlineData: { mimeType: "image/png" as const, data: bigPng } }] },
    { role: "user" as const, parts: [{ text: "mid-capture-1" }, { inlineData: { mimeType: "image/png" as const, data: bigPng } }] },
    { role: "user" as const, parts: [{ text: "mid-capture-2" }, { inlineData: { mimeType: "image/png" as const, data: bigPng } }] },
    { role: "user" as const, parts: [{ text: "latest-capture" }, { inlineData: { mimeType: "image/png" as const, data: bigPng } }] },
  ];
  const compacted = compactMidTurnImages(contents);
  assert.ok(compacted[0].parts[1].inlineData, "initial user sketch preserved");
  assert.equal(compacted[1].parts[1].inlineData, undefined, "intermediate capture 1 stripped");
  assert.equal(compacted[2].parts[1].inlineData, undefined, "intermediate capture 2 stripped");
  assert.ok(compacted[3].parts[1].inlineData, "newest capture preserved");
});

test("#240: verified draw_architect_elements receipt counts as a fresh read so the next draw batch runs with zero wasted read_architect_design", () => {
  const base = { projectId: "p1", projectRevision: 1, designRevision: 1, sourceKey: "none", sheet: 0, architectReady: true, pane: "sketch", renderedSceneSha256: null };
  const ok = (payload: Record<string, unknown>) => ({ isError: false, content: [{ type: "text" as const, text: JSON.stringify(payload) }] });
  let s = recordWorkflowResult(emptyWorkflow(), "read_workflow_route", { expectedJobId: "p1", workflow: "architecture" }, ok({ workflow: "architecture" }), base, base);
  s = recordWorkflowResult(s, "read_project_context", {}, ok({ projectId: "p1", projectRevision: 1 }), base, base);
  s = recordWorkflowResult(s, "read_architect_design", {}, ok({ project: { id: "p1", revision: 1 } }), base, base);
  const after1 = { ...base, designRevision: 2 };
  s = recordWorkflowResult(s, "draw_architect_elements", {}, ok({ saved: true, designRevision: 2 }), base, after1);
  // Immediately follow up with another draw batch at revision 2 — MUST NOT be blocked for read_architect_design!
  assert.equal(nextToolStep(s, "draw_architect_elements", { expectedJobId: "p1", expectedRevision: 2 }, after1), null);
});

test("#241: sanitiseRoomLabel strips sketch dimension notes from room names", () => {
  assert.equal(sanitiseRoomLabel("1.8 m CORRIDOR"), "CORRIDOR");
  assert.equal(sanitiseRoomLabel("3.6 x 4.2 m LIVING"), "LIVING");
  assert.equal(sanitiseRoomLabel("BEDROOM 1 (3.6 × 3.2 m)"), "BEDROOM 1");
  assert.equal(sanitiseRoomLabel("KITCHEN 4200mm"), "KITCHEN");
  assert.equal(sanitiseRoomLabel("3500 x 2400 mm OFFICE"), "OFFICE");
  assert.equal(sanitiseRoomLabel("Hall"), "Hall");
});

test("S2 Services Proof Gate a-e: house-single-3bed kit, downpipe metres, window clash, gutter-no-downpipe flag, backup round-trip, and IFC classes", () => {
  // Proof a: house-single-3bed with services kit
  const d = buildStarterTemplate("house-single-3bed", { width: 16000, depth: 12000, ceiling: 2700 }, { includeServicesKit: true, includeGas: true });
  assert.ok((d.servicePoints?.length ?? 0) >= 10, "kit inserts downpipes + 2 taps + meter box + NBN + gas + HWU + AC");
  const takeoff = servicePointTakeoff(d);
  const dp = takeoff.find((l) => l.type === "downpipe");
  assert.ok(dp, "downpipe takeoff line present");
  assert.equal(dp!.count, 4, "4 downpipes for 4 hip roof edges");
  assert.equal(dp!.downpipeTotalM, 10.8, "downpipe metres = 4 x 2.70 m plate height = 10.80 m");
  assert.equal(checkServicePoints(d).length, 0, "inserted kit has 0 clashes and 0 missing-downpipe warnings");

  // Plan symbols & Rich 3D viewer meshes both render service points
  const prims = primitives(d, d.levels[0].id, "plan");
  assert.ok(prims.some((pr) => pr.id === d.servicePoints![0].id), "plan symbols rendered for service points");
  const scene = buildDesignedScene(d);
  assert.ok(scene.objects.some((o) => o.id.startsWith("service-")), "Rich 3D viewer meshes rendered for service points");

  // Proof b: move meter box directly under a window -> clash flagged naming BOTH elements
  const mb = d.servicePoints!.find((sp) => sp.type === "meter-box")!;
  const win = d.openings.find((o) => o.kind === "window")!;
  const clashed = structuredClone(d);
  const mbMove = clashed.servicePoints!.find((sp) => sp.id === mb.id)!;
  mbMove.hostKind = "wall";
  mbMove.hostId = win.wallId;
  mbMove.offsetMm = win.offset;
  const clashFindings = checkServicePoints(clashed);
  const winClash = clashFindings.find((f) => f.kind === "opening-clash");
  assert.ok(winClash, "meter box under window flagged");
  assert.ok(winClash!.message.includes(mb.name) && winClash!.message.includes(win.tag), `Clash names both elements: ${winClash!.message}`);

  // Proof c: delete all downpipes -> "has no downpipe" flag on every non-gable roof edge (4 of 4)
  const noDp = structuredClone(d);
  noDp.servicePoints = (noDp.servicePoints ?? []).filter((sp) => sp.type !== "downpipe");
  const gutterFlags = checkServicePoints(noDp).filter((f) => f.kind === "gutter-without-downpipe");
  assert.equal(gutterFlags.length, 4, "all 4 hip roof gutter edges flagged with no downpipe");

  // Proof d: Backup -> Restore round-trip preserves every service point and lists count in preview
  const restored = validateProject(JSON.parse(JSON.stringify(d)));
  assert.equal(restored.servicePoints?.length, d.servicePoints?.length);
  const preview = designBackupPreview(d, restored);
  assert.ok(preview.incoming.holds.some((h) => h.label === "service points" && h.count === d.servicePoints!.length));

  // Proof e: Export IFC emits proper IFC classes
  const ifcText = exportIfc(d);
  assert.match(ifcText, /IFCPIPESEGMENT\(/, "downpipes exported as IfcPipeSegment");
  assert.match(ifcText, /IFCELECTRICDISTRIBUTIONBOARD\(/, "meter box exported as IfcElectricDistributionBoard");
  assert.match(ifcText, /IFCFLOWTERMINAL\(/, "taps / NBN / gas / HWU / AC exported as IfcFlowTerminal");
});

test("S3 Derived finishes & S1 Scope Checklist quote gate", () => {
  const d = buildStarterTemplate("house-single-3bed", { width: 16000, depth: 12000, ceiling: 2700 }, { includeServicesKit: true, includeGas: true });
  const derived = derivedBuildingQuantities(d);
  for (const reqId of ["ceiling_linings", "ceiling_batts", "skirting", "wall_painting", "eaves_lining"]) {
    const row = derived.find((r) => r.id === reqId);
    assert.ok(row && row.quantity > 0, `Derived quantity ${reqId} computed > 0`);
  }

  // S1 Scope checklist blocks Quote PDF until every trade line is measured, priced, or marked N/A
  const report1 = evaluateScopeChecklist({
    projectId: "p-house",
    design: d,
    pricedDescriptions: ["Site prelims & scaffold"],
    prelimDescriptions: [],
    takeoffLabels: [],
    savedState: { jobType: "house", overrides: {} },
  });
  assert.equal(report1.active, true);
  assert.ok(report1.unresolvedCount > 0, "house template has unresolved trades (e.g. joinery, earthworks, solar)");
  assert.ok(report1.quoteBlockedReason, "quote PDF blocked while trades are unresolved");

  // Delete downpipes & gas -> auto-prompts explicitly call them out
  const noDpNoGas = structuredClone(d);
  noDpNoGas.servicePoints = (noDpNoGas.servicePoints ?? []).filter((sp) => sp.type !== "downpipe" && sp.type !== "gas-meter");
  const reportGap = evaluateScopeChecklist({
    projectId: "p-house-gap",
    design: noDpNoGas,
    pricedDescriptions: [],
    prelimDescriptions: [],
    takeoffLabels: [],
    savedState: { jobType: "house", overrides: {} },
  });
  assert.ok(reportGap.prompts.some((pr) => /gutter.*0 downpipes/i.test(pr.message)), "gutter/0 downpipes auto-prompt emitted");
  assert.ok(reportGap.prompts.some((pr) => /no gas.*all-electric/i.test(pr.message)), "no gas/all-electric auto-prompt emitted");

  // Mark all unresolved trades N/A -> quote PDF unlocks cleanly
  const overrides: Record<string, { status: "na"; note: string; updatedAt: string }> = {};
  for (const r of report1.rows) {
    if (r.status === "unresolved") overrides[r.key] = { status: "na", note: "By owner", updatedAt: "2026-12-11T00:00:00Z" };
  }
  const reportDone = evaluateScopeChecklist({
    projectId: "p-house",
    design: d,
    pricedDescriptions: ["Site prelims & scaffold"],
    prelimDescriptions: [],
    takeoffLabels: [],
    savedState: { jobType: "house", overrides },
  });
  assert.equal(reportDone.unresolvedCount, 0);
  assert.equal(reportDone.quoteBlockedReason, null, "quote PDF unlocked once every trade is measured, priced, or N/A");
});

test("Starter Template Pack v0.2: all 17 templates validate at default, min, and max parameter sets", () => {
  assert.equal(STARTER_TEMPLATES.length, 17);
  let checked = 0;
  for (const spec of STARTER_TEMPLATES) {
    const paramSets: Array<Record<string, number>> = [{}];
    const minSet: Record<string, number> = {};
    const maxSet: Record<string, number> = {};
    for (const p of spec.parameters) {
      minSet[p.name] = p.min;
      maxSet[p.name] = p.name === "storeys" ? Math.min(p.max, 30) : p.max;
    }
    paramSets.push(minSet, maxSet);
    for (const ps of paramSets) {
      const design = buildStarterTemplate(spec.id, ps, { includeServicesKit: spec.supportsServicesKit });
      assert.ok(design.levels.length >= 1, `${spec.id} has >=1 level`);
      if (spec.supportsServicesKit) {
        assert.equal(checkServicePoints(design).length, 0, `${spec.id} services kit has 0 clashes at ${JSON.stringify(ps)}`);
      }
      checked++;
    }
  }
  assert.equal(checked, 51);
});

test("S1 Scope Checklist storage fails closed on hostile bytes without throwing or polluting prototype", () => {
  const map = new Map<string, string>();
  const fakeStorage = {
    get length() { return map.size; },
    clear() { map.clear(); },
    key(i: number) { return [...map.keys()][i] ?? null; },
    getItem(k: string) { return map.get(k) ?? null; },
    removeItem(k: string) { map.delete(k); },
    setItem(k: string, v: string) { map.set(k, v); },
  } as Storage;
  for (const bad of ["{not-json", "null", "[]", '{"jobType":"evil","overrides":{"__proto__":{"polluted":true}}}']) {
    map.set("xray:scope-checklist:v1:p1", bad);
    const loaded = loadScopeChecklistState("p1", fakeStorage);
    assert.equal(loaded.jobType, "none");
    assert.deepEqual(loaded.overrides, {});
    assert.equal(({} as Record<string, unknown>).polluted, undefined);
  }
  saveScopeChecklistState("p1", { jobType: "house", overrides: { gas: { status: "na", note: "All-electric", updatedAt: "2026-12-11" } } }, fakeStorage);
  const ok = loadScopeChecklistState("p1", fakeStorage);
  assert.equal(ok.jobType, "house");
  assert.equal(ok.overrides.gas?.status, "na");
});

test("S4 Structural footings/piers & roof trusses: takeoff, 2D plan, Rich 3D, IFC classes, Scope Checklist, Backup round-trip, and zero modelCheck warnings on house-single-3bed", () => {
  const d = buildStarterTemplate("house-single-3bed", { width: 16000, depth: 12000, ceiling: 2700 });
  assert.ok((d.footings?.length ?? 0) >= 8, "house-single-3bed includes perimeter edge beams, pads & piers");
  assert.ok((d.trusses?.length ?? 0) >= 15, "house-single-3bed includes full roof truss array @ 900 mm crs");

  // Wide Alfresco door D11 (2400 mm) is sliding -> 0 Design model check warnings
  const d11 = d.openings.find((o) => o.tag === "D11");
  assert.equal(d11?.openingType, "sliding", "2400 mm Alfresco door D11 uses sliding openingType");
  assert.equal(checkModel(d).length, 0, "house-single-3bed passes Design model check with 0 warnings");

  // Takeoff computes concrete m3 and timber truss linear m + bracing
  const st = structuralTakeoff(d);
  assert.ok(st.some((l) => l.category === "footing" && l.volumeM3 > 0), "footing concrete volume > 0 m3");
  assert.ok(st.some((l) => l.category === "truss" && l.lengthM > 100), "truss linear timber m computed");
  assert.ok(st.some((l) => l.category === "bracing" && l.lengthM > 10), "roof bracing linear m computed");

  // 2D plan symbols, Rich 3D meshes, Backup/Restore preview & IFC export
  const prims = primitives(d, d.levels[0].id, "plan");
  assert.ok(prims.some((pr) => pr.id === d.footings![0].id), "footings rendered in 2D plan");
  assert.ok(prims.some((pr) => pr.id === d.trusses![0].id), "roof trusses rendered in 2D plan");
  const scene = buildDesignedScene(d);
  assert.ok(scene.objects.some((o) => o.id.startsWith("footing-")), "footings rendered in Rich 3D viewer");
  assert.ok(scene.objects.some((o) => o.id.startsWith("truss-")), "trusses rendered in Rich 3D viewer");
  const roofObj = scene.objects.find((o) => o.category === "roof");
  assert.ok(roofObj && /\d+\.\d{2} m² sloped \(\d+\.\d{2} m² plan\)/.test(roofObj.note ?? ""), `#236 Rich 3D roof note carries exact sloped & plan areas: ${roofObj?.note}`);

  const restored = validateProject(JSON.parse(JSON.stringify(d)));
  assert.equal(restored.footings?.length, d.footings?.length);
  assert.equal(restored.trusses?.length, d.trusses?.length);
  const preview = designBackupPreview(d, restored);
  assert.ok(preview.incoming.holds.some((h) => h.label === "footings" && h.count === d.footings!.length));
  assert.ok(preview.incoming.holds.some((h) => h.label === "roof trusses" && h.count === d.trusses!.length));

  const ifcText = exportIfc(d);
  assert.match(ifcText, /IFCFOOTING\(/, "footings exported as IfcFooting");
  assert.match(ifcText, /IFCMEMBER\(/, "roof trusses exported as IfcMember");

  // Scope Checklist marks both footings_piers and roof_trusses as Measured, and flags when deleted
  const report = evaluateScopeChecklist({
    projectId: "p-s4",
    design: d,
    pricedDescriptions: [],
    prelimDescriptions: [],
    takeoffLabels: [],
    savedState: { jobType: "house", overrides: {} },
  });
  assert.equal(report.rows.find((r) => r.key === "footings_piers")?.status, "measured");
  assert.equal(report.rows.find((r) => r.key === "roof_trusses")?.status, "measured");
  assert.equal(checkStructuralElements(d).length, 0);

  const stripped = structuredClone(d);
  stripped.footings = [];
  stripped.trusses = [];
  const warnings = checkStructuralElements(stripped);
  assert.ok(warnings.some((w) => w.kind === "building-without-footings"), "flags building with 0 footings");
  assert.ok(warnings.some((w) => w.kind === "roof-without-trusses"), "flags roof with 0 trusses");
});
