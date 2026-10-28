// Commit-pinned verification for X-06. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 7c8da890ba565f4929867081c696cfe632a402dd
// H1 (proof): 9b73dc5405aacfc62396e16eb8055d6b3e8d3217
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-06"], h0: "7c8da890ba565f4929867081c696cfe632a402dd", h1: "9b73dc5405aacfc62396e16eb8055d6b3e8d3217" });
