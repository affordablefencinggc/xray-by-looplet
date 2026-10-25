// Commit-pinned verification for R-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e
// H1 (proof): 628829845ad7e342b7f72b5523e0a0a289215c54
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-01"], h0: "f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e", h1: "628829845ad7e342b7f72b5523e0a0a289215c54" });
