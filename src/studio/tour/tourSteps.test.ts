import test from "node:test";
import assert from "node:assert/strict";
import {
  TOUR_CATEGORIES,
  XRAY_TOUR_STEPS,
  getTourCategoriesForTrade,
  getTourStepsForTrade,
} from "./tourSteps.ts";
import { WALKTHROUGH_VIDEOS, findWalkthroughVideoById } from "../assistant/walkthroughVideos.ts";

test("guided tour steps follow chronological end-to-end industry order", () => {
  const allSteps = getTourStepsForTrade("all");
  assert.equal(allSteps.length, XRAY_TOUR_STEPS.length);

  for (let i = 1; i < allSteps.length; i++) {
    const prev = allSteps[i - 1];
    const curr = allSteps[i];
    const prevCatOrder = TOUR_CATEGORIES.find((c) => c.id === prev.category)!.order;
    const currCatOrder = TOUR_CATEGORIES.find((c) => c.id === curr.category)!.order;
    assert.ok(
      prevCatOrder < currCatOrder || (prevCatOrder === currCatOrder && prev.stageOrder < curr.stageOrder),
      `step ${prev.id} (${prev.category}:${prev.stageOrder}) precedes ${curr.id} (${curr.category}:${curr.stageOrder})`,
    );
  }
});

test("every guided tour step has valid targets and matching walkthrough video when specified", () => {
  for (const step of XRAY_TOUR_STEPS) {
    assert.ok(step.targetSelectors.length > 0, `${step.id} has target selectors`);
    assert.ok(step.instruction.length > 10, `${step.id} has plain-English instruction`);
    if (step.videoId) {
      assert.ok(findWalkthroughVideoById(step.videoId), `${step.id} videoId ${step.videoId} exists in manifest`);
    }
  }
});

test("trade filtering scopes guided tour steps and categories while retaining showAll", () => {
  const qsSteps = getTourStepsForTrade("quantity-surveying");
  assert.ok(qsSteps.some((s) => s.id === "measure-runs-areas"));
  assert.ok(qsSteps.some((s) => s.id === "estimate-pricing-quote"));
  assert.ok(!qsSteps.some((s) => s.id === "design-sketch-3d"), "QS tour skips architectural sketching");
  assert.ok(!qsSteps.some((s) => s.id === "visualise-ai-render"), "QS tour skips AI renders");

  const architectSteps = getTourStepsForTrade("architect");
  assert.ok(architectSteps.some((s) => s.id === "design-sketch-3d"));
  assert.ok(architectSteps.some((s) => s.id === "visualise-ai-render"));
  assert.ok(!architectSteps.some((s) => s.id === "estimate-pricing-quote"), "architect tour skips supplier pricing");

  const allViaFlag = getTourStepsForTrade("quantity-surveying", { showAll: true });
  assert.equal(allViaFlag.length, XRAY_TOUR_STEPS.length);

  const categories = getTourCategoriesForTrade("quantity-surveying");
  assert.deepEqual(
    categories.map((c) => c.id),
    ["upload-open", "calibrate-scale", "measure-design", "checks-standards", "takeoff-quote-export"],
  );
});

