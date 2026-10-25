// Commit-pinned verification for R-07 and R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 2f21538106d634d1e50a60ca26288f080eb078ac
// H1 (proof): 69aed098242f92af5615451bdbcc7aae2b470100
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-07","R-08"], h0: "2f21538106d634d1e50a60ca26288f080eb078ac", h1: "69aed098242f92af5615451bdbcc7aae2b470100" });
