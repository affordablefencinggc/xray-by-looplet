// Commit-pinned verification for R-07 and R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 19c6b32f267f534db2c4ae7d9832403c1888e2bd
// H1 (proof): 8a192cb0a67fbffa1f9b0533248ecad5add5af5a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-07","R-08"], h0: "19c6b32f267f534db2c4ae7d9832403c1888e2bd", h1: "8a192cb0a67fbffa1f9b0533248ecad5add5af5a" });
