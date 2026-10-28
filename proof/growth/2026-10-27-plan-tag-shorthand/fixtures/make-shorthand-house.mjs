// Writes the synthetic fixture for the shorthand-tag browser walk: the coverage matrix's house with a drawing office's shorthand tag beside each of its three gaps (2822, 2822 and
// 3316 mm wide): "12-28asw" (a sliding window 1200 high and 2800 wide), "21-28SD" (a sectional door 2100 high and 2800 wide) and "09-33asw" (a window 900 high and 3300 wide).
// Synthetic only; no customer drawing.
//   node proof/growth/2026-10-27-plan-tag-shorthand/fixtures/make-shorthand-house.mjs      (from the repository root)
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const here = dirname(fileURLToPath(import.meta.url));
writeFileSync(join(here, "shorthand-house.pdf"), pdfFor({ style: "fill", shorthand: ["12-28asw", "21-28SD", "09-33asw"] }));
console.log("wrote shorthand-house.pdf");
