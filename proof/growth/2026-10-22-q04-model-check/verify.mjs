// Commit-pinned verification for Q-04. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 96f29faed51067f08d5632844576b5ebb449515b
// H1 (proof): 375951830b950ab0767b88c46b5071a08247f389
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-04"], h0: "96f29faed51067f08d5632844576b5ebb449515b", h1: "375951830b950ab0767b88c46b5071a08247f389" });
