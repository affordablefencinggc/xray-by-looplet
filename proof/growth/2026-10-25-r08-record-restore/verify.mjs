// Commit-pinned verification for R-07 and R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2090f489dca7ed973a09b1ccd6715e3026a5b1d2
// H1 (proof): b0d86c4fb98bbcf1419842f999b7a6f69883690d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-07","R-08"], h0: "2090f489dca7ed973a09b1ccd6715e3026a5b1d2", h1: "b0d86c4fb98bbcf1419842f999b7a6f69883690d" });
