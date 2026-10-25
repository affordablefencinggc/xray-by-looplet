// Commit-pinned verification for U-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 96f29faed51067f08d5632844576b5ebb449515b
// H1 (proof): ee9913828da1bf9ce97559e40f9baede8028fb12
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-13"], h0: "96f29faed51067f08d5632844576b5ebb449515b", h1: "ee9913828da1bf9ce97559e40f9baede8028fb12" });
