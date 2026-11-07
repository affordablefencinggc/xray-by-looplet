// Commit-pinned verification for R-07 and R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 54b033502b274fc2d0daca7ffcb7aedd150eb2cd
// H1 (proof): 7824dd57d3ad5a6f7085bc2e307f7c1a5e7e64f2
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-07","R-08"], h0: "54b033502b274fc2d0daca7ffcb7aedd150eb2cd", h1: "7824dd57d3ad5a6f7085bc2e307f7c1a5e7e64f2" });
