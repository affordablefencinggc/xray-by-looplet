// Commit-pinned verification for C-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 8ba5ed7b60216e4273fda795a5e3dd6e9e2fd01c
// H1 (proof): fb442dfa7eede1bc9d6942f2fde221989a7608fb
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["C-12"], h0: "8ba5ed7b60216e4273fda795a5e3dd6e9e2fd01c", h1: "fb442dfa7eede1bc9d6942f2fde221989a7608fb" });
