// Commit-pinned verification for R-08 and R-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 8d378fd7c3c9c8b7d81cc3156b44ff4d951ce448
// H1 (proof): 1a6f76dc75e59007bfb453b795de4cc787b8ba8b
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-08","R-07"], h0: "8d378fd7c3c9c8b7d81cc3156b44ff4d951ce448", h1: "1a6f76dc75e59007bfb453b795de4cc787b8ba8b" });
