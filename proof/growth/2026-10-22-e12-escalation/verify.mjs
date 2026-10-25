// Commit-pinned verification for E-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d3b1da55937ef62801208d72e007d1cec5860c40
// H1 (proof): 13e4201252207b9ce81f1257e6f6d952407a8b75
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-12"], h0: "d3b1da55937ef62801208d72e007d1cec5860c40", h1: "13e4201252207b9ce81f1257e6f6d952407a8b75" });
