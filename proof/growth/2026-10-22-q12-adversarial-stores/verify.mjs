// Commit-pinned verification for Q-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 96f29faed51067f08d5632844576b5ebb449515b
// H1 (proof): 6c3cf8d6c68b1b3914129559c1d4b49913fc98fe
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-12"], h0: "96f29faed51067f08d5632844576b5ebb449515b", h1: "6c3cf8d6c68b1b3914129559c1d4b49913fc98fe" });
