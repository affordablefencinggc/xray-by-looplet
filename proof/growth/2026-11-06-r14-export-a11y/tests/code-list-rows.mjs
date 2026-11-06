// For each source file R-14's proof depends on: which TICKED register rows name it, by both methods (the pricing-rows package code lists in rows.mjs for rows the register calls
// verified, and the Code lists in the register text of every ticked row). Run from anywhere: node code-list-rows.mjs
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const FILES = ["src/studio/RenderStudio.tsx", "src/studio/SiteImport.tsx", "src/studio/siteVisualisationFile.ts", "src/studio/siteVisualisationFile.test.ts", "src/studio/SourceBuildingViewer.tsx", "src/studio/SourceModelViewer.tsx",
  "src/studio/architect/Architect3D.tsx", "src/studio/architect/designImage.ts", "src/studio/architect/ArchitectSheets.tsx", "src/studio/architect/sheetImageExport.ts", "src/studio/orbitKeyboard.ts", "src/studio/assistant/renderTool.ts",
  "src/studio/canvasBlank.ts", "src/studio/modelExportFooter.ts"];
const { rows } = await import(new URL("../../2026-10-22-az-pricing-rows/rows.mjs", import.meta.url));
const register = readFileSync(join(root, "PROFESSIONAL-A-Z-CHECKLIST.md"), "utf8").split(/\r?\n/);
const ticked = register.filter((l) => /^- \[x\] \*\*[A-Z]+-\d+/.test(l)).map((l) => ({ id: /\*\*([A-Z]+-\d+)/.exec(l)[1], text: l }));
console.log("file | verified rows whose rows.mjs code list names it (method 1) | ticked rows whose register text names it (method 2)");
for (const f of FILES) {
  const m1 = Object.entries(rows).filter(([id, r]) => (r.code ?? []).includes(f) && ticked.some((t) => t.id === id)).map(([id]) => id);
  const m2 = ticked.filter((t) => t.text.includes(f)).map((t) => t.id);
  console.log(`${f} | ${m1.join(", ") || "none"} | ${m2.join(", ") || "none"}`);
}
