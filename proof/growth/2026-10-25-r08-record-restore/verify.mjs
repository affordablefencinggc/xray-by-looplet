// Commit-pinned verification for R-07 and R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2090f489dca7ed973a09b1ccd6715e3026a5b1d2
// H1 (proof): 76e3fa7e30b9adeaa57a10c91340ce8edf1fee0b
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-07","R-08"], h0: "2090f489dca7ed973a09b1ccd6715e3026a5b1d2", h1: "76e3fa7e30b9adeaa57a10c91340ce8edf1fee0b" });
