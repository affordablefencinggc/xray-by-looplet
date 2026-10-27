// Commit-pinned verification for R-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 8f222c93307472ddd677a68b0cc9435c259a87ed
// H1 (proof): d0c5f8c762030c2b732d6117324fbd54f5654d74
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-02"], h0: "8f222c93307472ddd677a68b0cc9435c259a87ed", h1: "d0c5f8c762030c2b732d6117324fbd54f5654d74" });
