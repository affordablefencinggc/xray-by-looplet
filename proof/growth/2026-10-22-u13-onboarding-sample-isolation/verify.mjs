// Commit-pinned verification for U-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 058f6927f7795eb4bdf00009183dea2db4ed7a5c
// H1 (proof): 8a8db0f3d97b73824aee2982b965d584619b6691
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-13"], h0: "058f6927f7795eb4bdf00009183dea2db4ed7a5c", h1: "8a8db0f3d97b73824aee2982b965d584619b6691" });
