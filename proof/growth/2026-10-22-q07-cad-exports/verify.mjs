// Commit-pinned verification for Q-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 96f29faed51067f08d5632844576b5ebb449515b
// H1 (proof): 76034e102c4ab8109e78f6065c135fd945d5fba2
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-07"], h0: "96f29faed51067f08d5632844576b5ebb449515b", h1: "76034e102c4ab8109e78f6065c135fd945d5fba2" });
