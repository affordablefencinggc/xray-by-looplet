// Commit-pinned verification for T-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 3796e06b540756236868b43bfa0f3926973a671b
// H1 (proof): cd36433e032bb224895cfa43a5c874ea9be94f68
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["T-05"], h0: "3796e06b540756236868b43bfa0f3926973a671b", h1: "cd36433e032bb224895cfa43a5c874ea9be94f68" });
