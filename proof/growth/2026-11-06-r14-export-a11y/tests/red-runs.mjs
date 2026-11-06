// R-14 expected-red runs: one deliberate one-line break per layer, the harness run against it at both sizes, the failing checks compared with the ones predicted
// BEFORE the run (the PREDICT lists below were written first), and the file restored byte for byte (blob hash equal, git status -- src clean).
//   node red-runs.mjs <base url> [<break id> ...]     (no ids: every break)
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const base = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const ids = process.argv.filter((a) => !a.startsWith("http") && !a.endsWith(".mjs") && a !== process.execPath);
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim();
const harness = join(root, "proof/growth/2026-11-06-r14-export-a11y/browser/r14-export-a11y.mjs");
const VPS = ["desktop-1280x800", "tablet-834x1112"];
const both = (...list) => Object.fromEntries(VPS.map((vp) => [vp, list]));

// journey: which harness journey exercises the layer. trace: the journey opens a plan trace, so the two viewports must not run at the same time on one server.
const BREAKS = [
  { id: "render-download-extension", file: "src/studio/RenderStudio.tsx", journey: "render", trace: false,
    from: 'latestRender.mimeType === "image/jpeg" ? "jpg"', to: 'latestRender.mimeType === "image/jpeg" ? "png"',
    why: "the Render page names a JPEG download .png", predict: both("jpeg:file-name-matches-the-image-type") },
  { id: "render-download-not-tabbable", file: "src/studio/RenderStudio.tsx", journey: "render", trace: false,
    from: "onClick={handleDownloadRender} title=", to: "onClick={handleDownloadRender} tabIndex={-1} title=",
    why: "Download image is taken out of the Tab order", predict: both("png:download-is-reached-by-tab", "jpeg:download-is-reached-by-tab", "webp:download-is-reached-by-tab", "large:download-is-reached-by-tab", "A-png:aborted", "A-jpeg:aborted", "A-webp:aborted", "A-large:aborted") },
  { id: "render-picture-alt", file: "src/studio/RenderStudio.tsx", journey: "render", trace: false,
    from: 'alt="AI-generated visualisation of the captured 3D view"', to: 'alt=""',
    why: "the AI render picture loses its text alternative", predict: both("png:picture-has-a-text-alternative", "jpeg:picture-has-a-text-alternative", "webp:picture-has-a-text-alternative", "large:picture-has-a-text-alternative", "C:render-picture-has-an-accessible-name") },
  { id: "render-mime-lost", file: "src/studio/assistant/renderTool.ts", journey: "render", trace: false,
    from: "id: result.id, projectId: result.projectId, imageDataUrl: `data:${result.image.mimeType};base64,${result.image.data}`, mimeType: result.image.mimeType,", to: "id: result.id, projectId: result.projectId, imageDataUrl: `data:${result.image.mimeType};base64,${result.image.data}`, mimeType: \"image/png\" as const,",
    why: "the stored render forgets its image type (service layer)", predict: both("jpeg:file-name-matches-the-image-type", "webp:file-name-matches-the-image-type") },
  { id: "design-footer-text", file: "src/studio/architect/designImage.ts", journey: "export3d", trace: true,
    from: "lines.forEach((line, index) => context.fillText(line, 16 * scale, source.height + (20 + index * 16) * scale, output.width - 32 * scale));", to: "lines.forEach((line, index) => void (line, index));",
    why: "the Design PNG footer text is never drawn", predict: both("design-workspace:footer-carries-text", "design-workspace-after-fit:footer-carries-text", "design-workspace-after-reload:footer-carries-text", "design-workspace-dpr2:footer-carries-text", "design-workspace-dpr3:footer-carries-text") },
  { id: "design-blank-guard", file: "src/studio/architect/Architect3D.tsx", journey: "export3d", trace: true,
    from: "if (canvasIsBlank(renderer.domElement)) return BLANK_VIEW_MESSAGE;", to: "if (false && canvasIsBlank(renderer.domElement)) return BLANK_VIEW_MESSAGE;",
    why: "the Design export saves a blank picture instead of refusing", predict: both("design-workspace:blank-view-saves-no-file-and-says-why", "empty:design-with-nothing-drawn-saves-no-file-and-says-so") },
  { id: "orbit-home-key", file: "src/studio/orbitKeyboard.ts", journey: "export3d,site", trace: true,
    from: 'if (event.key === "Home" || event.key === "0" || event.code === "Numpad0") return "fit";', to: 'if (event.key === "Home" || event.key === "0" || event.code === "Numpad0") return null;',
    why: "Home no longer fits the view on any 3D canvas", predict: both("B-plan-trace:aborted", "B-design-workspace:aborted", "B-authored-in-visualise:aborted", "E:site-home-returns-to-the-opening-view") },
  // First attempt (tests/red-runs-first-pass.log) also predicted E:site-minus-zooms-out and missed E:site-plus-zooms-in: those two zoom checks were measured against the opening view and so depended on Home.
  // They now compare each zoom with the view just before it (site-journey.mjs), and the break is predicted again, with the site journey re-run for every site break.
  { id: "site-keyboard-detached", file: "src/studio/SiteImport.tsx", journey: "site", trace: false,
    from: "const detachKeys=attachOrbitKeyboard({canvas:renderer.domElement,", to: "const detachKeys=(()=>{})||attachOrbitKeyboard({canvas:renderer.domElement,",
    why: "the site preview no longer takes the orbit keyboard (the new hook-in)", predict: both("E:site-preview-canvas-is-reached-by-tab") },
  { id: "site-canvas-name", file: "src/studio/SiteImport.tsx", journey: "site", trace: false,
    from: 'renderer.domElement.setAttribute("aria-label",SITE_PREVIEW_CANVAS_LABEL);', to: "",
    why: "the site preview canvas loses its accessible name", predict: both("E:ax-site-preview-has-role-name-and-keyboard-description") },
  { id: "site-download-name", file: "src/studio/SiteImport.tsx", journey: "site", trace: false,
    from: "download={siteVisualisationFileName(image)}", to: 'download="site-visualisation.png"',
    why: "the site visualisation is named .png whatever the image type (the new hook-in)", predict: both("E:jpeg:file-name-matches-the-image-type") },
  { id: "sheet-dpi", file: "src/studio/architect/sheetImageExport.ts", journey: "sheet", trace: false,
    from: "export const SHEET_IMAGE_DPI = 144;", to: "export const SHEET_IMAGE_DPI = 72;",
    why: "the sheet PNG is rendered at half the resolution", predict: both("sheet:sheet-size-is-A3-at-about-144-dpi", "sheet:pillow-agrees-on-size-and-dpi") },
];

