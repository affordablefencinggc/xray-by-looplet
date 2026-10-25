// Commit-pinned verification for E-10. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d3b1da55937ef62801208d72e007d1cec5860c40
// H1 (proof): a6e39a90b59cc287b43ff0da5bf418a12f672801
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-10"], h0: "d3b1da55937ef62801208d72e007d1cec5860c40", h1: "a6e39a90b59cc287b43ff0da5bf418a12f672801" });
