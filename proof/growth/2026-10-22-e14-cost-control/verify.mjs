// Commit-pinned verification for E-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d3b1da55937ef62801208d72e007d1cec5860c40
// H1 (proof): 819c878b8c96fd8ff36f0ec98760d8e8cc67ad0d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-14"], h0: "d3b1da55937ef62801208d72e007d1cec5860c40", h1: "819c878b8c96fd8ff36f0ec98760d8e8cc67ad0d" });
