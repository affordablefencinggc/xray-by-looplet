// Writes the synthetic fixture for the review-fix browser walk: the coverage matrix's house with marks D1, W1 and W2 beside its three gaps, the opening schedule that lists them,
// and one shorthand-shaped note away from every gap ("21-48 PANELIFT DOOR"). The schedule's marks must size the three openings; the note must not throw them away.
// Synthetic only; no customer drawing.
//   node proof/growth/2026-10-28-plan-shorthand-fixes/fixtures/make-schedule-with-shorthand.mjs      (from the repository root)
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const rows = ["D1 DOOR 2040 2800", "W1 WINDOW 1200 2800", "W2 WINDOW 900 3300"];
writeFileSync(join(here, "schedule-with-shorthand.pdf"), pdfFor({ style: "fill", marks: ["D1", "W1", "W2"], schedule: rows, strayShorthand: "21-48 PANELIFT DOOR" }));
console.log("wrote schedule-with-shorthand.pdf");
