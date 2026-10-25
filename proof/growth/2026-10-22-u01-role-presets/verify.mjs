// Commit-pinned verification for U-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 96f29faed51067f08d5632844576b5ebb449515b
// H1 (proof): c6b8aa5fdc8008817af0d6662c5a9e7a688620c8
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-01"], h0: "96f29faed51067f08d5632844576b5ebb449515b", h1: "c6b8aa5fdc8008817af0d6662c5a9e7a688620c8" });
