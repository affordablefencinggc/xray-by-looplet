// Commit-pinned verification for R-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 271471af6185134fb2682a4a244957be85e9bae1
// H1 (proof): e21f14c689094453ebb31486c375f51290352bc8
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-14"], h0: "271471af6185134fb2682a4a244957be85e9bae1", h1: "e21f14c689094453ebb31486c375f51290352bc8" });
