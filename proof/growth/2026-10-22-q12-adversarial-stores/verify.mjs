// Commit-pinned verification for Q-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2e9f51b38aa312a47e1622ed09b13abebf8f95bf
// H1 (proof): 0517fcb86adf42cfab6da49ad6b401ffff5b050a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-12"], h0: "2e9f51b38aa312a47e1622ed09b13abebf8f95bf", h1: "0517fcb86adf42cfab6da49ad6b401ffff5b050a" });
