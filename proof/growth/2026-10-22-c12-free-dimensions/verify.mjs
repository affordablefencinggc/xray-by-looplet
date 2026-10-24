// Commit-pinned verification for C-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 8ba5ed7b60216e4273fda795a5e3dd6e9e2fd01c
// H1 (proof): 66eb945c9269506e655193e0748bc915ee020d5e
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["C-12"], h0: "8ba5ed7b60216e4273fda795a5e3dd6e9e2fd01c", h1: "66eb945c9269506e655193e0748bc915ee020d5e" });
