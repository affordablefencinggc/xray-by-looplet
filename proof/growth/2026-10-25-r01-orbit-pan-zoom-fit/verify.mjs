// Commit-pinned verification for R-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 8d378fd7c3c9c8b7d81cc3156b44ff4d951ce448
// H1 (proof): 924bfbb3f3e927f60695c349a23a4b2157e1dfc6
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-01"], h0: "8d378fd7c3c9c8b7d81cc3156b44ff4d951ce448", h1: "924bfbb3f3e927f60695c349a23a4b2157e1dfc6" });
