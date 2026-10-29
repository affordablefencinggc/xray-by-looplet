// Writes the synthetic fixture for the Ruffles page 20 fixes: the coverage matrix's house (proof/growth/2026-10-26-plan-coverage/matrix.mjs) tagged in the two
// shorthand forms Ruffles page 20 prints, "12-30asw" (a sliding window 1200 high and 3000 wide) beside the top wall's gap and "30-30roller door" (a roller door
// 3000 high and 3000 wide) beside the other two gaps (2822, 2822 and 3316 mm wide; a 3000 mm tag fits each within the matcher's 12 percent), with a printed
// "SCALE 1:100 @ A3". Page 2 is a first-floor plan over the same footprint (four outer walls, scaled the same), so the plan a check of every sheet picks (page 1,
// more walls) is not the page a person may choose (page 2). Synthetic only; no customer drawing.
//   node proof/growth/2026-10-29-plan-ruffles-p20/fixture/make-tagged-shed.mjs      (from the repository root)
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const here = dirname(fileURLToPath(import.meta.url));
writeFileSync(join(here, "Synthetic-Tagged-Shed.pdf"), pdfFor({ style: "fill", shorthand: ["12-30asw", "30-30roller door", "30-30roller door"], upperFloors: 1 }));
console.log("wrote Synthetic-Tagged-Shed.pdf");
