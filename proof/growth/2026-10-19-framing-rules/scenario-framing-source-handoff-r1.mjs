import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve("proof/growth/2026-10-19-framing-rules");
const baselinePath = resolve(root, "scenario-fr04-visible-stagger-r29.json");
const outputPath = resolve(root, "scenario-framing-source-handoff-r6.json");
const scenario = JSON.parse(await readFile(baselinePath, "utf8"));

scenario[1] = ["navigate", "synthetic", "{{ORIGIN}}/"];
for (const operation of scenario) {
  if (operation[0] === "eval" && typeof operation[2] === "string") {
    operation[2] = operation[2].replaceAll(
      "[aria-label=Generated wall framing 3D model]",
      "[aria-label=\\\"Generated wall framing 3D model\\\"]",
    );
  }
}
scenario.splice(7, 0,
  ["eval", "synthetic", `(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const { createSyntheticWalkBuilding } = await import("/src/studio/testFixtures/syntheticWalkBuilding.ts");
    useStudio.getState().setDesignedBuilding(createSyntheticWalkBuilding());
    return { syntheticAuthoredModelBound: true };
  })()`],
  ["wait", "synthetic", `!![...document.querySelectorAll("button")].find(button => button.textContent?.trim() === "Authored design · not measured from PDF")`, 15000],
  ["eval", "synthetic", `(() => {
    const button = [...document.querySelectorAll("button")].find(item => item.textContent?.trim() === "Authored design · not measured from PDF");
    if (!button) throw Error("Authored-design selector is missing after binding the synthetic design");
    button.click();
    return { selected: button.textContent.trim() };
  })()`],
  ["wait", "synthetic", `document.querySelector("[data-testid=saved-model-framing-settings-notice]")?.textContent?.includes("Authored design selected.") === true`, 15000],
  ["viewport", "synthetic", 1280, 800],
  ["eval", "synthetic", `(() => {
    const notice = document.querySelector('[data-testid="saved-model-framing-settings-notice"]');
    const button = [...(notice?.querySelectorAll("button") ?? [])].find(item => item.textContent?.trim() === "Build from active drawing");
    if (!notice || !button) throw Error("Saved-model notice or build action is missing on desktop");
    const rect = notice.getBoundingClientRect();
    const control = button.getBoundingClientRect();
    if (rect.left < 0 || rect.right > innerWidth || document.documentElement.scrollWidth > innerWidth) throw Error("Saved-model notice introduces desktop horizontal overflow");
    if (control.height < 44) throw Error("Build from active drawing is smaller than the 44px interaction target");
    notice.scrollIntoView({ block: "center", behavior: "instant" });
    return { viewport: { width: innerWidth, height: innerHeight }, notice: notice.textContent.trim(), button: control.toJSON(), horizontalOverflow: false };
  })()`],
  ["screenshot", "synthetic", "saved-model-framing-notice-desktop.png"],
  ["viewport", "synthetic", 390, 844],
  ["eval", "synthetic", `(() => {
    const notice = document.querySelector('[data-testid="saved-model-framing-settings-notice"]');
    const button = [...(notice?.querySelectorAll("button") ?? [])].find(item => item.textContent?.trim() === "Build from active drawing");
    if (!notice || !button) throw Error("Saved-model framing notice or regeneration action is missing");
    const noticeRect = notice.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    if (noticeRect.left < 0 || noticeRect.right > innerWidth) throw Error("Saved-model notice escapes the mobile viewport");
    if (buttonRect.height < 44) throw Error("Build from active drawing is smaller than the 44px touch target");
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) throw Error("Saved-model notice introduces horizontal page overflow");
    notice.scrollIntoView({ block: "center", behavior: "instant" });
    return { notice: notice.textContent.trim(), button: buttonRect.toJSON(), viewport: { width: innerWidth, height: innerHeight }, horizontalOverflow: false };
  })()`],
  ["screenshot", "synthetic", "saved-model-framing-notice-mobile.png"],
  ["eval", "synthetic", `(() => {
    const button = [...document.querySelectorAll("button")].find(item => item.textContent?.trim() === "Build from active drawing");
    if (!button) throw Error("Build from active drawing action is missing");
    button.click();
    return { action: button.textContent.trim() };
  })()`],
  ["wait", "synthetic", `!!document.querySelector('[data-testid="live-trace-framing-summary"]') && !!document.querySelector('[aria-label="Generated wall framing 3D model"] canvas')`, 90000],
  ["eval", "synthetic", `(() => {
    const notice = document.querySelector('[data-testid="saved-model-framing-settings-notice"]');
    const liveButton = [...document.querySelectorAll("button")].find(button => button.textContent?.trim() === "Current drawing · automatic 3D trace");
    const canvas = document.querySelector('[aria-label="Generated wall framing 3D model"] canvas');
    if (notice) throw Error("Saved-model notice did not clear after switching to live drawing generation");
    if (liveButton?.getAttribute("aria-pressed") !== "true") throw Error("Live drawing did not become the selected model source");
    if (!canvas) throw Error("Live generated framing canvas did not mount after the handoff");
    return { selectedSource: liveButton.textContent.trim(), generatedModelReady: true, canvas: { width: canvas.width, height: canvas.height } };
  })()`],
  ["viewport", "synthetic", 1440, 1000],
);

await writeFile(outputPath, JSON.stringify(scenario, null, 2));
console.log(JSON.stringify({ baseline: baselinePath, scenario: outputPath, operations: scenario.length }));
