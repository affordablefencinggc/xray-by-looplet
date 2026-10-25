// Commit-pinned verification for R-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): dcdf0b79935e9a3714d6076138decf8b09a08bbe
// H1 (proof): 141a3c4d96f0f71ee5f5c6ef1759b0f4787a9652
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-01"], h0: "dcdf0b79935e9a3714d6076138decf8b09a08bbe", h1: "141a3c4d96f0f71ee5f5c6ef1759b0f4787a9652" });
