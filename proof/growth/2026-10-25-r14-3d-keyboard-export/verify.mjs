// Commit-pinned verification for R-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2f21538106d634d1e50a60ca26288f080eb078ac
// H1 (proof): 022a76147cea2172bda46ef8d92582bd22748882
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-14"], h0: "2f21538106d634d1e50a60ca26288f080eb078ac", h1: "022a76147cea2172bda46ef8d92582bd22748882" });
