// Commit-pinned verification for Q-10. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 3eb5398ede9537810c7c6458a423e4029f0ddcba
// H1 (proof): d1c88c7036a96a80553b441d1c0d3a97cde27496
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-10"], h0: "3eb5398ede9537810c7c6458a423e4029f0ddcba", h1: "d1c88c7036a96a80553b441d1c0d3a97cde27496" });
