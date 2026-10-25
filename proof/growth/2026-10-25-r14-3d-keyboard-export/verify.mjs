// Commit-pinned verification for R-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e
// H1 (proof): 6baee7cd89a94fac0fe274ddc32a0232abeb8000
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-14"], h0: "f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e", h1: "6baee7cd89a94fac0fe274ddc32a0232abeb8000" });
