// Commit-pinned verification for R-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 8d378fd7c3c9c8b7d81cc3156b44ff4d951ce448
// H1 (proof): a3120c7f681788d85cef2a18f051a2cc03fe2479
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-14"], h0: "8d378fd7c3c9c8b7d81cc3156b44ff4d951ce448", h1: "a3120c7f681788d85cef2a18f051a2cc03fe2479" });
