// Commit-pinned verification for U-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 7d1a22292081ad0a2b9332ff41763df7c830bd98
// H1 (proof): daf852d92314e4219335da65700374c367e989f2
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-13"], h0: "7d1a22292081ad0a2b9332ff41763df7c830bd98", h1: "daf852d92314e4219335da65700374c367e989f2" });
