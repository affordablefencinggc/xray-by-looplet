// Commit-pinned verification for R-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 7c8da890ba565f4929867081c696cfe632a402dd
// H1 (proof): aeb3b742707b7ce89db90214cb77fb9616653cd7
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-01"], h0: "7c8da890ba565f4929867081c696cfe632a402dd", h1: "aeb3b742707b7ce89db90214cb77fb9616653cd7" });
