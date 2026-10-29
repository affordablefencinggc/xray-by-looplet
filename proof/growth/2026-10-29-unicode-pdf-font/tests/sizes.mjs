// How big the four PDFs are, and how long they take to make, with whatever writers are in the tree. Prints JSON.
//   node --experimental-strip-types proof/growth/2026-10-29-unicode-pdf-font/tests/sizes.mjs
import { makePdfs } from "./pdf-fixtures.mjs";

const best = {};
let sizes = null;
for (let round = 0; round < 3; round++) {
  const made = await makePdfs();
  sizes = { sheet: made.sheet.length, issueSet: made.issueSet.length, materialSnapshot: made.snapshot.length, recreatedIssuedSheet: made.issued.length };
  for (const [label, ms] of Object.entries(made.milliseconds)) best[label] = Math.min(best[label] ?? Infinity, ms);
}
console.log(JSON.stringify({ bytes: sizes, fastestOfThreeMilliseconds: best }));
