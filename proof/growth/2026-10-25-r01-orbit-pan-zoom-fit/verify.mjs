// Commit-pinned verification for R-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 4f839ef283b9a6c56c14f51d35e3251173ae3714
// H1 (proof): d2e6662d099822d507e62f9c0614a7f4b26b0c20
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-01"], h0: "4f839ef283b9a6c56c14f51d35e3251173ae3714", h1: "d2e6662d099822d507e62f9c0614a7f4b26b0c20" });
