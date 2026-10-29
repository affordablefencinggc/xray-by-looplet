// Commit-pinned verification for X-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 05643554cc39832fe42e0d0627492450902a939b
// H1 (proof): d20a662f3b0921ff341b12f70c33e3f77ad3171d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-13"], h0: "05643554cc39832fe42e0d0627492450902a939b", h1: "d20a662f3b0921ff341b12f70c33e3f77ad3171d" });
