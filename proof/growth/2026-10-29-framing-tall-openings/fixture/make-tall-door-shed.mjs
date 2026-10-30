// Writes the synthetic fixture for framing an opening taller than the wall leaves room for: the coverage matrix's house (proof/growth/2026-10-26-plan-coverage/matrix.mjs)
// with 90 mm filled walls (a wall the framing can take; the matrix's default 212 mm walls are thicker than a framed wall), "SCALE 1:100 @ A3", and the shorthand
// tags Ruffles page 20 prints: "12-30asw" (a sliding window 1200 high, 3000 wide) beside the top wall's gap and "30-30roller door" (a roller door 3000 high,
// 3000 wide) and "30-34roller door" (3000 high, 3400 wide) beside the other two gaps (2822 and 3438 mm wide with 90 mm walls). A door stated 3000 mm high is taller than the 2700 mm walls the model assumes, so the trace draws its head at 2600 mm,
// and the 290 mm lintel a 3 m opening takes would stand above the 2565 mm studs. Synthetic only; no customer drawing.
//   node proof/growth/2026-10-29-framing-tall-openings/fixture/make-tall-door-shed.mjs      (from the repository root)
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const here = dirname(fileURLToPath(import.meta.url));
writeFileSync(join(here, "Synthetic-Tall-Door-Shed.pdf"), pdfFor({ style: "fill", thicknessMm: 90, shorthand: ["12-30asw", "30-30roller door", "30-34roller door"] }));
console.log("wrote Synthetic-Tall-Door-Shed.pdf");
