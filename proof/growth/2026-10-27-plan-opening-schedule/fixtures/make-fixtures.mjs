// The synthetic fixture for the opening-schedule proof: the matrix's house (8 walls, three gaps of 2822, 2822 and 3316 mm at 1:100) with a mark beside each gap and an opening
// schedule table in the corner, the sizes the schedule lists being about the gaps' widths. Written next to this file:  node make-fixtures.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const rows = ["D1 DOOR 2040 2800", "W1 WINDOW 1200 2800", "W2 WINDOW 900 3300"];
writeFileSync(join(here, "schedule-house.pdf"), pdfFor({ style: "fill", marks: ["D1", "W1", "W2"], schedule: rows }));
console.log("wrote schedule-house.pdf");
