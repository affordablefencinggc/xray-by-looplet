// Commit-pinned verification for U-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 96f29faed51067f08d5632844576b5ebb449515b
// H1 (proof): f17ef2834d84dc1ad3c9ba58d745ad90cc053f68
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-05"], h0: "96f29faed51067f08d5632844576b5ebb449515b", h1: "f17ef2834d84dc1ad3c9ba58d745ad90cc053f68" });