const run = (vp, journey, tag) => new Promise((done) => {
  const child = spawn(process.execPath, [harness, base, `--only=${journey}`, `--viewport=${vp}`, `--tag=${tag}`], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  let out = ""; child.stdout.on("data", (d) => (out += d)); child.stderr.on("data", (d) => (out += d));
  child.on("close", (code) => done({ code, out }));
});

const results = [];
for (const b of BREAKS.filter((x) => !ids.length || ids.includes(x.id))) {
  const path = join(root, b.file), original = readFileSync(path), text = original.toString("utf8"), h0 = git("hash-object", path);
  if (!text.includes(b.from)) { console.log(`NOT APPLIED ${b.id}: the line to break was not found in ${b.file}`); results.push({ id: b.id, applied: false }); continue; }
  const count = text.split(b.from).length - 1;
  if (count !== 1) { console.log(`NOT APPLIED ${b.id}: the line to break occurs ${count} times`); results.push({ id: b.id, applied: false }); continue; }
  const record = { id: b.id, file: b.file, why: b.why, journey: b.journey, blobBefore: h0, predicted: b.predict, viewports: {} };
  try {
    writeFileSync(path, text.replace(b.from, b.to));
    record.blobBroken = git("hash-object", path);
    await new Promise((r) => setTimeout(r, 2500)); // let the dev server pick the change up
    const runs = [];
    for (const journey of b.journey.split(",")) {
      const tag = `red-${b.id}${b.journey.includes(",") ? "-" + journey : ""}`;
      if (b.trace) for (const vp of VPS) runs.push({ vp, journey, tag, ...(await run(vp, journey, tag)) });
      else { const pair = await Promise.all(VPS.map((vp) => run(vp, journey, tag).then((r) => ({ vp, journey, tag, ...r })))); runs.push(...pair); }
    }
    for (const vp of VPS) {
      const failing = [];
      for (const r of runs.filter((x) => x.vp === vp)) {
        const file = join(root, "proof/growth/2026-11-06-r14-export-a11y/browser", `r14-${r.tag}-${vp}.json`);
        if (!existsSync(file)) { failing.push(`(no result file for ${r.journey}: ${r.out.slice(-200)})`); continue; }
        const j = JSON.parse(readFileSync(file, "utf8"));
        for (const c of j.runs.flatMap((x) => x.checks)) if (!c.pass && !/:no-browser-console-or-page-errors$/.test(c.id)) failing.push(c.id);
      }
      const predicted = b.predict[vp], extra = failing.filter((f) => !predicted.includes(f)), missing = predicted.filter((p) => !failing.includes(p));
      record.viewports[vp] = { failing, extra, missing, exact: !extra.length && !missing.length };
    }
  } finally {
    writeFileSync(path, original);
    record.blobAfter = git("hash-object", path);
    record.restoredByteForByte = record.blobAfter === h0 && Buffer.compare(readFileSync(path), original) === 0;
    record.gitStatusSrc = git("status", "--porcelain", "--", "src");
  }
  record.exact = record.restoredByteForByte && record.gitStatusSrc === "" && VPS.every((vp) => record.viewports[vp].exact);
  results.push(record);
  writeFileSync(join(import.meta.dirname, `red-${b.id}.json`), JSON.stringify(record, null, 2) + "\n");
  console.log(`${record.exact ? "EXACT" : "MISMATCH"}  ${b.id}  restored ${record.restoredByteForByte}, src clean ${record.gitStatusSrc === ""}`);
  for (const vp of VPS) { const v = record.viewports[vp]; console.log(`   ${vp}: failing ${v.failing.length}${v.extra.length ? "; UNPREDICTED: " + v.extra.join(", ") : ""}${v.missing.length ? "; NOT RED (predicted): " + v.missing.join(", ") : ""}`); }
}
console.log(results.every((r) => r.exact) ? "ALL BREAKS WENT RED EXACTLY AS PREDICTED AND THE SOURCE IS RESTORED" : "SOME BREAK DID NOT MATCH ITS PREDICTION (see above)");
process.exit(results.every((r) => r.exact) ? 0 : 1);