test("interactive click-through tour highlights specific controls, keeps bottom dock stationary, and plays video in Live Assistant without closing tour", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const dir = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
  const tourSrc = fs.readFileSync(path.join(dir, "XRayGuidedTour.tsx"), "utf8");
  const cssSrc = fs.readFileSync(path.join(dir, "tour.css"), "utf8");
  const studioSrc = fs.readFileSync(path.join(dir, "..", "Studio.tsx"), "utf8");

  // Stationary bottom dock (never top-anchored over header controls)
  assert.match(tourSrc, /data-testid="xray-tour-bottom-dock"/);
  assert.match(cssSrc, /\.xray-tour-bottom-dock[\s\S]*bottom:\s*max\(10px/);
  assert.doesNotMatch(cssSrc, /\.xray-tour-top-bar/);

  // Slow-flashing button outline without dimming curtain
  assert.match(cssSrc, /@keyframes xrayTourSlowFlash/);
  assert.doesNotMatch(cssSrc, /9999px/);

  // Playing video opens Live Assistant without calling onClose() or setTourOpen(false)
  assert.doesNotMatch(tourSrc, /onPlayStageVideo\([\s\S]{0,80}onClose\(\)/);
  assert.doesNotMatch(studioSrc, /onPlayStageVideo=\{\(videoId\)\s*=>\s*\{\s*setTourOpen\(false\)/);

  // Every step enables interactive click/change advancement
  for (const step of XRAY_TOUR_STEPS) {
    assert.equal(step.advanceOnTargetClick, true, `${step.id} must advance on direct user interaction`);
  }

  // Step 2 still has something to point at on tablet and phone, where the header trade selector is inside the closed Menu
  const step2 = XRAY_TOUR_STEPS.find((s) => s.id === "select-industry-trade");
  assert.ok(step2?.targetSelectors.includes("select[aria-label='Filter tour by industry or trade']"));
  assert.match(tourSrc, /aria-label="Filter tour by industry or trade"/);

  // On a phone the callout is pinned from the bottom, so it has to use the height that includes the intro hint
  assert.match(tourSrc, /\{ bottom: `\$\{reserved \+ 12\}px` \}/);

  // A ring on a control inside the dock is drawn above the dock, not behind it
  const tourCss = fs.readFileSync(path.join(dir, "tour.css"), "utf8");
  const zIndexOf = (selector: string) => Number(new RegExp(`\\n${selector.replace(/\./g, "\\.")} \\{[^}]*z-index: (\\d+)`).exec(tourCss)?.[1]);
  assert.ok(zIndexOf(".xray-tour-spotlight.is-on-dock") > zIndexOf(".xray-tour-bottom-dock"));
  assert.match(tourSrc, /spotlight\.onDock \? "is-on-dock" : ""/);

  // Step 7 spotlight targets Architectural workspace Wall tool and reliably switches from Source annotations even with a PDF loaded
  const step7 = XRAY_TOUR_STEPS.find((s) => s.id === "design-sketch-3d");
  assert.ok(step7, "Step 7 (design-sketch-3d) exists");
  assert.equal(step7.pane, "sketch");
  assert.ok(step7.targetSelectors.includes('button[data-tool="wall"]'));
  assert.ok(step7.targetSelectors.includes('button[data-sketch-tab="architect"]'));
  assert.ok(step7.targetSelectors.includes('nav[aria-label="Sketch workspaces"] button:first-child'));
  assert.match(tourSrc, /xray:expand-top-row[\s\S]{0,80}design-tools/);
  assert.match(tourSrc, /xray:open-architect-workspace/);
  assert.match(tourSrc, /nav\[aria-label="Sketch workspaces"\] button:first-child/);
  assert.match(tourSrc, /waitingForWall/);
  assert.match(studioSrc, /data-sketch-tab="architect"/);
  assert.match(studioSrc, /addEventListener\("xray:open-architect-workspace"/);

  // Engineering 3D belongs under Visualise/3D (measure-design), NOT Checks (checks-standards),
  // and cleanly spotlights Open Demo folder, Engineering 3D tab, or the Demo folder tab.
  const engStep = XRAY_TOUR_STEPS.find((s) => s.id === "engineering-3d-demo");
  assert.ok(engStep, "Engineering 3D step exists");
  assert.equal(engStep.category, "measure-design");
  assert.equal(engStep.pane, "model");
  assert.ok(engStep.targetSelectors.includes('button[data-testid="open-demo-folder-btn"]'));
  assert.ok(engStep.targetSelectors.includes('button[data-engineering-studio-tab="true"]'));
  assert.ok(engStep.targetSelectors.includes('button[data-demo-folder-tab="true"]'));
  assert.match(engStep.instruction, /Demo folder tab/i);
  const checksCat = TOUR_CATEGORIES.find((c) => c.id === "checks-standards");
  assert.ok(checksCat && !/engineering/i.test(checksCat.description));

  // #140: Tour never closes on blur, focusout, or visibilitychange
  assert.doesNotMatch(tourSrc, /addEventListener\(\s*["'](?:blur|focusout|visibilitychange)["']/);

  // Steps 5, 8, 9, 12 spotlight regression guards (#29/#30):
  // - Step 5 never matches the collapse chevron button[aria-controls="top-row-measure-tools"]
  const step5 = XRAY_TOUR_STEPS.find((s) => s.id === "measure-runs-areas");
  assert.ok(step5 && !step5.targetSelectors.includes('button[aria-controls="top-row-measure-tools"]'));
  // - Step 12 targets collapsed <details> summary first, and XRayGuidedTour skips controls inside collapsed <details>
  const step12 = XRAY_TOUR_STEPS.find((s) => s.id === "trade-worksheets");
  assert.ok(step12 && step12.targetSelectors[0]?.includes("details:not([open]) > summary"));
  assert.match(tourSrc, /el\.closest\("details:not\(\[open\]\)"\)/);
  // - XRayGuidedTour scrolls bottom targets clear of the fixed bottom dock and tracks layout reflows
  assert.match(tourSrc, /scrollTargetClearOfDock/);
  assert.match(tourSrc, /window\.setInterval\(/);

  // EngineeringStudio3D directly imports sourceBuilding.css so opening the Demo folder tab cold never collapses layout
  const eng3dSrc = fs.readFileSync(path.join(dir, "..", "engineering", "EngineeringStudio3D.tsx"), "utf8");
  assert.match(eng3dSrc, /import "\.\.\/sourceBuilding\.css";/);

  // Every walkthrough video file exists on disk (non-empty) and its durationLabel matches durationSec
  const publicDir = path.resolve(dir, "..", "..", "..", "public");
  for (const video of WALKTHROUGH_VIDEOS) {
    const filePath = path.join(publicDir, video.videoUrl.replace(/^\//, ""));
    assert.equal(fs.existsSync(filePath), true, `missing walkthrough video on disk: ${filePath}`);
    assert.ok(fs.statSync(filePath).size > 100_000, `${video.id} webm on disk should be a non-trivial recording`);
    const expectedLabel = `${Math.floor(video.durationSec / 60)}:${String(video.durationSec % 60).padStart(2, "0")}`;
    assert.equal(video.durationLabel, expectedLabel, `${video.id} durationLabel matches durationSec`);
  }
});
