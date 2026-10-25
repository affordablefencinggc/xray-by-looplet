// Commit-pinned verification for U-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 8d378fd7c3c9c8b7d81cc3156b44ff4d951ce448
// H1 (proof): 9dfa6cd5ea83da12cc4c01a8e7b6c72d0ca760a2
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-13"], h0: "8d378fd7c3c9c8b7d81cc3156b44ff4d951ce448", h1: "9dfa6cd5ea83da12cc4c01a8e7b6c72d0ca760a2" });
