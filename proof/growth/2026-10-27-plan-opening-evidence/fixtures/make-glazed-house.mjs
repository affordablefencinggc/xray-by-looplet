// Writes the synthetic fixture for the glazing-window browser walk: the coverage matrix's house with a 1500 mm window gap in the top wall and four glazing lines across it, jamb to jamb,
// and the same four lines across the 2822 mm gap in the bottom wall (a gap far wider than a window, so it must stay not classified). Synthetic only; no customer drawing.
//   node proof/growth/2026-10-27-plan-opening-evidence/fixtures/make-glazed-house.mjs      (from the repository root)
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const here = dirname(fileURLToPath(import.meta.url));
writeFileSync(join(here, "glazed-house.pdf"), pdfFor({ style: "fill", topGapPt: 42.5, glazing: { lines: 4, bottom: true } }));
console.log("wrote glazed-house.pdf");
