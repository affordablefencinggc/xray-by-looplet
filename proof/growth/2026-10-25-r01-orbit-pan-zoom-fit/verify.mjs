// Commit-pinned verification for R-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 4f839ef283b9a6c56c14f51d35e3251173ae3714
// H1 (proof): 1c1190abdf45249e28e9411e64cb3093a9b86a95
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-01"], h0: "4f839ef283b9a6c56c14f51d35e3251173ae3714", h1: "1c1190abdf45249e28e9411e64cb3093a9b86a95" });
