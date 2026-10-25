// Commit-pinned verification for E-15. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d3b1da55937ef62801208d72e007d1cec5860c40
// H1 (proof): 28356ebe0d48e1448af563e51c18fa2085a5dab3
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-15"], h0: "d3b1da55937ef62801208d72e007d1cec5860c40", h1: "28356ebe0d48e1448af563e51c18fa2085a5dab3" });
